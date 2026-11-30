import { useEffect } from 'react';
import { createReplyReader } from '../voice-preferences/reply-reader';
import { useThreadStore } from './thread';

/** Only read new Executor replies while its conversation is open. */
export function useExecutorReplyReader(creatorId: string, open: boolean) {
  useEffect(() => {
    if (!open) return;
    const reader = createReplyReader();
    const unsubscribe = useThreadStore.subscribe((state) => {
      if (state.owner !== creatorId) return;
      for (const message of state.journal) {
        if (message.role !== 'executor' || !message.created_at) continue;
        reader.push({
          id: `executor:${message.id}`,
          actor: 'agent',
          kind: 'text',
          text: message.text,
          at: message.created_at,
        });
      }
    });
    return () => {
      unsubscribe();
      reader.dispose();
    };
  }, [creatorId, open]);
}
