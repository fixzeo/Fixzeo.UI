import { useAuth, useBookingClient, useBookingQuery, usePolling, type Booking, type LiveStatus } from '@fixzeo/api-client';
import { useLanguage, useTranslation } from '@fixzeo/i18n';
import { formatRupees } from '@fixzeo/shared';
import { AppText, DiagnoseArt, HomeFixArt, useTheme } from '@fixzeo/ui';
import { useFocusEffect, useRouter } from 'expo-router';
import { BadgeCheck, BadgeIndianRupee, ChevronDown, ChevronRight, LayoutGrid, MapPin, ShieldCheck, Zap } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { BOOKABLE_TRADES, isBookableTrade, useBookingDraft } from '../Booking/BookingDraft';
import { translateHomeLabel, getLocalizedText } from '../Booking/BookingFormatters';
import { BookingCard, TradeIcon } from '../Booking/BookingComponents';
import { POPULAR_SERVICE_CODES, getServiceIcon } from '../Booking/ServiceIcons';

const LIVE: Booking['status'][] = ['new', 'scheduled', 'in_progress'];

/**
 * Customer Home, laid out like the big Indian consumer apps: a coloured header with the
 * address and an offer banner, then white cards of round category icons and service tiles.
 */
export function CustomerHomeScreen() {
  const router = useRouter();
  const { account } = useAuth();
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { colors, spacing, radius } = useTheme();
  const { home, catalog, startQuickFix, startProblem, startWithService } = useBookingDraft();
  const bookings = useBookingQuery((c) => c.listBookings(), []);

  const reloadBookings = bookings.reload;
  useFocusEffect(useCallback(() => reloadBookings(), [reloadBookings]));

  const firstName = account?.fullName?.split(' ')[0] ?? '';
  const live = (bookings.data ?? []).find((b) => b.requestedNow && LIVE.includes(b.status));
  const recent = (bookings.data ?? []).filter((b) => b !== live).slice(0, 2);
  const popular = POPULAR_SERVICE_CODES.map((code) => catalog.find((s) => s.code.replace(/^dev-/, '') === code)).filter(
    (s): s is NonNullable<typeof s> => !!s,
  );
  const fromPrice = (trade: string) => {
    const prices = catalog.filter((s) => s.trade === trade && s.jobType === 'quick_fix').map((s) => s.pricePaise);
    return prices.length ? formatRupees(Math.min(...prices)) : null;
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={{ paddingBottom: spacing['2xl'] }} showsVerticalScrollIndicator={false}>
        {/* ---------------- Header: gradient, address, banner ---------------- */}
        <View style={styles.header}>
          <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none" viewBox="0 0 100 100">
            <Defs>
              <LinearGradient id="hdr" x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor={colors.primaryPressed} />
                <Stop offset="1" stopColor={colors.primary} />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100" height="100" fill="url(#hdr)" />
          </Svg>
          <SafeAreaView edges={['top']}>
            <View style={[styles.row, { paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: spacing.md }]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('tabs.account')}
                onPress={() => router.navigate('/account')}
                style={[styles.avatar, { borderRadius: radius.pill, backgroundColor: colors.accent }]}
              >
                <AppText variant="heading" style={{ color: colors.text }}>
                  {(firstName[0] ?? 'F').toUpperCase()}
                </AppText>
              </Pressable>
              <View style={{ flex: 1 }}>
                <AppText variant="bodyStrong" tone="onPrimary" numberOfLines={1}>
                  {firstName ? t('home.greetingName', { name: firstName }) : t('home.customer.greeting')}
                </AppText>
                {home ? (
                  <Pressable onPress={() => router.navigate('/account')} style={[styles.row, { gap: 4 }]} accessibilityRole="button">
                    <MapPin color={colors.onPrimary} size={13} />
                    <AppText variant="caption" tone="onPrimary" numberOfLines={1} style={{ flexShrink: 1, opacity: 0.9 }}>
                      {translateHomeLabel(home.label, t)} · {home.addressLine}
                    </AppText>
                    <ChevronDown color={colors.onPrimary} size={14} />
                  </Pressable>
                ) : null}
              </View>
            </View>

            {/* Banner */}
            <Animated.View
              entering={FadeInDown.duration(450)}
              style={[styles.row, { paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing['3xl'] }]}
            >
              <View style={{ flex: 1, gap: spacing.sm }}>
                <AppText variant="title" tone="onPrimary">
                  {t('home.bannerTitle')}
                </AppText>
                <AppText variant="caption" tone="onPrimary" style={{ opacity: 0.85 }}>
                  {t('home.bannerBody')}
                </AppText>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.navigate('/services')}
                  style={({ pressed }) => [
                    styles.bannerCta,
                    { borderRadius: radius.pill, backgroundColor: pressed ? colors.primarySoft : colors.surface, marginTop: spacing.xs },
                  ]}
                >
                  <Zap color={colors.primary} size={16} fill={colors.primary} />
                  <AppText variant="bodyStrong" tone="primary">
                    {t('home.bannerCta')}
                  </AppText>
                </Pressable>
              </View>
              <HomeFixArt width={140} />
            </Animated.View>
          </SafeAreaView>
        </View>

        <View style={{ paddingHorizontal: spacing.lg, marginTop: -spacing['2xl'], gap: spacing.lg }}>
          {/* ---------------- Live booking strip ---------------- */}
          {live ? <LiveStrip booking={live} onPress={() => router.push({ pathname: '/bookings/[id]', params: { id: live.id } })} /> : null}

          {/* ---------------- Quick fix: round icons ---------------- */}
          <Section title={t('home.quickFixTitle')}>
            <View style={styles.row}>
              {BOOKABLE_TRADES.map((trade) => {
                const price = fromPrice(trade);
                return (
                  <Pressable
                    key={trade}
                    accessibilityRole="button"
                    accessibilityLabel={t(`trades.${trade}`)}
                    onPress={() => {
                      startQuickFix(trade);
                      router.push({ pathname: '/book/[trade]', params: { trade } });
                    }}
                    style={({ pressed }) => [styles.roundTile, { opacity: pressed ? 0.7 : 1 }]}
                  >
                    <TradeIcon trade={trade} size={56} filled />
                    <AppText variant="caption" align="center" numberOfLines={2} style={{ fontWeight: '600' }}>
                      {t(`trades.${trade}`)}
                    </AppText>
                    {price ? (
                      <AppText variant="caption" tone="faint" align="center" style={{ fontSize: 11 }}>
                        {t('home.fromPrice', { price })}
                      </AppText>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </Section>

          {/* ---------------- Promise pills ---------------- */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
            <Pill icon={<BadgeIndianRupee color={colors.accent} size={18} />} label={t('home.promiseNoVisitFee')} />
            <Pill icon={<ShieldCheck color={colors.success} size={18} />} label={t('home.promiseGuarantee')} />
            <Pill icon={<BadgeCheck color={colors.primary} size={18} />} label={t('home.promiseVerified')} />
          </ScrollView>

          {/* ---------------- Popular services: boxed tiles ---------------- */}
          {popular.length ? (
            <Section title={t('home.popular')}>
              <View style={[styles.grid, { rowGap: spacing.lg }]}>
                {popular.map((s) => {
                  const Icon = getServiceIcon(s.code, s.trade);
                  const name = getLocalizedText(s.name, language);
                  return (
                    <Pressable
                      key={s.id}
                      accessibilityRole="button"
                      accessibilityLabel={`${name}, ${formatRupees(s.pricePaise)}`}
                      onPress={() => {
                        if (!isBookableTrade(s.trade)) return;
                        startWithService(s.trade, s.id);
                        router.push({ pathname: '/book/[trade]', params: { trade: s.trade } });
                      }}
                      style={({ pressed }) => [styles.boxTile, { opacity: pressed ? 0.7 : 1 }]}
                    >
                      <View style={[styles.box, { borderRadius: radius.md, backgroundColor: colors.primarySoft }]}>
                        <Icon color={colors.primary} size={26} />
                      </View>
                      <AppText variant="caption" align="center" numberOfLines={2} style={{ fontWeight: '500' }}>
                        {name}
                      </AppText>
                    </Pressable>
                  );
                })}
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.navigate('/services')}
                  style={({ pressed }) => [styles.boxTile, { opacity: pressed ? 0.7 : 1 }]}
                >
                  <View style={[styles.box, { borderRadius: radius.md, backgroundColor: colors.accentSoft }]}>
                    <LayoutGrid color={colors.accent} size={26} />
                  </View>
                  <AppText variant="caption" align="center" style={{ fontWeight: '600', color: colors.primary }}>
                    {t('home.more')}
                  </AppText>
                </Pressable>
              </View>
            </Section>
          ) : null}

          {/* ---------------- Not sure? ---------------- */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('home.notSureTitle')}
            onPress={() => {
              startProblem(null);
              router.push('/book/problem');
            }}
            style={({ pressed }) => [
              styles.row,
              styles.card,
              {
                gap: spacing.md,
                padding: spacing.lg,
                borderRadius: radius.lg,
                backgroundColor: pressed ? colors.surfaceRaised : colors.surface,
                borderColor: colors.border,
              },
            ]}
          >
            <DiagnoseArt width={72} />
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="heading">{t('home.notSureTitle')}</AppText>
              <AppText variant="caption" tone="muted">
                {t('home.notSureBody')}
              </AppText>
              <View style={[styles.row, { gap: 2, marginTop: spacing.xs }]}>
                <AppText variant="bodyStrong" tone="primary">
                  {t('home.problemCta')}
                </AppText>
                <ChevronRight color={colors.primary} size={18} />
              </View>
            </View>
          </Pressable>

          {/* ---------------- Recent bookings ---------------- */}
          {recent.length ? (
            <View style={{ gap: spacing.md }}>
              <View style={[styles.row, { justifyContent: 'space-between' }]}>
                <AppText variant="heading">{t('home.yourBookings')}</AppText>
                <Pressable accessibilityRole="link" onPress={() => router.navigate('/bookings')} hitSlop={8} style={[styles.row, { gap: 2 }]}>
                  <AppText variant="bodyStrong" tone="primary">
                    {t('home.seeAll')}
                  </AppText>
                  <ChevronRight color={colors.primary} size={18} />
                </Pressable>
              </View>
              {recent.map((b) => (
                <BookingCard key={b.id} booking={b} onPress={() => router.push({ pathname: '/bookings/[id]', params: { id: b.id } })} />
              ))}
            </View>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const { colors, spacing, radius } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.lg }]}>
      <AppText variant="heading" accessibilityRole="header">
        {title}
      </AppText>
      {children}
    </View>
  );
}

function Pill({ icon, label }: { icon: React.ReactNode; label: string }) {
  const { colors, spacing, radius } = useTheme();
  return (
    <View
      style={[
        styles.row,
        {
          gap: spacing.sm,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm,
          borderRadius: radius.md,
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.border,
        },
      ]}
    >
      {icon}
      <AppText variant="caption" style={{ fontWeight: '600' }}>
        {label}
      </AppText>
    </View>
  );
}

/** Uber-style strip for a live "now" booking, refreshed every few seconds. */
function LiveStrip({ booking, onPress }: { booking: Booking; onPress: () => void }) {
  const client = useBookingClient();
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const [live, setLive] = useState<LiveStatus | null>(null);
  usePolling(async () => setLive(await client.liveStatus(booking.id)), 5000, true);

  const name = live?.pro?.name.split(' ')[0] ?? '';
  const text =
    !live || live.status === 'requested'
      ? t('home.liveSearching')
      : live.status === 'accepted'
        ? t('home.liveAssigned', { name })
        : live.status === 'en_route'
          ? t('home.liveOnTheWay', { name })
          : live.status === 'arrived'
            ? t('home.liveArrived', { name })
            : t('home.liveWorking');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={text}
      onPress={onPress}
      style={[styles.row, styles.card, { gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.text, borderColor: colors.text }]}
    >
      <View style={[styles.liveDot, { backgroundColor: live && live.status !== 'requested' ? colors.success : colors.accent }]} />
      <View style={{ flex: 1 }}>
        <AppText variant="bodyStrong" tone="onPrimary">
          {text}
        </AppText>
        <AppText variant="caption" tone="onPrimary" style={{ opacity: 0.75 }}>
          {t(`trades.${booking.trade}`)}
          {live?.startCode ? ` · ${t('live.code')} ${live.startCode}` : ''}
        </AppText>
      </View>
      <ChevronRight color={colors.onPrimary} size={20} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center' },
  avatar: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  bannerCta: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, paddingHorizontal: 16, minHeight: 40 },
  card: {
    borderWidth: 1,
    shadowColor: '#1B1A2E',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  roundTile: { flex: 1, alignItems: 'center', gap: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  boxTile: { width: '25%', alignItems: 'center', gap: 6, paddingHorizontal: 2 },
  box: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center' },
  liveDot: { width: 12, height: 12, borderRadius: 6 },
});
