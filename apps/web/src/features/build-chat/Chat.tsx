import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';

import type { BudgetStatus, ChatAttachment, Job, VoiceTarget } from '@ogm/contracts';

import { queryClient } from '../../app/query';
import { api } from '../../lib/api/client';
import { admitJob, admissionRefusal, type AdmissionResult, type SupportedOffer } from '../scope-chat/admit';
import { energyRefusalText } from '../energy/api';
import { Offers } from '../scope-chat/Offers';
import { AllowanceStatus } from '../scope-chat/ScopeChat';
import { Composer } from './Composer';
import { AiurComposer } from './AiurComposer';
import { uploadChatAttachment, uploadPrivateChatAttachment } from './attachments';
import type { EditDraft } from './dock';
import { editJobRequest } from './edit';
import { gameJobsQueryKey, isTerminal, myJobsQueryKey } from './jobs';
import { MessageList } from './MessageList';
import { ConversationReviews } from '../worker-builds/ConversationReviews';
import { reduceMessages, subscribeChat, subscribePrivateChat, type StreamedChatMessage } from './stream';
import './chat.css';

type Refusal = Extract<AdmissionResult, { kind: 'refused' }>;
type ConversationSummary = { id: string; kind: string; branchId: string; phase?: string; createdAt?: string };

