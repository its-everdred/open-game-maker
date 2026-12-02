import { Icon } from '../../components/Icon';
import { GlassOption } from '../../components/glass';
import { ICONS } from '../../icons';

const ICON_ALIASES: Record<string, string> = {
  space: 'spaceW',
  single: 'solo',
  multi: 'party',
  fixed: 'strategy',
  follow: 'racing',
  fps: 'shooter',
  orbit: 'spaceW',
  side: 'platformer',
  topdown: 'strategy',
};

export function OptionTile({
  id,
  label,
  disabled = false,
  pressed,
  limitFeedback = 0,
  onToggle,
}: {
  id: string;
  label: string;
  disabled?: boolean;
  pressed: boolean;
  limitFeedback?: number;
  onToggle(): void;
}) {
  const icon = ICON_ALIASES[id] ?? id;
  return (
    <GlassOption
      className={`new-glass-option${pressed && limitFeedback ? ' new-limit-shake' : ''}`}
      label={label}
      icon={<Icon name={Object.hasOwn(ICONS, `ng-${id}`) ? `ng-${id}` : icon} />}
      selected={pressed}
      accent="info"
      material="catalogue"
      disabled={disabled}
      data-limit-feedback={pressed && limitFeedback ? limitFeedback % 2 : undefined}
      onClick={onToggle}
    />
  );
}
