import { useLocation } from 'react-router';

import {
  CatalogueIcon,
  GlassButton,
  GlassLogoOption,
  GlassLogoPreview,
  GlassLogoTitle,
  GlassOrb,
  GlassStepDots,
} from '../../components/glass';
import type { useNewGameLogo } from './new-game-logo';
import './logo-step.css';

export function LogoStep({
  model,
  background,
  step,
  total,
  onBack,
  onContinue,
}: {
  model: ReturnType<typeof useNewGameLogo>;
  background?: string | null;
  step: number;
  total: number;
  onBack(): void;
  onContinue(): void;
}) {
  const { pathname, search, hash } = useLocation();
  const advance = (index?: number) => {
    model.confirm(index);
    onContinue();
  };

  return (
    <section className="new-logo-step">
      <header className="new-logo-head" data-part="logo-head">
        <GlassOrb className="new-logo-back" size="sm" aria-label="Back" onClick={onBack}>
          <CatalogueIcon name="back" size={20} />
        </GlassOrb>
        <div className="new-logo-heading">
          <h1>Logo</h1>
          <GlassStepDots step={step} total={total} />
        </div>
      </header>
      <div className="new-logo-layout">
        <GlassLogoPreview
          className="new-logo-preview"
          data-part="logo-cover"
          background={background}
          logo={model.selected?.url}
          title={model.title.trim()}
        />
        <div className="new-logo-controls">
          <GlassLogoTitle
            className="new-logo-title"
            data-part="logo-title"
            value={model.title}
            onChange={model.setTitle}
            onRefresh={model.refresh}
            refreshDisabled={model.refreshDisabled}
          />
          <div
            className="new-logo-options"
            data-part="logo-options"
            role="group"
            aria-label="Logo options"
            aria-busy={model.busy}
          >
            {model.options.map(({ index, meta, url }, position) => (
              <GlassLogoOption
                key={index}
                background={background}
                logo={url}
                label={`Logo option ${position + 1}`}
                aiGenerated={meta.aiGenerated}
                selected={index === model.selected?.index}
                onSelect={() => model.select(index)}
              />
            ))}
            {model.signInRequired ? (
              <p role="status">
                <a href={`/signin?${new URLSearchParams({ next: `${pathname}${search}${hash}`, reauth: '1' })}`}>
                  Sign in again
                </a>
              </p>
            ) : (
              model.status && <p role="status">{model.status}</p>
            )}
          </div>
          <footer className="new-logo-actions" data-part="logo-actions">
            <GlassButton className="ogm-logo-skip" size="sm" onClick={() => advance()}>
              Skip
            </GlassButton>
            <GlassButton
              tone="info"
              aria-label="Next"
              disabled={!model.selected}
              onClick={() => advance(model.selected?.index)}
            >
              <CatalogueIcon name="next" size={24} />
            </GlassButton>
          </footer>
        </div>
      </div>
    </section>
  );
}
