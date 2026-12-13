import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { NOTES, formatNoteLabel } from '../constants/notes';
import { THEME } from '../constants/theme';
import { usePads } from '../context/PadsContext';
import {
  downloadZipForKit,
  fetchRemoteCatalog,
  finalizeCustomKitImport,
  pickAudioFilesForKit,
  pickZipForKit,
} from '../services/kitImporter';
import type { ImportedTrackDraft, NoteId, RemoteCatalogItem, TrackQuality } from '../types/audio';

const ACCENT_PALETTE = ['#F59E0B', '#38BDF8', '#A855F7', '#EC4899', '#10B981', '#EF4444'];

export const KitsScreen: React.FC = () => {
  const {
    kits,
    layers,
    notation,
    activateSingleKit,
    addCustomKit,
    removeCustomKit,
  } = usePads();

  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [urlModal, setUrlModal] = useState(false);
  const [zipUrl, setZipUrl] = useState('');
  const [catalogModal, setCatalogModal] = useState(false);
  const [catalogUrl, setCatalogUrl] = useState('');
  const [catalogItems, setCatalogItems] = useState<RemoteCatalogItem[]>([]);

  // Draft import review state
  const [reviewModal, setReviewModal] = useState(false);
  const [kitName, setKitName] = useState('');
  const [kitCategory, setKitCategory] = useState('Custom Pad');
  const [kitAccent, setKitAccent] = useState(ACCENT_PALETTE[0]);
  const [drafts, setDrafts] = useState<ImportedTrackDraft[]>([]);
  const [zipBytes, setZipBytes] = useState<Uint8Array | undefined>(undefined);

  const handlePickZip = async () => {
    try {
      setBusyMessage('Lendo arquivo ZIP...');
      const res = await pickZipForKit();
      if (!res) return;
      setKitName(res.suggestedName);
      setDrafts(res.drafts);
      setZipBytes(res.zipBytes);
      setReviewModal(true);
    } catch (err: any) {
      Alert.alert('Erro ao importar ZIP', err?.message || 'Não foi possível ler o arquivo ZIP.');
    } finally {
      setBusyMessage(null);
    }
  };

  const handlePickMultipleAudio = async () => {
    try {
      setBusyMessage('Carregando áudios selecionados...');
      const res = await pickAudioFilesForKit();
      if (!res) return;
      setKitName(res.suggestedName);
      setDrafts(res.drafts);
      setZipBytes(undefined);
      setReviewModal(true);
    } catch (err: any) {
      Alert.alert('Erro ao importar áudios', err?.message || 'Não foi possível ler os arquivos.');
    } finally {
      setBusyMessage(null);
    }
  };

  const handleDownloadUrl = async (overrideUrl?: string) => {
    const raw = (overrideUrl ?? zipUrl).trim();
    if (!raw.startsWith('http')) {
      Alert.alert('URL inválida', 'Informe um link http:// ou https:// (inclui links compartilhados do Google Drive).');
      return;
    }
    try {
      setUrlModal(false);
      setCatalogModal(false);
      setBusyMessage('Baixando kit ZIP da nuvem...');
      const res = await downloadZipForKit(raw);
      setKitName(res.suggestedName);
      setDrafts(res.drafts);
      setZipBytes(res.zipBytes);
      if (!overrideUrl) setZipUrl('');
      setReviewModal(true);
    } catch (err: any) {
      Alert.alert('Erro no download', err?.message || 'Não foi possível baixar o arquivo ZIP.');
    } finally {
      setBusyMessage(null);
    }
  };

  const handleLoadCatalog = async () => {
    if (!catalogUrl.trim().startsWith('http')) {
      Alert.alert('URL inválida', 'Informe a URL do seu catalog.json (ou link público do Google Drive).');
      return;
    }
    try {
      setBusyMessage('Lendo catálogo da nuvem...');
      const items = await fetchRemoteCatalog(catalogUrl);
      setCatalogItems(items);
    } catch (err: any) {
      Alert.alert('Erro ao carregar catálogo', err?.message || 'Verifique se o link está público.');
    } finally {
      setBusyMessage(null);
    }
  };

  const cycleNote = (idx: number) => {
    setDrafts((prev) =>
      prev.map((d, i) => {
        if (i !== idx) return d;
        const curIdx = d.note ? NOTES.findIndex((n) => n.id === d.note) : -1;
        const nextNote: NoteId | null =
          curIdx === NOTES.length - 1 ? null : NOTES[curIdx + 1].id;
        return { ...d, note: nextNote };
      })
    );
  };

  const cycleQuality = (idx: number) => {
    const order: TrackQuality[] = ['neutral', 'major', 'minor'];
    setDrafts((prev) =>
      prev.map((d, i) => {
        if (i !== idx) return d;
        const next = order[(order.indexOf(d.quality) + 1) % order.length];
        return { ...d, quality: next };
      })
    );
  };

  const handleSaveImportedKit = async () => {
    try {
      setBusyMessage('Salvando arquivos do kit no aparelho...');
      const serialized = await finalizeCustomKitImport({
        name: kitName,
        category: kitCategory,
        accentColor: kitAccent,
        drafts,
        zipBytes,
      });
      addCustomKit(serialized);
      setReviewModal(false);
      setDrafts([]);
      setZipBytes(undefined);
      Alert.alert('Kit importado!', `"${serialized.name}" já está disponível no Mixer e no Palco.`);
    } catch (err: any) {
      Alert.alert('Falha ao salvar kit', err?.message || 'Verifique as notas associadas.');
    } finally {
      setBusyMessage(null);
    }
  };

  const confirmDeleteKit = (id: string, name: string) => {
    Alert.alert('Remover Kit', `Excluir "${name}" do aparelho?`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Excluir', style: 'destructive', onPress: () => removeCustomKit(id) },
    ]);
  };

  const formatBytes = (tracks: Record<string, { sizeBytes?: number } | undefined>) => {
    const total = Object.values(tracks).reduce((sum, t) => sum + (t?.sizeBytes ?? 0), 0);
    if (!total) return '';
    return `${(total / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.heading}>Biblioteca de Kits & Importação</Text>
        <Text style={styles.subheading}>
          4 kits otimizados integrados (47,9 MB no total) + suporte para importar seus próprios kits.
        </Text>

        {/* Importer Card */}
        <View style={styles.importCard}>
          <Text style={styles.importTitle}>Adicionar Novo Kit</Text>
          <Text style={styles.importDesc}>
            Importe pacotes .zip, selecione múltiplos áudios (.mp3, .m4a, .wav, .flac) ou baixe via link. As notas (C..B) são detectadas automaticamente pelo nome do arquivo.
          </Text>

          <View style={styles.importBtns}>
            <TouchableOpacity style={styles.importBtn} onPress={() => void handlePickZip()}>
              <Ionicons name="archive-outline" size={18} color="#080A0F" />
              <Text style={styles.importBtnText}>Arquivo .ZIP</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.importBtn, styles.importBtnAlt]}
              onPress={() => void handlePickMultipleAudio()}
            >
              <Ionicons name="folder-open-outline" size={18} color={THEME.text} />
              <Text style={[styles.importBtnText, { color: THEME.text }]}>Áudios</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.importBtn, styles.importBtnAlt]}
              onPress={() => setUrlModal(true)}
            >
              <Ionicons name="cloud-download-outline" size={18} color={THEME.cyan} />
              <Text style={[styles.importBtnText, { color: THEME.cyan }]}>Drive / URL</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={styles.catalogTrigger}
            onPress={() => setCatalogModal(true)}
          >
            <Ionicons name="logo-google" size={15} color={THEME.primary} />
            <Text style={styles.catalogTriggerText}>
              Abrir Catálogo Remoto (JSON / Google Drive) para baixar kits sob demanda
            </Text>
            <Ionicons name="chevron-forward" size={15} color={THEME.textMuted} />
          </TouchableOpacity>
        </View>

        {busyMessage && (
          <View style={styles.busyBox}>
            <ActivityIndicator color={THEME.primary} />
            <Text style={styles.busyText}>{busyMessage}</Text>
          </View>
        )}

        {/* Kit Cards */}
        {kits.map((kit) => {
          const isPrimaryActive = layers[0]?.enabled && layers[0]?.kitId === kit.id;
          const isInAnyLayer = layers.some((l) => l.enabled && l.kitId === kit.id);
          const trackCount = Object.keys(kit.tracks).length;
          const sizeLabel = formatBytes(kit.tracks);

          return (
            <View
              key={kit.id}
              style={[
                styles.kitCard,
                isInAnyLayer && { borderColor: `${kit.accentColor}88` },
              ]}
            >
              <View style={[styles.accentStrip, { backgroundColor: kit.accentColor }]} />
              <View style={{ flex: 1 }}>
                <View style={styles.kitTopRow}>
                  <Text style={styles.kitName}>{kit.name}</Text>
                  <View style={styles.badgeRow}>
                    {kit.supportsMinor && (
                      <View style={styles.minorBadge}>
                        <Text style={styles.minorBadgeText}>MAJ/MIN</Text>
                      </View>
                    )}
                    <View style={styles.catBadge}>
                      <Text style={styles.catBadgeText}>{kit.category}</Text>
                    </View>
                  </View>
                </View>

                <Text style={styles.kitSub}>
                  {trackCount} faixas {sizeLabel ? `• ${sizeLabel}` : ''} •{' '}
                  {kit.isBuiltIn ? 'Kit Inicial Otimizado' : 'Importado'}
                </Text>
                <Text style={styles.kitDesc}>{kit.description}</Text>

                <View style={styles.kitActions}>
                  <TouchableOpacity
                    style={[
                      styles.useBtn,
                      isPrimaryActive && { backgroundColor: kit.accentColor, borderColor: kit.accentColor },
                    ]}
                    onPress={() => activateSingleKit(kit.id)}
                  >
                    <Ionicons
                      name={isPrimaryActive ? 'checkmark-circle' : 'play-circle-outline'}
                      size={16}
                      color={isPrimaryActive ? '#080A0F' : THEME.text}
                    />
                    <Text
                      style={[styles.useBtnText, isPrimaryActive && { color: '#080A0F' }]}
                    >
                      {isPrimaryActive ? 'Ativo no Palco' : 'Usar no Palco'}
                    </Text>
                  </TouchableOpacity>

                  {!kit.isBuiltIn && (
                    <TouchableOpacity
                      style={styles.delBtn}
                      onPress={() => confirmDeleteKit(kit.id, kit.name)}
                    >
                      <Ionicons name="trash-outline" size={16} color={THEME.danger} />
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            </View>
          );
        })}
      </ScrollView>

      {/* URL / Google Drive Download Modal */}
      <Modal visible={urlModal} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Baixar Kit (.zip) do Google Drive / URL</Text>
            <Text style={styles.modalHint}>
              Cole um link direto de .zip ou o link de compartilhamento público do Google Drive (ex: drive.google.com/file/d/.../view) — o app converte automaticamente para download offline.
            </Text>
            <TextInput
              style={styles.input}
              placeholder="https://drive.google.com/file/d/..."
              placeholderTextColor={THEME.textDim}
              autoCapitalize="none"
              autoCorrect={false}
              value={zipUrl}
              onChangeText={setZipUrl}
            />
            <View style={styles.modalBtns}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setUrlModal(false)}>
                <Text style={styles.cancelText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.confirmBtn} onPress={() => void handleDownloadUrl()}>
                <Text style={styles.confirmText}>Baixar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Remote Cloud Catalog Modal */}
      <Modal visible={catalogModal} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalBox, { maxHeight: '86%' }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <Text style={styles.modalTitle}>Catálogo Remoto (Nuvem / Drive)</Text>
              <TouchableOpacity onPress={() => setCatalogModal(false)}>
                <Ionicons name="close" size={22} color={THEME.text} />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalHint}>
              Hospede um arquivo catalog.json com seus kits (no Drive, GitHub ou R2) no formato: {'[{ "name": "Meu Kit", "url": "https://..." }]'} para baixar sob demanda e manter o app leve.
            </Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="https://.../catalog.json"
                placeholderTextColor={THEME.textDim}
                autoCapitalize="none"
                autoCorrect={false}
                value={catalogUrl}
                onChangeText={setCatalogUrl}
              />
              <TouchableOpacity
                style={[styles.confirmBtn, { flex: 0, paddingHorizontal: 14 }]}
                onPress={() => void handleLoadCatalog()}
              >
                <Text style={styles.confirmText}>Buscar</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 280 }}>
              {catalogItems.length === 0 ? (
                <Text style={{ color: THEME.textDim, fontSize: 12, textAlign: 'center', paddingVertical: 16 }}>
                  Nenhum item carregado ainda.
                </Text>
              ) : (
                catalogItems.map((item) => (
                  <View key={item.id} style={styles.draftRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: THEME.text, fontSize: 13, fontWeight: '700' }}>{item.name}</Text>
                      <Text style={{ color: THEME.textMuted, fontSize: 10 }}>{item.subtitle || item.kind}</Text>
                    </View>
                    <TouchableOpacity
                      style={[styles.mapChip, { borderColor: THEME.cyan }]}
                      onPress={() => void handleDownloadUrl(item.url)}
                    >
                      <Text style={styles.mapChipText}>Baixar</Text>
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Review Mapped Drafts Modal */}
      <Modal visible={reviewModal} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalBox, { maxHeight: '90%' }]}>
            <Text style={styles.modalTitle}>Revisar Kit Importado ({drafts.length} áudios)</Text>

            <Text style={styles.fieldLabel}>Nome do Kit</Text>
            <TextInput
              style={styles.input}
              value={kitName}
              onChangeText={setKitName}
              placeholder="Nome do Kit"
              placeholderTextColor={THEME.textDim}
            />

            <Text style={styles.fieldLabel}>Categoria & Cor</Text>
            <View style={styles.catColorRow}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                value={kitCategory}
                onChangeText={setKitCategory}
                placeholder="Ex: Shimmer, Analog"
                placeholderTextColor={THEME.textDim}
              />
              <View style={styles.paletteRow}>
                {ACCENT_PALETTE.map((c) => (
                  <TouchableOpacity
                    key={c}
                    style={[
                      styles.colorDot,
                      { backgroundColor: c },
                      kitAccent === c && styles.colorDotSelected,
                    ]}
                    onPress={() => setKitAccent(c)}
                  />
                ))}
              </View>
            </View>

            <Text style={styles.fieldLabel}>
              Mapeamento de Notas (toque na nota ou modo para ajustar)
            </Text>
            <ScrollView style={{ maxHeight: 260, marginTop: 4 }}>
              {drafts.map((d, idx) => (
                <View key={`${d.fileName}-${idx}`} style={styles.draftRow}>
                  <Text style={styles.draftFile} numberOfLines={1}>
                    {d.fileName}
                  </Text>
                  <TouchableOpacity
                    style={[styles.mapChip, !d.note && styles.mapChipMissing]}
                    onPress={() => cycleNote(idx)}
                  >
                    <Text style={styles.mapChipText}>
                      {d.note ? formatNoteLabel(d.note, notation, 'major') : 'Ignorar'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.qualChip} onPress={() => cycleQuality(idx)}>
                    <Text style={styles.qualChipText}>
                      {d.quality === 'minor' ? 'Min' : d.quality === 'major' ? 'Maj' : 'Neutro'}
                    </Text>
                  </TouchableOpacity>
                </View>
              ))}
            </ScrollView>

            <View style={styles.modalBtns}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => {
                  setReviewModal(false);
                  setDrafts([]);
                  setZipBytes(undefined);
                }}
              >
                <Text style={styles.cancelText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.confirmBtn}
                onPress={() => void handleSaveImportedKit()}
              >
                <Text style={styles.confirmText}>Salvar Kit</Text>
              </TouchableOpacity>
            </View>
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
  importCard: {
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: `${THEME.primary}55`,
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
  },
  importTitle: {
    color: THEME.text,
    fontSize: 15,
    fontWeight: '800',
  },
  importDesc: {
    color: THEME.textMuted,
    fontSize: 11,
    lineHeight: 16,
    marginTop: 4,
    marginBottom: 12,
  },
  importBtns: {
    flexDirection: 'row',
    gap: 8,
  },
  importBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: THEME.primary,
    borderRadius: 11,
    paddingVertical: 11,
  },
  importBtnAlt: {
    backgroundColor: THEME.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  importBtnText: {
    color: '#080A0F',
    fontSize: 12,
    fontWeight: '800',
  },
  catalogTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    backgroundColor: THEME.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  catalogTriggerText: {
    flex: 1,
    color: THEME.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  busyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: THEME.surfaceElevated,
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  busyText: {
    color: THEME.text,
    fontSize: 12,
    fontWeight: '600',
  },
  kitCard: {
    flexDirection: 'row',
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 16,
    padding: 14,
    gap: 12,
    marginBottom: 12,
  },
  accentStrip: {
    width: 5,
    borderRadius: 3,
  },
  kitTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  kitName: {
    color: THEME.text,
    fontSize: 16,
    fontWeight: '800',
    flex: 1,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 5,
  },
  minorBadge: {
    backgroundColor: THEME.primarySoft,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  minorBadgeText: {
    color: THEME.primary,
    fontSize: 9,
    fontWeight: '800',
  },
  catBadge: {
    backgroundColor: THEME.surfaceElevated,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  catBadgeText: {
    color: THEME.textMuted,
    fontSize: 10,
    fontWeight: '700',
  },
  kitSub: {
    color: THEME.cyan,
    fontSize: 11,
    fontWeight: '700',
    marginTop: 4,
  },
  kitDesc: {
    color: THEME.textMuted,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 4,
    marginBottom: 10,
  },
  kitActions: {
    flexDirection: 'row',
    gap: 8,
  },
  useBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: THEME.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 10,
    paddingVertical: 9,
  },
  useBtnText: {
    color: THEME.text,
    fontSize: 12,
    fontWeight: '800',
  },
  delBtn: {
    width: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: THEME.dangerSoft,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'center',
    padding: 16,
  },
  modalBox: {
    backgroundColor: THEME.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: THEME.border,
    padding: 16,
  },
  modalTitle: {
    color: THEME.text,
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 8,
  },
  modalHint: {
    color: THEME.textMuted,
    fontSize: 12,
    lineHeight: 17,
    marginBottom: 10,
  },
  fieldLabel: {
    color: THEME.textMuted,
    fontSize: 11,
    fontWeight: '700',
    marginTop: 8,
    marginBottom: 4,
  },
  input: {
    backgroundColor: THEME.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 10,
    color: THEME.text,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
  },
  catColorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  paletteRow: {
    flexDirection: 'row',
    gap: 6,
  },
  colorDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
  },
  colorDotSelected: {
    borderWidth: 2.5,
    borderColor: '#FFF',
  },
  draftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: THEME.surfaceElevated,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginBottom: 6,
  },
  draftFile: {
    color: THEME.text,
    fontSize: 12,
    flex: 1,
  },
  mapChip: {
    backgroundColor: THEME.primarySoft,
    borderWidth: 1,
    borderColor: THEME.primary,
    borderRadius: 7,
    paddingHorizontal: 10,
    paddingVertical: 4,
    minWidth: 52,
    alignItems: 'center',
  },
  mapChipMissing: {
    backgroundColor: THEME.dangerSoft,
    borderColor: THEME.danger,
  },
  mapChipText: {
    color: THEME.text,
    fontSize: 11,
    fontWeight: '800',
  },
  qualChip: {
    backgroundColor: THEME.surfaceHighlight,
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  qualChipText: {
    color: THEME.cyan,
    fontSize: 11,
    fontWeight: '700',
  },
  modalBtns: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 11,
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
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: THEME.primary,
    alignItems: 'center',
  },
  confirmText: {
    color: '#080A0F',
    fontWeight: '800',
  },
});
