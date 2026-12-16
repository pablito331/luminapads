import type { AudioSource } from 'expo-audio';

export type NoteId =
  | 'C'
  | 'Cs'
  | 'D'
  | 'Ds'
  | 'E'
  | 'F'
  | 'Fs'
  | 'G'
  | 'Gs'
  | 'A'
  | 'As'
  | 'B';

export type KeyQuality = 'major' | 'minor';
export type TrackQuality = 'neutral' | 'major' | 'minor';
export type NotationStyle = 'sharp' | 'flat';

export type TrackKey = `${NoteId}_${TrackQuality}`;

export interface PadTrack {
  asset: AudioSource;
  durationSec: number;
  sizeBytes?: number;
  uri?: string;
}

export interface PadKit {
  id: string;
  name: string;
  subtitle: string;
  category: string;
  description: string;
  accentColor: string;
  supportsMinor: boolean;
  isBuiltIn: boolean;
  tracks: Partial<Record<TrackKey, PadTrack>>;
}

export interface SerializedCustomKit {
  id: string;
  name: string;
  subtitle: string;
  category: string;
  description: string;
  accentColor: string;
  supportsMinor: boolean;
  tracks: Partial<Record<TrackKey, { uri: string; durationSec: number; sizeBytes?: number }>>;
}

export type OctaveShift = -1 | 0 | 1;

export interface LayerConfig {
  id: 'layer-1' | 'layer-2' | 'layer-3';
  label: string;
  kitId: string;
  enabled: boolean;
  muted: boolean;
  solo: boolean;
  volume: number; // 0..1
  octave: OctaveShift;
  detuneCents: number; // -20..+20
}

export interface EnvelopeSettings {
  fadeInSec: number;
  fadeOutSec: number;
  crossfadeSec: number;
  masterVolume: number; // 0..1
  mixWithOthers: boolean;
  lockScreenControls: boolean;
}

export interface MixerPreset {
  id: string;
  name: string;
  description: string;
  layers: LayerConfig[];
}

export type TimeSignatureId = '4/4' | '3/4' | '6/8' | '2/4';

export interface LoopSettings {
  bpm: number;
  timeSignature: TimeSignatureId;
  subdivision: boolean;
  metronomeEnabled: boolean;
  clickVolume: number; // 0..1
  grooveVolume: number; // 0..1
}

export type ArrangerSectionId =
  | 'intro'
  | 'mainA'
  | 'mainB'
  | 'mainC'
  | 'mainD'
  | 'fill'
  | 'fill2'
  | 'end';

export type FillTargetMode = 'alternate' | 'mainA' | 'mainB' | 'mainC' | 'mainD' | 'stay';

export type PadSyncTargetTab = 'stay' | 'dual' | 'stage' | 'loops';

export type DrumVoiceName =
  | 'kick'
  | 'snare'
  | 'rim'
  | 'shaker'
  | 'tamb'
  | 'tom_hi'
  | 'tom_lo'
  | 'crash'
  | 'clap'
  | 'hihat'
  | 'hihat-open'
  | 'ride'
  | 'pandeiro'
  | 'tom-high'
  | 'tom-low';

export interface MidiStepHit {
  step16: number; // 0-based 16th-note index within pattern
  voice: DrumVoiceName;
  velocity: number; // 0..1
}

export interface ImportedMidiPattern {
  id: string;
  name: string;
  bars: number;
  stepsPerBar: number; // 16 for 4/4, 12 for 3/4 or 6/8, 8 for 2/4
  hits: MidiStepHit[];
}

export interface SequenceStep {
  id: string;
  section: ArrangerSectionId;
  bars: number; // 0 = loop infinito até trocar; >= 1 = N compassos
  stopAfter?: boolean; // true = roda N compassos e PARA (ex: só rodar uma Intro e parar!)
}

export interface SequencerConfig {
  syncStartWithPad: boolean;
  syncDelaySec: number;
  targetTabOnSync: PadSyncTargetTab;
  endFadesPad: boolean;
  fillVariantTargets: Partial<Record<string, FillTargetMode>>;
  /** ID of the active loop package (from loopPackages.ts). null = no package rhythm. */
  activeLoopPackageId: string | null;
  /** ID of the active drum kit (from drumKitPackages.ts). Null means no drum samples are selected. */
  activeDrumKitPackageId: string | null;
  /** Selected variant for each section of the active loop package. */
  loopSectionVariants: Partial<Record<ArrangerSectionId, string>>;
  steps: SequenceStep[];
  customMidiPatterns: Partial<Record<ArrangerSectionId, ImportedMidiPattern>>;
}

export interface ArrangerState {
  isRunning: boolean;
  currentSection: ArrangerSectionId;
  queuedSection: ArrangerSectionId | null;
  currentStepIndex: number | null;
  barInSection: number;
  targetBars: number; // 0 = loop
}

export interface AudioClipItem {
  id: string;
  name: string;
  uri: string;
  loop: boolean; // false = áudio avulso (one-shot), true = audio loop
  volume: number; // 0..1
}

export type SetlistIntroMode = 'one-shot' | 'linked';

export type SetlistSoloAction =
  | { type: 'audio'; clipId: string }
  | { type: 'section'; section: ArrangerSectionId; variant?: string };

export interface RemoteCatalogItem {
  id: string;
  name: string;
  subtitle?: string;
  kind: 'pad-kit' | 'audio-clip' | 'midi-loop';
  url: string;
}

export interface SetlistSong {
  id: string;
  title: string;
  artist?: string;
  note: NoteId;
  quality: KeyQuality;
  bpm: number;
  timeSignature: TimeSignatureId;
  /** Kit único (soloKitId). Se definido, ignora layers. */
  kitId?: string;
  /** Mix de camadas salvo. Usado quando kitId não está definido. */
  layers?: LayerConfig[];
  introClipId?: string;
  introMode?: SetlistIntroMode;
  linkedSection?: ArrangerSectionId;
  linkedVariant?: string;
  soloAction?: SetlistSoloAction;
  notes?: string;
}

export interface Setlist {
  id: string;
  name: string;
  songs: SetlistSong[];
}

export type PlaybackPhase = 'stopped' | 'fading-in' | 'playing' | 'crossfading' | 'fading-out';

export interface ImportedTrackDraft {
  sourceUri: string;
  fileName: string;
  note: NoteId | null;
  quality: TrackQuality;
  sizeBytes?: number;
  zipEntryPath?: string;
}
