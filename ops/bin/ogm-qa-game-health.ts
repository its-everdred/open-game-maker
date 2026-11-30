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

type Row = { id: string; slug: string | null; build: string | null };
async function main(): Promise<number> {
  const args = argsOf(process.argv.slice(2));
  const attention = args['--attention'] || attentionPath();
  if (!attention) {
    process.stderr.write('P0 game health: Executor attention destination is not configured\n');
    return 2;
  }
  // Check the destination before running a matrix; a failure cannot be treated as a delivered alert.
  try {
    appendFileSync(attention, '', { mode: 0o600 });
  } catch {
    process.stderr.write('P0 game health: Executor attention destination is not writable\n');
    return 2;
  }
  const repo = args['--repo']!;
  try {
    const envDir = process.env.OGM_ENV_DIR || join(homedir(), '.config/ogm/env');
    let hook: Record<string, string> = {};
    try {
      hook = envFile(join(envDir, 'qa-hook.env'));
    } catch {}
    const holds = (process.env.OGM_QA_HEALTH_HOLDS ?? hook.OGM_QA_HEALTH_HOLDS ?? '').split(/[\s,]+/u).filter(Boolean);
    if (holds.some((hold) => !/^[A-Za-z0-9_-]+$/u.test(hold))) throw new Error('invalid health hold');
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
        if (!rows.length) {
          const comingSoon = db
            .prepare(
              "select 1 from games where (id = ? or slug = ?) and release_state = 'coming_soon' and delisted_at is null",
            )
            .get(args['--game'], args['--game']);
          if (comingSoon) {
            process.stdout.write('coming-soon game: health check deferred until activation\n');
            return 0;
          }
          throw new Error('published game not found');
        }
        if (args['--build'] && !holds.includes(rows[0]!.id) && !(rows[0]!.slug && holds.includes(rows[0]!.slug))) {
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
    rows = rows.filter((row) => {
      if (!holds.includes(row.id) && (!row.slug || !holds.includes(row.slug))) return true;
      process.stdout.write(`${row.slug || row.id}: health check skipped (on hold)\n`);
      return false;
    });
    if (!rows.length) return 0;
    const gm = (process.env.OGM_QA_GM || `node ${join(repo, 'packages/gm-cli/dist/index.js')}`).trim().split(/\s+/u);
    let failed = false;
    for (const row of rows) {
      const identities = new Map<string, string>();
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
          let actualRole: string | undefined;
          try {
            const report = JSON.parse(readFileSync(join(out, 'health-check.json'), 'utf8')) as {
              failures?: unknown;
              actualRole?: unknown;
              sessionUserHash?: unknown;
            };
            if (!Array.isArray(report.failures)) throw new Error('invalid report');
            failures = report.failures;
            if (result.status === 0 && failures.length === 0) {
              if (typeof report.sessionUserHash !== 'string' || !/^[0-9a-f]{64}$/u.test(report.sessionUserHash)) {
                failures.push('session identity was not recorded');
              } else {
                const previous = identities.get(role);
                if (previous && previous !== report.sessionUserHash)
                  failures.push('role uses different accounts across devices');
                if ([...identities].some(([otherRole, hash]) => otherRole !== role && hash === report.sessionUserHash))
                  failures.push('two role legs use the same account');
                identities.set(role, report.sessionUserHash);
              }
            }
            if (
              typeof report.actualRole === 'string' &&
              ['qa', 'owner', 'player', 'family'].includes(report.actualRole)
            )
              actualRole = report.actualRole;
          } catch {
            failures = ['check did not produce a valid report'];
          }
          if (result.status !== 0 || failures.length) {
            failed = true;
            const details =
              failures.map((item) => String(item).slice(0, 300)).join('; ') || `exit ${result.status ?? 'timeout'}`;
            alert(
              attention,
              `${slug} ${role}/${device}: ${details}; session role: ${actualRole ?? 'unknown'}; evidence ${out}`,
            );
          } else process.stdout.write(`${slug} ${role}/${device}: ok (session role: ${actualRole ?? 'unknown'})\n`);
        }
    }
    process.stdout.write(`exit=${Number(failed)} qa-game-health\n`);
    return Number(failed);
  } catch (error) {
    try {
      alert(attention, `check failed to run: ${error instanceof Error ? error.name : 'Error'}`);
    } catch {}
    return 2;
  }
}
main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch(async () => {
    process.stderr.write('P0 game health: invalid arguments or notification failure\n');
    process.exitCode = 2;
  });
