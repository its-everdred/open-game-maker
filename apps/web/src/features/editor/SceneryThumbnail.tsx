import { useEffect, useRef, useState } from 'react';

const RETRY_DELAYS_MS = [500, 2_000, 5_000];

/** Generate only thumbnails that are visible in the scrolling palette. */
export function SceneryThumbnail({ url }: { url: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [image, setImage] = useState<string>();
  useEffect(() => {
    let active = true;
    let visible = false;
    let nextAttempt: number | undefined = 0;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let observer: IntersectionObserver | undefined;
    const startIfVisible = () => {
      if (!active || !visible || nextAttempt === undefined) return;
      const attempt = nextAttempt;
      nextAttempt = undefined;
      void import('./scenery-thumbnail-renderer')
        .then(({ renderSceneryThumbnail }) => renderSceneryThumbnail(url))
        .then((value) => {
          if (!active) return;
          observer?.disconnect();
          setImage(value);
        })
        .catch(() => {
          if (!active) return;
          if (attempt === RETRY_DELAYS_MS.length) {
            observer?.disconnect();
            return;
          }
          // A cold first open can fail transiently; the renderer drops failed results, so a retry refetches.
          retry = setTimeout(() => {
            retry = undefined;
            nextAttempt = attempt + 1;
            startIfVisible();
          }, RETRY_DELAYS_MS[attempt]);
        });
    };
    const element = ref.current;
    if (element && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver((entries) => {
        const latest = entries.at(-1);
        if (!latest) return;
        visible = latest.isIntersecting;
        startIfVisible();
      });
      observer.observe(element);
    } else {
      visible = true;
      startIfVisible();
    }
    return () => {
      active = false;
      clearTimeout(retry);
      observer?.disconnect();
    };
  }, [url]);
  return (
    <span ref={ref} className="scenery-thumbnail">
      {image ? <img src={image} alt="" /> : null}
    </span>
  );
}
