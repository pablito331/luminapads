import React, { useCallback, useEffect, useRef, useState } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';
import { THEME } from '../constants/theme';

interface RangeSliderProps {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  accentColor?: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}

export const RangeSlider: React.FC<RangeSliderProps> = ({
  value,
  min = 0,
  max = 1,
  step = 0.01,
  accentColor = THEME.primary,
  disabled = false,
  onChange,
}) => {
  const [width, setWidth] = useState(200);
  const widthRef = useRef(200);
  const startRatioRef = useRef(0);
  const configRef = useRef({ min, max, step, disabled, onChange });
  const [panHandlers, setPanHandlers] = useState<
    ReturnType<typeof PanResponder.create>['panHandlers'] | null
  >(null);

  useEffect(() => {
    configRef.current = { min, max, step, disabled, onChange };
  }, [min, max, step, disabled, onChange]);

  const clampedRatio = Math.max(0, Math.min(1, (value - min) / (max - min || 1)));

  const emitFromRatio = useCallback((ratio: number) => {
    const config = configRef.current;
    if (config.disabled) return;
    const r = Math.max(0, Math.min(1, ratio));
    const raw = config.min + r * (config.max - config.min);
    const snapped = Math.round(raw / config.step) * config.step;
    const fixed = Number(Math.max(config.min, Math.min(config.max, snapped)).toFixed(4));
    config.onChange(fixed);
  }, []);

  useEffect(() => {
    const panResponder = PanResponder.create({
      onStartShouldSetPanResponder: () => !configRef.current.disabled,
      onMoveShouldSetPanResponder: () => !configRef.current.disabled,
      onPanResponderGrant: (evt) => {
        if (configRef.current.disabled) return;
        const x = evt.nativeEvent.locationX;
        const r = x / Math.max(1, widthRef.current);
        startRatioRef.current = Math.max(0, Math.min(1, r));
        emitFromRatio(startRatioRef.current);
      },
      onPanResponderMove: (_evt, gesture) => {
        if (configRef.current.disabled) return;
        const r = startRatioRef.current + gesture.dx / Math.max(1, widthRef.current);
        emitFromRatio(r);
      },
    });
    setPanHandlers(panResponder.panHandlers);
  }, [emitFromRatio]);

  return (
    <View
      style={[styles.container, disabled && styles.disabled]}
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width;
        widthRef.current = w;
        setWidth(w);
      }}
      {...(panHandlers ?? {})}
    >
      <View style={styles.track}>
        <View
          style={[
            styles.fill,
            {
              width: `${clampedRatio * 100}%`,
              backgroundColor: accentColor,
            },
          ]}
        />
      </View>
      <View
        style={[
          styles.thumb,
          {
            left: Math.max(0, Math.min(width - 20, clampedRatio * width - 10)),
            borderColor: accentColor,
          },
        ]}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    height: 34,
    justifyContent: 'center',
    position: 'relative',
  },
  disabled: {
    opacity: 0.4,
  },
  track: {
    height: 6,
    borderRadius: 3,
    backgroundColor: THEME.surfaceHighlight,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 3,
  },
  thumb: {
    position: 'absolute',
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: THEME.text,
    borderWidth: 2.5,
    elevation: 3,
  },
});
