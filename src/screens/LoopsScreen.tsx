import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Alert, ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { ArrangerDeck } from '../components/ArrangerDeck';
import { RangeSlider } from '../components/RangeSlider';
import { THEME } from '../constants/theme';
import { usePads } from '../context/PadsContext';
import { DRUM_KIT_PACKAGES } from '../data/drumKitPackages';
import { LOOP_PACKAGES } from '../data/loopPackages';
import { DRUM_KITS } from '../data/presets';
import { pickAudioClipItem, pickMidiLoopFile } from '../services/kitImporter';
import type { ArrangerSectionId, GroovePatternId, TimeSignatureId } from '../types/audio';

const TIME_SIGS: TimeSignatureId[] = ['4/4', '3/4', '6/8', '2/4'];

const GROOVES: { id: GroovePatternId; title: string; desc: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'worship-full', title: 'Worship Full', desc: 'Groove completo para congregacional', icon: 'flame-outline' },
  { id: 'soft-cajon', title: 'Soft Cajón', desc: 'Bumbo suave, rim e shaker orgânico', icon: 'disc-outline' },
  { id: 'ambient-tamb', title: 'Ambient Tamb', desc: 'Shaker + meia-lua atmosférica', icon: 'sparkles-outline' },
  { id: 'shaker-pulse', title: 'Shaker Pulse', desc: 'Shaker contínuo com acento leve', icon: 'water-outline' },
  { id: 'click-only', title: 'Click Puro', desc: 'Apenas metrônomo Woodblock limpo', icon: 'radio-button-on-outline' },
];

const MIDI_SECTIONS: { id: ArrangerSectionId; label: string }[] = [
  { id: 'intro', label: 'Intro' },
  { id: 'mainA', label: 'Main A' },
  { id: 'mainB', label: 'Main B' },
  { id: 'fill', label: 'Fill' },
  { id: 'end', label: 'End' },
];

