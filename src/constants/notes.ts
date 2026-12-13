import type { KeyQuality, NotationStyle, NoteId, PadKit, PadTrack, TrackQuality } from '../types/audio';

export interface NoteMeta {
  id: NoteId;
  sharpLabel: string;
  flatLabel: string;
  isAccidental: boolean;
  color: string;
}

export const NOTES: NoteMeta[] = [
  { id: 'C', sharpLabel: 'C', flatLabel: 'C', isAccidental: false, color: '#F59E0B' },
  { id: 'Cs', sharpLabel: 'C#', flatLabel: 'Db', isAccidental: true, color: '#EA580C' },
  { id: 'D', sharpLabel: 'D', flatLabel: 'D', isAccidental: false, color: '#EF4444' },
  { id: 'Ds', sharpLabel: 'D#', flatLabel: 'Eb', isAccidental: true, color: '#EC4899' },
  { id: 'E', sharpLabel: 'E', flatLabel: 'E', isAccidental: false, color: '#D946EF' },
  { id: 'F', sharpLabel: 'F', flatLabel: 'F', isAccidental: false, color: '#8B5CF6' },
  { id: 'Fs', sharpLabel: 'F#', flatLabel: 'Gb', isAccidental: true, color: '#6366F1' },
  { id: 'G', sharpLabel: 'G', flatLabel: 'G', isAccidental: false, color: '#3B82F6' },
  { id: 'Gs', sharpLabel: 'G#', flatLabel: 'Ab', isAccidental: true, color: '#0EA5E9' },
  { id: 'A', sharpLabel: 'A', flatLabel: 'A', isAccidental: false, color: '#14B8A6' },
  { id: 'As', sharpLabel: 'A#', flatLabel: 'Bb', isAccidental: true, color: '#10B981' },
  { id: 'B', sharpLabel: 'B', flatLabel: 'B', isAccidental: false, color: '#84CC16' },
];

export const NOTE_BY_ID: Record<NoteId, NoteMeta> = NOTES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<NoteId, NoteMeta>
);

export function formatNoteLabel(
  note: NoteId,
  notation: NotationStyle,
  quality: KeyQuality = 'major'
): string {
  const meta = NOTE_BY_ID[note];
  const base = notation === 'flat' ? meta.flatLabel : meta.sharpLabel;
  return quality === 'minor' ? `${base}m` : base;
}

export function getNoteAccent(note: NoteId): string {
  return NOTE_BY_ID[note].color;
}

/**
 * Resolve the best matching PadTrack in a kit for a requested NoteId and KeyQuality.
 * Kits with dedicated Major/Minor recordings (e.g. Worship Pads) return exact matches;
 * 12-tone neutral kits automatically return their neutral track (or fallback to major/minor).
 */
export function resolveTrackFromKit(
  kit: PadKit,
  note: NoteId,
  quality: KeyQuality
): { track: PadTrack; matchedQuality: TrackQuality } | null {
  const exactKey = `${note}_${quality}` as const;
  if (kit.tracks[exactKey]) {
    return { track: kit.tracks[exactKey]!, matchedQuality: quality };
  }
  const neutralKey = `${note}_neutral` as const;
  if (kit.tracks[neutralKey]) {
    return { track: kit.tracks[neutralKey]!, matchedQuality: 'neutral' };
  }
  const altQuality: KeyQuality = quality === 'minor' ? 'major' : 'minor';
  const altKey = `${note}_${altQuality}` as const;
  if (kit.tracks[altKey]) {
    return { track: kit.tracks[altKey]!, matchedQuality: altQuality };
  }
  return null;
}

export const RAW_TOKEN_TO_NOTE: Record<string, NoteId> = {
  C: 'C',
  'C#': 'Cs',
  CS: 'Cs',
  CSHARP: 'Cs',
  CSUS: 'Cs',
  DB: 'Cs',
  D: 'D',
  'D#': 'Ds',
  DS: 'Ds',
  DSHARP: 'Ds',
  DSUS: 'Ds',
  EB: 'Ds',
  E: 'E',
  F: 'F',
  'F#': 'Fs',
  FS: 'Fs',
  FSHARP: 'Fs',
  FSUS: 'Fs',
  GB: 'Fs',
  G: 'G',
  'G#': 'Gs',
  GS: 'Gs',
  GSHARP: 'Gs',
  GSUS: 'Gs',
  AB: 'Gs',
  A: 'A',
  'A#': 'As',
  AS: 'As',
  ASHARP: 'As',
  ASUS: 'As',
  BB: 'As',
  B: 'B',
};
