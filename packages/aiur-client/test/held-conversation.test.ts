import { describe, expect, it, vi } from 'vitest';

import { AiurContractError, createAiurClient } from '../src/index.js';

const daemon = { baseUrl: 'http://127.0.0.1:4000', token: 'secret' };
const id = 'held-12345678-1234-1234-1234-123456789abc';
const held = {
  conversation_id: id,
  private_context_ref: 'ogm:context-1',
  status: 'held',
  expires_at_ms: 12345,
  ticket: '42',
  url: 'https://example.invalid/issues/42',
  status_url: `/api/v1/agent-conversations/${id}`,
  release: `/api/v1/agent-conversations/${id}/release`,
  messages: `/api/v1/agent-conversations/${id}/messages`,
  thread: '/api/v1/42/thread',
  ticket_status: '/api/v1/42',
  spend_cap: '/api/v1/42/spend-cap',
};

describe('held private agent conversations', () => {
  it('starts with only an opaque reference, validates the result, and never sends private content', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(Response.json(held, { status: 201 }));
    const client = createAiurClient(daemon, fetchImpl);
    await expect(client.startHeldConversation('ogm:context-1')).resolves.toEqual(held);
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe(`${daemon.baseUrl}/api/v1/agent-conversations/held`);
    expect(JSON.parse(String(init?.body))).toEqual({ private_context_ref: 'ogm:context-1' });
    expect(new Headers(init?.headers).get('x-aiur-request')).toBe('1');
    expect(new Headers(init?.headers).get('authorization')).toBe('Bearer secret');
  });

  it('rejects malformed held responses', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ ...held, ticket: null }));
    await expect(createAiurClient(daemon, fetchImpl).startHeldConversation('ogm:context-1')).rejects.toBeInstanceOf(
      AiurContractError,
    );
  });

  it('reads an interrupted release while Aiur is still completing it', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ ...held, status: 'releasing' }));
    await expect(createAiurClient(daemon, fetchImpl).heldConversation(id)).resolves.toMatchObject({
      status: 'releasing',
    });
  });

  it('releases only the specified conversation and propagates cap failures', async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json({ error: { code: 'spend_cap_required' } }, { status: 409 }));
    const client = createAiurClient(daemon, fetchImpl);
    await expect(client.releaseHeldConversation(id)).rejects.toMatchObject({ status: 409 });
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(`${daemon.baseUrl}/api/v1/agent-conversations/${id}/release`);
  });

  it('sends private messages to the conversation with their source ID', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ request_id: '234' }, { status: 202 }));
    const client = createAiurClient(daemon, fetchImpl);
    await expect(client.messageHeldConversation(id, 'exact words', 'message-1')).resolves.toEqual({
      request_id: '234',
    });
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(`${daemon.baseUrl}/api/v1/agent-conversations/${id}/messages`);
    expect(JSON.parse(String(fetchImpl.mock.calls[0]?.[1]?.body))).toEqual({
      text: 'exact words',
      message_id: 'message-1',
    });
  });

  it('reports an indeterminate message instead of claiming delivery', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ outcome: 'unknown' }));
    await expect(
      createAiurClient(daemon, fetchImpl).messageHeldConversation(id, 'hello', 'message-1'),
    ).resolves.toEqual({
      request_id: '',
      warning: 'outcome_unknown',
    });
  });

  it('reads a page of the worker thread with its cursor', async () => {
    const page = {
      issue_identifier: '42',
      conversation_id: 'worker-conversation',
      entries: [
        { pos: 7, role: 'assistant', kind: 'message', text: 'Hello', at: '2026-12-03T12:00:00Z', delivery_id: null },
      ],
      next_after: 7,
      head_pos: 7,
      observed_at: '2026-12-03T12:00:00Z',
    };
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(Response.json(page));
    const client = createAiurClient(daemon, fetchImpl);
    await expect(client.workerThread('42', 3)).resolves.toEqual(page);
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(`${daemon.baseUrl}/api/v1/42/thread/messages?after=3&limit=100`);
  });
});
