import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AssetTile, CatalogueChip, LicenceBadge } from './Catalogue';

describe('catalogue components', () => {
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
