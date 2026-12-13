import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useMemo, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { RangeSlider } from '../components/RangeSlider';
import { NOTES, formatNoteLabel, getNoteAccent } from '../constants/notes';
import { THEME } from '../constants/theme';
import { usePads } from '../context/PadsContext';
import { MIXER_PRESETS } from '../data/presets';
import type { NoteId } from '../types/audio';
import { KitPickerSheet } from '../components/KitPickerSheet';

export const StageScreen: React.FC = () => {
  const {
    kits,
    layers,
    envelope,
    loopSettings,
    notation,
    setlists,
    activeSetlistId,
    activeSongId,
    engineState,
    selectedQuality,
    setSelectedQuality,
    setNotation,
    playKey,
    fadeOutStop,
    panicStop,
    setLayers,
    setEnvelope,
    isLoopRunning,
    beatInfo,
    syncCountdownSec,
    cancelSyncCountdown,
    triggerSyncNow,
    toggleLoop,
    triggerSetlistSong,
    setActiveTab,
  } = usePads();

  const [stageLocked, setStageLocked] = useState(false);
  const [unlockProgress, setUnlockProgress] = useState(false);
  const [kitPickerOpen, setKitPickerOpen] = useState(false);
  const unlockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeSetlist = useMemo(
    () => setlists.find((s) => s.id === activeSetlistId) ?? setlists[0],
    [setlists, activeSetlistId]
  );

  const currentSongIndex = useMemo(() => {
    if (!activeSetlist || !activeSongId) return -1;
    return activeSetlist.songs.findIndex((s) => s.id === activeSongId);
  }, [activeSetlist, activeSongId]);

  const activeKitLabels = useMemo(() => {
    const enabled = layers.filter((l) => l.enabled && !l.muted);
    if (enabled.length === 0) return 'Nenhuma camada ativa';
    return enabled
      .map((l) => kits.find((k) => k.id === l.kitId)?.name ?? l.kitId)
      .join(' + ');
  }, [kits, layers]);

  const hasTrueMinorLayer = useMemo(() => {
    return layers.some((l) => l.enabled && kits.find((k) => k.id === l.kitId)?.supportsMinor);
  }, [kits, layers]);

  const activeColor = engineState.activeNote
    ? getNoteAccent(engineState.activeNote)
    : THEME.primary;

  const isPadActive = engineState.phase !== 'stopped' && engineState.phase !== 'fading-out';

  const phaseText = useMemo(() => {
    switch (engineState.phase) {
      case 'fading-in':
        return `FADE IN (${envelope.fadeInSec.toFixed(1)}s)`;
      case 'crossfading':
        return `CROSSFADE (${envelope.crossfadeSec.toFixed(1)}s)`;
      case 'fading-out':
        return `FADE OUT (${envelope.fadeOutSec.toFixed(1)}s)`;
      case 'playing':
        return 'LOOP CONTÍNUO ATIVO';
      default:
        return 'TOQUE UM TOM PARA INICIAR';
    }
  }, [engineState.phase, envelope]);

  const handlePadPress = (note: NoteId) => {
    if (isPadActive && engineState.activeNote === note && engineState.activeQuality === selectedQuality) {
      fadeOutStop();
      return;
    }
    void playKey(note, selectedQuality);
  };

  const handleStepSong = (dir: -1 | 1) => {
    if (!activeSetlist || activeSetlist.songs.length === 0) return;
    const nextIdx =
      currentSongIndex < 0
        ? 0
        : (currentSongIndex + dir + activeSetlist.songs.length) % activeSetlist.songs.length;
    const song = activeSetlist.songs[nextIdx];
    if (song) {
      void triggerSetlistSong(song, true);
    }
  };

  const startUnlockHold = () => {
    setUnlockProgress(true);
    unlockTimerRef.current = setTimeout(() => {
      setStageLocked(false);
      setUnlockProgress(false);
    }, 1100);
  };

  const cancelUnlockHold = () => {
    setUnlockProgress(false);
    if (unlockTimerRef.current) {
      clearTimeout(unlockTimerRef.current);
      unlockTimerRef.current = null;
    }
  };

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Top Utility Bar */}
        <View style={styles.topRow}>
          <TouchableOpacity
            style={styles.brandPill}
            onPress={() => setKitPickerOpen(true)}
            activeOpacity={0.75}
          >
            <View style={[styles.statusDot, { backgroundColor: isPadActive ? THEME.emerald : THEME.textDim }]} />
            <Text style={styles.brandText} numberOfLines={1}>
              {activeKitLabels}
            </Text>
            <Ionicons name="chevron-down" size={13} color={THEME.textDim} />
          </TouchableOpacity>

          <View style={styles.topActions}>
            <TouchableOpacity
              style={[styles.miniBtn, isLoopRunning && styles.miniBtnActive]}
              onPress={toggleLoop}
              activeOpacity={0.75}
            >
              <Ionicons
                name={isLoopRunning ? 'pulse' : 'pulse-outline'}
                size={15}
                color={isLoopRunning ? '#080A0F' : THEME.text}
              />
              <Text style={[styles.miniBtnText, isLoopRunning && { color: '#080A0F' }]}>
                {loopSettings.bpm}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.miniBtn}
              onPress={() => setStageLocked(true)}
              activeOpacity={0.75}
            >
              <Ionicons name="lock-closed-outline" size={16} color={THEME.text} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Hero Status Card */}
        <LinearGradient
          colors={[`${activeColor}33`, '#121726', '#0E121D']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.heroCard, { borderColor: isPadActive ? `${activeColor}88` : THEME.border }]}
        >
          <View style={styles.heroLeft}>
            <Text style={styles.phaseLabel}>{phaseText}</Text>
            <View style={styles.heroKeyRow}>
              <Text style={[styles.heroKeyText, { color: isPadActive ? activeColor : THEME.textDim }]}>
                {engineState.activeNote
                  ? formatNoteLabel(engineState.activeNote, notation, engineState.activeQuality)
                  : '--'}
              </Text>
              <View style={styles.heroMetaCol}>
                <Text style={styles.heroQualityText}>
                  {engineState.activeNote
                    ? engineState.activeQuality === 'minor'
                      ? 'Tom Menor'
                      : 'Tom Maior'
                    : 'Aguardando'}
                </Text>
                <Text style={styles.heroSubMeta}>
                  Fade In {envelope.fadeInSec.toFixed(1)}s • X-Fade {envelope.crossfadeSec.toFixed(1)}s
                </Text>
                {isLoopRunning && beatInfo && (
                  <View style={styles.beatStrip}>
                    {Array.from({ length: beatInfo.beatsPerBar }).map((_, i) => (
                      <View
                        key={i}
                        style={[
                          styles.beatPip,
                          beatInfo.beatIndex === i &&
                            (i === 0 ? styles.beatPipAccent : styles.beatPipActive),
                        ]}
                      />
                    ))}
                  </View>
                )}
              </View>
            </View>
          </View>

          <View style={styles.heroRight}>
            <TouchableOpacity
              style={[styles.stopBtn, !isPadActive && styles.stopBtnIdle]}
              onPress={fadeOutStop}
              disabled={!isPadActive}
              activeOpacity={0.8}
            >
              <Ionicons name="stop" size={18} color={isPadActive ? '#FFF' : THEME.textDim} />
              <Text style={[styles.stopBtnText, !isPadActive && { color: THEME.textDim }]}>
                FADE OUT
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.panicBtn}
              onPress={panicStop}
              activeOpacity={0.75}
            >
              <Ionicons name="flash-off-outline" size={14} color={THEME.danger} />
              <Text style={styles.panicText}>CORTE</Text>
            </TouchableOpacity>
          </View>
        </LinearGradient>

        {/* Sync Countdown Banner (e.g. 5s after starting pad) */}
        {syncCountdownSec !== null && (
          <View style={styles.countdownBar}>
            <Ionicons name="timer-outline" size={18} color={THEME.primary} />
            <Text style={styles.countdownText}>
              Sequenciador inicia em {syncCountdownSec}s...
            </Text>
            <TouchableOpacity style={styles.cdNowBtn} onPress={triggerSyncNow}>
              <Text style={styles.cdNowText}>Agora</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.cdCancelBtn} onPress={cancelSyncCountdown}>
              <Ionicons name="close" size={16} color={THEME.danger} />
            </TouchableOpacity>
          </View>
        )}

        {/* Setlist Stage Stepper */}
        {activeSetlist && activeSetlist.songs.length > 0 && (
          <View style={styles.setlistBar}>
            <TouchableOpacity style={styles.stepBtn} onPress={() => handleStepSong(-1)}>
              <Ionicons name="chevron-back" size={18} color={THEME.text} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.stepCenter}
              onPress={() => {
                const idx = currentSongIndex >= 0 ? currentSongIndex : 0;
                const song = activeSetlist.songs[idx];
                if (song) void triggerSetlistSong(song, true);
              }}
            >
              <Text style={styles.stepLabel}>{activeSetlist.name}</Text>
              <Text style={styles.stepSongTitle} numberOfLines={1}>
                {currentSongIndex >= 0
                  ? `${currentSongIndex + 1}. ${activeSetlist.songs[currentSongIndex].title}`
                  : `Tocar: ${activeSetlist.songs[0].title}`}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.stepBtn} onPress={() => handleStepSong(1)}>
              <Ionicons name="chevron-forward" size={18} color={THEME.text} />
            </TouchableOpacity>
          </View>
        )}

        {/* Kit Selector — always visible above the pad grid */}
        <TouchableOpacity
          style={styles.kitSelectorBar}
          onPress={() => setKitPickerOpen(true)}
          activeOpacity={0.75}
        >
          <Ionicons name="musical-notes-outline" size={16} color={THEME.primary} />
          <Text style={styles.kitSelectorText} numberOfLines={1}>
            {activeKitLabels}
          </Text>
          <View style={styles.kitSelectorChevron}>
            <Text style={styles.kitSelectorHint}>Trocar kit</Text>
            <Ionicons name="chevron-down" size={14} color={THEME.textDim} />
          </View>
        </TouchableOpacity>

        {/* Mode & Notation Switches */}
        <View style={styles.modeRow}>
          <View style={styles.segmented}>
            <TouchableOpacity
              style={[styles.segBtn, selectedQuality === 'major' && styles.segBtnActive]}
              onPress={() => setSelectedQuality('major')}
            >
              <Text
                style={[styles.segText, selectedQuality === 'major' && styles.segTextActive]}
              >
                MAIOR
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.segBtn, selectedQuality === 'minor' && styles.segBtnActive]}
              onPress={() => setSelectedQuality('minor')}
            >
              <Text
                style={[styles.segText, selectedQuality === 'minor' && styles.segTextActive]}
              >
                MENOR {hasTrueMinorLayer ? '★' : ''}
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.segmented}>
            <TouchableOpacity
              style={[styles.segBtn, notation === 'sharp' && styles.segBtnActive]}
              onPress={() => setNotation('sharp')}
            >
              <Text style={[styles.segText, notation === 'sharp' && styles.segTextActive]}>
                #
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.segBtn, notation === 'flat' && styles.segBtnActive]}
              onPress={() => setNotation('flat')}
            >
              <Text style={[styles.segText, notation === 'flat' && styles.segTextActive]}>
                b
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* 12 Chromatic Pad Grid */}
        <View style={styles.padGrid}>
          {NOTES.map((note) => {
            const selected = isPadActive && engineState.activeNote === note.id;
            const fadingOutHere =
              engineState.phase === 'fading-out' && engineState.activeNote === note.id;
            const label = formatNoteLabel(note.id, notation, selectedQuality);

            return (
              <TouchableOpacity
                key={note.id}
                style={[
                  styles.padCell,
                  note.isAccidental && styles.padCellAccidental,
                  selected && {
                    borderColor: note.color,
                    backgroundColor: `${note.color}2B`,
                    shadowColor: note.color,
                    shadowOpacity: 0.45,
                    shadowRadius: 12,
                    elevation: 6,
                  },
                  fadingOutHere && {
                    borderColor: `${note.color}77`,
                    backgroundColor: `${note.color}14`,
                  },
                ]}
                onPress={() => handlePadPress(note.id)}
                activeOpacity={0.7}
              >
                <View
                  style={[
                    styles.padIndicator,
                    { backgroundColor: selected ? note.color : note.isAccidental ? '#334155' : '#475569' },
                  ]}
                />
                <Text style={[styles.padLabel, selected && { color: '#FFFFFF' }]}>{label}</Text>
                <Text style={styles.padSubLabel}>
                  {selected ? 'TOCANDO' : note.isAccidental ? 'Acidente' : 'Natural'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Master Volume & Quick Presets */}
        <View style={styles.quickCard}>
          <View style={styles.sliderHeader}>
            <Text style={styles.quickTitle}>Volume Master</Text>
            <Text style={styles.quickValue}>{Math.round(envelope.masterVolume * 100)}%</Text>
          </View>
          <RangeSlider
            value={envelope.masterVolume}
            min={0}
            max={1}
            step={0.01}
            accentColor={activeColor}
            onChange={(v) => setEnvelope({ ...envelope, masterVolume: v })}
          />

          <Text style={[styles.quickTitle, { marginTop: 10, marginBottom: 8 }]}>
            Presets Rápidos de Camadas
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.presetRow}>
            {MIXER_PRESETS.map((preset) => (
              <TouchableOpacity
                key={preset.id}
                style={styles.presetChip}
                onPress={() => setLayers(preset.layers)}
              >
                <Text style={styles.presetChipTitle}>{preset.name}</Text>
                <Text style={styles.presetChipSub} numberOfLines={1}>
                  {preset.layers.filter((l) => l.enabled).length} camadas
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      </ScrollView>

      {/* Kit Picker Sheet */}
      <KitPickerSheet
        visible={kitPickerOpen}
        onClose={() => setKitPickerOpen(false)}
        onOpenMixer={() => {
          setKitPickerOpen(false);
          setActiveTab('studio');
        }}
      />

      {/* Stage Lock Overlay */}
      <Modal visible={stageLocked} transparent animationType="fade">
        <View style={styles.lockOverlay}>
          <Ionicons name="lock-closed" size={52} color={activeColor} />
          <Text style={styles.lockTitle}>Modo Palco Travado</Text>
          <Text style={styles.lockKey}>
            {engineState.activeNote
              ? formatNoteLabel(engineState.activeNote, notation, engineState.activeQuality)
              : 'Sem pad tocando'}
          </Text>
          <Text style={styles.lockHint}>
            Evita toques acidentais durante a ministração.{'\n'}Segure o botão abaixo por 1s para destravar.
          </Text>

          <Pressable
            onPressIn={startUnlockHold}
            onPressOut={cancelUnlockHold}
            style={[
              styles.unlockBtn,
              unlockProgress && { backgroundColor: THEME.primary, borderColor: THEME.primary },
            ]}
          >
            <Text style={[styles.unlockText, unlockProgress && { color: '#080A0F' }]}>
              {unlockProgress ? 'SEGURE PARA DESTRAVAR...' : 'SEGURE PARA DESTRAVAR'}
            </Text>
          </Pressable>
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
    paddingBottom: 32,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    gap: 10,
  },
  brandPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
    gap: 8,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  brandText: {
    color: THEME.text,
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  miniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  miniBtnActive: {
    backgroundColor: THEME.primary,
    borderColor: THEME.primary,
  },
  miniBtnText: {
    color: THEME.text,
    fontSize: 12,
    fontWeight: '700',
  },
  heroCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    marginBottom: 12,
  },
  heroLeft: {
    flex: 1,
    paddingRight: 10,
  },
  phaseLabel: {
    color: THEME.textMuted,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.2,
    marginBottom: 4,
  },
  heroKeyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  heroKeyText: {
    fontSize: 44,
    fontWeight: '800',
    letterSpacing: -1,
    minWidth: 74,
  },
  heroMetaCol: {
    flex: 1,
    gap: 3,
  },
  heroQualityText: {
    color: THEME.text,
    fontSize: 15,
    fontWeight: '700',
  },
  heroSubMeta: {
    color: THEME.textMuted,
    fontSize: 11,
  },
  beatStrip: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 5,
  },
  beatPip: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: THEME.surfaceHighlight,
  },
  beatPipActive: {
    backgroundColor: THEME.cyan,
  },
  beatPipAccent: {
    backgroundColor: THEME.primary,
  },
  heroRight: {
    alignItems: 'flex-end',
    gap: 8,
  },
  stopBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: THEME.danger,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
  },
  stopBtnIdle: {
    backgroundColor: THEME.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  stopBtnText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  panicBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: THEME.dangerSoft,
  },
  panicText: {
    color: THEME.danger,
    fontSize: 10,
    fontWeight: '800',
  },
  setlistBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 14,
    paddingVertical: 6,
    paddingHorizontal: 8,
    marginBottom: 12,
  },
  countdownBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: THEME.primarySoft,
    borderWidth: 1,
    borderColor: THEME.primary,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 12,
  },
  countdownText: {
    flex: 1,
    color: THEME.text,
    fontSize: 12,
    fontWeight: '700',
  },
  cdNowBtn: {
    backgroundColor: THEME.primary,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  cdNowText: {
    color: '#080A0F',
    fontSize: 11,
    fontWeight: '800',
  },
  cdCancelBtn: {
    padding: 4,
    borderRadius: 7,
    backgroundColor: THEME.dangerSoft,
  },
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: THEME.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepCenter: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  stepLabel: {
    color: THEME.textDim,
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  stepSongTitle: {
    color: THEME.text,
    fontSize: 13,
    fontWeight: '700',
  },
  kitSelectorBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 10,
  },
  kitSelectorText: {
    flex: 1,
    color: THEME.text,
    fontSize: 13,
    fontWeight: '700',
  },
  kitSelectorChevron: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  kitSelectorHint: {
    color: THEME.textDim,
    fontSize: 11,
    fontWeight: '600',
  },
  modeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 12,
  },
  segmented: {
    flexDirection: 'row',
    backgroundColor: THEME.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: THEME.border,
    padding: 3,
  },
  segBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 9,
  },
  segBtnActive: {
    backgroundColor: THEME.surfaceHighlight,
  },
  segText: {
    color: THEME.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  segTextActive: {
    color: THEME.text,
  },
  padGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 14,
  },
  padCell: {
    width: '31%',
    aspectRatio: 1.12,
    backgroundColor: THEME.surface,
    borderWidth: 1.5,
    borderColor: THEME.border,
    borderRadius: 16,
    padding: 10,
    justifyContent: 'space-between',
  },
  padCellAccidental: {
    backgroundColor: '#0D1019',
  },
  padIndicator: {
    width: 24,
    height: 4,
    borderRadius: 2,
  },
  padLabel: {
    color: THEME.text,
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  padSubLabel: {
    color: THEME.textDim,
    fontSize: 10,
    fontWeight: '600',
  },
  quickCard: {
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 16,
    padding: 14,
  },
  sliderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  quickTitle: {
    color: THEME.text,
    fontSize: 13,
    fontWeight: '700',
  },
  quickValue: {
    color: THEME.primary,
    fontSize: 13,
    fontWeight: '800',
  },
  presetRow: {
    gap: 8,
  },
  presetChip: {
    backgroundColor: THEME.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    minWidth: 126,
  },
  presetChipTitle: {
    color: THEME.text,
    fontSize: 12,
    fontWeight: '700',
  },
  presetChipSub: {
    color: THEME.textMuted,
    fontSize: 11,
    marginTop: 2,
  },
  lockOverlay: {
    flex: 1,
    backgroundColor: 'rgba(6, 8, 13, 0.96)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
  },
  lockTitle: {
    color: THEME.text,
    fontSize: 22,
    fontWeight: '800',
    marginTop: 18,
  },
  lockKey: {
    color: THEME.primary,
    fontSize: 48,
    fontWeight: '800',
    marginVertical: 12,
  },
  lockHint: {
    color: THEME.textMuted,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 28,
  },
  unlockBtn: {
    borderWidth: 1.5,
    borderColor: THEME.border,
    backgroundColor: THEME.surfaceElevated,
    paddingHorizontal: 26,
    paddingVertical: 16,
    borderRadius: 999,
  },
  unlockText: {
    color: THEME.text,
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1,
  },
});
