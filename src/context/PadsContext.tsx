import * as Haptics from 'expo-haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { ClipEngine } from '../audio/ClipEngine';
import { LoopEngine, type BeatTickInfo } from '../audio/LoopEngine';
import { PadEngine, type EngineSnapshot } from '../audio/PadEngine';
import { BUNDLED_KITS } from '../data/bundledKits';
import {
  DEFAULT_ENVELOPE,
  DEFAULT_LAYERS,
  DEFAULT_LOOP_SETTINGS,
  DEFAULT_SEQUENCER_CONFIG,
  DEFAULT_SETLISTS,
} from '../data/presets';
import { DEFAULT_INPUT_CONFIG } from '../data/inputDefaults';
import {
  deleteAudioClipFile,
  deleteCustomKitFiles,
  hydrateCustomKit,
} from '../services/kitImporter';
import {
  loadPersistedState,
  saveActiveSetlistId,
  saveAudioClips,
  saveCustomKits,
  saveEnvelope,
  saveInputConfig,
  saveLayers,
  saveLoopSettings,
  saveNotation,
  saveOnboardingDone,
  saveSequencer,
  saveSetlists,
  saveSoloKitId,
} from '../services/storage';
import {
  connectMidiInput,
  isMidiInputSupported,
  listMidiInputs,
  type DesktopMidiMessage,
} from '../services/desktopMidi';
import { getDrumKitPackage } from '../data/drumKitPackages';
import { DrumKitEngine } from '../audio/DrumKitEngine';
import type {
  ArrangerSectionId,
  ArrangerState,
  AudioClipItem,
  EnvelopeSettings,
  ImportedMidiPattern,
  KeyQuality,
  LayerConfig,
  LoopSettings,
  NotationStyle,
  NoteId,
  PadKit,
  PadSyncTargetTab,
  SequencerConfig,
  SerializedCustomKit,
  Setlist,
  SetlistSong,
} from '../types/audio';
import type { InputConfig, InputLearnSource, InputLearnTarget, PadInputBinding } from '../types/inputs';

export type AppTabId = 'dual' | 'stage' | 'studio';

interface PadsContextValue {
  ready: boolean;
  onboardingDone: boolean;
  completeOnboarding: () => void;
  activeTab: AppTabId;
  setActiveTab: (tab: AppTabId) => void;
  kits: PadKit[];
  customKits: SerializedCustomKit[];
  layers: LayerConfig[];
  effectiveLayers: LayerConfig[];
  soloKitId: string | null;
  setSoloKitId: (kitId: string | null) => void;
  envelope: EnvelopeSettings;
  loopSettings: LoopSettings;
  sequencer: SequencerConfig;
  inputConfig: InputConfig;
  inputLearning: InputLearnTarget | null;
  midiInputNames: string[];
  midiInputStatus: string;
  updateInputConfig: (patch: Partial<InputConfig>) => void;
  updateInputBinding: (
    note: NoteId,
    quality: KeyQuality,
    patch: Partial<PadInputBinding>
  ) => void;
  startInputLearning: (note: NoteId, quality: KeyQuality, source: InputLearnSource) => void;
  finishInputLearning: () => void;
  refreshMidiInputs: () => Promise<void>;
  audioClips: AudioClipItem[];
  activeClipIds: string[];
  notation: NotationStyle;
  setlists: Setlist[];
  activeSetlistId: string;
  activeSongId: string | null;

  // Pad engine state
  engineState: EngineSnapshot;
  selectedQuality: KeyQuality;
  setSelectedQuality: (q: KeyQuality) => void;
  setNotation: (n: NotationStyle) => void;
  playKey: (note: NoteId, quality?: KeyQuality) => Promise<void>;
  fadeOutStop: () => void;
  panicStop: () => void;

  // Sync countdown (e.g. 5 seconds after starting pad)
  syncCountdownSec: number | null;
  cancelSyncCountdown: () => void;
  triggerSyncNow: () => void;

  // Layer & envelope controls
  setLayers: (next: LayerConfig[]) => void;
  updateLayer: (id: LayerConfig['id'], patch: Partial<LayerConfig>) => void;
  setEnvelope: (next: EnvelopeSettings) => void;
  activateSingleKit: (kitId: string) => void;

  // Loop / Arranger / Sequencer state
  isLoopRunning: boolean;
  beatInfo: BeatTickInfo | null;
  arrangerState: ArrangerState;
  toggleLoop: () => void;
  startLoop: () => void;
  stopLoop: () => void;
  triggerSection: (section: ArrangerSectionId) => void;
  advanceSequenceStep: () => void;
  updateLoopSettings: (patch: Partial<LoopSettings>) => void;
  updateSequencer: (patch: Partial<SequencerConfig>) => void;
  setCustomMidiForSection: (section: ArrangerSectionId, pattern: ImportedMidiPattern | null) => void;
  tapTempo: () => void;

