import { NativeEventEmitter, NativeModules, Platform } from 'react-native';

export interface DesktopMidiMessage {
  note: number;
  velocity: number;
  channel: number;
}

export function midiInputLabel(inputName: string): string {
  if (!inputName.startsWith('BLE-MIDI|')) return inputName;
  const [, , name] = inputName.split('|', 3);
  return name ? `${name} (Bluetooth MIDI)` : 'Bluetooth MIDI';
}

interface AndroidMidiModule {
  listInputs: () => Promise<string[]>;
  scanBluetoothInputs: () => Promise<string[]>;
  startInput: (inputName: string) => Promise<void>;
  stopInput: () => Promise<void>;
  addListener: (eventType: string) => void;
  removeListeners: (count: number) => void;
}

const androidMidiModule = NativeModules.LuminaMidi as AndroidMidiModule | undefined;

export function isDesktopTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export function isMidiInputSupported(): boolean {
  return isDesktopTauriRuntime() || (Platform.OS === 'android' && androidMidiModule !== undefined);
}

export interface MidiInputListResult {
  names: string[];
  warning?: string;
}

export async function listDesktopMidiInputs(): Promise<string[]> {
  if (!isDesktopTauriRuntime()) return [];
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<string[]>('midi_list_inputs');
}

export async function listMidiInputs(): Promise<MidiInputListResult> {
  if (isDesktopTauriRuntime()) return { names: await listDesktopMidiInputs() };
  if (Platform.OS === 'android' && androidMidiModule) {
    const connectedInputs = await androidMidiModule.listInputs();
    try {
      const bluetoothInputs = await androidMidiModule.scanBluetoothInputs();
      return { names: [...new Set([...connectedInputs, ...bluetoothInputs])] };
    } catch (error) {
      const warning = error instanceof Error ? error.message : String(error);
      return { names: connectedInputs, warning };
    }
  }
  return { names: [] };
}

export async function connectDesktopMidi(
  portName: string,
  onMessage: (message: DesktopMidiMessage) => void
): Promise<() => void> {
  if (!isDesktopTauriRuntime()) {
    throw new Error('A entrada MIDI nativa só está disponível no Lumina Pads para desktop.');
  }

  const [{ invoke }, { listen }] = await Promise.all([
    import('@tauri-apps/api/core'),
    import('@tauri-apps/api/event'),
  ]);
  const unlisten = await listen<DesktopMidiMessage>('midi-note', (event) => {
    onMessage(event.payload);
  });

  try {
    await invoke('midi_start_input', { portName });
  } catch (error) {
    unlisten();
    throw error;
  }

  return () => {
    unlisten();
    void invoke('midi_stop_input').catch((error: unknown) => {
      console.error('Failed to stop desktop MIDI input:', error);
    });
  };
}

export async function connectMidiInput(
  inputName: string,
  onMessage: (message: DesktopMidiMessage) => void
): Promise<() => void> {
  if (isDesktopTauriRuntime()) return connectDesktopMidi(inputName, onMessage);
  if (Platform.OS !== 'android' || !androidMidiModule) {
    throw new Error('Entrada MIDI indisponível nesta plataforma.');
  }

  const emitter = new NativeEventEmitter<{ 'midi-note': [DesktopMidiMessage] }>(androidMidiModule);
  const subscription = emitter.addListener('midi-note', onMessage);
  try {
    await androidMidiModule.startInput(inputName);
  } catch (error) {
    subscription.remove();
    throw error;
  }

  return () => {
    subscription.remove();
    void androidMidiModule.stopInput().catch((error: unknown) => {
      console.error('Failed to stop Android MIDI input:', error);
    });
  };
}
