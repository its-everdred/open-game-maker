import { useEffect, useMemo, useRef, useState } from 'react';
import { Dictation } from '@ogm/voice-client';
import { connectDictation } from '../../features/build-chat/voice';

export function useReviewDictation(
  gameId: string,
  creatorId: string | undefined,
  onTranscript: (text: string) => void,
) {
  const [sessionId] = useState(() => crypto.randomUUID());
  const [phase, setPhase] = useState<'idle' | 'recording' | 'transcribing'>('idle');
  const [error, setError] = useState('');
  const transcript = useRef(onTranscript);
  transcript.current = onTranscript;
  const dictation = useMemo(
    () =>
      creatorId && Dictation.isSupported()
        ? new Dictation({
            connection: () =>
              connectDictation({ kind: 'edit', game_id: gameId, creator_id: creatorId, session_id: sessionId }),
          })
        : undefined,
    [creatorId, gameId, sessionId],
  );

  useEffect(() => {
    if (!dictation) return;
    const offTranscript = dictation.on('transcript', ({ kind, text }) => {
      if (kind !== 'final') return;
      const words = text.trim();
      if (words) transcript.current(words);
      setPhase('idle');
    });
    const offError = dictation.on('error', () => {
      setError('Dictation did not finish. Check your microphone or type your note.');
      setPhase('idle');
    });
    const resetWhenHidden = () => {
      if (document.visibilityState === 'hidden') setPhase('idle');
    };
    document.addEventListener('visibilitychange', resetWhenHidden);
    return () => {
      offTranscript();
      offError();
      dictation.cancel();
      document.removeEventListener('visibilitychange', resetWhenHidden);
    };
  }, [dictation]);

  return {
    available: dictation !== undefined,
    phase,
    error,
    toggle() {
      if (!dictation || phase === 'transcribing') return;
      if (phase === 'recording') {
        setPhase('transcribing');
        dictation.pressEnd();
      } else {
        setError('');
        setPhase('recording');
        dictation.pressStart();
      }
    },
  };
}
