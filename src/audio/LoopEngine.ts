import { createAudioPlayer, type AudioPlayer, type AudioSource } from 'expo-audio';
import type {
  ArrangerSectionId,
  ArrangerState,
  DrumKitId,
  DrumVoiceName,
  GroovePatternId,
  ImportedMidiPattern,
  LoopSettings,
  SequencerConfig,
  TimeSignatureId,
} from '../types/audio';
import type { LoopPackage, LoopPackageSection } from '../data/loopPackages';
import { getLoopPackage } from '../data/loopPackages';
import type { DrumKitEngine } from './DrumKitEngine';

const CLICK_ASSETS = {
  accent: require('../../assets/click/click_accent.wav') as AudioSource,
  beat: require('../../assets/click/click_beat.wav') as AudioSource,
  sub: require('../../assets/click/click_sub.wav') as AudioSource,
  kick: require('../../assets/click/kick.wav') as AudioSource,
  rim: require('../../assets/click/rim.wav') as AudioSource,
  shaker: require('../../assets/click/shaker.wav') as AudioSource,
  tamb: require('../../assets/click/tamb.wav') as AudioSource,
  snare: require('../../assets/click/snare.wav') as AudioSource,
  tom_hi: require('../../assets/click/tom_hi.wav') as AudioSource,
  tom_lo: require('../../assets/click/tom_lo.wav') as AudioSource,
  crash: require('../../assets/click/crash.wav') as AudioSource,
};

type VoiceKey = keyof typeof CLICK_ASSETS;

class VoicePool {
  private players: AudioPlayer[] = [];
  private cursor = 0;

  constructor(source: AudioSource, size = 2) {
    for (let i = 0; i < size; i++) {
      const p = createAudioPlayer(source, { updateInterval: 1000, keepAudioSessionActive: true });
      p.loop = false;
      this.players.push(p);
    }
  }

  public trigger(volume: number): void {
    if (volume <= 0.01 || this.players.length === 0) return;
    const p = this.players[this.cursor % this.players.length];
    this.cursor += 1;
    try {
      p.volume = Math.max(0, Math.min(1, volume));
      p.seekTo(0)
        .then(() => {
          p.play();
        })
        .catch(() => {
          try {
            p.play();
          } catch {
            // ignore
          }
        });
    } catch {
      // ignore rapid trigger errors
    }
  }

  public dispose(): void {
    for (const p of this.players) {
      try {
        p.pause();
        p.remove();
      } catch {
        // ignore
      }
    }
    this.players = [];
  }
}

export interface BeatTickInfo {
  beatIndex: number;
  beatsPerBar: number;
  subStep: number;
  barCount: number;
}

export function getBeatsPerBar(ts: TimeSignatureId): number {
  switch (ts) {
    case '2/4':
      return 2;
    case '3/4':
      return 3;
    case '6/8':
      return 6;
    case '4/4':
    default:
      return 4;
  }
}

export class LoopEngine {
  private pools = new Map<VoiceKey, VoicePool>();
  private running = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private stepIndex16 = 0;
  private nextStepAtMs = 0;

  private settings: LoopSettings;
  private sequencer: SequencerConfig;
  private onBeat?: (info: BeatTickInfo) => void;
  private onArrangerChange?: (state: ArrangerState) => void;
  private onEndFinished?: (section: ArrangerSectionId) => void;

  private currentSection: ArrangerSectionId = 'mainA';
  private queuedSection: ArrangerSectionId | null = null;
  private currentStepIndex: number | null = null;
  private barInSection = 1;
  private targetBars = 0;
  private stopAfterCurrent = false;
  private lastMainSection: 'mainA' | 'mainB' = 'mainA';
  private crashOnBarStart = false;

  /** Active loop package — overrides built-in grooves when set. */
  private activePackage: LoopPackage | null = null;

  /** External drum kit engine — when set, its sounds replace the built-in WAVs. */
  private drumKitEngine: DrumKitEngine | null = null;

