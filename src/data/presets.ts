import type {
  EnvelopeSettings,
  LayerConfig,
  LoopSettings,
  MixerPreset,
  SequencerConfig,
  Setlist,
} from '../types/audio';

export const DEFAULT_LAYERS: LayerConfig[] = [
  {
    id: 'layer-1',
    label: 'Camada 1 • Base',
    kitId: 'worship-pads',
    enabled: true,
    muted: false,
    solo: false,
    volume: 0.85,
    octave: 0,
    detuneCents: 0,
  },
  {
    id: 'layer-2',
    label: 'Camada 2 • Atmosfera',
    kitId: 'doctor-shimmer',
    enabled: true,
    muted: false,
    solo: false,
    volume: 0.45,
    octave: 0,
    detuneCents: 0,
  },
  {
    id: 'layer-3',
    label: 'Camada 3 • Textura',
    kitId: 'choir-in-the-skies',
    enabled: false,
    muted: false,
    solo: false,
    volume: 0.35,
    octave: 0,
    detuneCents: 0,
  },
];

export const DEFAULT_ENVELOPE: EnvelopeSettings = {
  fadeInSec: 1.8,
  fadeOutSec: 2.5,
  crossfadeSec: 2.0,
  masterVolume: 0.9,
  mixWithOthers: false,
  lockScreenControls: true,
};

export const DEFAULT_LOOP_SETTINGS: LoopSettings = {
  bpm: 72,
  timeSignature: '4/4',
  subdivision: false,
  groove: 'worship-full',
  clickVolume: 0.45,
  grooveVolume: 0.8,
};

export const DEFAULT_SEQUENCER_CONFIG: SequencerConfig = {
  syncStartWithPad: true,
  syncDelaySec: 5,
  targetTabOnSync: 'dual',
  endFadesPad: false,
  fillTarget: 'alternate',
  drumKitId: 'worship-acoustic',
  activeLoopPackageId: null,
  activeDrumKitPackageId: null,
  customMidiPatterns: {},
  steps: [
    { id: 'seq-1', section: 'intro', bars: 1 },
    { id: 'seq-2', section: 'mainA', bars: 0 },
    { id: 'seq-3', section: 'fill', bars: 1 },
    { id: 'seq-4', section: 'mainB', bars: 0 },
    { id: 'seq-5', section: 'end', bars: 1, stopAfter: true },
  ],
};

export const DRUM_KITS: { id: SequencerConfig['drumKitId']; name: string; desc: string }[] = [
  { id: 'worship-acoustic', name: 'Worship Acústico', desc: 'Bumbo, caixa, aro, shaker e pratos equilibrados' },
  { id: 'cajon-organic', name: 'Cajón & Orgânico', desc: 'Percussão leve com aro/cajón e meia-lua' },
  { id: 'electronic-ambient', name: 'Ambient Electronic', desc: 'Sub kick profundo e pulso minimalista' },
];

