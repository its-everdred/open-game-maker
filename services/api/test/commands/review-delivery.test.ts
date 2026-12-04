import { describe, expect, it, vi } from 'vitest';
import type { AiurClient } from '@ogm/aiur-client';
import { makeDeps } from '../helpers.js';
import {
  deliverReview,
  queueReviewDelivery,
  reconcileReviewDeliveries,
  coreReviewHistory,
  type ReviewDelivery,
} from '../../src/commands/review-delivery.js';

const input: ReviewDelivery = {
  source: { kind: 'game', id: 'game' },
  repo: { owner: 'owner', name: 'repo' },
  ticket: '12',
  decisionId: 'decision',
  version: 1,
  principal: 'creator',
  response: 'answer',
  text: 'Blue, with more contrast',
};

describe('review delivery', () => {
  it('retries a confirmed answer after a failed rework without delivering another answer', async () => {
    const deps = makeDeps();
    deps.registry.reviewHold = vi.fn().mockResolvedValue(false);
    deps.registry.reviewLabels = vi.fn().mockResolvedValue(['agent:human-review']);
    const rework = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
    const decision = vi
      .fn()
      .mockResolvedValue({ answer: { actor: { kind: 'operator', id: 'creator' }, custom_response: 'answer' } });
    const ticketTranscript = vi.fn().mockResolvedValue({ events: [], nextCursor: null });
    const client = { rework, decision, ticketTranscript } as unknown as AiurClient;
    deps.aiurClientForGame = vi.fn().mockResolvedValue(client);
    const id = queueReviewDelivery(deps, input);
    await expect(deliverReview(deps, id, input, client)).rejects.toThrow('offline');
    vi.mocked(deps.registry.reviewLabels).mockResolvedValue(['agent:in-progress']);
    await reconcileReviewDeliveries(deps);
    await reconcileReviewDeliveries(deps);
    queueReviewDelivery(deps, input);
    await reconcileReviewDeliveries(deps);
    expect(rework).toHaveBeenCalledTimes(2);
    expect(rework.mock.calls[1]).toEqual(rework.mock.calls[0]);
    expect(rework).toHaveBeenLastCalledWith(
      '12',
      expect.stringContaining(input.text),
      expect.stringMatching(/^review-/),
    );
  });
  it('retains incomplete answer projections and rejects a confirmed competing answer', async () => {
    const deps = makeDeps();
    deps.registry.reviewHold = vi.fn().mockResolvedValue(false);
    deps.registry.reviewLabels = vi.fn().mockResolvedValue(['agent:in-progress']);
    const message = vi.fn().mockResolvedValue({});
    const decision = vi
      .fn()
      .mockResolvedValueOnce({ answer: {} })
      .mockResolvedValueOnce({ answer: { actor: { kind: 'operator', id: 'creator' }, custom_response: 'answer' } });
    deps.aiurClientForGame = vi.fn().mockResolvedValue({ decision, message });
    queueReviewDelivery(deps, input);
    await reconcileReviewDeliveries(deps);
    expect(message).not.toHaveBeenCalled();
    await reconcileReviewDeliveries(deps);
    expect(message).toHaveBeenCalledOnce();
    const other = { ...input, decisionId: 'other' };
    decision.mockResolvedValue({
      answer: { actor: { kind: 'operator', id: 'someone-else' }, custom_response: 'answer' },
    });
    queueReviewDelivery(deps, other);
    await reconcileReviewDeliveries(deps);
    await reconcileReviewDeliveries(deps);
    expect(message).toHaveBeenCalledOnce();
  });
  it('sends a running worker an idempotent message', async () => {
    const deps = makeDeps();
    deps.registry.reviewHold = vi.fn().mockResolvedValue(false);
    deps.registry.reviewLabels = vi.fn().mockResolvedValue(['agent:in-progress']);
    const message = vi.fn().mockResolvedValue({});
    const client = { message } as unknown as AiurClient;
    const id = queueReviewDelivery(deps, input);
    await deliverReview(deps, id, input, client);
    expect(message).toHaveBeenCalledWith('12', input.text, expect.stringMatching(/^review-/), expect.any(AbortSignal));
  });
  it('does not repeat a rework already consumed after a lost response', async () => {
    const deps = makeDeps();
    deps.registry.reviewHold = vi.fn().mockResolvedValue(false);
    deps.registry.reviewLabels = vi.fn().mockResolvedValue(['agent:human-review']);
    const rework = vi.fn().mockRejectedValue(new Error('response lost'));
    const decision = vi
      .fn()
      .mockResolvedValue({ answer: { actor: { kind: 'operator', id: 'creator' }, custom_response: 'answer' } });
    const ticketTranscript = vi.fn().mockImplementation(async () => ({
      events: [{ body: rework.mock.calls[0]![1], turn_id: 'run-1' }],
      nextCursor: null,
    }));
    const client = { rework, decision, ticketTranscript } as unknown as AiurClient;
    deps.aiurClientForGame = vi.fn().mockResolvedValue(client);
    await expect(deliverReview(deps, queueReviewDelivery(deps, input), input, client)).rejects.toThrow('response lost');
    await reconcileReviewDeliveries(deps);
    await reconcileReviewDeliveries(deps);
    expect(rework).toHaveBeenCalledOnce();
  });
  it('keeps core review history scoped to its repository', async () => {
    const deps = makeDeps();
    deps.registry.reviewHold = vi.fn().mockResolvedValue(false);
    deps.registry.reviewLabels = vi.fn().mockResolvedValue(['agent:in-progress']);
    const core = { ...input, source: { kind: 'core' as const, id: 'core' } };
    const client = { message: vi.fn().mockResolvedValue({}) } as unknown as AiurClient;
    await deliverReview(deps, queueReviewDelivery(deps, core), core, client);
    expect(coreReviewHistory(deps, 'core', core.repo, core.ticket)).toHaveLength(1);
    expect(coreReviewHistory(deps, 'core', { owner: 'owner', name: 'other' }, core.ticket)).toHaveLength(0);
  });
});
