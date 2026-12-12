import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useLocation, useNavigate } from 'react-router';

import { StudioPageHeader } from '../../app/StudioChrome';
import { GlassButton, GlassInput, GlassOrb, GlassPane, GlassSheet } from '../../components/glass/Glass';
import { GlassMenu, GlassMenuItem } from '../../components/glass/GlassChrome';
import { GlassSegmented } from '../../components/glass/GlassForms';
import type { AdminAllowedUser, AllowListRole } from './types';
import '../games/game-access.css';
import './glass-users.css';

const roles: AllowListRole[] = ['player', 'maker', 'admin'];
const ADMIN_SECTIONS = [
  { value: 'users', label: 'Users' },
  { value: 'budgets', label: 'Resources' },
  { value: 'builds', label: 'Work' },
  { value: 'intake', label: 'Intake' },
];
const label = (role: AllowListRole | 'qa') =>
  role === 'qa' ? 'QA' : role === 'maker' ? 'Editor' : role === 'admin' ? 'Admin' : 'Player';
const name = (user: AdminAllowedUser) => user.name || user.email;
const hasJoined = (user: AdminAllowedUser) => user.name != null || user.lastSignInAt !== null;

const landscapeQuery = '(orientation: landscape) and (max-height: 600px)';
function subscribeLandscape(onChange: () => void) {
  const media = window.matchMedia?.(landscapeQuery);
  media?.addEventListener('change', onChange);
  return () => media?.removeEventListener('change', onChange);
}
function landscapeSnapshot() {
  return window.matchMedia?.(landscapeQuery).matches ?? false;
}

function focusInviteEmail(form: HTMLFormElement | null) {
  form?.querySelector<HTMLInputElement>('input[type="email"]')?.focus();
}

function MailIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 7l9 6 9-6" />
    </svg>
  );
}

