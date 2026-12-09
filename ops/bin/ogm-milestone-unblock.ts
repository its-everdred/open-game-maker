// Lifts a ticket's hold label once a named player records a milestone in a game (core #2225).
// A ticket opts in with one line in its body:
//   <!-- ogm-unblock-on: game=<slug> save=<path>:<value> account=owner label=<hold label> [after=og#1,core#2] [min_release=<version>] -->
// The record is the player's own cloud save (save_revisions): a revision whose payload has <path> equal to <value>,
// written by the game's owner account on a published release that is at least min_release and was published after
// every `after` issue closed. QA accounts never count. The API keeps only a slot's last five revisions, so this runs
// every minute and acts on first sight.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { gunzipSync } from 'node:zlib';

const REPOS: Record<string, string> = { og: 'its-everdred/open-games', core: 'its-everdred/open-game-maker' };
const MARKER = /<!--\s*ogm-unblock-on:\s*([^]*?)\s*-->/u;

interface Marker {
  game: string;
  path: string[];
  value: string;
  account: 'owner';
  label: string;
  after: { repo: string; number: number }[];
  minRelease?: string;
}
interface Ticket {
  repo: string;
  number: number;
  body: string;
  labels: string[];
}
interface Win {
  userId: string;
  revision: number;
  slotId: string;
  savedAt: string;
  buildId: string;
  releaseId: string;
  version: string;
  seq: number;
  publishedAt: string;
}

function readEnv(path: string): Record<string, string> {
  const values: Record<string, string> = {};
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/u)) {
    const match = /^([A-Z][A-Z0-9_]*)=(.*)$/u.exec(line);
    if (match) values[match[1]!] = match[2]!.replace(/^"(.*)"$/u, '$1');
  }
  return values;
}

function parseMarker(body: string): Marker | string {
  const match = MARKER.exec(body);
  if (!match) return 'no marker';
  const fields: Record<string, string> = {};
  for (const part of match[1]!.split(/\s+/u)) {
    const eq = part.indexOf('=');
    if (eq > 0) fields[part.slice(0, eq)] = part.slice(eq + 1);
  }
  const save = /^([A-Za-z0-9_.]+):(.+)$/u.exec(fields.save ?? '');
  if (!fields.game || !save || !fields.label) return 'marker needs game, save=<path>:<value> and label';
  if (fields.account !== 'owner') return 'marker account must be owner';
  const after: Marker['after'] = [];
  for (const ref of (fields.after ?? '').split(',').filter(Boolean)) {
    const m = /^(og|core)#(\d+)$/u.exec(ref);
    if (!m) return `marker after entry ${ref} is not og#<n> or core#<n>`;
    after.push({ repo: REPOS[m[1]!]!, number: Number(m[2]) });
  }
  return {
    game: fields.game,
    path: save[1]!.split('.'),
    value: save[2]!,
    account: 'owner',
    label: fields.label,
    after,
    ...(fields.min_release ? { minRelease: fields.min_release } : {}),
  };
}

function savedValue(payload: Uint8Array, path: string[]): unknown {
  const bytes = payload[0] === 0x1f && payload[1] === 0x8b ? gunzipSync(payload) : Buffer.from(payload);
  const save = JSON.parse(bytes.toString('utf8')) as { data?: unknown };
  let value: unknown = save.data;
  for (const key of path) {
    if (!value || typeof value !== 'object') return undefined;
    value = (value as Record<string, unknown>)[key];
  }
  return value;
}

/** The owner's saves that show the milestone on a published release, oldest first. */
function findWins(db: DatabaseSync, marker: Marker, qaEmails: string[]): Win[] | string {
  const game = db.prepare('select id, owner_id as ownerId from games where slug = ?').get(marker.game) as
    { id: string; ownerId: string } | undefined;
  if (!game) return `game ${marker.game} not found`;
  const owner = db.prepare('select email from user where id = ?').get(game.ownerId) as { email: string } | undefined;
  const email = owner?.email.toLowerCase() ?? '';
  const qa = db.prepare('select 1 from qa_users where lower(email) = ?').get(email);
  if (!owner || qa || qaEmails.includes(email)) return 'game owner is a QA account';
  let minSeq = 0;
  if (marker.minRelease) {
    const min = db
      .prepare('select seq from releases where game_id = ? and version = ?')
      .get(game.id, marker.minRelease) as { seq: number } | undefined;
    if (!min) return `release ${marker.minRelease} not published yet`;
    minSeq = min.seq;
  }
  const rows = db
    .prepare(
      `select s.user_id as userId, s.revision, s.slot_id as slotId, s.created_at as savedAt, s.build_id as buildId,
        s.payload, r.id as releaseId, r.version, r.seq, r.published_at as publishedAt
       from save_revisions s join releases r on r.game_id = s.game_id and r.build_id = s.build_id
       where s.game_id = ? and s.user_id = ? and r.seq >= ? order by s.created_at, s.revision`,
    )
    .all(game.id, game.ownerId, minSeq) as unknown as (Win & { payload: Uint8Array })[];
  const wins: Win[] = [];
  for (const { payload, ...row } of rows) {
    let value: unknown;
    try {
      value = savedValue(payload, marker.path);
    } catch {
      continue;
    }
    if (String(value) === marker.value) wins.push(row);
  }
  return wins;
}

