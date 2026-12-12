import { captionsReducer, type CaptionLine, type Captions, type ServerFrame } from '@ogm/voice-client';
import type { StreamedChatMessage } from './stream';

interface VoiceTranscript {
  captions: Captions;
  order: string[];
  latestAgentChunk?: { turnId: string; prefix: string };
}

type OrderedCaption = CaptionLine & { speaker: 'you' | 'agent' };
const VOICE_TAG =
  /\[(?:(?:warm|curious|excited|sad|angry|sarcastic|surprised|soft|mischievous|annoyed|appalled|thoughtful|nervous|frustrated|calm|flat|playful|cheerful|bright|apologetic|amused|delighted|serious|sincere|hopeful|proud|relieved|impressed|intrigued|interested|enthusiastic|energetic|confident|kind|dramatic|emphatic|eager|patient|quiet|loud|sympathetic|empathetic|tender|joyful|gleeful|wistful|amazed|smug|teasing|determined|hesitant|exasperated|skeptical|pleased|focused|resigned)(?:ally|ly)?(?: tone)?|gentle|gently|happy|happily|friendly|encouraging|reassuring|upbeat|deadpan|satisfied|whispers?|whispering|laughs?(?: softly)?|laughing|chuckles?|chuckling|giggles?|giggling|sighs?|sighing|crying|shouts?|shouting|clears throat|short pause|long pause|pauses?|exhales(?: sharply)?|inhales(?: deeply)?|gasps?|hesitates?|stammers?|smiles?|smiling|grins?|grinning|snorts?)\]/gi;

export const emptyVoiceTranscript: VoiceTranscript = { captions: { you: [], builder: [] }, order: [] };

export interface VoiceTurn {
  id: string;
  speaker: 'user' | 'assistant';
  text: string;
  interim: boolean;
  turnId?: string | undefined;
  interimFrom?: number;
}

function cleanAgentText(text: string): string {
  return text
    .replace(VOICE_TAG, '')
    .replace(/\s+([.,!?])/g, '$1')
    .trim();
}

export function voiceTurns({ captions, order }: VoiceTranscript): VoiceTurn[] {
  const byId = new Map<string, OrderedCaption>([
    ...captions.you.map((line) => [line.id, { ...line, speaker: 'you' }] as const),
    ...captions.builder.map((line) => [line.id, { ...line, speaker: 'agent' }] as const),
  ]);
  return order.flatMap<VoiceTurn>((id) => {
    const caption = byId.get(id);
    if (!caption) return [];
    const text = caption.speaker === 'agent' ? cleanAgentText(caption.text) : caption.text;
    return text
      ? [
          {
            id,
            speaker: caption.speaker === 'you' ? 'user' : 'assistant',
            text,
            interim: !caption.final,
            turnId: caption.turn_id,
          },
        ]
      : [];
  });
}

export function groupVoiceTurns(turns: VoiceTurn[], latestChunk: VoiceTranscript['latestAgentChunk']): VoiceTurn[] {
  const grouped: VoiceTurn[] = [];
  for (const turn of turns) {
    const previous = grouped.at(-1);
    if (previous && turn.turnId !== undefined && turn.turnId === previous.turnId) {
      previous.text += ` ${turn.text}`;
      previous.interim = turn.interim;
    } else grouped.push({ ...turn });
  }
  return grouped.map((turn) => {
    const recent = latestChunk?.turnId === turn.turnId ? latestChunk : undefined;
    return turn.interim && recent && turn.text.startsWith(recent.prefix)
      ? { ...turn, interimFrom: recent.prefix.length }
      : turn;
  });
}

export function reduceVoiceTranscript(state: VoiceTranscript, frame: ServerFrame): VoiceTranscript {
  const captions = captionsReducer(state.captions, frame);
  const surviving = new Set([...captions.you, ...captions.builder].map(({ id }) => id));
  const order = state.order.filter((id) => surviving.has(id));
  const existing = new Set(order);
  const added = [...captions.you, ...captions.builder].map(({ id }) => id).filter((id) => !existing.has(id));
  if (frame.type !== 'agent_text') return { ...state, captions, order: [...order, ...added] };
  const prefix = state.captions.builder
    .filter((line) => line.turn_id === frame.turn_id)
    .map((line) => cleanAgentText(line.text))
    .filter(Boolean)
    .join(' ');
  return { captions, order: [...order, ...added], latestAgentChunk: { turnId: frame.turn_id, prefix } };
}

/** The API writes completed voice turns as ordinary chat rows. Keep the local copy until its row is visible. */
export function unpublishedVoiceTurns(
  turns: VoiceTurn[],
  published: readonly StreamedChatMessage[],
  previousIds: ReadonlySet<string>,
): VoiceTurn[] {
  const key = (actor: string, text: string) => `${actor}:${text.trim().replace(/\s+/g, ' ')}`;
  const occurrences = new Map<string, number>();
  for (const row of published) {
    if (!row.text || row.kind !== 'text' || row.optimistic || previousIds.has(row.id)) continue;
    const identity = key(row.actor, row.text);
    occurrences.set(identity, (occurrences.get(identity) ?? 0) + 1);
  }
  return turns.filter((turn) => {
    if (turn.interim) return true;
    const identity = key(turn.speaker === 'user' ? 'creator' : 'agent', turn.text);
    const count = occurrences.get(identity) ?? 0;
    if (count === 0) return true;
    occurrences.set(identity, count - 1);
    return false;
  });
}
