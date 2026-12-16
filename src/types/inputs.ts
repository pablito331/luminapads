import type { KeyQuality, NoteId } from './audio';

export type InputLearnSource = 'keyboard' | 'midi';

export interface PadInputBinding {
  note: NoteId;
  quality: KeyQuality;
  keyboardCode: string | null;
  keyboardShift: boolean;
  midiNote: number | null;
  midiChannel: number | null;
}

export interface InputConfig {
  keyboardEnabled: boolean;
  midiEnabled: boolean;
  midiDeviceName: string | null;
  bindings: PadInputBinding[];
}

export interface InputLearnTarget {
  note: NoteId;
  quality: KeyQuality;
  source: InputLearnSource;
}
