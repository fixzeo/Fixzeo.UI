import type { CatalogService } from '@fixzeo/api-client';
import { useTranslation } from '@fixzeo/i18n';
import { formatRupees, toIstDateString } from '@fixzeo/shared';
import { AppText, DiagnoseArt, ServiceArt, useTheme, type ServiceArtKind } from '@fixzeo/ui';
import { ArrowRight } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';

import { isBookableTrade, type BookableTrade } from '../Booking/BookingDraft';
import { useReduceMotion } from './useReduceMotion';

const AUTO_ADVANCE_MS = 4500;

/** Maroon for the seasonal slide: a darker step of the brand coral that keeps white text readable. */
const MAROON = '#7E2B30';

type Season = 'winter' | 'summer' | 'monsoon';

/** Indian seasons by IST month: Mar–May summer, Jun–Oct monsoon, Nov–Feb winter. */
function currentSeason(now = new Date()): Season {
  const month = Number(toIstDateString(now).slice(5, 7));
  if (month >= 3 && month <= 5) return 'summer';
  if (month >= 6 && month <= 10) return 'monsoon';
  return 'winter';
}

/** The seasonal job: a specific rate-card service where there is one, else the whole trade. */
const SEASONAL: Record<Season, { code?: string; trade: BookableTrade; art: ServiceArtKind }> = {
  winter: { code: 'geyser_repair', trade: 'plumbing', art: 'winter' },
  summer: { code: 'ceiling_fan_repair', trade: 'electrical', art: 'summer' },
  monsoon: { trade: 'waterproofing', art: 'monsoon' },
};

interface Slide {
  key: string;
  title: string;
  body: string;
  cta: string;
  chip?: string;
  art: ReactNode;
  tone: 'deep' | 'maroon' | 'dark';
  onPress: () => void;
}

/**
 * Home's coloured top block: the `header` (address, search) and the auto-swiping slides for the
 * offer, this season's repair and "describe the problem" share one background, whose colour
 * follows the slide as it swipes. Swipe to browse; auto-advance pauses while touching and is off
 * when the phone's "reduce motion" setting is on.
 */
