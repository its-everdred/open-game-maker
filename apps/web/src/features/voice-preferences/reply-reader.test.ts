import { afterEach, expect, it, vi } from 'vitest';
import { speak } from '@ogm/voice-client';
import type { StreamedChatMessage } from '../build-chat/stream';
import { beginLiveVoice } from './live';
import { createReplyReader } from './reply-reader';
import { saveVoicePreferences } from './settings';

vi.mock('@ogm/voice-client', () => ({ speak: vi.fn(() => ({ cancel: vi.fn() })) }));
afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
  vi.mocked(speak).mockClear();
});

it('reads only new agent text once and cancels when live voice starts', () => {
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  saveVoicePreferences({ talkLive: true, readReplies: true });
  const reader = createReplyReader(1000);
  const message = {
    id: 'one',
    actor: 'agent',
    kind: 'text',
    text: 'Hello',
    at: new Date(2000).toISOString(),
  } as StreamedChatMessage;
  reader.push({ ...message, id: 'old', at: new Date(500).toISOString() });
  reader.push({ ...message, id: 'creator', actor: 'creator' });
  reader.push(message);
  reader.push(message);
  expect(speak).toHaveBeenCalledTimes(1);
  expect(speak).toHaveBeenCalledWith('Hello', expect.any(Object));
  const handle = vi.mocked(speak).mock.results[0]!.value;
  const release = beginLiveVoice();
  expect(handle.cancel).toHaveBeenCalled();
  reader.push({ ...message, id: 'during-voice' });
  expect(speak).toHaveBeenCalledTimes(1);
  release();
  reader.dispose();
});

it('does not read replies unless the setting is enabled', () => {
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  const reader = createReplyReader(0);
  reader.push({
    id: 'one',
    actor: 'agent',
    kind: 'text',
    text: 'Hello',
    at: new Date(2000).toISOString(),
  } as StreamedChatMessage);
  expect(speak).not.toHaveBeenCalled();
  reader.dispose();
});

it('does not speak the same message twice when two views receive it', () => {
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  saveVoicePreferences({ talkLive: true, readReplies: true });
  const first = createReplyReader(0);
  const second = createReplyReader(0);
  const message = {
    id: 'shared-message',
    actor: 'agent',
    kind: 'text',
    text: 'Hello again',
    at: new Date(2000).toISOString(),
  } as StreamedChatMessage;
  first.push(message);
  second.push(message);
  expect(speak).toHaveBeenCalledTimes(1);
  first.dispose();
  second.dispose();
});

it('stops reading when another tab disables read-aloud', () => {
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  saveVoicePreferences({ talkLive: true, readReplies: true });
  const reader = createReplyReader(0);
  reader.push({
    id: 'cross-tab',
    actor: 'agent',
    kind: 'text',
    text: 'Reading',
    at: new Date(2000).toISOString(),
  } as StreamedChatMessage);
  const handle = vi.mocked(speak).mock.results[0]!.value;
  localStorage.setItem('ogm.voice-preferences', JSON.stringify({ talkLive: true, readReplies: false }));
  window.dispatchEvent(new StorageEvent('storage', { key: 'ogm.voice-preferences' }));
  expect(handle.cancel).toHaveBeenCalled();
  reader.dispose();
});