  constructor(
    initialSettings: LoopSettings,
    initialSequencer: SequencerConfig,
    callbacks?: {
      onBeat?: (info: BeatTickInfo) => void;
      onArrangerChange?: (state: ArrangerState) => void;
      onEndFinished?: (section: ArrangerSectionId) => void;
    }
  ) {
    this.settings = initialSettings;
    this.sequencer = initialSequencer;
    this.onBeat = callbacks?.onBeat;
    this.onArrangerChange = callbacks?.onArrangerChange;
    this.onEndFinished = callbacks?.onEndFinished;
  }

  private ensurePools(): void {
    if (this.pools.size > 0) return;
    (Object.keys(CLICK_ASSETS) as VoiceKey[]).forEach((key) => {
      const poolSize = key === 'shaker' || key === 'sub' || key === 'snare' ? 3 : 2;
      this.pools.set(key, new VoicePool(CLICK_ASSETS[key], poolSize));
    });
  }

  public updateSettings(next: LoopSettings): void {
    this.settings = next;
  }

  public updateSequencer(next: SequencerConfig): void {
    this.sequencer = next;
    // Sync the active package whenever the config changes
    this.activePackage = getLoopPackage(next.activeLoopPackageId);
  }

  public isRunning(): boolean {
    return this.running;
  }

  public getArrangerState(): ArrangerState {
    return {
      isRunning: this.running,
      currentSection: this.currentSection,
      queuedSection: this.queuedSection,
      currentStepIndex: this.currentStepIndex,
      barInSection: this.barInSection,
      targetBars: this.targetBars,
    };
  }

  public startSequence(): void {
    this.ensurePools();
    const steps = this.sequencer.steps;
    if (steps.length > 0) {
      const first = steps[0];
      this.currentStepIndex = 0;
      this.currentSection = first.section;
      this.stopAfterCurrent = Boolean(first.stopAfter) || first.section === 'end';
      this.targetBars =
        first.section === 'end' || first.stopAfter ? Math.max(1, first.bars || 1) : first.bars;
      if (first.section === 'mainA' || first.section === 'mainB') {
        this.lastMainSection = first.section;
      }
    } else {
      this.currentStepIndex = null;
      this.currentSection = 'mainA';
      this.targetBars = 0;
      this.stopAfterCurrent = false;
      this.lastMainSection = 'mainA';
    }
    this.queuedSection = null;
    this.barInSection = 1;
    this.crashOnBarStart = this.currentSection !== 'intro';
    this.beginClock();
  }

