import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View, ActivityIndicator } from 'react-native';
import { THEME } from './src/constants/theme';
import { PadsProvider, usePads, type AppTabId } from './src/context/PadsContext';
import { OnboardingTour } from './src/components/OnboardingTour';
import { DualScreen } from './src/screens/DualScreen';
import { LoopsScreen } from './src/screens/LoopsScreen';
import { SequencerScreen } from './src/screens/SequencerScreen';
import { StageScreen } from './src/screens/StageScreen';
import { StudioScreen } from './src/screens/StudioScreen';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

const TABS: { id: AppTabId; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'dual', label: 'Dual', icon: 'albums-outline' },
  { id: 'stage', label: 'Pads', icon: 'grid-outline' },
  { id: 'loops', label: 'Loops', icon: 'pulse-outline' },
  { id: 'sequencer', label: 'Sequência', icon: 'git-branch-outline' },
  { id: 'studio', label: 'Estúdio', icon: 'options-outline' },
];

const AppShell: React.FC = () => {
  const { ready, activeTab, setActiveTab, engineState, isLoopRunning, syncCountdownSec, onboardingDone, completeOnboarding } =
    usePads();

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
        {activeTab === 'loops' && <LoopsScreen />}
        {activeTab === 'sequencer' && <SequencerScreen />}
        {activeTab === 'studio' && <StudioScreen />}
      </View>

      <View style={styles.tabBar}>
        {TABS.map((tab) => {
          const active = activeTab === tab.id;
          const hasLiveBadge =
            (tab.id === 'stage' && engineState.isPlaying) ||
            (tab.id === 'loops' && isLoopRunning) ||
            (tab.id === 'dual' && (engineState.isPlaying || isLoopRunning)) ||
            (tab.id === 'sequencer' && syncCountdownSec !== null);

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
