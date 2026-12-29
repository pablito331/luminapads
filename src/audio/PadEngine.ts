import {
  createAudioPlayer,
  setAudioModeAsync,
  type AudioPlayer,
  type AudioSource,
  type AudioStatus,
} from 'expo-audio';
import { Platform } from 'react-native';
import { formatNoteLabel, resolveTrackFromKit } from '../constants/notes';
import type {
  EnvelopeSettings,
  KeyQuality,
  LayerConfig,
  NotationStyle,
  NoteId,
  PadKit,
  PlaybackPhase,
} from '../types/audio';

interface ActiveLayerSlot {
  layerId: LayerConfig['id'];
  kitId: string;
  source: AudioSource;
  layer: LayerConfig;
  durationSec: number;
  player: AudioPlayer;
  preloadedNext?: AudioPlayer;
  currentVolume: number;
  targetVolume: number;
  seamCrossfadePending: boolean;
}

interface RampTask {
  player: AudioPlayer;
  layerId?: LayerConfig['id'];
  fromVol: number;
  toVol: number;
  elapsedMs: number;
  durationMs: number;
  curve: 'in' | 'out' | 'linear';
  removeOnDone: boolean;
}

export interface EngineSnapshot {
  isPlaying: boolean;
  phase: PlaybackPhase;
  activeNote: NoteId | null;
  activeQuality: KeyQuality;
}

const PAD_LOOP_CROSSFADE_MS = 900;
const PAD_LOOP_CROSSFADE_LEAD_MS = 1000;
const PAD_LOOP_PRELOAD_LEAD_MS = 3200;

export class PadEngine {
  private activeSlots = new Map<LayerConfig['id'], ActiveLayerSlot>();
  private statusSubscriptions = new Map<AudioPlayer, { remove: () => void }>();
  private recoveryTimers = new Map<AudioPlayer, ReturnType<typeof setTimeout>>();
  private ramps: RampTask[] = [];
  private tickHandle: ReturnType<typeof setInterval> | null = null;
  private lastTickMs = 0;

  private kitsById = new Map<string, PadKit>();
  private layers: LayerConfig[] = [];
  private envelope: EnvelopeSettings = {
    fadeInSec: 1.8,
    fadeOutSec: 2.5,
    crossfadeSec: 2.0,
    masterVolume: 0.9,
    mixWithOthers: false,
    lockScreenControls: true,
  };
  private notation: NotationStyle = 'sharp';

  private currentNote: NoteId | null = null;
  private currentQuality: KeyQuality = 'major';
  private phase: PlaybackPhase = 'stopped';
  private audioModeReady = false;
  private onSnapshot?: (snap: EngineSnapshot) => void;

  constructor(onSnapshot?: (snap: EngineSnapshot) => void) {
    this.onSnapshot = onSnapshot;
  }

  public setKits(kits: PadKit[]): void {
    this.kitsById.clear();
    for (const k of kits) {
      this.kitsById.set(k.id, k);
    }
  }

  public setNotation(notation: NotationStyle): void {
    this.notation = notation;
    this.refreshLockScreenMetadata();
  }

  public async configureAudioMode(mixWithOthers: boolean): Promise<void> {
    if (Platform.OS === 'web') {
      this.audioModeReady = true;
      return;
    }

    try {
      await setAudioModeAsync({
        playsInSilentMode: true,
        shouldPlayInBackground: true,
        interruptionMode: mixWithOthers ? 'mixWithOthers' : 'doNotMix',
        allowsRecording: false,
        shouldRouteThroughEarpiece: false,
      });
      this.audioModeReady = true;
    } catch (err) {
      console.warn('[PadEngine] Failed to configure audio mode:', err);
    }
  }

  public async setEnvelope(next: EnvelopeSettings): Promise<void> {
    const mixChanged = next.mixWithOthers !== this.envelope.mixWithOthers;
    const masterChanged = next.masterVolume !== this.envelope.masterVolume;
    const lockChanged = next.lockScreenControls !== this.envelope.lockScreenControls;
    this.envelope = next;

    if (mixChanged) {
      await this.configureAudioMode(next.mixWithOthers);
    }
    if (masterChanged) {
      this.syncActiveVolumes(120);
    }
    if (lockChanged || mixChanged) {
      this.refreshLockScreenMetadata();
    }
  }