function gh(args: string[]): string {
  const result = spawnSync(process.env.OGM_GH || 'gh', args, { encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`gh ${args.slice(0, 2).join(' ')} failed: ${result.stderr.trim()}`);
  return result.stdout;
}

function openTickets(): Ticket[] {
  const repoArgs = Object.values(REPOS).flatMap((repo) => ['--repo', repo]);
  const found = JSON.parse(
    gh([
      'search',
      'issues',
      'ogm-unblock-on',
      ...repoArgs,
      '--state',
      'open',
      '--limit',
      '100',
      '--json',
      'repository,number,body,labels',
    ]),
  ) as { repository: { nameWithOwner: string }; number: number; body: string; labels: { name: string }[] }[];
  return found.map((issue) => ({
    repo: issue.repository.nameWithOwner,
    number: issue.number,
    body: issue.body,
    labels: issue.labels.map((label) => label.name),
  }));
}

/** When every `after` issue closed, or why the milestone cannot count yet. */
function afterTime(marker: Marker): string | { notYet: string } {
  let latest = '';
  for (const ref of marker.after) {
    const issue = JSON.parse(gh(['issue', 'view', String(ref.number), '-R', ref.repo, '--json', 'state,closedAt'])) as {
      state: string;
      closedAt: string | null;
    };
    if (issue.state !== 'CLOSED' || !issue.closedAt) return { notYet: `${ref.repo}#${ref.number} is still open` };
    if (issue.closedAt > latest) latest = issue.closedAt;
  }
  return latest;
}

function checkTicket(db: DatabaseSync, ticket: Ticket, qaEmails: string[], dryRun: boolean): string {
  const name = `${ticket.repo}#${ticket.number}`;
  const marker = parseMarker(ticket.body);
  if (typeof marker === 'string') return `${name}: skipped (${marker})`;
  if (!ticket.labels.includes(marker.label)) return `${name}: done (${marker.label} already off)`;
  const wins = findWins(db, marker, qaEmails);
  if (typeof wins === 'string') return `${name}: not yet (${wins})`;
  if (wins.length === 0)
    return `${name}: not yet (no owner save with ${marker.path.join('.')}=${marker.value} on a qualifying release)`;
  const after = afterTime(marker);
  if (typeof after !== 'string') return `${name}: not yet (${after.notYet})`;
  const win = wins.find((candidate) => candidate.publishedAt > after);
  if (!win) return `${name}: not yet (owner milestone only on releases published before the fixes closed)`;
  const evidence =
    `Milestone recorded: the ${marker.game} owner account saved \`${marker.path.join('.')}=${marker.value}\` ` +
    `at ${win.savedAt} on release ${win.version} (${win.releaseId}, build ${win.buildId}, published ${win.publishedAt}; ` +
    `save slot ${win.slotId} revision ${win.revision})` +
    (marker.after.length ? `, after ${marker.after.map((ref) => `${ref.repo}#${ref.number}`).join(', ')} closed` : '') +
    `. Removing \`${marker.label}\` (ogm-milestone-unblock, core #2225).`;
  if (dryRun) return `${name}: would unblock: ${evidence}`;
  gh(['issue', 'edit', String(ticket.number), '-R', ticket.repo, '--remove-label', marker.label]);
  gh(['issue', 'comment', String(ticket.number), '-R', ticket.repo, '--body', evidence]);
  return `${name}: unblocked: ${evidence}`;
}

function main(): void {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  if (args.some((arg) => arg !== '--dry-run')) throw new Error('usage: ogm-milestone-unblock [--dry-run]');
  const api = readEnv(join(process.env.OGM_ENV_DIR || join(homedir(), '.config/ogm/env'), 'api.env'));
  if (!api.OGM_DATA_DIR) throw new Error('missing data directory');
  const dbPath = join(api.OGM_DATA_DIR, 'ogm.sqlite3');
  if (!existsSync(dbPath)) throw new Error('database unavailable');
  const qaEmails = (api.OGM_QA_EMAILS ?? '')
    .split(',')
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  const tickets = openTickets();
  const db = new DatabaseSync(dbPath, { readOnly: true });
  let failed = false;
  try {
    for (const ticket of tickets) {
      try {
        const line = checkTicket(db, ticket, qaEmails, dryRun);
        if (!line.endsWith('(no marker)')) process.stdout.write(`${line}\n`);
      } catch (error) {
        failed = true;
        process.stdout.write(`${ticket.repo}#${ticket.number}: check failed: ${(error as Error).message}\n`);
      }
    }
  } finally {
    db.close();
  }
  if (failed) process.exitCode = 1;
}

main();
