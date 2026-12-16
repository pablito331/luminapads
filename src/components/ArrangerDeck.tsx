import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { getBeatsPerBar } from '../audio/LoopEngine';
import { THEME } from '../constants/theme';
import { usePads } from '../context/PadsContext';
import { DRUM_KIT_PACKAGES } from '../data/drumKitPackages';
import { LOOP_PACKAGES } from '../data/loopPackages';
import type { ArrangerSectionId, FillTargetMode } from '../types/audio';

interface ArrangerDeckProps {
  compact?: boolean;
}

const SECTION_META: Record<
  ArrangerSectionId,
  { label: string; sub: string; color: string; icon: keyof typeof Ionicons.glyphMap }
> = {
  intro: { label: 'INTRO', sub: 'Entrada', color: THEME.purple, icon: 'enter-outline' },
  mainA: { label: 'MAIN A', sub: 'Loop Base', color: THEME.cyan, icon: 'repeat' },
  mainB: { label: 'MAIN B', sub: 'Loop Cheio', color: THEME.primary, icon: 'flame-outline' },
  mainC: { label: 'MAIN C', sub: 'Variação C', color: '#A78BFA', icon: 'sparkles-outline' },
  mainD: { label: 'MAIN D', sub: 'Variação D', color: '#F472B6', icon: 'flash-outline' },
  fill: { label: 'FILL 1', sub: 'Virada', color: '#FB923C', icon: 'flash-outline' },
  fill2: { label: 'FILL 2', sub: 'Tipo de virada 2', color: '#FBBF24', icon: 'return-down-forward-outline' },
  end: { label: 'END', sub: 'Final', color: THEME.danger, icon: 'flag-outline' },
};

const LOOP_CHOICES = [
  { id: null, name: 'Internos' },
  ...LOOP_PACKAGES.map(({ id, name }) => ({ id, name })),
];

const DRUM_KIT_CHOICES = [
  { id: null, name: 'Interno' },
  ...DRUM_KIT_PACKAGES.map(({ id, name }) => ({ id, name })),
];

const FILL_TARGET_CHOICES: { id: FillTargetMode; label: string }[] = [
  { id: 'alternate', label: 'AUTO' },
  { id: 'mainA', label: 'A' },
  { id: 'mainB', label: 'B' },
  { id: 'mainC', label: 'C' },
  { id: 'mainD', label: 'D' },
  { id: 'stay', label: 'FICA' },
];

const VARIANT_SECTIONS: { id: ArrangerSectionId; label: string }[] = [
  { id: 'intro', label: 'INTRO' },
  { id: 'fill', label: 'FILL' },
  { id: 'fill2', label: 'FILL 2' },
  { id: 'end', label: 'END' },
];