  public triggerSection(section: ArrangerSectionId): void {
    this.ensurePools();

    if (!this.running) {
      this.currentSection = section;
      this.queuedSection = null;
      this.barInSection = 1;
      this.stopAfterCurrent = section === 'end';

      if (section === 'intro') {
        const introIdx = this.sequencer.steps.findIndex((s) => s.section === 'intro');
        if (introIdx >= 0) {
          this.currentStepIndex = introIdx;
          this.targetBars = Math.max(1, this.sequencer.steps[introIdx].bars || 1);
          this.stopAfterCurrent = Boolean(this.sequencer.steps[introIdx].stopAfter);
        } else {
          this.currentStepIndex = null;
          this.targetBars = 1;
        }
        this.crashOnBarStart = false;
      } else if (section === 'fill') {
        this.currentStepIndex = null;
        this.targetBars = 1;
        this.queuedSection = this.resolveFillTarget();
        this.crashOnBarStart = false;
      } else if (section === 'end') {
        this.currentStepIndex = null;
        this.targetBars = 1;
        this.crashOnBarStart = false;
      } else {
        this.lastMainSection = section;
        const matchIdx = this.sequencer.steps.findIndex((s) => s.section === section);
        this.currentStepIndex = matchIdx >= 0 ? matchIdx : null;
        this.targetBars = 0;
        this.crashOnBarStart = true;
      }

      this.beginClock();
      return;
    }

    const beatsPerBar = getBeatsPerBar(this.settings.timeSignature);
    const total16 = beatsPerBar * 4;
    const subInBar = this.stepIndex16 % total16;
    const nearBarEnd = subInBar >= total16 - 4;

    if (section === 'fill') {
      const targetMain = this.resolveFillTarget();
      this.stopAfterCurrent = false;
      if (this.currentSection === 'fill') {
        this.queuedSection = targetMain;
      } else if (!nearBarEnd) {
        this.currentSection = 'fill';
        this.currentStepIndex = null;
        this.barInSection = 1;
        this.targetBars = 1;
        this.queuedSection = targetMain;
      } else {
        this.queuedSection = 'fill';
      }
      this.emitArranger();
      return;
    }

    if (section === 'end') {
      this.stopAfterCurrent = true;
      if (!nearBarEnd && this.currentSection !== 'end') {
        this.currentSection = 'end';
        this.currentStepIndex = null;
        this.barInSection = 1;
        this.targetBars = 1;
        this.queuedSection = null;
      } else {
        this.queuedSection = 'end';
      }
      this.emitArranger();
      return;
    }

    if (this.currentSection === section && this.queuedSection === null) {
      return;
    }

    this.stopAfterCurrent = false;
    if (this.currentSection === 'intro' || this.currentSection === 'fill') {
      this.queuedSection = section;
      if (section === 'mainA' || section === 'mainB') {
        this.lastMainSection = section;
      }
      this.emitArranger();
      return;
    }

    this.queuedSection = section;
    this.emitArranger();
  }

  public advanceSequenceStep(): void {
    if (!this.running) {
      this.startSequence();
      return;
    }
    const steps = this.sequencer.steps;
    if (steps.length === 0) return;
    const nextIdx =
      this.currentStepIndex === null ? 0 : Math.min(steps.length - 1, this.currentStepIndex + 1);
    const nextStep = steps[nextIdx];
    if (!nextStep) return;

    if (nextStep.section === 'fill') {
      this.currentStepIndex = nextIdx;
      this.currentSection = 'fill';
      this.barInSection = 1;
      this.targetBars = Math.max(1, nextStep.bars || 1);
      this.stopAfterCurrent = Boolean(nextStep.stopAfter);
      this.queuedSection = nextStep.stopAfter
        ? null
        : steps[nextIdx + 1]?.section ?? this.resolveFillTarget();
      this.emitArranger();
      return;
    }

    this.queuedSection = nextStep.section;
    this.currentStepIndex = nextIdx;
    this.emitArranger();
  }

  public stop(): void {
    this.running = false;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.queuedSection = null;
    this.barInSection = 1;
    this.stopAfterCurrent = false;
    this.emitArranger();
  }

  /** Set (or clear) the active loop package. Takes effect on the next tick. */
  public setLoopPackage(pkg: LoopPackage | null): void {
    this.activePackage = pkg;
  }

  /**
   * Set (or clear) an external DrumKitEngine.
   * When set, its samples are used for all drum voices instead of the built-in WAVs.
   */
  public setDrumKitEngine(engine: DrumKitEngine | null): void {
    this.drumKitEngine = engine;
  }

  public dispose(): void {
    this.stop();
    for (const pool of this.pools.values()) {
      pool.dispose();
    }
    this.pools.clear();
  }

  private beginClock(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.running = true;
    this.stepIndex16 = 0;
    this.nextStepAtMs = Date.now();
    this.emitArranger();
    this.scheduleNextTick();
  }

  private resolveFillTarget(): 'mainA' | 'mainB' {
    switch (this.sequencer.fillTarget) {
      case 'mainA':
        return 'mainA';
      case 'mainB':
        return 'mainB';
      case 'stay':
        return this.lastMainSection;
      case 'alternate':
      default:
        return this.lastMainSection === 'mainA' ? 'mainB' : 'mainA';
    }
  }

