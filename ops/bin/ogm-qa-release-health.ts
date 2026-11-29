import { spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

function readEnv(path: string): Record<string, string> {
  const values: Record<string, string> = {};
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/u)) {
    const match = /^([A-Z][A-Z0-9_]*)=(.*)$/u.exec(line);
    if (match) values[match[1]!] = match[2]!.replace(/^"(.*)"$/u, '$1');
  }
  return values;
}
async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.length !== 2 || args[0] !== '--repo' || !args[1]) throw new Error('usage: --repo <checkout>');
  const repo = args[1];
  const envDir = process.env.OGM_ENV_DIR || join(homedir(), '.config/ogm/env');
  const api = readEnv(join(envDir, 'api.env'));
  if (!api.OGM_DATA_DIR) throw new Error('missing data directory');
  const root = process.env.OGM_QA_ROOT || join(homedir(), '.local/state/ogm/qa');
  mkdirSync(root, { recursive: true, mode: 0o700 });
  const cursorPath = join(root, 'game-health-release-cursor');
  const db = new DatabaseSync(join(api.OGM_DATA_DIR, 'ogm.sqlite3'), { readOnly: true });
  try {
    let cursor: number;
    try {
      const value = readFileSync(cursorPath, 'utf8').trim();
      if (!/^\d+$/u.test(value) || !Number.isSafeInteger(Number(value))) throw new Error('invalid cursor');
      cursor = Number(value);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      // The installer records this boundary before enabling the timer; later releases cannot be baselined away.
      const installedAt = readFileSync(join(root, 'game-health-installed-at'), 'utf8').trim();
      if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/u.test(installedAt)) throw new Error('invalid install boundary');
      cursor = Number(
        (
          db.prepare('select coalesce(max(rowid), 0) as n from releases where published_at < ?').get(installedAt) as {
            n: number;
          }
        ).n,
      );
      save(cursorPath, cursor);
    }
    const rows = db
      .prepare(
        `select r.rowid as n, r.id as releaseId, r.game_id as gameId, r.build_id as buildId,
        g.slug, g.delisted_at as delisted, g.release_state as state, g.published_release_id as current
        from releases r left join games g on g.id = r.game_id where r.rowid > ? order by r.rowid`,
      )
      .all(cursor) as {
      n: number;
      releaseId: string;
      gameId: string;
      buildId: string;
      slug: string | null;
      delisted: string | null;
      state: string | null;
      current: string | null;
    }[];
    for (const row of rows) {
      if (row.state !== 'released' || row.delisted || row.slug?.startsWith('qa-')) {
        process.stdout.write(`release ${row.n}: not checked (ineligible)\n`);
        save(cursorPath, row.n);
        continue;
      }
      if (row.current !== row.releaseId) {
        if (
          !(await reportFailure(
            `P0 game health: ${row.gameId} release ${row.n} was superseded before it could be checked`,
          ))
        )
          throw new Error('could not report superseded release');
        save(cursorPath, row.n);
        continue;
      }
      const health = process.env.OGM_QA_GAME_HEALTH || join(repo, 'ops/bin/ogm-qa-game-health');
      const result = spawnSync(health, ['--repo', repo, '--game', row.gameId, '--build', row.buildId], {
        stdio: 'inherit',
      });
      // A failed game check writes a P0 itself; retain the cursor on startup/crash failures so a later sweep retries.
      if (result.error || result.status === null || result.status > 1) throw new Error('health run did not finish');
      save(cursorPath, row.n);
    }
    const activationPath = join(root, 'game-health-activation-cursor');
    let activationCursor = 0;
    try {
      const value = readFileSync(activationPath, 'utf8').trim();
      if (!/^\d+$/u.test(value) || !Number.isSafeInteger(Number(value))) throw new Error('invalid activation cursor');
      activationCursor = Number(value);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
    const activations = db
      .prepare(
        `select e.id as n, e.game_id as gameId, g.slug, g.release_state as state, g.delisted_at as delisted
      from game_health_events e left join games g on g.id = e.game_id where e.id > ? order by e.id`,
      )
      .all(activationCursor) as {
      n: number;
      gameId: string;
      slug: string | null;
      state: string | null;
      delisted: string | null;
    }[];
    for (const activation of activations) {
      if (activation.slug?.startsWith('qa-')) {
        save(activationPath, activation.n);
        continue;
      }
      if (activation.state !== 'released' || activation.delisted) {
        if (
          !(await reportFailure(
            `P0 game health: ${activation.gameId} became unavailable before its activation could be checked`,
          ))
        )
          throw new Error('could not report unavailable activation');
      } else {
        const health = process.env.OGM_QA_GAME_HEALTH || join(repo, 'ops/bin/ogm-qa-game-health');
        const result = spawnSync(health, ['--repo', repo, '--game', activation.gameId], { stdio: 'inherit' });
        if (result.error || result.status === null || result.status > 1)
          throw new Error('activation health run did not finish');
      }
      save(activationPath, activation.n);
    }
  } finally {
    db.close();
  }
}
function save(path: string, value: number): void {
  const temp = `${path}.${process.pid}`;
  writeFileSync(temp, `${value}\n`, { mode: 0o600 });
  renameSync(temp, path);
}
async function reportFailure(message = 'P0 release health sweep failed; retrying next minute'): Promise<boolean> {
  process.stderr.write(`${message}\n`);
  const root = process.env.OGM_QA_ROOT || join(homedir(), '.local/state/ogm/qa');
  try {
    const destination = process.env.OGM_QA_ATTENTION || readFileSync(join(root, 'attention-path'), 'utf8').trim();
    if (!destination) throw new Error('missing destination');
    appendFileSync(destination, `${new Date().toISOString()} ${message}\n`, { mode: 0o600 });
    return true;
  } catch {
    /* Fall back to the loopback Executor notification API. */
  }
  try {
    const api = readEnv(join(process.env.OGM_ENV_DIR || join(homedir(), '.config/ogm/env'), 'api.env'));
    if (!api.AIUR_API_URL || !api.AIUR_API_TOKEN) throw new Error('missing notification configuration');
    const base = new URL(api.AIUR_API_URL);
    if (!['localhost', '127.0.0.1', '[::1]'].includes(base.hostname)) throw new Error('not loopback');
    const response = await fetch(new URL('/api/v1/operator/notify', base), {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(30_000),
      headers: {
        authorization: `Bearer ${api.AIUR_API_TOKEN}`,
        'content-type': 'application/json',
        origin: base.origin,
        'x-aiur-request': '1',
      },
      body: JSON.stringify({ kind: 'info', text: message }),
    });
    if (!response.ok) throw new Error('notification rejected');
    return true;
  } catch {
    process.stderr.write('P0 release health: Executor notification unavailable\n');
    return false;
  }
}
main().catch(async () => {
  await reportFailure();
  process.exitCode = 1;
});
