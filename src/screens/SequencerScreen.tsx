import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { RangeSlider } from '../components/RangeSlider';
import { THEME } from '../constants/theme';
import { usePads } from '../context/PadsContext';
import { SEQUENCER_TEMPLATES } from '../data/presets';
import type {
  ArrangerSectionId,
  FillTargetMode,
  PadSyncTargetTab,
  SequenceStep,
  TimeSignatureId,
} from '../types/audio';

const SECTION_OPTIONS: { id: ArrangerSectionId; label: string; color: string }[] = [
  { id: 'intro', label: 'INTRO', color: THEME.purple },
  { id: 'mainA', label: 'MAIN A', color: THEME.cyan },
  { id: 'mainB', label: 'MAIN B', color: THEME.primary },
  { id: 'fill', label: 'FILL', color: '#FB923C' },
  { id: 'end', label: 'END', color: THEME.danger },
];

const BAR_CHOICES = [0, 1, 2, 4, 8];
const TIME_SIGS: TimeSignatureId[] = ['4/4', '3/4', '6/8', '2/4'];

const FILL_TARGETS: { id: FillTargetMode; label: string }[] = [
  { id: 'alternate', label: 'Alternar A ↔ B' },
  { id: 'mainA', label: 'Ir p/ Main A' },
  { id: 'mainB', label: 'Ir p/ Main B' },
  { id: 'stay', label: 'Manter atual' },
];

const TARGET_TABS: { id: PadSyncTargetTab; label: string }[] = [
  { id: 'stay', label: 'Manter aba' },
  { id: 'dual', label: 'Pad + Loops' },
  { id: 'stage', label: 'Só Pads' },
  { id: 'loops', label: 'Só Loops' },
];