  private getStep16IntervalMs(): number {
    const beatMs = 60000 / Math.max(40, Math.min(220, this.settings.bpm));
    return beatMs / 4; // 16th-note resolution (supports imported .mid grooves!)
  }

  private scheduleNextTick(): void {
    if (!this.running) return;
    const now = Date.now();
    if (now - this.nextStepAtMs > 250) {
      this.nextStepAtMs = now;
    }

    const shouldContinue = this.fireStep16(this.stepIndex16);
    if (!shouldContinue) {
      const endedSection = this.currentSection;
      this.stop();
      this.onEndFinished?.(endedSection);
      return;
    }

    this.stepIndex16 += 1;
    this.nextStepAtMs += this.getStep16IntervalMs();
    const delay = Math.max(6, this.nextStepAtMs - Date.now());
    this.timer = setTimeout(() => this.scheduleNextTick(), delay);
  }

  private fireStep16(step16: number): boolean {
    const beatsPerBar = getBeatsPerBar(this.settings.timeSignature);
    const total16InBar = beatsPerBar * 4;
    const step16InBar = step16 % total16InBar;
    const beatIndex = Math.floor(step16InBar / 4);
    const sub16 = step16InBar % 4; // 0 = beat, 2 = 8th upbeat
    const barCount = Math.floor(step16 / total16InBar);

    if (step16 > 0 && step16InBar === 0) {
      const outcome = this.handleBarBoundary();
      if (outcome === 'stop') {
        const gv = this.settings.grooveVolume;
        if (gv > 0.01 && this.settings.groove !== 'click-only') {
          this.triggerDrumVoice('kick', gv * 0.9);
          this.triggerDrumVoice('crash', gv * 0.9);
        }
        return false;
      }
    }

    if (sub16 === 0) {
      this.onBeat?.({ beatIndex, beatsPerBar, subStep: 0, barCount });
    }

    // 1. Click Track
    const cv = this.settings.clickVolume;
    if (cv > 0.01 && (sub16 === 0 || sub16 === 2)) {
      if (sub16 === 0) {
        if (beatIndex === 0) {
          this.pools.get('accent')?.trigger(cv);
        } else if (this.settings.timeSignature === '6/8' && beatIndex === 3) {
          this.pools.get('beat')?.trigger(cv * 0.9);
        } else {
          this.pools.get('beat')?.trigger(cv * (this.settings.timeSignature === '6/8' ? 0.55 : 0.85));
        }
      } else if (this.settings.subdivision) {
        this.pools.get('sub')?.trigger(cv * 0.5);
      }
    }

    // 2. Arranger MIDI / Groove Pattern
    const gv = this.settings.grooveVolume;
    if (gv > 0.01 && this.settings.groove !== 'click-only') {
      if (step16InBar === 0 && this.crashOnBarStart) {
        this.triggerDrumVoice('crash', gv * 0.72);
        this.crashOnBarStart = false;
      }

      // Priority: custom MIDI > loop package > built-in groove
      const customMidi = this.sequencer.customMidiPatterns?.[this.currentSection];
      if (customMidi && customMidi.hits.length > 0) {
        this.triggerCustomMidiStep(customMidi, step16InBar, gv);
      } else {
        const pkgSection = this.activePackage?.sections[this.currentSection];
        if (pkgSection) {
          // Loop package — fires on all 16 sub-steps (full resolution)
          this.triggerPacoteStep(pkgSection, step16InBar, gv);
        } else if (sub16 === 0 || sub16 === 2) {
          // Built-in grooves only fire on beat + 8th upbeat
          this.triggerBuiltInPattern(
            this.currentSection,
            this.settings.groove,
            this.settings.timeSignature,
            beatIndex,
            sub16 === 2 ? 1 : 0,
            beatsPerBar,
            gv
          );
        }
      }
    }

    return true;
  }

