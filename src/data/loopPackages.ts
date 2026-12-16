/**
 * Loop packages — 21 packs from NuevoWorshipLatino, with all 15 section variants per pack.
 * Loaded with static require() so Metro can bundle them.
 */

import type { ArrangerSectionId, DrumVoiceName, MidiStepHit } from '../types/audio';

// ─── Raw JSON imports ──────────────────────────────────────────────────────────
// eslint-disable-next-line @typescript-eslint/no-require-imports
const RAW_PACKAGES: { id: string; raw: unknown }[] = [
  { id: 'adoraciondulce',   raw: require('../../assets/loops/adoraciondulce.pacote.json') },
  { id: 'adoracionepica',   raw: require('../../assets/loops/adoracionepica.pacote.json') },
  { id: 'adoracionrock',    raw: require('../../assets/loops/adoracionrock.pacote.json') },
  { id: 'alabanzamoderna',  raw: require('../../assets/loops/alabanzamoderna.pacote.json') },
  { id: 'alabanzarock',     raw: require('../../assets/loops/alabanzarock.pacote.json') },
  { id: 'alabanzasynth90s', raw: require('../../assets/loops/alabanzasynth90s.pacote.json') },
  { id: 'alabanzavida',     raw: require('../../assets/loops/alabanzavida.pacote.json') },
  { id: 'baladacristiana',  raw: require('../../assets/loops/baladacristiana.pacote.json') },
  { id: 'bolerocelestial',  raw: require('../../assets/loops/bolerocelestial.pacote.json') },
  { id: 'coritossoca',      raw: require('../../assets/loops/coritossoca.pacote.json') },
  { id: 'funkmoderno',      raw: require('../../assets/loops/funkmoderno.pacote.json') },
  { id: 'gloriosaadoracion',raw: require('../../assets/loops/gloriosaadoracion.pacote.json') },
  { id: 'jubilocaribe',     raw: require('../../assets/loops/jubilocaribe.pacote.json') },
  { id: 'jubilocoritos',    raw: require('../../assets/loops/jubilocoritos.pacote.json') },
  { id: 'jubiloduro',       raw: require('../../assets/loops/jubiloduro.pacote.json') },
  { id: 'jubilogospelrapido', raw: require('../../assets/loops/jubilogospelrapido.pacote.json') },
  { id: 'jubilojump',       raw: require('../../assets/loops/jubilojump.pacote.json') },
  { id: 'reggaetonalegria', raw: require('../../assets/loops/reggaetonalegria.pacote.json') },
  { id: 'reggaetoncolombia',raw: require('../../assets/loops/reggaetoncolombia.pacote.json') },
  { id: 'remembranza90s',   raw: require('../../assets/loops/remembranza90s.pacote.json') },
  { id: 'transiciongozo',   raw: require('../../assets/loops/transiciongozo.pacote.json') },
];

// ─── Piece → DrumVoiceName mapping ────────────────────────────────────────────
// Keep source pieces distinct so DrumKitEngine can choose the matching kit sample.
const PIECE_TO_VOICE: Record<string, DrumVoiceName> = {
  kick: 'kick',
  snare: 'snare',
  clap: 'clap',
  hihat: 'hihat',
  'hihat-open': 'hihat-open',
  ride: 'ride',
  pandeiro: 'pandeiro',
  crash: 'crash',
  'tom-high': 'tom-high',
  'tom-low': 'tom-low',
  shaker: 'shaker',
  tamb: 'tamb',
  rim: 'rim',
};

// ─── Role → ArrangerSectionId mapping ─────────────────────────────────────────
const ROLE_TO_SECTION: Record<string, ArrangerSectionId> = {
  intro:   'intro',
  a:       'mainA',
  b:       'mainB',
  fill:    'fill',
  ending:  'end',
};

function sectionForRole(role: string, variant: string): ArrangerSectionId | undefined {
  if (role === 'b') {
    if (variant === 'C') return 'mainC';
    if (variant === 'D') return 'mainD';
  }
  return ROLE_TO_SECTION[role];
}

// ─── Types ─────────────────────────────────────────────────────────────────────
export interface LoopPackageSection {
  section: ArrangerSectionId;
  variant: string;
  name: string;
  bars: number;
  stepsPerBar: number;
  hits: MidiStepHit[];
}

export interface LoopPackage {
  id: string;
  name: string;
  /** BPM suggested by the original arranger file. */
  bpmPreview: number;
  sections: LoopPackageSection[];
}

// ─── Parser ────────────────────────────────────────────────────────────────────
function parsePacote(id: string, raw: unknown): LoopPackage {
  const pkg = raw as {
    name: string;
    bpmPreview: number;
    sections: Array<{
      role: string;
      variant: string;
      name: string;
      bars: number;
      stepsPerBar: number;
      bpmPreview: number;
      events: Array<{ piece: string; step: number; velocity: number }>;
    }>;
  };

  const sections: LoopPackageSection[] = [];

  for (const sec of pkg.sections) {
    const sectionId = sectionForRole(sec.role, sec.variant);
    if (!sectionId) continue;

    const hits: MidiStepHit[] = [];
    for (const ev of sec.events) {
      const voice = PIECE_TO_VOICE[ev.piece];
      if (!voice) continue; // unknown piece — skip
      hits.push({
        step16: ev.step,
        voice,
        velocity: ev.velocity / 127,
      });
    }

    sections.push({
      section: sectionId,
      variant: sec.variant,
      name: sec.name,
      bars: sec.bars,
      stepsPerBar: sec.stepsPerBar,
      hits,
    });
  }

  return { id, name: pkg.name, bpmPreview: pkg.bpmPreview, sections };
}

// ─── Exported catalog ──────────────────────────────────────────────────────────
export const LOOP_PACKAGES: LoopPackage[] = RAW_PACKAGES.map(({ id, raw }) =>
  parsePacote(id, raw)
);

/** Quick lookup by id. */
export function getLoopPackage(id: string | null | undefined): LoopPackage | null {
  if (!id) return null;
  return LOOP_PACKAGES.find((p) => p.id === id) ?? null;
}
