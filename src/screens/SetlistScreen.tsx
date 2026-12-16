import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { NOTES, formatNoteLabel, getNoteAccent } from '../constants/notes';
import { THEME } from '../constants/theme';
import { usePads } from '../context/PadsContext';
import { LOOP_PACKAGES } from '../data/loopPackages';
import type {
  ArrangerSectionId,
  KeyQuality,
  NoteId,
  SetlistIntroMode,
  SetlistSoloAction,
  SetlistSong,
  TimeSignatureId,
} from '../types/audio';

const TIME_SIGS: TimeSignatureId[] = ['4/4', '3/4', '6/8', '2/4'];
const ARRANGER_SECTIONS: { id: ArrangerSectionId; label: string }[] = [
  { id: 'intro', label: 'Intro' },
  { id: 'fill', label: 'Fill' },
  { id: 'fill2', label: 'Fill 2' },
  { id: 'mainA', label: 'Main A' },
  { id: 'mainB', label: 'Main B' },
  { id: 'mainC', label: 'Main C' },
  { id: 'mainD', label: 'Main D' },
  { id: 'end', label: 'Final' },
];

type KitMode = 'solo' | 'layers';
type SoloActionMode = 'audio' | 'section';

export const SetlistScreen: React.FC = () => {
  const {
    kits,
    audioClips,
    setlists,
    activeSetlistId,
    activeSongId,
    notation,
    layers,
    soloKitId,
    loopSettings,
    sequencer,
    setActiveSetlistId,
    createSetlist,
    deleteSetlist,
    addSongToSetlist,
    updateSongInSetlist,
    deleteSongFromSetlist,
    moveSongInSetlist,
    triggerSetlistSong,
  } = usePads();

  const activeSetlist = useMemo(
    () => setlists.find((s) => s.id === activeSetlistId) ?? setlists[0],
    [setlists, activeSetlistId]
  );
  const activeLoopPackage = useMemo(
    () => LOOP_PACKAGES.find((item) => item.id === sequencer.activeLoopPackageId),
    [sequencer.activeLoopPackageId]
  );
  const getSectionVariants = (section: ArrangerSectionId) => {
    const packageSection = section === 'fill2' ? 'fill' : section;
    return activeLoopPackage?.sections
      .filter((item) => item.section === packageSection)
      .map((item) => item.variant) ?? [];
  };

  // New Setlist modal
  const [newSetModal, setNewSetModal] = useState(false);
  const [newSetName, setNewSetName] = useState('');

  // Add/Edit Song modal
  const [songModal, setSongModal] = useState(false);
  const [editingSong, setEditingSong] = useState<SetlistSong | null>(null);
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [note, setNote] = useState<NoteId>('C');
  const [quality, setQuality] = useState<KeyQuality>('major');
  const [bpmText, setBpmText] = useState('72');
  const [timeSig, setTimeSig] = useState<TimeSignatureId>('4/4');
  // Kit selection
  const [kitMode, setKitMode] = useState<KitMode>('solo');
  const [selectedKitId, setSelectedKitId] = useState<string>('worship-pads');
  const [saveLayersState, setSaveLayersState] = useState(false);
  const [introClipId, setIntroClipId] = useState('');
  const [introMode, setIntroMode] = useState<SetlistIntroMode>('one-shot');
  const [linkedSection, setLinkedSection] = useState<ArrangerSectionId>('intro');
  const [linkedVariant, setLinkedVariant] = useState('A');
  const [soloActionMode, setSoloActionMode] = useState<SoloActionMode>('audio');
  const [soloClipId, setSoloClipId] = useState('');
  const [soloSection, setSoloSection] = useState<ArrangerSectionId>('mainA');
  const [soloSectionVariant, setSoloSectionVariant] = useState('A');

  const openAddSong = () => {
    setEditingSong(null);
    setTitle('');
    setArtist('');
    setNote('C');
    setQuality('major');
    setBpmText(String(loopSettings.bpm));
    setTimeSig(loopSettings.timeSignature);
    setIntroClipId('');
    setIntroMode('one-shot');
    setLinkedSection('intro');
    setLinkedVariant(sequencer.loopSectionVariants?.intro ?? 'A');
    setSoloActionMode('audio');
    setSoloClipId('');
    setSoloSection('mainA');
    setSoloSectionVariant(sequencer.loopSectionVariants?.mainA ?? 'A');
    // Default to current state
    if (soloKitId) {
      setKitMode('solo');
      setSelectedKitId(soloKitId);
      setSaveLayersState(false);
    } else {
      setKitMode('layers');
      setSaveLayersState(true);
      setSelectedKitId(layers.find((l) => l.enabled)?.kitId ?? kits[0]?.id ?? '');
    }
    setSongModal(true);
  };

  const openEditSong = (song: SetlistSong) => {
    setEditingSong(song);
    setTitle(song.title);
    setArtist(song.artist ?? '');
    setNote(song.note);
    setQuality(song.quality);
    setBpmText(String(song.bpm));
    setTimeSig(song.timeSignature);
    setIntroClipId(song.introClipId ?? '');
    setIntroMode(song.introMode ?? 'one-shot');
    const songLinkedSection = song.linkedSection ?? 'intro';
    setLinkedSection(songLinkedSection);
    setLinkedVariant(
      song.linkedVariant ?? sequencer.loopSectionVariants?.[songLinkedSection] ?? 'A'
    );
    if (song.soloAction?.type === 'section') {
      setSoloActionMode('section');
      setSoloSection(song.soloAction.section);
      setSoloSectionVariant(
        song.soloAction.variant ??
          sequencer.loopSectionVariants?.[song.soloAction.section] ??
          'A'
      );
      setSoloClipId('');
    } else {
      setSoloActionMode('audio');
      setSoloClipId(song.soloAction?.clipId ?? '');
      setSoloSection('mainA');
      setSoloSectionVariant(sequencer.loopSectionVariants?.mainA ?? 'A');
    }
    if (song.kitId) {
      setKitMode('solo');
      setSelectedKitId(song.kitId);
      setSaveLayersState(false);
    } else if (song.layers && song.layers.length > 0) {
      setKitMode('layers');
      setSelectedKitId(song.layers.find((l) => l.enabled)?.kitId ?? kits[0]?.id ?? '');
      setSaveLayersState(true);
    } else {
      setKitMode('solo');
      setSelectedKitId(soloKitId ?? kits[0]?.id ?? '');
      setSaveLayersState(false);
    }
    setSongModal(true);
  };

  const saveSong = () => {
    if (!activeSetlist) return;
    const cleanTitle = title.trim() || 'Nova Música';
    const parsedBpm = Math.max(40, Math.min(220, parseInt(bpmText, 10) || 72));

    const kitId = kitMode === 'solo' ? selectedKitId : undefined;
    const snapshotLayers =
      kitMode === 'layers' && saveLayersState
        ? layers.map((l) => ({ ...l }))
        : undefined;
    const soloAction: SetlistSoloAction | undefined =
      soloActionMode === 'section'
        ? { type: 'section', section: soloSection, variant: soloSectionVariant || undefined }
        : soloClipId
          ? { type: 'audio', clipId: soloClipId }
          : undefined;

    if (editingSong) {
      updateSongInSetlist(activeSetlist.id, {
        ...editingSong,
        title: cleanTitle,
        artist: artist.trim() || undefined,
        note,
        quality,
        bpm: parsedBpm,
        timeSignature: timeSig,
        kitId,
        layers: snapshotLayers,
        introClipId: introClipId || undefined,
        introMode,
        linkedSection,
        linkedVariant: linkedVariant || undefined,
        soloAction,
      });
    } else {
      addSongToSetlist(activeSetlist.id, {
        title: cleanTitle,
        artist: artist.trim() || undefined,
        note,
        quality,
        bpm: parsedBpm,
        timeSignature: timeSig,
        kitId,
        layers: snapshotLayers,
        introClipId: introClipId || undefined,
        introMode,
        linkedSection,
        linkedVariant: linkedVariant || undefined,
        soloAction,
      });
    }
    setSongModal(false);
  };

  const confirmDeleteSetlist = () => {
    if (!activeSetlist) return;
    Alert.alert('Excluir repertório', `Remover "${activeSetlist.name}"?`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Excluir', style: 'destructive', onPress: () => deleteSetlist(activeSetlist.id) },
    ]);
  };

  const getSongKitLabel = (song: SetlistSong) => {
    if (song.kitId) {
      return kits.find((k) => k.id === song.kitId)?.name ?? song.kitId;
    }
    if (song.layers && song.layers.length > 0) {
      const enabled = song.layers.filter((l) => l.enabled && !l.muted);
      return enabled.map((l) => kits.find((k) => k.id === l.kitId)?.name ?? l.kitId).join(' + ') || 'Mix salvo';
    }
    return null;
  };

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.heading}>Repertórios / Setlists</Text>
            <Text style={styles.subheading}>
              Toque em uma música para aplicar o tom, BPM e mix com crossfade automático.
            </Text>
          </View>
        </View>

        {/* Setlist tabs */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.setTabRow}
        >
          {setlists.map((s) => {
            const active = s.id === activeSetlist?.id;
            return (
              <TouchableOpacity
                key={s.id}
                style={[styles.setTab, active && styles.setTabActive]}
                onPress={() => setActiveSetlistId(s.id)}
              >
                <Text style={[styles.setTabText, active && { color: '#080A0F' }]}>
                  {s.name} ({s.songs.length})
                </Text>
              </TouchableOpacity>
            );
          })}

          <TouchableOpacity style={styles.addSetBtn} onPress={() => setNewSetModal(true)}>
            <Ionicons name="add" size={16} color={THEME.primary} />
            <Text style={styles.addSetText}>Novo</Text>
          </TouchableOpacity>
        </ScrollView>

        {/* Actions */}
        <View style={styles.actionBar}>
          <TouchableOpacity style={styles.primaryBtn} onPress={openAddSong}>
            <Ionicons name="add-circle-outline" size={18} color="#080A0F" />
            <Text style={styles.primaryBtnText}>Adicionar Música</Text>
          </TouchableOpacity>

          {activeSetlist && (
            <TouchableOpacity style={styles.deleteSetBtn} onPress={confirmDeleteSetlist}>
              <Ionicons name="trash-outline" size={18} color={THEME.danger} />
            </TouchableOpacity>
          )}
        </View>

        {/* Song List */}
        {!activeSetlist ? (
          <View style={styles.emptyCard}>
            <Ionicons name="list-outline" size={36} color={THEME.textDim} />
            <Text style={styles.emptyText}>
              Nenhum repertório criado ainda. Crie um novo para começar.
            </Text>
          </View>
        ) : activeSetlist.songs.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="musical-notes-outline" size={36} color={THEME.textDim} />
            <Text style={styles.emptyText}>
              Nenhuma música neste repertório ainda. Adicione a primeira música acima!
            </Text>
          </View>
        ) : (
          activeSetlist?.songs.map((song, idx) => {
            const isActive = activeSongId === song.id;
            const color = getNoteAccent(song.note);
            return (
              <TouchableOpacity
                key={song.id}
                style={[
                  styles.songCard,
                  isActive && { borderColor: color, backgroundColor: `${color}1A` },
                ]}
                onPress={() => void triggerSetlistSong(song, true)}
                activeOpacity={0.78}
              >
                <View style={[styles.keyBadge, { backgroundColor: `${color}28`, borderColor: color }]}>
                  <Text style={[styles.keyBadgeText, { color }]}>
                    {formatNoteLabel(song.note, notation, song.quality)}
                  </Text>
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.songTitle} numberOfLines={1}>
                    {idx + 1}. {song.title}
                  </Text>
                  <Text style={styles.songMeta}>
                    {song.artist ? `${song.artist} • ` : ''}
                    {song.bpm} BPM • {song.timeSignature}
                    {getSongKitLabel(song) ? ` • ${getSongKitLabel(song)}` : ''}
                  </Text>
                </View>

                <View style={styles.songBtns}>
                  <TouchableOpacity
                    style={styles.iconBtn}
                    onPress={() => moveSongInSetlist(activeSetlist.id, song.id, -1)}
                  >
                    <Ionicons name="chevron-up" size={16} color={THEME.textMuted} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.iconBtn}
                    onPress={() => moveSongInSetlist(activeSetlist.id, song.id, 1)}
                  >
                    <Ionicons name="chevron-down" size={16} color={THEME.textMuted} />
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.iconBtn} onPress={() => openEditSong(song)}>
                    <Ionicons name="create-outline" size={16} color={THEME.cyan} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.iconBtn}
                    onPress={() => deleteSongFromSetlist(activeSetlist.id, song.id)}
                  >
                    <Ionicons name="trash-outline" size={16} color={THEME.danger} />
                  </TouchableOpacity>
                </View>
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>

      {/* New Setlist Modal */}
      <Modal visible={newSetModal} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Novo Repertório</Text>
            <TextInput
              style={styles.input}
              placeholder="Ex: Culto Noite, Vigília..."
              placeholderTextColor={THEME.textDim}
              value={newSetName}
              onChangeText={setNewSetName}
              maxLength={60}
              autoFocus
              returnKeyType="done"
              onSubmitEditing={() => {
                const cleanName = newSetName.trim();
                if (!cleanName) return;
                createSetlist(cleanName);
                setNewSetName('');
                setNewSetModal(false);
              }}
            />
            <View style={styles.modalBtns}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => {
                  setNewSetName('');
                  setNewSetModal(false);
                }}
              >
                <Text style={styles.cancelText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmBtn, !newSetName.trim() && styles.confirmBtnDisabled]}
                disabled={!newSetName.trim()}
                onPress={() => {
                  createSetlist(newSetName);
                  setNewSetName('');
                  setNewSetModal(false);
                }}
              >
                <Text style={styles.confirmText}>Criar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Add / Edit Song Modal */}
      <Modal visible={songModal} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalBox, { maxHeight: '92%' }]}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.modalTitle}>
                {editingSong ? 'Editar Música' : 'Adicionar Música'}
              </Text>

              <Text style={styles.fieldLabel}>Nome da Música</Text>
              <TextInput
                style={styles.input}
                placeholder="Ex: Santo Pra Sempre"
                placeholderTextColor={THEME.textDim}
                value={title}
                onChangeText={setTitle}
              />

              <Text style={styles.fieldLabel}>Artista / Momento (opcional)</Text>
              <TextInput
                style={styles.input}
                placeholder="Ex: Gabriel Guedes"
                placeholderTextColor={THEME.textDim}
                value={artist}
                onChangeText={setArtist}
              />

              <Text style={styles.fieldLabel}>Tonalidade</Text>
              <View style={styles.noteChips}>
                {NOTES.map((n) => {
                  const selected = note === n.id;
                  return (
                    <TouchableOpacity
                      key={n.id}
                      style={[
                        styles.noteChip,
                        selected && { backgroundColor: n.color, borderColor: n.color },
                      ]}
                      onPress={() => setNote(n.id)}
                    >
                      <Text style={[styles.noteChipText, selected && { color: '#080A0F' }]}>
                        {formatNoteLabel(n.id, notation, quality)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.rowGap}>
                <TouchableOpacity
                  style={[styles.qBtn, quality === 'major' && styles.qBtnActive]}
                  onPress={() => setQuality('major')}
                >
                  <Text style={styles.qText}>Maior</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.qBtn, quality === 'minor' && styles.qBtnActive]}
                  onPress={() => setQuality('minor')}
                >
                  <Text style={styles.qText}>Menor</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.rowGap}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>BPM</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="numeric"
                    value={bpmText}
                    onChangeText={setBpmText}
                  />
                </View>
                <View style={{ flex: 1.4 }}>
                  <Text style={styles.fieldLabel}>Compasso</Text>
                  <View style={styles.tsMiniRow}>
                    {TIME_SIGS.map((ts) => (
                      <TouchableOpacity
                        key={ts}
                        style={[styles.tsMini, timeSig === ts && styles.tsMiniActive]}
                        onPress={() => setTimeSig(ts)}
                      >
                        <Text style={[styles.tsMiniText, timeSig === ts && { color: '#080A0F' }]}>
                          {ts}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              </View>

              {/* Kit / Sound Selection */}
              <Text style={[styles.fieldLabel, { marginTop: 14 }]}>Kit de Pads</Text>
              <View style={styles.kitModeRow}>
                <TouchableOpacity
                  style={[styles.kitModeBtn, kitMode === 'solo' && styles.kitModeBtnActive]}
                  onPress={() => setKitMode('solo')}
                >
                  <Ionicons
                    name="musical-note-outline"
                    size={14}
                    color={kitMode === 'solo' ? '#080A0F' : THEME.textMuted}
                  />
                  <Text style={[styles.kitModeTxt, kitMode === 'solo' && { color: '#080A0F' }]}>
                    Kit único
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.kitModeBtn, kitMode === 'layers' && styles.kitModeBtnActive]}
                  onPress={() => setKitMode('layers')}
                >
                  <Ionicons
                    name="layers-outline"
                    size={14}
                    color={kitMode === 'layers' ? '#080A0F' : THEME.textMuted}
                  />
                  <Text style={[styles.kitModeTxt, kitMode === 'layers' && { color: '#080A0F' }]}>
                    Mix de camadas
                  </Text>
                </TouchableOpacity>
              </View>

              {kitMode === 'solo' ? (
                <ScrollView
                  style={styles.kitList}
                  nestedScrollEnabled
                  showsVerticalScrollIndicator={false}
                >
                  {kits.map((kit) => {
                    const sel = selectedKitId === kit.id;
                    return (
                      <TouchableOpacity
                        key={kit.id}
                        style={[
                          styles.kitOption,
                          sel && { borderColor: kit.accentColor, backgroundColor: `${kit.accentColor}18` },
                        ]}
                        onPress={() => setSelectedKitId(kit.id)}
                        activeOpacity={0.75}
                      >
                        <View style={[styles.kitColorBar, { backgroundColor: kit.accentColor }]} />
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.kitOptionName, sel && { color: kit.accentColor }]}>
                            {kit.name}
                          </Text>
                          <Text style={styles.kitOptionSub}>{kit.subtitle}</Text>
                        </View>
                        {sel && <Ionicons name="checkmark-circle" size={20} color={kit.accentColor} />}
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              ) : (
                <View style={styles.layersCapture}>
                  <View style={styles.captureRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.captureTitle}>Capturar mix atual</Text>
                      <Text style={styles.captureSub}>
                        Salva as camadas do Mixer para restaurar nesta música
                      </Text>
                    </View>
                    <Switch
                      value={saveLayersState}
                      onValueChange={setSaveLayersState}
                      trackColor={{ false: '#262F45', true: 'rgba(245,158,11,0.5)' }}
                      thumbColor={saveLayersState ? THEME.primary : '#94A3B8'}
                    />
                  </View>
                  {saveLayersState && (
                    <View style={styles.layersPreview}>
                      {layers.filter((l) => l.enabled && !l.muted).map((l) => {
                        const k = kits.find((k) => k.id === l.kitId);
                        return (
                          <View key={l.id} style={[styles.layerChip, { borderColor: `${k?.accentColor ?? THEME.border}88` }]}>
                            <View style={[styles.layerDot, { backgroundColor: k?.accentColor ?? THEME.border }]} />
                            <Text style={styles.layerChipText}>{k?.name ?? l.kitId}</Text>
                            <Text style={styles.layerChipVol}>{Math.round(l.volume * 100)}%</Text>
                          </View>
                        );
                      })}
                    </View>
                  )}
                </View>
              )}

              <Text style={[styles.fieldLabel, { marginTop: 16 }]}>Slot 1 · Intro</Text>
              <Text style={styles.slotHelp}>
                Com o sequenciador tocando, o disparo manual entra na próxima cabeça de compasso;
                parado, começa imediatamente. Linkado inicia junto com a seção escolhida. Use o BPM
                da música como referência para o áudio.
              </Text>
              <View style={styles.kitModeRow}>
                {([
                  ['one-shot', 'Disparo manual'],
                  ['linked', 'Linkado'],
                ] as const).map(([mode, label]) => {
                  const selected = introMode === mode;
                  return (
                    <TouchableOpacity
                      key={mode}
                      style={[styles.kitModeBtn, selected && styles.kitModeBtnActive]}
                      onPress={() => setIntroMode(mode)}
                    >
                      <Text style={[styles.kitModeTxt, selected && { color: '#080A0F' }]}>
                        {label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <Text style={styles.fieldLabel}>Áudio da intro (opcional)</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.slotOptions}>
                <TouchableOpacity
                  style={[styles.slotOption, !introClipId && styles.slotOptionActive]}
                  onPress={() => setIntroClipId('')}
                >
                  <Text style={styles.slotOptionText}>Sem áudio</Text>
                </TouchableOpacity>
                {audioClips.map((clip) => (
                  <TouchableOpacity
                    key={clip.id}
                    style={[styles.slotOption, introClipId === clip.id && styles.slotOptionActive]}
                    onPress={() => setIntroClipId(clip.id)}
                  >
                    <Text style={styles.slotOptionText} numberOfLines={1}>{clip.name}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
              {introMode === 'linked' && (
                <>
                  <Text style={styles.fieldLabel}>Seção que começa junto</Text>
                  <View style={styles.sectionOptions}>
                    {ARRANGER_SECTIONS.filter((section) => section.id !== 'end').map((section) => (
                      <TouchableOpacity
                        key={section.id}
                        style={[
                          styles.slotOption,
                          linkedSection === section.id && styles.slotOptionActive,
                        ]}
                        onPress={() => {
                          setLinkedSection(section.id);
                          setLinkedVariant(
                            getSectionVariants(section.id)[0] ??
                              sequencer.loopSectionVariants?.[section.id] ??
                              'A'
                          );
                        }}
                      >
                        <Text style={styles.slotOptionText}>{section.label}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  {getSectionVariants(linkedSection).length > 1 && (
                    <>
                      <Text style={styles.fieldLabel}>Variação</Text>
                      <View style={styles.sectionOptions}>
                        {getSectionVariants(linkedSection).map((variant) => (
                          <TouchableOpacity
                            key={variant}
                            style={[
                              styles.slotOption,
                              linkedVariant === variant && styles.slotOptionActive,
                            ]}
                            onPress={() => setLinkedVariant(variant)}
                          >
                            <Text style={styles.slotOptionText}>{variant}</Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </>
                  )}
                </>
              )}

              <Text style={[styles.fieldLabel, { marginTop: 14 }]}>Slot 2 · Solo</Text>
              <View style={styles.kitModeRow}>
                {([
                  ['audio', 'Áudio'],
                  ['section', 'Seção do sequenciador'],
                ] as const).map(([mode, label]) => {
                  const selected = soloActionMode === mode;
                  return (
                    <TouchableOpacity
                      key={mode}
                      style={[styles.kitModeBtn, selected && styles.kitModeBtnActive]}
                      onPress={() => setSoloActionMode(mode)}
                    >
                      <Text style={[styles.kitModeTxt, selected && { color: '#080A0F' }]}>
                        {label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              {soloActionMode === 'audio' ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.slotOptions}>
                  <TouchableOpacity
                    style={[styles.slotOption, !soloClipId && styles.slotOptionActive]}
                    onPress={() => setSoloClipId('')}
                  >
                    <Text style={styles.slotOptionText}>Sem áudio</Text>
                  </TouchableOpacity>
                  {audioClips.map((clip) => (
                    <TouchableOpacity
                      key={clip.id}
                      style={[styles.slotOption, soloClipId === clip.id && styles.slotOptionActive]}
                      onPress={() => setSoloClipId(clip.id)}
                    >
                      <Text style={styles.slotOptionText} numberOfLines={1}>{clip.name}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              ) : (
                <>
                  <Text style={styles.fieldLabel}>Seção para disparar</Text>
                  <View style={styles.sectionOptions}>
                    {ARRANGER_SECTIONS.map((section) => (
                      <TouchableOpacity
                        key={section.id}
                        style={[
                          styles.slotOption,
                          soloSection === section.id && styles.slotOptionActive,
                        ]}
                        onPress={() => {
                          setSoloSection(section.id);
                          setSoloSectionVariant(
                            getSectionVariants(section.id)[0] ??
                              sequencer.loopSectionVariants?.[section.id] ??
                              'A'
                          );
                        }}
                      >
                        <Text style={styles.slotOptionText}>{section.label}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  {getSectionVariants(soloSection).length > 1 && (
                    <>
                      <Text style={styles.fieldLabel}>Variação</Text>
                      <View style={styles.sectionOptions}>
                        {getSectionVariants(soloSection).map((variant) => (
                          <TouchableOpacity
                            key={variant}
                            style={[
                              styles.slotOption,
                              soloSectionVariant === variant && styles.slotOptionActive,
                            ]}
                            onPress={() => setSoloSectionVariant(variant)}
                          >
                            <Text style={styles.slotOptionText}>{variant}</Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </>
                  )}
                </>
              )}

              <View style={styles.modalBtns}>
                <TouchableOpacity style={styles.cancelBtn} onPress={() => setSongModal(false)}>
                  <Text style={styles.cancelText}>Cancelar</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.confirmBtn} onPress={saveSong}>
                  <Text style={styles.confirmText}>Salvar</Text>
                </TouchableOpacity>
              </View>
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
  headerRow: {
    marginBottom: 12,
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
  },
  setTabRow: {
    gap: 8,
    marginBottom: 12,
  },
  setTab: {
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  setTabActive: {
    backgroundColor: THEME.primary,
    borderColor: THEME.primary,
  },
  setTabText: {
    color: THEME.text,
    fontSize: 12,
    fontWeight: '700',
  },
  addSetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: `${THEME.primary}66`,
    backgroundColor: THEME.primarySoft,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  addSetText: {
    color: THEME.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  actionBar: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  primaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: THEME.primary,
    borderRadius: 12,
    paddingVertical: 12,
  },
  primaryBtnText: {
    color: '#080A0F',
    fontSize: 13,
    fontWeight: '800',
  },
  deleteSetBtn: {
    width: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: THEME.dangerSoft,
    borderWidth: 1,
    borderColor: `${THEME.danger}44`,
  },
  emptyCard: {
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    gap: 10,
  },
  emptyText: {
    color: THEME.textMuted,
    fontSize: 13,
    textAlign: 'center',
  },
  songCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 14,
    padding: 12,
    marginBottom: 9,
  },
  keyBadge: {
    width: 48,
    height: 48,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyBadgeText: {
    fontSize: 16,
    fontWeight: '800',
  },
  songTitle: {
    color: THEME.text,
    fontSize: 14,
    fontWeight: '700',
  },
  songMeta: {
    color: THEME.textMuted,
    fontSize: 11,
    marginTop: 2,
  },
  songBtns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  iconBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: THEME.surfaceElevated,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'center',
    padding: 18,
  },
  modalBox: {
    backgroundColor: THEME.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: THEME.border,
    padding: 18,
  },
  modalTitle: {
    color: THEME.text,
    fontSize: 17,
    fontWeight: '800',
    marginBottom: 12,
  },
  fieldLabel: {
    color: THEME.textMuted,
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 5,
    marginTop: 8,
  },
  slotHelp: {
    color: THEME.textDim,
    fontSize: 11,
    lineHeight: 16,
    marginBottom: 8,
  },
  slotOptions: {
    gap: 7,
    paddingBottom: 4,
  },
  sectionOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  slotOption: {
    maxWidth: 170,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 9,
    backgroundColor: THEME.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  slotOptionActive: {
    borderColor: THEME.cyan,
    backgroundColor: `${THEME.cyan}24`,
  },
  slotOptionText: {
    color: THEME.text,
    fontSize: 11,
    fontWeight: '700',
  },
  input: {
    backgroundColor: THEME.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 10,
    color: THEME.text,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  noteChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 8,
  },
  noteChip: {
    width: '23%',
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: THEME.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.border,
    alignItems: 'center',
  },
  noteChipText: {
    color: THEME.text,
    fontSize: 13,
    fontWeight: '700',
  },
  rowGap: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
  },
  qBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: THEME.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.border,
    alignItems: 'center',
  },
  qBtnActive: {
    backgroundColor: THEME.surfaceHighlight,
    borderColor: THEME.primary,
  },
  qText: {
    color: THEME.text,
    fontSize: 12,
    fontWeight: '700',
  },
  tsMiniRow: {
    flexDirection: 'row',
    gap: 4,
  },
  tsMini: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 8,
    backgroundColor: THEME.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.border,
    alignItems: 'center',
  },
  tsMiniActive: {
    backgroundColor: THEME.cyan,
    borderColor: THEME.cyan,
  },
  tsMiniText: {
    color: THEME.text,
    fontSize: 11,
    fontWeight: '800',
  },
  captureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  captureTitle: {
    color: THEME.text,
    fontSize: 13,
    fontWeight: '700',
  },
  captureSub: {
    color: THEME.textMuted,
    fontSize: 11,
  },
  kitModeRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  kitModeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: THEME.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  kitModeBtnActive: {
    backgroundColor: THEME.primary,
    borderColor: THEME.primary,
  },
  kitModeTxt: {
    color: THEME.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  kitList: {
    maxHeight: 200,
    marginBottom: 4,
  },
  kitOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: THEME.surfaceElevated,
    marginBottom: 6,
  },
  kitColorBar: {
    width: 5,
    height: 32,
    borderRadius: 3,
  },
  kitOptionName: {
    color: THEME.text,
    fontSize: 13,
    fontWeight: '700',
  },
  kitOptionSub: {
    color: THEME.textMuted,
    fontSize: 11,
    marginTop: 1,
  },
  layersCapture: {
    marginBottom: 4,
  },
  layersPreview: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
    marginBottom: 4,
  },
  layerChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: THEME.surfaceElevated,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  layerDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  layerChipText: {
    color: THEME.text,
    fontSize: 11,
    fontWeight: '700',
  },
  layerChipVol: {
    color: THEME.textMuted,
    fontSize: 10,
  },
  modalBtns: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: THEME.surfaceElevated,
    alignItems: 'center',
  },
  cancelText: {
    color: THEME.textMuted,
    fontWeight: '700',
  },
  confirmBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: THEME.primary,
    alignItems: 'center',
  },
  confirmBtnDisabled: {
    backgroundColor: THEME.border,
  },
  confirmText: {
    color: '#080A0F',
    fontWeight: '800',
  },
});
