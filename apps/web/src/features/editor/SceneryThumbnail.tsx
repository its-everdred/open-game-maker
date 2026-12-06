import { useEffect, useRef, useState } from 'react';

const RETRY_DELAYS_MS = [500, 2_000, 5_000];

/** Generate only thumbnails that are visible in the scrolling palette. */
export function SceneryThumbnail({ url }: { url: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [image, setImage] = useState<string>();
  useEffect(() => {
    let active = true;
    let requested = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const attempt = (n: number) => {
      void import('./scenery-thumbnail-renderer')
        .then(({ renderSceneryThumbnail }) => renderSceneryThumbnail(url))
        .then((value) => {
          if (active) setImage(value);
        })
        .catch(() => {
          // A cold first open can fail transiently; the renderer drops failed results, so a retry refetches.
          if (active && n < RETRY_DELAYS_MS.length) retry = setTimeout(() => attempt(n + 1), RETRY_DELAYS_MS[n]);
        });
    };
    const start = () => {
      if (requested) return;
      requested = true;
      attempt(0);
    };
    const element = ref.current;
    let observer: IntersectionObserver | undefined;
    if (element && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          start();
          observer?.disconnect();
        }
      });
      observer.observe(element);
    } else start();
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
