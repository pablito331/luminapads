import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ArrangerDeck } from '../components/ArrangerDeck';
import { KitPickerSheet } from '../components/KitPickerSheet';
import { NOTES, formatNoteLabel, getNoteAccent } from '../constants/notes';
import { THEME } from '../constants/theme';
import { usePads } from '../context/PadsContext';
import type { NoteId } from '../types/audio';

export const DualScreen: React.FC = () => {
  const {
    kits,
    layers,
    notation,
    sequencer,
    audioClips,
    activeClipIds,
    engineState,
    selectedQuality,
    syncCountdownSec,
    cancelSyncCountdown,
    triggerSyncNow,
    setSelectedQuality,
    setNotation,
    playKey,
    fadeOutStop,
    panicStop,
    toggleAudioClip,
    setlists,
    activeSetlistId,
    activeSongId,
    triggerSetlistSong,
    setActiveTab,
  } = usePads();

  const [kitPickerOpen, setKitPickerOpen] = useState(false);

  const activeColor = engineState.activeNote
    ? getNoteAccent(engineState.activeNote)
    : THEME.primary;
  const isPadActive = engineState.phase !== 'stopped' && engineState.phase !== 'fading-out';

  const activeKitName = useMemo(() => {
    const enabled = layers.filter((l) => l.enabled && !l.muted);
    if (enabled.length === 0) return 'Sem camadas';
    return enabled.map((l) => kits.find((k) => k.id === l.kitId)?.name ?? l.kitId).join(' + ');
  }, [kits, layers]);

  const activeSetlist = useMemo(
    () => setlists.find((s) => s.id === activeSetlistId) ?? setlists[0],
    [setlists, activeSetlistId]
  );

  const currentSongIdx = useMemo(() => {
    if (!activeSetlist || !activeSongId) return -1;
    return activeSetlist.songs.findIndex((s) => s.id === activeSongId);
  }, [activeSetlist, activeSongId]);

  const handlePadPress = (note: NoteId) => {
    if (isPadActive && engineState.activeNote === note && engineState.activeQuality === selectedQuality) {
      fadeOutStop();
      return;
    }
    void playKey(note, selectedQuality);
  };

  const stepSong = (dir: -1 | 1) => {
    if (!activeSetlist || activeSetlist.songs.length === 0) return;
    const idx =
      currentSongIdx < 0
        ? 0
        : (currentSongIdx + dir + activeSetlist.songs.length) % activeSetlist.songs.length;
    const song = activeSetlist.songs[idx];
    if (song) void triggerSetlistSong(song, true);
  };

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Top Split Header */}
        <LinearGradient
          colors={[`${activeColor}2B`, THEME.surface]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.topBanner, { borderColor: isPadActive ? `${activeColor}88` : THEME.border }]}
        >
          <View style={styles.keyBox}>
            <Text style={[styles.keyText, { color: isPadActive ? activeColor : THEME.textDim }]}>
              {engineState.activeNote
                ? formatNoteLabel(engineState.activeNote, notation, engineState.activeQuality)
                : '--'}
            </Text>
          </View>

          <View style={{ flex: 1 }}>
            <TouchableOpacity
              style={styles.kitTitleRow}
              onPress={() => setKitPickerOpen(true)}
              activeOpacity={0.75}
            >
              <Text style={styles.kitTitle} numberOfLines={1}>
                {activeKitName}
              </Text>
              <Ionicons name="chevron-down" size={13} color={THEME.textDim} />
            </TouchableOpacity>
            <Text style={styles.syncHint}>
              {sequencer.syncStartWithPad
                ? `Sync ativo: inicia loops após ${sequencer.syncDelaySec}s`
                : 'Pad e Loop independentes'}
            </Text>

            <View style={styles.miniSwitches}>
              <TouchableOpacity
                style={[styles.pillSwitch, selectedQuality === 'major' && styles.pillSwitchActive]}
                onPress={() => setSelectedQuality('major')}
              >
                <Text style={styles.pillSwitchText}>MAJ</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.pillSwitch, selectedQuality === 'minor' && styles.pillSwitchActive]}
                onPress={() => setSelectedQuality('minor')}
              >
                <Text style={styles.pillSwitchText}>MIN</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.pillSwitch}
                onPress={() => setNotation(notation === 'sharp' ? 'flat' : 'sharp')}
              >
                <Text style={styles.pillSwitchText}>{notation === 'sharp' ? '#' : 'b'}</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.stopCol}>
            <TouchableOpacity
              style={[styles.fadeStopBtn, !isPadActive && styles.fadeStopIdle]}
              disabled={!isPadActive}
              onPress={fadeOutStop}
            >
              <Ionicons name="stop" size={14} color={isPadActive ? '#FFF' : THEME.textDim} />
              <Text style={[styles.fadeStopText, !isPadActive && { color: THEME.textDim }]}>
                FADE
              </Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.cutBtn} onPress={panicStop}>
              <Text style={styles.cutText}>PARAR TUDO</Text>
            </TouchableOpacity>
          </View>
        </LinearGradient>

        {/* Live Sync Countdown Banner (e.g. 5s after starting pad) */}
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

        {/* Compact 4x3 Pad Grid */}
        <View style={styles.padGrid}>
          {NOTES.map((n) => {
            const active = isPadActive && engineState.activeNote === n.id;
            const label = formatNoteLabel(n.id, notation, selectedQuality);
            return (
              <TouchableOpacity
                key={n.id}
                style={[
                  styles.padKey,
                  n.isAccidental && styles.padKeyAcc,
                  active && {
                    borderColor: n.color,
                    backgroundColor: `${n.color}30`,
                  },
                ]}
                onPress={() => handlePadPress(n.id)}
                activeOpacity={0.7}
              >
                <View
                  style={[
                    styles.padStripe,
                    { backgroundColor: active ? n.color : n.isAccidental ? '#334155' : '#475569' },
                  ]}
                />
                <Text style={[styles.padKeyText, active && { color: '#FFF' }]}>{label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Divider */}
        <View style={styles.dividerRow}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>CONTROLADOR DE RITMO / LOOPS</Text>
          <View style={styles.dividerLine} />
        </View>

        {/* Arranger Deck */}
        <ArrangerDeck compact />

        {/* Quick One-Shot / Audio Clips Row (if user imported clips) */}
        {audioClips.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.clipRow}>
            {audioClips.map((clip) => {
              const playing = activeClipIds.includes(clip.id);
              return (
                <TouchableOpacity
                  key={clip.id}
                  style={[styles.clipBtn, playing && styles.clipBtnActive]}
                  onPress={() => toggleAudioClip(clip)}
                >
                  <Ionicons
                    name={playing ? 'stop-circle' : clip.loop ? 'repeat' : 'play-circle-outline'}
                    size={15}
                    color={playing ? '#080A0F' : THEME.cyan}
                  />
                  <Text style={[styles.clipBtnText, playing && { color: '#080A0F' }]} numberOfLines={1}>
                    {clip.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}

        {/* Quick Setlist Stepper */}
        {activeSetlist && activeSetlist.songs.length > 0 && (
          <View style={styles.setBar}>
            <TouchableOpacity style={styles.stepBtn} onPress={() => stepSong(-1)}>
              <Ionicons name="chevron-back" size={16} color={THEME.text} />
            </TouchableOpacity>
            <Text style={styles.setSongText} numberOfLines={1}>
              {currentSongIdx >= 0
                ? `${currentSongIdx + 1}/${activeSetlist.songs.length} • ${activeSetlist.songs[currentSongIdx].title}`
                : `${activeSetlist.name}: ${activeSetlist.songs[0].title}`}
            </Text>
            <TouchableOpacity style={styles.stepBtn} onPress={() => stepSong(1)}>
              <Ionicons name="chevron-forward" size={16} color={THEME.text} />
            </TouchableOpacity>
          </View>
        )}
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
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: THEME.bg,
  },
  scroll: {
    padding: 12,
    paddingBottom: 20,
    gap: 10,
  },
  topBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    padding: 11,
    gap: 10,
  },
  keyBox: {
    width: 58,
    height: 58,
    borderRadius: 14,
    backgroundColor: 'rgba(8,10,15,0.55)',
    borderWidth: 1,
    borderColor: THEME.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyText: {
    fontSize: 26,
    fontWeight: '800',
  },
  kitTitle: {
    color: THEME.text,
    fontSize: 13,
    fontWeight: '800',
  },
  kitTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  syncHint: {
    color: THEME.textMuted,
    fontSize: 10,
    marginTop: 1,
  },
  miniSwitches: {
    flexDirection: 'row',
    gap: 5,
    marginTop: 6,
  },
  pillSwitch: {
    backgroundColor: THEME.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 7,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  pillSwitchActive: {
    backgroundColor: THEME.surfaceHighlight,
    borderColor: THEME.primary,
  },
  pillSwitchText: {
    color: THEME.text,
    fontSize: 10,
    fontWeight: '800',
  },
  stopCol: {
    gap: 5,
    alignItems: 'flex-end',
  },
  fadeStopBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: THEME.danger,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  fadeStopIdle: {
    backgroundColor: THEME.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  fadeStopText: {
    color: '#FFF',
    fontSize: 10,
    fontWeight: '800',
  },
  cutBtn: {
    backgroundColor: THEME.dangerSoft,
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  cutText: {
    color: THEME.danger,
    fontSize: 9,
    fontWeight: '800',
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
  padGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 7,
  },
  padKey: {
    width: '23.4%',
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 12,
    backgroundColor: THEME.surface,
    borderWidth: 1.4,
    borderColor: THEME.border,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  padKeyAcc: {
    backgroundColor: '#0C0F18',
  },
  padStripe: {
    width: 22,
    height: 3,
    borderRadius: 2,
  },
  padKeyText: {
    color: THEME.text,
    fontSize: 19,
    fontWeight: '800',
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginVertical: 2,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: THEME.border,
  },
  dividerText: {
    color: THEME.textDim,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  clipRow: {
    gap: 7,
  },
  clipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
    maxWidth: 165,
  },
  clipBtnActive: {
    backgroundColor: THEME.cyan,
    borderColor: THEME.cyan,
  },
  clipBtnText: {
    color: THEME.text,
    fontSize: 11,
    fontWeight: '700',
  },
  setBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 12,
    padding: 6,
    gap: 8,
  },
  stepBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: THEME.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setSongText: {
    flex: 1,
    color: THEME.text,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
});
