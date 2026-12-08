import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Image, StyleSheet } from 'react-native';
import { useTheme } from '../ui/ThemeProvider';

const HOLD_MS = 900;
const LOGO_LIGHT = require('../../assets/logo-full-light.png');
const LOGO_DARK = require('../../assets/logo-full-dark.png');

/** The logo animation shown once when the app opens, over the first screen. With reduced motion it is shown still, then removed. */
export function IntroSplash() {
  const { colors, scheme } = useTheme();
  const [done, setDone] = useState(false);
  const logo = useState(() => new Animated.Value(0))[0];
  const out = useState(() => new Animated.Value(1))[0];

  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    void AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((reduce) => {
      if (!live) return;
      if (reduce) {
        logo.setValue(1);
        timer = setTimeout(() => setDone(true), HOLD_MS);
        return;
      }
      Animated.sequence([
        Animated.spring(logo, { toValue: 1, friction: 6, useNativeDriver: true }),
        Animated.delay(HOLD_MS),
        Animated.timing(out, { toValue: 0, duration: 350, useNativeDriver: true }),
      ]).start(() => { if (live) setDone(true); });
    });
    return () => { live = false; if (timer) clearTimeout(timer); };
  }, [logo, out]);

  if (done) return null;
  return (
    <Animated.View testID="intro-splash" accessible accessibilityLabel="ShifaKinetix"
      style={[styles.cover, { backgroundColor: colors.page, opacity: out }]}>
      <Animated.View style={[styles.box, { opacity: logo, transform: [{ scale: logo.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }]}>
        <Image source={scheme === 'dark' ? LOGO_DARK : LOGO_LIGHT} style={styles.logo} resizeMode="contain" />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  cover: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', zIndex: 100, elevation: 100 },
  box: { width: '80%', maxWidth: 420, aspectRatio: 900 / 496 },
  logo: { width: '100%', height: '100%' },
});
