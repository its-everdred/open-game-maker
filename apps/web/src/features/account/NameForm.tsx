import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { GlassButton, GlassInput } from '../../components/glass/Glass';
import { GlassField } from '../../components/glass/GlassForms';
import { api, ApiError } from '../../lib/api/client';

export function NameForm({ initialName = '', onSaved }: { initialName?: string; onSaved?(): void }) {
  const [name, setName] = useState(initialName);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const queryClient = useQueryClient();
  async function save(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError('');
    try {
      await api('/me/name', { method: 'PATCH', json: { name } });
      await queryClient.invalidateQueries({ queryKey: ['account-capability'] });
      await queryClient.invalidateQueries({ queryKey: ['games'] });
      onSaved?.();
    } catch (reason) {
      setError(
        reason instanceof ApiError &&
          reason.status === 400 &&
          typeof reason.body === 'object' &&
          reason.body !== null &&
          'error' in reason.body &&
          reason.body.error === 'name_matches_email'
          ? 'Choose a name that is not your email address.'
          : 'Could not save your name. Try again.',
      );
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
          readOnly={pending}
          maxLength={40}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </GlassField>
      <GlassButton tone="go" type="submit" disabled={pending || !name.trim()}>
        Save
      </GlassButton>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
