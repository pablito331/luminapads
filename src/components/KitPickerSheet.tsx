import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { THEME } from '../constants/theme';
import { usePads } from '../context/PadsContext';

interface Props {
  visible: boolean;
  onClose: () => void;
  /** Called when user wants to open the full Mixer (Estúdio > Mixer). */
  onOpenMixer: () => void;
}

/**
 * Bottom sheet that lets the user quickly pick a single kit (soloKitId)
 * or jump to the full Mixer to configure multi-layer blending.
 */
export const KitPickerSheet: React.FC<Props> = ({ visible, onClose, onOpenMixer }) => {
  const { kits, layers, soloKitId, setSoloKitId } = usePads();

  /**
   * Active kit for display purposes:
   * - if soloKitId is set, that kit is "selected"
   * - otherwise the first enabled layer's kit counts as selected
   */
  const activeKitId =
    soloKitId ?? layers.find((l) => l.enabled && !l.muted)?.kitId ?? null;

  const isLayerMode = !soloKitId;

  const handleSelectKit = (kitId: string) => {
    setSoloKitId(kitId);
    onClose();
  };

  const handleLayerMode = () => {
    // Clear solo → go back to layer mix
    setSoloKitId(null);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />

      <View style={styles.sheet}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>Escolher Kit</Text>
          <TouchableOpacity onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <Ionicons name="close" size={22} color={THEME.text} />
          </TouchableOpacity>
        </View>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.list}>
          {/* Layer Mix option (restore multi-layer blend) */}
          <TouchableOpacity
            style={[styles.kitRow, isLayerMode && styles.kitRowActive]}
            onPress={handleLayerMode}
            activeOpacity={0.75}
          >
            <View style={[styles.colorBar, { backgroundColor: THEME.cyan }]} />
            <View style={styles.kitInfo}>
              <Text style={[styles.kitName, isLayerMode && { color: THEME.cyan }]}>
                Mix de Camadas
              </Text>
              <Text style={styles.kitSub}>
                {layers.filter((l) => l.enabled && !l.muted).length} camada(s) ativa(s) —
                configurar no Mixer
              </Text>
            </View>
            {isLayerMode && (
              <Ionicons name="checkmark-circle" size={22} color={THEME.cyan} />
            )}
          </TouchableOpacity>

          {/* Individual kits */}
          {kits.map((kit) => {
            const selected = !isLayerMode && activeKitId === kit.id;
            return (
              <TouchableOpacity
                key={kit.id}
                style={[
                  styles.kitRow,
                  selected && { borderColor: `${kit.accentColor}88`, backgroundColor: `${kit.accentColor}18` },
                ]}
                onPress={() => handleSelectKit(kit.id)}
                activeOpacity={0.75}
              >
                <View style={[styles.colorBar, { backgroundColor: kit.accentColor }]} />
                <View style={styles.kitInfo}>
                  <Text style={[styles.kitName, selected && { color: kit.accentColor }]}>
                    {kit.name}
                  </Text>
                  <Text style={styles.kitSub}>
                    {kit.subtitle}
                    {kit.isBuiltIn ? '' : ' · Importado'}
                  </Text>
                </View>
                {kit.supportsMinor && (
                  <View style={styles.minorBadge}>
                    <Text style={styles.minorText}>MAJ/MIN</Text>
                  </View>
                )}
                {selected && (
                  <Ionicons name="checkmark-circle" size={22} color={kit.accentColor} />
                )}
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Footer: open full mixer */}
        <TouchableOpacity style={styles.mixerBtn} onPress={onOpenMixer} activeOpacity={0.8}>
          <Ionicons name="options-outline" size={17} color={THEME.primary} />
          <Text style={styles.mixerBtnText}>Abrir Mixer para combinar camadas</Text>
          <Ionicons name="chevron-forward" size={15} color={THEME.textMuted} />
        </TouchableOpacity>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  sheet: {
    backgroundColor: THEME.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: 1,
    borderColor: THEME.border,
    padding: 16,
    paddingBottom: 28,
    maxHeight: '78%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  title: {
    color: THEME.text,
    fontSize: 17,
    fontWeight: '800',
  },
  list: {
    gap: 8,
    paddingBottom: 4,
  },
  kitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: THEME.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 14,
    padding: 12,
  },
  kitRowActive: {
    borderColor: `${THEME.cyan}88`,
    backgroundColor: `${THEME.cyan}14`,
  },
  colorBar: {
    width: 5,
    height: 38,
    borderRadius: 3,
  },
  kitInfo: {
    flex: 1,
  },
  kitName: {
    color: THEME.text,
    fontSize: 14,
    fontWeight: '700',
  },
  kitSub: {
    color: THEME.textMuted,
    fontSize: 11,
    marginTop: 2,
  },
  minorBadge: {
    backgroundColor: THEME.primarySoft,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    marginRight: 4,
  },
  minorText: {
    color: THEME.primary,
    fontSize: 9,
    fontWeight: '800',
  },
  mixerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
    backgroundColor: THEME.surfaceElevated,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 13,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  mixerBtnText: {
    flex: 1,
    color: THEME.text,
    fontSize: 13,
    fontWeight: '700',
  },
});
