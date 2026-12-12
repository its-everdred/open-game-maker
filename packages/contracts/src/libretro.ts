/** Firmware layouts pinned by HX-46. Hardware geometry and face labels belong to the device profiles. */
export const LIBRETRO_VARIANTS = {
  'knulli-rg35xx-plus': { firmware: 'knulli', release: '20260511', profile: 'rg35xx-plus' },
  'knulli-trimui-smart-pro': { firmware: 'knulli', release: '20260511', profile: 'trimui-smart-pro' },
  'muos-rg35xx-plus': { firmware: 'muos', release: '2606.0', profile: 'rg35xx-plus' },
  'muos-trimui-smart-pro': { firmware: 'muos', release: '2606.0', profile: 'trimui-smart-pro' },
} as const;

export type LibretroVariant = keyof typeof LIBRETRO_VARIANTS;

export function isLibretroVariant(value: unknown): value is LibretroVariant {
  return typeof value === 'string' && Object.hasOwn(LIBRETRO_VARIANTS, value);
}
