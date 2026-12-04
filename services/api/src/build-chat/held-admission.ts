import { AiurConfigError, AiurHttpError } from '@ogm/aiur-client';

// A held start itself is not idempotent upstream. The store must durably claim
// creation before the network call and never automatically reclaim it after a crash.
export type HeldIdentity = { conversation_id: string; ticket: string };
export type HeldAdmissionState =
  { phase: 'new' } | { phase: 'creating' } | { phase: 'held' | 'sent' | 'released'; held: HeldIdentity };

export interface HeldAdmissionStore {
  read(): Promise<HeldAdmissionState>;
  // Atomically change new -> creating; false means another request already claimed it.
  claim(): Promise<boolean>;
  // Only release the claim when Aiur rejected the request before dispatch.
  resetRejectedClaim(): Promise<void>;
  // Clear only the same upstream identity after Aiur confirms it expired.
  resetExpired(held: HeldIdentity): Promise<void>;
  // These writes must be durable before they resolve and must not regress a later phase.
  recordHeld(held: HeldIdentity): Promise<void>;
  recordSent(held: HeldIdentity): Promise<void>;
  recordReleased(held: HeldIdentity): Promise<void>;
}

type HeldClient = {
  startHeldConversation(ref: string, signal?: AbortSignal): Promise<HeldIdentity>;
  heldConversation(id: string, signal?: AbortSignal): Promise<{ status: string }>;
  setSpendCap(
    ticket: string,
    amount: string,
    signal?: AbortSignal,
  ): Promise<{ cap_amount: string; state: 'active' | 'unavailable' | 'budget_exhausted' }>;
  messageHeldConversation(
    id: string,
    text: string,
    messageId: string,
    signal?: AbortSignal,
  ): Promise<{ request_id: string; warning?: 'outcome_unknown' }>;
  releaseHeldConversation(id: string, signal?: AbortSignal): Promise<unknown>;
};

type HeldInput = {
  privateContextRef: string;
  messageId: string;
  text: string;
  capUsd: string;
  contextMessageId: string;
  contextText: string;
  authorize: () => void;
};

// The caller first reserves budget and persists the exact input with its own idempotency key.
// The creation fence prevents a lost response from causing a second upstream issue.
export async function startHeldWorker(
  store: HeldAdmissionStore,
  client: HeldClient,
  input: HeldInput,
): Promise<HeldIdentity> {
  let state = await store.read();
  const recoveringSent = state.phase === 'sent';
  if (state.phase === 'new') {
    if (!(await store.claim())) throw new Error('start_outcome_unknown');
    let held: HeldIdentity;
    try {
      held = await client.startHeldConversation(input.privateContextRef, AbortSignal.timeout(10_000));
    } catch (error) {
      if (
        error instanceof AiurConfigError ||
        (error instanceof AiurHttpError &&
          ([401, 403, 405].includes(error.status) ||
            (error.status === 404 && ['http_404', 'not_found'].includes(error.code))))
      )
        await store.resetRejectedClaim();
      throw error;
    }
    await store.recordHeld(held);
    state = { phase: 'held', held };
  }
  if (state.phase === 'creating') throw new Error('start_outcome_unknown');
  try {
    if (state.phase === 'held') {
      const cap = await client.setSpendCap(state.held.ticket, input.capUsd, AbortSignal.timeout(10_000));
      if (
        cap.state !== 'active' ||
        Math.round(Number(cap.cap_amount) * 1_000_000) !== Math.round(Number(input.capUsd) * 1_000_000)
      )
        throw new Error('spend_cap_unconfirmed');
      input.authorize();
      const context = await client.messageHeldConversation(
        state.held.conversation_id,
        input.contextText,
        input.contextMessageId,
        AbortSignal.timeout(10_000),
      );
      if (context.warning === 'outcome_unknown') throw new Error('message_delivery_unknown');
      input.authorize();
      const result = await client.messageHeldConversation(
        state.held.conversation_id,
        input.text,
        input.messageId,
        AbortSignal.timeout(10_000),
      );
      if (result.warning === 'outcome_unknown') throw new Error('message_delivery_unknown');
      await store.recordSent(state.held);
      state = { phase: 'sent', held: state.held };
    }
    if (state.phase === 'sent') {
      if (recoveringSent) {
        input.authorize();
        const context = await client.messageHeldConversation(
          state.held.conversation_id,
          input.contextText,
          input.contextMessageId,
          AbortSignal.timeout(10_000),
        );
        if (context.warning === 'outcome_unknown') throw new Error('message_delivery_unknown');
      }
      input.authorize();
      await client.releaseHeldConversation(state.held.conversation_id, AbortSignal.timeout(10_000));
      await store.recordReleased(state.held);
    }
    return state.held;
  } catch (error) {
    if (error instanceof AiurHttpError && error.status === 410 && error.code === 'conversation_expired') {
      const current = await client.heldConversation(state.held.conversation_id, AbortSignal.timeout(10_000));
      if (current.status === 'expired') await store.resetExpired(state.held);
    }
    throw error;
  }
}
