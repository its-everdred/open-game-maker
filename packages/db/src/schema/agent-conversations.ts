import { sql } from 'drizzle-orm';
import { check, index, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

import { games } from './accounts.js';

// Private conversation identity and the durable upstream creation fence.
// First messages are kept in build_chat_messages, keyed by this opaque id.
export const agentConversations = sqliteTable(
  'agent_conversations',
  {
    id: text('id').primaryKey(),
    gameId: text('game_id')
      .notNull()
      .references(() => games.id, { onDelete: 'cascade' }),
    creatorId: text('creator_id').notNull(),
    branchId: text('branch_id').notNull(),
    kind: text('kind', { enum: ['edit', 'repair'] }).notNull(),
    idempotencyKey: text('idempotency_key').notNull(),
    reportId: text('report_id'),
    messageId: text('message_id').notNull(),
    phase: text('phase', { enum: ['new', 'creating', 'held', 'sent', 'released'] }).notNull(),
    aiurConversationId: text('aiur_conversation_id'),
    aiurTicket: text('aiur_ticket'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    uniqueIndex('agent_conversations_creator_key').on(table.creatorId, table.idempotencyKey),
    index('agent_conversations_game_creator').on(table.gameId, table.creatorId, table.createdAt),
    check('agent_conversations_kind', sql`${table.kind} IN ('edit', 'repair')`),
    check('agent_conversations_phase', sql`${table.phase} IN ('new', 'creating', 'held', 'sent', 'released')`),
    check(
      'agent_conversations_held_identity',
      sql`(${table.phase} IN ('new', 'creating') AND ${table.aiurConversationId} IS NULL AND ${table.aiurTicket} IS NULL) OR (${table.phase} IN ('held', 'sent', 'released') AND ${table.aiurConversationId} IS NOT NULL AND ${table.aiurTicket} IS NOT NULL)`,
    ),
  ],
);
