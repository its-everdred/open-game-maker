import { useCallback, useEffect, useRef, type ReactNode } from 'react';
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
  const page = useRef<HTMLDivElement>(null);
  const goBack = useCallback(() => navigate(back), [navigate, back]);
  const ground = layout === 'admin-tool' ? 'settings-admin-tool' : kit.g;

  useEffect(() => {
    if (layout !== 'admin-tool') return;
    function onEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented || event.repeat || event.isComposing) return;
      const target = event.target;
      if (target instanceof Element && target !== document.body) {
        const closedMenu = target.matches('[aria-controls="studio-menu-panel"][aria-expanded="false"]');
        if (!page.current?.contains(target) && !closedMenu) return;
        // Native Escape can dismiss a picker or cancel text editing. The gamepad sends a synthetic key.
        if (event.isTrusted && target.closest('input, select, textarea, [contenteditable="true"]')) return;
      }
      // A menu or dialog may be open while focus is on the document body.
      const overlays = document.querySelectorAll(
        'dialog[open], [aria-modal="true"], [aria-controls="studio-menu-panel"][aria-expanded="true"]',
      );
      if (Array.from(overlays).some((overlay) => !overlay.closest('[hidden], [inert]'))) return;
      event.preventDefault();
      void goBack();
    }
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [goBack, layout]);

  return (
    <div ref={page} className={`${ground} settings-screen settings-glass`}>
      <div className={kit.glows} data-settings-glow aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </div>
      <header className="settings-glass-header">
        <GlassOrb size="sm" aria-label="Back" onClick={goBack}>
          <Icon name="caretLeft" />
        </GlassOrb>
        <h1>{title}</h1>
      </header>
      <div className="settings-glass-content">{children}</div>
    </div>
  );
}
