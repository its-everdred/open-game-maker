import { useState } from 'react';
import { Icon } from '../../components/Icon';
import { GlassOrb } from '../../components/glass';
import { useSaveName } from '../../features/account/NameForm';
import { useCapability } from '../../lib/api/capability';
import { useSession } from '../../lib/api/session';

export function SettingsAccount() {
  const { data: session } = useSession();
  const capability = useCapability();
  if (!session?.user) return null;
  const name = capability.data?.name || session.user.name || session.user.email;
  return (
    <div className="settings-row settings-account">
      <span className="settings-account-avatar" aria-hidden="true">
        {name.charAt(0).toUpperCase()}
      </span>
      <span className="settings-grow">
        {capability.data ? <NameField key={capability.data.name} initialName={capability.data.name} /> : name}
        <small>{session.user.email}</small>
      </span>
    </div>
  );
}

/* The name is edited where it is shown; Save appears only once it has changed, inside the row. */
function NameField({ initialName }: { initialName: string }) {
  const [name, setName] = useState(initialName);
  const { save, pending, error } = useSaveName();
  return (
    <>
      <form
        className="settings-name"
        onSubmit={(event) => {
          event.preventDefault();
          void save(name);
        }}
      >
        <input
          aria-label="Name"
          autoComplete="name"
          required
          maxLength={40}
          readOnly={pending}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        {name !== initialName && (
          <GlassOrb size="sm" type="submit" aria-label="Save name" disabled={pending || !name.trim()}>
            <Icon name="check" />
          </GlassOrb>
        )}
      </form>
      {error && <small role="alert">{error}</small>}
    </>
  );
}
