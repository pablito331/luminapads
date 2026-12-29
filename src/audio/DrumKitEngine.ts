/**
 * DrumKitEngine — loads a .kit.json drum kit (audio OGG base64) and plays
 * individual pieces on demand for the loop sequencer.
 *
 * Lifecycle:
 *   const engine = new DrumKitEngine();
 *   await engine.load(catalogEntry);   // writes OGGs to cache, creates players
 *   engine.trigger('kick', 0.9);
 *   engine.dispose();
 */

import { createAudioPlayer, type AudioPlayer, type AudioSource } from 'expo-audio';
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import type { DrumKitCatalogEntry, KitPieceRaw } from '../data/drumKitPackages';
import type { DrumVoiceName } from '../types/audio';
export type { DrumVoiceName } from '../types/audio';

/**
 * Map from LoopEngine / pacote voice names → kit piece names.
 * When a voice has no match in the loaded kit we fall back to the nearest
 * available piece in the selected kit (or silence).
 */
const VOICE_TO_PIECE: Record<DrumVoiceName, string[]> = {
  kick: ['kick'],
  snare: ['snare', 'snare-electric'],
  rim: ['rim', 'snare'],
  shaker: ['shaker', 'hihat'],
  tamb: ['pandeiro', 'shaker', 'hihat', 'hihat-open', 'ride'],
  tom_hi: ['tom-high', 'tom-low'],
  tom_lo: ['tom-low', 'tom-high'],
  crash: ['crash', 'ride'],
  clap: ['clap', 'snare', 'rim'],
  hihat: ['hihat', 'hihat-pedal', 'shaker'],
  'hihat-open': ['hihat-open', 'hihat', 'ride'],
  ride: ['ride', 'ride-bell', 'crash', 'hihat-open'],
  pandeiro: ['pandeiro', 'shaker', 'hihat', 'hihat-open', 'ride'],
  'tom-high': ['tom-high', 'tom-low'],
  'tom-low': ['tom-low', 'tom-high'],
};

const KIT_PIECE_GAIN: Record<string, Record<string, number>> = {
  bigmono: { 'hihat-open': 0.55 },
};
const POLYPHONY_PER_SAMPLE = 4;
const SAME_SAMPLE_RETRIGGER_GUARD_MS = 2;

function getPoolKey(sample: KitPieceRaw, midiNote?: number): string {
  const sourceName = sample.sourceName?.toLowerCase() ?? '';
  if (sample.piece === 'snare') {
    if (sourceName.includes('rimshot') || sourceName.includes('side stick') || midiNote === 37) {
      return 'rim';
    }
    if (sourceName.includes('electric snare') || midiNote === 40) return 'snare-electric';
  }
  if (sample.piece === 'hihat' && (sourceName.includes('pedal') || midiNote === 44)) {
    return 'hihat-pedal';
  }
  if (sample.piece === 'ride' && (sourceName.includes('bell') || midiNote === 53)) {
    return 'ride-bell';
  }
  if (
    (sample.piece === 'tom-low' || sample.piece === 'tom-high') &&
    (sourceName.includes('high') ||
      sourceName.includes('hi-mid') ||
      midiNote === 43 ||
      midiNote === 48 ||
      midiNote === 50)
  ) {
    return 'tom-high';
  }
  return sample.piece;
}

class PiecePool {
  private players: AudioPlayer[] = [];
  private triggerVersions: number[] = [];
  private readyAtZero: boolean[] = [];
  private rewinding: boolean[] = [];
  private subscriptions: { remove: () => void }[] = [];
  private cursor = 0;
  private lastTriggerAtMs = Number.NEGATIVE_INFINITY;

  constructor(players: AudioPlayer[]) {
    this.players = players;
    this.triggerVersions = players.map(() => 0);
    this.readyAtZero = players.map(() => true);
    this.rewinding = players.map(() => false);
    this.subscriptions = players.map((p, idx) =>
      p.addListener('playbackStatusUpdate', (status) => {
        if (status.didJustFinish && !this.rewinding[idx]) {
          this.parkAtZero(idx);
        }
      })
    );
  }

  private parkAtZero(idx: number): void {
    const p = this.players[idx];
    if (!p) return;
    this.rewinding[idx] = true;
    this.readyAtZero[idx] = false;
    const version = this.triggerVersions[idx];
    try {
      p.pause();
      p.seekTo(0)
        .then(() => {
          this.rewinding[idx] = false;
          if (this.triggerVersions[idx] === version) {
            this.readyAtZero[idx] = true;
          }
        })
        .catch(() => {
          this.rewinding[idx] = false;
          this.readyAtZero[idx] = false;
        });
    } catch {
      this.rewinding[idx] = false;
      this.readyAtZero[idx] = false;
    }
  }

