/** The commit service must confirm its active publication gate sees the digest. */
export async function verifyPrivateTile(baseUrl: string, token: string, digest: string): Promise<boolean> {
  try {
    const response = await fetch(new URL(`/internal/catalogue/blocked/${digest}`, baseUrl), {
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(2_000),
    });
    if (!response.ok) return false;
    const body: unknown = await response.json();
    return typeof body === 'object' && body !== null && 'blocked' in body && body.blocked === true;
  } catch {
    return false;
  }
}
