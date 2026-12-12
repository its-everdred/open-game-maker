import { playerVersionSchema } from '@ogm/contracts/handheld';
import { LIBRETRO_VARIANTS, type LibretroVariant } from '@ogm/contracts/libretro';
import { z } from 'zod';

export const CORE_BINARY = 'ogm_libretro.so';
export const CORE_RELEASE = 'libretro.json';
export const INSTALLED_CORE_RELEASE = 'OGM/libretro.json';
export const CORE_MAX_BYTES = 32 * 1024 * 1024;

export const libretroVariantSchema = z.enum(Object.keys(LIBRETRO_VARIANTS) as LibretroVariant[]);
export const libretroCoreReleaseSchema = z.strictObject({
  v: z.literal(1),
  variant: libretroVariantSchema,
  version: playerVersionSchema,
  sourceCommit: z.string().regex(/^[0-9a-f]{40}$/u),
  architecture: z.literal('aarch64'),
  sha256: z.string().regex(/^[0-9a-f]{64}$/u),
  size: z.number().int().min(64).max(CORE_MAX_BYTES),
});

export type LibretroTarget = { target: 'libretro'; variant: LibretroVariant };

const knulliCores = 'system/ogm/cores';
const knulliRegistration = `<?xml version="1.0" encoding="UTF-8"?>
<systemList>
  <system>
    <name>ogm</name>
    <fullname>Open Game Maker</fullname>
    <path>/userdata/roms/ogm</path>
    <extension>.js .mjs</extension>
    <command>/usr/bin/retroarch -L /userdata/${knulliCores}/${CORE_BINARY} %ROM%</command>
    <theme>ports</theme>
  </system>
</systemList>
`;
const coreInfo = `display_name = "Open Game Maker"
corename = "Open Game Maker"
supported_extensions = "js|mjs"
systemname = "Open Game Maker"
systemid = "ogm"
`;
const muosDefinition = {
  OGM: {
    name: 'Open Game Maker',
    namespace: 'Game Engine',
    catalogue: 'OGM',
    lookup: 0,
    default: 'ogm',
    friendly: ['OGM'],
    bios: [],
    libretro: { ogm: { name: 'Open Game Maker', core: CORE_BINARY, bios_required: 0 } },
    extra: 1,
  },
};

const libretroLayouts = {
  knulli: {
    romRoot: 'roms/ogm',
    core: `${knulliCores}/${CORE_BINARY}`,
    registration: {
      'system/configs/emulationstation/es_systems_ogm.cfg': knulliRegistration,
      [`${knulliCores}/ogm_libretro.info`]: coreInfo,
    },
  },
  muos: {
    romRoot: 'ROMS/OGM',
    core: `OGM/install/muos/core/${CORE_BINARY}`,
    registration: {
      'OGM/install/muos/core-manifest-fragment.json': `${JSON.stringify(muosDefinition, null, 2)}\n`,
    },
  },
} satisfies Record<string, { romRoot: string; core: string; registration: Record<string, string> }>;

export function libretroLayout(variant: LibretroVariant) {
  return libretroLayouts[LIBRETRO_VARIANTS[variant].firmware];
}

/** Both published firmware userspaces require a little-endian ELF64 AArch64 shared library. */
export function isLibretroElf(header: Buffer | undefined, size: number): boolean {
  if (!header || header.length < 64 || size > CORE_MAX_BYTES) return false;
  if (
    header.readUInt32BE(0) !== 0x7f454c46 ||
    header[4] !== 2 ||
    header[5] !== 1 ||
    header[6] !== 1 ||
    header.readUInt16LE(16) !== 3 ||
    header.readUInt16LE(18) !== 183 ||
    header.readUInt32LE(20) !== 1 ||
    header.readUInt16LE(52) !== 64 ||
    header.readUInt16LE(54) !== 56
  )
    return false;
  const programs = header.readBigUInt64LE(32);
  const count = header.readUInt16LE(56);
  return count > 0 && programs >= 64n && programs + BigInt(count * 56) <= BigInt(size);
}
