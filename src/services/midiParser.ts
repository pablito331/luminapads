import type { DrumVoiceName, ImportedMidiPattern, MidiStepHit } from '../types/audio';

/**
 * General MIDI Drum Note (Channel 10 / percussion) -> Internal DrumVoiceName mapper.
 */
const GM_NOTE_TO_VOICE: Record<number, DrumVoiceName> = {
  35: 'kick',
  36: 'kick',
  37: 'rim',
  38: 'snare',
  39: 'rim',
  40: 'snare',
  41: 'tom_lo',
  43: 'tom_lo',
  45: 'tom_lo',
  47: 'tom_lo',
  48: 'tom_hi',
  50: 'tom_hi',
  42: 'shaker',
  44: 'shaker',
  46: 'shaker',
  51: 'shaker',
  53: 'rim',
  54: 'tamb',
  49: 'crash',
  52: 'crash',
  55: 'crash',
  57: 'crash',
  69: 'shaker',
  70: 'shaker',
  82: 'shaker',
};

function readUint32BE(buf: Uint8Array, off: number): number {
  return (
    ((buf[off] << 24) >>> 0) +
    (buf[off + 1] << 16) +
    (buf[off + 2] << 8) +
    buf[off + 3]
  );
}

function readUint16BE(buf: Uint8Array, off: number): number {
  return (buf[off] << 8) + buf[off + 1];
}

function readVarLen(buf: Uint8Array, pos: number): { value: number; next: number } {
  let value = 0;
  let i = pos;
  while (i < buf.length) {
    const b = buf[i++];
    value = (value << 7) | (b & 0x7f);
    if ((b & 0x80) === 0) break;
  }
  return { value, next: i };
}

/**
 * Pure TypeScript Standard MIDI File (.mid) parser for drum loop patterns (Format 0 & 1).
 */
export function parseMidiFile(
  bytes: Uint8Array,
  name: string,
  stepsPerBar = 16
): ImportedMidiPattern {
  if (bytes.length < 14 || String.fromCharCode(...bytes.slice(0, 4)) !== 'MThd') {
    throw new Error('Arquivo MIDI inválido (cabeçalho MThd não encontrado).');
  }

  const headerLen = readUint32BE(bytes, 4);
  const trackCount = readUint16BE(bytes, 10);
  const division = readUint16BE(bytes, 12);
  if (division & 0x8000) {
    throw new Error('Formato MIDI SMPTE não suportado; use ticks por semínima.');
  }
  const tpqn = Math.max(1, division); // ticks per quarter note
  const ticksPer16th = tpqn / 4;

  let offset = 8 + headerLen;
  const rawEvents: { tick: number; note: number; velocity: number }[] = [];
  let maxTick = 0;

  for (let t = 0; t < trackCount && offset + 8 <= bytes.length; t++) {
    const chunkId = String.fromCharCode(...bytes.slice(offset, offset + 4));
    const chunkLen = readUint32BE(bytes, offset + 4);
    const trackStart = offset + 8;
    const trackEnd = Math.min(bytes.length, trackStart + chunkLen);
    offset = trackEnd;

    if (chunkId !== 'MTrk') continue;

    let pos = trackStart;
    let absTick = 0;
    let runningStatus = 0;

    while (pos < trackEnd) {
      const vl = readVarLen(bytes, pos);
      absTick += vl.value;
      pos = vl.next;
      if (pos >= trackEnd) break;

      let status = bytes[pos];
      if (status < 0x80) {
        status = runningStatus;
      } else {
        pos += 1;
        if (status < 0xf0) runningStatus = status;
      }

      const type = status & 0xf0;
      if (type === 0x90) {
        const note = bytes[pos++] ?? 0;
        const vel = bytes[pos++] ?? 0;
        if (vel > 0) {
          rawEvents.push({ tick: absTick, note, velocity: vel });
          if (absTick > maxTick) maxTick = absTick;
        }
      } else if (type === 0x80 || type === 0xa0 || type === 0xb0 || type === 0xe0) {
        pos += 2;
      } else if (type === 0xc0 || type === 0xd0) {
        pos += 1;
      } else if (status === 0xff) {
        // Meta event
        pos += 1; // meta type
        const metaLen = readVarLen(bytes, pos);
        pos = metaLen.next + metaLen.value;
      } else if (status === 0xf0 || status === 0xf7) {
        const syxLen = readVarLen(bytes, pos);
        pos = syxLen.next + syxLen.value;
      } else {
        break;
      }
    }
  }

  if (rawEvents.length === 0) {
    throw new Error('Nenhuma nota encontrada no arquivo MIDI.');
  }

  const totalSteps = Math.max(stepsPerBar, Math.ceil((maxTick + 1) / ticksPer16th));
  const bars = Math.max(1, Math.min(8, Math.ceil(totalSteps / stepsPerBar)));
  const maxStepIdx = bars * stepsPerBar - 1;

  const dedup = new Map<string, MidiStepHit>();
  for (const ev of rawEvents) {
    const voice: DrumVoiceName = GM_NOTE_TO_VOICE[ev.note] ?? inferVoiceFromPitch(ev.note);
    const step16 = Math.min(maxStepIdx, Math.max(0, Math.round(ev.tick / ticksPer16th)));
    const vel = Math.max(0.2, Math.min(1, ev.velocity / 127));
    const key = `${step16}_${voice}`;
    const prev = dedup.get(key);
    if (!prev || vel > prev.velocity) {
      dedup.set(key, { step16, voice, velocity: vel });
    }
  }

  const hits = Array.from(dedup.values()).sort((a, b) => a.step16 - b.step16);
  return {
    id: `midi-${Date.now()}`,
    name: name.replace(/\.mid$/i, ''),
    bars,
    stepsPerBar,
    hits,
  };
}

function inferVoiceFromPitch(note: number): DrumVoiceName {
  if (note <= 36) return 'kick';
  if (note <= 40) return 'snare';
  if (note <= 46) return 'shaker';
  if (note <= 50) return 'tom_lo';
  if (note <= 57) return 'crash';
  return 'shaker';
}
