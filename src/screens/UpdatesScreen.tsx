import React from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { THEME } from '../constants/theme';
import type { AppUpdate } from '../services/appUpdates';

export interface UpdatesScreenProps {
  currentVersion: string;
  update: AppUpdate | null;
  status: 'idle' | 'checking' | 'available' | 'current' | 'no-release' | 'downloading' | 'error';
  message: string;
  error: string | null;
  isAndroid: boolean;
  onCheck: () => void;
  onInstall: () => void;
}

export const UpdatesScreen: React.FC<UpdatesScreenProps> = ({
  currentVersion,
  update,
  status,
  message,
  error,
  isAndroid,
  onCheck,
  onInstall,
}) => (
  <ScrollView contentContainerStyle={styles.content}>
    <Text style={styles.title}>Atualizações</Text>
    <View style={styles.card}>
      <Text style={styles.label}>Versão instalada</Text>
      <Text style={styles.version}>{currentVersion}</Text>
      <Text style={styles.description}>
        O app verifica os releases oficiais do GitHub. O download e a instalação só começam quando
        você escolher.
      </Text>

      {!isAndroid && (
        <Text style={styles.info}>
          A instalação direta do APK está disponível somente no Android.
        </Text>
      )}

      {(status === 'checking' || status === 'downloading') && (
        <ActivityIndicator color={THEME.primary} style={styles.spinner} />
      )}

      <Text style={[styles.status, error && styles.error]}>{error ?? message}</Text>

      {update && status !== 'downloading' && (
        <View style={styles.release}>
          <Text style={styles.releaseTitle}>Lumina Pads {update.version}</Text>
          {update.releaseNotes.length > 0 && (
            <Text style={styles.notes} numberOfLines={8}>
              {update.releaseNotes}
            </Text>
          )}
          {isAndroid && (
            <TouchableOpacity style={styles.primaryButton} onPress={onInstall}>
              <Text style={styles.primaryButtonText}>Baixar e instalar</Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      <TouchableOpacity
        style={[styles.secondaryButton, (status === 'checking' || status === 'downloading') && styles.disabled]}
        disabled={status === 'checking' || status === 'downloading'}
        onPress={onCheck}
      >
        <Text style={styles.secondaryButtonText}>Verificar atualizações</Text>
      </TouchableOpacity>
      <Text style={styles.footnote}>
        O Android pode pedir permissão para instalar apps baixados desta origem e sempre mostrará a
        confirmação final da instalação.
      </Text>
    </View>
  </ScrollView>
);

const styles = StyleSheet.create({
  content: {
    padding: 16,
    gap: 12,
  },
  title: {
    color: THEME.text,
    fontSize: 21,
    fontWeight: '800',
  },
  card: {
    backgroundColor: THEME.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: THEME.border,
    padding: 16,
    gap: 10,
  },
  label: {
    color: THEME.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  version: {
    color: THEME.primary,
    fontSize: 24,
    fontWeight: '800',
  },
  description: {
    color: THEME.textMuted,
    fontSize: 13,
    lineHeight: 19,
  },
  info: {
    color: THEME.cyan,
    fontSize: 12,
  },
  spinner: {
    marginVertical: 8,
  },
  status: {
    color: THEME.text,
    fontSize: 13,
    lineHeight: 19,
  },
  error: {
    color: THEME.danger,
  },
  release: {
    borderTopWidth: 1,
    borderTopColor: THEME.border,
    paddingTop: 12,
    gap: 10,
  },
  releaseTitle: {
    color: THEME.text,
    fontSize: 16,
    fontWeight: '800',
  },
  notes: {
    color: THEME.textMuted,
    fontSize: 12,
    lineHeight: 18,
  },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: THEME.primary,
    borderRadius: 10,
    paddingVertical: 12,
  },
  primaryButtonText: {
    color: THEME.bg,
    fontSize: 14,
    fontWeight: '800',
  },
  secondaryButton: {
    alignItems: 'center',
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 10,
    paddingVertical: 11,
  },
  secondaryButtonText: {
    color: THEME.text,
    fontSize: 13,
    fontWeight: '700',
  },
  disabled: {
    opacity: 0.5,
  },
  footnote: {
    color: THEME.textDim,
    fontSize: 11,
    lineHeight: 16,
  },
});