  private triggerCustomMidiStep(
    pattern: ImportedMidiPattern,
    step16InBar: number,
    gv: number
  ): void {
    const barIdx = (this.barInSection - 1) % Math.max(1, pattern.bars);
    const targetStep = barIdx * pattern.stepsPerBar + (step16InBar % pattern.stepsPerBar);
    for (const hit of pattern.hits) {
      if (hit.step16 === targetStep) {
        this.triggerDrumVoice(hit.voice, gv * hit.velocity);
      }
    }
  }

  private triggerPacoteStep(sec: LoopPackageSection, step16InBar: number, gv: number): void {
    const barIdx = (this.barInSection - 1) % Math.max(1, sec.bars);
    const targetStep = barIdx * sec.stepsPerBar + (step16InBar % sec.stepsPerBar);
    for (const hit of sec.hits) {
      if (hit.step16 === targetStep) {
        this.triggerDrumVoice(hit.voice, gv * hit.velocity);
      }
    }
  }

  private triggerDrumVoice(voice: DrumVoiceName, volume: number): void {
    // If an external drum kit engine is loaded, try it first
    if (this.drumKitEngine?.isLoaded()) {
      const handled = this.drumKitEngine.trigger(voice, Math.min(1, volume));
      if (handled) return;
      // fell through — no matching piece in this kit, use built-in WAV
    }

    const kit: DrumKitId = this.sequencer.drumKitId ?? 'worship-acoustic';

    // Map voice character per Drum Kit!
    let mapped: VoiceKey = voice;
    let scale = 1.0;

    if (kit === 'cajon-organic') {
      if (voice === 'snare') {
        mapped = 'rim';
        scale = 0.92;
      } else if (voice === 'kick') {
        scale = 0.78;
      } else if (voice === 'crash') {
        mapped = 'tamb';
        scale = 0.95;
      } else if (voice === 'tom_hi') {
        mapped = 'rim';
        scale = 0.85;
      }
    } else if (kit === 'electronic-ambient') {
      if (voice === 'rim') {
        mapped = 'sub';
        scale = 0.9;
      } else if (voice === 'snare') {
        mapped = 'rim';
        scale = 0.85;
      } else if (voice === 'tamb') {
        mapped = 'shaker';
        scale = 0.8;
      } else if (voice === 'kick') {
        scale = 1.05;
      }
    }

    this.pools.get(mapped)?.trigger(Math.min(1, volume * scale));
  }

  private handleBarBoundary(): 'continue' | 'stop' {
    if ((this.currentSection === 'end' || this.stopAfterCurrent) && this.barInSection >= this.targetBars) {
      return 'stop';
    }

    if (this.queuedSection) {
      const nextSec = this.queuedSection;
      this.queuedSection = null;
      this.transitionToSection(nextSec, true);
      return 'continue';
    }

    if (this.targetBars > 0 && this.barInSection >= this.targetBars) {
      if (this.currentStepIndex !== null) {
        const steps = this.sequencer.steps;
        const nextIdx = this.currentStepIndex + 1;
        if (nextIdx < steps.length) {
          const nextStep = steps[nextIdx];
          this.currentStepIndex = nextIdx;
          this.currentSection = nextStep.section;
          this.barInSection = 1;
          this.stopAfterCurrent = Boolean(nextStep.stopAfter) || nextStep.section === 'end';
          this.targetBars =
            nextStep.section === 'end' || nextStep.stopAfter
              ? Math.max(1, nextStep.bars || 1)
              : nextStep.bars;
          if (nextStep.section === 'mainA' || nextStep.section === 'mainB') {
            this.lastMainSection = nextStep.section;
            this.crashOnBarStart = true;
          }
          this.emitArranger();
          return 'continue';
        }
      }

      if (this.currentSection === 'intro') {
        const firstMain =
          this.sequencer.steps.find((s) => s.section === 'mainA' || s.section === 'mainB')
            ?.section ?? 'mainA';
        this.transitionToSection(firstMain, true);
        return 'continue';
      }
      if (this.currentSection === 'fill') {
        this.transitionToSection(this.resolveFillTarget(), true);
        return 'continue';
      }
      if (this.currentSection === 'mainA' || this.currentSection === 'mainB') {
        this.barInSection = 1;
        this.targetBars = 0;
        this.emitArranger();
        return 'continue';
      }
    }

    this.barInSection += 1;
    this.emitArranger();
    return 'continue';
  }