  public trigger(volume: number): void {
    if (volume <= 0.01 || this.players.length === 0) return;
    const now = performance.now();
    if (now - this.lastTriggerAtMs < SAME_SAMPLE_RETRIGGER_GUARD_MS) return;
    this.lastTriggerAtMs = now;

    // Prefer an idle voice already parked at 0.000s so play() fires with zero seek latency!
    let chosenIdx = -1;
    for (let offset = 0; offset < this.players.length; offset++) {
      const cand = (this.cursor + offset) % this.players.length;
      if (this.readyAtZero[cand] && !this.rewinding[cand]) {
        chosenIdx = cand;
        break;
      }
    }

    if (chosenIdx >= 0) {
      const p = this.players[chosenIdx];
      this.cursor = (chosenIdx + 1) % this.players.length;
      this.triggerVersions[chosenIdx] += 1;
      this.readyAtZero[chosenIdx] = false;
      try {
        p.volume = Math.max(0, Math.min(1, volume));
        p.play();
      } catch {
        // ignore rapid trigger
      }
      return;
    }

    // Fallback when all voices are mid-playback or still rewinding
    const index = this.cursor % this.players.length;
    const p = this.players[index];
    this.cursor = (index + 1) % this.players.length;
    const version = ++this.triggerVersions[index];
    this.readyAtZero[index] = false;
    this.rewinding[index] = true;
    try {
      p.volume = Math.max(0, Math.min(1, volume));
      p.pause();
      p.seekTo(0)
        .then(() => {
          this.rewinding[index] = false;
          if (this.triggerVersions[index] === version) p.play();
        })
        .catch(() => {
          this.rewinding[index] = false;
          if (this.triggerVersions[index] !== version) return;
          try {
            p.play();
          } catch {
            /* ignore */
          }
        });
    } catch {
      this.rewinding[index] = false;
    }
  }

  public choke(): void {
    for (let index = 0; index < this.players.length; index += 1) {
      this.triggerVersions[index] += 1;
      this.parkAtZero(index);
    }
  }

  public dispose(): void {
    for (const sub of this.subscriptions) {
      try {
        sub.remove();
      } catch {
        /* ignore */
      }
    }
    this.subscriptions = [];
    for (const p of this.players) {
      try {
        p.pause();
        p.remove();
      } catch {
        /* ignore */
      }
    }
    this.players = [];
    this.triggerVersions = [];
    this.readyAtZero = [];
    this.rewinding = [];
  }
}

export class DrumKitEngine {
  private pools = new Map<string, PiecePool>();   // key = piece name (e.g. 'kick')
  private loaded = false;
  private lastHihatStepTag: number | null = null;
  private lastOpenHihatStepTag: number | null = null;
  public kitId: string | null = null;

  /** Load a kit. Writes audio files to cache dir and creates AudioPlayers. */
  public async load(entry: DrumKitCatalogEntry): Promise<void> {
    this.dispose();
    this.kitId = entry.id;

    const cacheDir = Platform.OS === 'web' ? null : new Directory(Paths.cache, 'drum_kits', entry.id);
    cacheDir?.create({ intermediates: true, idempotent: true });

    const midiNoteBySourceName = new Map<string, number>();
    for (const instrument of entry.raw.meta?.instruments ?? []) {
      if (instrument.name) {
        midiNoteBySourceName.set(instrument.name.trim().toLowerCase(), instrument.note);
      }
    }

    // Keep distinct articulations in separate pools instead of alternating them.
    const grouped = new Map<string, KitPieceRaw[]>();
    for (const piece of entry.raw.pieces) {
      if (!piece.audio?.dataBase64) continue;
      const sourceName = piece.sourceName?.trim().toLowerCase() ?? '';
      const poolKey = getPoolKey(piece, midiNoteBySourceName.get(sourceName));
      const list = grouped.get(poolKey) ?? [];
      list.push(piece);
      grouped.set(poolKey, list);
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

        let source: AudioSource;
        if (Platform.OS === 'web') {
          source = {
            uri: `data:${sample.audio.mimeType || `audio/${ext}`};base64,${sample.audio.dataBase64}`,
          };
        } else {
          if (!cacheDir) throw new Error('Audio cache directory is unavailable.');
          const file = new File(cacheDir, `${pieceName}_${i}.${ext}`);
          if (!file.exists) {
            file.create();
            await file.write(sample.audio.dataBase64, { encoding: 'base64' });
          }
          source = { uri: file.uri };
        }

        for (let voice = 0; voice < POLYPHONY_PER_SAMPLE; voice += 1) {
          try {
            const player = createAudioPlayer(
              source,
              { updateInterval: 1000, keepAudioSessionActive: true }
            );
            player.loop = false;
            players.push(player);
          } catch (error) {
            console.warn(`[DrumKitEngine] Could not create a player for "${pieceName}".`, error);
          }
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
  public trigger(voice: DrumVoiceName, volume: number, stepTag?: number): boolean {
    if (!this.loaded) return false;
    if (voice === 'hihat') {
      if (stepTag === undefined || this.lastOpenHihatStepTag !== stepTag) {
        this.pools.get('hihat-open')?.choke();
      }
      if (stepTag !== undefined) this.lastHihatStepTag = stepTag;
    }
    if (voice === 'hihat-open') {
      if (stepTag === undefined || this.lastHihatStepTag !== stepTag) {
        this.pools.get('hihat')?.choke();
      }
      if (stepTag !== undefined) this.lastOpenHihatStepTag = stepTag;
    }
    const candidates = VOICE_TO_PIECE[voice];
    for (const piece of candidates) {
      const pool = this.pools.get(piece);
      if (pool) {
        pool.trigger(volume * (KIT_PIECE_GAIN[this.kitId ?? '']?.[piece] ?? 1));
        return true;
      }
    }
    return false; // no matching piece in the selected kit
  }

  public dispose(): void {
    for (const pool of this.pools.values()) {
      pool.dispose();
    }
    this.pools.clear();
    this.loaded = false;
    this.lastHihatStepTag = null;
    this.lastOpenHihatStepTag = null;
    this.kitId = null;
  }
}
