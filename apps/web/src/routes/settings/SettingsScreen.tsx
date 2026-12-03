import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router';
import type { PlayerSettings } from '@ogm/contracts/browser';

import { currentBuild } from '../../app/app-version';
import { Icon } from '../../components/Icon';
import { GlassOrb, GlassRow, GlassSegmented, GlassSlider, GlassSwitch } from '../../components/glass';
import { loadSettings, saveSettings } from '../../features/editor/hud/settings';
import { saveVoicePreferences } from '../../features/voice-preferences/settings';
import { useVoicePreferences } from '../../features/voice-preferences/useVoicePreferences';

import kit from '../glass-kit.module.css';
import { SettingsResources } from './SettingsResources';
import { SettingsAccount } from './SettingsAccount';
import './settings.css';

export function SettingsScreen() {
  const location = useLocation();
  const navigate = useNavigate();
  const [settings, setSettings] = useState(loadSettings);
  const voice = useVoicePreferences();
  const update = (patch: Partial<PlayerSettings>) => {
    let latest = settings;
    try {
      if (localStorage.getItem('ogm.settings') !== null) latest = loadSettings();
    } catch {
      // Keep this screen's in-memory settings when storage is unavailable.
    }
    setSettings(saveSettings({ ...latest, ...patch }));
  };

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === 'ogm.settings' || event.key === null) setSettings(loadSettings());
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  if (location.pathname.replace(/\/$/, '') === '/settings/energy') return <Outlet />;

  if (location.pathname.replace(/\/$/, '') !== '/settings') {
    return (
      <div className="settings-screen">
        <header>
          <h1>Settings</h1>
          <nav>
            <Link className="tap-secondary" to="/settings">
              Back to Settings
            </Link>
            <Link className="tap-secondary" to="/settings/energy">
              Minerals and Gas
            </Link>
            <Link className="tap-secondary" to="/settings/credits">
              Credits
            </Link>
          </nav>
        </header>
        <Outlet />
        <p className="settings-build">{currentBuild() ?? 'dev'}</p>
      </div>
    );
  }

  return (
    <div className={`${kit.g} settings-screen settings-glass`}>
      <div className={kit.glows} aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </div>
      <header className="settings-glass-header">
        <GlassOrb size="sm" aria-label="Back" onClick={() => navigate('/all')}>
          <Icon name="caretLeft" />
        </GlassOrb>
        <h1>Settings</h1>
      </header>
      <div className="settings-glass-content">
        <SettingsAccount />
        <section aria-labelledby="settings-sound">
          <h2 id="settings-sound">Sound</h2>
          <GlassRow>
            <label htmlFor="settings-music">Music</label>
            <GlassSlider
              id="settings-music"
              min={0}
              max={1}
              step={0.05}
              value={settings.musicVolume ?? 1}
              onChange={(event) => update({ musicVolume: event.currentTarget.valueAsNumber })}
            />
          </GlassRow>
          <GlassRow>
            <label htmlFor="settings-effects">Effects</label>
            <GlassSlider
              id="settings-effects"
              min={0}
              max={1}
              step={0.05}
              value={settings.volume}
              onChange={(event) => update({ volume: event.currentTarget.valueAsNumber })}
            />
          </GlassRow>
        </section>
        <section aria-labelledby="settings-display">
          <h2 id="settings-display">Display and controls</h2>
          <GlassRow>
            <span className="settings-control-label">Text</span>
            <GlassSegmented
              label="Text size"
              value={settings.textScale <= 0.75 ? '0.75' : settings.textScale >= 1.5 ? '1.5' : '1'}
              options={[
                { value: '0.75', label: 'S' },
                { value: '1', label: 'M' },
                { value: '1.5', label: 'L' },
              ]}
              onValueChange={(value) => update({ textScale: Number(value) })}
            />
          </GlassRow>
          <GlassRow>
            <span className="settings-control-label">Buttons</span>
            <GlassSegmented
              label="Touch button side"
              value={settings.touchSide ?? 'right'}
              options={[
                { value: 'right', ariaLabel: 'Right handed', label: <ControllerSide side="right" /> },
                { value: 'left', ariaLabel: 'Left handed', label: <ControllerSide side="left" /> },
              ]}
              onValueChange={(value) => update({ touchSide: value === 'left' ? 'left' : 'right' })}
            />
          </GlassRow>
        </section>
        <section aria-labelledby="settings-voice">
          <h2 id="settings-voice">Voice</h2>
          <GlassRow>
            <span className="settings-voice-label">Talk live with agents</span>
            <GlassSwitch
              aria-label="Talk live with agents"
              checked={voice.talkLive}
              onCheckedChange={(talkLive) => saveVoicePreferences({ ...voice, talkLive })}
            />
          </GlassRow>
          <GlassRow>
            <span className="settings-voice-label">Read replies aloud</span>
            <GlassSwitch
              aria-label="Read replies aloud"
              checked={voice.readReplies}
              onCheckedChange={(readReplies) => saveVoicePreferences({ ...voice, readReplies })}
            />
          </GlassRow>
        </section>
        <section aria-labelledby="settings-resources">
          <h2 id="settings-resources">Resources</h2>
          <SettingsResources />
        </section>
        <Link className="settings-glass-link ogm-glass-row" to="/settings/credits">
          Credits <Icon name="caretRight" />
        </Link>
      </div>
    </div>
  );
}

function ControllerSide({ side }: { side: 'left' | 'right' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <rect x="3" y="6" width="18" height="12" rx="3" />
      <circle cx={side === 'left' ? 7.5 : 16.5} cy="12" r="2.5" fill="currentColor" />
    </svg>
  );
}