  private transitionToSection(sec: ArrangerSectionId, withCrash: boolean): void {
    this.currentSection = sec;
    this.barInSection = 1;

    const matchIdx = this.sequencer.steps.findIndex((s) => s.section === sec);
    if (sec === 'intro') {
      this.currentStepIndex = matchIdx >= 0 ? matchIdx : null;
      const st = matchIdx >= 0 ? this.sequencer.steps[matchIdx] : undefined;
      this.targetBars = st ? Math.max(1, st.bars || 1) : 1;
      this.stopAfterCurrent = Boolean(st?.stopAfter);
      this.crashOnBarStart = false;
    } else if (sec === 'fill') {
      this.currentStepIndex = matchIdx >= 0 ? matchIdx : null;
      this.targetBars = 1;
      this.stopAfterCurrent = false;
      this.queuedSection =
        matchIdx >= 0 && this.sequencer.steps[matchIdx + 1]
          ? this.sequencer.steps[matchIdx + 1].section
          : this.resolveFillTarget();
      this.crashOnBarStart = false;
    } else if (sec === 'end') {
      this.currentStepIndex = null;
      this.targetBars = 1;
      this.stopAfterCurrent = true;
      this.crashOnBarStart = false;
    } else {
      this.lastMainSection = sec;
      this.currentStepIndex = matchIdx >= 0 ? matchIdx : null;
      this.targetBars = 0;
      this.stopAfterCurrent = false;
      this.crashOnBarStart = withCrash;
    }

    this.emitArranger();
  }

