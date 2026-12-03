import { z } from 'zod';

// Aiur currently files the supplied text on the tracker's issue. Callers must not send private diagnostics here.
export type AgentConversationStart = {
  text: string;
  owner: string;
  client_request_id: string;
  path?: string;
  skills?: string[];
  complexity?: 1 | 2 | 3 | 4 | 5;
  title?: string;
};

export const AgentConversationSchema = z.object({
  conversation_id: z.string().min(1),
  ticket: z.string().regex(/^[1-9][0-9]*$/),
  url: z.string().nullable(),
  created: z.boolean(),
  thread: z.string(),
  messages: z.string(),
});

export type AgentConversation = z.output<typeof AgentConversationSchema>;

export const HeldConversationSchema = z.object({
  conversation_id: z.string().regex(/^held-[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/),
  private_context_ref: z.string().regex(/^[A-Za-z0-9._:-]{1,128}$/),
  status: z.enum(['held', 'releasing', 'released', 'expired']),
  expires_at_ms: z.number().int().nonnegative(),
  ticket: z.string().regex(/^[1-9][0-9]*$/),
  url: z.string().url(),
  status_url: z.string(),
  release: z.string(),
  messages: z.string(),
  thread: z.string(),
  ticket_status: z.string(),
  spend_cap: z.string(),
});

export type HeldConversation = z.output<typeof HeldConversationSchema>;

// Aiur returns both message rows and Command anchors in chronological order.
export const WorkerThreadSchema = z
  .object({
    issue_identifier: z.string(),
    conversation_id: z.string(),
    entries: z.array(
      z
        .object({
          pos: z.number().int().nonnegative(),
          kind: z.string(),
          role: z.string().nullish(),
          text: z.string().nullish(),
          at: z.string().nullish(),
          delivery_id: z.union([z.string(), z.number()]).nullish(),
          decision_id: z.string().nullish(),
        })
        .loose(),
    ),
    next_after: z.number().int().nonnegative(),
    head_pos: z.number().int().nonnegative(),
    observed_at: z.string(),
  })
  .loose();
export type WorkerThread = z.output<typeof WorkerThreadSchema>;
