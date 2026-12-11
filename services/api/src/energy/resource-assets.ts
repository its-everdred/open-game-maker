import type { ResourceAsset } from '@ogm/contracts';

import type { FalCall } from './providers.js';

export function sharePercent(amount: number, total: number): number {
  return total === 0 ? 0 : Math.min(100, (amount / total) * 100);
}

function assetKind(endpoint: string): { kind: string; label: string } {
  if (/rigging/u.test(endpoint)) return { kind: 'rigging', label: 'Rigging' };
  if (/(^|\/)(?:meshy|hunyuan[-_]?3d|tripo[-_]?3d|trellis|sf3d|rodin)|(?:image|text)[-_]to[-_]3d/u.test(endpoint))
    return { kind: 'models', label: '3D models' };
  if (/(?:image|text)[-_]to[-_]video/u.test(endpoint)) return { kind: 'video', label: 'Video' };
  if (/(?:image|text)[-_]to[-_]image|(^|\/)flux[-/]/u.test(endpoint)) return { kind: 'images', label: 'Images' };
  if (/(?:text[-_]to[-_]audio|music[-_]generation)/u.test(endpoint)) return { kind: 'audio', label: 'Audio' };
  return { kind: 'other', label: 'Other asset uses' };
}

// This ledger records charged generation requests, including ones that failed after submission.
export function resourceAssets(calls: FalCall[], total: number): ResourceAsset[] {
  const byKind = new Map<string, { label: string; count: number; usd: number; endpoints: Map<string, number> }>();
  for (const call of calls) {
    const { kind, label } = assetKind(call.endpoint ?? '');
    const group = byKind.get(kind) ?? { label, count: 0, usd: 0, endpoints: new Map<string, number>() };
    const endpoint = call.endpoint ?? 'Unknown generator';
    group.count += 1;
    group.usd += call.usd;
    group.endpoints.set(endpoint, (group.endpoints.get(endpoint) ?? 0) + call.usd);
    byKind.set(kind, group);
  }
  return [...byKind]
    .map(([kind, { label, count, usd, endpoints }]) => ({
      kind,
      label,
      count,
      gasPercent: sharePercent(usd, total),
      items: [...endpoints]
        .map(([endpoint, spend]) => ({
          id: endpoint,
          label: endpoint,
          gasPercent: sharePercent(spend, total),
        }))
        .sort((a, b) => b.gasPercent - a.gasPercent),
    }))
    .sort((a, b) => b.gasPercent - a.gasPercent);
}
