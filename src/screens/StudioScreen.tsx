import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { THEME } from '../constants/theme';
import { KitsScreen } from './KitsScreen';
import { MixerScreen } from './MixerScreen';
import { SetlistScreen } from './SetlistScreen';
import { InputControlsScreen } from './InputControlsScreen';
import { UpdatesScreen, type UpdatesScreenProps } from './UpdatesScreen';

type SubTab = 'mixer' | 'setlist' | 'kits' | 'inputs' | 'updates';

export const StudioScreen: React.FC<UpdatesScreenProps> = (updatesProps) => {
  const [sub, setSub] = useState<SubTab>('mixer');

  return (
    <View style={styles.root}>
      <View style={styles.subBar}>
        {(
          [
            { id: 'mixer', label: 'Mixer & Fade' },
            { id: 'setlist', label: 'Setlist' },
            { id: 'kits', label: 'Kits & Importar' },
            { id: 'inputs', label: 'Controles' },
            { id: 'updates', label: 'Atualizar' },
          ] as { id: SubTab; label: string }[]
        ).map((item) => {
          const active = sub === item.id;
          return (
            <TouchableOpacity
              key={item.id}
              style={[styles.subBtn, active && styles.subBtnActive]}
              onPress={() => setSub(item.id)}
            >
              <Text style={[styles.subText, active && styles.subTextActive]}>{item.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={{ flex: 1 }}>
        {sub === 'mixer' && <MixerScreen />}
        {sub === 'setlist' && <SetlistScreen />}
        {sub === 'kits' && <KitsScreen />}
        {sub === 'inputs' && <InputControlsScreen />}
        {sub === 'updates' && <UpdatesScreen {...updatesProps} />}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: THEME.bg,
  },
  subBar: {
    flexDirection: 'row',
    backgroundColor: THEME.surface,
    borderBottomWidth: 1,
    borderBottomColor: THEME.border,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  subBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: THEME.surfaceElevated,
    alignItems: 'center',
  },
  subBtnActive: {
    backgroundColor: THEME.primary,
  },
  subText: {
    color: THEME.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  subTextActive: {
    color: '#080A0F',
    fontWeight: '800',
  },
});
