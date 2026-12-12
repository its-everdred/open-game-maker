import { expect, it } from 'vitest';
import type { StreamedChatMessage } from './stream';
import {
  emptyVoiceTranscript,
  groupVoiceTurns,
  reduceVoiceTranscript,
  unpublishedVoiceTurns,
  voiceTurns,
} from './voice-transcript';

it('replaces each locally echoed complete turn with its published chat row once', () => {
  const user = { v: 1, type: 'transcript', kind: 'final', text: 'Another lamp.' } as const;
  let transcript = reduceVoiceTranscript(emptyVoiceTranscript, user);
  transcript = reduceVoiceTranscript(transcript, user);
  transcript = reduceVoiceTranscript(transcript, {
    v: 1,
    type: 'agent_text',
    turn_id: 'reply',
    text: 'Sure. I can do that.',
    final: true,
  });
  transcript = reduceVoiceTranscript(transcript, { ...user, kind: 'partial', text: 'Another lamp.' });
  const row: StreamedChatMessage = {
    id: 'old',
    job_id: 'build',
    at: '2026-12-12T00:00:00.000Z',
    actor: 'creator',
    kind: 'text',
    text: user.text,
  };
  const published = [
    row,
    { ...row, id: 'new' },
    { ...row, id: 'agent', actor: 'agent' as const, text: 'Sure. I can do that.' },
  ];
  const turns = groupVoiceTurns(voiceTurns(transcript), transcript.latestAgentChunk);

  const remaining = unpublishedVoiceTurns(turns, published, new Set(['old']));

  expect(remaining.map(({ id, interim }) => [id, interim])).toEqual([
    ['you-1', false],
    ['you-2', true],
  ]);
});