  // Audio Clips (One-shots / Audio Loops)
  addAudioClip: (clip: AudioClipItem) => void;
  removeAudioClip: (id: string) => void;
  toggleAudioClip: (clip: AudioClipItem) => void;
  triggerAudioClipAtNextBar: (clip: AudioClipItem) => void;
  triggerSectionAtNextBar: (section: ArrangerSectionId, variant?: string) => void;
  triggerLinkedIntro: (section: ArrangerSectionId, clip?: AudioClipItem, variant?: string) => void;
  updateAudioClip: (id: string, patch: Partial<AudioClipItem>) => void;

  // Setlist controls
  setActiveSetlistId: (id: string) => void;
  createSetlist: (name: string) => void;
  deleteSetlist: (id: string) => void;
  addSongToSetlist: (setlistId: string, song: Omit<SetlistSong, 'id'>) => void;
  updateSongInSetlist: (setlistId: string, song: SetlistSong) => void;
  deleteSongFromSetlist: (setlistId: string, songId: string) => void;
  moveSongInSetlist: (setlistId: string, songId: string, direction: -1 | 1) => void;
  triggerSetlistSong: (song: SetlistSong, autoStartPad?: boolean) => Promise<void>;

  // Custom kits
  addCustomKit: (kit: SerializedCustomKit) => void;
  removeCustomKit: (kitId: string) => void;
}

const PadsContext = createContext<PadsContextValue | null>(null);

function resolveTargetTab(target: PadSyncTargetTab): AppTabId | null {
  if (target === 'dual') return 'dual';
  if (target === 'stage') return 'stage';
  if (target === 'loops') return null;
  return null;
}

