import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { games } from './accounts.js';

/** Durable notifications that a game became available to players. */
export const gameHealthEvents = sqliteTable('game_health_events', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  gameId: text('game_id')
    .notNull()
    .references(() => games.id, { onDelete: 'cascade' }),
  createdAt: text('created_at').notNull(),
});
