import { createAudioPlayer, type AudioPlayer, type AudioSource } from 'expo-audio';
import type {
  ArrangerSectionId,
  ArrangerState,
  DrumVoiceName,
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
};

type VoiceKey = keyof typeof CLICK_ASSETS;
type MainSectionId = Extract<ArrangerSectionId, 'mainA' | 'mainB' | 'mainC' | 'mainD'>;
const MAIN_SECTIONS: MainSectionId[] = ['mainA', 'mainB', 'mainC', 'mainD'];

function isMainSection(section: ArrangerSectionId): section is MainSectionId {
  return MAIN_SECTIONS.includes(section as MainSectionId);
}

const LOOP_KIT_HIT_GAIN = 1.5;
const LOOP_KIT_KICK_GAIN = 2;

class VoicePool {
  private players: AudioPlayer[] = [];
  private readyAtZero: boolean[] = [];
  private rewinding: boolean[] = [];
  private subscriptions: { remove: () => void }[] = [];
  private cursor = 0;

  constructor(source: AudioSource, size = 2) {
    for (let i = 0; i < size; i++) {
      const p = createAudioPlayer(source, { updateInterval: 1000, keepAudioSessionActive: true });
      p.loop = false;
      this.players.push(p);
      this.readyAtZero.push(true);
      this.rewinding.push(false);
      this.subscriptions.push(
        p.addListener('playbackStatusUpdate', (status) => {
          if (status.didJustFinish && !this.rewinding[i]) {
            this.parkAtZero(i);
          }
        })
      );
    }
  }

