import { Hono } from 'hono';
import { describe, expect, it, vi } from 'vitest';
import { createHeldRecord } from '../../src/build-chat/held-store.js';
import { insertChatRow } from '../../src/build-chat/store.js';
import { claimAttachments, storeAttachment } from '../../src/build-chat/attachments.js';
import routes, { heldContextToken } from '../../src/agent-conversations/routes.js';
import type { ApiBindings } from '../../src/app/types.js';
import { chatJob, makeChatDeps, users } from './setup.js';

const access = vi.hoisted(() => ({ allowed: true }));
vi.mock('../../src/voice/access.js', () => ({ voiceActor: () => (access.allowed ? { userId: 'creator' } : null) }));

function setup() {
  const deps = makeChatDeps();
  const record = createHeldRecord(deps.sqlite, {
    gameId: chatJob().gameId,
    creatorId: users.owner.userId,
    branchId: 'main',
    kind: 'edit',
    idempotencyKey: 'key',
    text: 'exact opening',
  });
  const app = new Hono<ApiBindings>();
  app.use('*', async (c, next) => {
    c.set('deps', deps);
    await next();
  });
  app.route('/internal/agent-conversations', routes);
  return { deps, record, app };
}

describe('private held conversation context', () => {
  it('pages through later messages and their attachments without exposing cursor markers', async () => {
    const { app, deps, record } = setup();
    deps.sqlite.transaction(() => {
      for (let i = 0; i < 1000; i += 1)
        insertChatRow(deps.sqlite, { jobId: record.id, actor: 'creator', kind: 'text', text: `message ${i}` });
    })();
    insertChatRow(deps.sqlite, {
      jobId: record.id,
      actor: 'system',
      kind: 'progress',
      text: 'cursor marker',
      aiur: { ticket: '42', topic: 'held-thread-cursor' },
    });
    const last = insertChatRow(deps.sqlite, {
      jobId: record.id,
      actor: 'creator',
      kind: 'text',
      text: 'last message',
    }).row!;
    const attachment = await storeAttachment(deps.sqlite, deps.blobStore, {
      jobId: record.id,
      creatorId: users.owner.userId,
      type: 'text/plain',
      name: 'note.txt',
      bytes: new TextEncoder().encode('private'),
    });
    claimAttachments(deps.sqlite, {
      ids: [attachment.id],
      jobId: record.id,
      creatorId: users.owner.userId,
      messageId: last.id,
    });
    const token = heldContextToken(deps, record.id, record.gameId);
    const path = `/internal/agent-conversations/${record.id}`;
    const headers = { authorization: `Bearer ${token}` };
    const first = await (await app.request(path, { headers })).json();
    expect(first.hasMore).toBe(true);
    expect(first.messages).toHaveLength(1000);
    const second = await (await app.request(`${path}?after=${first.nextAfter}`, { headers })).json();
    expect(second.hasMore).toBe(false);
    expect(second.messages).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          text: 'last message',
          attachments: [expect.objectContaining({ id: attachment.id })],
        }),
      ]),
    );
    expect(second.messages).not.toEqual(expect.arrayContaining([expect.objectContaining({ text: 'cursor marker' })]));
    expect((await app.request(`${path}?after=-1`, { headers })).status).toBe(400);
  }, 120_000);
  it('revokes a scoped bearer as soon as the creator loses edit access', async () => {
    const { app, deps, record } = setup();
    const token = heldContextToken(deps, record.id, record.gameId);
    const path = `/internal/agent-conversations/${record.id}`;
    const headers = { authorization: `Bearer ${token}` };
    expect((await app.request(path, { headers })).status).toBe(200);
    access.allowed = false;
    try {
      expect((await app.request(path, { headers })).status).toBe(403);
    } finally {
      access.allowed = true;
    }
  });
  it('requires a scoped token and returns the exact source message', async () => {
    const { app, deps, record } = setup();
    const path = `/internal/agent-conversations/${record.id}`;
    expect((await app.request(path)).status).toBe(401);
    const token = heldContextToken(deps, record.id, record.gameId);
    const response = await app.request(path, { headers: { authorization: `Bearer ${token}` } });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      conversationId: record.id,
      gameId: record.gameId,
      source: { id: record.messageId, text: 'exact opening' },
    });
  });

  it('does not let one conversation token read another', async () => {
    const { app, deps, record } = setup();
    const token = heldContextToken(deps, record.id, record.gameId);
    const response = await app.request('/internal/agent-conversations/c_other', {
      headers: { authorization: `Bearer ${token}` },
    });
    expect(response.status).toBe(403);
  });

  it('does not expose a player report until the owner approves it', async () => {
    const { app, deps } = setup();
    const gameId = chatJob().gameId;
    deps.sqlite
      .prepare(
        `INSERT INTO reports (id, game_id, build_hash, signature, route, reproduction, reporter_id, approval, reporter_type, created_at) VALUES ('r1', ?, 'build', 'sig', 'stored', 'wrong_behaviour', 'player', 'pending', 'player', '2026-12-03T00:00:00.000Z')`,
      )
      .run(gameId);
    const record = createHeldRecord(deps.sqlite, {
      gameId,
      creatorId: users.owner.userId,
      branchId: 'main',
      kind: 'repair',
      idempotencyKey: 'repair-key',
      reportId: 'r1',
      text: 'fix this',
    });
    const token = heldContextToken(deps, record.id, gameId);
    const path = `/internal/agent-conversations/${record.id}`;
    const headers = { authorization: `Bearer ${token}` };
    expect((await app.request(path, { headers })).status).toBe(404);
    deps.sqlite.prepare("UPDATE reports SET approval = 'approved' WHERE id = 'r1'").run();
    expect((await app.request(path, { headers })).status).toBe(404);
    deps.sqlite.prepare("UPDATE reports SET job_id = 'j_approved' WHERE id = 'r1'").run();
    expect((await app.request(path, { headers })).status).toBe(200);
  });

  it('does not expose an older report with unknown approval to another user', async () => {
    const { app, deps } = setup();
    const gameId = chatJob().gameId;
    deps.sqlite
      .prepare(
        `INSERT INTO reports (id, game_id, build_hash, signature, route, reproduction, reporter_id, created_at) VALUES ('old', ?, 'build', 'sig', 'stored', 'wrong_behaviour', 'player', '2026-11-01T00:00:00.000Z')`,
      )
      .run(gameId);
    const record = createHeldRecord(deps.sqlite, {
      gameId,
      creatorId: users.owner.userId,
      branchId: 'main',
      kind: 'repair',
      idempotencyKey: 'old-repair',
      reportId: 'old',
      text: 'fix this',
    });
    const token = heldContextToken(deps, record.id, gameId);
    expect(
      (
        await app.request(`/internal/agent-conversations/${record.id}`, {
          headers: { authorization: `Bearer ${token}` },
        })
      ).status,
    ).toBe(404);
  });
});
