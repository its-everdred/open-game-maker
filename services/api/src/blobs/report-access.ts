import type { BlobHash } from '@ogm/blob-store';
import { authorize } from '@ogm/policy';
import type { Context } from 'hono';

import { actorFromPrincipal } from '../accounts/families.js';
import { requirePrincipal } from '../app/principal.js';
import type { ApiBindings } from '../app/types.js';

/** Apply the same report-view permission as the bundle route, on every blob request. */
export function isReportBlobAllowed(c: Context<ApiBindings>, hash: BlobHash): boolean {
  const principal = requirePrincipal(c, ['user']);
  const rows = c
    .get('deps')
    .sqlite.prepare(
      `
    SELECT games.family_id AS familyId FROM reports
    JOIN games ON games.id = reports.game_id
    WHERE reports.bundle_key = ?
  `,
    )
    .all(hash) as { familyId: string }[];
  return rows.some((row) => authorize(actorFromPrincipal(principal), 'report.view', { familyId: row.familyId }).ok);
}