  private parkAtZero(idx: number): void {
    const p = this.players[idx];
    if (!p) return;
    this.rewinding[idx] = true;
    this.readyAtZero[idx] = false;
    try {
      p.pause();
      p.seekTo(0)
        .then(() => {
          this.rewinding[idx] = false;
          this.readyAtZero[idx] = true;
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
      this.readyAtZero[chosenIdx] = false;
      try {
        p.volume = Math.max(0, Math.min(1, volume));
        p.play();
      } catch {
        // ignore rapid trigger errors
      }
      return;
    }

    const idx = this.cursor % this.players.length;
    const p = this.players[idx];
    this.cursor = (idx + 1) % this.players.length;
    this.readyAtZero[idx] = false;
    this.rewinding[idx] = true;
    try {
      p.volume = Math.max(0, Math.min(1, volume));
      p.pause();
      p.seekTo(0)
        .then(() => {
          this.rewinding[idx] = false;
          p.play();
        })
        .catch(() => {
          this.rewinding[idx] = false;
          try {
            p.play();
          } catch {
            // ignore
          }
        });
    } catch {
      this.rewinding[idx] = false;
    }
  }

  public dispose(): void {
    for (const sub of this.subscriptions) {
      try {
        sub.remove();
      } catch {
        // ignore
      }
    }
    this.subscriptions = [];
    for (const p of this.players) {
      try {
        p.pause();
        p.remove();
      } catch {
        // ignore
      }
    }
    this.players = [];
    this.readyAtZero = [];
    this.rewinding = [];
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
  /** Absolute monotonic deadline for the next step; timer delays must not shift the beat grid. */
  private nextStepAtMs = 0;

  private settings: LoopSettings;
  private sequencer: SequencerConfig;
  private onBeat?: (info: BeatTickInfo) => void;
  private onArrangerChange?: (state: ArrangerState) => void;
  private onEndFinished?: (section: ArrangerSectionId) => void;

  private currentSection: ArrangerSectionId = 'mainA';
  private queuedSection: ArrangerSectionId | null = null;
  private pendingBarActions: (() => void)[] = [];
  private currentStepIndex: number | null = null;
  private barInSection = 1;
  private targetBars = 0;
  private stopAfterCurrent = false;
  private lastMainSection: MainSectionId = 'mainA';
  private lastMappedPacoteStep: number | null = null;
  private lastMappedCustomStep: number | null = null;
  /** Active loop package used for the selected arranger sections. */
  private activePackage: LoopPackage | null = null;
  private pendingLoopPackage: LoopPackage | null = null;
  private hasPendingLoopPackage = false;
  private activeLoopSectionVariants: Partial<Record<ArrangerSectionId, string>>;
  private pendingLoopSectionVariants: Partial<Record<ArrangerSectionId, string>> = {};
  private hasPendingLoopSectionVariants = false;

  /** Drum samples come from the selected kit; the metronome uses its separate click assets. */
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
    this.activeLoopSectionVariants = { ...initialSequencer.loopSectionVariants };
    this.onBeat = callbacks?.onBeat;
    this.onArrangerChange = callbacks?.onArrangerChange;
    this.onEndFinished = callbacks?.onEndFinished;
  }

  private ensurePools(): void {
    if (this.pools.size > 0) return;
    (Object.keys(CLICK_ASSETS) as VoiceKey[]).forEach((key) => {
      const poolSize = key === 'sub' ? 3 : 2;
      this.pools.set(key, new VoicePool(CLICK_ASSETS[key], poolSize));
    });
  }

  public updateSettings(next: LoopSettings): void {
    this.settings = next;
  }

  public updateSequencer(next: SequencerConfig): void {
    const loopPackageChanged = next.activeLoopPackageId !== this.sequencer.activeLoopPackageId;
    const variantsChanged = (
      ['intro', 'mainA', 'mainB', 'mainC', 'mainD', 'fill', 'fill2', 'end'] as ArrangerSectionId[]
    ).some(
      (section) =>
        next.loopSectionVariants?.[section] !== this.sequencer.loopSectionVariants?.[section]
    );
    this.sequencer = next;
    if (loopPackageChanged) {
      this.setLoopPackage(getLoopPackage(next.activeLoopPackageId));
    }
    if (variantsChanged) {
      const variants = { ...next.loopSectionVariants };
      if (this.running) {
        this.pendingLoopSectionVariants = variants;
        this.hasPendingLoopSectionVariants = true;
      } else {
        this.activeLoopSectionVariants = variants;
      }
    }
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
      if (isMainSection(first.section)) {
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
      } else if (section === 'fill' || section === 'fill2') {
        this.currentStepIndex = null;
        this.targetBars = 1;
        this.queuedSection = this.resolveFillTarget(section);
      } else if (section === 'end') {
        this.currentStepIndex = null;
        this.targetBars = 1;
      } else {
        if (isMainSection(section)) this.lastMainSection = section;
        const matchIdx = this.sequencer.steps.findIndex((s) => s.section === section);
        this.currentStepIndex = matchIdx >= 0 ? matchIdx : null;
        this.targetBars = 0;
      }

      this.beginClock();
      return;
    }

    const beatsPerBar = getBeatsPerBar(this.settings.timeSignature);
    const total16 = beatsPerBar * 4;
    const subInBar = this.stepIndex16 % total16;
    const nearBarEnd = subInBar >= total16 - 4;

    if (section === 'fill' || section === 'fill2') {
      this.stopAfterCurrent = false;
      if (this.currentSection === section) {
        this.queuedSection = this.resolveFillTarget(section);
      } else if (this.currentSection === 'fill' || this.currentSection === 'fill2') {
        this.queuedSection = section;
      } else if (!nearBarEnd) {
        this.currentSection = section;
        this.currentStepIndex = null;
        this.barInSection = 1;
        this.targetBars = 1;
        this.queuedSection = this.resolveFillTarget(section);
      } else {
        this.queuedSection = section;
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
    if (
      this.currentSection === 'intro' ||
      this.currentSection === 'fill' ||
      this.currentSection === 'fill2'
    ) {
      this.queuedSection = section;
      if (isMainSection(section)) {
        this.lastMainSection = section;
      }
      this.emitArranger();
      return;
    }

    this.queuedSection = section;
    this.emitArranger();
  }

  public setLoopSectionVariant(section: ArrangerSectionId, variant: string): void {
    const variants = { ...this.sequencer.loopSectionVariants, [section]: variant };
    this.sequencer = { ...this.sequencer, loopSectionVariants: variants };
    if (this.running) {
      this.pendingLoopSectionVariants = variants;
      this.hasPendingLoopSectionVariants = true;
    } else {
      this.activeLoopSectionVariants = variants;
    }
  }

  public triggerSectionAtNextBar(section: ArrangerSectionId): void {
    if (!this.running) {
      this.triggerSection(section);
      return;
    }

    this.stopAfterCurrent = false;
    this.queuedSection = section;
    if (isMainSection(section)) {
      this.lastMainSection = section;
    }
    this.emitArranger();
  }

  public scheduleAtNextBar(action: () => void): void {
    if (!this.running) {
      action();
      return;
    }
    this.pendingBarActions.push(action);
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

    if (nextStep.section === 'fill' || nextStep.section === 'fill2') {
      this.currentStepIndex = nextIdx;
      this.currentSection = nextStep.section;
      this.barInSection = 1;
      this.targetBars = Math.max(1, nextStep.bars || 1);
      this.stopAfterCurrent = Boolean(nextStep.stopAfter);
      this.queuedSection = nextStep.stopAfter
        ? null
        : this.resolveFillTarget(nextStep.section);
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
    this.pendingBarActions = [];
    this.barInSection = 1;
    this.stopAfterCurrent = false;
    this.lastMappedPacoteStep = null;
    this.lastMappedCustomStep = null;
    this.emitArranger();
  }

  /** Queue loop package changes at the next bar while playback is active. */
  public setLoopPackage(pkg: LoopPackage | null): void {
    if (this.running) {
      this.pendingLoopPackage = pkg;
      this.hasPendingLoopPackage = true;
      return;
    }
    this.activePackage = pkg;
    this.pendingLoopPackage = null;
    this.hasPendingLoopPackage = false;
  }

  private applyPendingLoopPackage(): void {
    if (this.hasPendingLoopPackage) {
      this.activePackage = this.pendingLoopPackage;
      this.pendingLoopPackage = null;
      this.hasPendingLoopPackage = false;
    }
    if (this.hasPendingLoopSectionVariants) {
      this.activeLoopSectionVariants = this.pendingLoopSectionVariants;
      this.pendingLoopSectionVariants = {};
      this.hasPendingLoopSectionVariants = false;
    }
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
    this.applyPendingLoopPackage();
    this.running = true;
    this.stepIndex16 = 0;
    this.lastMappedPacoteStep = null;
    this.lastMappedCustomStep = null;
    this.nextStepAtMs = performance.now();
    this.emitArranger();
    this.scheduleNextTick();
  }

  private resolveFillTarget(section: 'fill' | 'fill2'): MainSectionId {
    const fillVariants =
      this.activePackage?.sections.filter((item) => item.section === 'fill') ?? [];
    const configuredVariant =
      this.activeLoopSectionVariants[section] ?? this.activeLoopSectionVariants.fill;
    const selectedVariant =
      fillVariants.find((item) => item.variant === configuredVariant) ?? fillVariants[0];
    const targetKey = selectedVariant && this.activePackage
      ? `${this.activePackage.id}:${selectedVariant.variant}`
      : null;
    const target = targetKey
      ? this.sequencer.fillVariantTargets?.[targetKey] ?? 'alternate'
      : 'alternate';

    switch (target) {
      case 'mainA':
        return 'mainA';
      case 'mainB':
        return 'mainB';
      case 'mainC':
        return 'mainC';
      case 'mainD':
        return 'mainD';
      case 'stay':
        return this.lastMainSection;
      case 'alternate':
      default:
        switch (this.lastMainSection) {
          case 'mainA':
            return 'mainB';
          case 'mainB':
            return 'mainA';
          case 'mainC':
            return 'mainD';
          case 'mainD':
            return 'mainC';
        }
    }
  }

  private getStep16IntervalMs(): number {
    const beatMs = 60000 / Math.max(40, Math.min(220, this.settings.bpm));
    return beatMs / 4; // 16th-note resolution (supports imported .mid grooves!)
  }

  private scheduleNextTick(): void {
    if (!this.running) return;

    const stepMs = this.getStep16IntervalMs();
    const nowBeforeFire = performance.now();
    // Prevent machine-gun catch-up bursts after a UI/GC pause
    if (nowBeforeFire - this.nextStepAtMs > stepMs * 1.5) {
      this.nextStepAtMs = nowBeforeFire;
    }

    const shouldContinue = this.fireStep16(this.stepIndex16);
    if (!shouldContinue) {
      const endedSection = this.currentSection;
      this.stop();
      this.onEndFinished?.(endedSection);
      return;
    }

    this.stepIndex16 += 1;
    this.nextStepAtMs += stepMs;
    const delay = Math.max(6, this.nextStepAtMs - performance.now());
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
        this.flushPendingBarActions();
        return false;
      }
      this.applyPendingLoopPackage();
      this.flushPendingBarActions();
    }

    if (sub16 === 0) {
      this.onBeat?.({ beatIndex, beatsPerBar, subStep: 0, barCount });
    }

    // 1. Click Track
    const cv = this.settings.clickVolume;
    if (this.settings.metronomeEnabled && cv > 0.01 && (sub16 === 0 || sub16 === 2)) {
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

    // 2. Arranger MIDI / Loop Package
    const gv = this.settings.grooveVolume;
    if (gv > 0.01) {
      const customMidi = this.sequencer.customMidiPatterns?.[this.currentSection];
      const pkgSection = this.getLoopPackageSection(this.currentSection);

      // Imported MIDI overrides the selected loop package for its section.
      if (customMidi && customMidi.hits.length > 0) {
        this.triggerCustomMidiStep(customMidi, step16InBar, total16InBar, step16, gv);
      } else {
        if (pkgSection) this.triggerPacoteStep(pkgSection, step16InBar, total16InBar, step16, gv);
      }
    }

    return true;
  }

  private getLoopPackageSection(section: ArrangerSectionId): LoopPackageSection | undefined {
    const packageSection = section === 'fill2' ? 'fill' : section;
    const variants =
      this.activePackage?.sections.filter((item) => item.section === packageSection) ?? [];
    const selected =
      this.activeLoopSectionVariants[section] ?? this.activeLoopSectionVariants[packageSection];
    return variants.find((item) => item.variant === selected) ?? variants[0];
  }

  private resolvePatternStepInBar(
    step16InBar: number,
    total16InBar: number,
    stepsPerBar: number,
    isCustom: boolean
  ): number | null {
    if (total16InBar === stepsPerBar) {
      return step16InBar;
    }
    if (total16InBar < stepsPerBar) {
      // e.g. 3/4 (12 steps) playing a 16-step pattern -> first 12 steps cleanly
      return step16InBar < stepsPerBar ? step16InBar : null;
    }
    // e.g. 6/8 (24 steps) playing a 16-step pattern -> stretch smoothly without mid-bar wrap
    const mapped = Math.floor((step16InBar * stepsPerBar) / total16InBar);
    const prev = isCustom ? this.lastMappedCustomStep : this.lastMappedPacoteStep;
    if (prev === mapped && step16InBar !== 0) {
      return null;
    }
    if (isCustom) this.lastMappedCustomStep = mapped;
    else this.lastMappedPacoteStep = mapped;
    return mapped;
  }

  private triggerCustomMidiStep(
    pattern: ImportedMidiPattern,
    step16InBar: number,
    total16InBar: number,
    stepTag: number,
    gv: number
  ): void {
    const mappedInBar = this.resolvePatternStepInBar(
      step16InBar,
      total16InBar,
      pattern.stepsPerBar,
      true
    );
    if (mappedInBar === null) return;
    const barIdx = (this.barInSection - 1) % Math.max(1, pattern.bars);
    const targetStep = barIdx * pattern.stepsPerBar + mappedInBar;
    for (const hit of pattern.hits) {
      if (hit.step16 === targetStep) {
        this.triggerDrumVoice(hit.voice, gv * hit.velocity, stepTag);
      }
    }
  }

  private triggerPacoteStep(
    sec: LoopPackageSection,
    step16InBar: number,
    total16InBar: number,
    stepTag: number,
    gv: number
  ): void {
    const mappedInBar = this.resolvePatternStepInBar(
      step16InBar,
      total16InBar,
      sec.stepsPerBar,
      false
    );
    if (mappedInBar === null) return;
    const barIdx = (this.barInSection - 1) % Math.max(1, sec.bars);
    const targetStep = barIdx * sec.stepsPerBar + mappedInBar;
    for (const hit of sec.hits) {
      if (hit.step16 === targetStep) {
        this.triggerDrumVoice(hit.voice, gv * hit.velocity, stepTag);
      }
    }
  }

  private triggerDrumVoice(voice: DrumVoiceName, volume: number, stepTag?: number): void {
    if (this.drumKitEngine?.isLoaded()) {
      const gain = voice === 'kick' ? LOOP_KIT_KICK_GAIN : LOOP_KIT_HIT_GAIN;
      this.drumKitEngine.trigger(voice, Math.min(1, volume * gain), stepTag);
    }
  }

  private handleBarBoundary(): 'continue' | 'stop' {
    this.lastMappedPacoteStep = null;
    this.lastMappedCustomStep = null;

    if (this.queuedSection) {
      const nextSec = this.queuedSection;
      this.queuedSection = null;
      this.transitionToSection(nextSec);
      return 'continue';
    }

    if ((this.currentSection === 'end' || this.stopAfterCurrent) && this.barInSection >= this.targetBars) {
      return 'stop';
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
          if (isMainSection(nextStep.section)) {
            this.lastMainSection = nextStep.section;
          }
          this.emitArranger();
          return 'continue';
        }
      }

      if (this.currentSection === 'fill' || this.currentSection === 'fill2') {
        this.transitionToSection(this.resolveFillTarget(this.currentSection));
        return 'continue';
      }

      if (this.currentSection === 'intro') {
        const firstMain =
          this.sequencer.steps.find((s) => isMainSection(s.section))
            ?.section ?? 'mainA';
        this.transitionToSection(firstMain);
        return 'continue';
      }
      if (isMainSection(this.currentSection)) {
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

  private flushPendingBarActions(): void {
    const actions = this.pendingBarActions;
    this.pendingBarActions = [];
    actions.forEach((action) => action());
  }

  private transitionToSection(sec: ArrangerSectionId): void {
    this.currentSection = sec;
    this.barInSection = 1;

    const matchIdx = this.sequencer.steps.findIndex((s) => s.section === sec);
    if (sec === 'intro') {
      this.currentStepIndex = matchIdx >= 0 ? matchIdx : null;
      const st = matchIdx >= 0 ? this.sequencer.steps[matchIdx] : undefined;
      this.targetBars = st ? Math.max(1, st.bars || 1) : 1;
      this.stopAfterCurrent = Boolean(st?.stopAfter);
    } else if (sec === 'fill') {
      this.currentStepIndex = matchIdx >= 0 ? matchIdx : null;
      this.targetBars = 1;
      this.stopAfterCurrent = false;
    } else if (sec === 'fill2') {
      this.currentStepIndex = null;
      this.targetBars = 1;
      this.stopAfterCurrent = false;
    } else if (sec === 'end') {
      this.currentStepIndex = null;
      this.targetBars = 1;
      this.stopAfterCurrent = true;
    } else {
      if (isMainSection(sec)) this.lastMainSection = sec;
      this.currentStepIndex = matchIdx >= 0 ? matchIdx : null;
      this.targetBars = 0;
      this.stopAfterCurrent = false;
    }

    if (sec === 'fill' || sec === 'fill2') {
      this.queuedSection = this.resolveFillTarget(sec);
    }

    this.emitArranger();
  }

  private emitArranger(): void {
    this.onArrangerChange?.(this.getArrangerState());
  }
}
