import { GlassRow } from '../../components/glass';
import { useCapability } from '../../lib/api/capability';
import { useSession } from '../../lib/api/session';
import { NameForm } from '../../features/account/NameForm';

export function SettingsAccount() {
  const { data: session } = useSession();
  const capability = useCapability();
  if (!session?.user) return null;
  const name = capability.data?.name || session.user.name || session.user.email;
  const role = capability.data?.capability === 'creator' ? 'Game maker' : capability.data ? 'Player' : undefined;
  return (
    <>
      <GlassRow className="settings-account">
        <span className="settings-account-avatar" aria-hidden="true">
          {name.charAt(0).toUpperCase()}
        </span>
        <span className="settings-account-details">
          <strong>{name}</strong>
          <small>
            {role ? `${role} · ` : ''}
            {session.user.email}
          </small>
        </span>
      </GlassRow>
      {capability.data && (
        <GlassRow>
          <NameForm key={capability.data.name} initialName={capability.data.name} />
        </GlassRow>
      )}
    </>
  );
}
