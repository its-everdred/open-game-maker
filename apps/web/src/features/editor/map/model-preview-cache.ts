import type { SceneModelPreview } from '../scenery-thumbnail-renderer';

/** Keep the current scene's previews until it closes, so a large scene does not continually evict itself. */
export function createModelPreviewCache(onChange: () => void, release: (preview: SceneModelPreview) => void) {
  const previews = new Map<string, SceneModelPreview>();
  const requested = new Set<string>();
  const retryTimers = new Map<string, ReturnType<typeof setTimeout>>();
  let active = true;
  return {
    get(key: string, load?: (isActive: () => boolean) => Promise<SceneModelPreview>) {
      if (active && load && !requested.has(key)) {
        requested.add(key);
        void load(() => active)
          .then((preview) => {
            if (active) previews.set(key, preview);
          })
          .catch(() => {
            if (!active) return;
            // Keep failed requests blocked until the retry delay expires: redraws
            // while the asset is unavailable must not spin on the network.
            const timer = setTimeout(() => {
              retryTimers.delete(key);
              requested.delete(key);
              if (active) onChange();
            }, 5_000);
            retryTimers.set(key, timer);
          })
          .finally(() => {
            if (active) onChange();
          });
      }
      return previews.get(key);
    },
    dispose() {
      active = false;
      for (const preview of previews.values()) release(preview);
      for (const timer of retryTimers.values()) clearTimeout(timer);
      previews.clear();
      requested.clear();
      retryTimers.clear();
    },
  };
}
