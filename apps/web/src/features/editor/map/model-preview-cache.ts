import type { SceneModelPreview } from '../scenery-thumbnail-renderer';

/** Keep the current scene's previews until it closes, so a large scene does not continually evict itself. */
export function createModelPreviewCache(onChange: () => void, release: (preview: SceneModelPreview) => void) {
  const previews = new Map<string, SceneModelPreview>();
  const requested = new Set<string>();
  let active = true;
  return {
    get(key: string, load?: (isActive: () => boolean) => Promise<SceneModelPreview>) {
      if (active && load && !requested.has(key)) {
        requested.add(key);
        void load(() => active)
          .then((preview) => {
            if (active) previews.set(key, preview);
          })
          .catch(() => undefined)
          .finally(() => {
            if (active) onChange();
          });
      }
      return previews.get(key);
    },
    dispose() {
      active = false;
      for (const preview of previews.values()) release(preview);
      previews.clear();
      requested.clear();
    },
  };
}
