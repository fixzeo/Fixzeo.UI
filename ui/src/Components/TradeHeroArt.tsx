import { type BookableTrade } from '@fixzeo/app-shell';
import { ServiceArt } from '@fixzeo/ui';
import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';

import { useReduceMotion } from './useReduceMotion';

const USE_NATIVE = Platform.OS !== 'web';
const BOX_W = 156;
const BOX_H = 144;
const DISC = 118;

type ParticleShape = 'drop' | 'spark' | 'chip' | 'rain';

interface Particle {
  shape: ParticleShape;
  /** Start position inside the art box. */
  x: number;
  y: number;
  /** Distance travelled over one cycle. */
  dx: number;
  dy: number;
  delay: number;
  duration: number;
  color: string;
  /** Spin over one cycle, in degrees (wood chips). */
  spin?: number;
}

const WATER = '#5BB8EE';
const RAIN = '#A9D8F6';
const SPARK = '#F6C343';
const WOOD = '#D9A066';
const WOOD_DARK = '#B9824A';

/** Per trade: what moves around the picture. Plumbing drips, electrical sparks, carpentry throws chips, furniture assembly sparkles, waterproofing rains. */
const PARTICLES: Record<BookableTrade, Particle[]> = {
  plumbing: [
    { shape: 'drop', x: 112, y: 58, dx: 0, dy: 40, delay: 0, duration: 1300, color: WATER },
    { shape: 'drop', x: 112, y: 58, dx: 0, dy: 40, delay: 450, duration: 1300, color: WATER },
    { shape: 'drop', x: 112, y: 58, dx: 0, dy: 40, delay: 900, duration: 1300, color: WATER },
    { shape: 'drop', x: 30, y: 36, dx: -6, dy: 26, delay: 700, duration: 1600, color: WATER },
  ],
  electrical: [
    { shape: 'spark', x: 20, y: 20, dx: 0, dy: 0, delay: 0, duration: 1400, color: SPARK },
    { shape: 'spark', x: 128, y: 14, dx: 0, dy: 0, delay: 350, duration: 1400, color: '#FFFFFF' },
    { shape: 'spark', x: 136, y: 98, dx: 0, dy: 0, delay: 700, duration: 1400, color: SPARK },
    { shape: 'spark', x: 10, y: 96, dx: 0, dy: 0, delay: 1050, duration: 1400, color: '#FFFFFF' },
    { shape: 'spark', x: 74, y: 2, dx: 0, dy: 0, delay: 525, duration: 1400, color: SPARK },
  ],
  carpentry: [
    { shape: 'chip', x: 76, y: 96, dx: -48, dy: -40, delay: 0, duration: 1200, color: WOOD, spin: 300 },
    { shape: 'chip', x: 76, y: 96, dx: -26, dy: -58, delay: 300, duration: 1200, color: WOOD_DARK, spin: -260 },
    { shape: 'chip', x: 76, y: 96, dx: 40, dy: -50, delay: 600, duration: 1200, color: WOOD, spin: 220 },
    { shape: 'chip', x: 76, y: 96, dx: 58, dy: -22, delay: 900, duration: 1200, color: WOOD_DARK, spin: -320 },
  ],
  furniture_assembly: [
    { shape: 'spark', x: 18, y: 24, dx: 0, dy: 0, delay: 0, duration: 1500, color: SPARK },
    { shape: 'chip', x: 120, y: 100, dx: 22, dy: -46, delay: 250, duration: 1500, color: WOOD, spin: 200 },
    { shape: 'spark', x: 132, y: 16, dx: 0, dy: 0, delay: 600, duration: 1500, color: '#FFFFFF' },
    { shape: 'chip', x: 40, y: 104, dx: -24, dy: -44, delay: 900, duration: 1500, color: WOOD_DARK, spin: -240 },
    { shape: 'spark', x: 8, y: 92, dx: 0, dy: 0, delay: 1150, duration: 1500, color: SPARK },
  ],
  appliances: [
    { shape: 'spark', x: 20, y: 24, dx: 0, dy: 0, delay: 0, duration: 1500, color: SPARK },
    { shape: 'spark', x: 130, y: 20, dx: 0, dy: 0, delay: 500, duration: 1500, color: '#FFFFFF' },
    { shape: 'drop', x: 110, y: 60, dx: 0, dy: 36, delay: 250, duration: 1400, color: WATER },
    { shape: 'spark', x: 12, y: 94, dx: 0, dy: 0, delay: 900, duration: 1500, color: SPARK },
  ],
  waterproofing: [
    { shape: 'rain', x: 14, y: -10, dx: -10, dy: 64, delay: 0, duration: 1100, color: RAIN },
    { shape: 'rain', x: 42, y: -14, dx: -10, dy: 64, delay: 550, duration: 1100, color: RAIN },
    { shape: 'rain', x: 70, y: -8, dx: -10, dy: 64, delay: 220, duration: 1100, color: RAIN },
    { shape: 'rain', x: 98, y: -12, dx: -10, dy: 64, delay: 770, duration: 1100, color: RAIN },
    { shape: 'rain', x: 126, y: -6, dx: -10, dy: 64, delay: 400, duration: 1100, color: RAIN },
    { shape: 'rain', x: 150, y: -10, dx: -10, dy: 64, delay: 900, duration: 1100, color: RAIN },
  ],
};

