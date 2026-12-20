import { useAuth, useBookingClient, useBookingQuery, usePolling, type Booking, type LiveStatus } from '@fixzeo/api-client';
import {
  BookingCard,
  getLocalizedText,
  isBookableTrade,
  TradeIcon,
  translateHomeLabel,
  useBookingDraft,
} from '@fixzeo/app-shell';
import { useLanguage, useTranslation } from '@fixzeo/i18n';
import { formatRupees, type Trade } from '@fixzeo/shared';
import { AppText, DiagnoseArt, NEUTRAL_ART_CARD, useTheme } from '@fixzeo/ui';
import { useFocusEffect, useRouter } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { ChevronDown, ChevronRight, MapPin, Search } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { POPULAR_SERVICE_CODES, RECOMMENDED_SERVICE_CODES } from '../Booking/ServiceIcons';
import { getServicePhoto } from '../Booking/ServicePhotos';
import { HomeCarousel } from '../Components/HomeCarousel';
import { ServicePicture } from '../Components/ServicePicture';
import { useCurrentPlace } from '../Location/CurrentPlace';
import { ApprovalSummaryBanner, NotificationBell } from '../Notifications/ApprovalBanners';
import { useCustomerNotifications, useRefreshOnFocus } from '../Notifications/CustomerNotifications';

const LIVE: Booking['status'][] = ['new', 'scheduled', 'in_progress'];

/**
 * Customer Home: one coloured top block (address, headline, search, the three promises and the
 * swiping highlights, whose colour follows the slide), a white live job card when a job is running,
 * then white sections: trades as tinted tiles, photo cards, popular services, "not sure" and recent bookings.
 */
