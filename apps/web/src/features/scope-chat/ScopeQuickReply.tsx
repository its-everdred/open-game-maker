import { useId, useRef, useState } from 'react';
import type { ChatCommand } from '@ogm/contracts';

import { GlassButton, GlassChatMessage } from '../../components/glass';
import { answerJobCommand } from '../build-chat/commands';

export function ScopeQuickReply({
  id,
  jobId,
  command,
  canAnswer,
}: {
  id: string;
  jobId: string;
  command: ChatCommand;
  canAnswer: boolean;
}) {
  const label = useId();
  const sending = useRef(false);
  const [pending, setPending] = useState(false);
  const [answered, setAnswered] = useState<string>();
  const [failed, setFailed] = useState(false);
  const selected = command.status === 'answered' ? command.option_id : answered;
  const selectedLabel = command.options.find((option) => option.id === selected)?.label;

  const answer = async (optionId: string) => {
    if (sending.current) return;
    sending.current = true;
    setPending(true);
    setFailed(false);
    try {
      await answerJobCommand(jobId, id, optionId);
      setAnswered(optionId);
    } catch {
      setFailed(true);
    } finally {
      sending.current = false;
      setPending(false);
    }
  };

  return (
    <>
      <GlassChatMessage className="talk-message" tone="agent" id={label}>
        {command.question}
      </GlassChatMessage>
      {canAnswer && command.status === 'open' && command.decision_id && !selected ? (
        <div className="talk-replies" role="group" aria-labelledby={label}>
          {command.options.map((option) => (
            <GlassButton
              key={option.id}
              tone="glassy"
              accent="create"
              size="sm"
              disabled={pending}
              onClick={() => void answer(option.id)}
            >
              {option.label}
            </GlassButton>
          ))}
        </div>
      ) : null}
      {canAnswer && failed && command.status === 'open' && (
        <GlassChatMessage tone="system" role="alert">
          Your answer could not be sent. Try again.
        </GlassChatMessage>
      )}
      {selectedLabel && command.status !== 'moot' && (
        <GlassChatMessage className="talk-message" tone="self">
          {selectedLabel}
        </GlassChatMessage>
      )}
    </>
  );
}