/** A value that runs 0 → 1 forever, starting after `delay` (still at 0 under reduce motion). */
function useCycle(duration: number, delay: number, still: boolean, easing = Easing.linear) {
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (still) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(value, { toValue: 1, duration, easing, useNativeDriver: USE_NATIVE }),
        Animated.timing(value, { toValue: 0, duration: 0, useNativeDriver: USE_NATIVE }),
      ]),
    );
    const timer = setTimeout(() => loop.start(), delay);
    return () => {
      clearTimeout(timer);
      loop.stop();
      value.setValue(0);
    };
  }, [value, duration, delay, still, easing]);
  return value;
}

function ParticleView({ p, still }: { p: Particle; still: boolean }) {
  const v = useCycle(p.duration, p.delay, still, p.shape === 'drop' ? Easing.in(Easing.quad) : Easing.out(Easing.quad));
  if (still) return null;
  const opacity =
    p.shape === 'spark'
      ? v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 0] })
      : v.interpolate({ inputRange: [0, 0.12, 0.75, 1], outputRange: [0, 1, 1, 0] });
  const transform: Record<string, Animated.AnimatedInterpolation<string | number>>[] = [
    { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, p.dx] }) },
    { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, p.dy] }) },
  ];
  if (p.shape === 'spark') transform.push({ scale: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.3, 1.1, 0.3] }) });
  if (p.spin) transform.push({ rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${p.spin}deg`] }) });

  return (
    <Animated.View pointerEvents="none" style={[styles.particle, { left: p.x, top: p.y, opacity, transform }]}>
      {p.shape === 'drop' ? <View style={[styles.drop, { backgroundColor: p.color }]} /> : null}
      {p.shape === 'rain' ? <View style={[styles.rain, { backgroundColor: p.color }]} /> : null}
      {p.shape === 'chip' ? <View style={[styles.chip, { backgroundColor: p.color }]} /> : null}
      {p.shape === 'spark' ? (
        <View style={styles.spark}>
          <View style={[styles.sparkBar, { width: 3, height: 16, backgroundColor: p.color }]} />
          <View style={[styles.sparkBar, { width: 16, height: 3, backgroundColor: p.color }]} />
        </View>
      ) : null}
    </Animated.View>
  );
}

/**
 * The trade's picture for the trade page banner, alive: the white disc floats, a dashed ring turns,
 * a soft pulse spreads out, and trade-specific bits move around it. Everything stays still when the
 * system asks for reduced motion.
 */
export function TradeHeroArt({ trade }: { trade: BookableTrade }) {
  const still = useReduceMotion();
  const [float] = useState(() => new Animated.Value(0));
  const spin = useCycle(16000, 0, still);
  const pulse = useCycle(2400, 0, still, Easing.out(Easing.quad));

  useEffect(() => {
    if (still) return;
    const ease = Easing.inOut(Easing.sin);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(float, { toValue: 1, duration: 1800, easing: ease, useNativeDriver: USE_NATIVE }),
        Animated.timing(float, { toValue: 0, duration: 1800, easing: ease, useNativeDriver: USE_NATIVE }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
      float.setValue(0);
    };
  }, [float, still]);

  const lift = { transform: [{ translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -6] }) }] };

  return (
    <View style={styles.box} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {!still ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.pulse,
            {
              opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }),
              transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.32] }) }],
            },
          ]}
        />
      ) : null}
      <Animated.View
        pointerEvents="none"
        style={[styles.ring, { transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }]}
      />
      <Animated.View style={[styles.disc, lift]}>
        <ServiceArt kind={trade} size={DISC - 10} />
      </Animated.View>
      {PARTICLES[trade].map((p, i) => (
        <ParticleView key={i} p={p} still={still} />
      ))}
    </View>
  );
}

const centre = (size: number) => ({ width: size, height: size, borderRadius: size / 2, left: (BOX_W - size) / 2, top: (BOX_H - size) / 2 });

const styles = StyleSheet.create({
  box: { width: BOX_W, height: BOX_H },
  disc: { position: 'absolute', ...centre(DISC), backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  ring: { position: 'absolute', ...centre(DISC + 20), borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.55)' },
  pulse: { position: 'absolute', ...centre(DISC), borderWidth: 2, borderColor: '#FFFFFF' },
  particle: { position: 'absolute' },
  drop: { width: 9, height: 9, borderRadius: 5, borderTopLeftRadius: 0, transform: [{ rotate: '45deg' }] },
  rain: { width: 2.5, height: 14, borderRadius: 2, transform: [{ rotate: '10deg' }] },
  chip: { width: 8, height: 4, borderRadius: 1 },
  spark: { width: 16, height: 16, alignItems: 'center', justifyContent: 'center' },
  sparkBar: { position: 'absolute', borderRadius: 2 },
});
