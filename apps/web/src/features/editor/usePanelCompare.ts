import { useLayoutEffect, useRef, useState } from 'react';

/** Wait for a saved look to replace an edited image in the game's five-second report ring. */
export const SAVED_LOOK_SETTLE_MS = 6_000;

type Capture = () => Promise<string | undefined>;
type Source = { root: HTMLElement; capture: Capture; baseline: unknown };
type Look = Source & { unsaved: boolean; settledAt: number; pending?: boolean; image?: string };

export function usePanelCompare(
  panel: string | undefined,
  unsaved: boolean,
  root: HTMLElement | null | undefined,
  capture: Capture | undefined,
  baseline: unknown,
) {
  const looks = useRef(new Map<string, Look>());
  const [images, setImages] = useState<ReadonlyMap<string, Look>>(() => new Map());
  const [split, setSplit] = useState(false);

  useLayoutEffect(() => () => looks.current.clear(), []);
  useLayoutEffect(() => {
    if (!panel || !root || !capture) return;
    const previous = looks.current.get(panel);
    const sameFrame = previous?.root === root && previous.capture === capture;
    const sameBaseline = sameFrame && previous.baseline === baseline;
    const needsCaptureAfterRevert = !unsaved && !previous?.image && !previous?.pending;
    const mustSettle = sameFrame && previous.unsaved && (!sameBaseline || needsCaptureAfterRevert);
    const look: Look =
      sameBaseline && !mustSettle
        ? previous
        : { root, capture, baseline, unsaved, settledAt: mustSettle ? Date.now() + SAVED_LOOK_SETTLE_MS : 0 };
    look.unsaved = unsaved;
    if (look !== previous) {
      looks.current.set(panel, look);
      setImages((current) => {
        if (!current.has(panel)) return current;
        const next = new Map(current);
        next.delete(panel);
        return next;
      });
    }
    if (unsaved || look.pending || look.image) return;

    const request = () => {
      look.pending = true;
      // The request freezes the report ring before edits sent on the same port can reach the game.
      // Its reply may arrive after an immediate edit while retaining that saved snapshot.
      void capture().then(
        (image) => {
          look.pending = false;
          if (looks.current.get(panel) !== look || !image) return;
          look.image = image;
          setImages((current) => new Map(current).set(panel, look));
        },
        () => {
          look.pending = false;
        },
      );
    };
    const delay = look.settledAt - Date.now();
    if (delay <= 0) {
      request();
      return;
    }
    const timer = setTimeout(request, delay);
    return () => clearTimeout(timer);
  }, [baseline, capture, panel, root, unsaved]);

  useLayoutEffect(() => {
    if (!panel || !unsaved) setSplit(false);
  }, [panel, unsaved]);

  const captured = panel ? images.get(panel) : undefined;
  const image =
    captured && captured.root === root && captured.capture === capture && captured.baseline === baseline
      ? captured.image
      : undefined;
  return { image, split, setSplit };
}