export const SEQUENCER_TEMPLATES: { id: string; name: string; desc: string; steps: SequencerConfig['steps'] }[] = [
  {
    id: 'tpl-intro-mainA',
    name: 'Intro → Main A (Loop)',
    desc: 'Roda 1 compasso de Intro e cai em Main A em loop até você trocar.',
    steps: [
      { id: 's1', section: 'intro', bars: 1 },
      { id: 's2', section: 'mainA', bars: 0 },
      { id: 's3', section: 'fill', bars: 1 },
      { id: 's4', section: 'mainB', bars: 0 },
      { id: 's5', section: 'end', bars: 1, stopAfter: true },
    ],
  },
  {
    id: 'tpl-intro-only-stop',
    name: 'Só Intro e Parar',
    desc: 'Roda apenas a Intro (2 compassos) e para automaticamente ao terminar.',
    steps: [{ id: 's1', section: 'intro', bars: 2, stopAfter: true }],
  },
  {
    id: 'tpl-intro2-mainB',
    name: 'Intro (2c) → Main B (Loop)',
    desc: 'Roda 2 compassos de Intro e já entra pesado em Main B.',
    steps: [
      { id: 's1', section: 'intro', bars: 2 },
      { id: 's2', section: 'mainB', bars: 0 },
      { id: 's3', section: 'fill', bars: 1 },
      { id: 's4', section: 'mainA', bars: 0 },
      { id: 's5', section: 'end', bars: 1, stopAfter: true },
    ],
  },
  {
    id: 'tpl-direct-mainA',
    name: 'Direto no Main A (Sem Intro)',
    desc: 'Começa imediatamente no groove base Main A em loop infinito.',
    steps: [
      { id: 's1', section: 'mainA', bars: 0 },
      { id: 's2', section: 'fill', bars: 1 },
      { id: 's3', section: 'mainB', bars: 0 },
      { id: 's4', section: 'end', bars: 1, stopAfter: true },
    ],
  },
  {
    id: 'tpl-auto-4-8',
    name: 'Arranjo Automático (A 4c → Fill → B ∞)',
    desc: 'Intro (1c) → Main A (4 comp.) → Fill (1c) → Main B (Loop ∞).',
    steps: [
      { id: 's1', section: 'intro', bars: 1 },
      { id: 's2', section: 'mainA', bars: 4 },
      { id: 's3', section: 'fill', bars: 1 },
      { id: 's4', section: 'mainB', bars: 0 },
      { id: 's5', section: 'end', bars: 1, stopAfter: true },
    ],
  },
];

export const MIXER_PRESETS: MixerPreset[] = [
  {
    id: 'warm-foundation',
    name: 'Warm Foundation',
    description: 'Pad quente e aveludado para oração e ministração íntima.',
    layers: [
      { ...DEFAULT_LAYERS[0], kitId: 'worship-pads', enabled: true, volume: 0.9, octave: 0, detuneCents: 0 },
      { ...DEFAULT_LAYERS[1], kitId: 'nebula-pad', enabled: true, volume: 0.28, octave: 0, detuneCents: 3 },
      { ...DEFAULT_LAYERS[2], kitId: 'doctor-shimmer', enabled: false, volume: 0.2, octave: 0, detuneCents: 0 },
    ],
  },
  {
    id: 'ethereal-shimmer',
    name: 'Ethereal Shimmer',
    description: 'Combinação de Worship Pads + Doctor Shimmer brilhante.',
    layers: [
      { ...DEFAULT_LAYERS[0], kitId: 'worship-pads', enabled: true, volume: 0.8, octave: 0, detuneCents: 0 },
      { ...DEFAULT_LAYERS[1], kitId: 'doctor-shimmer', enabled: true, volume: 0.58, octave: 0, detuneCents: 0 },
      { ...DEFAULT_LAYERS[2], kitId: 'nebula-pad', enabled: false, volume: 0.25, octave: 0, detuneCents: 0 },
    ],
  },
  {
    id: 'cathedral-choir',
    name: 'Cathedral Choir',
    description: 'Coral celestial em camadas sobre base grave e espacial.',
    layers: [
      { ...DEFAULT_LAYERS[0], kitId: 'worship-pads', enabled: true, volume: 0.72, octave: 0, detuneCents: 0 },
      { ...DEFAULT_LAYERS[1], kitId: 'choir-in-the-skies', enabled: true, volume: 0.7, octave: 0, detuneCents: 0 },
      { ...DEFAULT_LAYERS[2], kitId: 'doctor-shimmer', enabled: true, volume: 0.3, octave: 0, detuneCents: 4 },
    ],
  },
  {
    id: 'full-arena',
    name: 'Full Arena Mix',
    description: 'Pressão e amplitude máxima com 3 camadas + sub oitava.',
    layers: [
      { ...DEFAULT_LAYERS[0], kitId: 'worship-pads', enabled: true, volume: 0.85, octave: 0, detuneCents: 0 },
      { ...DEFAULT_LAYERS[1], kitId: 'nebula-pad', enabled: true, volume: 0.55, octave: -1, detuneCents: -4 },
      { ...DEFAULT_LAYERS[2], kitId: 'doctor-shimmer', enabled: true, volume: 0.5, octave: 0, detuneCents: 4 },
    ],
  },
];

export const DEFAULT_SETLISTS: Setlist[] = [];
