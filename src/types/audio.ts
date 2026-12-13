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

export type GroovePatternId =
  | 'click-only'
  | 'shaker-pulse'
  | 'soft-cajon'
  | 'worship-full'
  | 'ambient-tamb';

export interface LoopSettings {
  bpm: number;
  timeSignature: TimeSignatureId;
  subdivision: boolean;
  groove: GroovePatternId;
  clickVolume: number; // 0..1
  grooveVolume: number; // 0..1
}

export type ArrangerSectionId = 'intro' | 'mainA' | 'mainB' | 'fill' | 'end';

export type FillTargetMode = 'alternate' | 'mainA' | 'mainB' | 'stay';

export type DrumKitId = 'worship-acoustic' | 'cajon-organic' | 'electronic-ambient';

export type PadSyncTargetTab = 'stay' | 'dual' | 'stage' | 'loops';

export type DrumVoiceName =
  | 'kick'
  | 'snare'
  | 'rim'
  | 'shaker'
  | 'tamb'
  | 'tom_hi'
  | 'tom_lo'
  | 'crash';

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
  fillTarget: FillTargetMode;
  drumKitId: DrumKitId;
  /** ID of the active loop package (from loopPackages.ts). null = use built-in grooves. */
  activeLoopPackageId: string | null;
  /** ID of the active external drum kit (from drumKitPackages.ts). null = use built-in WAVs. */
  activeDrumKitPackageId: string | null;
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
  groove?: GroovePatternId;
  /** Kit único (soloKitId). Se definido, ignora layers. */
  kitId?: string;
  /** Mix de camadas salvo. Usado quando kitId não está definido. */
  layers?: LayerConfig[];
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