export function Chat({
  jobId,
  job,
  draft,
  onBack,
  onAdmitted,
  onMessages,
  heading = true,
  useAiurComposer = false,
  composerReading = 'inline',
  dictationTarget,
  conversationVoiceTarget,
}: {
  jobId?: string;
  job?: Job;
  draft?: EditDraft;
  onBack(): void;
  onAdmitted?(jobId: string, draft: EditDraft): void;
  onMessages?(jobId: string, messages: StreamedChatMessage[]): void;
  // The dock keeps its own header; the conversation modal already names the job, so it hides this one.
  heading?: boolean;
  useAiurComposer?: boolean;
  composerReading?: 'inline' | 'stacked';
  dictationTarget?: VoiceTarget;
  conversationVoiceTarget?: VoiceTarget;
}) {
  const streamId = jobId ?? job?.id;
  const target: EditDraft = job
    ? { gameId: job.gameId, branchId: job.branchId, title: job.plan.title }
    : (draft ?? { gameId: '', branchId: 'main', title: '' });
  const canPost = streamId !== undefined && !(job && job.id === streamId && isTerminal(job.state));
  const [messages, setMessages] = useState<StreamedChatMessage[]>([]);
  const [history, setHistory] = useState<ConversationSummary[]>([]);
  const [tab, setTab] = useState<'chat' | 'reviews'>('chat');
  const [pendingText, setPendingText] = useState('');
  const [refusal, setRefusal] = useState<Refusal>();
  const [waitingForAdmin, setWaitingForAdmin] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [composerEpoch, setComposerEpoch] = useState(0);
  const [admissionError, setAdmissionError] = useState('');
  const since = useRef(0);
  const previousStream = useRef<string | undefined>(undefined);
  const admittingRef = useRef(false);
  const resumeLookup = useRef<Promise<string | undefined> | undefined>(undefined);
  const voiceLookup = useRef<Promise<string | undefined> | undefined>(undefined);
  const voiceGeneration = useRef(0);
  const admissionKeyRef = useRef<{ text: string; key: string }>(undefined);
  const pendingMessages = useRef(new Map<string, string>());
  const admissionReused = useRef(false);
  const mountedRef = useRef(true);
  const budget = useQuery({
    queryKey: ['build-chat', 'edit-budget', target.gameId],
    queryFn: () => api<BudgetStatus>('/budget/status'),
    enabled: waitingForAdmin,
    refetchInterval: waitingForAdmin ? 30_000 : false,
  });

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(
    () => () => {
      voiceGeneration.current += 1;
      voiceLookup.current = undefined;
    },
    [streamId, target.gameId, target.branchId],
  );

  useEffect(() => {
    if (streamId !== undefined || !draft) return;
    let current = true;
    const lookup = api<{ conversations: ConversationSummary[] }>(
      `/games/${encodeURIComponent(draft.gameId)}/conversations`,
    ).then(async ({ conversations }) => {
      if (!Array.isArray(conversations)) throw new Error('conversation_history_unavailable');
      const matching = conversations.filter((item) => item.branchId === draft.branchId);
      if (current) setHistory(matching);
      const existing = matching.find((item) => item.kind === 'edit');
      if (existing?.phase && existing.phase !== 'released') {
        await api(
          `/games/${encodeURIComponent(draft.gameId)}/conversations/${encodeURIComponent(existing.id)}/resume`,
          { method: 'POST' },
        );
      }
      return existing?.id;
    });
    resumeLookup.current = lookup;
    void lookup
      .then((existing) => {
        if (current && !admittingRef.current && existing) onAdmitted?.(existing, draft);
      })
      .catch(() => {
        if (current) setAdmissionError('The conversation could not be resumed. Try again.');
      });
    return () => {
      current = false;
    };
  }, [streamId, draft, onAdmitted]);

  useEffect(() => {
    if (streamId === undefined) return;
    if (previousStream.current !== undefined && previousStream.current !== streamId) setMessages([]);
    previousStream.current = streamId;
    since.current = 0;
    const subscribe = streamId.startsWith('c_')
      ? (listener: (message: StreamedChatMessage, sequence: number) => void) =>
          subscribePrivateChat(target.gameId, streamId, listener)
      : (listener: (message: StreamedChatMessage, sequence: number) => void) =>
          subscribeChat(streamId, since.current, listener);
    return subscribe((message, sequence) => {
      since.current = Math.max(since.current, sequence);
      setMessages((current) => reduceMessages(current, message));
    });
  }, [streamId, target.gameId]);

  useEffect(() => {
    if (streamId !== undefined) onMessages?.(streamId, messages);
  }, [streamId, messages, onMessages]);

  const addMessage = (message: StreamedChatMessage) => setMessages((current) => reduceMessages(current, message));
  const removeMessage = (messageId: string) => setMessages((current) => current.filter(({ id }) => id !== messageId));
  const voiceTarget = useMemo(
    () =>
      conversationVoiceTarget ??
      (job && canPost
        ? {
            kind: 'build' as const,
            game_id: job.gameId,
            job_id: job.id,
            ticket: job.aiurIssueNumber === null ? '' : String(job.aiurIssueNumber),
            creator_id: job.creatorId,
          }
        : undefined),
    [canPost, job, conversationVoiceTarget],
  );

  const onVoiceActivity = () => {
    if (streamId || !draft || voiceLookup.current) return;
    const generation = voiceGeneration.current;
    const lookup = (async () => {
      // The voice host admits the worker asynchronously after the final transcript.
      for (
        let attempt = 0;
        attempt < 20 && mountedRef.current && generation === voiceGeneration.current;
        attempt += 1
      ) {
        const result = await api<{ conversations: ConversationSummary[] }>(
          `/games/${encodeURIComponent(draft.gameId)}/conversations`,
        );
        if (!Array.isArray(result.conversations)) throw new Error('conversation_history_unavailable');
        const match = result.conversations.find((item) => item.kind === 'edit' && item.branchId === draft.branchId);
        if (match && (!match.phase || match.phase === 'released')) return match.id;
        await new Promise((resolve) => window.setTimeout(resolve, 500));
      }
      return undefined;
    })();
    voiceLookup.current = lookup;
    void lookup
      .then((id) => {
        if (id && mountedRef.current && generation === voiceGeneration.current && !admittingRef.current)
          onAdmitted?.(id, draft);
      })
      .catch(() => {
        if (mountedRef.current && generation === voiceGeneration.current)
          setAdmissionError('The conversation could not be resumed. Try again.');
      })
      .finally(() => {
        if (voiceLookup.current === lookup) voiceLookup.current = undefined;
      });
  };

  const admit = async (text: string, start: 'now' | 'at_reset'): Promise<string | undefined> => {
    if (admittingRef.current) throw new Error('admission in flight');
    admittingRef.current = true;
    setSubmitting(true);
    setAdmissionError('');
    // One key per instruction, so a retry after a lost response finds the job the first request created.
    if (admissionKeyRef.current?.text !== text)
      admissionKeyRef.current = {
        text,
        key:
          conversationVoiceTarget?.kind === 'edit'
            ? `voice-edit:${conversationVoiceTarget.game_id}:${conversationVoiceTarget.session_id}`
            : job && !draft
              ? `edit:${crypto.randomUUID()}`
              : rememberedAdmissionKey(target),
      };
    try {
      if (job && !draft) {
        const result = await admitJob(editJobRequest(target, text, start, admissionKeyRef.current.key));
        if (result.kind === 'refused') {
          setPendingText(text);
          setRefusal(result);
          return undefined;
        }
        admissionKeyRef.current = undefined;
        admissionReused.current = result.reused === true && result.samePlan !== true;
        if (mountedRef.current) onAdmitted?.(result.jobId, target);
        return result.jobId;
      }
      if (start !== 'now') throw new Error('conversation_cannot_be_queued');
      let existing = (await voiceLookup.current) ?? (await resumeLookup.current);
      // Voice admission happens independently of the initial history lookup.
      // Re-read before a typed follow-up so it joins the conversation voice created.
      if (!existing && conversationVoiceTarget?.kind === 'edit') {
        const current = await api<{ conversations: ConversationSummary[] }>(
          `/games/${encodeURIComponent(target.gameId)}/conversations`,
        );
        if (!Array.isArray(current.conversations)) throw new Error('conversation_history_unavailable');
        const match = current.conversations.find((item) => item.kind === 'edit' && item.branchId === target.branchId);
        if (match?.phase && match.phase !== 'released') {
          await api(
            `/games/${encodeURIComponent(target.gameId)}/conversations/${encodeURIComponent(match.id)}/resume`,
            {
              method: 'POST',
            },
          );
        }
        existing = match?.id;
      }
      if (existing) {
        await postChatText(existing, text, undefined, target.gameId, pendingMessages.current);
        forgetAdmissionKey(target);
        admissionKeyRef.current = undefined;
        if (mountedRef.current) onAdmitted?.(existing, target);
        return existing;
      }
      const accepted = await api<{ conversationId: string }>(
        `/games/${encodeURIComponent(target.gameId)}/conversations`,
        {
          method: 'POST',
          json: { branchId: target.branchId, kind: 'edit', text, idempotencyKey: admissionKeyRef.current.key },
        },
      );
      forgetAdmissionKey(target);
      admissionKeyRef.current = undefined;
      admissionReused.current = false;
      setRefusal(undefined);
      setWaitingForAdmin(false);
      void queryClient.invalidateQueries({ queryKey: myJobsQueryKey });
      void queryClient.invalidateQueries({ queryKey: gameJobsQueryKey(target.gameId) });
      if (mountedRef.current) onAdmitted?.(accepted.conversationId, target);
      return accepted.conversationId;
    } catch (error) {
      const result = admissionRefusal(error);
      if (result) {
        setPendingText(text);
        setRefusal(result);
        return undefined;
      }
      throw error;
    } finally {
      admittingRef.current = false;
      setSubmitting(false);
    }
  };

  const retry = async (start: 'now' | 'at_reset') => {
    try {
      await admit(pendingText, start);
    } catch {
      setAdmissionError('The build could not be started. Try again.');
    }
  };

  const choose = (offer: SupportedOffer) => {
    if (offer === 'queue') return retry('at_reset');
    setWaitingForAdmin(true);
  };

  return (
    <section className="build-chat-chat" aria-label={`${job?.plan.title ?? target.title} build chat`}>
      {heading ? (
        <header className="build-chat-chat-head">
          <button className="build-chat-back tap-secondary" type="button" onClick={onBack}>
            Back
          </button>
          <h3>{job?.plan.title ?? target.title}</h3>
        </header>
      ) : null}
      {history.length > 0 ? (
        <nav className="build-chat-history" aria-label="Past conversations">
          {history.map((item) => (
            <button
              className="tap-secondary"
              key={item.id}
              type="button"
              disabled={item.id === streamId || submitting}
              onClick={() => {
                if (item.phase && item.phase !== 'released') {
                  setSubmitting(true);
                  void api(
                    `/games/${encodeURIComponent(target.gameId)}/conversations/${encodeURIComponent(item.id)}/resume`,
                    { method: 'POST' },
                  )
                    .then(() => {
                      if (!mountedRef.current) return;
                      setMessages([]);
                      setComposerEpoch((value) => value + 1);
                      onAdmitted?.(item.id, target);
                    })
                    .catch(() => {
                      if (mountedRef.current) setAdmissionError('The conversation could not be resumed. Try again.');
                    })
                    .finally(() => {
                      if (mountedRef.current) setSubmitting(false);
                    });
                } else {
                  setMessages([]);
                  setComposerEpoch((value) => value + 1);
                  onAdmitted?.(item.id, target);
                }
              }}
            >
              {item.kind === 'repair' ? 'Bug report' : 'Editor chat'}
              {item.createdAt ? ` · ${item.createdAt.slice(0, 10)}` : ''}
            </button>
          ))}
        </nav>
      ) : null}
      {job?.aiurIssueNumber != null && (
        <div className="conversation-tabs" role="tablist" aria-label="Conversation">
          <button
            className="tap-secondary"
            type="button"
            role="tab"
            aria-selected={tab === 'chat'}
            onClick={() => setTab('chat')}
          >
            Chat
          </button>
          <button
            className="tap-secondary"
            type="button"
            role="tab"
            aria-selected={tab === 'reviews'}
            onClick={() => setTab('reviews')}
          >
            Reviews
          </button>
        </div>
      )}
      {job?.aiurIssueNumber != null && (
        <div style={{ display: tab === 'reviews' ? 'contents' : 'none' }}>
          <ConversationReviews
            gameId={job.gameId}
            ticket={String(job.aiurIssueNumber)}
            creatorId={job.creatorId}
            jobId={job.id}
            visible={tab === 'reviews'}
          />
        </div>
      )}
      <div style={{ display: tab === 'chat' ? 'contents' : 'none' }}>
        <MessageList messages={messages} />
        {refusal && !waitingForAdmin ? (
          <Offers
            offers={refusal.offers}
            message={energyRefusalText(refusal.window, refusal.resetsAt, refusal.reason)}
            disabled={submitting}
            onChoose={(offer) => void choose(offer)}
          />
        ) : null}
        {refusal && waitingForAdmin ? (
          <AllowanceStatus
            budget={budget.data}
            fallback={refusal}
            disabled={submitting}
            slot="edit"
            onTry={() => void retry('now')}
          />
        ) : null}
        {admissionError ? (
          <p className="scope-admission-error" role="alert">
            {admissionError}
          </p>
        ) : null}
        {useAiurComposer ? (
          <AiurComposer
            key={composerEpoch}
            reading={composerReading}
            dictationTarget={dictationTarget}
            jobId={streamId ?? `edit-${target.gameId}-${target.branchId}`}
            voiceTarget={voiceTarget}
            uploadAttachment={(id, file, type) => uploadConversationAttachment(id, file, type, target.gameId)}
            postText={(id, text, attachments) =>
              postChatText(id, text, attachments, target.gameId, pendingMessages.current)
            }
            startJob={canPost ? undefined : (text) => admit(text, 'now')}
            wasAdmissionReused={() => admissionReused.current}
            onOptimistic={addMessage}
            onPosted={addMessage}
            onFailed={removeMessage}
            onVoiceActivity={onVoiceActivity}
          />
        ) : (
          <Composer
            jobId={streamId ?? `edit-${target.gameId}-${target.branchId}`}
            voiceTarget={voiceTarget}
            uploadAttachment={(id, file, type) => uploadConversationAttachment(id, file, type, target.gameId)}
            postText={(id, text, attachments) =>
              postChatText(id, text, attachments, target.gameId, pendingMessages.current)
            }
            startJob={canPost ? undefined : (text) => admit(text, 'now')}
            onOptimistic={addMessage}
            onPosted={addMessage}
            onFailed={removeMessage}
          />
        )}
      </div>
    </section>
  );
}

