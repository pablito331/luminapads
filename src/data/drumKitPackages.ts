/**
 * Drum kit packages catalog.
 * Each .kit.json contains audio samples (OGG base64) for each drum piece.
 * Loaded statically so Metro bundles them.
 */

export interface KitPieceRaw {
  piece: string;       // 'kick' | 'snare' | 'hihat' | 'hihat-open' | 'crash' | 'ride' | 'tom-low' | 'tom-high' | ...
  sourceName?: string;
  duration?: number;
  peak?: number;
  audio?: {
    mimeType: string;  // 'audio/ogg' | 'audio/wav' | ...
    dataBase64: string;
  };
}

export interface MissingPiece {
  piece: string;
  label: string;
  midiNote: number;
}

export interface DrumKitPackageRaw {
  format: string;
  version: number;
  name: string;
  quality?: string;
  meta?: {
    description?: string;
    instruments?: Array<{ note: number; piece: string; name?: string }>;
  };
  pieces: KitPieceRaw[];
  missingPieces?: MissingPiece[];
}

export interface DrumKitCatalogEntry {
  id: string;
  name: string;
  quality: string;
  missingPieces: string[];
  raw: DrumKitPackageRaw;
}

// eslint-disable-next-line @typescript-eslint/no-require-imports
const RAW_KITS: { id: string; raw: DrumKitPackageRaw }[] = [
  { id: 'bigmono', raw: require('../../assets/kits-drum/bigmono.kit.json') as DrumKitPackageRaw },
  { id: 'jazzkit', raw: require('../../assets/kits-drum/jazzkit.kit.json') as DrumKitPackageRaw },
  { id: 'jf80-acoustic', raw: require('../../assets/kits-drum/jf80-acoustic.kit.json') as DrumKitPackageRaw },
];

export const DRUM_KIT_PACKAGES: DrumKitCatalogEntry[] = RAW_KITS.map(({ id, raw }) => ({
  id,
  name: raw.name,
  quality: raw.quality ?? 'padrão',
  missingPieces: (raw.missingPieces ?? []).map((m) => m.piece),
  raw,
}));

export function getDrumKitPackage(id: string | null | undefined): DrumKitCatalogEntry | null {
  if (!id) return null;
  return DRUM_KIT_PACKAGES.find((k) => k.id === id) ?? null;
}
