import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { GlassChoice, GlassCover, GlassOption } from './GlassMedia';

it('offers the catalogue material on a choice without changing its accessible state', () => {
  render(<GlassOption label="Adventure" icon="◆" selected accent="info" material="catalogue" />);
  expect(screen.getByRole('button', { name: 'Adventure' })).toHaveClass('ogm-option-catalogue', 'ogm-tone-info');
  expect(screen.getByRole('button', { name: 'Adventure' })).toHaveAttribute('aria-pressed', 'true');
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

it('draws a choice without a letter or a pressed state when the screen has none (core #2423)', () => {
  const { container } = render(
    <GlassChoice aria-label="Pixel sets">
      <img src="/pixel.png" alt="" />
    </GlassChoice>,
  );
  const choice = screen.getByRole('button', { name: 'Pixel sets' });
  expect(choice).not.toHaveAttribute('aria-pressed');
  expect(container.querySelector('.ogm-choice-letter')).toBeNull();
});

it('reads an option badge with its name (core #2423)', () => {
  render(
    <GlassOption
      label="Low poly"
      icon="◆"
      selected={false}
      accent="info"
      badge={<span role="img" aria-label="Suggested for Tabletop" />}
    />,
  );
  const option = screen.getByRole('button', { name: /Low poly/ });
  expect(screen.getByRole('img', { name: 'Suggested for Tabletop' }).closest('button')).toBe(option);
});