  public setLayers(nextLayers: LayerConfig[]): void {
    const prevById = new Map(this.layers.map((l) => [l.id, l]));
    this.layers = nextLayers;

    if (!this.currentNote || this.phase === 'stopped') {
      return;
    }

    const hasSolo = nextLayers.some((l) => l.enabled && l.solo);

    for (const layer of nextLayers) {
      const prev = prevById.get(layer.id);
      const existingSlot = this.activeSlots.get(layer.id);

      // Layer disabled -> fade out and remove
      if (!layer.enabled) {
        if (existingSlot) {
          if (existingSlot.preloadedNext) {
            this.disposePlayer(existingSlot.preloadedNext);
            existingSlot.preloadedNext = undefined;
          }
          try {
            existingSlot.player.loop = false;
          } catch {
            // ignore
          }
          this.activeSlots.delete(layer.id);
          this.scheduleFadeOutAndRemove(existingSlot.player, existingSlot.currentVolume, 700);
        }
        continue;
      }

      // Layer newly enabled or kit changed while playing -> crossfade layer
      if (!existingSlot || existingSlot.kitId !== layer.kitId) {
        if (existingSlot) {
          if (existingSlot.preloadedNext) {
            this.disposePlayer(existingSlot.preloadedNext);
            existingSlot.preloadedNext = undefined;
          }
          try {
            existingSlot.player.loop = false;
          } catch {
            // ignore
          }
          this.activeSlots.delete(layer.id);
          this.scheduleFadeOutAndRemove(
            existingSlot.player,
            existingSlot.currentVolume,
            Math.max(400, this.envelope.crossfadeSec * 700)
          );
        }
        const targetVol = this.computeLayerTargetVolume(layer, hasSolo);
        this.spawnSlot(layer, this.currentNote, this.currentQuality, targetVol, Math.max(400, this.envelope.crossfadeSec * 700));
        continue;
      }

      existingSlot.layer = layer;

      // Same kit: update playback rate if octave/detune changed
      if (prev && (prev.octave !== layer.octave || prev.detuneCents !== layer.detuneCents)) {
        this.applyPitchRate(existingSlot.player, layer);
      }

      // Update volume target smoothly
      const targetVol = this.computeLayerTargetVolume(layer, hasSolo);
      if (Math.abs(targetVol - existingSlot.targetVolume) > 0.002) {
        existingSlot.targetVolume = targetVol;
        this.scheduleRamp({
          player: existingSlot.player,
          layerId: layer.id,
          fromVol: existingSlot.currentVolume,
          toVol: targetVol,
          elapsedMs: 0,
          durationMs: 90,
          curve: 'linear',
          removeOnDone: false,
        });
      }
    }

    this.refreshLockScreenMetadata();
  }

  public async playKey(note: NoteId, quality: KeyQuality): Promise<void> {
    if (!this.audioModeReady) {
      if (Platform.OS === 'web') {
        this.audioModeReady = true;
      } else {
        await this.configureAudioMode(this.envelope.mixWithOthers);
      }
    }

    const isAlreadyPlaying = this.phase !== 'stopped' && this.activeSlots.size > 0;
    if (isAlreadyPlaying && this.currentNote === note && this.currentQuality === quality && this.phase !== 'fading-out') {
      return;
    }

    const transitionMs = isAlreadyPlaying
      ? Math.max(200, this.envelope.crossfadeSec * 1000)
      : Math.max(200, this.envelope.fadeInSec * 1000);

    // Fade out any currently active slots (including any fading-in key if user switched rapidly)
    if (this.activeSlots.size > 0) {
      for (const slot of this.activeSlots.values()) {
        if (slot.preloadedNext) {
          this.disposePlayer(slot.preloadedNext);
          slot.preloadedNext = undefined;
        }
        try {
          slot.player.loop = false;
        } catch {
          // ignore
        }
        this.scheduleFadeOutAndRemove(slot.player, slot.currentVolume, transitionMs);
      }
      this.activeSlots.clear();
    }

    this.currentNote = note;
    this.currentQuality = quality;
    this.phase = isAlreadyPlaying ? 'crossfading' : 'fading-in';
    this.emitSnapshot();

    const hasSolo = this.layers.some((l) => l.enabled && l.solo);
    let spawnedCount = 0;

    for (const layer of this.layers) {
      if (!layer.enabled) continue;
      const targetVol = this.computeLayerTargetVolume(layer, hasSolo);
      if (this.spawnSlot(layer, note, quality, targetVol, transitionMs)) {
        spawnedCount += 1;
      }
    }

    if (spawnedCount === 0) {
      this.phase = 'stopped';
      this.currentNote = null;
      this.emitSnapshot();
      return;
    }

    this.refreshLockScreenMetadata();
  }

