import { useCallback, useEffect, useMemo } from 'react';

import type { Job, VoiceTarget } from '@ogm/contracts';

import { registerTestApi } from '../../app/testHook';
import { useSession } from '../../lib/api/session';
import { AiurConversation, jobScope } from '../aiur/embed';
import { Bar } from './Bar';
import { Chat } from './Chat';
import { answerJobCommand } from './commands';
import { useDock } from './dock';
import { JobList } from './JobList';
import { useBudgetUnitLabel, useMyJobs } from './jobs';
import type { StreamedChatMessage } from './stream';
import './dock.css';
import './chat.css';

const testState: {
  dockState: string;
  jobs: Job[];
  messagesByJob: Record<string, StreamedChatMessage[]>;
} = { dockState: 'collapsed', jobs: [], messagesByJob: {} };
let testApiRegistered = false;

export function BuildChatDock() {
  const { jobs } = useMyJobs();
  const unitLabel = useBudgetUnitLabel();
  const dock = useDock();
  const { draft } = dock;
  const { data: session } = useSession();
  const voiceSessionId = useMemo(() => crypto.randomUUID(), [dock.chatKey]);
  const selected = dock.openJobId !== undefined ? jobs.find(({ id }) => id === dock.openJobId) : undefined;
  const chatJobId = dock.openJobId ?? selected?.id;
  const voiceTarget = useMemo<VoiceTarget | undefined>(
    () =>
      draft && session?.user?.id
        ? {
            kind: 'edit',
            game_id: draft.gameId,
            creator_id: session.user.id,
            session_id: voiceSessionId,
            ...(chatJobId?.startsWith('c_') ? { job_id: chatJobId } : {}),
          }
        : undefined,
    [draft, session?.user?.id, voiceSessionId, chatJobId],
  );

  testState.dockState = dock.view;
  testState.jobs = jobs;
  useEffect(() => {
    if (testApiRegistered || !window.__ogmHost) return;
    registerTestApi('jobs', {
      get dockState() {
        return testState.dockState;
      },
      get jobs() {
        return testState.jobs;
      },
      get messagesByJob() {
        return testState.messagesByJob;
      },
      open(jobId: string) {
        useDock.getState().openChat(jobId, testState.jobs);
      },
    });
    testApiRegistered = true;
  }, []);

  const recordMessages = useCallback((jobId: string, messages: StreamedChatMessage[]) => {
    testState.messagesByJob[jobId] = messages;
  }, []);

  if (dock.view === 'collapsed') return null;

  const openJob = (job: Job) => dock.openChat(job.id, jobs);
  const chat = (
    <Chat
      key={dock.chatKey}
      jobId={chatJobId}
      job={selected}
      draft={draft}
      onBack={() => dock.back(jobs)}
      onAdmitted={dock.admitted}
      onMessages={recordMessages}
      useAiurComposer
      dictationTarget={voiceTarget}
      conversationVoiceTarget={voiceTarget}
    />
  );
  return (
    <aside className="build-chat-dock" data-state={dock.view}>
      <div className="build-chat-panel">
        {dock.view === 'chat' && (selected || draft) ? (
          <div className="build-chat-chat-layout">
            <div className="build-chat-landscape-list">
              <JobList jobs={jobs} unitLabel={unitLabel} onOpen={openJob} />
            </div>
            <AiurConversation
              enabled={Boolean(selected && chatJobId && !draft)}
              scope={jobScope(
                selected?.gameId ?? draft?.gameId ?? '',
                chatJobId ?? '',
                selected?.aiurIssueNumber == null ? null : String(selected.aiurIssueNumber),
              )}
              title={selected?.plan.title ?? draft?.title ?? ''}
              onAnswer={(detail) =>
                void answerJobCommand(detail.job_id, detail.command_id, detail.option_id, detail.review)
              }
            >
              {chat}
            </AiurConversation>
          </div>
        ) : (
          <>
            <header className="build-chat-panel-head">
              <h3>Builds</h3>
              <button className="build-chat-close tap-secondary" type="button" onClick={() => dock.close(jobs)}>
                Close
              </button>
            </header>
            <Bar jobs={jobs} expanded={dock.view === 'expanded'} onToggle={() => dock.toggleList(jobs)} />
            {dock.view === 'expanded' ? <JobList jobs={jobs} unitLabel={unitLabel} onOpen={openJob} /> : null}
          </>
        )}
      </div>
    </aside>
  );
}
