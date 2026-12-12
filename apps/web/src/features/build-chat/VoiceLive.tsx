import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { GlassDialog, GlassVoiceControls, GlassVoiceOrb, GlassVoiceTimer } from '../../components/glass';
import './voice-live.css';

const VOICE_STATUS = {
  connecting: 'Connecting',
  listening: 'Listening',
  speaking: 'Agent speaking',
};

type Props = {
  turns: readonly {
    id: string;
    speaker: 'user' | 'assistant';
    text: string;
    interim?: boolean;
    interimFrom?: number;
  }[];
  status: keyof typeof VOICE_STATUS;
  startedAt?: number;
  muted: boolean;
  onMute(): void;
  onEnd(): void;
  onChat(): void;
};

export function VoiceLive({ turns, status, startedAt, muted, onMute, onEnd, onChat }: Props) {
  const [now, setNow] = useState(Date.now);
  const transcript = useRef<HTMLDivElement>(null);
  const followTranscript = useRef(true);

  useEffect(() => {
    if (startedAt === undefined) return;
    const tick = () => setNow(Date.now());
    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [startedAt]);

  useLayoutEffect(() => {
    if (followTranscript.current && transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight;
  }, [turns]);

  const seconds = Math.max(0, Math.floor((now - (startedAt ?? now)) / 1000));
  const elapsed = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

  return (
    <GlassDialog variant="live-voice" title="Live voice" className="voice-live" onClose={onChat}>
      <div className="voice-live-orb">
        <GlassVoiceOrb muted={muted} label={muted ? 'Muted' : VOICE_STATUS[status]} />
      </div>
      <div className="voice-live-copy">
        <div className="voice-live-time">
          <GlassVoiceTimer elapsed={elapsed} />
        </div>
        <div
          className="voice-live-transcript"
          data-part="transcript"
          role="log"
          aria-label="Live voice transcript"
          aria-live="polite"
          aria-relevant="additions text"
          ref={transcript}
          tabIndex={turns.length ? 0 : undefined}
          onScroll={({ currentTarget }) => {
            followTranscript.current =
              currentTarget.scrollHeight - currentTarget.scrollTop - currentTarget.clientHeight < 24;
          }}
        >
          {turns.map((turn) => {
            const interim = turn.speaker === 'assistant' && turn.interim;
            const interimFrom = interim ? (turn.interimFrom ?? 0) : turn.text.length;
            return (
              <p key={turn.id} data-speaker={turn.speaker}>
                <span className="voice-live-speaker">{turn.speaker === 'user' ? 'You: ' : 'Agent: '}</span>
                <span>
                  {turn.text.slice(0, interimFrom)}
                  {interim && <span className="voice-live-interim">{turn.text.slice(interimFrom)}</span>}
                </span>
                {interim && <i className="voice-live-caret" aria-hidden="true" />}
              </p>
            );
          })}
        </div>
      </div>
      <div className="voice-live-controls">
        <GlassVoiceControls muted={muted} onMute={onMute} onEnd={onEnd} onChat={onChat} />
      </div>
    </GlassDialog>
  );
}
