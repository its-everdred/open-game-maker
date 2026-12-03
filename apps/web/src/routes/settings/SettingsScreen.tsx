import { Link, Outlet } from 'react-router';

import { currentBuild } from '../../app/app-version';
import { useCapability } from '../../lib/api/capability';
import { NameForm } from '../../features/account/NameForm';
import { GlassRow } from '../../components/glass/Glass';

import './settings.css';

export function SettingsScreen() {
  const account = useCapability();
  return (
    <div className="settings-screen">
      <header>
        <h1>Settings</h1>
        <nav>
          <Link className="tap-secondary" to="/settings/energy">
            Minerals and Gas
          </Link>
          <Link className="tap-secondary" to="/settings/credits">
            Credits
          </Link>
        </nav>
      </header>
      {account.data && (
        <GlassRow>
          <NameForm key={account.data.name} initialName={account.data.name} />
        </GlassRow>
      )}
      <Outlet />
      <p className="settings-build">{currentBuild() ?? 'dev'}</p>
    </div>
  );
}