export const SequencerScreen: React.FC = () => {
  const {
    loopSettings,
    sequencer,
    arrangerState,
    isLoopRunning,
    syncCountdownSec,
    updateLoopSettings,
    updateSequencer,
    startLoop,
    stopLoop,
    advanceSequenceStep,
    tapTempo,
    cancelSyncCountdown,
  } = usePads();

  const updateStep = (idx: number, patch: Partial<SequenceStep>) => {
    const next = sequencer.steps.map((s, i) => (i === idx ? { ...s, ...patch } : s));
    updateSequencer({ steps: next });
  };

  const moveStep = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= sequencer.steps.length) return;
    const copy = [...sequencer.steps];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    updateSequencer({ steps: copy });
  };

  const removeStep = (idx: number) => {
    if (sequencer.steps.length <= 1) return;
    updateSequencer({ steps: sequencer.steps.filter((_, i) => i !== idx) });
  };

  const addStep = (section: ArrangerSectionId) => {
    const defaultBars = section === 'mainA' || section === 'mainB' ? 0 : 1;
    const newStep: SequenceStep = {
      id: `seq-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      section,
      bars: defaultBars,
      stopAfter: section === 'end',
    };
    updateSequencer({ steps: [...sequencer.steps, newStep] });
  };

  const cycleSection = (idx: number) => {
    const cur = sequencer.steps[idx].section;
    const curPos = SECTION_OPTIONS.findIndex((o) => o.id === cur);
    const nextSec = SECTION_OPTIONS[(curPos + 1) % SECTION_OPTIONS.length].id;
    const nextBars =
      nextSec === 'mainA' || nextSec === 'mainB' ? 0 : Math.max(1, sequencer.steps[idx].bars || 1);
    updateStep(idx, {
      section: nextSec,
      bars: nextBars,
      stopAfter: nextSec === 'end',
    });
  };

  const cycleBars = (idx: number) => {
    const step = sequencer.steps[idx];
    if (step.section === 'end' || step.stopAfter) {
      const finite = [1, 2, 4, 8];
      const pos = finite.indexOf(step.bars || 1);
      updateStep(idx, { bars: finite[(pos + 1) % finite.length] });
      return;
    }
    const curPos = BAR_CHOICES.indexOf(step.bars);
    const nextBars = BAR_CHOICES[(curPos + 1) % BAR_CHOICES.length];
    updateStep(idx, { bars: nextBars });
  };

  const toggleStopAfter = (idx: number) => {
    const step = sequencer.steps[idx];
    const nextStop = !step.stopAfter;
    updateStep(idx, {
      stopAfter: nextStop,
      bars: nextStop ? Math.max(1, step.bars || 1) : step.bars,
    });
  };

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.heading}>Sequenciador & Automação</Text>
        <Text style={styles.subheading}>
          Configure BPM, atraso após o Play no Pad (ex: 5s), aba de destino e sequência de blocos (Loop ∞ ou Rodar e Parar).
        </Text>

        {/* BPM & Compasso direto no Sequenciador */}
        <View style={styles.card}>
          <View style={styles.bpmHeader}>
            <View>
              <Text style={styles.cardTitle}>BPM & Compasso da Sequência</Text>
              <Text style={styles.bpmReadout}>
                {loopSettings.bpm} BPM • {loopSettings.timeSignature}
              </Text>
            </View>
            <TouchableOpacity style={styles.tapBtn} onPress={tapTempo}>
              <Text style={styles.tapText}>TAP</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.bpmRow}>
            {[-5, -1, 1, 5].map((d) => (
              <TouchableOpacity
                key={d}
                style={styles.bpmBtn}
                onPress={() =>
                  updateLoopSettings({ bpm: Math.max(40, Math.min(220, loopSettings.bpm + d)) })
                }
              >
                <Text style={styles.bpmBtnText}>{d > 0 ? `+${d}` : d}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.tsRow}>
            {TIME_SIGS.map((ts) => {
              const active = loopSettings.timeSignature === ts;
              return (
                <TouchableOpacity
                  key={ts}
                  style={[styles.tsChip, active && styles.tsChipActive]}
                  onPress={() => updateLoopSettings({ timeSignature: ts })}
                >
                  <Text style={[styles.tsText, active && { color: '#080A0F' }]}>{ts}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Sync Pad -> Sequencer with 5s Delay & Target Tab */}
        <View style={styles.card}>
          <View style={styles.switchRow}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={styles.switchTitle}>Iniciar Sequência ao dar Play no Pad</Text>
              <Text style={styles.switchDesc}>
                Quando você inicia o Pad, aguarda o tempo abaixo e dispara o Sequenciador.
              </Text>
            </View>
            <Switch
              value={sequencer.syncStartWithPad}
              onValueChange={(syncStartWithPad) => updateSequencer({ syncStartWithPad })}
              trackColor={{ false: '#262F45', true: 'rgba(16,185,129,0.5)' }}
              thumbColor={sequencer.syncStartWithPad ? THEME.emerald : '#94A3B8'}
            />
          </View>

          {sequencer.syncStartWithPad && (
            <View style={{ marginTop: 12 }}>
              <View style={styles.rowBetween}>
                <Text style={styles.cardSubLabel}>Atraso após iniciar o Pad</Text>
                <Text style={styles.delayVal}>{sequencer.syncDelaySec}s</Text>
              </View>
              <RangeSlider
                value={sequencer.syncDelaySec}
                min={0}
                max={10}
                step={1}
                accentColor={THEME.emerald}
                onChange={(v) => updateSequencer({ syncDelaySec: Math.round(v) })}
              />
              <View style={styles.delayPresets}>
                {[0, 3, 5, 8, 10].map((sec) => (
                  <TouchableOpacity
                    key={sec}
                    style={[
                      styles.delayChip,
                      sequencer.syncDelaySec === sec && styles.delayChipActive,
                    ]}
                    onPress={() => updateSequencer({ syncDelaySec: sec })}
                  >
                    <Text
                      style={[
                        styles.delayChipText,
                        sequencer.syncDelaySec === sec && { color: '#080A0F' },
                      ]}
                    >
                      {sec === 0 ? 'Imediato' : `${sec}s`}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}

          {syncCountdownSec !== null && (
            <View style={styles.countdownPill}>
              <Text style={styles.countdownPillText}>
                Disparando sequência em {syncCountdownSec}s...
              </Text>
              <TouchableOpacity onPress={cancelSyncCountdown}>
                <Text style={styles.cancelCdText}>Cancelar</Text>
              </TouchableOpacity>
            </View>
          )}

          <Text style={[styles.cardSubLabel, { marginTop: 14 }]}>
            Ao iniciar o Sequenciador, ir para a aba:
          </Text>
          <View style={styles.fillRow}>
            {TARGET_TABS.map((t) => {
              const active = sequencer.targetTabOnSync === t.id;
              return (
                <TouchableOpacity
                  key={t.id}
                  style={[styles.fillChip, active && styles.tabChipActive]}
                  onPress={() => updateSequencer({ targetTabOnSync: t.id })}
                >
                  <Text style={[styles.fillChipText, active && { color: '#080A0F' }]}>
                    {t.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View
            style={[
              styles.switchRow,
              { marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: THEME.border },
            ]}
          >
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={styles.switchTitle}>END também encerra o Pad</Text>
              <Text style={styles.switchDesc}>
                Quando a seção END termina, faz Fade Out suave no Pad automaticamente.
              </Text>
            </View>
            <Switch
              value={sequencer.endFadesPad}
              onValueChange={(endFadesPad) => updateSequencer({ endFadesPad })}
              trackColor={{ false: '#262F45', true: 'rgba(239,68,68,0.5)' }}
              thumbColor={sequencer.endFadesPad ? THEME.danger : '#94A3B8'}
            />
          </View>

          <Text style={[styles.cardSubLabel, { marginTop: 14 }]}>Após clicar em FILL (Virada):</Text>
          <View style={styles.fillRow}>
            {FILL_TARGETS.map((ft) => {
              const active = sequencer.fillTarget === ft.id;
              return (
                <TouchableOpacity
                  key={ft.id}
                  style={[styles.fillChip, active && styles.fillChipActive]}
                  onPress={() => updateSequencer({ fillTarget: ft.id })}
                >
                  <Text style={[styles.fillChipText, active && { color: '#080A0F' }]}>
                    {ft.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Sequence Templates */}
        <Text style={styles.sectionHeader}>Modelos Prontos</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tplRow}>
          {SEQUENCER_TEMPLATES.map((tpl) => (
            <TouchableOpacity
              key={tpl.id}
              style={styles.tplCard}
              onPress={() => updateSequencer({ steps: tpl.steps.map((s) => ({ ...s })) })}
            >
              <Text style={styles.tplTitle}>{tpl.name}</Text>
              <Text style={styles.tplDesc} numberOfLines={2}>
                {tpl.desc}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* Live Sequence Transport */}
        <View style={styles.transportBar}>
          <TouchableOpacity
            style={[styles.testBtn, isLoopRunning && { backgroundColor: THEME.danger }]}
            onPress={() => (isLoopRunning ? stopLoop() : startLoop())}
          >
            <Ionicons name={isLoopRunning ? 'stop' : 'play'} size={17} color="#FFF" />
            <Text style={styles.testBtnText}>
              {isLoopRunning ? 'Parar Sequência' : 'Testar do Passo 1'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.nextBtn} onPress={advanceSequenceStep}>
            <Ionicons name="play-skip-forward" size={17} color="#080A0F" />
            <Text style={styles.nextBtnText}>Próximo Bloco</Text>
          </TouchableOpacity>
        </View>

        {/* Ordered Sequence Steps */}
        <Text style={styles.sectionHeader}>Blocos da Sequência</Text>
        {sequencer.steps.map((step, idx) => {
          const meta = SECTION_OPTIONS.find((o) => o.id === step.section) ?? SECTION_OPTIONS[1];
          const isCurrent = isLoopRunning && arrangerState.currentStepIndex === idx;

          return (
            <View
              key={step.id}
              style={[
                styles.stepCard,
                isCurrent && { borderColor: meta.color, backgroundColor: `${meta.color}1C` },
              ]}
            >
              <View style={styles.stepTopRow}>
                <View style={[styles.stepNum, { backgroundColor: `${meta.color}28` }]}>
                  <Text style={[styles.stepNumText, { color: meta.color }]}>{idx + 1}</Text>
                </View>

                <TouchableOpacity
                  style={[styles.secBadge, { borderColor: meta.color }]}
                  onPress={() => cycleSection(idx)}
                >
                  <Text style={[styles.secBadgeText, { color: meta.color }]}>{meta.label}</Text>
                  <Ionicons name="swap-vertical" size={12} color={meta.color} />
                </TouchableOpacity>

                <TouchableOpacity style={styles.barsBtn} onPress={() => cycleBars(idx)}>
                  <Text style={styles.barsText}>
                    {step.bars === 0 && !step.stopAfter
                      ? 'Loop ∞'
                      : `${Math.max(1, step.bars)} ${
                          Math.max(1, step.bars) === 1 ? 'comp.' : 'comp.'
                        }`}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.stopAfterChip, step.stopAfter && styles.stopAfterChipOn]}
                  onPress={() => toggleStopAfter(idx)}
                >
                  <Text
                    style={[
                      styles.stopAfterText,
                      step.stopAfter && { color: '#FFF' },
                    ]}
                  >
                    {step.stopAfter ? 'Para ao fim' : 'Continua'}
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={styles.stepActions}>
                <TouchableOpacity style={styles.iconBtn} onPress={() => moveStep(idx, -1)}>
                  <Ionicons name="chevron-up" size={15} color={THEME.textMuted} />
                </TouchableOpacity>
                <TouchableOpacity style={styles.iconBtn} onPress={() => moveStep(idx, 1)}>
                  <Ionicons name="chevron-down" size={15} color={THEME.textMuted} />
                </TouchableOpacity>
                <TouchableOpacity style={styles.iconBtn} onPress={() => removeStep(idx)}>
                  <Ionicons name="trash-outline" size={15} color={THEME.danger} />
                </TouchableOpacity>
              </View>
            </View>
          );
        })}

        {/* Add Step */}
        <View style={styles.addCard}>
          <Text style={styles.addTitle}>Adicionar bloco na sequência:</Text>
          <View style={styles.addRow}>
            {SECTION_OPTIONS.map((opt) => (
              <TouchableOpacity
                key={opt.id}
                style={[styles.addChip, { borderColor: `${opt.color}88` }]}
                onPress={() => addStep(opt.id)}
              >
                <Ionicons name="add" size={14} color={opt.color} />
                <Text style={[styles.addChipText, { color: opt.color }]}>{opt.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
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
    fontSize: 22,
    fontWeight: '800',
  },
  subheading: {
    color: THEME.textMuted,
    fontSize: 12,
    marginTop: 4,
    marginBottom: 14,
    lineHeight: 17,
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
    fontSize: 14,
    fontWeight: '800',
  },
  bpmHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  bpmReadout: {
    color: THEME.primary,
    fontSize: 22,
    fontWeight: '800',
    marginTop: 2,
  },
  tapBtn: {
    backgroundColor: THEME.primarySoft,
    borderWidth: 1,
    borderColor: THEME.primary,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  tapText: {
    color: THEME.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  bpmRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  bpmBtn: {
    flex: 1,
    backgroundColor: THEME.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 9,
    paddingVertical: 8,
    alignItems: 'center',
  },
  bpmBtnText: {
    color: THEME.text,
    fontSize: 13,
    fontWeight: '700',
  },
  tsRow: {
    flexDirection: 'row',
    gap: 7,
  },
  tsChip: {
    flex: 1,
    backgroundColor: THEME.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 9,
    paddingVertical: 8,
    alignItems: 'center',
  },
  tsChipActive: {
    backgroundColor: THEME.cyan,
    borderColor: THEME.cyan,
  },
  tsText: {
    color: THEME.text,
    fontSize: 12,
    fontWeight: '800',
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
    lineHeight: 15,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardSubLabel: {
    color: THEME.textMuted,
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 6,
  },
  delayVal: {
    color: THEME.emerald,
    fontSize: 14,
    fontWeight: '800',
  },
  delayPresets: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 4,
  },
  delayChip: {
    flex: 1,
    backgroundColor: THEME.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 8,
    paddingVertical: 6,
    alignItems: 'center',
  },
  delayChipActive: {
    backgroundColor: THEME.emerald,
    borderColor: THEME.emerald,
  },
  delayChipText: {
    color: THEME.text,
    fontSize: 11,
    fontWeight: '700',
  },
  countdownPill: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: THEME.primarySoft,
    borderWidth: 1,
    borderColor: THEME.primary,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 10,
  },
  countdownPillText: {
    color: THEME.text,
    fontSize: 12,
    fontWeight: '700',
  },
  cancelCdText: {
    color: THEME.danger,
    fontSize: 12,
    fontWeight: '800',
  },
  fillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  fillChip: {
    backgroundColor: THEME.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  fillChipActive: {
    backgroundColor: '#FB923C',
    borderColor: '#FB923C',
  },
  tabChipActive: {
    backgroundColor: THEME.cyan,
    borderColor: THEME.cyan,
  },
  fillChipText: {
    color: THEME.text,
    fontSize: 11,
    fontWeight: '700',
  },
  sectionHeader: {
    color: THEME.text,
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 8,
  },
  tplRow: {
    gap: 8,
    marginBottom: 14,
  },
  tplCard: {
    width: 195,
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 13,
    padding: 11,
  },
  tplTitle: {
    color: THEME.primary,
    fontSize: 12,
    fontWeight: '800',
  },
  tplDesc: {
    color: THEME.textMuted,
    fontSize: 11,
    marginTop: 3,
    lineHeight: 15,
  },
  transportBar: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  testBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: THEME.emerald,
    borderRadius: 12,
    paddingVertical: 12,
  },
  testBtnText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '800',
  },
  nextBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: THEME.primary,
    borderRadius: 12,
    paddingVertical: 12,
  },
  nextBtnText: {
    color: '#080A0F',
    fontSize: 12,
    fontWeight: '800',
  },
  stepCard: {
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 13,
    padding: 10,
    marginBottom: 8,
    gap: 8,
  },
  stepTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  stepNum: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumText: {
    fontSize: 12,
    fontWeight: '800',
  },
  secBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 9,
    paddingVertical: 6,
    backgroundColor: THEME.surfaceElevated,
  },
  secBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  barsBtn: {
    flex: 1,
    backgroundColor: THEME.surfaceElevated,
    borderRadius: 9,
    paddingVertical: 6,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  barsText: {
    color: THEME.text,
    fontSize: 11,
    fontWeight: '700',
  },
  stopAfterChip: {
    backgroundColor: THEME.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  stopAfterChipOn: {
    backgroundColor: THEME.danger,
    borderColor: THEME.danger,
  },
  stopAfterText: {
    color: THEME.textMuted,
    fontSize: 10,
    fontWeight: '800',
  },
  stepActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 6,
  },
  iconBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: THEME.surfaceElevated,
  },
  addCard: {
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 14,
    padding: 12,
    marginTop: 6,
  },
  addTitle: {
    color: THEME.textMuted,
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 8,
  },
  addRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  addChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: THEME.surfaceElevated,
  },
  addChipText: {
    fontSize: 11,
    fontWeight: '800',
  },
});
