import { AdminError } from './AdminError';
import { useEffect, useState } from 'react';
import { Navigate, NavLink, Outlet, useLocation } from 'react-router';

import { useAdminMe } from './api';
import { requireAdmin } from './guard';
import { registerAdminTestApi } from './test-state';
import './admin.css';
import './admin-mobile.css';

const links = [
  ['.', 'Oversight'],
  ['members', 'Members'],
  ['invites', 'Invites'],
  ['users', 'Users'],
  ['budgets', 'Budgets'],
  ['energy', 'Minerals and Gas'],
  ['builds', 'Builds'],
  ['intake', 'Intake'],
] as const;

export function AdminLayout() {
  const me = useAdminMe();
  const location = useLocation();
  const [needsSignIn, setNeedsSignIn] = useState(false);

  useEffect(registerAdminTestApi, []);
  useEffect(() => {
    const onFreshSignIn = () => setNeedsSignIn(true);
    window.addEventListener('ogm:fresh-sign-in-required', onFreshSignIn);
    return () => window.removeEventListener('ogm:fresh-sign-in-required', onFreshSignIn);
  }, []);

  if (needsSignIn) return <p className="admin-state">Sign in again</p>;
  if (me.isPending) return <p className="admin-state">Loading admin…</p>;
  if (me.isError) return <AdminError errors={[me.error]} />;
  if (requireAdmin(me.data) === 'redirect') return <Navigate replace to="/all" />;
  if (location.pathname.replace(/\/$/, '') === '/admin/users') return <Outlet />;

  return (
    <div className="admin-shell">
      <header className="admin-head">
        <p className="admin-kicker">{me.data.family?.name ?? 'Family'}</p>
        <h1>Admin</h1>
      </header>
      <nav aria-label="Admin sections" className="admin-nav">
        {links.map(([to, label]) => (
          <NavLink key={to} end={to === '.'} to={to}>
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="admin-content">
        <Outlet />
      </div>
    </div>
  );
}
