import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from 'react';
import { glassActivation } from './activation';
import './glass.css';

const classes = (...items: (string | undefined | false)[]) => items.filter(Boolean).join(' ');
type Accent = 'go' | 'create' | 'warn' | 'info' | 'danger' | 'live';

type OptionProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'aria-pressed'> & {
  label: string;
  icon: ReactNode;
  selected: boolean;
  accent: Accent;
  material?: 'catalogue';
  /** A marker drawn on the tile and read with its name (a suggestion badge, say). */
  badge?: ReactNode;
};

export function GlassOption({
  label,
  icon,
  selected,
  accent,
  material,
  badge,
  className,
  type = 'button',
  onClick,
  ...props
}: OptionProps) {
  return (
    <button
      {...props}
      type={type}
      aria-pressed={selected}
      onClick={glassActivation(props['aria-disabled'], onClick)}
      className={classes('ogm-glass-option', `ogm-tone-${accent}`, material && `ogm-option-${material}`, className)}
    >
      <span className="ogm-option-icon" aria-hidden="true">
        {icon}
      </span>
      {badge}
      <span>{label}</span>
    </button>
  );
}

type CoverProps = Omit<HTMLAttributes<HTMLDivElement>, 'title' | 'children'> & {
  title: string;
  image: string;
  imageAlt?: string;
  aspect?: 'wide' | 'phone';
  badges?: ReactNode;
};

export function GlassCover({ title, image, imageAlt = '', aspect = 'wide', badges, className, ...props }: CoverProps) {
  return (
    <div {...props} className={classes('ogm-glass-cover', `ogm-cover-${aspect}`, className)}>
      <img src={image} alt={imageAlt} />
      <span className="ogm-cover-shade" aria-hidden="true" />
      {badges && <div className="ogm-cover-badges">{badges}</div>}
      <div className="ogm-cover-meta">
        <span className="ogm-cover-name">{title}</span>
      </div>
    </div>
  );
}

type ChoiceProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'aria-label' | 'aria-pressed'> & {
  'aria-label': string;
  /** The option's letter badge; leave it out where the screen shows no letter. */
  letter?: string;
  /** Leave it out for a picture that opens something rather than being picked (no pressed state). */
  selected?: boolean;
  children: ReactNode;
};

export function GlassChoice({
  letter,
  selected,
  children,
  className,
  type = 'button',
  onClick,
  ...props
}: ChoiceProps) {
  if (!props['aria-label'].trim()) throw new Error('GlassChoice requires a non-empty aria-label');
  return (
    <button
      {...props}
      type={type}
      aria-pressed={selected}
      onClick={glassActivation(props['aria-disabled'], onClick)}
      className={classes('ogm-glass-choice', className)}
    >
      {children}
      {letter === undefined ? null : (
        <span className="ogm-choice-letter" aria-hidden="true">
          {letter}
        </span>
      )}
    </button>
  );
}
