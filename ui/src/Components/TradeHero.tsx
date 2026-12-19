import { type BookableTrade, TopBar, useTradeTint } from '@fixzeo/app-shell';
import { useTranslation } from '@fixzeo/i18n';
import { AppText, useTheme } from '@fixzeo/ui';
import { useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { Sparkles } from 'lucide-react-native';
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TradeHeroArt } from './TradeHeroArt';

/**
 * The trade's banner: a full-width block in the trade's own light tint from the very top of the
 * screen (under the status bar) with the back arrow, the trade name and price promise, and the
 * trade's animated picture. The tint is light in both themes, so its text is always dark navy.
 */
export function TradeHero({ trade, fromPrice }: { trade: BookableTrade; fromPrice: string | null }) {
  const { t } = useTranslation();
  const { colors, spacing, radius, typography, isDark } = useTheme();
  const tint = useTradeTint(trade);
  const ink = colors.night;

  // Dark status bar text on the light block while this screen is in front.
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle('dark');
      return () => setStatusBarStyle(isDark ? 'light' : 'dark');
    }, [isDark]),
  );

  return (
    <View style={[styles.hero, { backgroundColor: tint.bg, borderBottomLeftRadius: radius.xl, borderBottomRightRadius: radius.xl }]}>
      {/* Decorative shapes */}
      <View style={[styles.blob, styles.blobSoft, { width: 220, height: 220, right: -70, top: -50, backgroundColor: tint.fg }]} />
      <View style={[styles.blob, styles.blobSoft, { width: 110, height: 110, left: -40, bottom: -50, backgroundColor: tint.fg }]} />
      <View style={[styles.dots, { right: spacing.lg, bottom: 8 }]}>
        {Array.from({ length: 12 }).map((_, i) => (
          <View key={i} style={[styles.dot, { backgroundColor: tint.fg }]} />
        ))}
      </View>

      <SafeAreaView edges={['top']} style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.md }}>
        <TopBar back color={ink} />
        <View style={[styles.row, { gap: spacing.sm }]}>
          <View style={{ flex: 1, gap: spacing.sm }}>
            {fromPrice ? (
              <View style={[styles.heroPill, { borderRadius: radius.pill, backgroundColor: colors.onInk }]}>
                <Sparkles color={tint.fg} size={12} />
                <AppText variant="label" style={{ color: tint.fg, fontSize: 11, lineHeight: 14 }}>
                  {t('home.fromPrice', { price: fromPrice })}
                </AppText>
              </View>
            ) : null}
            <AppText variant="title" accessibilityRole="header" style={{ color: ink, fontSize: 30, lineHeight: 36 }}>
              {t(`trades.${trade}`)}
            </AppText>
            <AppText variant="caption" style={{ color: ink, fontFamily: typography.label.fontFamily }}>
              {t('book.services.subtitle')}
            </AppText>
          </View>
          <TradeHeroArt trade={trade} />
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  hero: { overflow: 'hidden' },
  blob: { position: 'absolute', borderRadius: 999, opacity: 0.55 },
  blobSoft: { opacity: 0.08 },
  dots: { position: 'absolute', flexDirection: 'row', flexWrap: 'wrap', width: 44, gap: 6, opacity: 0.35 },
  dot: { width: 4, height: 4, borderRadius: 2 },
  heroPill: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3 },
});
