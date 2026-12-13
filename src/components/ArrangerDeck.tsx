import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { getBeatsPerBar } from '../audio/LoopEngine';
import { THEME } from '../constants/theme';
import { usePads } from '../context/PadsContext';
import type { ArrangerSectionId } from '../types/audio';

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
  fill: { label: 'FILL', sub: 'Virada', color: '#FB923C', icon: 'flash-outline' },
  end: { label: 'END', sub: 'Final', color: THEME.danger, icon: 'flag-outline' },
};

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

      {/* Row 2: MAIN A | FILL | MAIN B */}
      <View style={[styles.row, { marginTop: compact ? 7 : 10 }]}>
        {renderSectionBtn('mainA', 1.25)}
        {renderSectionBtn('fill', 0.9)}
        {renderSectionBtn('mainB', 1.25)}
      </View>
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