  public fadeOutStop(): void {
    if (this.activeSlots.size === 0 && this.phase === 'stopped') return;
    const fadeMs = Math.max(250, this.envelope.fadeOutSec * 1000);
    for (const slot of this.activeSlots.values()) {
      if (slot.preloadedNext) {
        this.disposePlayer(slot.preloadedNext);
        slot.preloadedNext = undefined;
      }
      try {
        slot.player.loop = false;
      } catch {
        // ignore
      }
      this.scheduleFadeOutAndRemove(slot.player, slot.currentVolume, fadeMs);
    }
    this.activeSlots.clear();
    this.phase = 'fading-out';
    this.emitSnapshot();
  }

  public panicStop(): void {
    this.clearRampsAndTick();
    for (const slot of this.activeSlots.values()) {
      if (slot.preloadedNext) {
        this.disposePlayer(slot.preloadedNext);
        slot.preloadedNext = undefined;
      }
      this.disposePlayer(slot.player);
    }
    this.activeSlots.clear();
    this.phase = 'stopped';
    this.currentNote = null;
    this.emitSnapshot();
  }

  public getSnapshot(): EngineSnapshot {
    return {
      isPlaying: this.phase !== 'stopped' && this.phase !== 'fading-out',
      phase: this.phase,
      activeNote: this.currentNote,
      activeQuality: this.currentQuality,
    };
  }

  private computeLayerTargetVolume(layer: LayerConfig, hasSolo: boolean): number {
    if (!layer.enabled || layer.muted) return 0;
    if (hasSolo && !layer.solo) return 0;
    return Math.max(0, Math.min(1, layer.volume * this.envelope.masterVolume));
  }

  private spawnSlot(
    layer: LayerConfig,
    note: NoteId,
    quality: KeyQuality,
    targetVol: number,
    fadeInMs: number
  ): boolean {
    const kit = this.kitsById.get(layer.kitId);
    if (!kit) return false;
    const resolved = resolveTrackFromKit(kit, note, quality);
    if (!resolved) return false;

    try {
      const player = createAudioPlayer(resolved.track.asset, {
        updateInterval: 100,
        keepAudioSessionActive: true,
        preferredForwardBufferDuration: 15,
      });
      player.loop = true;
      player.volume = 0;
      this.applyPitchRate(player, layer);

      const slot: ActiveLayerSlot = {
        layerId: layer.id,
        kitId: kit.id,
        source: resolved.track.asset,
        layer,
        durationSec: resolved.track.durationSec,
        player,
        currentVolume: 0,
        targetVolume: targetVol,
        seamCrossfadePending: false,
      };
      this.activeSlots.set(layer.id, slot);
      this.watchPlayer(slot, player);
      player.play();

      this.scheduleRamp({
        player,
        layerId: layer.id,
        fromVol: 0,
        toVol: targetVol,
        elapsedMs: 0,
        durationMs: fadeInMs,
        curve: 'in',
        removeOnDone: false,
      });

      return true;
    } catch (err) {
      console.warn('[PadEngine] Error creating player:', err);
      return false;
    }
  }

  private applyPitchRate(player: AudioPlayer, layer: LayerConfig): void {
    try {
      const octFactor = layer.octave === -1 ? 0.5 : layer.octave === 1 ? 2.0 : 1.0;
      const detuneFactor = Math.pow(2, layer.detuneCents / 1200);
      const rate = Math.max(0.25, Math.min(2.0, octFactor * detuneFactor));
      player.shouldCorrectPitch = false;
      player.playbackRate = rate;
    } catch {
      // Ignore if platform temporarily rejects rate before load completes
    }
  }

  private watchPlayer(slot: ActiveLayerSlot, player: AudioPlayer): void {
    const subscription = player.addListener('playbackStatusUpdate', (status) => {
      if (this.activeSlots.get(slot.layerId)?.player !== player) return;

      if (status.playing) {
        const pendingRecovery = this.recoveryTimers.get(player);
        if (pendingRecovery) clearTimeout(pendingRecovery);
        this.recoveryTimers.delete(player);
        this.crossfadeLoopSeam(slot, player, status);
        return;
      }

      if (status.isBuffering || !status.isLoaded || this.recoveryTimers.has(player)) return;

      const recoveryTimer = setTimeout(() => {
        this.recoveryTimers.delete(player);
        const activeSlot = this.activeSlots.get(slot.layerId);
        if (
          activeSlot?.player === player &&
          this.phase !== 'fading-out' &&
          !player.playing
        ) {
          console.warn('[PadEngine] Active pad playback stopped unexpectedly; restarting.');
          player.play();
        }
      }, 250);
      this.recoveryTimers.set(player, recoveryTimer);
    });
    this.statusSubscriptions.set(player, subscription);
  }

