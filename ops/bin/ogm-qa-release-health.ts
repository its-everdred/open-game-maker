import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { readApiEnv, releaseChecksEnabled } from './release-check-host.ts';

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
  const dbPath = join(api.OGM_DATA_DIR, 'ogm.sqlite3');
  if (!existsSync(dbPath)) throw new Error('database unavailable');
  const db = new DatabaseSync(dbPath);
  try {
    const saved = db.prepare('select value from game_health_cursors where name = ?').get('release') as
      { value: number } | undefined;
    const cursor = saved?.value ?? 0;
    const rows = db
      .prepare(
        `select r.id as n, r.release_id as releaseId, r.game_id as gameId, r.build_id as buildId,
        r.game_slug as slug, g.delisted_at as delisted, g.release_state as state, g.published_release_id as current
        from game_health_release_events r left join games g on g.id = r.game_id where r.id > ? order by r.id`,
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
      if (row.slug?.startsWith('qa-')) {
        process.stdout.write(`release ${row.n}: not checked (ineligible)\n`);
        save(db, 'release', row.n);
        continue;
      }
      if (row.state !== 'released' || row.delisted) {
        if (
          !(await reportFailure(
            `P0 game health: ${row.gameId} became unavailable before release ${row.n} could be checked`,
          ))
        )
          throw new Error('could not report unavailable release');
        save(db, 'release', row.n);
        continue;
      }
      if (row.current !== row.releaseId) {
        if (
          !(await reportFailure(
            `P0 game health: ${row.gameId} release ${row.n} was superseded before it could be checked`,
          ))
        )
          throw new Error('could not report superseded release');
        save(db, 'release', row.n);
        continue;
      }
      const health = process.env.OGM_QA_GAME_HEALTH || join(repo, 'ops/bin/ogm-qa-game-health');
      const result = spawnSync(health, ['--repo', repo, '--game', row.gameId, '--build', row.buildId], {
        stdio: 'inherit',
      });
      // A failed game check writes a P0 itself; retain the cursor on startup/crash failures so a later sweep retries.
      if (result.status === 75 && !result.error) throw new HostStarvation();
      if (result.error || result.status === null || (result.status > 1 && result.status !== 3))
        throw new Error('health run did not finish');
      save(db, 'release', row.n);
    }
    const activationCursor =
      (
        db.prepare('select value from game_health_cursors where name = ?').get('activation') as
          { value: number } | undefined
      )?.value ?? 0;
    const activations = db
      .prepare(
        `select e.id as n, e.game_id as gameId, e.game_slug as slug, g.release_state as state, g.delisted_at as delisted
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
        save(db, 'activation', activation.n);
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
        if (result.status === 75 && !result.error) throw new HostStarvation();
        if (result.error || result.status === null || (result.status > 1 && result.status !== 3))
          throw new Error('activation health run did not finish');
      }
      save(db, 'activation', activation.n);
    }
  } finally {
    db.close();
  }
}
function save(db: DatabaseSync, name: string, value: number): void {
  db.prepare(
    'insert into game_health_cursors (name, value) values (?, ?) on conflict(name) do update set value = excluded.value',
  ).run(name, value);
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
    process.stderr.write('P0 release health: Executor attention unavailable; request retained\n');
    return false;
  }
}
class HostStarvation extends Error {}
async function run(): Promise<number> {
  let status = 0;
  try {
    await main();
  } catch (error) {
    if (error instanceof HostStarvation) {
      process.stderr.write('Game health inconclusive: host frame starvation or an API restart; retrying next minute\n');
      status = 75;
    } else {
      await reportFailure();
      status = 1;
    }
  }
  const repo = process.argv[2] === '--repo' && process.argv[3];
  if (repo && releaseChecksEnabled(readApiEnv())) {
    // A pending live health request must not strand an independent staged candidate.
    const result = spawnSync(
      process.execPath,
      [join(repo, 'ops/bin/ogm-qa-release-check.ts'), '--repo', repo, '--sweep'],
      { stdio: 'inherit' },
    );
    if (!status && (result.error || result.status !== 0)) status = 75;
  }
  return status;
}
run()
  .then((code) => {
    process.exitCode = code;
  })
  .catch(() => {
    process.exitCode = 1;
  });
