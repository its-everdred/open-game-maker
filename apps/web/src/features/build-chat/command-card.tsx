import type { BuildChatMessage } from '@ogm/contracts';
import { GlassChoice } from '../../components/glass';
import { blobUrl } from '../../lib/blob-url';

import './command-card.css';

export type CommandBudget = { used: number; max: 1 | 3 };

type CommandMessage = {
  id: string;
  command?: BuildChatMessage['command'];
};

export type CommandCardProps = {
  message: CommandMessage;
  mediaById?: (id: string) => Pick<BuildChatMessage, 'media'> | undefined;
  budget?: CommandBudget;
  busy?: boolean;
  onAnswer: (optionId: string) => void;
};

type Option = NonNullable<BuildChatMessage['command']>['options'][number];

function OptionContents({
  option,
  recommended,
  mediaById,
}: {
  option: Option;
  recommended: boolean;
  mediaById?: CommandCardProps['mediaById'];
}) {
  const media = option.media_id === undefined ? undefined : mediaById?.(option.media_id)?.media;
  return (
    <>
      {media && (
        <span className="command-option-media">
          {media.duration_ms === undefined ? (
            <img alt="" src={blobUrl(media.id)} />
          ) : (
            <video muted playsInline poster={blobUrl(media.poster_id)} preload="metadata" src={blobUrl(media.id)} />
          )}
        </span>
      )}

      <span className="command-option-label">{option.label}</span>
      {recommended && <span className="command-recommended">Builder&apos;s pick</span>}
    </>
  );
}

export function CommandCard({ message, mediaById, budget, busy = false, onAnswer }: CommandCardProps) {
  const command = message.command;
  if (!command) return null;
  const options = [...command.options].sort(
    (left, right) => Number(right.id === command.recommend) - Number(left.id === command.recommend),
  );
  const linked = command.decision_id !== '';
  const showOptions = command.status !== 'moot';

  return (
    <article className={`build-chat-row command command-${command.status}`} aria-labelledby={`command-${message.id}`}>
      <strong id={`command-${message.id}`}>{command.question}</strong>
      {command.blocking && command.status === 'open' && <p className="command-note">The builder is waiting on this</p>}
      {command.status === 'moot' && <p className="command-state">No longer needed</p>}
      {command.status === 'open' && !linked && <p className="command-state">Waiting for the builder to ask</p>}
      {showOptions && (
        <div className="build-chat-options">
          {options.map((option) => {
            const recommended = option.id === command.recommend;
            if (command.status === 'open' && !linked) {
              return (
                <div className="build-chat-option" key={option.id} style={{ minHeight: '64px' }}>
                  <OptionContents option={option} recommended={recommended} mediaById={mediaById} />
                </div>
              );
            }
            const selected = command.status === 'answered' && option.id === command.option_id;
            return (
              <GlassChoice
                aria-label={option.label}
                selected={selected}
                className="build-chat-option"
                disabled={busy || command.status !== 'open'}
                key={option.id}
                onClick={() => onAnswer(option.id)}
                style={{ minHeight: '64px' }}
              >
                <OptionContents option={option} recommended={recommended} mediaById={mediaById} />
              </GlassChoice>
            );
          })}
        </div>
      )}
      {budget && (
        <p className="command-budget">
          Question {budget.used} of {budget.max}
        </p>
      )}
    </article>
  );
}