  private crossfadeLoopSeam(
    slot: ActiveLayerSlot,
    player: AudioPlayer,
    status: AudioStatus
  ): void {
    const durationSec = status.duration || player.duration || slot.durationSec;
    const rate = Math.max(0.25, player.playbackRate);
    const preloadSec = (PAD_LOOP_PRELOAD_LEAD_MS / 1000) * rate;
    const leadSec = (PAD_LOOP_CROSSFADE_LEAD_MS / 1000) * rate;
    if (!Number.isFinite(durationSec) || durationSec <= preloadSec * 1.5) return;

    const remainingSec = durationSec - status.currentTime;
    if (remainingSec > preloadSec) {
      slot.seamCrossfadePending = false;
      return;
    }

    // Step 1: Preload nextPlayer well ahead of the loop end so ExoPlayer/AVPlayer buffers it
    if (!slot.preloadedNext) {
      try {
        const pre = createAudioPlayer(slot.source, {
          updateInterval: 100,
          keepAudioSessionActive: true,
          preferredForwardBufferDuration: 15,
        });
        pre.loop = true;
        pre.volume = 0;
        this.applyPitchRate(pre, slot.layer);
        slot.preloadedNext = pre;
      } catch (error) {
        console.warn('[PadEngine] Could not preload next pad loop:', error);
        return;
      }
    }

    if (remainingSec > leadSec || slot.seamCrossfadePending) return;

    const nextPlayer = slot.preloadedNext;
    // Wait until preloaded player is ready; if near the very end, let native loop=true wrap cleanly
    if (!nextPlayer.isLoaded) return;

    slot.seamCrossfadePending = true;
    slot.preloadedNext = undefined;

    const previousPlayer = slot.player;
    const previousVolume = slot.currentVolume;
    try {
      previousPlayer.loop = false;
    } catch {
      // ignore
    }

    slot.player = nextPlayer;
    slot.currentVolume = 0;
    slot.seamCrossfadePending = false;
    this.watchPlayer(slot, nextPlayer);
    nextPlayer.play();

    // Start crossfade once nextPlayer is actually outputting audio (or after 120ms max)
    let started = false;
    const beginCrossfade = () => {
      if (started) return;
      started = true;
      sub?.remove();
      clearTimeout(fallbackTimer);

      const fadeMs = Math.max(300, Math.min(PAD_LOOP_CROSSFADE_MS, Math.floor(remainingSec * 850)));
      this.scheduleRamp({
        player: previousPlayer,
        fromVol: previousVolume,
        toVol: 0,
        elapsedMs: 0,
        durationMs: fadeMs,
        curve: 'out',
        removeOnDone: true,
      });
      this.scheduleRamp({
        player: nextPlayer,
        layerId: slot.layerId,
        fromVol: 0,
        toVol: slot.targetVolume,
        elapsedMs: 0,
        durationMs: fadeMs,
        curve: 'in',
        removeOnDone: false,
      });
      this.refreshLockScreenMetadata();
    };

    const sub = nextPlayer.addListener('playbackStatusUpdate', (nextStatus) => {
      if (nextStatus.playing) {
        beginCrossfade();
      }
    });
    const fallbackTimer = setTimeout(beginCrossfade, 120);
    if (nextPlayer.playing) {
      beginCrossfade();
    }
  }

  private syncActiveVolumes(rampMs: number): void {
    const hasSolo = this.layers.some((l) => l.enabled && l.solo);
    for (const layer of this.layers) {
      const slot = this.activeSlots.get(layer.id);
      if (!slot) continue;
      const targetVol = this.computeLayerTargetVolume(layer, hasSolo);
      slot.targetVolume = targetVol;
      this.scheduleRamp({
        player: slot.player,
        layerId: layer.id,
        fromVol: slot.currentVolume,
        toVol: targetVol,
        elapsedMs: 0,
        durationMs: rampMs,
        curve: 'linear',
        removeOnDone: false,
      });
    }
  }

  private scheduleFadeOutAndRemove(player: AudioPlayer, startVol: number, durationMs: number): void {
    // Cancel any existing fade-in ramp targeting this same player
    this.ramps = this.ramps.filter((r) => r.player !== player);
    if (startVol <= 0.002 || durationMs <= 20) {
      this.disposePlayer(player);
      return;
    }
    this.scheduleRamp({
      player,
      fromVol: startVol,
      toVol: 0,
      elapsedMs: 0,
      durationMs,
      curve: 'out',
      removeOnDone: true,
    });
  }

