import { and, eq, isNull, lte } from 'drizzle-orm';
import type { EnergyReminderRequest, Notification } from '@ogm/contracts';
import { schema, type Db, type Sqlite } from '@ogm/db';

import { insertNotification } from '../notify/store.js';

// A reminder may be set for the next reset a refusal names; weekly is the longest window.
const MAX_AHEAD_MS = 35 * 24 * 60 * 60_000;

export function scheduleEnergyReminder(
  db: Db,
  userId: string,
  { at, request, url }: EnergyReminderRequest,
  now: Date,
): 'scheduled' | 'out_of_range' {
  const due = new Date(at);
  if (due.getTime() <= now.getTime() || due.getTime() - now.getTime() > MAX_AHEAD_MS) return 'out_of_range';
  const dueAt = due.toISOString();
  db.insert(schema.energyReminders)
    .values({ userId, dueAt, request: request ?? null, url: url ?? null, createdAt: now.toISOString() })
    .onConflictDoUpdate({
      target: [schema.energyReminders.userId, schema.energyReminders.dueAt],
      set: { request: request ?? null, url: url ?? null },
    })
    .run();
  return 'scheduled';
}

// Mark the reminder sent and write its inbox item together, so a retry cannot send it twice.
export function queueEnergyReminders(db: Db, sqlite: Sqlite, now: Date): Notification[] {
  const due = db
    .select()
    .from(schema.energyReminders)
    .where(and(isNull(schema.energyReminders.sentAt), lte(schema.energyReminders.dueAt, now.toISOString())))
    .all();
  const sent: Notification[] = [];
  for (const reminder of due) {
    const notification = db.transaction((tx) => {
      const claimed = tx
        .update(schema.energyReminders)
        .set({ sentAt: now.toISOString() })
        .where(
          and(
            eq(schema.energyReminders.userId, reminder.userId),
            eq(schema.energyReminders.dueAt, reminder.dueAt),
            isNull(schema.energyReminders.sentAt),
          ),
        )
        .run();
      if (claimed.changes === 0) return null;
      return insertNotification(
        sqlite,
        {
          userId: reminder.userId,
          kind: 'energy.reminder',
          title: 'Agents are back',
          body: reminder.request ? `“${reminder.request}” is saved` : 'Minerals are back',
          ...(reminder.url ? { url: reminder.url } : {}),
        },
        { now },
      );
    });
    if (notification) sent.push(notification);
  }
  return sent;
}
