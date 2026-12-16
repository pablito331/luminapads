import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DEFAULT_ENVELOPE,
  DEFAULT_LAYERS,
  DEFAULT_LOOP_SETTINGS,
  DEFAULT_SEQUENCER_CONFIG,
} from '../data/presets';
import { DEFAULT_INPUT_CONFIG } from '../data/inputDefaults';
import type {
  AudioClipItem,
  EnvelopeSettings,
  LayerConfig,
  LoopSettings,
  NotationStyle,
  SequencerConfig,
  SerializedCustomKit,
  Setlist,
} from '../types/audio';
import type { InputConfig } from '../types/inputs';

const KEYS = {
  LAYERS: '@lumina_pads/layers_v1',
  SOLO_KIT: '@lumina_pads/solo_kit_v1',
  ENVELOPE: '@lumina_pads/envelope_v1',
  LOOP: '@lumina_pads/loop_v1',
  SEQUENCER: '@lumina_pads/sequencer_v1',
  SETLISTS: '@lumina_pads/setlists_v1',
  ACTIVE_SETLIST: '@lumina_pads/active_setlist_v1',
  CUSTOM_KITS: '@lumina_pads/custom_kits_v1',
  AUDIO_CLIPS: '@lumina_pads/audio_clips_v1',
  NOTATION: '@lumina_pads/notation_v1',
  ONBOARDING_DONE: '@lumina_pads/onboarding_done_v1',
  INPUT_CONFIG: '@lumina_pads/input_config_v1',
};

export interface PersistedState {
  layers: LayerConfig[];
  soloKitId: string | null;
  envelope: EnvelopeSettings;
  loopSettings: LoopSettings;
  sequencer: SequencerConfig;
  setlists: Setlist[];
  activeSetlistId: string;
  customKits: SerializedCustomKit[];
  audioClips: AudioClipItem[];
  notation: NotationStyle;
  onboardingDone: boolean;
  inputConfig: InputConfig;
}

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function writeJson(key: string, value: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn('[storage] Failed to save', key, err);
  }
}

export async function loadPersistedState(): Promise<PersistedState> {
  const [
    layers,
    soloKitId,
    envelope,
    loopSettings,
    sequencer,
    setlists,
    activeSetlistId,
    customKits,
    audioClips,
    notation,
    onboardingDone,
    storedInputConfig,
  ] = await Promise.all([
    readJson<LayerConfig[]>(KEYS.LAYERS, DEFAULT_LAYERS),
    readJson<string | null>(KEYS.SOLO_KIT, null),
    readJson<EnvelopeSettings>(KEYS.ENVELOPE, DEFAULT_ENVELOPE),
    readJson<LoopSettings>(KEYS.LOOP, DEFAULT_LOOP_SETTINGS),
    readJson<SequencerConfig>(KEYS.SEQUENCER, DEFAULT_SEQUENCER_CONFIG),
    readJson<Setlist[]>(KEYS.SETLISTS, []),
    readJson<string | null>(KEYS.ACTIVE_SETLIST, null),
    readJson<SerializedCustomKit[]>(KEYS.CUSTOM_KITS, []),
    readJson<AudioClipItem[]>(KEYS.AUDIO_CLIPS, []),
    readJson<NotationStyle>(KEYS.NOTATION, 'sharp'),
    readJson<boolean>(KEYS.ONBOARDING_DONE, false),
    readJson<Partial<InputConfig>>(KEYS.INPUT_CONFIG, {}),
  ]);

  const inputConfig: InputConfig = {
    ...DEFAULT_INPUT_CONFIG,
    ...storedInputConfig,
    bindings: DEFAULT_INPUT_CONFIG.bindings.map((defaultBinding) => ({
      ...defaultBinding,
      ...storedInputConfig.bindings?.find(
        (binding) =>
          binding.note === defaultBinding.note && binding.quality === defaultBinding.quality
      ),
    })),
  };

  return {
    layers,
    soloKitId,
    envelope,
    loopSettings: { ...DEFAULT_LOOP_SETTINGS, ...loopSettings },
    sequencer: {
      ...DEFAULT_SEQUENCER_CONFIG,
      ...sequencer,
      fillVariantTargets: {
        ...DEFAULT_SEQUENCER_CONFIG.fillVariantTargets,
        ...sequencer.fillVariantTargets,
      },
      loopSectionVariants: {
        ...DEFAULT_SEQUENCER_CONFIG.loopSectionVariants,
        ...sequencer.loopSectionVariants,
      },
    },
    setlists,
    activeSetlistId: activeSetlistId ?? '',
    customKits,
    audioClips,
    notation,
    onboardingDone,
    inputConfig,
  };
}

export const saveLayers = (layers: LayerConfig[]) => writeJson(KEYS.LAYERS, layers);
export const saveSoloKitId = (kitId: string | null) => writeJson(KEYS.SOLO_KIT, kitId);
export const saveEnvelope = (env: EnvelopeSettings) => writeJson(KEYS.ENVELOPE, env);
export const saveLoopSettings = (loop: LoopSettings) => writeJson(KEYS.LOOP, loop);
export const saveSequencer = (seq: SequencerConfig) => writeJson(KEYS.SEQUENCER, seq);
export const saveAudioClips = (clips: AudioClipItem[]) => writeJson(KEYS.AUDIO_CLIPS, clips);
export const saveSetlists = (setlists: Setlist[]) => writeJson(KEYS.SETLISTS, setlists);
export const saveActiveSetlistId = (id: string) => writeJson(KEYS.ACTIVE_SETLIST, id);
export const saveCustomKits = (kits: SerializedCustomKit[]) => writeJson(KEYS.CUSTOM_KITS, kits);
export const saveNotation = (notation: NotationStyle) => writeJson(KEYS.NOTATION, notation);
export const saveOnboardingDone = () => writeJson(KEYS.ONBOARDING_DONE, true);
export const saveInputConfig = (config: InputConfig) => writeJson(KEYS.INPUT_CONFIG, config);
