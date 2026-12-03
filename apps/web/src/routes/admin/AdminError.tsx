import { ApiError } from '../../lib/api/client';

export function AdminError({ errors }: { errors: unknown[] }) {
  const needsSignIn = errors.some(
    (error) =>
      error instanceof ApiError &&
      error.status === 401 &&
      typeof error.body === 'object' &&
      error.body !== null &&
      'error' in error.body &&
      error.body.error === 'fresh_sign_in_required',
  );
  return <p className="admin-state">{needsSignIn ? 'Sign in again' : 'Not allowed'}</p>;
}
