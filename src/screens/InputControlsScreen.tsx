import React, { useState } from 'react';
import { Platform, ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { NOTES, formatNoteLabel } from '../constants/notes';
import { THEME } from '../constants/theme';
import { DEFAULT_INPUT_CONFIG } from '../data/inputDefaults';
import { midiInputLabel } from '../services/desktopMidi';
import { usePads } from '../context/PadsContext';
import type { KeyQuality, NoteId } from '../types/audio';
import type { InputLearnSource } from '../types/inputs';

function keyboardLabel(code: string | null, shift: boolean): string {
  if (!code) return '—';
  const key = code === 'Space' ? 'ESPAÇO' : code.replace(/^Key|^Digit/, '');
  return `${shift ? 'SHIFT + ' : ''}${key.toUpperCase()}`;
}

export const InputControlsScreen: React.FC = () => {
  const {
    inputConfig,
    inputLearning,
    midiInputNames,
    midiInputStatus,
    notation,
    updateInputConfig,
    updateInputBinding,
    startInputLearning,
    finishInputLearning,
    refreshMidiInputs,
  } = usePads();
  const [refreshing, setRefreshing] = useState(false);

  const refreshMidi = async () => {
    setRefreshing(true);
    await refreshMidiInputs();
    setRefreshing(false);
  };

  const beginLearn = (note: NoteId, quality: KeyQuality, source: InputLearnSource) => {
    startInputLearning(note, quality, source);
  };

  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <Text style={styles.heading}>Controles e MIDI</Text>
      <Text style={styles.description}>
        Controladores MIDI USB ou Bluetooth funcionam no computador e no Android. No PC, emparelhe
        o controlador nas configurações do sistema; no Android, ligue-o e atualize a lista.
      </Text>

      {Platform.OS === 'web' && (
        <View style={styles.card}>
          <View style={styles.switchRow}>
            <View style={styles.grow}>
              <Text style={styles.cardTitle}>Teclado do PC</Text>
              <Text style={styles.cardHint}>
                Espaço toca C maior; Shift + Espaço toca C menor. Use Learn para trocar qualquer
                atalho.
              </Text>
            </View>
            <Switch
              value={inputConfig.keyboardEnabled}
              onValueChange={(keyboardEnabled) => updateInputConfig({ keyboardEnabled })}
              trackColor={{ false: '#262F45', true: 'rgba(16,185,129,0.5)' }}
              thumbColor={inputConfig.keyboardEnabled ? THEME.emerald : '#94A3B8'}
            />
          </View>
        </View>
      )}

      <View style={styles.card}>
        <View style={styles.switchRow}>
          <View style={styles.grow}>
            <Text style={styles.cardTitle}>Controlador MIDI</Text>
            <Text style={styles.cardHint}>
              Selecione uma entrada USB ou procure controladores BLE MIDI próximos.
            </Text>
          </View>
          <Switch
            value={inputConfig.midiEnabled}
            onValueChange={(midiEnabled) => updateInputConfig({ midiEnabled })}
            trackColor={{ false: '#262F45', true: 'rgba(16,185,129,0.5)' }}
            thumbColor={inputConfig.midiEnabled ? THEME.emerald : '#94A3B8'}
          />
        </View>

        <View style={styles.deviceHeader}>
          <Text style={styles.fieldLabel}>Entradas disponíveis</Text>
          <TouchableOpacity
            style={styles.smallButton}
            onPress={() => void refreshMidi()}
            disabled={refreshing}
          >
            <Text style={styles.smallButtonText}>{refreshing ? 'BUSCANDO…' : 'ATUALIZAR'}</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.deviceList}>
          <TouchableOpacity
            style={[
              styles.deviceButton,
              inputConfig.midiDeviceName === null && styles.deviceButtonActive,
            ]}
            onPress={() => updateInputConfig({ midiDeviceName: null })}
          >
            <Text style={styles.deviceText}>Desconectado</Text>
          </TouchableOpacity>
          {midiInputNames.map((name) => (
            <TouchableOpacity
              key={name}
              style={[
                styles.deviceButton,
                inputConfig.midiDeviceName === name && styles.deviceButtonActive,
              ]}
              onPress={() => updateInputConfig({ midiDeviceName: name })}
            >
              <Text style={styles.deviceText} numberOfLines={1}>{midiInputLabel(name)}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <Text style={styles.status}>{midiInputStatus}</Text>
      </View>

      {inputLearning && (
        <View style={styles.learningBanner}>
          <Text style={styles.learningText}>
            Aguardando {inputLearning.source === 'keyboard' ? 'tecla' : 'nota MIDI'} para{' '}
            {formatNoteLabel(inputLearning.note, notation, inputLearning.quality)}…
          </Text>
          <TouchableOpacity onPress={finishInputLearning}>
            <Text style={styles.cancelText}>CANCELAR</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.card}>
        <View style={styles.mappingHeader}>
          <Text style={styles.cardTitle}>Mapeamento dos pads</Text>
          <TouchableOpacity
            style={styles.smallButton}
            onPress={() => updateInputConfig({ bindings: DEFAULT_INPUT_CONFIG.bindings })}
          >
            <Text style={styles.smallButtonText}>PADRÕES</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.cardHint}>
          Toque em um mapeamento e pressione a tecla ou a nota MIDI desejada.
        </Text>

        {NOTES.map((note) =>
          (['major', 'minor'] as const).map((quality) => {
            const binding = inputConfig.bindings.find(
              (item) => item.note === note.id && item.quality === quality
            );
            if (!binding) return null;
            const keyIsLearning =
              inputLearning?.note === note.id &&
              inputLearning.quality === quality &&
              inputLearning.source === 'keyboard';
            const midiIsLearning =
              inputLearning?.note === note.id &&
              inputLearning.quality === quality &&
              inputLearning.source === 'midi';

            return (
              <View
                key={`${note.id}-${quality}`}
                style={styles.bindingRow}
              >
                <Text style={styles.padLabel}>
                  {formatNoteLabel(note.id, notation, quality)}
                </Text>
                <TouchableOpacity
                  style={[styles.bindingButton, keyIsLearning && styles.bindingButtonLearning]}
                  onPress={() => beginLearn(note.id, quality, 'keyboard')}
                >
                  <Text style={styles.bindingValue}>
                    {keyIsLearning ? 'PRESSIONE…' : keyboardLabel(binding.keyboardCode, binding.keyboardShift)}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.bindingButton, midiIsLearning && styles.bindingButtonLearning]}
                  onPress={() => beginLearn(note.id, quality, 'midi')}
                >
                  <Text style={styles.bindingValue}>
                    {midiIsLearning
                      ? 'TOQUE…'
                      : binding.midiNote === null
                        ? 'MIDI —'
                        : `MIDI ${binding.midiNote}`}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.clearButton}
                  onPress={() =>
                    updateInputBinding(note.id, quality, {
                      keyboardCode: null,
                      midiNote: null,
                      midiChannel: null,
                    })
                  }
                >
                  <Text style={styles.clearText}>×</Text>
                </TouchableOpacity>
              </View>
            );
          })
        )}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  content: {
    padding: 16,
    paddingBottom: 32,
    gap: 12,
  },
  heading: {
    color: THEME.text,
    fontSize: 21,
    fontWeight: '800',
  },
  description: {
    color: THEME.textMuted,
    fontSize: 13,
    lineHeight: 19,
  },
  card: {
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 16,
    padding: 14,
    gap: 10,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  grow: {
    flex: 1,
  },
  cardTitle: {
    color: THEME.text,
    fontSize: 15,
    fontWeight: '800',
  },
  cardHint: {
    color: THEME.textMuted,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 3,
  },
  deviceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  fieldLabel: {
    color: THEME.textMuted,
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  smallButton: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: THEME.surfaceElevated,
  },
  smallButtonText: {
    color: THEME.primary,
    fontSize: 10,
    fontWeight: '900',
  },
  deviceList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  deviceButton: {
    maxWidth: '100%',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 9,
    backgroundColor: THEME.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  deviceButtonActive: {
    borderColor: THEME.primary,
    backgroundColor: `${THEME.primary}22`,
  },
  deviceText: {
    color: THEME.text,
    fontSize: 11,
    fontWeight: '700',
  },
  status: {
    color: THEME.textMuted,
    fontSize: 11,
  },
  learningBanner: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: `${THEME.primary}22`,
    borderWidth: 1,
    borderColor: THEME.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  learningText: {
    flex: 1,
    color: THEME.text,
    fontSize: 12,
    fontWeight: '700',
  },
  cancelText: {
    color: THEME.primary,
    fontSize: 10,
    fontWeight: '900',
  },
  mappingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  bindingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  padLabel: {
    width: 48,
    color: THEME.text,
    fontSize: 12,
    fontWeight: '800',
  },
  bindingButton: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    paddingHorizontal: 5,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: THEME.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  bindingButtonLearning: {
    borderColor: THEME.primary,
    backgroundColor: `${THEME.primary}22`,
  },
  bindingValue: {
    color: THEME.text,
    fontSize: 9,
    fontWeight: '800',
  },
  clearButton: {
    width: 26,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearText: {
    color: THEME.textMuted,
    fontSize: 19,
    fontWeight: '800',
  },
});
