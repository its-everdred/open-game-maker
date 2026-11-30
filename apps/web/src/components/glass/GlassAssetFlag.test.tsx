import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { GlassAssetFlag } from './GlassAssetFlag';

it('selects a game and sends its note, while preventing an empty or duplicate submission', () => {
  const onSend = vi.fn();
  const onClose = vi.fn();
  const props = {
    asset: { title: 'Sword attack', pack: 'Quaternius UAL', image: '/sword.png' },
    games: [
      { id: 'dusk', title: 'Dusk Helm', image: '/dusk.png' },
      { id: 'blobs', title: 'Blobs', image: '/blobs.png' },
    ],
    onSend,
    onClose,
    onAttach: vi.fn(),
    onDictate: vi.fn(),
  };
  const { rerender } = render(<GlassAssetFlag {...props} />);
  const send = screen.getByRole('button', { name: /send/i });
  expect(send).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Dusk Helm' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Note' }), { target: { value: 'Heavy swing' } });
  fireEvent.click(screen.getByRole('button', { name: "Send to Dusk Helm's agent" }));
  expect(onSend).toHaveBeenCalledWith('dusk', 'Heavy swing');
  rerender(<GlassAssetFlag {...props} pending />);
  expect(screen.getByRole('button', { name: "Send to Dusk Helm's agent" })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  expect(onClose).toHaveBeenCalledOnce();
});

it('forwards attachment and dictation actions to the host', () => {
  const onAttach = vi.fn();
  const onDictate = vi.fn();
  render(
    <GlassAssetFlag
      asset={{ title: 'Sword attack', pack: 'Quaternius UAL', image: '/sword.png' }}
      games={[]}
      onSend={vi.fn()}
      onClose={vi.fn()}
      onAttach={onAttach}
      onDictate={onDictate}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Attach' }));
  fireEvent.click(screen.getByRole('button', { name: 'Dictate' }));
  expect(onAttach).toHaveBeenCalledOnce();
  expect(onDictate).toHaveBeenCalledOnce();
});
