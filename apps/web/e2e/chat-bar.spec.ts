import { expect, test, type Route } from '@playwright/test';
import { installAuthRoutes } from './fixtures/auth-routes';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });

test('opens the Executor thread, sends text and attaches a pointed library component', async ({ page }) => {
  test.setTimeout(180_000);
  await installAuthRoutes(page, { signedIn: true });
  const sent: Array<Record<string, unknown>> = [];
  const journal: Array<Record<string, unknown>> = [];
  const json = (route: Route, body: unknown, status = 200) =>
    route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  await page.route('**/api/v1/**', async (route) => {
    const url = new URL(route.request().url());
    const method = route.request().method();
    if (url.pathname === '/api/v1/me')
      return json(route, { user: { id: 'u1' }, platformRole: 'admin', capability: 'creator' });
    if (url.pathname === '/api/v1/me/executor/thread') return json(route, { conversation_id: 'conv', can_send: true });
    if (url.pathname === '/api/v1/me/executor/thread/uploads' && method === 'POST')
      return json(route, { upload_id: 'up_1' }, 201);
    if (url.pathname === '/api/v1/me/executor/thread/messages' && method === 'POST') {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      sent.push(body);
      const pos = journal.length + 1;
      journal.push({ id: `pos_${pos}`, pos, role: 'executor', text: `Reply ${pos}`, attachments: [] });
      return json(
        route,
        {
          message: {
            id: `req_${pos}`,
            request_id: pos,
            role: 'operator',
            text: body.text,
            attachments: [],
            delivery: 'queued',
          },
        },
        202,
      );
    }
    if (url.pathname === '/api/v1/me/executor/thread/messages') {
      const after = Number(url.searchParams.get('after') ?? 0);
      return json(route, {
        messages: journal.filter((item) => Number(item.pos) > after),
        next_after: journal.length,
        queued: [],
      });
    }
    if (url.pathname === '/api/v1/me/commands') return json(route, { commands: [], sessions: [] });
    if (url.pathname === '/api/v1/me/core-commands') return json(route, { commands: [], targets: [] });
    if (url.pathname === '/api/v1/games') return json(route, { games: [] });
    if (url.pathname === '/api/v1/jobs') return json(route, { jobs: [] });
    if (url.pathname.endsWith('/workers'))
      return json(route, { workers: [], daemonUnavailable: false, trackerStale: false, cursor: 0, completed: [] });
    if (url.pathname.endsWith('/review-rounds')) return json(route, { rounds: [] });
    if (url.pathname.endsWith('/previews')) return json(route, { previews: [] });
    if (url.pathname === '/api/v1/notifications/stream')
      return route.fulfill({ contentType: 'text/event-stream', body: 'retry: 60000\n\n' });
    return json(route, { error: 'not_mocked' }, 404);
  });

  await page.goto('/all');
  await expect(page.getByRole('button', { name: 'Point at something' })).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Open the Executor chat' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Executor' });
  await dialog.getByRole('textbox').fill('Hello Executor');
  await dialog.getByRole('button', { name: 'Send' }).click();
  await expect(dialog.getByText('Reply 1')).toBeVisible();
  await dialog.getByRole('button', { name: 'Close' }).click();

  await page.goto('/admin/ui', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('button', { name: 'Point at something' })).toBeVisible({ timeout: 30_000 });
  const target = page.locator('main .ogm-glass-button').filter({ visible: true }).first();
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  expect(box).not.toBeNull();
  await page.getByRole('button', { name: 'Point at something' }).click();
  await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.getByRole('button', { name: 'Comment on this' }).click();
  await expect(dialog.getByText('GlassButton')).toBeVisible();
  await dialog.getByRole('textbox').fill('Change this');
  await dialog.getByRole('button', { name: 'Send' }).click();
  await expect.poll(() => sent.length).toBe(2);
  expect(sent[1]).toMatchObject({
    context: { element: { component: 'GlassButton' } },
    attachments: [{ upload_id: 'up_1', kind: 'screenshot', mime_type: 'image/webp' }],
  });

  await page.goto('/g/g_1');
  await expect(page.getByRole('button', { name: 'Point at something' })).toHaveCount(0);
});