export function GlassUsers({
  users,
  currentEmail,
  busy,
  error,
  onInvite,
  onChange,
  onRemove,
  onResend,
}: {
  users: AdminAllowedUser[];
  currentEmail: string;
  busy: boolean;
  error?: string;
  onInvite(email: string, role: AllowListRole): Promise<unknown>;
  onChange(user: AdminAllowedUser, role: AllowListRole): Promise<unknown>;
  onRemove(user: AdminAllowedUser): void;
  onResend(user: AdminAllowedUser): void;
}) {
  const navigate = useNavigate();
  const { pathname, search, hash, state } = useLocation();
  const inviteRequested = (state as { openInvite?: unknown } | null)?.openInvite === true;
  const landscape = useSyncExternalStore(subscribeLandscape, landscapeSnapshot, () => false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [selected, setSelected] = useState<AdminAllowedUser | null>(null);
  const inviting = (inviteOpen || inviteRequested) && !landscape && !selected;
  const back = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const inviteForm = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!inviteRequested) return;
    setInviteOpen(true);
    focusInviteEmail(inviteForm.current);
    void navigate({ pathname, search, hash }, { replace: true, state: null, preventScrollReset: true });
  }, [inviteRequested, navigate, pathname, search, hash]);
  useEffect(() => {
    if (!selected) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const firstButton = sheet.current?.querySelector<HTMLButtonElement>('button:not(:disabled)');
    (firstButton ?? sheet.current)?.focus();
    return () => (previous?.isConnected ? previous : back.current)?.focus();
  }, [selected]);
  const [email, setEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<AllowListRole>('player');
  const [editRole, setEditRole] = useState<AllowListRole>('player');
  const inviteGeneration = useRef(0);
  const userSheetGeneration = useRef(0);
  const active = users.filter(hasJoined);
  const invited = users.filter((user) => !hasJoined(user));
  const openUser = (user: AdminAllowedUser) => {
    userSheetGeneration.current += 1;
    setSelected(user);
    setEditRole(user.role === 'qa' ? 'player' : user.role);
  };
  const closeInvite = () => {
    inviteGeneration.current += 1;
    setInviteRole('player');
    setInviteOpen(false);
  };
  const closeUser = () => {
    userSheetGeneration.current += 1;
    setSelected(null);
  };
  const renderUser = (user: AdminAllowedUser, joined: boolean) => (
    <GlassMenuItem className="glass-users-row" key={user.email} onClick={() => openUser(user)}>
      <span className="game-access-avatar" aria-hidden="true">
        {joined ? name(user).charAt(0).toUpperCase() : <MailIcon />}
      </span>
      <span className="game-access-name">
        <span>{name(user)}</span>
        <small>
          {!joined ? 'Invited · ' : ''}
          {label(user.role)}
        </small>
      </span>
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
        <path d="M9 5l7 7-7 7" />
      </svg>
    </GlassMenuItem>
  );
  const segment = (role: AllowListRole, setRole: (value: AllowListRole) => void, editing?: AdminAllowedUser) => (
    <GlassSegmented
      label="Type"
      value={role}
      disabled={busy || editing?.email === currentEmail}
      tone={editing ? 'info' : undefined}
      block={editing !== undefined}
      options={roles.map((value) => ({ value, label: label(value) }))}
      onValueChange={(value) => setRole(value as AllowListRole)}
    />
  );
  const tabs = (
    <nav className="glass-users-tabs" aria-label="Admin sections">
      <GlassSegmented
        label="Admin sections"
        value="users"
        options={ADMIN_SECTIONS}
        onValueChange={(value) => {
          if (value !== 'users') navigate(`/admin/${value}`);
        }}
      />
    </nav>
  );
  return (
    <div className="game-access glass-users" data-landscape={landscape || undefined}>
      <div className="game-access-glows" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </div>
      <StudioPageHeader
        title={inviting ? 'Invite' : 'Admin'}
        onBack={() => (inviting ? closeInvite() : navigate('/admin'))}
        backRef={back}
        action={
          !inviting ? (
            <GlassOrb
              size="sm"
              aria-label="Invite user"
              onClick={() => {
                setInviteOpen(true);
                if (landscape) focusInviteEmail(inviteForm.current);
              }}
            >
              <svg
                viewBox="0 0 24 24"
                width="18"
                height="18"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 5v14M5 12h14" />
              </svg>
            </GlassOrb>
          ) : undefined
        }
      />
      <div className="glass-users-layout">
        {!inviting && tabs}
        {!inviting && (
          <div className="glass-users-directory">
            {users.length > 0 && (
              <section>
                {active.length > 0 && (
                  <div className="game-access-caption glass-users-active-heading">
                    Users <span>{active.length}</span>
                  </div>
                )}
                <GlassMenu layout="list" label="Users and invitations">
                  {active.map((user) => renderUser(user, true))}
                  {invited.length > 0 && (
                    <div className="game-access-caption glass-users-invited-heading">
                      Invited <span>{invited.length}</span>
                    </div>
                  )}
                  {invited.map((user) => renderUser(user, false))}
                </GlassMenu>
              </section>
            )}
            {error && !landscape && !selected && <p role="alert">{error}</p>}
          </div>
        )}
        <form
          ref={inviteForm}
          className="glass-users-form"
          hidden={!inviting && !landscape}
          onSubmit={(event) => {
            event.preventDefault();
            const generation = inviteGeneration.current;
            void onInvite(email.trim(), inviteRole)
              .then(() => {
                if (generation !== inviteGeneration.current) return;
                setEmail('');
                setInviteRole('player');
                setInviteOpen(false);
              })
              .catch(() => {});
          }}
        >
          {landscape && <div className="game-access-caption">Invite</div>}
          <GlassPane>
            <label className="glass-users-input">
              <MailIcon />
              <GlassInput
                variant="flat"
                type="email"
                placeholder="Email"
                aria-label="Email"
                required
                disabled={busy}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>
            <div className="glass-users-segment-wrap">{segment(inviteRole, setInviteRole)}</div>
          </GlassPane>
          {error && !selected && <p role="alert">{error}</p>}
          <GlassButton tone="go" block className="glass-users-primary" type="submit" disabled={busy}>
            Send invite
          </GlassButton>
        </form>
      </div>
      {selected && (
        <>
          <div className="ogm-glass-scrim glass-users-scrim" aria-hidden="true" onClick={closeUser} />
          <GlassSheet
            ref={sheet}
            className="glass-users-sheet"
            role="dialog"
            aria-modal="true"
            aria-label={name(selected)}
            tabIndex={-1}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault();
                closeUser();
              }
              if (event.key !== 'Tab') return;
              const buttons = Array.from(
                event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'),
              );
              if (!buttons.length) {
                event.preventDefault();
                return;
              }
              if (event.target === event.currentTarget) {
                event.preventDefault();
                (event.shiftKey ? buttons.at(-1) : buttons[0])?.focus();
                return;
              }
              if (event.shiftKey && document.activeElement === buttons[0]) {
                event.preventDefault();
                buttons.at(-1)?.focus();
              } else if (!event.shiftKey && document.activeElement === buttons.at(-1)) {
                event.preventDefault();
                buttons[0]?.focus();
              }
            }}
          >
            <span className="game-access-avatar glass-users-large" aria-hidden="true">
              {name(selected).charAt(0).toUpperCase()}
            </span>
            <h2>{name(selected)}</h2>
            {selected.role === 'qa' ? <p>QA</p> : segment(editRole, setEditRole, selected)}
            {error && <p role="alert">{error}</p>}
            {!hasJoined(selected) && (
              <GlassButton tone="ghost" block disabled={busy} onClick={() => onResend(selected)}>
                Resend invite
              </GlassButton>
            )}
            <div className="glass-users-sheet-actions">
              {selected.email !== currentEmail && (
                <GlassButton
                  tone="ghost"
                  accent="danger"
                  disabled={busy}
                  onClick={() => {
                    onRemove(selected);
                    closeUser();
                  }}
                >
                  Remove user
                </GlassButton>
              )}
              <GlassButton
                tone="info"
                className="glass-users-done"
                disabled={busy}
                onClick={() => {
                  const generation = userSheetGeneration.current;
                  if (selected.role === 'qa') return closeUser();
                  void onChange(selected, editRole)
                    .then(() => {
                      if (generation === userSheetGeneration.current) closeUser();
                    })
                    .catch(() => {});
                }}
              >
                Done
              </GlassButton>
            </div>
          </GlassSheet>
        </>
      )}
    </div>
  );
}
