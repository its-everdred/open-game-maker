import type { ReactNode } from 'react';

import { CatalogueIcon, GlassButton, GlassOrb, GlassStepDots } from '../../components/glass';
import type { StepKey } from './options';

export function NewGameFrame({
  step,
  index,
  title,
  drillTitle,
  back,
  finishing,
  headerAction,
  footer,
  children,
}: {
  step: StepKey;
  index: number;
  title: string;
  drillTitle?: string;
  back(): void;
  finishing: boolean;
  headerAction?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const canvas = step !== 'sound';
  // The released sequence reserves step 10 for the Logo screen (#2590).
  const stepNumber = step === 'talk' ? 11 : index + 1;
  return (
    <section className="new-game-screen" data-frame={canvas ? 'canvas' : undefined} data-step={step}>
      <header className="new-game-head">
        <div className="new-head-back">
          {canvas ? (
            <GlassOrb className="new-back" aria-label="Back" onClick={back} disabled={finishing}>
              <CatalogueIcon name="back" size={20} />
            </GlassOrb>
          ) : (
            <GlassButton className="new-back" size="sm" onClick={back} disabled={finishing}>
              Back
            </GlassButton>
          )}
        </div>
        <h1>
          <span className={drillTitle ? 'new-head-root-title' : undefined}>{title}</span>
          {drillTitle && <span className="new-head-drill-title">{drillTitle}</span>}
        </h1>
        <GlassStepDots
          appearance={canvas ? 'canvas' : 'new-game'}
          step={stepNumber}
          total={11}
          tone={step === 'talk' ? 'create' : undefined}
        />
        {headerAction && <div className="new-head-action">{headerAction}</div>}
      </header>
      {children}
      {footer && <footer className="new-game-foot">{footer}</footer>}
    </section>
  );
}
