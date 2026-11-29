import { spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

function attentionPath(): string | undefined {
  if (process.env.OGM_QA_ATTENTION) return process.env.OGM_QA_ATTENTION;
  try {
    return (
      readFileSync(
        join(process.env.OGM_QA_ROOT || join(homedir(), '.local/state/ogm/qa'), 'attention-path'),
        'utf8',
      ).trim() || undefined
    );
  } catch {
    return undefined;
  }
}
function envFile(path: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/u)) {
    const match = /^([A-Z][A-Z0-9_]*)=(.*)$/u.exec(line);
    if (match) result[match[1]!] = match[2]!.replace(/^"(.*)"$/u, '$1');
  }
  return result;
}
function alert(path: string | undefined, message: string): void {
  const line = `P0 game health failed: ${message.replace(/[\x00-\x1f\x7f]+/gu, ' ')}`;
  process.stdout.write(`${line}\n`);
  if (path) appendFileSync(path, `${new Date().toISOString()} ${line}\n`, { mode: 0o600 });
}
function argsOf(argv: string[]): Record<string, string> {
  const args: Record<string, string> = {};
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i],
      value = argv[i + 1];
    if (!key || !['--repo', '--db', '--game', '--build', '--attention'].includes(key) || !value || key in args)
      throw new Error('invalid arguments');
    args[key] = value;
  }
  if (!args['--repo'] || (args['--build'] && !args['--game'])) throw new Error('invalid arguments');
  return args;
}

async function notifyConfigurationFailure(message: string): Promise<void> {
  try {
    const envDir = process.env.OGM_ENV_DIR || join(homedir(), '.config/ogm/env');
    const api = envFile(join(envDir, 'api.env'));
    if (!api.AIUR_API_URL || !api.AIUR_API_TOKEN) throw new Error('notification unavailable');
    const base = new URL(api.AIUR_API_URL);
    if (!['localhost', '127.0.0.1', '[::1]'].includes(base.hostname)) throw new Error('notification is not local');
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
      body: JSON.stringify({ kind: 'info', text: `P0 game health: ${message}` }),
    });
    if (!response.ok) throw new Error('notification rejected');
  } catch {
    process.stderr.write('P0 game health: Executor notification unavailable\n');
  }
}
type Row = { id: string; slug: string | null; build: string | null };
async function main(): Promise<number> {
  const args = argsOf(process.argv.slice(2));
  const attention = args['--attention'] || attentionPath();
  if (!attention) {
    process.stderr.write('P0 game health: Executor attention destination is not configured\n');
    await notifyConfigurationFailure('Executor attention destination is not configured');
    return 2;
  }
  // Check the destination before running a matrix; a failure cannot be treated as a delivered alert.
  try {
    appendFileSync(attention, '', { mode: 0o600 });
  } catch {
    process.stderr.write('P0 game health: Executor attention destination is not writable\n');
    await notifyConfigurationFailure('Executor attention destination is not writable');
    return 2;
  }
  const repo = args['--repo']!;
  try {
    const envDir = process.env.OGM_ENV_DIR || join(homedir(), '.config/ogm/env');
    let api: Record<string, string> = {};
    try {
      api = envFile(join(envDir, 'api.env'));
    } catch (error) {
      if (!args['--db']) throw error;
    }
    const db = new DatabaseSync(args['--db'] || join(api.OGM_DATA_DIR || '', 'ogm.sqlite3'), { readOnly: true });
    let rows: Row[];
    const releaseGate = api.OGM_ARTIFACT_RELEASE_GATE === 'true' || api.OGM_ARTIFACT_RELEASE_GATE === '1';
    try {
      // The release gate selects the release pointer; otherwise the running main branch is authoritative.
      const buildExpr = releaseGate
        ? `(select r.build_id from releases r where r.id = g.published_release_id and r.game_id = g.id)`
        : `(select br.latest_build_id from branches br where br.game_id = g.id and br.name = 'main')`;
      rows = db
        .prepare(
          `select g.id, g.slug, ${buildExpr} as build from games g where g.delisted_at is null and g.release_state = 'released' and (g.slug is null or g.slug not like 'qa-%') order by g.slug, g.id`,
        )
        .all() as Row[];
      if (args['--game']) {
        rows = rows.filter((row) => row.slug === args['--game'] || row.id === args['--game']);
        if (!rows.length) throw new Error('published game not found');
        if (args['--build']) {
          const exists = db
            .prepare('select 1 from builds where id = ? and game_id = ?')
            .get(args['--build'], rows[0]!.id);
          if (!exists) throw new Error('published build not found');
        }
      }
    } finally {
      db.close();
    }
    if (!rows.length) {
      alert(attention, 'no released games were found');
      return 1;
    }
    const gm = (process.env.OGM_QA_GM || `node ${join(repo, 'packages/gm-cli/dist/index.js')}`).trim().split(/\s+/u);
    let failed = false;
    for (const row of rows) {
      const slug = row.slug || row.id,
        build = args['--build'] || row.build;
      if (![row.id, slug, build || ''].every((value) => /^[A-Za-z0-9_-]+$/u.test(value))) {
        alert(attention, `${slug}: missing or invalid build or game identifier`);
        failed = true;
        continue;
      }
      for (const role of ['owner', 'player', 'family'])
        for (const device of ['iphone', 'android']) {
          const parent = join(repo, 'assets-local/review/app/game-health', build!, role, device);
          mkdirSync(parent, { recursive: true });
          const out = mkdtempSync(join(parent, 'run-'));
          const command = [
            ...gm.slice(1),
            'qa',
            'health-check',
            row.id,
            build!,
            '--role',
            role,
            '--device',
            device,
            '--out',
            out,
          ];
          if (args['--build'] && role === 'player' && (releaseGate || row.build === args['--build']))
            command.push('--expect-build');
          const result = spawnSync(gm[0]!, command, { cwd: repo, encoding: 'utf8', timeout: 540_000 });
          let failures: unknown[];
          try {
            const report = JSON.parse(readFileSync(join(out, 'health-check.json'), 'utf8')) as { failures?: unknown };
            if (!Array.isArray(report.failures)) throw new Error('invalid report');
            failures = report.failures;
          } catch {
            failures = ['check did not produce a valid report'];
          }
          if (result.status !== 0 || failures.length) {
            failed = true;
            const details =
              failures.map((item) => String(item).slice(0, 300)).join('; ') || `exit ${result.status ?? 'timeout'}`;
            alert(attention, `${slug} ${role}/${device}: ${details}; evidence ${out}`);
          } else process.stdout.write(`${slug} ${role}/${device}: ok\n`);
        }
    }
    process.stdout.write(`exit=${Number(failed)} qa-game-health\n`);
    return Number(failed);
  } catch (error) {
    try {
      alert(attention, `check failed to run: ${error instanceof Error ? error.name : 'Error'}`);
    } catch {
      await notifyConfigurationFailure('Executor attention destination became unavailable');
    }
    return 2;
  }
}
main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch(async () => {
    process.stderr.write('P0 game health: invalid arguments or notification failure\n');
    await notifyConfigurationFailure('the health check could not report its result');
    process.exitCode = 2;
  });
