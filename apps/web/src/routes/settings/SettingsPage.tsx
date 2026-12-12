import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Icon } from '../../components/Icon';
import { GlassOrb } from '../../components/glass';
import kit from '../glass-kit.module.css';
import './settings.css';

/** The ground every app settings page sits on: back orb, centred title, rows straight on the page. */
export function SettingsPage({
  title,
  back,
  layout,
  children,
}: {
  title: string;
  back: string;
  layout?: 'admin-tool';
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const ground = layout === 'admin-tool' ? 'settings-admin-tool' : kit.g;
  return (
    <div className={`${ground} settings-screen settings-glass`}>
      <div className={kit.glows} data-settings-glow aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </div>
      <header className="settings-glass-header">
        <GlassOrb size="sm" aria-label="Back" onClick={() => navigate(back)}>
          <Icon name="caretLeft" />
        </GlassOrb>
        <h1>{title}</h1>
      </header>
      <div className="settings-glass-content">{children}</div>
    </div>
  );
}