export const LoopsScreen: React.FC = () => {
  const {
    loopSettings,
    sequencer,
    audioClips,
    activeClipIds,
    updateLoopSettings,
    updateSequencer,
    setCustomMidiForSection,
    tapTempo,
    addAudioClip,
    removeAudioClip,
    toggleAudioClip,
    updateAudioClip,
  } = usePads();

  const adjustBpm = (delta: number) => {
    const next = Math.max(40, Math.min(220, loopSettings.bpm + delta));
    updateLoopSettings({ bpm: next });
  };

  const handleImportMidi = async (sec: ArrangerSectionId) => {
    try {
      const stepsPerBar =
        loopSettings.timeSignature === '2/4'
          ? 8
          : loopSettings.timeSignature === '3/4'
          ? 12
          : loopSettings.timeSignature === '6/8'
          ? 12
          : 16;
      const pattern = await pickMidiLoopFile(stepsPerBar);
      if (!pattern) return;
      setCustomMidiForSection(sec, pattern);
      Alert.alert(
        'MIDI Importado!',
        `Pattern "${pattern.name}" (${pattern.bars} comp., ${pattern.hits.length} notas) aplicado em ${sec.toUpperCase()}.`
      );
    } catch (err: any) {
      Alert.alert('Erro ao ler MIDI', err?.message || 'Verifique se o arquivo é um .mid válido.');
    }
  };

  const handleImportClip = async (loop: boolean) => {
    try {
      const clip = await pickAudioClipItem(loop);
      if (!clip) return;
      addAudioClip(clip);
    } catch (err: any) {
      Alert.alert('Erro ao importar áudio', err?.message || 'Não foi possível carregar o áudio.');
    }
  };

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.heading}>Ritmo, Bateria MIDI & Áudios</Text>
        <Text style={styles.subheading}>
          Controle estilo teclado arranjador com Kits de Bateria MIDI + disparadores de áudio avulso.
        </Text>

        {/* Arranger Control Deck */}
        <ArrangerDeck />

        {/* BPM & Compasso */}
        <View style={[styles.card, { marginTop: 12 }]}>
          <View style={styles.bpmTopRow}>
            <View>
              <Text style={styles.bpmBig}>{loopSettings.bpm}</Text>
              <Text style={styles.bpmSub}>BPM • Compasso {loopSettings.timeSignature}</Text>
            </View>
            <TouchableOpacity style={styles.tapBtn} onPress={tapTempo}>
              <Ionicons name="hand-left-outline" size={16} color={THEME.primary} />
              <Text style={styles.tapBtnText}>TAP TEMPO</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.bpmAdjustRow}>
            {[-5, -1, 1, 5].map((delta) => (
              <TouchableOpacity
                key={delta}
                style={styles.bpmStepBtn}
                onPress={() => adjustBpm(delta)}
              >
                <Text style={styles.bpmStepText}>{delta > 0 ? `+${delta}` : delta}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.tsRow}>
            {TIME_SIGS.map((ts) => {
              const selected = loopSettings.timeSignature === ts;
              return (
                <TouchableOpacity
                  key={ts}
                  style={[styles.tsBtn, selected && styles.tsBtnActive]}
                  onPress={() => updateLoopSettings({ timeSignature: ts })}
                >
                  <Text style={[styles.tsText, selected && { color: '#080A0F' }]}>{ts}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.subRow}>
            <View>
              <Text style={styles.subTitle}>Subdivisão em Colcheias (1/8)</Text>
              <Text style={styles.subDesc}>Adiciona contratempo suave no metrônomo</Text>
            </View>
            <Switch
              value={loopSettings.subdivision}
              onValueChange={(subdivision) => updateLoopSettings({ subdivision })}
              trackColor={{ false: '#262F45', true: 'rgba(56,189,248,0.5)' }}
              thumbColor={loopSettings.subdivision ? THEME.cyan : '#94A3B8'}
            />
          </View>
        </View>

        {/* Drum Kits for MIDI Loops */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Kits de bateria (sons dos loops)</Text>
          <Text style={styles.cardHint}>
            O kit escolhido fornece os sons para os pacotes de loop e padrões MIDI.
          </Text>
          {[
            { id: null, name: 'Sons internos', quality: 'WAV padrão' },
            ...DRUM_KIT_PACKAGES.map((kit) => ({
              id: kit.id,
              name: kit.name,
              quality: kit.quality,
            })),
          ].map((kit) => {
            const active = sequencer.activeDrumKitPackageId === kit.id;
            return (
              <TouchableOpacity
                key={kit.id ?? 'builtin'}
                style={[styles.grooveRow, active && styles.grooveRowActive]}
                onPress={() => updateSequencer({ activeDrumKitPackageId: kit.id })}
              >
                <Ionicons
                  name="musical-note-outline"
                  size={18}
                  color={active ? THEME.primary : THEME.textMuted}
                />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.grooveTitle, active && { color: '#FFF' }]}>{kit.name}</Text>
                  <Text style={styles.grooveDesc}>{kit.quality}</Text>
                </View>
                {active && <Ionicons name="checkmark-circle" size={20} color={THEME.primary} />}
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Pacote de loop</Text>
          <Text style={styles.cardHint}>
            Escolha um arranjo. INTRO, MAIN A, MAIN B, FILL e END usam o kit de bateria selecionado.
          </Text>
          {[
            { id: null, name: 'Grooves internos', bpmPreview: null },
            ...LOOP_PACKAGES.map((loop) => ({
              id: loop.id,
              name: loop.name,
              bpmPreview: loop.bpmPreview,
            })),
          ].map((loop) => {
            const active = sequencer.activeLoopPackageId === loop.id;
            return (
              <TouchableOpacity
                key={loop.id ?? 'builtin'}
                style={[styles.grooveRow, active && styles.grooveRowActive]}
                onPress={() => updateSequencer({ activeLoopPackageId: loop.id })}
              >
                <Ionicons
                  name="pulse-outline"
                  size={18}
                  color={active ? THEME.primary : THEME.textMuted}
                />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.grooveTitle, active && { color: '#FFF' }]}>{loop.name}</Text>
                  <Text style={styles.grooveDesc}>
                    {loop.bpmPreview === null ? 'Padrões integrados' : `BPM sugerido: ${loop.bpmPreview}`}
                  </Text>
                </View>
                {active && <Ionicons name="checkmark-circle" size={20} color={THEME.primary} />}
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Internal drum profile, used when a selected kit has no matching sample */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Perfil de sons internos</Text>
          {DRUM_KITS.map((dk) => {
            const active = sequencer.drumKitId === dk.id;
            return (
              <TouchableOpacity
                key={dk.id}
                style={[styles.grooveRow, active && styles.grooveRowActive]}
                onPress={() => updateSequencer({ drumKitId: dk.id })}
              >
                <Ionicons
                  name="musical-note-outline"
                  size={18}
                  color={active ? THEME.primary : THEME.textMuted}
                />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.grooveTitle, active && { color: '#FFF' }]}>{dk.name}</Text>
                  <Text style={styles.grooveDesc}>{dk.desc}</Text>
                </View>
                {active && <Ionicons name="checkmark-circle" size={20} color={THEME.primary} />}
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Custom MIDI Loop (.mid) Slots per Section */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Loops MIDI Personalizados (.mid)</Text>
          <Text style={styles.cardHint}>
            Opcional: importe arquivos .mid de bateria para substituir o padrão interno de cada seção.
          </Text>
          <View style={styles.midiGrid}>
            {MIDI_SECTIONS.map((sec) => {
              const pat = sequencer.customMidiPatterns?.[sec.id];
              return (
                <View key={sec.id} style={styles.midiRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.midiSecLabel}>{sec.label}</Text>
                    <Text style={styles.midiPatName} numberOfLines={1}>
                      {pat ? `${pat.name} (${pat.bars}c)` : 'Padrão MIDI interno'}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.midiImportBtn}
                    onPress={() => void handleImportMidi(sec.id)}
                  >
                    <Text style={styles.midiImportText}>Importar .MID</Text>
                  </TouchableOpacity>
                  {pat && (
                    <TouchableOpacity
                      style={styles.midiClearBtn}
                      onPress={() => setCustomMidiForSection(sec.id, null)}
                    >
                      <Ionicons name="close" size={16} color={THEME.danger} />
                    </TouchableOpacity>
                  )}
                </View>
              );
            })}
          </View>
        </View>

        {/* Disparadores de Áudio Avulso (Sem Loop) & Audio Loops */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Disparadores de Áudio (One-Shot & Audio Loops)</Text>
          <Text style={styles.cardHint}>
            Dispare falas, intros gravadas, risers ou loops em áudio sem depender de MIDI.
          </Text>

          <View style={styles.clipAddRow}>
            <TouchableOpacity
              style={styles.clipAddBtn}
              onPress={() => void handleImportClip(false)}
            >
              <Ionicons name="flash-outline" size={16} color="#080A0F" />
              <Text style={styles.clipAddText}>+ Áudio Avulso (Sem Loop)</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.clipAddBtn, styles.clipAddBtnAlt]}
              onPress={() => void handleImportClip(true)}
            >
              <Ionicons name="repeat" size={16} color={THEME.cyan} />
              <Text style={[styles.clipAddText, { color: THEME.cyan }]}>+ Loop em Áudio</Text>
            </TouchableOpacity>
          </View>

          {audioClips.length === 0 ? (
            <Text style={styles.emptyClips}>Nenhum áudio avulso importado ainda.</Text>
          ) : (
            audioClips.map((clip) => {
              const playing = activeClipIds.includes(clip.id);
              return (
                <View key={clip.id} style={[styles.clipCard, playing && styles.clipCardPlaying]}>
                  <View style={styles.clipTop}>
                    <TouchableOpacity
                      style={styles.clipPlayArea}
                      onPress={() => toggleAudioClip(clip)}
                    >
                      <Ionicons
                        name={playing ? 'stop-circle' : 'play-circle'}
                        size={28}
                        color={playing ? THEME.emerald : THEME.primary}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.clipTitle} numberOfLines={1}>
                          {clip.name}
                        </Text>
                        <Text style={styles.clipTag}>
                          {clip.loop ? 'LOOP EM ÁUDIO' : 'ÁUDIO AVULSO (PARA AO FIM)'}
                        </Text>
                      </View>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.clipModeBtn}
                      onPress={() => updateAudioClip(clip.id, { loop: !clip.loop })}
                    >
                      <Text style={styles.clipModeText}>{clip.loop ? 'Loop' : '1x'}</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.clipDelBtn}
                      onPress={() => removeAudioClip(clip.id)}
                    >
                      <Ionicons name="trash-outline" size={16} color={THEME.danger} />
                    </TouchableOpacity>
                  </View>

                  <RangeSlider
                    value={clip.volume}
                    min={0}
                    max={1}
                    step={0.02}
                    accentColor={playing ? THEME.emerald : THEME.cyan}
                    onChange={(v) => updateAudioClip(clip.id, { volume: v })}
                  />
                </View>
              );
            })
          )}
        </View>

        {/* Built-in Groove Style */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Estilo do Groove Interno</Text>
          {GROOVES.map((g) => {
            const active = loopSettings.groove === g.id;
            return (
              <TouchableOpacity
                key={g.id}
                style={[styles.grooveRow, active && styles.grooveRowActive]}
                onPress={() => updateLoopSettings({ groove: g.id })}
              >
                <Ionicons
                  name={g.icon}
                  size={20}
                  color={active ? THEME.primary : THEME.textMuted}
                />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.grooveTitle, active && { color: '#FFF' }]}>{g.title}</Text>
                  <Text style={styles.grooveDesc}>{g.desc}</Text>
                </View>
                {active && <Ionicons name="checkmark-circle" size={20} color={THEME.primary} />}
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Volumes */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Volumes Independentes</Text>

          <View style={styles.volHeader}>
            <Text style={styles.volLabel}>Volume do Click (Metrônomo)</Text>
            <Text style={styles.volVal}>{Math.round(loopSettings.clickVolume * 100)}%</Text>
          </View>
          <RangeSlider
            value={loopSettings.clickVolume}
            min={0}
            max={1}
            step={0.01}
            accentColor={THEME.cyan}
            onChange={(clickVolume) => updateLoopSettings({ clickVolume })}
          />

          <View style={[styles.volHeader, { marginTop: 8 }]}>
            <Text style={styles.volLabel}>Volume da Bateria / Loops</Text>
            <Text style={[styles.volVal, { color: THEME.primary }]}>
              {Math.round(loopSettings.grooveVolume * 100)}%
            </Text>
          </View>
          <RangeSlider
            value={loopSettings.grooveVolume}
            min={0}
            max={1}
            step={0.01}
            accentColor={THEME.primary}
            onChange={(grooveVolume) => updateLoopSettings({ grooveVolume })}
          />
        </View>
      </ScrollView>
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
    fontSize: 21,
    fontWeight: '800',
  },
  subheading: {
    color: THEME.textMuted,
    fontSize: 12,
    marginTop: 4,
    marginBottom: 12,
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
    marginBottom: 8,
  },
  cardHint: {
    color: THEME.textMuted,
    fontSize: 11,
    marginBottom: 10,
    lineHeight: 16,
  },
  bpmTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  bpmBig: {
    color: THEME.text,
    fontSize: 38,
    fontWeight: '800',
    letterSpacing: -1,
  },
  bpmSub: {
    color: THEME.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  tapBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: THEME.primarySoft,
    borderWidth: 1,
    borderColor: THEME.primary,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  tapBtnText: {
    color: THEME.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  bpmAdjustRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  bpmStepBtn: {
    flex: 1,
    backgroundColor: THEME.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: 'center',
  },
  bpmStepText: {
    color: THEME.text,
    fontSize: 13,
    fontWeight: '700',
  },
  tsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  tsBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: THEME.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.border,
    alignItems: 'center',
  },
  tsBtnActive: {
    backgroundColor: THEME.cyan,
    borderColor: THEME.cyan,
  },
  tsText: {
    color: THEME.text,
    fontSize: 13,
    fontWeight: '800',
  },
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  subTitle: {
    color: THEME.text,
    fontSize: 13,
    fontWeight: '700',
  },
  subDesc: {
    color: THEME.textMuted,
    fontSize: 11,
  },
  grooveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 11,
    borderRadius: 12,
    backgroundColor: THEME.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.border,
    marginBottom: 7,
  },
  grooveRowActive: {
    borderColor: `${THEME.primary}88`,
    backgroundColor: THEME.primarySoft,
  },
  grooveTitle: {
    color: THEME.text,
    fontSize: 13,
    fontWeight: '700',
  },
  grooveDesc: {
    color: THEME.textMuted,
    fontSize: 11,
  },
  midiGrid: {
    gap: 7,
  },
  midiRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: THEME.surfaceElevated,
    borderRadius: 10,
    padding: 9,
  },
  midiSecLabel: {
    color: THEME.text,
    fontSize: 12,
    fontWeight: '800',
  },
  midiPatName: {
    color: THEME.textMuted,
    fontSize: 11,
  },
  midiImportBtn: {
    backgroundColor: THEME.surfaceHighlight,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  midiImportText: {
    color: THEME.cyan,
    fontSize: 11,
    fontWeight: '800',
  },
  midiClearBtn: {
    padding: 5,
    borderRadius: 7,
    backgroundColor: THEME.dangerSoft,
  },
  clipAddRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  clipAddBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: THEME.primary,
    borderRadius: 10,
    paddingVertical: 10,
  },
  clipAddBtnAlt: {
    backgroundColor: THEME.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.cyan,
  },
  clipAddText: {
    color: '#080A0F',
    fontSize: 11,
    fontWeight: '800',
  },
  emptyClips: {
    color: THEME.textDim,
    fontSize: 12,
    textAlign: 'center',
    paddingVertical: 10,
  },
  clipCard: {
    backgroundColor: THEME.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 12,
    padding: 10,
    marginBottom: 8,
  },
  clipCardPlaying: {
    borderColor: THEME.emerald,
    backgroundColor: 'rgba(16,185,129,0.12)',
  },
  clipTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  clipPlayArea: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  clipTitle: {
    color: THEME.text,
    fontSize: 13,
    fontWeight: '700',
  },
  clipTag: {
    color: THEME.textMuted,
    fontSize: 10,
    fontWeight: '700',
  },
  clipModeBtn: {
    backgroundColor: THEME.surfaceHighlight,
    borderRadius: 7,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  clipModeText: {
    color: THEME.cyan,
    fontSize: 11,
    fontWeight: '800',
  },
  clipDelBtn: {
    padding: 6,
    borderRadius: 7,
    backgroundColor: THEME.dangerSoft,
  },
  volHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  volLabel: {
    color: THEME.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  volVal: {
    color: THEME.cyan,
    fontSize: 12,
    fontWeight: '800',
  },
});
