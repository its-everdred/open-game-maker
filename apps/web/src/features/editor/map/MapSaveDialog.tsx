import { useId, useRef, useState } from 'react';
import { SceneIdSchema } from '@ogm/contracts/browser';

import { GlassButton, GlassDialog, GlassField, GlassInput } from '../../../components/glass';
import { ApiError } from '../../../lib/api/client';
import { pushToast } from '../../../lib/notify/slice';

export function MapSaveDialog({
  scene,
  dirty,
  onClose,
  onSave,
}: {
  scene: string;
  dirty: boolean;
  onClose(): void;
  onSave(id: string, name: string): Promise<void>;
}) {
  const id = useId();
  const initialName = scene.replaceAll('-', ' ');
  const [name, setName] = useState(initialName);
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const sceneId =
    name === initialName
      ? scene
      : name
          .trim()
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
          if (!valid || pending.current || (!dirty && scene === sceneId)) return;
          if (scene === sceneId) {
            onClose();
            void onSave(sceneId, name.trim()).catch(() => pushToast('Map could not be saved. Try again.'));
            return;
          }
          pending.current = true;
          setSaving(true);
          setError(undefined);
          try {
            await onSave(sceneId, name.trim());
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
            aria-invalid={name.trim().length > 0 && !valid}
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
          <GlassButton tone="go" type="submit" disabled={!valid || saving || (!dirty && scene === sceneId)}>
            Save
          </GlassButton>
        </div>
      </form>
    </GlassDialog>
  );
}
