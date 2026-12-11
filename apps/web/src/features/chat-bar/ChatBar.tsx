import { useEffect, useState } from 'react';

import { Icon } from '../../components/Icon';
import { GlassButton, GlassOrb, GlassPane } from '../../components/glass';
import { openThread, useNewestThreadText, useUnreadReplies } from '../executor-thread/thread';
import { PointOverlay } from './PointOverlay';
import './chat-bar.css';

export function ChatBar({ creatorId }: { creatorId: string }) {
  const [pointing, setPointing] = useState(false);
  const unread = useUnreadReplies(creatorId);
  const newest = useNewestThreadText(creatorId);
  useEffect(() => {
    document.body.classList.add('has-executor-chat-bar');
    return () => document.body.classList.remove('has-executor-chat-bar');
  }, []);
  if (pointing) return <PointOverlay onClose={() => setPointing(false)} />;
  return (
    <GlassPane strong className="executor-chat-bar">
      <GlassOrb aria-label="Open the Executor chat" badge={unread || undefined} onClick={openThread}>
        <Icon name="chat" />
      </GlassOrb>
      <GlassButton
        tone="ghost"
        className="executor-chat-bar-text"
        aria-label="Open the Executor chat"
        onClick={openThread}
      >
        {newest}
      </GlassButton>
      <GlassOrb aria-label="Point at something" onClick={() => setPointing(true)}>
        <Icon name="pointer" />
      </GlassOrb>
    </GlassPane>
  );
}