  private triggerBuiltInPattern(
    section: ArrangerSectionId,
    groove: GroovePatternId,
    ts: TimeSignatureId,
    beat: number,
    sub: number,
    beatsPerBar: number,
    gv: number
  ): void {
    if (section === 'intro') {
      if (sub === 0) {
        this.triggerDrumVoice('rim', gv * (beat === 0 ? 0.85 : 0.65));
      }
      this.triggerDrumVoice('shaker', gv * (sub === 0 ? 0.55 : 0.35));
      if (this.barInSection >= this.targetBars && beat >= beatsPerBar - 2) {
        this.triggerDrumVoice('snare', gv * (sub === 0 ? 0.6 : 0.45));
        if (beat === beatsPerBar - 1 && sub === 1) {
          this.triggerDrumVoice('tom_lo', gv * 0.78);
        }
      }
      return;
    }

    if (section === 'fill') {
      if (beat === 0 && sub === 0) {
        this.triggerDrumVoice('kick', gv * 0.85);
        this.triggerDrumVoice('rim', gv * 0.65);
      } else if (beat < beatsPerBar - 2) {
        this.triggerDrumVoice('shaker', gv * 0.45);
        if (sub === 0) this.triggerDrumVoice('snare', gv * 0.55);
      } else if (beat === beatsPerBar - 2) {
        this.triggerDrumVoice('snare', gv * (sub === 0 ? 0.75 : 0.6));
        if (sub === 1) this.triggerDrumVoice('tom_hi', gv * 0.72);
      } else {
        if (sub === 0) {
          this.triggerDrumVoice('tom_hi', gv * 0.85);
          this.triggerDrumVoice('kick', gv * 0.75);
        } else {
          this.triggerDrumVoice('tom_lo', gv * 0.92);
          this.triggerDrumVoice('snare', gv * 0.65);
        }
      }
      return;
    }

    if (section === 'end') {
      if (beat === 0 && sub === 0) {
        this.triggerDrumVoice('kick', gv * 0.9);
        this.triggerDrumVoice('snare', gv * 0.7);
      } else if (beat < beatsPerBar - 1 && sub === 0) {
        this.triggerDrumVoice('rim', gv * 0.7);
        this.triggerDrumVoice('shaker', gv * 0.45);
      } else if (beat === beatsPerBar - 1) {
        if (sub === 0) this.triggerDrumVoice('tom_hi', gv * 0.75);
        if (sub === 1) this.triggerDrumVoice('tom_lo', gv * 0.85);
      }
      return;
    }

    const isMainB = section === 'mainB';
    const intensity = isMainB ? 1.0 : 0.76;

    if (groove === 'shaker-pulse') {
      this.triggerDrumVoice('shaker', gv * intensity * (sub === 0 ? (beat === 0 ? 0.95 : 0.7) : 0.42));
      if (isMainB && sub === 0 && (beat === 0 || beat === 2)) {
        this.triggerDrumVoice('tamb', gv * 0.55);
      }
      if (isMainB && sub === 0 && beat === 0) {
        this.triggerDrumVoice('kick', gv * 0.65);
      }
      return;
    }

    if (groove === 'ambient-tamb') {
      this.triggerDrumVoice('shaker', gv * intensity * (sub === 0 ? 0.55 : 0.32));
      if (sub === 0 && (beat === 2 || (ts === '3/4' && beat === 1) || (ts === '6/8' && beat === 3))) {
        this.triggerDrumVoice('tamb', gv * intensity * 0.75);
      }
      if (isMainB && sub === 0 && beat === 0) {
        this.triggerDrumVoice('kick', gv * 0.75);
      }
      return;
    }

    if (groove === 'soft-cajon') {
      this.triggerDrumVoice('shaker', gv * intensity * (sub === 0 ? 0.5 : 0.28));
      if (sub === 0 && beat === 0) {
        this.triggerDrumVoice('kick', gv * intensity * 0.9);
      } else if (ts === '4/4' && beat === 2 && sub === (isMainB ? 0 : 1)) {
        this.triggerDrumVoice('kick', gv * intensity * 0.7);
      } else if (isMainB && ts === '4/4' && beat === 2 && sub === 1) {
        this.triggerDrumVoice('kick', gv * 0.65);
      }
      if (
        sub === 0 &&
        ((ts === '4/4' && (beat === 1 || beat === 3)) ||
          (ts === '3/4' && beat === 2) ||
          (ts === '6/8' && beat === 3) ||
          (ts === '2/4' && beat === 1))
      ) {
        this.triggerDrumVoice(isMainB ? 'snare' : 'rim', gv * intensity * 0.78);
        if (isMainB) this.triggerDrumVoice('tamb', gv * 0.48);
      }
      return;
    }

    // 'worship-full'
    this.triggerDrumVoice('shaker', gv * intensity * (sub === 0 ? 0.65 : 0.4));
    if (sub === 0 && beat === 0) {
      this.triggerDrumVoice('kick', gv * intensity * 0.95);
      if (isMainB) this.triggerDrumVoice('tamb', gv * 0.5);
    } else if (ts === '4/4' && beat === 2 && sub === 0) {
      this.triggerDrumVoice('kick', gv * intensity * 0.8);
    } else if (isMainB && ts === '4/4' && ((beat === 1 && sub === 1) || (beat === 2 && sub === 1))) {
      this.triggerDrumVoice('kick', gv * 0.68);
    }

    if (
      sub === 0 &&
      ((ts === '4/4' && (beat === 1 || beat === 3)) ||
        (ts === '3/4' && beat === 2) ||
        (ts === '6/8' && beat === 3) ||
        (ts === '2/4' && beat === 1))
    ) {
      this.triggerDrumVoice(isMainB ? 'snare' : 'rim', gv * intensity * 0.85);
      if (isMainB) {
        this.triggerDrumVoice('tamb', gv * 0.68);
      }
    }
  }

  private emitArranger(): void {
    this.onArrangerChange?.(this.getArrangerState());
  }
}
