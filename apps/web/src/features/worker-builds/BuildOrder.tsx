import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { renderGraph, renderReview, STYLES } from '../../../vendor/aiur-build-order/src/index.js';
import { GlassOrb } from '../../components/glass';
import { api } from '../../lib/api/client';
import { TicketConversation, type ConversationTarget } from './TicketConversation';
import './build-order.css';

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
  const available = features.isError ? [] : (features.data?.features ?? []);
  const feature = selected && available.includes(selected) ? selected : available[0];
  const order = useQuery({
    queryKey: ['build-order', creatorId, gameId, feature],
    queryFn: () => api<object>(`${path}/${encodeURIComponent(feature!)}`),
    enabled: Boolean(creatorId && feature),
  });
  if (!creatorId) return null;
  let markup: string | undefined;
  let graph: string | undefined;
  if (order.data && !order.isError) {
    try {
      // Replace upstream URLs with local, intercepted links to the app's chat.
      const document = structuredClone(order.data) as {
        tickets?: Array<{ number: number; title: string; url?: string | null }>;
      };
      for (const ticket of document.tickets ?? []) ticket.url = `#ticket-${ticket.number}`;
      markup = renderReview(document);
      graph = renderGraph(document);
    } catch {
      /* Show the unavailable state below. */
    }
  }
  return (
    <section className="build-order" aria-label="Build order">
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
        <h2>Build order</h2>
        {onClose && (
          <GlassOrb size="sm" aria-label="Close activity" onClick={onClose}>
            ×
          </GlassOrb>
        )}
      </header>
      {features.isLoading && <p>Loading…</p>}
      {features.isError && <p role="alert">Build order unavailable.</p>}
      {!features.isError && features.data?.features.length === 0 && <p>Build order unavailable.</p>}
      {available.length > 1 && (
        <select aria-label="Build order" value={feature} onChange={(event) => setSelected(event.target.value)}>
          {available.map((key) => (
            <option key={key} value={key}>
              {key}
            </option>
          ))}
        </select>
      )}
      {order.isLoading && feature && <p>Loading…</p>}
      {(order.isError || (order.data && !markup)) && <p role="alert">Build order unavailable.</p>}
      <div
        onClick={(event) => {
          const link = (event.target as Element).closest('a[href^="#ticket-"]');
          const number = link?.getAttribute('href')?.match(/^#ticket-([1-9][0-9]*)$/u)?.[1];
          const tickets = (order.data as { tickets?: Array<{ number: number; title: string }> } | undefined)?.tickets;
          const ticket = tickets?.find((row) => String(row.number) === number);
          if (ticket) {
            event.preventDefault();
            setConversation({ gameId, ticket: number!, title: ticket.title });
          }
        }}
      >
        {markup && <div dangerouslySetInnerHTML={{ __html: markup }} />}
        {graph && <div className="build-order-graph" dangerouslySetInnerHTML={{ __html: graph }} />}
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
