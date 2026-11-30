import type { SupportedOffer } from './admit';
import { GlassButton, GlassPane } from '../../components/glass';
import './limit-state.css';

const LABELS: Record<SupportedOffer, string> = {
  queue: 'Queue for the reset',
  ask_admin: 'Ask an admin',
};

export function Offers({
  offers,
  message,
  disabled = false,
  energyLimit = false,
  onChoose,
}: {
  offers: SupportedOffer[];
  message?: string;
  disabled?: boolean;
  energyLimit?: boolean;
  onChoose(offer: SupportedOffer): void;
}) {
  if (energyLimit) {
    return (
      <GlassPane strong className="limit-state" role="region" aria-label="Limit reached">
        <h2>Limit reached</h2>
        {message && <p role="alert">{message}</p>}
        <div className="limit-state-actions">
          {offers.map((offer) => (
            <GlassButton disabled={disabled} key={offer} onClick={() => onChoose(offer)}>
              {LABELS[offer]}
            </GlassButton>
          ))}
        </div>
      </GlassPane>
    );
  }
  return (
    <section className="scope-offers" aria-label="Build options">
      {message ? <p role="alert">{message}</p> : null}
      {offers.map((offer) => (
        <button className="tap-secondary" disabled={disabled} key={offer} type="button" onClick={() => onChoose(offer)}>
          {LABELS[offer]}
        </button>
      ))}
    </section>
  );
}
