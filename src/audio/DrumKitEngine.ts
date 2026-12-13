/**
 * DrumKitEngine — loads a .kit.json drum kit (audio OGG base64) and plays
 * individual pieces on demand, acting as a drop-in replacement for the
 * built-in WAV pools inside LoopEngine.
 *
 * Lifecycle:
 *   const engine = new DrumKitEngine();
 *   await engine.load(catalogEntry);   // writes OGGs to cache, creates players
 *   engine.trigger('kick', 0.9);
 *   engine.dispose();
 */

import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { Directory, File, Paths } from 'expo-file-system';
import type { DrumKitCatalogEntry, KitPieceRaw } from '../data/drumKitPackages';

/** Drum voice names that come from the loop packages / LoopEngine */
export type DrumVoiceName =
  | 'kick'
  | 'snare'
  | 'rim'
  | 'shaker'
  | 'tamb'
  | 'tom_hi'
  | 'tom_lo'
  | 'crash';

/**
 * Map from LoopEngine / pacote voice names → kit piece names.
 * When a voice has no match in the loaded kit we fall back to the nearest
 * available piece (or silence).
 */
const VOICE_TO_PIECE: Record<DrumVoiceName, string[]> = {
  kick:    ['kick'],
  snare:   ['snare'],
  rim:     ['rim', 'snare'],          // rim → try rim, fallback snare
  shaker:  ['shaker', 'hihat'],       // shaker → try shaker, fallback hi-hat
  tamb:    ['hihat-open', 'hihat'],   // tamborim → open hi-hat
  tom_hi:  ['tom-high', 'tom-low'],
  tom_lo:  ['tom-low', 'tom-high'],
  crash:   ['crash', 'ride'],
};

class PiecePool {
  private players: AudioPlayer[] = [];
  private cursor = 0;

  constructor(players: AudioPlayer[]) {
    this.players = players;
  }

  public trigger(volume: number): void {
    if (volume <= 0.01 || this.players.length === 0) return;
    const p = this.players[this.cursor % this.players.length];
    this.cursor += 1;
    try {
      p.volume = Math.max(0, Math.min(1, volume));
      p.seekTo(0)
        .then(() => p.play())
        .catch(() => {
          try { p.play(); } catch { /* ignore */ }
        });
    } catch { /* ignore rapid trigger */ }
  }

  public dispose(): void {
    for (const p of this.players) {
      try { p.pause(); p.remove(); } catch { /* ignore */ }
    }
    this.players = [];
  }
}

export class DrumKitEngine {
  private pools = new Map<string, PiecePool>();   // key = piece name (e.g. 'kick')
  private loaded = false;
  public kitId: string | null = null;

  /** Load a kit. Writes audio files to cache dir and creates AudioPlayers. */
  public async load(entry: DrumKitCatalogEntry): Promise<void> {
    this.dispose();
    this.kitId = entry.id;

    const dir = new Directory(Paths.cache, 'drum_kits', entry.id);
    dir.create({ intermediates: true, idempotent: true });

    // Group pieces by piece name — multiple samples per voice (e.g. two snares)
    const grouped = new Map<string, KitPieceRaw[]>();
    for (const piece of entry.raw.pieces) {
      if (!piece.audio?.dataBase64) continue;
      const list = grouped.get(piece.piece) ?? [];
      list.push(piece);
      grouped.set(piece.piece, list);
    }

    // Write each sample to cache and create players
    for (const [pieceName, samples] of grouped) {
      const players: AudioPlayer[] = [];

      for (let i = 0; i < samples.length; i++) {
        const sample = samples[i];
        if (!sample.audio) continue;

        const ext = sample.audio.mimeType === 'audio/ogg' ? 'ogg'
                  : sample.audio.mimeType === 'audio/wav' ? 'wav'
                  : sample.audio.mimeType === 'audio/mp3' || sample.audio.mimeType === 'audio/mpeg' ? 'mp3'
                  : 'ogg';

        const file = new File(dir, `${pieceName}_${i}.${ext}`);
        if (!file.exists) {
          file.create();
          await file.write(sample.audio.dataBase64, { encoding: 'base64' });
        }

        try {
          const player = createAudioPlayer(
            { uri: file.uri },
            { updateInterval: 1000, keepAudioSessionActive: true }
          );
          player.loop = false;
          players.push(player);
        } catch {
          // skip if player creation fails
        }
      }

      if (players.length > 0) {
        this.pools.set(pieceName, new PiecePool(players));
      }
    }

    this.loaded = true;
  }

  public isLoaded(): boolean {
    return this.loaded;
  }

  /**
   * Trigger a drum voice. Resolves the voice name through VOICE_TO_PIECE
   * to find the best matching piece in the loaded kit.
   */
  public trigger(voice: DrumVoiceName, volume: number): boolean {
    if (!this.loaded) return false;
    const candidates = VOICE_TO_PIECE[voice] ?? [voice as string];
    for (const piece of candidates) {
      const pool = this.pools.get(piece);
      if (pool) {
        pool.trigger(volume);
        return true;
      }
    }
    return false; // no match — caller should use fallback WAV
  }

  public dispose(): void {
    for (const pool of this.pools.values()) {
      pool.dispose();
    }
    this.pools.clear();
    this.loaded = false;
    this.kitId = null;
  }
}
