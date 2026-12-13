import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { RangeSlider } from '../components/RangeSlider';
import { THEME } from '../constants/theme';
import { usePads } from '../context/PadsContext';
import { MIXER_PRESETS } from '../data/presets';
import type { LayerConfig, OctaveShift } from '../types/audio';

export const MixerScreen: React.FC = () => {
  const { kits, layers, envelope, setLayers, updateLayer, setEnvelope } = usePads();
  const [pickingLayerId, setPickingLayerId] = useState<LayerConfig['id'] | null>(null);

  const pickingLayer = layers.find((l) => l.id === pickingLayerId) ?? null;

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.heading}>Mixer de Camadas & Transições</Text>
        <Text style={styles.subheading}>
          Misture até 3 kits ao mesmo tempo com volumes independentes, oitavas e curvas de fade.
        </Text>

        {/* Presets */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.presetStrip}
        >
          {MIXER_PRESETS.map((p) => (
            <TouchableOpacity
              key={p.id}
              style={styles.presetPill}
              onPress={() => setLayers(p.layers)}
            >
              <Ionicons name="sparkles-outline" size={14} color={THEME.primary} />
              <Text style={styles.presetPillText}>{p.name}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* 3 Layer Channels */}
        {layers.map((layer) => {
          const kit = kits.find((k) => k.id === layer.kitId);
          const accent = kit?.accentColor ?? THEME.primary;
          return (
            <View
              key={layer.id}
              style={[
                styles.layerCard,
                layer.enabled && { borderColor: `${accent}66` },
                !layer.enabled && styles.layerCardDim,
              ]}
            >
              <View style={styles.layerHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.layerLabel}>{layer.label}</Text>
                  <TouchableOpacity
                    style={styles.kitSelector}
                    onPress={() => setPickingLayerId(layer.id)}
                  >
                    <View style={[styles.kitDot, { backgroundColor: accent }]} />
                    <Text style={styles.kitSelectorText} numberOfLines={1}>
                      {kit?.name ?? 'Selecionar Kit'}
                    </Text>
                    <Ionicons name="chevron-down" size={16} color={THEME.textMuted} />
                  </TouchableOpacity>
                </View>

                <View style={styles.layerControlsRight}>
                  <TouchableOpacity
                    style={[styles.msBtn, layer.muted && styles.msBtnMute]}
                    onPress={() => updateLayer(layer.id, { muted: !layer.muted })}
                  >
                    <Text style={[styles.msText, layer.muted && { color: '#FFF' }]}>M</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.msBtn, layer.solo && styles.msBtnSolo]}
                    onPress={() => updateLayer(layer.id, { solo: !layer.solo })}
                  >
                    <Text style={[styles.msText, layer.solo && { color: '#080A0F' }]}>S</Text>
                  </TouchableOpacity>
                  <Switch
                    value={layer.enabled}
                    onValueChange={(enabled) => updateLayer(layer.id, { enabled })}
                    trackColor={{ false: '#262F45', true: `${accent}88` }}
                    thumbColor={layer.enabled ? accent : '#94A3B8'}
                  />
                </View>
              </View>

              {/* Volume */}
              <View style={styles.rowBetween}>
                <Text style={styles.fieldLabel}>Volume da Camada</Text>
                <Text style={[styles.fieldValue, { color: accent }]}>
                  {Math.round(layer.volume * 100)}%
                </Text>
              </View>
              <RangeSlider
                value={layer.volume}
                min={0}
                max={1}
                step={0.01}
                accentColor={accent}
                disabled={!layer.enabled}
                onChange={(v) => updateLayer(layer.id, { volume: v })}
              />

              {/* Octave & Fine Detune */}
              <View style={styles.pitchRow}>
                <View style={styles.octaveGroup}>
                  <Text style={styles.fieldLabel}>Oitava</Text>
                  <View style={styles.octaveButtons}>
                    {([-1, 0, 1] as OctaveShift[]).map((oct) => (
                      <TouchableOpacity
                        key={oct}
                        style={[
                          styles.octBtn,
                          layer.octave === oct && { backgroundColor: accent, borderColor: accent },
                        ]}
                        disabled={!layer.enabled}
                        onPress={() => updateLayer(layer.id, { octave: oct })}
                      >
                        <Text
                          style={[
                            styles.octText,
                            layer.octave === oct && { color: '#080A0F', fontWeight: '800' },
                          ]}
                        >
                          {oct === -1 ? '-1 Oct' : oct === 1 ? '+1 Oct' : '0'}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>

                <View style={{ flex: 1 }}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.fieldLabel}>Detune (Chorus)</Text>
                    <Text style={styles.fieldValue}>
                      {layer.detuneCents > 0 ? `+${layer.detuneCents}c` : `${layer.detuneCents}c`}
                    </Text>
                  </View>
                  <RangeSlider
                    value={layer.detuneCents}
                    min={-15}
                    max={15}
                    step={1}
                    accentColor={accent}
                    disabled={!layer.enabled}
                    onChange={(v) => updateLayer(layer.id, { detuneCents: Math.round(v) })}
                  />
                </View>
              </View>
            </View>
          );
        })}

        {/* Envelope & Crossfade Card */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Envoltória & Crossfade do App</Text>

          <View style={styles.rowBetween}>
            <Text style={styles.fieldLabel}>Fade In (Entrada Suave)</Text>
            <Text style={styles.fieldValue}>{envelope.fadeInSec.toFixed(1)} s</Text>
          </View>
          <RangeSlider
            value={envelope.fadeInSec}
            min={0.3}
            max={6.0}
            step={0.1}
            accentColor={THEME.emerald}
            onChange={(v) => setEnvelope({ ...envelope, fadeInSec: v })}
          />

          <View style={styles.rowBetween}>
            <Text style={styles.fieldLabel}>Fade Out (Saída ao Parar)</Text>
            <Text style={styles.fieldValue}>{envelope.fadeOutSec.toFixed(1)} s</Text>
          </View>
          <RangeSlider
            value={envelope.fadeOutSec}
            min={0.3}
            max={6.0}
            step={0.1}
            accentColor={THEME.danger}
            onChange={(v) => setEnvelope({ ...envelope, fadeOutSec: v })}
          />

          <View style={styles.rowBetween}>
            <Text style={styles.fieldLabel}>Crossfade (Troca de Tom / Kit)</Text>
            <Text style={styles.fieldValue}>{envelope.crossfadeSec.toFixed(1)} s</Text>
          </View>
          <RangeSlider
            value={envelope.crossfadeSec}
            min={0.5}
            max={6.0}
            step={0.1}
            accentColor={THEME.cyan}
            onChange={(v) => setEnvelope({ ...envelope, crossfadeSec: v })}
          />

          <View style={styles.rowBetween}>
            <Text style={styles.fieldLabel}>Volume Master Geral</Text>
            <Text style={styles.fieldValue}>{Math.round(envelope.masterVolume * 100)}%</Text>
          </View>
          <RangeSlider
            value={envelope.masterVolume}
            min={0}
            max={1}
            step={0.01}
            accentColor={THEME.primary}
            onChange={(v) => setEnvelope({ ...envelope, masterVolume: v })}
          />
        </View>

        {/* Background Audio Mode */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Áudio em Segundo Plano</Text>

          <View style={styles.switchRow}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={styles.switchTitle}>Mixar com outros apps</Text>
              <Text style={styles.switchDesc}>
                Permite tocar junto com YouTube/Spotify/Multitracks (desativa controles da tela bloqueada no Android).
              </Text>
            </View>
            <Switch
              value={envelope.mixWithOthers}
              onValueChange={(mixWithOthers) => setEnvelope({ ...envelope, mixWithOthers })}
              trackColor={{ false: '#262F45', true: 'rgba(56,189,248,0.5)' }}
              thumbColor={envelope.mixWithOthers ? THEME.cyan : '#94A3B8'}
            />
          </View>

          <View style={[styles.switchRow, { marginTop: 12 }]}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={styles.switchTitle}>Controles na Tela Bloqueada</Text>
              <Text style={styles.switchDesc}>
                Mantém o áudio contínuo ativo com tela apagada no modo exclusivo.
              </Text>
            </View>
            <Switch
              value={envelope.lockScreenControls}
              disabled={envelope.mixWithOthers}
              onValueChange={(lockScreenControls) =>
                setEnvelope({ ...envelope, lockScreenControls })
              }
              trackColor={{ false: '#262F45', true: 'rgba(245,158,11,0.5)' }}
              thumbColor={envelope.lockScreenControls ? THEME.primary : '#94A3B8'}
            />
          </View>
        </View>
      </ScrollView>

      {/* Kit Picker Modal */}
      <Modal visible={Boolean(pickingLayer)} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                Escolher Kit ({pickingLayer?.label})
              </Text>
              <TouchableOpacity onPress={() => setPickingLayerId(null)}>
                <Ionicons name="close" size={24} color={THEME.text} />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 380 }}>
              {kits.map((kit) => {
                const isSelected = pickingLayer?.kitId === kit.id;
                return (
                  <TouchableOpacity
                    key={kit.id}
                    style={[
                      styles.kitOption,
                      isSelected && { borderColor: kit.accentColor, backgroundColor: `${kit.accentColor}1A` },
                    ]}
                    onPress={() => {
                      if (pickingLayer) {
                        updateLayer(pickingLayer.id, { kitId: kit.id, enabled: true });
                      }
                      setPickingLayerId(null);
                    }}
                  >
                    <View style={[styles.kitColorBar, { backgroundColor: kit.accentColor }]} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.kitOptionName}>{kit.name}</Text>
                      <Text style={styles.kitOptionSub}>{kit.subtitle}</Text>
                    </View>
                    {isSelected && (
                      <Ionicons name="checkmark-circle" size={22} color={kit.accentColor} />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: THEME.bg,
  },
  scroll: {
    padding: 16,
    paddingBottom: 34,
  },
  heading: {
    color: THEME.text,
    fontSize: 22,
    fontWeight: '800',
  },
  subheading: {
    color: THEME.textMuted,
    fontSize: 12,
    marginTop: 4,
    marginBottom: 14,
  },
  presetStrip: {
    gap: 8,
    marginBottom: 14,
  },
  presetPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  presetPillText: {
    color: THEME.text,
    fontSize: 12,
    fontWeight: '700',
  },
  layerCard: {
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
  },
  layerCardDim: {
    opacity: 0.72,
  },
  layerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 10,
  },
  layerLabel: {
    color: THEME.textDim,
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 5,
  },
  kitSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: THEME.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  kitDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  kitSelectorText: {
    color: THEME.text,
    fontSize: 13,
    fontWeight: '700',
    flex: 1,
  },
  layerControlsRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  msBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: THEME.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  msBtnMute: {
    backgroundColor: THEME.danger,
    borderColor: THEME.danger,
  },
  msBtnSolo: {
    backgroundColor: THEME.primary,
    borderColor: THEME.primary,
  },
  msText: {
    color: THEME.textMuted,
    fontSize: 11,
    fontWeight: '800',
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  fieldLabel: {
    color: THEME.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  fieldValue: {
    color: THEME.text,
    fontSize: 12,
    fontWeight: '800',
  },
  pitchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginTop: 6,
  },
  octaveGroup: {
    gap: 6,
  },
  octaveButtons: {
    flexDirection: 'row',
    gap: 5,
  },
  octBtn: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: THEME.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  octText: {
    color: THEME.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  card: {
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
  },
  cardTitle: {
    color: THEME.text,
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 10,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  switchTitle: {
    color: THEME.text,
    fontSize: 13,
    fontWeight: '700',
  },
  switchDesc: {
    color: THEME.textMuted,
    fontSize: 11,
    marginTop: 2,
    lineHeight: 16,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: THEME.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: 1,
    borderColor: THEME.border,
    padding: 18,
    paddingBottom: 28,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalTitle: {
    color: THEME.text,
    fontSize: 16,
    fontWeight: '800',
  },
  kitOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: THEME.surfaceElevated,
    marginBottom: 8,
  },
  kitColorBar: {
    width: 6,
    height: 36,
    borderRadius: 3,
  },
  kitOptionName: {
    color: THEME.text,
    fontSize: 14,
    fontWeight: '700',
  },
  kitOptionSub: {
    color: THEME.textMuted,
    fontSize: 11,
    marginTop: 2,
  },
});