export const ArrangerDeck: React.FC<ArrangerDeckProps> = ({ compact = false }) => {
  const {
    loopSettings,
    sequencer,
    isLoopRunning,
    beatInfo,
    arrangerState,
    toggleLoop,
    triggerSection,
    updateLoopSettings,
    updateSequencer,
    tapTempo,
  } = usePads();

  const beatsPerBar = getBeatsPerBar(loopSettings.timeSignature);
  const currentMeta = SECTION_META[arrangerState.currentSection];
  const activeLoopPackage = LOOP_PACKAGES.find(
    (item) => item.id === sequencer.activeLoopPackageId
  );

  const renderSectionBtn = (id: ArrangerSectionId, flex = 1) => {
    const meta = SECTION_META[id];
    const isActive = isLoopRunning && arrangerState.currentSection === id;
    const isQueued = isLoopRunning && arrangerState.queuedSection === id;

    return (
      <TouchableOpacity
        key={id}
        style={[
          styles.secBtn,
          compact && styles.secBtnCompact,
          { flex },
          isActive && {
            backgroundColor: meta.color,
            borderColor: meta.color,
          },
          isQueued && {
            borderColor: meta.color,
            backgroundColor: `${meta.color}28`,
          },
        ]}
        onPress={() => triggerSection(id)}
        activeOpacity={0.72}
      >
        {isQueued && (
          <View style={[styles.queuedTag, { backgroundColor: meta.color }]}>
            <Text style={styles.queuedText}>PRÓX</Text>
          </View>
        )}
        <Ionicons
          name={meta.icon}
          size={compact ? 15 : 18}
          color={isActive ? '#080A0F' : meta.color}
        />
        <Text
          style={[
            styles.secLabel,
            compact && styles.secLabelCompact,
            isActive && { color: '#080A0F' },
          ]}
        >
          {meta.label}
        </Text>
        {!compact && (
          <Text style={[styles.secSub, isActive && { color: 'rgba(8,10,15,0.75)' }]}>
            {meta.sub}
          </Text>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <View style={[styles.card, compact && styles.cardCompact]}>
      {/* Header: Status + Beat LEDs + BPM Tap */}
      <View style={styles.headerRow}>
        <View style={styles.statusGroup}>
          <View
            style={[
              styles.liveBadge,
              {
                borderColor: isLoopRunning ? currentMeta.color : THEME.border,
                backgroundColor: isLoopRunning ? `${currentMeta.color}22` : THEME.surfaceElevated,
              },
            ]}
          >
            <View
              style={[
                styles.dot,
                { backgroundColor: isLoopRunning ? currentMeta.color : THEME.textDim },
              ]}
            />
            <Text style={[styles.liveText, isLoopRunning && { color: currentMeta.color }]}>
              {isLoopRunning
                ? `${currentMeta.label} • C${arrangerState.barInSection}${
                    arrangerState.targetBars > 0 ? `/${arrangerState.targetBars}` : ' ∞'
                  }`
                : 'RITMO PARADO'}
            </Text>
          </View>

          <View style={styles.leds}>
            {Array.from({ length: beatsPerBar }).map((_, idx) => {
              const on = isLoopRunning && beatInfo?.beatIndex === idx;
              return (
                <View
                  key={idx}
                  style={[
                    styles.led,
                    on && (idx === 0 ? styles.ledAccent : styles.ledBeat),
                  ]}
                />
              );
            })}
          </View>
        </View>

        <View style={styles.bpmGroup}>
          <TouchableOpacity
            style={styles.bpmTiny}
            onPress={() => updateLoopSettings({ bpm: Math.max(40, loopSettings.bpm - 1) })}
          >
            <Text style={styles.bpmTinyText}>-</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.tapPill} onPress={tapTempo}>
            <Text style={styles.tapText}>{loopSettings.bpm} BPM</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.bpmTiny}
            onPress={() => updateLoopSettings({ bpm: Math.min(220, loopSettings.bpm + 1) })}
          >
            <Text style={styles.bpmTinyText}>+</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Row 1: INICIAR/PARAR + SYNC PAD + INTRO + END */}
      <View style={styles.row}>
        <TouchableOpacity
          style={[
            styles.startBtn,
            compact && styles.secBtnCompact,
            isLoopRunning ? styles.stopBtn : styles.goBtn,
          ]}
          onPress={toggleLoop}
          activeOpacity={0.78}
        >
          <Ionicons name={isLoopRunning ? 'stop' : 'play'} size={compact ? 17 : 20} color="#FFF" />
          <Text style={[styles.startBtnText, compact && { fontSize: 11 }]}>
            {isLoopRunning ? 'PARAR' : 'INICIAR'}
          </Text>
        </TouchableOpacity>

        {renderSectionBtn('intro', 1)}
        {renderSectionBtn('end', 1)}

        <TouchableOpacity
          style={[
            styles.syncBtn,
            compact && styles.secBtnCompact,
            sequencer.syncStartWithPad && styles.syncBtnOn,
          ]}
          onPress={() => updateSequencer({ syncStartWithPad: !sequencer.syncStartWithPad })}
          activeOpacity={0.75}
        >
          <Ionicons
            name="link"
            size={compact ? 14 : 16}
            color={sequencer.syncStartWithPad ? '#080A0F' : THEME.textMuted}
          />
          <Text
            style={[
              styles.syncText,
              sequencer.syncStartWithPad && { color: '#080A0F' },
            ]}
          >
            SYNC PAD
          </Text>
        </TouchableOpacity>
      </View>

      {/* Arrangement sections */}
      <View style={[styles.row, { marginTop: compact ? 7 : 10 }]}>
        {renderSectionBtn('mainA')}
        {renderSectionBtn('mainB')}
        {renderSectionBtn('mainC')}
        {renderSectionBtn('mainD')}
      </View>
      <View style={[styles.row, { marginTop: compact ? 7 : 10 }]}>
        {renderSectionBtn('fill')}
        {renderSectionBtn('fill2')}
      </View>

      {compact && (
        <View style={styles.quickSelectors}>
          <Text style={styles.quickSelectorLabel}>PACOTE DE LOOP</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.quickOptionRow}
          >
            {LOOP_CHOICES.map((choice) => {
              const selected = sequencer.activeLoopPackageId === choice.id;
              return (
                <TouchableOpacity
                  key={choice.id ?? 'built-in-loop'}
                  style={[styles.quickOption, selected && styles.quickOptionActive]}
                  onPress={() => updateSequencer({ activeLoopPackageId: choice.id })}
                  activeOpacity={0.75}
                >
                  <Text
                    numberOfLines={1}
                    style={[styles.quickOptionText, selected && styles.quickOptionTextActive]}
                  >
                    {choice.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <Text style={styles.quickSelectorLabel}>KIT DE BATERIA PRINCIPAL</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.quickOptionRow}
          >
            {DRUM_KIT_CHOICES.map((choice) => {
              const selected = sequencer.activeDrumKitPackageId === choice.id;
              return (
                <TouchableOpacity
                  key={choice.id ?? 'built-in-drum-kit'}
                  style={[styles.quickOption, selected && styles.quickOptionActive]}
                  onPress={() => updateSequencer({ activeDrumKitPackageId: choice.id })}
                  activeOpacity={0.75}
                >
                  <Text
                    numberOfLines={1}
                    style={[styles.quickOptionText, selected && styles.quickOptionTextActive]}
                  >
                    {choice.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
          <Text style={styles.quickSelectorHint}>
            Loop troca no próximo compasso; o kit troca assim que carregar.
          </Text>
        </View>
      )}

      {activeLoopPackage && (
        <View style={styles.variantSelectors}>
          <Text style={styles.quickSelectorLabel}>VARIAÇÕES DO LOOP</Text>
          {VARIANT_SECTIONS.map(({ id, label }) => {
            const packageSection = id === 'fill2' ? 'fill' : id;
            const variants = activeLoopPackage.sections.filter(
              (item) => item.section === packageSection
            );
            if (variants.length === 0) return null;
            const configured = sequencer.loopSectionVariants?.[id];
            const selected = variants.some((item) => item.variant === configured)
              ? configured
              : variants[0].variant;

            return (
              <View key={id} style={styles.variantRow}>
                <Text style={styles.variantLabel}>{label}</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.variantOptions}
                >
                  {variants.map((item) => {
                    const isSelected = selected === item.variant;
                    return (
                      <TouchableOpacity
                        key={`${id}-${item.variant}`}
                        style={[styles.variantOption, isSelected && styles.variantOptionActive]}
                        onPress={() =>
                          updateSequencer({
                            loopSectionVariants: {
                              ...sequencer.loopSectionVariants,
                              [id]: item.variant,
                            },
                          })
                        }
                        activeOpacity={0.75}
                      >
                        <Text
                          style={[
                            styles.variantOptionText,
                            isSelected && styles.quickOptionTextActive,
                          ]}
                        >
                          {item.variant}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            );
          })}
          <Text style={styles.quickSelectorLabel}>DESTINO POR TIPO DE FILL</Text>
          {Array.from(
            new Set(
              activeLoopPackage.sections
                .filter((item) => item.section === 'fill')
                .map((item) => item.variant)
            )
          ).map((variant) => {
            const targetKey = `${activeLoopPackage.id}:${variant}`;
            const selectedTarget = sequencer.fillVariantTargets?.[targetKey] ?? 'alternate';
            return (
              <View key={`fill-target-${targetKey}`} style={styles.variantRow}>
                <Text style={styles.variantLabel}>FILL {variant}</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.variantOptions}
                >
                  {FILL_TARGET_CHOICES.map((choice) => {
                    const isSelected = selectedTarget === choice.id;
                    return (
                      <TouchableOpacity
                        key={`${targetKey}-${choice.id}`}
                        style={[styles.variantOption, isSelected && styles.variantOptionActive]}
                        onPress={() =>
                          updateSequencer({
                            fillVariantTargets: {
                              ...sequencer.fillVariantTargets,
                              [targetKey]: choice.id,
                            },
                          })
                        }
                        activeOpacity={0.75}
                      >
                        <Text
                          style={[
                            styles.variantOptionText,
                            isSelected && styles.quickOptionTextActive,
                          ]}
                        >
                          {choice.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            );
          })}
          <Text style={styles.variantHint}>
            {isLoopRunning
              ? 'A variação troca na próxima cabeça de compasso.'
              : 'Escolha a variação de cada seção.'}
          </Text>
          <Text style={styles.variantHint}>
            AUTO alterna A↔B ou C↔D conforme o Main atual; cada tipo de fill pode ter destino próprio.
          </Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 18,
    padding: 14,
  },
  cardCompact: {
    padding: 11,
    borderRadius: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    gap: 8,
  },
  statusGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  liveText: {
    color: THEME.textMuted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  leds: {
    flexDirection: 'row',
    gap: 4,
  },
  led: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: THEME.surfaceHighlight,
  },
  ledAccent: {
    backgroundColor: THEME.primary,
  },
  ledBeat: {
    backgroundColor: THEME.cyan,
  },
  bpmGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  bpmTiny: {
    width: 24,
    height: 26,
    borderRadius: 7,
    backgroundColor: THEME.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bpmTinyText: {
    color: THEME.text,
    fontSize: 13,
    fontWeight: '800',
  },
  tapPill: {
    backgroundColor: THEME.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 7,
    paddingHorizontal: 8,
    height: 26,
    justifyContent: 'center',
  },
  tapText: {
    color: THEME.primary,
    fontSize: 11,
    fontWeight: '800',
  },
  row: {
    flexDirection: 'row',
    gap: 8,
  },
  startBtn: {
    flex: 1.15,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  goBtn: {
    backgroundColor: THEME.emerald,
  },
  stopBtn: {
    backgroundColor: THEME.danger,
  },
  startBtnText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  syncBtn: {
    flex: 0.95,
    borderRadius: 12,
    paddingVertical: 10,
    backgroundColor: THEME.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.border,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  syncBtnOn: {
    backgroundColor: THEME.emerald,
    borderColor: THEME.emerald,
  },
  syncText: {
    color: THEME.textMuted,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  secBtn: {
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 6,
    backgroundColor: THEME.surfaceElevated,
    borderWidth: 1.2,
    borderColor: THEME.border,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    gap: 2,
  },
  secBtnCompact: {
    paddingVertical: 9,
    borderRadius: 10,
  },
  secLabel: {
    color: THEME.text,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  secLabelCompact: {
    fontSize: 11,
  },
  quickSelectors: {
    marginTop: 9,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: THEME.border,
    gap: 6,
  },
  quickSelectorLabel: {
    color: THEME.textDim,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  quickOptionRow: {
    gap: 6,
    paddingRight: 4,
  },
  quickOption: {
    maxWidth: 150,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: THEME.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  quickOptionActive: {
    borderColor: THEME.primary,
    backgroundColor: THEME.primarySoft,
  },
  quickOptionText: {
    color: THEME.textMuted,
    fontSize: 10,
    fontWeight: '700',
  },
  quickOptionTextActive: {
    color: THEME.primary,
  },
  quickSelectorHint: {
    color: THEME.textDim,
    fontSize: 9,
  },
  variantSelectors: {
    marginTop: 7,
    gap: 5,
  },
  variantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  variantLabel: {
    width: 52,
    color: THEME.textMuted,
    fontSize: 9,
    fontWeight: '800',
  },
  variantOptions: {
    gap: 5,
  },
  variantOption: {
    minWidth: 29,
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 7,
    backgroundColor: THEME.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  variantOptionActive: {
    backgroundColor: THEME.primary,
    borderColor: THEME.primary,
  },
  variantOptionText: {
    color: THEME.textMuted,
    fontSize: 10,
    fontWeight: '800',
  },
  variantHint: {
    color: THEME.textDim,
    fontSize: 9,
  },
  secSub: {
    color: THEME.textDim,
    fontSize: 9,
    fontWeight: '600',
  },
  queuedTag: {
    position: 'absolute',
    top: -6,
    right: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 5,
  },
  queuedText: {
    color: '#080A0F',
    fontSize: 8,
    fontWeight: '900',
  },
});
