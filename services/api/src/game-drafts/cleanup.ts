import type { AppDeps } from '../app/types.js';
import { gameDrafts, type GameDraft } from '../new-game/drafts.js';
import { updateQaState } from '../qa/state.js';
import { isQaVoiceFixture } from '../qa/voice.js';
import { schema } from '@ogm/db';
import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import { withJobDispatchLock } from '@ogm/builder';

export async function discardGameDraft(deps: AppDeps, draft: GameDraft): Promise<void> {
  return withJobDispatchLock(`draft:${draft.id}`, async () => {
    const current = gameDrafts.get(deps.db, draft.id);
    if (current) await discardLocked(deps, current);
  });
}

async function discardLocked(deps: AppDeps, draft: GameDraft): Promise<void> {
  const qaVoiceFixture = isQaVoiceFixture(draft);
  await closeDraftAssistant(deps, draft);
  const jobId = `draft:${draft.id}`;
  let discarded = false;
  deps.sqlite
    .transaction(() => {
      deps.db
        .update(schema.draftBudget)
        .set({ settledAt: new Date().toISOString() })
        .where(eq(schema.draftBudget.draftId, draft.id))
        .run();
      if (!gameDrafts.deleteUnfinished(deps.db, draft.id)) {
        const latest = gameDrafts.get(deps.db, draft.id);
        if (latest && latest.gameId !== null) gameDrafts.clearTicket(deps.db, draft.id);
        return;
      }
      deps.sqlite.prepare('DELETE FROM build_chat_attachments WHERE job_id = ?').run(jobId);
      deps.sqlite.prepare('DELETE FROM build_chat_messages WHERE job_id = ?').run(jobId);
      deps.sqlite.prepare('DELETE FROM build_chat_workspaces WHERE job_id = ?').run(jobId);
      discarded = true;
    })
    .immediate();
  if (qaVoiceFixture && discarded) {
    updateQaState(deps.db, (qa) => {
      if (qa.voiceDraftId === draft.id) {
        delete qa.voiceDraftId;
        delete qa.voiceDraftRun;
      }
    });
  }
}

async function closeDraftAssistant(deps: AppDeps, draft: GameDraft): Promise<void> {
  if (isQaVoiceFixture(draft)) return;
  if (!draft.ticketRepo) return;
  const assistant = deps.registry.draftScopeAssistant;
  if (!assistant) throw new Error('draft_scope_close_unavailable');
  await assistant.close({
    repo: draft.ticketRepo,
    draftId: draft.id,
    ...(draft.ticketNumber === null ? {} : { ticket: String(draft.ticketNumber) }),
  });
}

export async function sweepExpiredDrafts(deps: AppDeps, now = new Date()): Promise<void> {
  // Drafts dispatched before the reservation migration have no verified spend cap.
  // Stop them before admitting new agent work; retries leave the public play API available.
  for (const draft of legacyDrafts(deps)) {
    try {
      await discardGameDraft(deps, draft);
    } catch (error) {
      deps.log({ event: 'draft-scope-cleanup-failed', draftId: draft.id, error: (error as Error).name });
    }
  }
  for (const draft of gameDrafts.expired(deps.db, now)) {
    try {
      if (draft.gameId !== null) {
        await withJobDispatchLock(`draft:${draft.id}`, async () => {
          const current = gameDrafts.get(deps.db, draft.id);
          if (!current) return;
          await closeDraftAssistant(deps, current);
          deps.db
            .update(schema.draftBudget)
            .set({ settledAt: new Date().toISOString() })
            .where(eq(schema.draftBudget.draftId, draft.id))
            .run();
          gameDrafts.clearTicket(deps.db, draft.id, now.toISOString());
        });
      } else {
        await discardGameDraft(deps, draft);
      }
    } catch (error) {
      deps.log({ event: 'draft-scope-cleanup-failed', draftId: draft.id, error: (error as Error).name });
    }
  }
}

export function legacyDrafts(deps: AppDeps): GameDraft[] {
  return deps.db
    .select({ draft: schema.gameDrafts })
    .from(schema.gameDrafts)
    .leftJoin(schema.draftBudget, eq(schema.gameDrafts.id, schema.draftBudget.draftId))
    .where(and(isNotNull(schema.gameDrafts.ticketRepo), isNull(schema.draftBudget.draftId)))
    .all()
    .map(({ draft }) => draft)
    .filter((draft) => !isQaVoiceFixture(draft));
}

export function startDraftCleanup(deps: AppDeps, intervalMs = 60_000): () => void {
  let running = false;
  const sweep = async () => {
    if (running) return;
    running = true;
    try {
      await sweepExpiredDrafts(deps);
    } finally {
      running = false;
    }
  };
  const timer = setInterval(() => void sweep(), intervalMs);
  timer.unref();
  void sweep();
  return () => clearInterval(timer);
}
