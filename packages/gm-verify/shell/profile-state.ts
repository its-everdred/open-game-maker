import type { GameFrame } from '@gm/host';
import { IndexedDbSaveStore, SaveClient } from '@gm/sdk/saves';
import type { GameManifest, SaveData } from '@ogm/contracts/game';
import type { Profile } from '@ogm/contracts/portable';
import { ScoreRowSchema, type ScoreRow } from '@ogm/contracts/scores';

const identity = 'gm-profile-verification';

/** Local state for the verification origin. The isolated BrowserContext owns its lifetime. */
export function profileState(options: {
  profile: Profile;
  game: string;
  saves: boolean;
  scores: boolean;
  onError: (error: unknown) => void;
}) {
  let manifest: GameManifest | undefined;
  let client: SaveClient<unknown> | undefined;
  let saving = Promise.resolve();
  const scoreKey = (board: string) => JSON.stringify([identity, options.game, options.profile, board]);

  function readScores(board: string): ScoreRow[] {
    const raw: unknown = JSON.parse(localStorage.getItem(scoreKey(board)) ?? '[]');
    return ScoreRowSchema.array().parse(raw);
  }

  return {
    async ready(value: GameManifest, frame: GameFrame) {
      manifest = value;
      if (!options.saves) return;
      if (value.saves) {
        client = new SaveClient({
          mode: 'local',
          store: await IndexedDbSaveStore.open(identity),
          gameId: options.game,
          buildId: identity,
          releaseId: identity,
          deviceId: identity,
          profileId: options.profile,
          profile: options.profile,
        });
        const local = await client.load('auto', { schema: value.saveSchema ?? 0 });
        if (local.status === 'ok') await frame.bridge.restoreSave(local.save);
        else if (local.status !== 'empty') throw new Error(`Unexpected local save state: ${local.status}`);
      }
      frame.send('lifecycle.resume', {});
    },
    write(value: SaveData<unknown>) {
      const current = client;
      if (current) {
        saving = saving.then(async () => {
          const result = await current.put('auto', { ...value, reason: 'checkpoint' });
          if (result.state !== 'saved_local') throw new Error('Profile verification could not store the game save');
        });
        void saving.catch(options.onError);
      }
    },
    async suspend(frame: GameFrame) {
      if (!client) return;
      const previous = saving;
      await frame.bridge.suspend();
      if (saving === previous) throw new Error('The game acknowledged suspend without sending its current save');
      await saving;
    },
    scores(frame: GameFrame) {
      if (!options.scores) return;
      frame.on('score.query', ({ requestId, board, kind, limit }) => {
        const rows = readScores(board).slice(0, kind === 'best' ? 1 : (limit ?? 20));
        frame.send('score.result', { requestId, ok: true, rows });
      });
      frame.on('score.submit', ({ requestId, board, player, value }) => {
        const declaration = manifest?.scoreboards?.find((row) => row.key === board);
        if (!declaration) {
          frame.send('score.result', { requestId, ok: false, error: 'unknown_scoreboard' });
          return;
        }
        const row: ScoreRow = { value, player: player ?? 'Player', mine: true };
        const rows = [...readScores(board), row].sort((a, b) =>
          declaration.order === 'asc' ? a.value - b.value : b.value - a.value,
        );
        const rank = rows.indexOf(row) + 1;
        localStorage.setItem(scoreKey(board), JSON.stringify(rows.slice(0, 50)));
        frame.send('score.result', {
          requestId,
          ok: true,
          submit: { id: requestId, status: 'accepted', personalBest: rank === 1, rank },
        });
      });
    },
    dispose() {
      client?.dispose();
    },
  };
}
