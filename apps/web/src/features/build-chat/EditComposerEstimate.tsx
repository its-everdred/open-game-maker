import { useEffect, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { defineComposer, type AiurComposer as ComposerElement } from '@aiur/conversation';
import { MemberEstimate } from '@ogm/contracts/browser';
import { GlassComposerCost } from '../../components/glass/GlassComposerCost';
import costCss from '../../components/glass/glass-composer-cost.css?inline';
import { api } from '../../lib/api/client';
import { EDIT_JOB_COMPLEXITY } from './edit';

const ESTIMATE_MAX_AGE_MS = 30_000;
const estimateNumber = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

type Quote = { cost: string; left?: string };

function estimateQuote(estimate: MemberEstimate): Quote | undefined {
  const { allowance, rangeUnits } = estimate;
  if (!allowance) return;
  const { rangePercent, overBalance, remainingPercent } = allowance;
  const [minimum, maximum] = rangePercent ?? rangeUnits;
  const low = estimateNumber.format(minimum);
  const high = estimateNumber.format(maximum);
  const unit = rangePercent ? '%' : '';
  const cost = `${overBalance || low === high ? high : `${low}–${high}`}${unit}`;
  return { cost, left: overBalance ? `${estimateNumber.format(remainingPercent)}${unit}` : undefined };
}

export function EditComposerEstimate({
  composerRef,
  gameId,
  reading,
}: {
  composerRef: RefObject<ComposerElement | null>;
  gameId: string;
  reading: 'inline' | 'stacked';
}) {
  const [quote, setQuote] = useState<Quote>();
  const [mounts, setMounts] = useState<{ chip: HTMLElement; warning: HTMLElement }>();

  useEffect(() => {
    defineComposer();
    const composer = composerRef.current;
    const root = composer?.shadowRoot;
    const input = root?.querySelector<HTMLTextAreaElement>('[part="input"]');
    const actions = root?.querySelector('[part="actions"]');
    const send = root?.querySelector('[part="send"]');
    if (!composer || !root || !input || !actions || !send) return;

    // The pinned composer has no slots. Mount in its existing card and action row without changing the vendor.
    const style = document.createElement('style');
    style.textContent = costCss + (reading === 'inline' ? '\n.glass-composer-cost { order: 5; }' : '');
    const chip = document.createElement('span');
    const warning = document.createElement('div');
    chip.style.display = warning.style.display = 'contents';
    root.append(style);
    actions.before(warning);
    send.before(chip);
    setMounts({ chip, warning });

    let draftRequest: { controller: AbortController; at: number } | undefined;

    const syncDraft = () => {
      const text =
        composer.hasAttribute('data-recording') || composer.hasAttribute('data-voice-live')
          ? ''
          : composer.value.trim();
      if (!text) {
        if (!draftRequest) return;
        draftRequest.controller.abort();
        draftRequest = undefined;
        setQuote(undefined);
        return;
      }
      // Draft text does not affect the edit's fixed size. Refresh as the creator returns to an old draft.
      const at = Date.now();
      if (draftRequest && at - draftRequest.at < ESTIMATE_MAX_AGE_MS) return;
      draftRequest?.controller.abort();
      const request = new AbortController();
      draftRequest = { controller: request, at };
      setQuote(undefined);
      void api<unknown>('/budget/estimate', {
        method: 'POST',
        json: { gameId, summary: text.slice(0, 2000), complexity: EDIT_JOB_COMPLEXITY },
        signal: request.signal,
      })
        .then((response) => {
          if (request.signal.aborted) return;
          const result = MemberEstimate.safeParse(response);
          if (result.success) setQuote(estimateQuote(result.data));
        })
        .catch(() => {
          // An unavailable estimate is advisory. The composer still submits normally.
        });
    };

    const observer = new MutationObserver(syncDraft);
    observer.observe(composer, { attributes: true, attributeFilter: ['data-recording', 'data-voice-live'] });
    // Successful sends clear the vendor's value programmatically before re-enabling its send control.
    observer.observe(send, { attributes: true, attributeFilter: ['disabled'] });
    let inputWidth: number | undefined;
    const resize =
      typeof ResizeObserver === 'undefined'
        ? undefined
        : new ResizeObserver(([entry]) => {
            const width = entry?.contentRect.width;
            if (width === undefined || inputWidth === width) return;
            inputWidth = width;
            // The vendor resizes on text changes. A quote can also change the width available to the draft.
            input.style.height = 'auto';
            if (input.scrollHeight) input.style.height = `${input.scrollHeight}px`;
          });
    resize?.observe(input);
    input.addEventListener('input', syncDraft);
    input.addEventListener('focus', syncDraft);
    window.addEventListener('focus', syncDraft);
    composer.addEventListener('aiur-send', syncDraft);
    syncDraft();
    return () => {
      draftRequest?.controller.abort();
      observer.disconnect();
      resize?.disconnect();
      input.removeEventListener('input', syncDraft);
      input.removeEventListener('focus', syncDraft);
      window.removeEventListener('focus', syncDraft);
      composer.removeEventListener('aiur-send', syncDraft);
      style.remove();
      chip.remove();
      warning.remove();
    };
  }, [composerRef, gameId, reading]);

  if (!quote || !mounts) return null;
  return (
    <>
      {createPortal(<GlassComposerCost cost={quote.cost} over={quote.left !== undefined} />, mounts.chip)}
      {quote.left !== undefined &&
        createPortal(<GlassComposerCost variant="warning" cost={quote.cost} left={quote.left} />, mounts.warning)}
    </>
  );
}
