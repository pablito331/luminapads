import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import type { AudioClipItem } from '../types/audio';

interface ActiveClipEntry {
  clip: AudioClipItem;
  player: AudioPlayer;
  preloadedNext?: AudioPlayer;
  sub?: { remove: () => void };
  fadeTimer?: ReturnType<typeof setInterval>;
  handoffPending: boolean;
}

const CLIP_PRELOAD_LEAD_SEC = 1.6;
const CLIP_CROSSFADE_LEAD_SEC = 0.25;
const CLIP_CROSSFADE_MS = 180;

export class ClipEngine {
  private entries = new Map<string, ActiveClipEntry>();
  private onActiveChange?: (activeIds: string[]) => void;

  constructor(onActiveChange?: (activeIds: string[]) => void) {
    this.onActiveChange = onActiveChange;
  }

  public trigger(clip: AudioClipItem): void {
    const existing = this.entries.get(clip.id);
    if (existing) {
      this.stop(clip.id);
      return;
    }

    try {
      const player = createAudioPlayer(
        { uri: clip.uri },
        { updateInterval: clip.loop ? 60 : 200, keepAudioSessionActive: true }
      );
      player.loop = clip.loop;
      player.volume = Math.max(0, Math.min(1, clip.volume));

      const entry: ActiveClipEntry = {
        clip,
        player,
        handoffPending: false,
      };
      this.entries.set(clip.id, entry);
      this.attachWatcher(entry, player);
      this.emit();
      player.play();
    } catch (err) {
      console.warn('[ClipEngine] Failed to trigger clip:', err);
      this.entries.delete(clip.id);
      this.emit();
    }
  }

  private attachWatcher(entry: ActiveClipEntry, player: AudioPlayer): void {
    entry.sub?.remove();
    entry.sub = player.addListener('playbackStatusUpdate', (status) => {
      const current = this.entries.get(entry.clip.id);
      if (!current || current.player !== player) return;

      if (!current.clip.loop) {
        if (status.didJustFinish) {
          this.stop(current.clip.id);
        }
        return;
      }

      const duration = status.duration || player.duration;
      if (!Number.isFinite(duration) || duration <= CLIP_PRELOAD_LEAD_SEC * 1.4) return;
      const remaining = duration - status.currentTime;

      if (remaining <= CLIP_PRELOAD_LEAD_SEC && !current.preloadedNext) {
        try {
          const pre = createAudioPlayer(
            { uri: current.clip.uri },
            { updateInterval: 60, keepAudioSessionActive: true }
          );
          pre.loop = true;
          pre.volume = 0;
          current.preloadedNext = pre;
        } catch {
          // Native loop=true fallback remains active
        }
      }

      if (
        remaining <= CLIP_CROSSFADE_LEAD_SEC &&
        !current.handoffPending &&
        current.preloadedNext?.isLoaded
      ) {
        this.handoffLoop(current, player, current.preloadedNext);
      }
    });
  }

  private handoffLoop(
    entry: ActiveClipEntry,
    oldPlayer: AudioPlayer,
    nextPlayer: AudioPlayer
  ): void {
    entry.handoffPending = true;
    entry.preloadedNext = undefined;
    try {
      oldPlayer.loop = false;
    } catch {
      // ignore
    }

    entry.player = nextPlayer;
    entry.handoffPending = false;
    this.attachWatcher(entry, nextPlayer);
    nextPlayer.play();

    const targetVol = Math.max(0, Math.min(1, entry.clip.volume));
    const startVol = targetVol;
    const steps = 6;
    let step = 0;
    if (entry.fadeTimer) clearInterval(entry.fadeTimer);
    entry.fadeTimer = setInterval(() => {
      step += 1;
      const t = Math.min(1, step / steps);
      try {
        oldPlayer.volume = startVol * Math.cos(0.5 * Math.PI * t);
        nextPlayer.volume = targetVol * Math.sin(0.5 * Math.PI * t);
      } catch {
        // ignore
      }
      if (t >= 1) {
        if (entry.fadeTimer) {
          clearInterval(entry.fadeTimer);
          entry.fadeTimer = undefined;
        }
        try {
          oldPlayer.pause();
          oldPlayer.remove();
        } catch {
          // ignore
        }
      }
    }, Math.max(15, Math.round(CLIP_CROSSFADE_MS / steps)));
  }

  public setVolume(id: string, volume: number): void {
    const entry = this.entries.get(id);
    if (!entry) return;
    entry.clip = { ...entry.clip, volume };
    try {
      entry.player.volume = Math.max(0, Math.min(1, volume));
    } catch {
      // ignore
    }
  }

  public stop(id: string): void {
    const entry = this.entries.get(id);
    if (!entry) return;
    this.entries.delete(id);
    entry.sub?.remove();
    if (entry.fadeTimer) clearInterval(entry.fadeTimer);
    for (const p of [entry.player, entry.preloadedNext]) {
      if (!p) continue;
      try {
        p.pause();
        p.remove();
      } catch {
        // ignore
      }
    }
    this.emit();
  }

  public stopAll(): void {
    for (const id of Array.from(this.entries.keys())) {
      this.stop(id);
    }
  }

  private emit(): void {
    this.onActiveChange?.(Array.from(this.entries.keys()));
  }
}
