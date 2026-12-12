import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router';

import { GlassButton, GlassInput, GlassOrb, GlassSheet } from '../../components/glass/Glass';
import { GlassMenuItem } from '../../components/glass/GlassChrome';
import { GlassSegmented } from '../../components/glass/GlassForms';
import type { AdminAllowedUser, AllowListRole } from './types';
import kit from '../glass-kit.module.css';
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
  const landscape = useSyncExternalStore(subscribeLandscape, landscapeSnapshot, () => false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [selected, setSelected] = useState<AdminAllowedUser | null>(null);
  const inviting = inviteOpen && !landscape && !selected;
  const back = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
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
  const segment = (role: AllowListRole, setRole: (value: AllowListRole) => void, isSelf = false) => (
    <GlassSegmented
      label="Type"
      value={role}
      disabled={busy || isSelf}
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
    <div className={`${kit.g} game-access glass-users`} data-landscape={landscape || undefined}>
      <div className={`${kit.glows} game-access-glows`} aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </div>
      <div className={`${kit.top} game-access-top`}>
        <GlassOrb
          ref={back}
          size="sm"
          onClick={() => (inviting ? closeInvite() : navigate('/admin'))}
          aria-label="Back"
        >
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
        <h1 className={kit.h1}>{inviting ? 'Invite' : 'Admin'}</h1>
        {landscape && tabs}
        {!inviting && !landscape && (
          <GlassOrb size="sm" aria-label="Invite user" onClick={() => setInviteOpen(true)}>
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
        )}
      </div>
      {!inviting && (
        <div className="game-access-body">
          {!landscape && tabs}
          {[
            ['Users', active],
            ['Invited', invited],
          ].map(([heading, group]) => {
            const rows = group as AdminAllowedUser[];
            if (!rows.length) return null;
            return (
              <section key={heading as string}>
                <div className={`${kit.cap} game-access-caption`}>
                  {heading as string} <span className={kit.cnt}>{rows.length}</span>
                </div>
                <div className="game-access-card">
                  {rows.map((user) => (
                    <GlassMenuItem className="glass-users-row" key={user.email} onClick={() => openUser(user)}>
                      <span className="game-access-avatar">
                        {hasJoined(user) ? (
                          name(user).charAt(0).toUpperCase()
                        ) : (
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
                        )}
                      </span>
                      <span className="game-access-name">
                        <span>{name(user)}</span>
                        <small>
                          {!hasJoined(user) ? 'Invited · ' : ''}
                          {label(user.role)}
                        </small>
                      </span>
                      <span aria-hidden="true">
                        <svg
                          viewBox="0 0 24 24"
                          width="18"
                          height="18"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M9 5l7 7-7 7" />
                        </svg>
                      </span>
                    </GlassMenuItem>
                  ))}
                </div>
              </section>
            );
          })}
          {error && !landscape && !selected && <p role="alert">{error}</p>}
        </div>
      )}
      <form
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
        <div className="game-access-card">
          <label className="glass-users-input">
            <MailIcon />
            <GlassInput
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
        </div>
        {error && !selected && <p role="alert">{error}</p>}
        <GlassButton tone="go" block className="glass-users-primary" type="submit" disabled={busy}>
          Send invite
        </GlassButton>
      </form>
      {selected && (
        <>
          <div className="glass-users-scrim" onClick={closeUser} />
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
            <span className="game-access-avatar glass-users-large">{name(selected).charAt(0).toUpperCase()}</span>
            <h2>{name(selected)}</h2>
            {selected.role === 'qa' ? <p>QA</p> : segment(editRole, setEditRole, selected.email === currentEmail)}
            {error && <p role="alert">{error}</p>}
            <GlassButton
              tone="go"
              block
              className="glass-users-primary"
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
            {!hasJoined(selected) && (
              <GlassButton tone="ghost" block disabled={busy} onClick={() => onResend(selected)}>
                Resend invite
              </GlassButton>
            )}
            {selected.email !== currentEmail && (
              <GlassButton
                tone="ghost"
                block
                disabled={busy}
                onClick={() => {
                  onRemove(selected);
                  closeUser();
                }}
              >
                Remove user
              </GlassButton>
            )}
          </GlassSheet>
        </>
      )}
    </div>
  );
}
