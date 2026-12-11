import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { GlassChoice, GlassCover, GlassOption } from './GlassMedia';

it('offers the catalogue material on a choice without changing its accessible state', () => {
  render(<GlassOption label="Adventure" icon="◆" selected accent="info" material="catalogue" />);
  expect(screen.getByRole('button', { name: 'Adventure' })).toHaveClass('ogm-option-catalogue', 'ogm-tone-info');
  expect(screen.getByRole('button', { name: 'Adventure' })).toHaveAttribute('aria-pressed', 'true');
});

it('places a caller badge inside the option, beside its icon and label', () => {
  render(
    <GlassOption
      label="Isometric"
      icon="◆"
      selected={false}
      accent="info"
      badge={<span role="img" aria-label="Suggested for RPG" />}
    />,
  );
  const option = screen.getByRole('button', { name: /Isometric/ });
  expect(option).toContainElement(screen.getByRole('img', { name: 'Suggested for RPG' }));
  expect(option.querySelector('.ogm-option-icon')).toHaveTextContent('◆');
});

it('exposes the selected state and suppresses disabled activation', () => {
  const onClick = vi.fn();
  const { rerender } = render(
    <GlassOption label="Adventure" icon="◆" selected={false} accent="warn" onClick={onClick} />,
  );
  const option = screen.getByRole('button', { name: 'Adventure' });
  expect(option).toHaveAttribute('aria-pressed', 'false');
  fireEvent.click(option);
  expect(onClick).toHaveBeenCalledOnce();
  rerender(<GlassOption label="Adventure" icon="◆" selected accent="warn" aria-disabled="true" onClick={onClick} />);
  expect(option).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(option);
  expect(onClick).toHaveBeenCalledOnce();
});

it('renders the game title, image and badges in the requested cover format', () => {
  const { container } = render(
    <GlassCover
      title="Blobs VS Blocks"
      image="/cover.png"
      imageAlt="Forest"
      aspect="phone"
      badges={<span>Private</span>}
    />,
  );
  expect(screen.getByRole('img', { name: 'Forest' })).toHaveAttribute('src', '/cover.png');
  expect(screen.getByText('Blobs VS Blocks')).toBeVisible();
  expect(screen.getByText('Private')).toBeVisible();
  expect(container.firstChild).toHaveClass('ogm-cover-phone');
});

it('exposes a media choice and its selected state', () => {
  const onClick = vi.fn();
  render(
    <GlassChoice aria-label="Cooler dusk" letter="B" selected onClick={onClick}>
      <img src="/dusk.png" alt="" />
    </GlassChoice>,
  );
  const choice = screen.getByRole('button', { name: 'Cooler dusk' });
  expect(choice).toHaveAttribute('aria-pressed', 'true');
  expect(choice.querySelector('img')).toHaveAttribute('src', '/dusk.png');
  fireEvent.click(choice);
  expect(onClick).toHaveBeenCalledOnce();
});