export const PadsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [ready, setReady] = useState(false);
  const [onboardingDone, setOnboardingDone] = useState(false);
  const [activeTab, setActiveTab] = useState<AppTabId>('dual');
  const [customKits, setCustomKits] = useState<SerializedCustomKit[]>([]);
  const [audioClips, setAudioClips] = useState<AudioClipItem[]>([]);
  const [activeClipIds, setActiveClipIds] = useState<string[]>([]);
  const [layers, setLayersState] = useState<LayerConfig[]>(DEFAULT_LAYERS);
  const [soloKitId, setSoloKitIdState] = useState<string | null>(null);
  const [envelope, setEnvelopeState] = useState<EnvelopeSettings>(DEFAULT_ENVELOPE);
  const [loopSettings, setLoopSettingsState] = useState<LoopSettings>(DEFAULT_LOOP_SETTINGS);
  const [sequencer, setSequencerState] = useState<SequencerConfig>(DEFAULT_SEQUENCER_CONFIG);
  const [inputConfig, setInputConfigState] = useState<InputConfig>(DEFAULT_INPUT_CONFIG);
  const [inputLearning, setInputLearning] = useState<InputLearnTarget | null>(null);
  const [midiInputNames, setMidiInputNames] = useState<string[]>([]);
  const [midiRuntimeStatus, setMidiRuntimeStatus] = useState('Nenhum controlador MIDI conectado.');
  const [notation, setNotationState] = useState<NotationStyle>('sharp');
  const [setlists, setSetlistsState] = useState<Setlist[]>(DEFAULT_SETLISTS);
  const [activeSetlistId, setActiveSetlistIdState] = useState<string>('');
  const [activeSongId, setActiveSongId] = useState<string | null>(null);

  const [selectedQuality, setSelectedQualityState] = useState<KeyQuality>('major');
  const [engineState, setEngineState] = useState<EngineSnapshot>({
    isPlaying: false,
    phase: 'stopped',
    activeNote: null,
    activeQuality: 'major',
  });
  const [isLoopRunning, setIsLoopRunning] = useState(false);
  const [beatInfo, setBeatInfo] = useState<BeatTickInfo | null>(null);
  const [syncCountdownSec, setSyncCountdownSec] = useState<number | null>(null);
  const [arrangerState, setArrangerState] = useState<ArrangerState>({
    isRunning: false,
    currentSection: 'mainA',
    queuedSection: null,
    currentStepIndex: null,
    barInSection: 1,
    targetBars: 0,
  });

  const padEngineRef = useRef<PadEngine | null>(null);
  const loopEngineRef = useRef<LoopEngine | null>(null);
  const drumKitEngineRef = useRef<DrumKitEngine | null>(null);
  const clipEngineRef = useRef<ClipEngine | null>(null);
  const sequencerRef = useRef<SequencerConfig>(DEFAULT_SEQUENCER_CONFIG);
  const inputConfigRef = useRef(inputConfig);
  const inputLearningRef = useRef(inputLearning);
  const playKeyRef = useRef<(note: NoteId, quality?: KeyQuality) => Promise<void>>(async () => {});
  const fadeOutStopRef = useRef<() => void>(() => {});
  const envelopeRef = useRef<EnvelopeSettings>(DEFAULT_ENVELOPE);
  const syncTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const tapTimesRef = useRef<number[]>([]);

  const kits = useMemo<PadKit[]>(() => {
    const hydrated = customKits.map(hydrateCustomKit);
    return [...BUNDLED_KITS, ...hydrated];
  }, [customKits]);

  const effectiveLayers = useMemo<LayerConfig[]>(() => {
    if (!soloKitId) return layers;
    return [
      {
        id: 'layer-1',
        label: 'Kit Individual',
        kitId: soloKitId,
        enabled: true,
        muted: false,
        solo: false,
        volume: 0.9,
        octave: 0,
        detuneCents: 0,
      },
    ];
  }, [layers, soloKitId]);

  const activeSong = useMemo(
    () => setlists.flatMap((setlist) => setlist.songs).find((song) => song.id === activeSongId),
    [setlists, activeSongId]
  );

  const handleLoopEndFinished = useCallback((endedSection: ArrangerSectionId) => {
    if (endedSection === 'end' && sequencerRef.current.endFadesPad) {
      padEngineRef.current?.fadeOutStop();
    }
  }, []);

  const updateInputConfig = useCallback((patch: Partial<InputConfig>) => {
    setInputConfigState((previous) => {
      const next = { ...previous, ...patch };
      inputConfigRef.current = next;
      void saveInputConfig(next);
      return next;
    });
  }, []);

  const updateInputBinding = useCallback(
    (note: NoteId, quality: KeyQuality, patch: Partial<PadInputBinding>) => {
      setInputConfigState((previous) => {
        const target = previous.bindings.find(
          (binding) => binding.note === note && binding.quality === quality
        );
        if (!target) return previous;

        const keyboardCode =
          patch.keyboardCode === undefined ? target.keyboardCode : patch.keyboardCode;
        const keyboardShift =
          patch.keyboardShift === undefined ? target.keyboardShift : patch.keyboardShift;
        const midiNote = patch.midiNote === undefined ? target.midiNote : patch.midiNote;
        const midiChannel = patch.midiChannel === undefined ? target.midiChannel : patch.midiChannel;

        const bindings = previous.bindings.map((binding) => {
          if (binding.note === note && binding.quality === quality) {
            return { ...binding, ...patch };
          }

          let next = binding;
          if (
            keyboardCode !== null &&
            keyboardCode !== undefined &&
            binding.keyboardCode === keyboardCode &&
            binding.keyboardShift === keyboardShift
          ) {
            next = { ...next, keyboardCode: null };
          }
          if (
            midiNote !== null &&
            midiNote !== undefined &&
            binding.midiNote === midiNote &&
            (midiChannel === null ||
              binding.midiChannel === null ||
              binding.midiChannel === midiChannel)
          ) {
            next = { ...next, midiNote: null, midiChannel: null };
          }
          return next;
        });

        const next = { ...previous, bindings };
        inputConfigRef.current = next;
        void saveInputConfig(next);
        return next;
      });
    },
    []
  );

  const startInputLearning = useCallback(
    (note: NoteId, quality: KeyQuality, source: InputLearnSource) => {
      setInputLearning({ note, quality, source });
    },
    []
  );

  const finishInputLearning = useCallback(() => {
    setInputLearning(null);
  }, []);

  const refreshMidiInputs = useCallback(async () => {
    if (!isMidiInputSupported()) {
      setMidiInputNames([]);
      setMidiRuntimeStatus(
        Platform.OS === 'web'
          ? 'A entrada MIDI está disponível no app desktop Tauri.'
          : 'Entrada MIDI indisponível nesta compilação do app.'
      );
      return;
    }

    setMidiRuntimeStatus('Procurando controladores MIDI...');
    try {
      const result = await listMidiInputs();
      setMidiInputNames(result.names);
      setMidiRuntimeStatus(
        result.warning
          ? `Bluetooth MIDI: ${result.warning}`
          : result.names.length > 0
            ? `${result.names.length} entrada(s) MIDI encontrada(s).`
            : 'Nenhum controlador MIDI encontrado.'
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setMidiRuntimeStatus(`Falha ao listar controladores MIDI: ${message}`);
    }
  }, []);

  if (padEngineRef.current == null) {
    padEngineRef.current = new PadEngine((snap) => setEngineState(snap));
  }
  if (clipEngineRef.current == null) {
    clipEngineRef.current = new ClipEngine((ids) => setActiveClipIds(ids));
  }
  if (loopEngineRef.current == null) {
    // Its callbacks read engine refs only after construction, never during render.
    // eslint-disable-next-line react-hooks/refs
    loopEngineRef.current = new LoopEngine(DEFAULT_LOOP_SETTINGS, DEFAULT_SEQUENCER_CONFIG, {
      onBeat: (info) => setBeatInfo(info),
      onArrangerChange: (st) => {
        setArrangerState(st);
        setIsLoopRunning(st.isRunning);
        if (!st.isRunning) setBeatInfo(null);
      },
      onEndFinished: handleLoopEndFinished,
    });
  }

  const clearSyncCountdown = useCallback(() => {
    if (syncTimerRef.current) {
      clearInterval(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    setSyncCountdownSec(null);
  }, []);

  useEffect(() => {
    let mounted = true;
    loadPersistedState().then((saved) => {
      if (!mounted) return;
      setCustomKits(saved.customKits);
      setAudioClips(saved.audioClips);
      setLayersState(saved.layers);
      setSoloKitIdState(saved.soloKitId);
      setEnvelopeState(saved.envelope);
      envelopeRef.current = saved.envelope;
      setLoopSettingsState(saved.loopSettings);
      setSequencerState(saved.sequencer);
      sequencerRef.current = saved.sequencer;
      setInputConfigState(saved.inputConfig);
      inputConfigRef.current = saved.inputConfig;
      setNotationState(saved.notation);
      setSetlistsState(saved.setlists);
      const activeSetlistExists =
        saved.activeSetlistId &&
        saved.setlists.some((setlist) => setlist.id === saved.activeSetlistId);
      const resolvedSetlistId = activeSetlistExists
        ? saved.activeSetlistId
        : saved.setlists[0]?.id ?? '';
      setActiveSetlistIdState(resolvedSetlistId);
      if (resolvedSetlistId !== saved.activeSetlistId) {
        void saveActiveSetlistId(resolvedSetlistId);
      }
      setOnboardingDone(saved.onboardingDone);

      const initialEffective = saved.soloKitId
        ? [
            {
              id: 'layer-1' as const,
              label: 'Kit Individual',
              kitId: saved.soloKitId,
              enabled: true,
              muted: false,
              solo: false,
              volume: 0.9,
              octave: 0 as const,
              detuneCents: 0,
            },
          ]
        : saved.layers;

      padEngineRef.current?.setLayers(initialEffective);
      padEngineRef.current?.setEnvelope(saved.envelope);
      padEngineRef.current?.setNotation(saved.notation);
      loopEngineRef.current?.updateSettings(saved.loopSettings);
      loopEngineRef.current?.updateSequencer(saved.sequencer);
      setReady(true);
    });
    return () => {
      mounted = false;
      clearSyncCountdown();
      padEngineRef.current?.panicStop();
      loopEngineRef.current?.dispose();
      drumKitEngineRef.current?.dispose();
      drumKitEngineRef.current = null;
      clipEngineRef.current?.stopAll();
    };
  }, [clearSyncCountdown]);

  useEffect(() => {
    padEngineRef.current?.setKits(kits);
  }, [kits]);

  useEffect(() => {
    let active = true;
    const kit = getDrumKitPackage(sequencer.activeDrumKitPackageId);

    if (!kit) {
      const previousEngine = drumKitEngineRef.current;
      drumKitEngineRef.current = null;
      loopEngineRef.current?.setDrumKitEngine(null);
      previousEngine?.dispose();
      return () => {
        active = false;
      };
    }

    const engine = new DrumKitEngine();
    void engine.load(kit).then(() => {
      if (!active) {
        engine.dispose();
        return;
      }
      loopEngineRef.current?.setDrumKitEngine(engine);
      const previousEngine = drumKitEngineRef.current;
      drumKitEngineRef.current = engine;
      if (previousEngine !== engine) previousEngine?.dispose();
    }).catch((error: unknown) => {
      engine.dispose();
      if (active) {
        console.error(`[drum-kit] Failed to load "${kit.name}"`, error);
      }
    });

    return () => {
      active = false;
    };
  }, [sequencer.activeDrumKitPackageId]);

  useEffect(() => {
    const active = engineState.phase !== 'stopped' || isLoopRunning || activeClipIds.length > 0;
    if (active) {
      activateKeepAwakeAsync('lumina-stage').catch(() => {});
    } else {
      deactivateKeepAwake('lumina-stage').catch(() => {});
    }
  }, [engineState.phase, isLoopRunning, activeClipIds.length]);

  const setSoloKitId = useCallback(
    (kitId: string | null) => {
      void Haptics.selectionAsync().catch(() => {});
      setSoloKitIdState(kitId);
      void saveSoloKitId(kitId);
      const nextEffective: LayerConfig[] = kitId
        ? [
            {
              id: 'layer-1',
              label: 'Kit Individual',
              kitId,
              enabled: true,
              muted: false,
              solo: false,
              volume: 0.9,
              octave: 0,
              detuneCents: 0,
            },
          ]
        : layers;
      padEngineRef.current?.setLayers(nextEffective);
    },
    [layers]
  );

  const setLayers = useCallback((next: LayerConfig[]) => {
    setSoloKitIdState(null);
    void saveSoloKitId(null);
    setLayersState(next);
    padEngineRef.current?.setLayers(next);
    void saveLayers(next);
  }, []);

  const updateLayer = useCallback(
    (id: LayerConfig['id'], patch: Partial<LayerConfig>) => {
      setSoloKitIdState(null);
      void saveSoloKitId(null);
      setLayersState((prev) => {
        const next = prev.map((l) => (l.id === id ? { ...l, ...patch } : l));
        padEngineRef.current?.setLayers(next);
        void saveLayers(next);
        return next;
      });
    },
    []
  );

  const setEnvelope = useCallback((next: EnvelopeSettings) => {
    setEnvelopeState(next);
    envelopeRef.current = next;
    void padEngineRef.current?.setEnvelope(next);
    void saveEnvelope(next);
  }, []);

  const setNotation = useCallback((n: NotationStyle) => {
    setNotationState(n);
    padEngineRef.current?.setNotation(n);
    void saveNotation(n);
  }, []);

  const triggerAudioClipAtNextBar = useCallback((clip: AudioClipItem) => {
    void padEngineRef.current?.configureAudioMode(envelopeRef.current.mixWithOthers);
    const engine = loopEngineRef.current;
    if (engine?.isRunning()) {
      engine.scheduleAtNextBar(() => clipEngineRef.current?.trigger(clip));
    } else {
      clipEngineRef.current?.trigger(clip);
    }
  }, []);

  const setLoopSectionVariant = useCallback(
    (section: ArrangerSectionId, variant: string) => {
      loopEngineRef.current?.setLoopSectionVariant(section, variant);
      setSequencerState((prev) => {
        const next = {
          ...prev,
          loopSectionVariants: {
            ...prev.loopSectionVariants,
            [section]: variant,
          },
        };
        sequencerRef.current = next;
        loopEngineRef.current?.updateSequencer(next);
        void saveSequencer(next);
        return next;
      });
    },
    []
  );

  const triggerSectionAtNextBar = useCallback(
    (section: ArrangerSectionId, variant?: string) => {
      void padEngineRef.current?.configureAudioMode(envelopeRef.current.mixWithOthers);
      if (variant) setLoopSectionVariant(section, variant);
      loopEngineRef.current?.triggerSectionAtNextBar(section);
    },
    [setLoopSectionVariant]
  );

  const triggerLinkedIntro = useCallback(
    (section: ArrangerSectionId, clip?: AudioClipItem, variant?: string) => {
      void padEngineRef.current?.configureAudioMode(envelopeRef.current.mixWithOthers);
      if (variant) setLoopSectionVariant(section, variant);
      const engine = loopEngineRef.current;
      if (engine?.isRunning()) {
        engine.triggerSectionAtNextBar(section);
        if (clip) {
          engine.scheduleAtNextBar(() => clipEngineRef.current?.trigger(clip));
        }
        return;
      }

      if (clip) clipEngineRef.current?.trigger(clip);
      engine?.triggerSection(section);
    },
    [setLoopSectionVariant]
  );

  const fireSequenceWithOptionalTab = useCallback((song?: SetlistSong) => {
    void padEngineRef.current?.configureAudioMode(envelopeRef.current.mixWithOthers);
    const songToStart = song ?? activeSong;
    if (songToStart?.introMode === 'linked') {
      const clip = audioClips.find((item) => item.id === songToStart.introClipId);
      triggerLinkedIntro(songToStart.linkedSection ?? 'intro', clip, songToStart.linkedVariant);
    } else {
      loopEngineRef.current?.startSequence();
    }
    const target = resolveTargetTab(sequencerRef.current.targetTabOnSync);
    if (target) {
      setActiveTab(target);
    }
  }, [activeSong, audioClips, triggerLinkedIntro]);

  const startLoop = useCallback(() => {
    clearSyncCountdown();
    fireSequenceWithOptionalTab();
  }, [clearSyncCountdown, fireSequenceWithOptionalTab]);

  const stopLoop = useCallback(() => {
    clearSyncCountdown();
    loopEngineRef.current?.stop();
  }, [clearSyncCountdown]);

  const toggleLoop = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (loopEngineRef.current?.isRunning()) {
      stopLoop();
    } else {
      startLoop();
    }
  }, [startLoop, stopLoop]);

  const triggerSection = useCallback(
    (section: ArrangerSectionId) => {
      clearSyncCountdown();
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      void padEngineRef.current?.configureAudioMode(envelopeRef.current.mixWithOthers);
      loopEngineRef.current?.triggerSection(section);
    },
    [clearSyncCountdown]
  );

  const advanceSequenceStep = useCallback(() => {
    clearSyncCountdown();
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    void padEngineRef.current?.configureAudioMode(envelopeRef.current.mixWithOthers);
    loopEngineRef.current?.advanceSequenceStep();
  }, [clearSyncCountdown]);

  const playKey = useCallback(
    async (note: NoteId, quality?: KeyQuality) => {
      const q = quality ?? selectedQuality;
      if (quality) setSelectedQualityState(quality);

      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      await padEngineRef.current?.playKey(note, q);
    },
    [selectedQuality]
  );

  const setSelectedQuality = useCallback((q: KeyQuality) => {
    setSelectedQualityState(q);
    const snap = padEngineRef.current?.getSnapshot();
    if (snap && snap.isPlaying && snap.activeNote) {
      void padEngineRef.current?.playKey(snap.activeNote, q);
    }
  }, []);

  const fadeOutStop = useCallback(() => {
    clearSyncCountdown();
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    padEngineRef.current?.fadeOutStop();
  }, [clearSyncCountdown]);

  const panicStop = useCallback(() => {
    clearSyncCountdown();
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    padEngineRef.current?.panicStop();
    loopEngineRef.current?.stop();
    clipEngineRef.current?.stopAll();
  }, [clearSyncCountdown]);

  const midiInputStatus = !inputConfig.midiEnabled
    ? 'Entrada MIDI desativada.'
    : !isMidiInputSupported()
      ? 'MIDI disponível no app desktop Tauri e no app Android.'
      : !inputConfig.midiDeviceName && !midiRuntimeStatus.startsWith('Bluetooth MIDI:')
        ? 'Selecione um controlador MIDI para conectar.'
        : midiRuntimeStatus;

  useEffect(() => {
    inputConfigRef.current = inputConfig;
  }, [inputConfig]);

  useEffect(() => {
    inputLearningRef.current = inputLearning;
  }, [inputLearning]);

  useEffect(() => {
    playKeyRef.current = playKey;
  }, [playKey]);

  useEffect(() => {
    fadeOutStopRef.current = fadeOutStop;
  }, [fadeOutStop]);

  useEffect(() => {
    if (!inputConfig.midiEnabled || !isMidiInputSupported()) return;
    if (!inputConfig.midiDeviceName) {
      return;
    }

    let active = true;
    let disconnect = () => {};
    void connectMidiInput(inputConfig.midiDeviceName, (message: DesktopMidiMessage) => {
      const learning = inputLearningRef.current;
      if (learning) {
        if (learning.source === 'midi') {
          updateInputBinding(learning.note, learning.quality, {
            midiNote: message.note,
            midiChannel: message.channel,
          });
          finishInputLearning();
          setMidiRuntimeStatus(`MIDI ${message.note} aprendido para ${learning.note}.`);
        }
        return;
      }

      const binding = inputConfigRef.current.bindings.find(
        (item) =>
          item.midiNote === message.note &&
          (item.midiChannel === null || item.midiChannel === message.channel)
      );
      if (binding) void playKeyRef.current(binding.note, binding.quality);
    })
      .then((stop) => {
        if (!active) {
          stop();
          return;
        }
        disconnect = stop;
        setMidiRuntimeStatus(`Conectado: ${inputConfig.midiDeviceName}`);
      })
      .catch((error: unknown) => {
        if (!active) return;
        const message = error instanceof Error ? error.message : String(error);
        setMidiRuntimeStatus(`Falha na conexão MIDI: ${message}`);
      });

    return () => {
      active = false;
      disconnect();
    };
  }, [
    finishInputLearning,
    inputConfig.midiDeviceName,
    inputConfig.midiEnabled,
    updateInputBinding,
  ]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
      ) {
        return;
      }

      const learning = inputLearningRef.current;
      if (learning) {
        if (learning.source !== 'keyboard') return;
        if (event.code === 'Escape') {
          event.preventDefault();
          finishInputLearning();
          return;
        }
        if (
          ['ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight'].includes(event.code)
        ) {
          return;
        }
        event.preventDefault();
        updateInputBinding(learning.note, learning.quality, {
          keyboardCode: event.code,
          keyboardShift: event.shiftKey,
        });
        finishInputLearning();
        return;
      }

      const config = inputConfigRef.current;
      if (!config.keyboardEnabled || event.repeat) return;
      const binding = config.bindings.find(
        (item) => item.keyboardCode === event.code && item.keyboardShift === event.shiftKey
      );
      if (!binding) return;

      event.preventDefault();
      const current = padEngineRef.current?.getSnapshot();
      if (
        current?.isPlaying &&
        current.activeNote === binding.note &&
        current.activeQuality === binding.quality
      ) {
        fadeOutStopRef.current();
      } else {
        void playKeyRef.current(binding.note, binding.quality);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [finishInputLearning, updateInputBinding]);

  const activateSingleKit = useCallback(
    (kitId: string) => {
      setSoloKitId(kitId);
    },
    [setSoloKitId]
  );

  const updateLoopSettings = useCallback((patch: Partial<LoopSettings>) => {
    setLoopSettingsState((prev) => {
      const next = { ...prev, ...patch };
      loopEngineRef.current?.updateSettings(next);
      void saveLoopSettings(next);
      return next;
    });
  }, []);

  const updateSequencer = useCallback((patch: Partial<SequencerConfig>) => {
    setSequencerState((prev) => {
      const next = { ...prev, ...patch };
      sequencerRef.current = next;
      loopEngineRef.current?.updateSequencer(next);
      void saveSequencer(next);
      return next;
    });
  }, []);

  const setCustomMidiForSection = useCallback(
    (section: ArrangerSectionId, pattern: ImportedMidiPattern | null) => {
      setSequencerState((prev) => {
        const nextMap = { ...prev.customMidiPatterns };
        if (pattern) {
          nextMap[section] = pattern;
        } else {
          delete nextMap[section];
        }
        const next = { ...prev, customMidiPatterns: nextMap };
        sequencerRef.current = next;
        loopEngineRef.current?.updateSequencer(next);
        void saveSequencer(next);
        return next;
      });
    },
    []
  );

  const addAudioClip = useCallback((clip: AudioClipItem) => {
    setAudioClips((prev) => {
      const next = [...prev, clip];
      void saveAudioClips(next);
      return next;
    });
  }, []);

  const removeAudioClip = useCallback((id: string) => {
    clipEngineRef.current?.stop(id);
    setAudioClips((prev) => {
      const target = prev.find((c) => c.id === id);
      if (target) deleteAudioClipFile(target.uri);
      const next = prev.filter((c) => c.id !== id);
      void saveAudioClips(next);
      return next;
    });
  }, []);

  const toggleAudioClip = useCallback((clip: AudioClipItem) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    void padEngineRef.current?.configureAudioMode(envelopeRef.current.mixWithOthers);
    clipEngineRef.current?.trigger(clip);
  }, []);

  const updateAudioClip = useCallback((id: string, patch: Partial<AudioClipItem>) => {
    if (typeof patch.volume === 'number') {
      clipEngineRef.current?.setVolume(id, patch.volume);
    }
    setAudioClips((prev) => {
      const next = prev.map((c) => (c.id === id ? { ...c, ...patch } : c));
      void saveAudioClips(next);
      return next;
    });
  }, []);

  const tapTempo = useCallback(() => {
    const now = Date.now();
    void Haptics.selectionAsync().catch(() => {});
    const history = tapTimesRef.current.filter((t) => now - t < 2400);
    history.push(now);
    tapTimesRef.current = history.slice(-6);
    if (history.length >= 2) {
      const diffs = [];
      for (let i = 1; i < history.length; i++) {
        diffs.push(history[i] - history[i - 1]);
      }
      const avgMs = diffs.reduce((a, b) => a + b, 0) / diffs.length;
      const bpm = Math.max(40, Math.min(220, Math.round(60000 / avgMs)));
      updateLoopSettings({ bpm });
    }
  }, [updateLoopSettings]);

  const updateSetlists = useCallback((updater: (prev: Setlist[]) => Setlist[]) => {
    setSetlistsState((prev) => {
      const next = updater(prev);
      void saveSetlists(next);
      return next;
    });
  }, []);

  const setActiveSetlistId = useCallback((id: string) => {
    setActiveSetlistIdState(id);
    void saveActiveSetlistId(id);
  }, []);

  const createSetlist = useCallback(
    (name: string) => {
      const cleanName = name.trim();
      if (!cleanName) return;
      const id = `set-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      updateSetlists((prev) => [...prev, { id, name: cleanName, songs: [] }]);
      setActiveSetlistId(id);
      setActiveSongId(null);
    },
    [setActiveSetlistId, updateSetlists]
  );

  const deleteSetlist = useCallback(
    (id: string) => {
      const filtered = setlists.filter((setlist) => setlist.id !== id);
      setSetlistsState(filtered);
      void saveSetlists(filtered);

      if (activeSetlistId === id) {
        const nextId = filtered[0]?.id ?? '';
        setActiveSetlistId(nextId);
        setActiveSongId(null);
      }
    },
    [activeSetlistId, setActiveSetlistId, setlists]
  );

  const addSongToSetlist = useCallback(
    (setlistId: string, song: Omit<SetlistSong, 'id'>) => {
      const newSong: SetlistSong = {
        ...song,
        id: `song-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      };
      updateSetlists((prev) =>
        prev.map((s) => (s.id === setlistId ? { ...s, songs: [...s.songs, newSong] } : s))
      );
    },
    [updateSetlists]
  );

  const updateSongInSetlist = useCallback(
    (setlistId: string, song: SetlistSong) => {
      updateSetlists((prev) =>
        prev.map((s) =>
          s.id === setlistId
            ? { ...s, songs: s.songs.map((item) => (item.id === song.id ? song : item)) }
            : s
        )
      );
    },
    [updateSetlists]
  );

  const deleteSongFromSetlist = useCallback(
    (setlistId: string, songId: string) => {
      updateSetlists((prev) =>
        prev.map((s) =>
          s.id === setlistId ? { ...s, songs: s.songs.filter((item) => item.id !== songId) } : s
        )
      );
    },
    [updateSetlists]
  );

  const moveSongInSetlist = useCallback(
    (setlistId: string, songId: string, direction: -1 | 1) => {
      updateSetlists((prev) =>
        prev.map((s) => {
          if (s.id !== setlistId) return s;
          const idx = s.songs.findIndex((item) => item.id === songId);
          const target = idx + direction;
          if (idx < 0 || target < 0 || target >= s.songs.length) return s;
          const copy = [...s.songs];
          const [moved] = copy.splice(idx, 1);
          copy.splice(target, 0, moved);
          return { ...s, songs: copy };
        })
      );
    },
    [updateSetlists]
  );

  const triggerSetlistSong = useCallback(
    async (song: SetlistSong, autoStartPad = true) => {
      setActiveSongId(song.id);
      setSelectedQualityState(song.quality);
      updateLoopSettings({
        bpm: song.bpm,
        timeSignature: song.timeSignature,
      });
      if (song.kitId) {
        // Kit único salvo na música
        setSoloKitId(song.kitId);
      } else if (song.layers && song.layers.length > 0) {
        // Mix de camadas salvo
        setLayers(song.layers);
      }
      if (autoStartPad) {
        await playKey(song.note, song.quality);
      }
    },
    [playKey, setLayers, setSoloKitId, updateLoopSettings]
  );

  const completeOnboarding = useCallback(() => {
    setOnboardingDone(true);
    void saveOnboardingDone();
  }, []);

  const addCustomKit = useCallback((kit: SerializedCustomKit) => {
    setCustomKits((prev) => {
      const next = [...prev, kit];
      void saveCustomKits(next);
      return next;
    });
  }, []);

  const removeCustomKit = useCallback(
    (kitId: string) => {
      deleteCustomKitFiles(kitId);
      setCustomKits((prev) => {
        const next = prev.filter((k) => k.id !== kitId);
        void saveCustomKits(next);
        return next;
      });
    if (kitId && soloKitId === kitId) {
      setSoloKitId(null);
    }
    setLayers(
      layers.map((l) => (l.kitId === kitId ? { ...l, kitId: BUNDLED_KITS[0].id } : l))
    );
  },
  [layers, setLayers, setSoloKitId, soloKitId]
);

  const value: PadsContextValue = {
    ready,
    onboardingDone,
    completeOnboarding,
    activeTab,
    setActiveTab,
    kits,
    customKits,
    layers,
    effectiveLayers,
    soloKitId,
    setSoloKitId,
    envelope,
    loopSettings,
    sequencer,
    inputConfig,
    inputLearning,
    midiInputNames,
    midiInputStatus,
    updateInputConfig,
    updateInputBinding,
    startInputLearning,
    finishInputLearning,
    refreshMidiInputs,
    audioClips,
    activeClipIds,
    notation,
    setlists,
    activeSetlistId,
    activeSongId,
    engineState,
    selectedQuality,
    setSelectedQuality,
    setNotation,
    playKey,
    fadeOutStop,
    panicStop,
    syncCountdownSec,
    cancelSyncCountdown: clearSyncCountdown,
    triggerSyncNow: startLoop,
    setLayers,
    updateLayer,
    setEnvelope,
    activateSingleKit,
    isLoopRunning,
    beatInfo,
    arrangerState,
    toggleLoop,
    startLoop,
    stopLoop,
    triggerSection,
    advanceSequenceStep,
    updateLoopSettings,
    updateSequencer,
    setCustomMidiForSection,
    tapTempo,
    addAudioClip,
    removeAudioClip,
    toggleAudioClip,
    triggerAudioClipAtNextBar,
    triggerSectionAtNextBar,
    triggerLinkedIntro,
    updateAudioClip,
    setActiveSetlistId,
    createSetlist,
    deleteSetlist,
    addSongToSetlist,
    updateSongInSetlist,
    deleteSongFromSetlist,
    moveSongInSetlist,
    triggerSetlistSong,
    addCustomKit,
    removeCustomKit,
  };

  return <PadsContext.Provider value={value}>{children}</PadsContext.Provider>;
};

export function usePads(): PadsContextValue {
  const ctx = useContext(PadsContext);
  if (!ctx) throw new Error('usePads must be used within PadsProvider');
  return ctx;
}
