import type { HostInputPayload } from '@ogm/contracts/bridge';
import { HOST_BUTTONS } from '@ogm/contracts/host-buttons';
import { HOST_STICK_BINDINGS, type HostBinding } from '@ogm/contracts/input';
import { TOUCH_ICON_SVG } from '@ogm/contracts/touch-icons';
import { expect, it } from 'vitest';
import { setHostInput, setMenuControlInputs } from '../menu/host-frames.js';
import { SdkHostApi } from './host-api.js';

function publishBinding(position: HostBinding, modality?: HostInputPayload['modality']) {
  setHostInput({
    profileId: 'miyoo-mini-flip',
    confirm: 'east',
    back: 'south',
    menu: {},
    bindings: { jump: position },
    modality,
  });
}

const parseSvg = (svg: string) => new DOMParser().parseFromString(svg, 'image/svg+xml');

it('gives a prompt the icon the host draws for the action, following the current control set', () => {
  const host = new SdkHostApi(
    () => undefined,
    () => undefined,
  );
  setMenuControlInputs({
    actions: { move: 'stick', open: 'button', strike: 'button' },
    icons: { strike: 'cast' },
    controls: {
      gameplay: {
        layout: 'stick',
        stick: 'move',
        buttons: [{ action: 'open', icon: 'use', label: 'Open', behavior: 'tap' }],
      },
      shop: { layout: 'tap', buttons: [{ action: 'open', icon: 'confirm', label: 'Buy', behavior: 'tap' }] },
    },
  });
  expect(host.controls.glyph('open')).toEqual({ icon: 'use', svg: TOUCH_ICON_SVG.use });
  host.controls.set({ layout: 'shop' });
  expect(host.controls.glyph('open').icon).toBe('confirm');
  expect(host.controls.glyph('strike').icon).toBe('cast');
  expect(host.controls.glyph('jump').icon).toBe('jump');
});

it('uses the live face position for jump and draws only the selected dot filled', () => {
  const host = new SdkHostApi(
    () => undefined,
    () => undefined,
  );
  setMenuControlInputs({
    actions: { jump: 'button' },
    controls: {
      gameplay: { layout: 'tap', buttons: [{ action: 'jump', icon: 'jump', label: 'Jump', behavior: 'tap' }] },
      menu: { layout: 'tap', buttons: [{ action: 'jump', icon: 'confirm', label: 'Continue', behavior: 'tap' }] },
    },
  });

  publishBinding('south', 'pad');
  const jump = host.controls.glyph('jump');
  expect(jump).toMatchObject({ icon: 'jump', button: { position: 'south' } });
  const bottomMark = parseSvg(jump.svg).querySelector('[data-gm-controller-badge]')!;
  expect(bottomMark.querySelectorAll('circle')).toHaveLength(4);
  expect(bottomMark.querySelectorAll('circle[fill="currentColor"]')).toHaveLength(1);
  expect(bottomMark.querySelector('circle[fill="currentColor"]')?.getAttribute('cy')).toBe('72');

  host.controls.set({ layout: 'menu' });
  publishBinding('east', 'pad');
  const confirm = host.controls.glyph('jump');
  expect(confirm).toMatchObject({ icon: 'confirm', button: { position: 'east' } });
  const rightMark = parseSvg(confirm.svg).querySelector('[data-gm-controller-badge] circle[fill="currentColor"]');
  expect(rightMark?.getAttribute('cx')).toBe('72');
  expect(rightMark?.getAttribute('cy')).toBe('48');
});

it('preserves the action-only SVG for touch, keyboard and a host without modality', () => {
  const host = new SdkHostApi(
    () => undefined,
    () => undefined,
  );
  setMenuControlInputs({ actions: { jump: 'button' } });
  expect(host.controls.glyph('jump')).toEqual({ icon: 'jump', svg: TOUCH_ICON_SVG.jump });

  for (const modality of ['touch', 'keys', undefined] as const) {
    publishBinding('east', modality);
    expect(host.controls.glyph('jump')).toEqual({
      icon: 'jump',
      svg: TOUCH_ICON_SVG.jump,
      button: { position: 'east' },
    });
  }

  publishBinding('east', 'pad');
  expect(host.controls.glyph('toString')).toEqual({ icon: 'action', svg: TOUCH_ICON_SVG.action });
  setMenuControlInputs({ actions: { jump: 'button' } });
  expect(host.controls.glyph('jump')).toEqual({ icon: 'jump', svg: TOUCH_ICON_SVG.jump });
});

it('renders letter-free badge geometry for the canonical controller bindings', () => {
  const host = new SdkHostApi(
    () => undefined,
    () => undefined,
  );
  setMenuControlInputs({ actions: { jump: 'button' } });

  for (const position of [...HOST_BUTTONS, ...HOST_STICK_BINDINGS]) {
    publishBinding(position, 'pad');
    const glyph = host.controls.glyph('jump');
    const doc = parseSvg(glyph.svg);
    expect(doc.querySelector('parsererror'), position).toBeNull();
    expect(doc.documentElement.namespaceURI, position).toBe('http://www.w3.org/2000/svg');
    const badge = doc.querySelector('[data-gm-controller-badge]');
    expect(badge?.querySelector('circle, rect, path'), position).toBeTruthy();
    expect(doc.querySelector('text'), position).toBeNull();
    expect(badge?.textContent, position).toBe('');
    expect(glyph.button?.position, position).toBe(HOST_BUTTONS.find((button) => button === position));
  }
});
