import { beforeEach, describe, expect, it, vi } from 'vitest';

const { upload, post } = vi.hoisted(() => ({ upload: vi.fn(), post: vi.fn() }));
vi.mock('../build-chat/attachments', () => ({ uploadPrivateChatAttachment: upload }));
vi.mock('../../lib/api/client', () => ({ api: post }));

import { fileBug, REPORT_TEXT_MAX } from './file-bug';

const target = { gameId: 'g1', branchId: 'main' };
const bug = { text: 'The goblin froze', log: 'game g1\nbuild b1', attempt: '00000000-0000-4000-8000-000000000001' };
const start = () => vi.fn().mockResolvedValue({ conversationId: 'c1' });
const report = () => vi.fn().mockResolvedValue({ reportId: 'r1' });

describe('filing a bug from the play menu', () => {
  beforeEach(() => {
    upload.mockReset();
    post.mockReset();
    post.mockImplementation(async (path: string) => (path.includes('?since=') ? { messages: [] } : {}));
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

  it('privately attaches captured stills to the repair conversation', async () => {
    upload.mockImplementation(async (_game: string, _conversation: string, file: File) => ({ id: file.name }));
    const captures = [
      { label: 'Now', image: 'data:image/webp;base64,YWJj' },
      { label: '−5 s', image: 'data:image/webp;base64,ZGVm' },
    ];
    await fileBug({ start: start(), report: report() }, { ...target, owner: true }, { ...bug, captures });
    expect(upload.mock.calls.map((call) => [call[0], call[1], call[2].name])).toEqual([
      ['g1', 'c1', 'game-now.webp'],
      ['g1', 'c1', 'game-5-s.webp'],
    ]);
    expect(post).toHaveBeenCalledWith(
      '/games/g1/conversations/c1/messages',
      expect.objectContaining({
        json: {
          id: `m_${bug.attempt}`,
          text: 'Recent game screenshots',
          attachments: ['game-now.webp', 'game-5-s.webp'],
        },
      }),
    );
  });

  it('reports an upload failure and retains successfully uploaded stills', async () => {
    upload.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ id: 'game-5-s.webp' });
    const captures = [
      { label: 'Now', image: 'data:image/webp;base64,YWJj' },
      { label: '−5 s', image: 'data:image/webp;base64,ZGVm' },
    ];
    await fileBug({ start: start(), report: report() }, { ...target, owner: true }, { ...bug, captures });
    expect(post).toHaveBeenCalledWith(
      '/games/g1/conversations/c1/messages',
      expect.objectContaining({
        json: expect.objectContaining({ attachments: ['game-5-s.webp'] }),
      }),
    );
  });

  it('reuses the same report and conversation keys on retry', async () => {
    const begin = start();
    const save = report();
    await fileBug({ start: begin, report: save }, { ...target, owner: true }, bug);
    await fileBug({ start: begin, report: save }, { ...target, owner: true }, bug);
    expect(begin.mock.calls[0]![0].idempotencyKey).toBe(begin.mock.calls[1]![0].idempotencyKey);
    expect(save.mock.calls[0]![0].requestKey).toBe(save.mock.calls[1]![0].requestKey);
  });

  it('does not re-upload stills when a retry finds the saved screenshot message', async () => {
    post.mockResolvedValue({ messages: [{ id: `m_${bug.attempt}` }] });
    const captures = [{ label: 'Now', image: 'data:image/webp;base64,YWJj' }];
    await fileBug({ start: start(), report: report() }, { ...target, owner: true }, { ...bug, captures });
    expect(upload).not.toHaveBeenCalled();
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

  it('keeps the description whole when the log has to be cut', async () => {
    const save = report();
    await fileBug({ start: start(), report: save }, { ...target, owner: false }, { ...bug, log: 'x'.repeat(5000) });
    const text = save.mock.calls[0]![0].text as string;
    expect(text).toHaveLength(REPORT_TEXT_MAX);
    expect(text.startsWith(`${bug.text}\n\n`)).toBe(true);
  });

  it('keeps the full long diagnostic log privately available to the repair agent', async () => {
    const log = 'diagnostic data '.repeat(500);
    upload.mockImplementation(async (_game: string, _conversation: string, file: File) => ({ id: file.name }));
    await fileBug({ start: start(), report: report() }, { ...target, owner: true }, { ...bug, log });
    expect(upload).toHaveBeenCalledWith(
      'g1',
      'c1',
      expect.objectContaining({ name: 'game-diagnostics.txt' }),
      'text/plain',
      expect.any(AbortSignal),
    );
    expect(post).toHaveBeenCalledWith(
      '/games/g1/conversations/c1/messages',
      expect.objectContaining({
        json: expect.objectContaining({ attachments: ['game-diagnostics.txt'] }),
      }),
    );
  });
});
