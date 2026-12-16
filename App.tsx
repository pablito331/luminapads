import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Platform, StyleSheet, Text, TouchableOpacity, View, ActivityIndicator } from 'react-native';
import { THEME } from './src/constants/theme';
import { PadsProvider, usePads, type AppTabId } from './src/context/PadsContext';
import { OnboardingTour } from './src/components/OnboardingTour';
import { DualScreen } from './src/screens/DualScreen';
import { StageScreen } from './src/screens/StageScreen';
import { StudioScreen } from './src/screens/StudioScreen';
import type { UpdatesScreenProps } from './src/screens/UpdatesScreen';
import {
  checkForAppUpdate,
  CURRENT_APP_VERSION,
  downloadAndInstallAppUpdate,
  type AppUpdate,
} from './src/services/appUpdates';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

const TABS: { id: AppTabId; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'dual', label: 'Ao vivo', icon: 'albums-outline' },
  { id: 'stage', label: 'Pads', icon: 'grid-outline' },
  { id: 'studio', label: 'Estúdio', icon: 'options-outline' },
];

const AppShell: React.FC = () => {
  const { ready, activeTab, setActiveTab, engineState, onboardingDone, completeOnboarding } =
    usePads();
  const [appUpdate, setAppUpdate] = useState<AppUpdate | null>(null);
  const [updateStatus, setUpdateStatus] = useState<UpdatesScreenProps['status']>('idle');
  const [updateMessage, setUpdateMessage] = useState('A verificação automática ainda não foi concluída.');
  const [updateError, setUpdateError] = useState<string | null>(null);
  const startupCheckStarted = useRef(false);

  const installUpdate = useCallback(async (update: AppUpdate) => {
    setUpdateStatus('downloading');
    setUpdateError(null);
    setUpdateMessage(`Baixando a versão ${update.version} do GitHub...`);
    try {
      await downloadAndInstallAppUpdate(update);
      setUpdateStatus('available');
      setUpdateMessage('O instalador do Android foi aberto. Conclua ou cancele a instalação na tela do sistema.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Não foi possível instalar a atualização.';
      setUpdateStatus('error');
      setUpdateError(message);
      setUpdateMessage('Falha ao baixar ou abrir o instalador.');
      Alert.alert('Falha na atualização', message);
    }
  }, []);

  const checkForUpdates = useCallback(async (promptForDownload: boolean) => {
    setUpdateStatus('checking');
    setUpdateError(null);
    setUpdateMessage('Verificando releases no GitHub...');
    try {
      const result = await checkForAppUpdate();
      if (result.kind === 'update') {
        setAppUpdate(result.update);
        setUpdateStatus('available');
        setUpdateMessage(`A versão ${result.update.version} está disponível no GitHub.`);
        if (promptForDownload) {
          Alert.alert(
            `Lumina Pads ${result.update.version} disponível`,
            'Deseja baixar o APK do GitHub e abrir o instalador do Android?',
            [
              { text: 'Depois', style: 'cancel' },
              { text: 'Baixar e instalar', onPress: () => void installUpdate(result.update) },
            ]
          );
        }
      } else if (result.kind === 'no-release') {
        setAppUpdate(null);
        setUpdateStatus('no-release');
        setUpdateMessage('Ainda não há um release publicado no GitHub.');
      } else {
        setAppUpdate(null);
        setUpdateStatus('current');
        setUpdateMessage('Você já está usando a versão mais recente.');
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Não foi possível verificar atualizações.';
      setUpdateStatus('error');
      setUpdateError(message);
      setUpdateMessage('Falha ao verificar atualizações no GitHub.');
    }
  }, [installUpdate]);

  useEffect(() => {
    if (!ready || Platform.OS !== 'android' || startupCheckStarted.current) return;
    startupCheckStarted.current = true;
    void checkForUpdates(true);
  }, [checkForUpdates, ready]);

  if (!ready) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={THEME.primary} />
        <Text style={styles.loadingText}>Carregando Lumina Pads...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StatusBar style="light" />

      <OnboardingTour visible={!onboardingDone} onDone={completeOnboarding} />

      <View style={styles.content}>
        {activeTab === 'dual' && <DualScreen />}
        {activeTab === 'stage' && <StageScreen />}
        {activeTab === 'studio' && (
          <StudioScreen
            currentVersion={CURRENT_APP_VERSION}
            update={appUpdate}
            status={updateStatus}
            message={updateMessage}
            error={updateError}
            isAndroid={Platform.OS === 'android'}
            onCheck={() => void checkForUpdates(false)}
            onInstall={() => {
              if (appUpdate) void installUpdate(appUpdate);
            }}
          />
        )}
      </View>

      <View style={styles.tabBar}>
        {TABS.map((tab) => {
          const active = activeTab === tab.id;
          const hasLiveBadge =
            (tab.id === 'stage' && engineState.isPlaying) ||
            (tab.id === 'dual' && engineState.isPlaying);

          return (
            <TouchableOpacity
              key={tab.id}
              style={styles.tabItem}
              onPress={() => setActiveTab(tab.id)}
              activeOpacity={0.7}
            >
              <View style={styles.iconWrap}>
                <Ionicons
                  name={tab.icon}
                  size={21}
                  color={active ? THEME.primary : THEME.textDim}
                />
                {hasLiveBadge && <View style={styles.liveDot} />}
              </View>
              <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{tab.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </SafeAreaView>
  );
};

export default function App() {
  return (
    <SafeAreaProvider>
      <PadsProvider>
        <AppShell />
      </PadsProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: THEME.bg,
  },
  loading: {
    flex: 1,
    backgroundColor: THEME.bg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    color: THEME.textMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  content: {
    flex: 1,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: THEME.surface,
    borderTopWidth: 1,
    borderTopColor: THEME.border,
    paddingTop: 8,
    paddingBottom: 6,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  iconWrap: {
    position: 'relative',
  },
  liveDot: {
    position: 'absolute',
    top: -1,
    right: -5,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: THEME.emerald,
  },
  tabLabel: {
    color: THEME.textDim,
    fontSize: 10,
    fontWeight: '700',
  },
  tabLabelActive: {
    color: THEME.primary,
  },
});