export function HomeCarousel({
  header,
  catalog,
  onOffer,
  onDescribe,
  onTrade,
  onService,
}: {
  header: ReactNode;
  catalog: CatalogService[];
  onOffer: () => void;
  onDescribe: () => void;
  onTrade: (trade: BookableTrade) => void;
  onService: (trade: BookableTrade, serviceId: string) => void;
}) {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const scroller = useRef<ScrollViewInstance>(null);
  const scrollX = useRef(new Animated.Value(0)).current;
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduceMotion = useReduceMotion();

  // ---- Slides (only real catalogue data) ----
  const season = currentSeason();
  const seasonal = SEASONAL[season];
  const seasonalService = seasonal.code ? catalog.find((s) => s.code.replace(/^dev-/, '') === seasonal.code) : undefined;
  const tradePrices = catalog.filter((s) => s.trade === seasonal.trade && s.jobType === 'quick_fix').map((s) => s.pricePaise);
  const seasonalPrice = seasonalService ? seasonalService.pricePaise : tradePrices.length ? Math.min(...tradePrices) : null;

  const slides: Slide[] = [
    {
      key: 'offer',
      title: t('home.bannerTitle'),
      body: t('home.bannerBody'),
      cta: t('home.bannerCta'),
      art: <ServiceArt kind="toolbox" size={78} />,
      tone: 'deep',
      onPress: onOffer,
    },
    {
      key: 'season',
      title: t(`home.slides.${season}Title`),
      body: t(`home.slides.${season}Body`),
      cta: t(`home.slides.${season}Cta`),
      chip: seasonalPrice != null ? t('home.fromPrice', { price: formatRupees(seasonalPrice) }) : undefined,
      art: <ServiceArt kind={seasonal.art} size={78} />,
      tone: 'maroon',
      onPress: () => {
        if (seasonalService && isBookableTrade(seasonalService.trade)) onService(seasonalService.trade, seasonalService.id);
        else onTrade(seasonal.trade);
      },
    },
    {
      key: 'describe',
      title: t('home.slides.describeTitle'),
      body: t('home.slides.describeBody'),
      cta: t('home.problemCta'),
      art: <DiagnoseArt width={74} />,
      tone: 'dark',
      onPress: onDescribe,
    },
  ];
  const count = slides.length;

  // ---- Auto-advance ----
  useEffect(() => {
    if (!width || paused || reduceMotion) return;
    const id = setInterval(() => {
      setIndex((i) => {
        const next = (i + 1) % count;
        scroller.current?.scrollTo({ x: next * width, animated: true });
        return next;
      });
    }, AUTO_ADVANCE_MS);
    return () => clearInterval(id);
  }, [width, paused, reduceMotion, count]);

  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.floor(e.nativeEvent.layout.width));
  const onMomentumEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!width) return;
    setIndex(Math.round(e.nativeEvent.contentOffset.x / width));
    setPaused(false);
  };

  const toneBg = (tone: Slide['tone']) => (tone === 'deep' ? colors.ink : tone === 'maroon' ? MAROON : colors.night);
  // The whole block's colour follows the swipe, blending between neighbouring slides.
  const background =
    width > 0
      ? scrollX.interpolate({
          inputRange: slides.map((_, i) => i * width),
          outputRange: slides.map((s) => toneBg(s.tone)),
          extrapolate: 'clamp',
        })
      : toneBg(slides[0]!.tone);

  return (
    <Animated.View style={[styles.block, { backgroundColor: background, borderBottomLeftRadius: radius.xl, borderBottomRightRadius: radius.xl }]}>
      {header}
      <View onLayout={onLayout}>
        <Animated.ScrollView
          ref={scroller}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], { useNativeDriver: false })}
          onScrollBeginDrag={() => setPaused(true)}
          onMomentumScrollEnd={onMomentumEnd}
          onScrollEndDrag={() => setPaused(false)}
          scrollEventThrottle={16}
          style={width ? { width } : undefined}
        >
          {slides.map((s, i) => (
            <View key={s.key} style={{ width: width || 1, flexGrow: 1 }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${t('home.slides.label', { index: i + 1, count })}. ${s.title}. ${s.cta}`}
                onPress={s.onPress}
                style={({ pressed }) => [
                  styles.slide,
                  { paddingHorizontal: spacing.lg, paddingTop: spacing.xs, paddingBottom: spacing.lg + 4, opacity: pressed ? 0.92 : 1 },
                ]}
              >
                <View style={[styles.ring, { width: 220, height: 220, right: -70, top: -40 }, s.tone === 'dark' && styles.ringWarm]} />
                {s.tone === 'dark' ? <View style={[styles.ring, styles.ringWarm, { width: 150, height: 150, left: -100, bottom: -95 }]} /> : null}

                <View style={{ flex: 1, gap: spacing.xs }}>
                  {s.chip ? (
                    <View style={[styles.chip, { backgroundColor: colors.surface, borderRadius: radius.pill }]}>
                      <AppText variant="label" tone="primary" style={{ fontSize: 11, lineHeight: 14 }}>
                        {s.chip}
                      </AppText>
                    </View>
                  ) : null}
                  <AppText variant="heading" numberOfLines={2} style={{ color: colors.onInk, fontSize: 19, lineHeight: 24 }}>
                    {s.title}
                  </AppText>
                  <AppText variant="caption" numberOfLines={2} style={{ color: colors.onInkMuted }}>
                    {s.body}
                  </AppText>
                  {s.tone === 'dark' ? (
                    // The dark slide reads as a plain white link, not a pill
                    <View style={[styles.row, { gap: spacing.xs, marginTop: spacing.sm, alignSelf: 'flex-start' }]}>
                      <AppText variant="bodyStrong" style={{ color: colors.onInk }}>
                        {s.cta}
                      </AppText>
                      <ArrowRight color={colors.onInk} size={18} />
                    </View>
                  ) : (
                    <View style={[styles.row, styles.cta, { gap: spacing.xs, marginTop: spacing.sm, borderRadius: radius.pill, backgroundColor: colors.surface }]}>
                      <AppText variant="label" style={{ color: colors.primaryText }}>
                        {s.cta}
                      </AppText>
                      <ArrowRight color={colors.primaryText} size={16} />
                    </View>
                  )}
                </View>
                <View style={[styles.disc, { backgroundColor: colors.surface }]}>{s.art}</View>
              </Pressable>
            </View>
          ))}
        </Animated.ScrollView>

        {/* Page dots at the bottom of the block: the current one is a short white bar */}
        <View
          pointerEvents="none"
          style={[styles.row, styles.dots, { gap: 6, bottom: spacing.sm + 2 }]}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {slides.map((s, i) => (
            <View key={s.key} style={[styles.dot, { width: i === index ? 18 : 6, backgroundColor: i === index ? colors.onInk : 'rgba(255,255,255,0.45)' }]} />
          ))}
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  block: { overflow: 'hidden' },
  dots: { position: 'absolute', left: 0, right: 0, justifyContent: 'center' },
  slide: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 120, overflow: 'hidden' },
  ring: { position: 'absolute', borderRadius: 999, borderWidth: 22, borderColor: 'rgba(255,255,255,0.08)' },
  /** Brand-coral arcs on the dark slide. */
  ringWarm: { borderColor: 'rgba(217,104,104,0.28)' },
  disc: { width: 94, height: 94, borderRadius: 47, alignItems: 'center', justifyContent: 'center' },
  chip: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2 },
  cta: { alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 6 },
  dot: { height: 6, borderRadius: 3 },
});
