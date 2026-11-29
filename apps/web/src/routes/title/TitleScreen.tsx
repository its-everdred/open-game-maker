import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router';

import { InstanceLogo } from '../../app/InstanceLogo';
import { StudioMenu } from '../../app/StudioMenu';
import { Icon } from '../../components/Icon';
import { useSession } from '../../lib/api/session';
import { FocusZone, useFocusable, useInitialFocus } from '../../lib/input';
import { onChange, set, status, unlock } from '../../lib/sound';
import { TitleTown } from './TitleTown';
import { preloadGames } from '../games/gamesCache';
import './title.css';

export function TitleScreen({ townSrc }: { townSrc?: string }) {
  const { data: session } = useSession();
  const navigate = useNavigate();
  const enteringGames = useRef(false);
  const sound = useSyncExternalStore(onChange, status);
  useInitialFocus('title-menu');

  useEffect(() => preloadGames(session?.user.id), [session?.user.id]);

  useEffect(() => {
    set('title');
    return () => {
      if (!enteringGames.current) set('off');
    };
  }, []);

  return (
    <div className="title-screen">
      <TitleTown active src={townSrc} />
      <StudioMenu />
      <h1 className="title-logo">
        <InstanceLogo defaultSource="/art/logo.webp" alt="Open Game Maker 2000" width="1400" height="788" />
      </h1>
      {sound === 'tap' && (
        <button type="button" className="title-sound" onClick={unlock}>
          <Icon name="volume" className="title-sound-orb" />
          Tap for sound
        </button>
      )}
      <FocusZone id="title-menu" className="title-menu">
        <MenuButton
          className="title-start"
          onClick={() => {
            if (session) {
              enteringGames.current = true;
              set('menu');
            }
            navigate(session ? '/all' : `/signin?next=${encodeURIComponent('/all')}`);
          }}
        >
          Start
        </MenuButton>
      </FocusZone>
    </div>
  );
}

// a real or gamepad Enter on the focused button clicks it, so Norigin only moves focus here
function MenuButton({ className, onClick, children }: { className: string; onClick: () => void; children: string }) {
  const { ref } = useFocusable();
  return (
    <button ref={ref} type="button" className={className} onClick={onClick}>
      {children}
    </button>
  );
}
