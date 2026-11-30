import { and, eq, sql } from 'drizzle-orm';
import { schema, type Db } from '@ogm/db';
import { HttpError } from '../app/errors.js';
import { normalizeEmail } from '../auth/access.js';
import type { Auth } from '../auth/auth.js';
import { mintQaSession } from './account.js';

type HealthRole = 'qa' | 'player' | 'family';

// Dedicated health accounts are never borrowed from existing users. The marker also makes retries safe.
export async function healthSession(
  db: Db,
  auth: Auth,
  input: { email: string; role: HealthRole; gameId?: string; maintainers: ReadonlySet<string> },
) {
  const email = normalizeEmail(input.email);
  if (input.maintainers.has(email)) throw new HttpError(409, 'qa_email_in_use');
  const game =
    input.role === 'family' && input.gameId
      ? db.select().from(schema.games).where(eq(schema.games.id, input.gameId)).get()
      : undefined;
  if ((input.role === 'family') !== Boolean(game)) throw new HttpError(400, 'qa_game_invalid');
  const key = `qa-health-account:${email}`;
  const saved = db.select().from(schema.appMeta).where(eq(schema.appMeta.key, key)).get();
  if (saved) {
    const state = JSON.parse(saved.value) as { userId: string; role: HealthRole; familyId: string | null };
    if (state.role !== input.role || state.familyId !== (game?.familyId ?? null))
      throw new HttpError(409, 'qa_account_mismatch');
    const user = db
      .select()
      .from(schema.user)
      .where(and(eq(schema.user.id, state.userId), eq(schema.user.email, email)))
      .get();
    const allowed = db.select().from(schema.allowedUsers).where(eq(schema.allowedUsers.email, email)).get();
    const marker = db.select().from(schema.qaUsers).where(eq(schema.qaUsers.email, email)).get();
    if (!user || allowed?.role !== 'player' || Boolean(marker) !== (input.role === 'qa'))
      throw new HttpError(409, 'qa_account_mismatch');
    if (
      game &&
      !db
        .select()
        .from(schema.familyMembers)
        .where(
          and(
            eq(schema.familyMembers.userId, user.id),
            eq(schema.familyMembers.familyId, game.familyId),
            eq(schema.familyMembers.capability, 'player'),
          ),
        )
        .get()
    )
      throw new HttpError(409, 'qa_account_mismatch');
    return { email, ...(await mintQaSession(auth, user.id)) };
  }
  if (
    db.select().from(schema.allowedUsers).where(eq(schema.allowedUsers.email, email)).get() ||
    db
      .select()
      .from(schema.user)
      .where(sql`lower(${schema.user.email}) = ${email}`)
      .get()
  )
    throw new HttpError(409, 'qa_email_in_use');
  db.insert(schema.allowedUsers)
    .values({ email, role: 'player', addedBy: 'qa-health', addedAt: new Date().toISOString() })
    .run();
  let userId: string | undefined;
  try {
    if (input.role === 'qa') db.insert(schema.qaUsers).values({ email }).run();
    const ctx = await auth.$context;
    userId = (
      await ctx.internalAdapter.createUser({ email, name: 'Health QA', emailVerified: true }, { method: 'admin' })
    ).id;
    if (game)
      db.insert(schema.familyMembers)
        .values({
          familyId: game.familyId,
          userId,
          role: 'member',
          capability: 'player',
          joinedAt: new Date().toISOString(),
        })
        .run();
    db.insert(schema.appMeta)
      .values({ key, value: JSON.stringify({ userId, role: input.role, familyId: game?.familyId ?? null }) })
      .run();
    return { email, ...(await mintQaSession(auth, userId)) };
  } catch (error) {
    if (userId) {
      db.delete(schema.familyMembers).where(eq(schema.familyMembers.userId, userId)).run();
      db.delete(schema.user).where(eq(schema.user.id, userId)).run();
    }
    db.delete(schema.allowedUsers).where(eq(schema.allowedUsers.email, email)).run();
    db.delete(schema.appMeta).where(eq(schema.appMeta.key, key)).run();
    throw error;
  }
}