export function CustomerHomeScreen() {
  const router = useRouter();
  const { account } = useAuth();
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { colors, spacing, radius, shadows, isDark } = useTheme();
  const { home, catalog, mostBookedIds, trades, startQuickFix, startProblem, startWithService } = useBookingDraft();
  const bookings = useBookingQuery((c) => c.listBookings(), []);

  const reloadBookings = bookings.reload;
  useFocusEffect(useCallback(() => reloadBookings(), [reloadBookings]));
  useRefreshOnFocus();
  const { approvals } = useCustomerNotifications();
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle('light');
      return () => setStatusBarStyle(isDark ? 'light' : 'dark');
    }, [isDark]),
  );

  const firstName = account?.fullName?.split(' ')[0] ?? '';
  // Top-left: the saved address, or (before one is saved) where the phone is, like other apps.
  const { current: place, retry: retryPlace } = useCurrentPlace();
  const locationOff = !home && place.state === 'off';
  const where = home
    ? { title: translateHomeLabel(home.label, t), subtitle: home.addressLine }
    : place.state === 'found' && place.place
      ? { title: place.place.title, subtitle: place.place.subtitle }
      : locationOff
        ? { title: t('home.locationOff'), subtitle: t('home.locationOffHint') }
        : { title: firstName ? t('home.greetingName', { name: firstName }) : t('home.customer.greeting'), subtitle: null };
  // Every running "now" job gets its own card (two experts can be on the way at once).
  const liveJobs = (bookings.data ?? []).filter((b) => b.requestedNow && LIVE.includes(b.status));
  const recent = (bookings.data ?? []).filter((b) => !liveJobs.includes(b)).slice(0, 2);
  const byCode = (codes: string[]) =>
    codes.map((code) => catalog.find((s) => s.code.replace(/^dev-/, '') === code)).filter((s): s is NonNullable<typeof s> => !!s);
  const popular = byCode(POPULAR_SERVICE_CODES);
  // "Most booked" from real bookings once at least 4 services have been booked lately; until then a
  // hand-picked list, titled "Recommended" so the label stays true.
  // Only fixed-price services: inspection visits are booked through "Not sure what is wrong?".
  const ranked = mostBookedIds
    .map((id) => catalog.find((s) => s.id === id))
    .filter((s): s is NonNullable<typeof s> => !!s && s.jobType === 'quick_fix' && isBookableTrade(s.trade))
    // The row shows real photos, so it lists only services that have one (no mix of photos and drawings).
    .filter((s) => getServicePhoto(s.code) != null);
  const showRanked = ranked.length >= 4;
  const mostBooked = showRanked ? ranked : byCode(RECOMMENDED_SERVICE_CODES);
  const openService = (s: (typeof catalog)[number]) => {
    if (!isBookableTrade(s.trade)) return;
    startWithService(s.trade, s.id);
    router.push({ pathname: '/book/[trade]', params: { trade: s.trade } });
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xl, gap: spacing.sm }} showsVerticalScrollIndicator={false}>
        {/* ---------------- Coloured top block: address, search, promises and the swiping highlights share one background ---------------- */}
        <HomeCarousel
          header={
            <SafeAreaView
              edges={['top']}
              style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xs, gap: spacing.sm }}
            >
              <View style={[styles.row, { gap: spacing.md }]}>
                <Pressable
                  onPress={() => (locationOff ? retryPlace() : router.navigate('/account'))}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.row, { flex: 1, gap: spacing.sm, opacity: pressed ? 0.7 : 1 }]}
                >
                  <MapPin color={colors.onInk} size={20} />
                  <View style={{ flexShrink: 1 }}>
                    <AppText variant="heading" numberOfLines={1} style={{ color: colors.onInk }}>
                      {where.title}
                    </AppText>
                    {where.subtitle ? (
                      <AppText variant="caption" numberOfLines={1} style={{ color: colors.onInkMuted }}>
                        {where.subtitle}
                      </AppText>
                    ) : null}
                  </View>
                  {where.subtitle && !locationOff ? <ChevronDown color={colors.onInk} size={16} /> : null}
                </Pressable>
                <NotificationBell onInk />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('tabs.account')}
                  hitSlop={4}
                  onPress={() => router.navigate('/account')}
                  style={({ pressed }) => [styles.avatar, { backgroundColor: pressed ? colors.primarySoft : colors.surface }]}
                >
                  <AppText variant="heading" tone="primary">
                    {(firstName[0] ?? 'F').toUpperCase()}
                  </AppText>
                </Pressable>
              </View>

              {/* Search: opens the Services tab, where the search box lives */}
              <Pressable
                accessibilityRole="search"
                accessibilityLabel={t('servicesTab.search')}
                onPress={() => router.navigate('/services')}
                style={({ pressed }) => [
                  styles.row,
                  styles.search,
                  {
                    gap: spacing.sm,
                    borderRadius: radius.pill,
                    paddingHorizontal: spacing.lg,
                    backgroundColor: pressed ? colors.background : colors.surface,
                  },
                ]}
              >
                <Search color={colors.textMuted} size={20} />
                <AppText tone="faint" numberOfLines={1} style={{ flex: 1 }}>
                  {t('servicesTab.search')}
                </AppText>
              </Pressable>
            </SafeAreaView>
          }
          catalog={catalog}
          onOffer={() => router.navigate('/services')}
          onDescribe={() => {
            startProblem(null);
            router.push('/book/problem');
          }}
          onTrade={(trade) => {
            startQuickFix(trade);
            router.push({ pathname: '/book/[trade]', params: { trade } });
          }}
          onService={(trade, serviceId) => {
            startWithService(trade, serviceId);
            router.push({ pathname: '/book/[trade]', params: { trade } });
          }}
        />

        {/* ---------------- A material waits for his approval: first thing under the coloured block ---------------- */}
        {approvals.length > 0 ? (
          <View style={{ paddingHorizontal: spacing.lg, marginTop: spacing.md }}>
            <ApprovalSummaryBanner />
          </View>
        ) : null}

        {/* ---------------- Live job: right under the coloured block, so the highlights stay visible ---------------- */}
        {liveJobs.length > 0 ? (
          <View style={{ paddingHorizontal: spacing.lg, gap: spacing.md, marginTop: spacing.md }}>
            {liveJobs.map((live) => (
              <LiveTicket
                key={live.id}
                booking={live}
                onPress={() =>
                  router.push({
                    pathname: '/bookings/[id]',
                    params: { id: live.id },
                  })
                }
              />
            ))}
          </View>
        ) : null}

        {/* ---------------- Trades as category tiles ---------------- */}
        <Section title={t('home.quickFixTitle')}>
          <View style={[styles.grid, { rowGap: spacing.md }]}>
            {trades.map((trade) => {
              const name = t(`trades.${trade}`);
              return (
                <Pressable
                  key={trade}
                  accessibilityRole="button"
                  accessibilityLabel={name}
                  onPress={() => {
                    startQuickFix(trade);
                    router.push({
                      pathname: '/book/[trade]',
                      params: { trade },
                    });
                  }}
                  style={({ pressed }) => [styles.tile, { opacity: pressed ? 0.6 : 1 }]}
                >
                  <TradeIcon trade={trade} size={66} round navy />
                  <AppText variant="label" align="center" numberOfLines={2}>
                    {name}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </Section>

        {/* ---------------- Most booked (or recommended) services ---------------- */}
        {mostBooked.length ? (
          <Section title={t(showRanked ? 'home.mostBooked' : 'home.recommended')}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ marginHorizontal: -spacing.lg, marginVertical: -spacing.sm }}
              contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, gap: spacing.md }}
            >
              {mostBooked.map((s) => {
                const name = getLocalizedText(s.name, language);
                const photo = getServicePhoto(s.code);
                return (
                  <Pressable
                    key={s.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${name}, ${formatRupees(s.pricePaise)}`}
                    onPress={() => openService(s)}
                    style={({ pressed }) => [
                      styles.bookedCard,
                      { borderRadius: radius.xl, backgroundColor: colors.surface, boxShadow: shadows.card, transform: [{ scale: pressed ? 0.98 : 1 }] },
                    ]}
                  >
                    <View style={{ borderRadius: radius.xl, overflow: 'hidden' }}>
                      <View style={[styles.bookedArt, { backgroundColor: NEUTRAL_ART_CARD.bg }]}>
                        {photo ? <Image source={photo} resizeMode="cover" style={styles.bookedPhoto} accessibilityIgnoresInvertColors /> : null}
                        <View style={[styles.priceTag, { borderRadius: radius.sm, backgroundColor: colors.overlay }]}>
                          <AppText variant="label" style={{ color: colors.onInk }}>
                            {formatRupees(s.pricePaise)}
                          </AppText>
                        </View>
                      </View>
                      <View style={{ padding: spacing.md, gap: 2 }}>
                        <AppText variant="bodyStrong" numberOfLines={2} style={{ minHeight: 46 }}>
                          {name}
                        </AppText>
                        <AppText variant="caption" tone="faint" numberOfLines={1}>
                          {t('book.services.fixedPrice')} · {t(`trades.${s.trade}`)}
                        </AppText>
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          </Section>
        ) : null}

        {/* ---------------- Popular services ---------------- */}
        {popular.length ? (
          <Section
            title={t('home.popular')}
            right={
              <Pressable accessibilityRole="link" onPress={() => router.navigate('/services')} hitSlop={14}>
                <AppText variant="label" tone="primary" style={{ textDecorationLine: 'underline' }}>
                  {t('home.more')}
                </AppText>
              </Pressable>
            }
          >
            <View style={[styles.grid, { rowGap: spacing.md }]}>
              {popular.map((s) => {
                const name = getLocalizedText(s.name, language);
                return (
                  <Pressable
                    key={s.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${name}, ${formatRupees(s.pricePaise)}`}
                    onPress={() => openService(s)}
                    style={({ pressed }) => [styles.tile, { opacity: pressed ? 0.6 : 1 }]}
                  >
                    <ServiceTile code={s.code} trade={s.trade} />
                    <AppText variant="caption" align="center" numberOfLines={2}>
                      {name}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </Section>
        ) : null}

        {/* ---------------- Not sure? ---------------- */}
        <View style={{ backgroundColor: colors.surface, padding: spacing.lg }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('home.notSureTitle')}
            onPress={() => {
              startProblem(null);
              router.push('/book/problem');
            }}
            style={({ pressed }) => [
              styles.row,
              {
                gap: spacing.md,
                padding: spacing.lg,
                borderRadius: radius.xl,
                backgroundColor: pressed ? colors.primarySoft : colors.accentSoft,
              },
            ]}
          >
            <DiagnoseArt width={64} />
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
        </View>

        {/* ---------------- Recent bookings ---------------- */}
        {recent.length ? (
          <Section
            title={t('home.yourBookings')}
            right={
              <Pressable accessibilityRole="link" onPress={() => router.navigate('/bookings')} hitSlop={14}>
                <AppText variant="label" tone="primary" style={{ textDecorationLine: 'underline' }}>
                  {t('home.seeAll')}
                </AppText>
              </Pressable>
            }
          >
            <View style={{ gap: spacing.md }}>
              {recent.map((b) => (
                <BookingCard
                  key={b.id}
                  booking={b}
                  onPress={() =>
                    router.push({
                      pathname: '/bookings/[id]',
                      params: { id: b.id },
                    })
                  }
                />
              ))}
            </View>
          </Section>
        ) : null}
      </ScrollView>
    </View>
  );
}

/** Full-width white block with a heading, as in the reference layout. */
function Section({ title, right, children }: { title: string; right?: React.ReactNode; children: React.ReactNode }) {
  const { colors, spacing } = useTheme();
  return (
    <View
      style={{
        backgroundColor: colors.surface,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.lg,
        gap: spacing.md,
      }}
    >
      <View style={[styles.row, { justifyContent: 'space-between', gap: spacing.md }]}>
        <AppText variant="heading" accessibilityRole="header" style={{ fontSize: 20, lineHeight: 26, flexShrink: 1 }}>
          {title}
        </AppText>
        {right}
      </View>
      {children}
    </View>
  );
}

/** A service picture (photo, or drawing on a neutral grey card). */
function ServiceTile({ code, trade }: { code: string; trade: Trade }) {
  const { radius } = useTheme();
  return <ServicePicture code={code} trade={trade} artSize={56} style={[styles.box, { borderRadius: radius.lg }]} />;
}

/** The live "now" job as a white floating card with a green "live" dot, refreshed every few seconds. */
function LiveTicket({ booking, onPress }: { booking: Booking; onPress: () => void }) {
  const client = useBookingClient();
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { colors, spacing, radius, shadows } = useTheme();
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
  // The booked service is the title (like "Tap leaking"); a booking without one shows the status there.
  const first = booking.items[0];
  const title = first ? getLocalizedText(first.name, language) : text;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={first ? `${title}, ${text}` : text}
      onPress={onPress}
      style={({ pressed }) => [
        { backgroundColor: colors.surface, borderRadius: radius.xl, padding: spacing.lg, gap: spacing.md, boxShadow: shadows.lift },
        { transform: [{ scale: pressed ? 0.99 : 1 }] },
      ]}
    >
      <View style={[styles.row, { gap: spacing.md }]}>
        <TradeIcon trade={booking.trade} size={48} />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="heading" numberOfLines={2}>
            {title}
          </AppText>
          <View style={[styles.row, { gap: spacing.sm }]}>
            <View style={[styles.liveDot, { backgroundColor: colors.success, boxShadow: `0px 0px 0px 4px ${colors.successSoft}` }]} />
            <AppText variant="caption" tone="muted" numberOfLines={2} style={{ flex: 1 }} accessibilityLiveRegion="polite">
              {first ? `${t(`trades.${booking.trade}`)} · ${text}` : t(`trades.${booking.trade}`)}
            </AppText>
          </View>
        </View>
        <ChevronRight color={colors.textFaint} size={20} />
      </View>
      {live?.startCode ? (
        <View style={[styles.row, { gap: spacing.md, borderTopWidth: 1, borderColor: colors.border, paddingTop: spacing.md }]}>
          <AppText variant="caption" tone="muted" style={{ flex: 1 }}>
            {t('live.code')}
          </AppText>
          <View style={[styles.row, { gap: spacing.xs }]}>
            {live.startCode.split('').map((d, i) => (
              <View key={i} style={[styles.codeTile, { borderRadius: radius.sm, backgroundColor: colors.primarySoft }]}>
                <AppText variant="number" style={{ color: colors.ink }}>
                  {d}
                </AppText>
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  search: { minHeight: 46 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  tile: { width: '25%', alignItems: 'center', gap: 4, paddingHorizontal: 2 },
  bookedCard: { width: 168 },
  bookedArt: { height: 124, alignItems: 'center', justifyContent: 'center' },
  bookedPhoto: { width: '100%', height: '100%' },
  priceTag: { position: 'absolute', left: 8, bottom: 8, paddingHorizontal: 8, paddingVertical: 2 },
  liveDot: { width: 8, height: 8, borderRadius: 4 },
  box: {
    width: 60,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeTile: {
    minWidth: 30,
    minHeight: 36,
    paddingHorizontal: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
