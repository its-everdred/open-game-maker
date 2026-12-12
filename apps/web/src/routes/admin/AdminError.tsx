import { ApiError } from '../../lib/api/client';

export function FreshSignIn() {
  const next = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  const params = new URLSearchParams({ next, reauth: '1' });
  return (
    <p className="admin-state">
      <a href={`/signin?${params}`}>Sign in again</a>
    </p>
  );
}

export function needsFreshSignIn(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.status === 401 &&
    typeof error.body === 'object' &&
    error.body !== null &&
    'error' in error.body &&
    error.body.error === 'fresh_sign_in_required'
  );
}

export function isTransientAdminError(error: unknown): boolean {
  return !(error instanceof ApiError) || error.status >= 500 || error.status === 408 || error.status === 429;
}

export function AdminError({ errors }: { errors: unknown[] }) {
  const needsSignIn = errors.some(needsFreshSignIn);
  return needsSignIn ? <FreshSignIn /> : <p className="admin-state">Not allowed</p>;
}
