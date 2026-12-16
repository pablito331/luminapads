import { NOTES } from '../constants/notes';
import type { InputConfig, PadInputBinding } from '../types/inputs';

const KEYBOARD_CODES = [
  'Space',
  'KeyW',
  'KeyS',
  'KeyE',
  'KeyD',
  'KeyF',
  'KeyT',
  'KeyG',
  'KeyY',
  'KeyH',
  'KeyU',
  'KeyJ',
];

const bindings: PadInputBinding[] = NOTES.flatMap((note, index) =>
  (['major', 'minor'] as const).map((quality) => ({
    note: note.id,
    quality,
    keyboardCode: KEYBOARD_CODES[index],
    keyboardShift: quality === 'minor',
    midiNote: 60 + index + (quality === 'minor' ? 12 : 0),
    midiChannel: null,
  }))
);

export const DEFAULT_INPUT_CONFIG: InputConfig = {
  keyboardEnabled: true,
  midiEnabled: true,
  midiDeviceName: null,
  bindings,
};
