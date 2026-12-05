import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Card, Media } from './cards.ts';
import { routeMissingDesign } from './design-route.ts';
import { decisionScreens, parityVerdict, type GateScreen } from './parity-gate.ts';
import type { Run, Source } from './sources.ts';

/**
 * Hold back game UI rounds without a passing parity report and send each refusal to its worker once.
 * Passing rounds show the mock | design | live sheets before the worker's own media.
 */
export function gateParityRounds(
  open: Card[],
  options: {
    source: (card: Card) => Source;
    labels: (card: Card) => string[];
    stage: (path: string) => Media | undefined;
    permitted: (path: string) => boolean;
    run: Run;
    decide: string;
    state: string;
    attention?: string;
  },
): Set<string> {
  const blocked = new Set<string>();
  const ledgerPath = join(options.state, 'parity-gate.txt');
  const sent = new Set(existsSync(ledgerPath) ? readFileSync(ledgerPath, 'utf8').split('\n').filter(Boolean) : []);
  const screens = new Map<string, GateScreen[]>();
  for (let i = open.length - 1; i >= 0; i--) {
    const card = open[i]!;
    const reportPath = card.parity;
    delete card.parity;
    if (!card.ticket) continue;
    const source = options.source(card);
    const verdict = parityVerdict({
      labels: options.labels(card),
      ticket: card.ticket,
      ...(reportPath ? { reportPath } : {}),
      ...(card.play ? { play: card.play } : {}),
      screens: () => {
        if (!screens.has(source.checkout)) screens.set(source.checkout, decisionScreens(source.checkout));
        return screens.get(source.checkout)!;
      },
      permitted: options.permitted,
    });
    if (verdict.kind === 'skip') continue;
    let reason = verdict.kind === 'refuse' ? verdict.reason : undefined;
    if (verdict.kind === 'pass') {
      const sheets = verdict.sheets.map(options.stage);
      if (sheets.every(Boolean)) {
        const staged = sheets as Media[];
        card.shared = [...staged, ...card.shared.filter((item) => !staged.some((sheet) => sheet.src === item.src))];
        continue;
      }
      reason = 'parity sheet is missing or outside the media roots';
    }
    open.splice(i, 1);
    blocked.add(card.key);
    console.error(`CARD-BLOCKED ${card.key}: ${reason ?? 'screen has no design source'}`);
    const marker = `${card.repo}#${card.source ?? ''}#${card.ticket}#${card.key}#${createHash('sha256')
      .update(reason ?? 'design')
      .digest('hex')
      .slice(0, 16)}`;
    if (sent.has(marker)) continue;
    if (verdict.kind === 'design') routeMissingDesign(source, card.ticket, options.decide, options.run);
    else
      options.run(
        options.decide,
        [
          source.decideRepo,
          String(card.ticket),
          `${reason}; fix and re-run gm design parity before the round, then raise it with gm command request --parity <parity.json>`,
        ],
        source.checkout,
      );
    console.error(`HS_ATTENTION parity-gate ${card.ticket}`);
    if (options.attention)
      appendFileSync(
        options.attention,
        `- ${new Date().toISOString().slice(11, 16)}Z parity-gate ${source.decideRepo}#${card.ticket}: ${reason ?? 'no design source'}\n`,
      );
    appendFileSync(ledgerPath, `${marker}\n`, { mode: 0o600 });
    sent.add(marker);
  }
  return blocked;
}
