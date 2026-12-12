import { useId, useRef, useState } from 'react';
import { SceneIdSchema } from '@ogm/contracts/browser';

import { GlassButton, GlassDialog, GlassField, GlassInput } from '../../../components/glass';
import { ApiError } from '../../../lib/api/client';
import { pushToast } from '../../../lib/notify/slice';

export function MapSaveDialog({
  scene,
  name: savedName,
  dirty,
  onClose,
  onSave,
}: {
  scene: string;
  name?: string;
  dirty: boolean;
  onClose(): void;
  onSave(id: string, name: string): Promise<void>;
}) {
  const id = useId();
  const initialName = savedName ?? scene.replaceAll('-', ' ').trim();
  const [name, setName] = useState(initialName);
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const trimmedName = name.trim();
  const copy = trimmedName !== initialName;
  const sceneId = !copy
    ? scene
    : trimmedName
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9_]+/g, '-')
        .replace(/^-+|-+$/g, '');
  const valid = SceneIdSchema.safeParse(sceneId).success;

  return (
    <GlassDialog title="Save map" onClose={() => !pending.current && onClose()}>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (!valid || pending.current || (!dirty && !copy)) return;
          if (!copy) {
            onClose();
            void onSave(sceneId, trimmedName).catch(() => pushToast('Map could not be saved. Try again.'));
            return;
          }
          if (scene === sceneId) {
            setError('A scene already uses that name. Choose another name.');
            return;
          }
          pending.current = true;
          setSaving(true);
          setError(undefined);
          try {
            await onSave(sceneId, trimmedName);
            onClose();
          } catch (cause) {
            setError(
              cause instanceof ApiError && cause.status === 409
                ? 'A scene already uses that name. Choose another name.'
                : 'Map could not be saved. Try again.',
            );
          } finally {
            pending.current = false;
            setSaving(false);
          }
        }}
      >
        <GlassField id={id} label="Scene name">
          <GlassInput
            id={id}
            value={name}
            maxLength={64}
            disabled={saving}
            aria-invalid={trimmedName.length > 0 && (!valid || error !== undefined)}
            onChange={(event) => {
              setName(event.target.value);
              setError(undefined);
            }}
          />
        </GlassField>
        {error && <p role="alert">{error}</p>}
        <div className="map-save-actions">
          <GlassButton tone="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </GlassButton>
          <GlassButton tone="go" type="submit" disabled={!valid || saving || (!dirty && !copy)}>
            Save
          </GlassButton>
        </div>
      </form>
    </GlassDialog>
  );
}
