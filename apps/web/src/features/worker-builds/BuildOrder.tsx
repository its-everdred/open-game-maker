import { useQuery } from '@tanstack/react-query';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  parseBuildOrder,
  renderReview,
  STYLES,
  type BuildOrderDocument,
} from '../../../vendor/aiur-build-order/src/index.js';
import { GlassButton, GlassOrb, GlassPane, GlassProgress, GlassSelect } from '../../components/glass';
import { api } from '../../lib/api/client';
import { BuildOrderConnections } from './BuildOrderConnections';
import { TicketConversation, type ConversationTarget } from './TicketConversation';
import './build-order.css';
import { Icon } from '../../components/Icon';

export function BuildOrder({
  gameId,
  creatorId,
  onBack,
  onClose,
}: {
  gameId: string;
  creatorId?: string;
  onBack: () => void;
  onClose?: () => void;
}) {
  const path = `/games/${encodeURIComponent(gameId)}/build-order`;
  const features = useQuery({
    queryKey: ['build-order-features', creatorId, gameId],
    queryFn: () => api<{ features: string[] }>(path),
    enabled: Boolean(creatorId),
  });
  const [selected, setSelected] = useState<string>();
  const [conversation, setConversation] = useState<ConversationTarget>();
  const [detail, setDetail] = useState<ConversationTarget>();
  const sectionRef = useRef<HTMLElement>(null);
  const mapRef = useRef<HTMLDivElement>(null);
  const focusedTicket = useRef<string | null>(null);
  useEffect(() => {
    const viewport = window.matchMedia?.('(min-width: 900px)');
    const onChange = (event: MediaQueryListEvent) => {
      if (!event.matches) setDetail(undefined);
    };
    viewport?.addEventListener?.('change', onChange);
    return () => viewport?.removeEventListener?.('change', onChange);
  }, []);
  const available = features.isError ? [] : (features.data?.features ?? []);
  const feature = selected && available.includes(selected) ? selected : available[0];
  const order = useQuery({
    queryKey: ['build-order', creatorId, gameId, feature],
    queryFn: () => api<object>(`${path}/${encodeURIComponent(feature!)}`),
    enabled: Boolean(creatorId && feature),
  });
  let markup: string | undefined;
  let parsedOrder: BuildOrderDocument | undefined;
  if (order.data && !order.isError) {
    try {
      // Replace upstream URLs with local, intercepted links to the app's chat.
      const document = structuredClone(order.data) as {
        tickets?: Array<{ number: number; title: string; url?: string | null }>;
      };
      for (const ticket of document.tickets ?? []) ticket.url = `#ticket-${ticket.number}`;
      const parsed = parseBuildOrder(document);
      if (!parsed.ok) throw new Error(parsed.error.message);
      parsedOrder = parsed.document;
      markup = renderReview(parsedOrder, { compact: true, selectedTicket: detail?.ticket });
    } catch {
      /* Show the unavailable state below. */
    }
  }
  const detailTicket = parsedOrder?.tickets.find((ticket) => String(ticket.number) === detail?.ticket);
  const detailProgress = parsedOrder?.progress.status === 'known' ? detailTicket?.progress_percent : null;
  const related = (direction: 'after' | 'unblocks') =>
    detailTicket?.edges
      .filter((edge) => edge.kind === 'depends_on' && (direction === 'after' ? edge.from : edge.to) === detailTicket.id)
      .map((edge) => parsedOrder?.byId.get(direction === 'after' ? edge.to : edge.from))
      .filter((ticket) => ticket !== undefined) ?? [];
  useLayoutEffect(() => {
    if (focusedTicket.current && document.activeElement === document.body) {
      const link = [...(mapRef.current?.querySelectorAll<HTMLAnchorElement>('a[href^="#ticket-"]') ?? [])].find(
        (item) => item.getAttribute('href') === focusedTicket.current,
      );
      if (markup && link) link.focus();
      else {
        focusedTicket.current = null;
        sectionRef.current?.querySelector<HTMLButtonElement>('button[aria-label="Back to activity"]')?.focus();
      }
    }
  }, [markup]);
  if (!creatorId) return null;
  return (
    <section className="build-order" aria-label="Build order" ref={sectionRef}>
      <style>{STYLES}</style>
      <header className="build-order-header">
        <GlassOrb size="sm" aria-label="Back to activity" onClick={onBack}>
          <svg
            viewBox="0 0 24 24"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </GlassOrb>
        <h2>
          <span className="build-order-title-phone">Build order</span>
          <span className="build-order-title-desktop">
            {parsedOrder?.root?.title ?? parsedOrder?.title ?? 'Build order'}
          </span>
        </h2>
        {onClose && (
          <GlassOrb size="sm" aria-label="Close activity" onClick={onClose}>
            <Icon name="close" />
          </GlassOrb>
        )}
      </header>
      {features.isLoading && <p>Loading…</p>}
      {features.isError && <p role="alert">Build order unavailable.</p>}
      {!features.isError && features.data?.features.length === 0 && <p>Build order unavailable.</p>}
      {available.length > 1 && (
        <GlassSelect aria-label="Build order" value={feature} onChange={(event) => setSelected(event.target.value)}>
          {available.map((key) => (
            <option key={key} value={key}>
              {key}
            </option>
          ))}
        </GlassSelect>
      )}
      {order.isLoading && feature && <p>Loading…</p>}
      {(order.isError || (order.data && !markup)) && <p role="alert">Build order unavailable.</p>}
      <div
        className="build-order-content"
        onClick={(event) => {
          const link = (event.target as Element).closest('a[href^="#ticket-"]');
          const number = link?.getAttribute('href')?.match(/^#ticket-([1-9][0-9]*)$/u)?.[1];
          const tickets = (order.data as { tickets?: Array<{ number: number; title: string }> } | undefined)?.tickets;
          const ticket = tickets?.find((row) => String(row.number) === number);
          if (ticket) {
            event.preventDefault();
            const target = { gameId, ticket: number!, title: ticket.title };
            if (window.matchMedia?.('(min-width: 900px)').matches) setDetail(target);
            else setConversation(target);
          }
        }}
      >
        <div
          className="build-order-map"
          ref={mapRef}
          onFocusCapture={(event) => {
            if (event.target instanceof HTMLAnchorElement) focusedTicket.current = event.target.getAttribute('href');
          }}
          onBlurCapture={(event) => {
            const target = event.target;
            if (event.relatedTarget) focusedTicket.current = null;
            else
              queueMicrotask(() => {
                if (target.isConnected) focusedTicket.current = null;
              });
          }}
        >
          {markup && <div dangerouslySetInnerHTML={{ __html: markup }} />}
          {markup && parsedOrder && <BuildOrderConnections mapRef={mapRef} order={parsedOrder} markup={markup} />}
        </div>
        {detail && detailTicket && markup && (
          <GlassPane className="build-order-detail">
            <span>#{detail.ticket}</span>
            <h3>{detailTicket.title}</h3>
            {detailProgress == null ? <span>—</span> : <GlassProgress value={detailProgress} label="Progress" />}
            {(['after', 'unblocks'] as const).map((direction) => (
              <section key={direction}>
                <h4>{direction === 'after' ? 'After' : 'Unblocks'}</h4>
                {related(direction).length === 0 ? (
                  <span>—</span>
                ) : (
                  related(direction).map((ticket) => (
                    <p key={ticket.id}>
                      #{ticket.number ?? ticket.id} {ticket.title}
                    </p>
                  ))
                )}
              </section>
            ))}
            <GlassButton onClick={() => setConversation({ ...detail, title: detailTicket.title })}>
              Open chat
            </GlassButton>
          </GlassPane>
        )}
      </div>
      {conversation &&
        feature &&
        !features.isError &&
        !order.isError &&
        (order.data as { tickets?: Array<{ number: number }> } | undefined)?.tickets?.some(
          (ticket) => String(ticket.number) === conversation.ticket,
        ) && (
          <TicketConversation creatorId={creatorId} ticket={conversation} onClose={() => setConversation(undefined)} />
        )}
    </section>
  );
}
