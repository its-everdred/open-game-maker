// An inert Codex app-server for the disposable QA daemon. It can only request the fixture Command and acknowledge
// turns; it never executes commands, calls a provider, or reads the host's credentials.
import { appendFileSync, existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';

type Frame = { id?: number; method?: string; params?: Record<string, unknown>; result?: Record<string, unknown> };
type Seed = { id: string; payload: Record<string, unknown> };

let active = false;
let pending: Seed | undefined;
const send = (frame: unknown) => process.stdout.write(`${JSON.stringify(frame)}\n`);
const textInput = (params: Record<string, unknown> | undefined): string => {
  const input = params?.input;
  if (!Array.isArray(input)) return '';
  return input
    .map((item: unknown) =>
      typeof item === 'object' && item !== null && 'text' in item && typeof item.text === 'string' ? item.text : '',
    )
    .join('\n');
};
const complete = () => {
  active = false;
  send({ method: 'turn/completed', params: { turn: { id: 'qa-turn', status: 'completed' } } });
};

createInterface({ input: process.stdin }).on('line', (line) => {
  let frame: Frame;
  try {
    frame = JSON.parse(line) as Frame;
  } catch {
    return;
  }
  if (frame.method === 'initialize') send({ id: frame.id, result: {} });
  else if (frame.method === 'thread/start' || frame.method === 'thread/resume')
    send({ id: frame.id, result: { thread: { id: 'qa-thread' } } });
  else if (frame.method === 'account/read') send({ id: frame.id, result: {} });
  else if (frame.method === 'account/rateLimits/read') send({ id: frame.id, result: { rateLimits: {} } });
  else if (frame.method === 'turn/start') {
    send({ id: frame.id, result: { turn: { id: 'qa-turn' } } });
    active = true;
    const input = textInput(frame.params);
    if (input.includes('gm-review-verdict:')) {
      appendFileSync('/work/out/delivered.ndjson', `${JSON.stringify(input)}\n`);
      complete();
    } else if (input.includes('Decision lifecycle correlation:')) complete();
    else writeFileSync('/work/out/ready', 'ready');
  } else if (frame.method === 'turn/steer') {
    const input = textInput(frame.params);
    if (input.includes('gm-review-verdict:'))
      appendFileSync('/work/out/delivered.ndjson', `${JSON.stringify(input)}\n`);
    send({ id: frame.id, result: { turnId: 'qa-turn' } });
    complete();
  } else if (frame.id === 101 && pending && frame.result) {
    let result: unknown = { error: 'invalid_tool_response' };
    try {
      result = JSON.parse(String(frame.result.output));
    } catch {
      // Preserve the failure as a fixture error rather than manufacturing a Command.
    }
    writeFileSync(`/work/out/${pending.id}.json`, JSON.stringify(result));
    pending = undefined;
    complete();
  }
});

// These files are private to this one sandbox. A timer sleeps between checks and never runs a load generator.
setInterval(() => {
  if (!active || pending) return;
  if (existsSync('/work/inbox/seed.json')) {
    pending = JSON.parse(readFileSync('/work/inbox/seed.json', 'utf8')) as Seed;
    unlinkSync('/work/inbox/seed.json');
    send({
      id: 101,
      method: 'item/tool/call',
      params: {
        tool: 'emit_event',
        callId: `qa-${pending.id}`,
        threadId: 'qa-thread',
        turnId: 'qa-turn',
        arguments: { name: 'decision.requested', message: 'QA: which one?', payload: pending.payload },
      },
    });
  } else if (existsSync('/work/inbox/release')) {
    unlinkSync('/work/inbox/release');
    complete();
  }
}, 250);