function admissionStorageKey(target: EditDraft): string {
  return `ogm:edit-admission:${target.gameId}:${target.branchId}`;
}

function rememberedAdmissionKey(target: EditDraft): string {
  const storageKey = admissionStorageKey(target);
  try {
    const existing = localStorage.getItem(storageKey);
    if (existing) return existing;
    const key = `edit:${crypto.randomUUID()}`;
    localStorage.setItem(storageKey, key);
    return key;
  } catch {
    return `edit:${crypto.randomUUID()}`;
  }
}

function forgetAdmissionKey(target: EditDraft): void {
  try {
    localStorage.removeItem(admissionStorageKey(target));
  } catch {
    /* storage is optional */
  }
}

async function postChatText(
  jobId: string,
  text: string,
  attachments?: string[],
  gameId?: string,
  pendingMessages?: Map<string, string>,
): Promise<StreamedChatMessage> {
  if (jobId.startsWith('c_') && gameId) {
    const key = `${jobId}:${text}:${(attachments ?? []).join(',')}`;
    const id = pendingMessages?.get(key) ?? `m_${crypto.randomUUID()}`;
    pendingMessages?.set(key, id);
    await api(`/games/${encodeURIComponent(gameId)}/conversations/${encodeURIComponent(jobId)}/messages`, {
      method: 'POST',
      json: { id, text, ...(attachments?.length ? { attachments } : {}) },
    });
    pendingMessages?.delete(key);
    return { id, job_id: jobId, at: new Date().toISOString(), actor: 'creator', kind: 'text', text };
  }
  return api<StreamedChatMessage>(`/jobs/${encodeURIComponent(jobId)}/chat`, {
    method: 'POST',
    reauthenticate: true,
    json: { ...(text ? { text } : {}), ...(attachments ? { attachments } : {}) },
  });
}

function uploadConversationAttachment(id: string, file: File, type: string, gameId: string): Promise<ChatAttachment> {
  if (!id.startsWith('c_')) return uploadChatAttachment(id, file, type);
  return uploadPrivateChatAttachment(gameId, id, file, type);
}
