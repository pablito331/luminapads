import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { THEME } from '../constants/theme';

interface Step {
  icon: keyof typeof Ionicons.glyphMap;
  iconColor: string;
  title: string;
  body: string;
}

const STEPS: Step[] = [
  {
    icon: 'musical-notes',
    iconColor: THEME.primary,
    title: 'Bem-vindo ao Lumina Pads',
    body: 'Pads harmônicos para ministração e adoração. Toque em qualquer tom para iniciar um pad contínuo com fade suave.',
  },
  {
    icon: 'grid-outline',
    iconColor: THEME.primary,
    title: 'Palco — 12 Tons Cromáticos',
    body: 'A aba Pads tem os 12 tons. Toque uma vez para iniciar o pad na nota escolhida. Toque na nota ativa para parar com fade out.',
  },
  {
    icon: 'albums-outline',
    iconColor: THEME.cyan,
    title: 'Dual — Pad + Ritmo juntos',
    body: 'A aba Dual combina o teclado de pads com o controle de ritmo (loops e sequenciador) numa tela só. Ideal para usar durante a pregação.',
  },
  {
    icon: 'options-outline',
    iconColor: '#A855F7',
    title: 'Mixer — Combine Kits',
    body: 'Em Estúdio → Mixer você mistura até 3 kits ao mesmo tempo (ex: Worship Pads + Doctor Shimmer) com volumes e oitavas independentes.',
  },
  {
    icon: 'pulse-outline',
    iconColor: THEME.emerald,
    title: 'Loops — Click e Groove',
    body: 'A aba Loops controla o metrônomo e os grooves de bateria. Você pode sincronizar o loop para iniciar automaticamente quando tocar o pad.',
  },
  {
    icon: 'list-outline',
    iconColor: '#F59E0B',
    title: 'Setlist — Sua programação',
    body: 'Em Estúdio → Setlist crie sua programação de músicas. Cada música salva nota, BPM, compasso e layers do mixer para troca rápida no palco.',
  },
  {
    icon: 'archive-outline',
    iconColor: '#EC4899',
    title: 'Kits — 4 kits prontos + importe os seus',
    body: 'O app vem com Worship Pads, Doctor Shimmer, Nebula PAD e Choir in the Skies. Importe seus próprios kits via ZIP, áudio ou link do Google Drive.',
  },
];

interface Props {
  visible: boolean;
  onDone: () => void;
}

export const OnboardingTour: React.FC<Props> = ({ visible, onDone }) => {
  const [step, setStep] = useState(0);
  const current = STEPS[step];
  const isLast = step === STEPS.length - 1;

  const handleNext = () => {
    if (isLast) {
      setStep(0);
      onDone();
    } else {
      setStep((s) => s + 1);
    }
  };

  const handleSkip = () => {
    setStep(0);
    onDone();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          {/* Step indicators */}
          <View style={styles.dots}>
            {STEPS.map((_, i) => (
              <TouchableOpacity key={i} onPress={() => setStep(i)}>
                <View
                  style={[
                    styles.dot,
                    i === step && { backgroundColor: current.iconColor, width: 20 },
                  ]}
                />
              </TouchableOpacity>
            ))}
          </View>

          {/* Icon */}
          <View style={[styles.iconRing, { borderColor: `${current.iconColor}55` }]}>
            <Ionicons name={current.icon} size={40} color={current.iconColor} />
          </View>

          {/* Text */}
          <Text style={styles.title}>{current.title}</Text>
          <Text style={styles.body}>{current.body}</Text>

          {/* Actions */}
          <TouchableOpacity style={[styles.nextBtn, { backgroundColor: current.iconColor }]} onPress={handleNext}>
            <Text style={styles.nextText}>{isLast ? 'Começar agora' : 'Próximo'}</Text>
            {!isLast && <Ionicons name="arrow-forward" size={16} color="#080A0F" />}
          </TouchableOpacity>

          {!isLast && (
            <TouchableOpacity style={styles.skipBtn} onPress={handleSkip}>
              <Text style={styles.skipText}>Pular tutorial</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    backgroundColor: THEME.surface,
    borderWidth: 1,
    borderColor: THEME.border,
    borderRadius: 24,
    padding: 26,
    width: '100%',
    maxWidth: 400,
    alignItems: 'center',
  },
  dots: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 28,
    alignItems: 'center',
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: THEME.border,
  },
  iconRing: {
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 2,
    backgroundColor: THEME.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  title: {
    color: THEME.text,
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 12,
  },
  body: {
    color: THEME.textMuted,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    marginBottom: 28,
  },
  nextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    width: '100%',
    paddingVertical: 14,
    borderRadius: 14,
    marginBottom: 10,
  },
  nextText: {
    color: '#080A0F',
    fontSize: 15,
    fontWeight: '800',
  },
  skipBtn: {
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  skipText: {
    color: THEME.textDim,
    fontSize: 13,
    fontWeight: '600',
  },
});
