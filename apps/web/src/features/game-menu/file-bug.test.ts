import { beforeEach, describe, expect, it, vi } from 'vitest';

const { post } = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('../../lib/api/client', () => ({ api: post }));
import { fileBug, REPORT_TEXT_MAX } from './file-bug';

const target = { gameId: 'g1', branchId: 'main' };
const bug = { text: 'The goblin froze', log: 'game g1\nbuild b1', attempt: '00000000-0000-4000-8000-000000000001' };
const start = () => vi.fn().mockResolvedValue({ conversationId: 'c1' });
const report = () => vi.fn().mockResolvedValue({ reportId: 'r1' });

describe('filing a bug from the play menu', () => {
  beforeEach(() => {
    post.mockReset();
    post.mockResolvedValue({ bundleKey: 'sha256:stored' });
  });

  it('stores an editor report before starting its private repair conversation', async () => {
    const save = report();
    const begin = start();
    expect(await fileBug({ start: begin, report: save }, { ...target, owner: true }, bug)).toMatchObject({
      jobId: 'c1',
    });
    expect(save.mock.invocationCallOrder[0]).toBeLessThan(begin.mock.invocationCallOrder[0]!);
    expect(begin).toHaveBeenCalledWith(expect.objectContaining({ kind: 'repair', reportId: 'r1', text: bug.text }));
    expect(save).toHaveBeenCalledWith({
      text: `${bug.text}\n\n${bug.log}`,
      skipRepair: true,
      requestKey: `bug-${bug.attempt}`,
    });
  });

  it('persists captured evidence before releasing the agent', async () => {
    const begin = start();
    const captures = [{ label: 'Now', image: 'data:image/webp;base64,YWJj' }];
    await fileBug({ start: begin, report: report() }, { ...target, owner: true }, { ...bug, captures });
    expect(post).toHaveBeenCalledWith(
      '/reports/r1/bundle',
      expect.objectContaining({
        method: 'POST',
        json: { version: 1, log: bug.log, captures },
      }),
    );
    expect(post.mock.invocationCallOrder[0]).toBeLessThan(begin.mock.invocationCallOrder[0]!);
  });

  it('does not release the agent when evidence storage fails', async () => {
    post.mockResolvedValue({ reportId: 'r1' });
    const begin = start();
    await expect(
      fileBug(
        { start: begin, report: report() },
        { ...target, owner: true },
        {
          ...bug,
          captures: [{ label: 'Now', image: 'data:image/webp;base64,YWJj' }],
        },
      ),
    ).rejects.toThrow('bug_capture_upload_failed');
    expect(begin).not.toHaveBeenCalled();
  });

  it('reuses the same report and conversation keys on retry', async () => {
    const begin = start();
    const save = report();
    await fileBug({ start: begin, report: save }, { ...target, owner: true }, bug);
    await fileBug({ start: begin, report: save }, { ...target, owner: true }, bug);
    expect(begin.mock.calls[0]![0].idempotencyKey).toBe(begin.mock.calls[1]![0].idempotencyKey);
    expect(save.mock.calls[0]![0].requestKey).toBe(save.mock.calls[1]![0].requestKey);
  });

  it('keeps an offline editor report in intake without starting an agent', async () => {
    const begin = start();
    await expect(
      fileBug({ start: begin, report: vi.fn().mockResolvedValue({ queued: true }) }, { ...target, owner: true }, bug),
    ).rejects.toThrow('bug_report_queued');
    expect(begin).not.toHaveBeenCalled();
  });

  it('stores a player report without starting an agent', async () => {
    const begin = start();
    const save = report();
    expect(await fileBug({ start: begin, report: save }, { ...target, owner: false }, bug)).toEqual({});
    expect(begin).not.toHaveBeenCalled();
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ skipRepair: true }));
  });

  it('keeps the description whole in the report and preserves a long log in the bundle', async () => {
    const save = report();
    const log = 'diagnostic data '.repeat(500);
    await fileBug({ start: start(), report: save }, { ...target, owner: true }, { ...bug, log });
    const text = save.mock.calls[0]![0].text as string;
    expect(text).toHaveLength(REPORT_TEXT_MAX);
    expect(text.startsWith(`${bug.text}\n\n`)).toBe(true);
    expect(post).toHaveBeenCalledWith(
      '/reports/r1/bundle',
      expect.objectContaining({ json: { version: 1, log, captures: [] } }),
    );
  });
});
