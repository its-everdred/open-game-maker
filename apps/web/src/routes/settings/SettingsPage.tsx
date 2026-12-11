import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Icon } from '../../components/Icon';
import { GlassOrb } from '../../components/glass';
import kit from '../glass-kit.module.css';
import './settings.css';

/** The ground every app settings page sits on: back orb, centred title, rows straight on the page. */
export function SettingsPage({
  title,
  subtitle,
  className,
  back,
  replaceBack = false,
  children,
}: {
  title: string;
  subtitle?: string;
  className?: string;
  back: string | -1;
  replaceBack?: boolean;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  const goBack = () => {
    if (back === -1) void navigate(-1);
    else void navigate(back, { replace: replaceBack });
  };
  return (
    <div className={[kit.g, 'settings-screen', 'settings-glass', className].filter(Boolean).join(' ')}>
      <div className={kit.glows} aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </div>
      <header className="settings-glass-header">
        <GlassOrb size="sm" aria-label="Back" onClick={goBack}>
          <Icon name="caretLeft" />
        </GlassOrb>
        {subtitle ? (
          <div>
            <h1>{title}</h1>
            <span className="settings-glass-subtitle">{subtitle}</span>
          </div>
        ) : (
          <h1>{title}</h1>
        )}
      </header>
      <div className="settings-glass-content">{children}</div>
    </div>
  );
}
