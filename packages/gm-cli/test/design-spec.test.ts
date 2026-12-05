import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { expect, it } from 'vitest';
import { command } from '../src/commands/design/spec.js';
import { tempDir } from './helpers.js';

it('writes measured data and a named editable artboard from a broker response', async () => {
  const root = tempDir('gm-design-spec-');
  execFileSync('git', ['init', '-q', root]);
  const skills = join(root, 'skills');
  const scripts = join(skills, 'gm-image-mock', 'scripts');
  mkdirSync(scripts, { recursive: true });
  const answer = {
    background: '#000000',
    paletteRoles: ['red'],
    parts: [{ name: 'play', kind: 'button', x: 2, y: 3, width: 10, height: 8, color: '#ff0000' }],
  };
  writeFileSync(join(root, 'answer.json'), JSON.stringify(answer));
  writeFileSync(
    join(scripts, 'request-mock.py'),
    'import json, sys\nfrom pathlib import Path\nPath("broker-args.json").write_text(json.dumps(sys.argv[1:]))\nprint("answer.json")\n',
  );
  await sharp({ create: { width: 20, height: 20, channels: 3, background: '#ff0000' } })
    .png()
    .toFile(join(root, 'screen.png'));
  const messages: string[] = [];
  const ctx = { cwd: root, skillsDir: skills, out: (line: string) => messages.push(line) } as never;
  expect(await command.run(ctx, ['screen.png'], { out: 'artboard' })).toBe(0);
  const spec = JSON.parse(readFileSync(join(root, 'artboard', 'spec.json'), 'utf8'));
  expect(spec).toMatchObject({
    width: 20,
    height: 20,
    palette: [{ hex: '#ff0000', role: 'red' }],
    visionParts: answer.parts,
    parts: answer.parts,
  });
  expect(readFileSync(join(root, 'artboard', 'index.html'), 'utf8')).toContain('data-part="play"');
  const args = JSON.parse(readFileSync(join(root, 'broker-args.json'), 'utf8')) as string[];
  expect(args[args.indexOf('--ref') + 1]).toBe(join(root, 'screen.png'));
  expect(readFileSync(args[args.indexOf('--prompt-file') + 1]!, 'utf8')).toContain('Edge coordinates');
  expect(messages[0]).toContain('review and refine');
  await expect(command.run(ctx, ['screen.png'], { out: 'artboard' })).rejects.toThrow();
  expect(JSON.parse(readFileSync(join(root, 'artboard', 'spec.json'), 'utf8')).parts).toEqual(answer.parts);
  expect(await command.run(ctx, ['screen.png'], {})).toBe(0);
  expect(readFileSync(join(root, 'design-spec', 'index.html'), 'utf8')).toContain('data-part="play"');
});
