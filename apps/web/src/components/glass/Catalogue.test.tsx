import { render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { describe, expect, it } from 'vitest';
import { AssetTile, CatalogueChip, LicenceBadge } from './Catalogue';

describe('catalogue components', () => {
  it('releases an old image request on replacement and unmount, including StrictMode replay', () => {
    const tile = (image: string) => (
      <StrictMode>
        <AssetTile title="Knight" pack="KayKit" image={image} licence="CC0" />
      </StrictMode>
    );
    const { container, rerender, unmount } = render(tile('/first.png'));
    const first = container.querySelector('img')!;
    expect(first).toHaveAttribute('src', '/first.png');
    expect(first).toHaveAttribute('loading', 'lazy');
    rerender(tile('/second.png'));
    const second = container.querySelector('img')!;
    expect(first).not.toHaveAttribute('src');
    expect(second).toHaveAttribute('src', '/second.png');
    unmount();
    expect(second).not.toHaveAttribute('src');
  });

  it('names a tile and exposes its licence', () => {
    render(<AssetTile title="Knight" pack="KayKit" image="/knight.png" licence="CC0" usedInCount={2} />);
    expect(screen.getByRole('button', { name: 'Knight, KayKit' })).toBeVisible();
    expect(screen.getByLabelText('CC0, free to use')).toBeVisible();
    expect(screen.getByLabelText('Used in 2 games')).toBeVisible();
  }, 30_000);
  it('exposes restricted use and filter state', () => {
    render(
      <>
        <LicenceBadge kind="NoAI" />
        <CatalogueChip selected>Models</CatalogueChip>
      </>,
    );
    expect(screen.getByLabelText('No AI reference or vision input')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Models' })).toHaveAttribute('aria-pressed', 'true');
  }, 30_000);
  it('names used places and marks an already allowed asset', () => {
    render(
      <AssetTile
        title="Knight"
        pack="KayKit"
        licence="CC0"
        usedInCount={2}
        usedInUnit="place"
        selectionMarker="allowed"
      />,
    );
    expect(screen.getByLabelText('Used in 2 places')).toBeVisible();
    expect(screen.getByLabelText('Already allowed')).toBeVisible();
  }, 30_000);
});