  private scheduleRamp(task: RampTask): void {
    this.ramps = this.ramps.filter((r) => r.player !== task.player);
    this.ramps.push(task);
    this.ensureTickRunning();
  }

  private ensureTickRunning(): void {
    if (this.tickHandle) return;
    this.lastTickMs = Date.now();
    this.tickHandle = setInterval(() => this.onTick(), 30);
  }

  private onTick(): void {
    const now = Date.now();
    const dt = Math.max(10, now - this.lastTickMs);
    this.lastTickMs = now;

    const remaining: RampTask[] = [];
    for (const task of this.ramps) {
      task.elapsedMs += dt;
      const t = Math.min(1, task.elapsedMs / Math.max(1, task.durationMs));
      let vol = task.toVol;

      if (task.curve === 'in') {
        const gain = Math.sin(0.5 * Math.PI * t);
        vol = task.fromVol + (task.toVol - task.fromVol) * gain;
      } else if (task.curve === 'out') {
        const gain = Math.cos(0.5 * Math.PI * t);
        vol = task.toVol + (task.fromVol - task.toVol) * gain;
      } else {
        vol = task.fromVol + (task.toVol - task.fromVol) * t;
      }

      vol = Math.max(0, Math.min(1, vol));
      try {
        task.player.volume = vol;
      } catch {
        // Player may already be disposed
      }

      if (task.layerId) {
        const slot = this.activeSlots.get(task.layerId);
        if (slot && slot.player === task.player) {
          slot.currentVolume = vol;
        }
      }

      if (t >= 1) {
        if (task.removeOnDone) {
          this.disposePlayer(task.player);
        }
      } else {
        remaining.push(task);
      }
    }

    this.ramps = remaining;

    if (this.ramps.length === 0) {
      if (this.tickHandle) {
        clearInterval(this.tickHandle);
        this.tickHandle = null;
      }
      if (this.phase === 'fading-out' && this.activeSlots.size === 0) {
        this.phase = 'stopped';
        this.currentNote = null;
        this.emitSnapshot();
      } else if ((this.phase === 'fading-in' || this.phase === 'crossfading') && this.activeSlots.size > 0) {
        this.phase = 'playing';
        this.emitSnapshot();
      }
    }
  }

  private clearRampsAndTick(): void {
    for (const r of this.ramps) {
      if (r.removeOnDone) {
        this.disposePlayer(r.player);
      }
    }
    this.ramps = [];
    if (this.tickHandle) {
      clearInterval(this.tickHandle);
      this.tickHandle = null;
    }
  }

  private disposePlayer(player: AudioPlayer): void {
    const recoveryTimer = this.recoveryTimers.get(player);
    if (recoveryTimer) clearTimeout(recoveryTimer);
    this.recoveryTimers.delete(player);
    this.statusSubscriptions.get(player)?.remove();
    this.statusSubscriptions.delete(player);
    try {
      player.clearLockScreenControls();
    } catch {
      // ignore
    }
    try {
      player.pause();
    } catch {
      // ignore
    }
    try {
      player.remove();
    } catch {
      // ignore
    }
  }

  private refreshLockScreenMetadata(): void {
    const firstSlot = this.activeSlots.values().next().value as ActiveLayerSlot | undefined;
    if (!firstSlot) return;

    const shouldShow = this.envelope.lockScreenControls && !this.envelope.mixWithOthers;
    try {
      if (!shouldShow || !this.currentNote) {
        firstSlot.player.clearLockScreenControls();
        return;
      }
      const keyLabel = formatNoteLabel(this.currentNote, this.notation, this.currentQuality);
      const activeKitNames = Array.from(this.activeSlots.values())
        .map((s) => this.kitsById.get(s.kitId)?.name ?? s.kitId)
        .join(' + ');
      firstSlot.player.setActiveForLockScreen(
        true,
        {
          title: `Pad em ${keyLabel}`,
          artist: activeKitNames || 'Lumina Pads',
          albumTitle: 'Continuous Worship Pads',
        },
        {
          showSeekForward: false,
          showSeekBackward: false,
        }
      );
    } catch {
      // Lock screen control is optional across platforms/Expo Go
    }
  }

  private emitSnapshot(): void {
    this.onSnapshot?.(this.getSnapshot());
  }
}
