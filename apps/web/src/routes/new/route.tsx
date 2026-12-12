import type { ScreenRoute } from '../../app/screen';
import { Activity } from 'react';
import { Navigate } from 'react-router';
import { useSession } from '../../lib/api/session';
import { useAdminMe } from '../admin/api';
import { NewGameScreen } from './NewGameScreen';

function MakerScreen() {
  const { data: session } = useSession();
  const me = useAdminMe(Boolean(session));
  const userId = session?.user?.id;
  const waiting = me.isPending || me.attested === false;
  /* Do not expose creation controls until the account's capability is known. */
  if (me.isError || !userId) return null;
  if (!waiting && (me.data?.user?.id !== userId || me.data?.capability !== 'creator'))
    return <Navigate to="/all" replace />;
  return (
    <Activity key={userId} mode={waiting ? 'hidden' : 'visible'}>
      <NewGameScreen />
    </Activity>
  );
}

export const route: ScreenRoute = {
  path: '/new',
  element: <MakerScreen />,
  chrome: 'app',
  auth: 'required',
};
