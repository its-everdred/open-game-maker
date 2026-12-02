import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { GlassButton, GlassInput } from '../../components/glass/Glass';
import { GlassField } from '../../components/glass/GlassForms';
import { api } from '../../lib/api/client';

export function NameForm({ initialName = '', onSaved }: { initialName?: string; onSaved?(): void }) {
  const [name, setName] = useState(initialName);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const queryClient = useQueryClient();
  async function save(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(false);
    try {
      await api('/me/name', { method: 'PATCH', json: { name } });
      await queryClient.invalidateQueries({ queryKey: ['account-capability'] });
      await queryClient.invalidateQueries({ queryKey: ['games'] });
      onSaved?.();
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  }
  return (
    <form onSubmit={(event) => void save(event)}>
      <GlassField id="account-name" label="Name">
        <GlassInput
          id="account-name"
          autoComplete="name"
          required
          maxLength={40}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </GlassField>
      <GlassButton tone="go" type="submit" disabled={pending || !name.trim()}>
        Save
      </GlassButton>
      {error && <p role="alert">Could not save your name. Try again.</p>}
    </form>
  );
}
