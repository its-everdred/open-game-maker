import { useEffect, useState, type RefObject } from 'react';
import type { BuildOrderDocument } from '../../../vendor/aiur-build-order/src/index.js';

type Line = { key: string; path: string; state: string };

/** Connect published dependencies between the renderer's own ticket cards. */
export function BuildOrderConnections({
  mapRef,
  order,
  markup,
}: {
  mapRef: RefObject<HTMLDivElement | null>;
  order: BuildOrderDocument;
  markup: string;
}) {
  const [lines, setLines] = useState<Line[]>([]);
  useEffect(() => {
    const root = mapRef.current;
    if (!root) return;
    const update = () => {
      const bounds = root.getBoundingClientRect();
      const cards = new Map(
        [...root.querySelectorAll<HTMLElement>('tr[data-ticket]')].map((card) => [
          card.dataset.ticket,
          card.getBoundingClientRect(),
        ]),
      );
      setLines(
        order.edges.flatMap((edge, index) => {
          if (edge.kind !== 'depends_on') return [];
          const source = cards.get(edge.to);
          const target = cards.get(edge.from);
          if (!source || !target || !source.width || !target.width) return [];
          const x1 = source.right - bounds.left;
          const y1 = source.top + source.height / 2 - bounds.top;
          const x2 = target.left - bounds.left;
          const y2 = target.top + target.height / 2 - bounds.top;
          const mid = (x1 + x2) / 2;
          return [
            {
              key: `${index}-${edge.from}-${edge.to}`,
              path: `M${x1} ${y1} C${mid} ${y1} ${mid} ${y2} ${x2} ${y2}`,
              state: edge.state ?? 'unknown',
            },
          ];
        }),
      );
    };
    update();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    observer?.observe(root);
    root.querySelectorAll<HTMLElement>('tr[data-ticket]').forEach((card) => observer?.observe(card));
    root.addEventListener('scroll', update, true);
    window.addEventListener('resize', update);
    return () => {
      observer?.disconnect();
      root.removeEventListener('scroll', update, true);
      window.removeEventListener('resize', update);
    };
  }, [mapRef, markup, order]);
  return (
    <svg className="build-order-connections" aria-hidden="true">
      {lines.map((line) => (
        <path key={line.key} d={line.path} data-state={line.state} />
      ))}
    </svg>
  );
}
