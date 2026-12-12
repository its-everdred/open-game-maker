import { useCallback, useEffect, useRef, useState } from 'react';
import type { Release } from '@ogm/contracts/browser';

import { GlassButton } from '../../components/glass';
import type { PublishedCapability } from '../../features/editor/api';
import { getOptionalPublished } from '../../features/editor/api';

export type PublishedApi = (gameId: string, etag?: string) => Promise<PublishedCapability>;

export function UpdateIndicator({
  api = getOptionalPublished,
  currentBuildId,
  gameId,
  initialResult,
  onError,
  onPublishedBuild,
  onUpdate,
}: {
  api?: PublishedApi;
  currentBuildId: string;
  gameId: string;
  initialResult?: PublishedCapability;
  onError?(error: unknown): void;
  onPublishedBuild?(release: Pick<Release, 'buildId' | 'version'> | undefined): void;
  onUpdate(): void;
}) {
  const etagRef = useRef<string | undefined>(undefined);
  const baselineBuildRef = useRef<string | undefined>(undefined);
  const initializedRef = useRef(false);
  const [updateBuildId, setUpdateBuildId] = useState<string | undefined>(undefined);
  const initialRef = useRef(initialResult);
  const startedRef = useRef(false);
  const apply = useCallback(
    (result: PublishedCapability) => {
      if (!result.available) {
        initializedRef.current = false;
        baselineBuildRef.current = undefined;
        setUpdateBuildId(undefined);
        onPublishedBuild?.(undefined);
        return;
      }
      if (result.etag !== undefined) etagRef.current = result.etag;
      if (result.modified) {
        if (initializedRef.current && baselineBuildRef.current !== result.value.buildId) {
          setUpdateBuildId(result.value.buildId);
        }
        baselineBuildRef.current = result.value.buildId;
        initializedRef.current = true;
        onPublishedBuild?.({ buildId: result.value.buildId, version: result.value.version });
      }
    },
    [onPublishedBuild],
  );
  const poll = useCallback(async () => {
    apply(await api(gameId, etagRef.current));
  }, [api, gameId, apply]);

  useEffect(() => {
    const run = () => void poll().catch((error: unknown) => onError?.(error));
    if (!startedRef.current) {
      startedRef.current = true;
      if (initialRef.current) apply(initialRef.current);
      else run();
    }
    const interval = setInterval(run, 60_000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') run();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [onError, poll, apply]);

  return updateBuildId !== undefined && updateBuildId !== currentBuildId ? (
    <GlassButton tone="go" className="update-indicator" onClick={onUpdate}>
      Update available
    </GlassButton>
  ) : null;
}
