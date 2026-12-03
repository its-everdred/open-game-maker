/** Fail closed when the API cannot give an unambiguous authorization result. */
export async function checkAuthorizationApi(
  origin: string,
  request: object,
  fetcher: typeof fetch = fetch,
  cookie?: string,
): Promise<{ allowed: boolean; previewAccessId?: string }> {
  const response = await fetcher(new URL('/api/v1/artifacts/authorize', origin), {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(request),
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error('authorization service unavailable');
  const result: unknown = await response.json();
  if (typeof result !== 'object' || result === null || typeof Reflect.get(result, 'allowed') !== 'boolean')
    throw new Error('authorization response invalid');
  return result as { allowed: boolean; previewAccessId?: string };
}
