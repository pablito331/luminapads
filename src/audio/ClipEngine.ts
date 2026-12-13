import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import type { AudioClipItem } from '../types/audio';

export class ClipEngine {
  private players = new Map<string, AudioPlayer>();
  private onActiveChange?: (activeIds: string[]) => void;

  constructor(onActiveChange?: (activeIds: string[]) => void) {
    this.onActiveChange = onActiveChange;
  }

  public trigger(clip: AudioClipItem): void {
    // If already playing, toggle off
    const existing = this.players.get(clip.id);
    if (existing) {
      this.stop(clip.id);
      return;
    }

    try {
      const player = createAudioPlayer({ uri: clip.uri }, { updateInterval: 250, keepAudioSessionActive: true });
      player.loop = clip.loop;
      player.volume = Math.max(0, Math.min(1, clip.volume));
      this.players.set(clip.id, player);
      this.emit();

      if (!clip.loop) {
        player.addListener('playbackStatusUpdate', (status) => {
          if (status.didJustFinish) {
            this.stop(clip.id);
          }
        });
      }
      player.play();
    } catch (err) {
      console.warn('[ClipEngine] Failed to trigger clip:', err);
      this.players.delete(clip.id);
      this.emit();
    }
  }

  public setVolume(id: string, volume: number): void {
    const p = this.players.get(id);
    if (p) {
      try {
        p.volume = Math.max(0, Math.min(1, volume));
      } catch {
        // ignore
      }
    }
  }

  public stop(id: string): void {
    const p = this.players.get(id);
    if (!p) return;
    this.players.delete(id);
    try {
      p.pause();
      p.remove();
    } catch {
      // ignore
    }
    this.emit();
  }

  public stopAll(): void {
    for (const id of Array.from(this.players.keys())) {
      this.stop(id);
    }
  }

  private emit(): void {
    this.onActiveChange?.(Array.from(this.players.keys()));
  }
}
