import type { Principal } from '@ogm/contracts';
import { hasAgentProof } from './agent-proof.js';
import type { Sqlite } from '@ogm/db';

import type { Resolver } from '../app/registry.js';
import type { Auth } from './auth.js';

type Membership = { family_id: string; role: string; capability: string };
const FALLBACK_DISPLAY_NAME = 'Player';

// OGM-012 owns `family_members`; until its migration lands every user is a familyless player.
function membership(sqlite: Sqlite, userId: string): Membership | undefined {
  const table = sqlite.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'family_members'").get();
  if (!table) return undefined;
  return sqlite
    .prepare<[string], Membership>('SELECT family_id, role, capability FROM family_members WHERE user_id = ? LIMIT 1')
    .get(userId);
}

// Recover an email-bound invitation after the join page failed. Ambiguous families require the link.
function recoverMembership(sqlite: Sqlite, userId: string, email: string, role: string): void {
  sqlite.transaction(() => {
    if (membership(sqlite, userId)) return;
    const now = new Date().toISOString();
    const invites = sqlite
      .prepare(
        `SELECT id, family_id, capability FROM invitations
      WHERE kind = 'member' AND lower(email) = ? AND accepted_at IS NULL AND revoked_at IS NULL
        AND expires_at > ? ORDER BY created_at DESC`,
      )
      .all(email, now) as { id: string; family_id: string; capability: string }[];
    if (
      !invites.length ||
      new Set(invites.map((invite) => invite.family_id)).size !== 1 ||
      new Set(invites.map((invite) => invite.capability)).size !== 1
    )
      return;
    const invite = invites[0]!;
    const capability = role === 'player' ? 'player' : invite.capability;
    sqlite
      .prepare(
        "INSERT INTO family_members (family_id, user_id, role, capability, joined_at) VALUES (?, ?, 'member', ?, ?)",
      )
      .run(invite.family_id, userId, capability, now);
    sqlite
      .prepare(
        `UPDATE invitations SET accepted_at = ?, accepted_by = ? WHERE kind = 'member'
        AND family_id = ? AND lower(email) = ? AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > ?`,
      )
      .run(now, userId, invite.family_id, email, now);
  })();
}

export function sessionDisplayName(name: string, email: string): string {
  const trimmed = name.trim().slice(0, 40);
  return trimmed && trimmed.toLowerCase() !== email.trim().toLowerCase() ? trimmed : FALLBACK_DISPLAY_NAME;
}

export type RoleLookup = (email: string) => 'player' | 'maker' | 'admin' | 'qa' | null;

// A session cookie or `Authorization: Bearer <session token>` (bearer plugin) becomes a `user`. The
// allow list decides whether the address may sign in at all and which role it holds. `maintainers` is the operator's break-glass set from
// `OGM_MAINTAINER_EMAILS`, kept as its own audited platform role.
export function sessionResolver(
  auth: Auth,
  sqlite: Sqlite,
  roleFor: RoleLookup,
  maintainers: ReadonlySet<string> = new Set(),
): Resolver {
  return async (c) => {
    const session = await auth.api.getSession({ headers: c.req.raw.headers });
    if (!session) return null;
    const email = session.user.email.trim().toLowerCase();
    const role = roleFor(email);
    if (role === null) return null;
    c.set('agentAuthenticated', hasAgentProof(c.get('deps').db, session.session.id, session.user.id));

    let member = membership(sqlite, session.user.id);
    if (!member && session.user.emailVerified) {
      recoverMembership(sqlite, session.user.id, email, role);
      member = membership(sqlite, session.user.id);
    }
    // Listed games are every account's (core#2270), so generated hide defaults from the family era go at sign-in
    // for every role. Generated defaults have no audit record; preserve deliberate access changes.
    const generated = `email = ? AND access = 'hide' AND NOT EXISTS
      (SELECT 1 FROM game_access_audit a WHERE a.game_id = game_access.game_id AND a.email = game_access.email)`;
    if (sqlite.prepare(`SELECT 1 FROM game_access WHERE ${generated} LIMIT 1`).get(email)) {
      sqlite.prepare(`DELETE FROM game_access WHERE ${generated}`).run(email);
    }
    const platformRole: Extract<Principal, { kind: 'user' }>['platformRole'] =
      role === 'qa' ? 'qa' : maintainers.has(email) ? 'maintainer' : role === 'admin' ? 'admin' : 'none';
    return {
      kind: 'user',
      userId: session.user.id,
      displayName: sessionDisplayName(session.user.name, session.user.email),
      familyId: member?.family_id ?? '',
      platformRole,
      // The allow list alone sets the account type (Kevin 2026-12-09: player, maker, admin; no families).
      capability: role === 'player' ? 'player' : 'creator',
    };
  };
}
