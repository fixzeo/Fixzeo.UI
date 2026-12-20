import { createRandomUuid, detectHazard, isBookingError, matchProblem, useBookingClient, type CasePhotoInput, type CatalogService, type SlotAvailability } from '@fixzeo/api-client';
import {
  type BookableTrade,
  getBookingErrorMessageKey,
  getLocalizedText,
  isBookableTrade,
  QuantityStepper,
  TopBar,
  TradeIcon,
  translateHomeLabel,
  useBookingDraft,
} from '@fixzeo/app-shell';
import { useLanguage, useTranslation } from '@fixzeo/i18n';
import { CUSTOMER_SLOT_DAYS_AHEAD, formatRupees, MIN_BOOKING_PAISE, getBookableSlotDays, type CaseStatus } from '@fixzeo/shared';
import { AppText, Button, Screen, TextField, useTheme } from '@fixzeo/ui';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, Check, Sparkles, ChevronRight, House, MapPin, MessageSquareText, Repeat, ShieldCheck, Stethoscope, TriangleAlert, Zap } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { HowSoon } from '../Booking/HowSoon';
import { RadarPulse } from '../Booking/LiveJobTracking';
import { PhotoPicker } from '../Booking/BookingPhotos';
import { getPreferredPro, setPreferredPro } from '../Booking/PreferredPro';
import { MaterialEstimateBlock } from '../Components/MaterialEstimateBlock';
import { ServicePicture } from '../Components/ServicePicture';
import { ServiceRow } from '../Components/ServiceRow';
import { IconBadge, PageHeader, Panel, SectionTitle } from '../Components/Surfaces';
import { TradeHero } from '../Components/TradeHero';

function LoadState({ loading, error, onRetry }: { loading: boolean; error: unknown; onRetry: () => void }) {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  if (loading) return <ActivityIndicator color={colors.primary} style={{ marginTop: spacing['2xl'] }} />;
  if (!error) return null;
  return (
    <View style={{ gap: spacing.lg, marginTop: spacing.xl }}>
      <AppText tone="muted" align="center">
        {t(getBookingErrorMessageKey(error))}
      </AppText>
      <Button variant="secondary" label={t('common.retry')} onPress={onRetry} />
    </View>
  );
}

// ---------------------------------------------------------------------------
// /book/[trade]: pick quick-fix items from the rate card
// ---------------------------------------------------------------------------
export function QuickFixItemsScreen() {
  const router = useRouter();
  const { trade } = useLocalSearchParams<{ trade: string }>();
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { spacing, colors, radius, shadows } = useTheme();
  const { draft, catalog, loading, error, reload, startQuickFix, startProblem, setQuantity, lines, total, meetsMinimum } = useBookingDraft();
  // The category chip that matches what is on screen. Tapping a chip scrolls to its section.
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const chipsRef = useRef<ScrollViewInstance>(null);
  const bodyTop = useRef(0);
  const sectionTop = useRef<Record<string, number>>({});
  const chipLeft = useRef<Record<string, number>>({});

  // Opened from a link, after a reload or on coming back: make sure the draft is for this trade.
  // Runs when this screen comes to the front, not on every draft change, so it never undoes an
  // inspection booking started from here (the problem screen opens in the same update).
  const validTrade = isBookableTrade(trade) ? trade : null;
  useFocusEffect(
    useCallback(() => {
      if (validTrade) startQuickFix(validTrade);
    }, [validTrade, startQuickFix]),
  );

  const groups = useMemo(() => groupByCategory(catalog.filter((s) => s.trade === validTrade && s.jobType === 'quick_fix')), [catalog, validTrade]);
  const afterInspection = useMemo(() => catalog.filter((s) => s.trade === validTrade && s.jobType === 'after_inspection'), [catalog, validTrade]);

  if (!validTrade) return null;
  const services = groups.flatMap((g) => g.services);
  const diagnosis = catalog.find((s) => s.trade === validTrade && s.jobType === 'diagnose_and_fix');
  const chips = groups.length > 1 ? groups.map((g) => ({ key: g.key, label: g.name ? getLocalizedText(g.name, language) : t('book.services.listTitle') })) : [];
  const active = chips.some((c) => c.key === activeKey) ? activeKey : (chips[0]?.key ?? null);
  const setActive = (key: string) => {
    setActiveKey(key);
    chipsRef.current?.scrollTo({ x: Math.max(0, (chipLeft.current[key] ?? 0) - spacing.lg), animated: true });
  };
  const jumpTo = (key: string) => {
    setActive(key);
    scrollRef.current?.scrollTo({ y: Math.max(0, bodyTop.current + (sectionTop.current[key] ?? 0) - CHIP_BAR_HEIGHT - spacing.sm), animated: true });
  };
  // Follow the scroll: the chip of the last section whose top has reached the chip bar is the active one.
  const onScroll = (y: number) => {
    const line = y + CHIP_BAR_HEIGHT + spacing.xl;
    let key = chips[0]?.key;
    for (const c of chips) {
      if (bodyTop.current + (sectionTop.current[c.key] ?? Infinity) <= line) key = c.key;
    }
    if (key && key !== active) setActive(key);
  };
  const showInspection = afterInspection.length > 0;
  const bookInspection = () => {
    startProblem(validTrade);
    router.push('/book/problem');
  };
  const count = lines.reduce((n, l) => n + l.quantity, 0);
  const progress = Math.min(1, (total ?? 0) / MIN_BOOKING_PAISE);

  const footer =
        count > 0 ? (
          <View style={{ gap: spacing.md }}>
            {!meetsMinimum ? (
              <View style={{ gap: spacing.xs }}>
                <View style={[styles.track, { backgroundColor: colors.primarySoft }]}>
                  <View style={[styles.track, { width: `${progress * 100}%`, backgroundColor: colors.primary }]} />
                </View>
                <AppText variant="caption" tone="muted">
                  {t('book.services.minimum', { amount: formatRupees(MIN_BOOKING_PAISE), short: formatRupees(MIN_BOOKING_PAISE - (total ?? 0)) })}
                </AppText>
              </View>
            ) : null}
            <View style={[styles.row, { gap: spacing.lg }]}>
              <View style={{ flex: 1 }} accessible accessibilityLabel={t('book.services.summary', { count, total: formatRupees(total ?? 0) })} accessibilityLiveRegion="polite">
                <AppText variant="number" style={{ fontSize: 20, lineHeight: 26 }}>
                  {formatRupees(total ?? 0)}
                </AppText>
                <AppText variant="caption" tone="muted">
                  {t('book.services.itemCount', { count })}
                </AppText>
              </View>
              <View style={{ flex: 1.4 }}>
                <Button variant="warm" label={t('book.services.cta')} disabled={!meetsMinimum} onPress={() => router.push('/book/review')} />
              </View>
            </View>
          </View>
        ) : undefined;

  return (
    <SafeAreaView edges={['bottom']} style={[styles.page, { backgroundColor: colors.surface }]}>
      <ScrollView
        ref={scrollRef}
        stickyHeaderIndices={chips.length ? [1] : []}
        scrollEventThrottle={32}
        onScroll={(e) => onScroll(e.nativeEvent.contentOffset.y)}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ flexGrow: 1, paddingBottom: spacing.xl }}
      >
        <TradeHero trade={validTrade} fromPrice={services.length ? formatRupees(Math.min(...services.map((sv) => sv.pricePaise))) : null} />
        {chips.length ? (
          <View style={[styles.chipBar, { height: CHIP_BAR_HEIGHT, backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
            <ScrollView
              ref={chipsRef}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: spacing.xl, paddingHorizontal: spacing.lg }}
            >
              {chips.map((c) => {
                const on = c.key === active;
                return (
                  <Pressable
                    key={c.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    onLayout={(e) => {
                      chipLeft.current[c.key] = e.nativeEvent.layout.x;
                    }}
                    onPress={() => jumpTo(c.key)}
                    style={({ pressed }) => [styles.tab, { opacity: pressed ? 0.6 : 1 }]}
                  >
                    <AppText variant={on ? 'bodyStrong' : 'body'} style={{ color: on ? colors.primaryText : colors.textMuted }}>
                      {c.label}
                    </AppText>
                    <View style={[styles.tabLine, { backgroundColor: on ? colors.warm : 'transparent' }]} />
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}
        <View
          onLayout={(e) => {
            bodyTop.current = e.nativeEvent.layout.y;
          }}
          style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm }}
        >
          <View>
            <LoadState loading={loading} error={error} onRetry={reload} />
            {!loading && !error && services.length === 0 ? (
              <View style={{ gap: spacing.md, marginTop: spacing.xl }}>
                <AppText tone="muted">{t('book.services.empty')}</AppText>
                {/* Nothing to pick: offer the way forward instead of a dead end. */}
                <Button
                  variant="secondary"
                  label={t('home.problemCta')}
                  onPress={() => {
                    startProblem(validTrade);
                    router.push('/book/problem');
                  }}
                />
              </View>
            ) : null}
          </View>

          {groups.map((g) => (
            <View
              key={g.key}
              onLayout={(e) => {
                sectionTop.current[g.key] = e.nativeEvent.layout.y;
              }}
              style={{ gap: spacing.md, marginTop: spacing.xl }}
            >
              <View style={[styles.rowBetween, { gap: spacing.md }]}>
                <AppText variant="heading" accessibilityRole="header" style={{ flex: 1 }}>
                  {g.name ? getLocalizedText(g.name, language) : t('book.services.listTitle')}
                </AppText>
                <View style={{ backgroundColor: colors.primarySoft, borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: 2 }}>
                  <AppText variant="label" tone="primary">
                    {t('book.services.count', { count: g.services.length })}
                  </AppText>
                </View>
              </View>
              {g.services.map((s) => {
                const name = getLocalizedText(s.name, language);
                const quantity = draft.quantities[s.id] ?? 0;
                return (
                  <ServiceRow
                    key={s.id}
                    trade={s.trade}
                    code={s.code}
                    name={name}
                    unit={s.unit ? getLocalizedText(s.unit, language) : null}
                    pricePaise={s.pricePaise}
                    selected={quantity > 0}
                    action={<QuantityStepper name={name} quantity={quantity} onChange={(q) => setQuantity(s.id, q)} />}
                  />
                );
              })}
            </View>
          ))}

          {showInspection ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('book.services.inspectionTitle')}
              onPress={bookInspection}
              style={({ pressed }) => [
                styles.row,
                { gap: spacing.md, marginTop: spacing.xl, padding: spacing.lg, borderRadius: radius.xl, backgroundColor: colors.ink, alignItems: 'center', opacity: pressed ? 0.9 : 1 },
              ]}
            >
              <View style={[styles.square, { width: 40, height: 40, borderRadius: radius.md, backgroundColor: colors.overlay }]}>
                <Stethoscope color={colors.onInk} size={20} />
              </View>
              <View style={{ flex: 1, gap: spacing.xs }}>
                <AppText variant="bodyStrong" accessibilityRole="header" style={{ color: colors.onInk }}>
                  {t('book.services.inspectionTitle')}
                </AppText>
                <AppText variant="caption" style={{ color: colors.onInkMuted }}>
                  {diagnosis ? t('book.services.inspectionBody', { fee: formatRupees(diagnosis.pricePaise) }) : t('book.services.inspectionBodyFree')}
                </AppText>
              </View>
              <ChevronRight color={colors.onInk} size={20} />
            </Pressable>
          ) : null}

          {!loading && !error && !showInspection ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('book.services.notSure')}
              onPress={() => bookInspection()}
              style={({ pressed }) => [
                styles.row,
                { gap: spacing.md, marginTop: spacing.lg, padding: spacing.lg, borderRadius: radius.xl, backgroundColor: pressed ? colors.primarySoft : colors.accentSoft },
              ]}
            >
              <View style={[styles.square, { width: 44, height: 44, borderRadius: radius.md, backgroundColor: colors.surface }]}>
                <Stethoscope color={colors.primary} size={22} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="bodyStrong">{t('book.services.notSure')}</AppText>
                <AppText variant="caption" tone="muted">
                  {diagnosis
                    ? t('book.services.notSureBody', { name: `${getLocalizedText(diagnosis.name, language)} (${formatRupees(diagnosis.pricePaise)})` })
                    : t('book.services.notSureBodyFree')}
                </AppText>
              </View>
              <ChevronRight color={colors.primary} size={20} />
            </Pressable>
          ) : null}
        </View>
      </ScrollView>
      {footer ? (
        <View style={{ paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.md, backgroundColor: colors.surface, boxShadow: shadows.raised }}>{footer}</View>
      ) : null}
    </SafeAreaView>
  );
}


/** Height of the sticky category bar. */
const CHIP_BAR_HEIGHT = 56;

/** Services split by catalogue category, in catalogue order (services without one form a single group). */
function groupByCategory(services: CatalogService[]) {
  const groups: { key: string; name: CatalogService['name'] | null; sort: number; services: CatalogService[] }[] = [];
  for (const s of services) {
    const key = s.category?.code ?? 'other';
    let g = groups.find((x) => x.key === key);
    if (!g) {
      g = { key, name: s.category?.name ?? null, sort: s.category?.sortOrder ?? 999, services: [] };
      groups.push(g);
    }
    g.services.push(s);
  }
  return groups.sort((a, b) => a.sort - b.sort);
}

// ---------------------------------------------------------------------------
// /book/problem: describe the problem, book an inspection visit
// ---------------------------------------------------------------------------
export function DescribeProblemScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { spacing, colors } = useTheme();
  const { draft, trades, catalog, setTrade, setDescription, diagnosisService, startProblem } = useBookingDraft();
  const description = draft.description;
  const ready = !!draft.trade && description.trim().length >= 10;
  // Suggestions from the customer's own words (only trades the app currently shows).
  const match = useMemo(() => {
    if (description.trim().length < 10) return null;
    const m = matchProblem(description, catalog);
    return m.trade && isBookableTrade(m.trade) && trades.includes(m.trade) ? { ...m, trade: m.trade } : null;
  }, [description, catalog, trades]);
  const hazard = useMemo(() => detectHazard(description), [description]);

  useEffect(() => {
    if (draft.mode !== 'problem') startProblem(null);
  }, [draft.mode, startProblem]);

  // Say what is missing instead of a grey button with no reason, and point to suggestions that
  // may be below the fold.
  const left = 10 - description.trim().length;
  const footerHint = !draft.trade
    ? t('book.problem.needTrade')
    : left > 0
      ? t('book.problem.needMore', { count: left })
      : match && match.suggestions.length > 0
        ? t('book.problem.suggestBelow')
        : null;

  return (
    <Screen
      footer={
        <View style={{ gap: spacing.sm }}>
          {footerHint ? (
            <AppText variant="caption" tone="muted" align="center" accessibilityLiveRegion="polite">
              {footerHint}
            </AppText>
          ) : null}
          <Button variant="warm" size="large" label={t('book.problem.cta')} disabled={!ready} onPress={() => router.push('/book/review')} />
        </View>
      }
    >
      <TopBar back />
      <PageHeader icon={<MessageSquareText color={colors.primary} size={24} />} title={t('book.problem.title')} subtitle={t('book.problem.subtitle')} />

      <SectionTitle>{t('book.problem.tradeLabel')}</SectionTitle>
      <View accessibilityRole="radiogroup" style={[styles.wrap, { gap: spacing.sm, marginBottom: spacing.xl }]}>
        {trades.map((trade) => {
          const selected = draft.trade === trade;
          return (
            <Panel
              key={trade}
              accessibilityRole="radio"
              accessibilityLabel={t(`trades.${trade}`)}
              selected={selected}
              onPress={() => setTrade(trade)}
              style={styles.tradeChoice}
            >
              <View style={[styles.rowBetween, { alignItems: 'flex-start' }]}>
                <TradeIcon trade={trade} size={48} round navy />
                {selected ? (
                  <View style={[styles.checkDot, { backgroundColor: colors.primary }]}>
                    <Check color={colors.onPrimary} size={14} strokeWidth={3} />
                  </View>
                ) : null}
              </View>
              <AppText variant="bodyStrong" style={{ marginTop: spacing.md }} numberOfLines={2}>
                {t(`trades.${trade}`)}
              </AppText>
            </Panel>
          );
        })}
      </View>

      <Panel>
        <TextField
          label={t('book.problem.label')}
          placeholder={t('book.problem.placeholder')}
          value={description}
          onChangeText={setDescription}
          multiline
          maxLength={2000}
          helper={left > 0 ? t('book.problem.helper') : undefined}
          textAlignVertical="top"
        />
      </Panel>

      {hazard ? (
        <View
          accessibilityRole="alert"
          accessibilityLiveRegion="assertive"
          style={{ marginTop: spacing.lg, gap: spacing.sm, padding: spacing.lg, borderRadius: 16, borderWidth: 1.5, borderColor: colors.danger, backgroundColor: colors.dangerSoft }}
        >
          <View style={[styles.row, { gap: spacing.sm }]}>
            <TriangleAlert color={colors.danger} size={20} />
            <AppText variant="heading" style={{ color: colors.danger }}>
              {t('safety.hazardTitle')}
            </AppText>
          </View>
          <AppText>
            {t(hazard === 'gas' ? 'safety.hazardGas' : hazard === 'water' ? 'safety.hazardWater' : 'safety.hazardElectrical')}
          </AppText>
        </View>
      ) : null}

      {match ? (
        <Panel style={{ marginTop: spacing.lg, gap: spacing.md }}>
          <View style={[styles.row, { gap: spacing.sm }]}>
            <Sparkles color={colors.primary} size={18} />
            <AppText variant="heading" accessibilityRole="header">
              {t(match.needsInspection ? 'book.problem.inspectTitle' : 'book.problem.suggestTitle')}
            </AppText>
          </View>
          <AppText variant="caption" tone="muted">
            {t(match.needsInspection ? (match.trade === 'appliances' ? 'book.problem.inspectBodyAppliance' : 'book.problem.inspectBody') : 'book.problem.suggestBody')}
          </AppText>
          {draft.trade !== match.trade ? (
            <View style={[styles.rowBetween, { gap: spacing.md }]}>
              <AppText variant="bodyStrong" style={{ flex: 1 }}>
                {t('book.problem.looksLike', { trade: t(`trades.${match.trade}`) })}
              </AppText>
              <Button variant="secondary" label={t('book.problem.chooseTrade', { trade: t(`trades.${match.trade}`) })} onPress={() => setTrade(match.trade)} />
            </View>
          ) : null}
          {match.suggestions.map((s) => (
            <View key={s.id} style={[styles.row, { gap: spacing.md }]}>
              <SmallTintTile trade={match.trade} code={s.code} />
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="bodyStrong" numberOfLines={2}>
                  {getLocalizedText(s.name, language)}
                </AppText>
                <AppText variant="caption" tone="muted">
                  {s.jobType === 'quick_fix' ? formatRupees(s.pricePaise) : t('book.problem.afterVisit', { price: formatRupees(s.pricePaise) })}
                </AppText>
              </View>
            </View>
          ))}
        </Panel>
      ) : null}

      {draft.trade ? (
        <View style={[styles.note, { marginTop: spacing.lg, gap: spacing.md, backgroundColor: colors.accentSoft, borderRadius: 16, padding: spacing.lg }]}>
          <IconBadge icon={<Stethoscope color={colors.primary} size={18} />} size={36} tone="cream" />
          <AppText variant="caption" style={{ flex: 1 }}>
            {diagnosisService
              ? t('book.problem.fee', { name: getLocalizedText(diagnosisService.name, language), price: formatRupees(diagnosisService.pricePaise) })
              : t('book.problem.free')}
          </AppText>
        </View>
      ) : null}
    </Screen>
  );
}

/** Bookings that count towards the open-bookings limit (book_case() on the server). */
const OPEN_LIMIT_STATUSES: CaseStatus[] = ['new', 'triaged', 'inspection_booked', 'scheduled', 'in_progress'];
const MAX_OPEN_BOOKINGS = 5;
/** The "finding an expert" screen stays at least this long, so it reads as a real search, not a flash. */
const SEARCH_MIN_MS = 2500;

// ---------------------------------------------------------------------------
// /book/review: check and confirm
// ---------------------------------------------------------------------------
export function ReviewBookingScreen() {
  const router = useRouter();
  const client = useBookingClient();
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { spacing, colors, radius, shadows } = useTheme();
  const { draft, homes, home, loading, setHome, lines, diagnosisService, total, reset, catalog, setSlot, setNow, setDescription } = useBookingDraft();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // Instant: a full-screen "finding an expert" while the booking is sent, and "none" when nobody can come now.
  // summary: order, photos and address (button: Book). when: the last screen, How soon (Instant or a time slot).
  const [phase, setPhase] = useState<'summary' | 'when' | 'searching' | 'none'>('summary');
  const [noneMessage, setNoneMessage] = useState<string | null>(null);
  const [instantBlocked, setInstantBlocked] = useState(false);
  // Direct Service only: today's slots, marked by whether an expert could really take them.
  const [serverSlots, setServerSlots] = useState<SlotAvailability[] | null>(null);
  // Five open bookings is the limit: say so here, before the customer checks out.
  const [tooManyOpen, setTooManyOpen] = useState(false);
  useEffect(() => {
    let live = true;
    client
      .listBookings()
      .then((list) => live && setTooManyOpen(list.filter((b) => OPEN_LIMIT_STATUSES.includes(b.status)).length >= MAX_OPEN_BOOKINGS))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [client]);
  // One id per review visit: pressing Confirm twice, or retrying after a network error, never books twice.
  const bookingId = useRef(createRandomUuid());
  // "Book again": the customer's earlier expert is asked first, alone, for a short while.
  const [preferred, setPreferred] = useState(() => getPreferredPro());
  // Photos picked here are uploaded once the booking is made.
  const [photos, setPhotos] = useState<CasePhotoInput[]>([]);

  const isProblem = draft.mode === 'problem';
  // Appliances picked from the list; a described appliance problem has none and books like any other diagnosis visit.
  const isAppliances = isProblem && draft.trade === 'appliances' && draft.appliances.length > 0;
  const applianceService = (code: string) => catalog.find((x) => x.code === code);
  // Instant is offered for quick fixes and for a described problem (the expert comes, quotes, then works); an appliance list is slots only.
  const quick = draft.mode === 'quick' || (isProblem && !isAppliances);
  const isNow = draft.when === 'now' && quick && !instantBlocked;
  // A Direct Service (picked from the service list): Book Now, or a slot today. No other day.
  const direct = draft.mode === 'quick';
  const needsDefault = !!draft.trade && !draft.slotStart && !isNow;
  // Book Now is the first choice; when nobody is free it is the first slot an expert can take. The customer can change it.
  useEffect(() => {
    if (!needsDefault) return;
    if (quick && !instantBlocked) {
      setNow();
      return;
    }
    if (direct) {
      const first = serverSlots?.find((s) => s.available);
      if (first) setSlot(first.start);
      return;
    }
    const first = getBookableSlotDays(new Date(), CUSTOMER_SLOT_DAYS_AHEAD)
      .flatMap((d) => d.slots)
      .find((s) => s.available);
    if (first) setSlot(first.start);
  }, [needsDefault, quick, direct, instantBlocked, serverSlots, setNow, setSlot]);
  // Before the customer chooses, ask the server who can come now and which slots today an expert covers.
  const tradeForCheck = draft.trade;
  const homeForCheck = home?.id;
  useEffect(() => {
    if (!direct || phase !== 'when' || !tradeForCheck || !homeForCheck) return;
    let live = true;
    client
      .nowAvailability(homeForCheck, tradeForCheck)
      .then((a) => {
        if (!live) return;
        if (a !== 'available') {
          setInstantBlocked(true);
          setNoneMessage(a === 'no_service_area' ? t('timing.noArea') : t('book.errors.no_expert_nearby'));
        }
      })
      .catch(() => undefined);
    client
      .slotAvailability(homeForCheck, tradeForCheck)
      .then((slots) => live && setServerSlots(slots))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [client, direct, phase, tradeForCheck, homeForCheck, t]);

  if (!draft.trade) {
    return (
      <Screen>
        <TopBar back />
        <LoadState loading={false} error={new Error()} onRetry={() => router.back()} />
      </Screen>
    );
  }
  // No address yet (customers add it when they first book): ask for it first, since the service area depends on it.
  if (!home) {
    return (
      <Screen footer={loading ? undefined : <Button variant="warm" size="large" label={t('book.address.cta')} onPress={() => router.push('/book/address')} />}>
        <TopBar back />
        {loading ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xl }} />
        ) : (
          <View style={{ gap: spacing.sm, marginTop: spacing.lg }}>
            <View style={[styles.row, { gap: spacing.sm }]}>
              <MapPin color={colors.primary} size={22} />
              <AppText variant="title" accessibilityRole="header" style={{ flex: 1 }}>
                {t('book.address.title')}
              </AppText>
            </View>
            <AppText tone="muted">{t('book.address.body')}</AppText>
          </View>
        )}
      </Screen>
    );
  }
  const trade = draft.trade;
  const slotStart = isNow ? null : draft.slotStart;
  const waitingForDefault = !isNow && !draft.slotStart;

  async function confirm() {
    if (saving) return;
    setSaving(true);
    setError(null);
    if (isNow) setPhase('searching');
    try {
      // An instant request shows the search for a moment at least, so it reads as a real search.
      const minimum = isNow ? new Promise<void>((resolve) => setTimeout(resolve, SEARCH_MIN_MS)) : Promise.resolve();
      const booked = client.book({
        id: bookingId.current,
        homeId: home!.id,
        trade,
        // An appliance booking sends its appliances; the server adds the inspection visit itself.
        items: isAppliances
          ? []
          : isProblem
            ? diagnosisService
              ? [{ serviceId: diagnosisService.id, quantity: 1 }]
              : []
            : lines.map((l) => ({ serviceId: l.service.id, quantity: l.quantity })),
        slotStart,
        description: draft.description.trim() || undefined,
        appliances: isAppliances ? draft.appliances : undefined,
      });
      // Wait out the minimum even when the booking fails fast, so the answer never flashes by.
      const [outcome] = await Promise.allSettled([booked, minimum]);
      if (outcome.status === 'rejected') throw outcome.reason;
      const id = outcome.value;
      if (preferred) {
        // False (or an error) only means normal matching goes on, so it never blocks the booking.
        await client.offerToPreferredPro(id, preferred.id).catch(() => false);
        setPreferredPro(null);
      }
      // The booking is made even when the photos cannot be sent; the next screen says so.
      let photosFailed = false;
      if (photos.length) await client.attachPhotos(id, photos).catch(() => (photosFailed = true));
      reset();
      router.dismissAll();
      router.push({ pathname: '/bookings/[id]', params: photosFailed ? { id, confirmed: '1', photosFailed: '1' } : { id, confirmed: '1' } });
    } catch (e) {
      const message = t(getBookingErrorMessageKey(e));
      // Nobody can come right now: say so, and offer a time slot instead of a dead end.
      if (isNow && isBookingError(e) && (e.code === 'no_expert_nearby' || e.code === 'now_unavailable')) {
        setNoneMessage(message);
        setPhase('none');
      } else {
        setError(message);
        setPhase('when');
      }
      setSaving(false);
    }
  }

  if (phase === 'searching') {
    return (
      <Screen>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.xl, paddingVertical: spacing.xl * 3 }}>
          <RadarPulse size={220} />
          <View style={{ gap: spacing.xs, alignItems: 'center' }}>
            <AppText variant="heading" align="center" accessibilityLiveRegion="polite">
              {t('timing.searchTitle')}
            </AppText>
            <AppText tone="muted" align="center">
              {t('checkout.searchingBody')}
            </AppText>
          </View>
        </View>
      </Screen>
    );
  }

  if (phase === 'none') {
    return (
      <Screen
        footer={
          <View style={{ gap: spacing.sm }}>
            <Button
              variant="warm"
              size="large"
              label={t('checkout.bookSlot')}
              onPress={() => {
                // Back to the checkout with Instant switched off and the first free time chosen.
                setInstantBlocked(true);
                setPhase('when');
              }}
            />
            <Button variant="secondary" size="large" label={t('timing.retry')} onPress={confirm} />
          </View>
        }
      >
        <TopBar back />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, paddingVertical: spacing.xl * 2 }}>
          <IconBadge icon={<Zap color={colors.textMuted} size={30} />} size={72} tone="cream" />
          <View style={{ gap: spacing.xs, alignItems: 'center' }}>
            <AppText variant="heading" align="center" accessibilityRole="header">
              {t('timing.noneTitle')}
            </AppText>
            <AppText tone="muted" align="center">
              {noneMessage && noneMessage !== t('book.errors.no_expert_nearby') ? noneMessage : t('timing.noneBody')}
            </AppText>
          </View>
        </View>
      </Screen>
    );
  }

  if (phase === 'when') {
    return (
      <Screen
        footer={
          <View style={{ gap: spacing.sm }}>
            {error ? (
              <AppText variant="caption" tone="danger" align="center" accessibilityLiveRegion="polite">
                {error}
              </AppText>
            ) : null}
            <Button
              variant="warm"
              size="large"
              label={isNow ? t('checkout.ctaInstant') : t('checkout.ctaSlot')}
              loading={saving}
              disabled={waitingForDefault}
              onPress={confirm}
            />
          </View>
        }
      >
        <View style={styles.row}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
            hitSlop={8}
            onPress={() => {
              setError(null);
              setPhase('summary');
            }}
            style={{ width: 48, height: 48, justifyContent: 'center' }}
          >
            <ArrowLeft color={colors.text} size={24} />
          </Pressable>
        </View>
        <View style={{ marginTop: spacing.md }}>
          <HowSoon
            quick={quick}
            direct={direct}
            serverSlots={serverSlots}
            pricePaise={total}
            instantBlocked={instantBlocked}
            isNow={isNow}
            slotStart={draft.slotStart}
            onInstant={() => {
              setNow();
            }}
            onSlot={(start) => setSlot(start)}
          />
        </View>
      </Screen>
    );
  }

  return (
    <Screen
      footer={
        <View style={{ gap: spacing.sm }}>
          {tooManyOpen ? (
            <AppText variant="caption" tone="danger" align="center" accessibilityLiveRegion="polite">
              {t('book.errors.too_many_open')}
            </AppText>
          ) : null}
          <Button
            variant="warm"
            size="large"
            label={t('checkout.book')}
            disabled={tooManyOpen}
            onPress={() => setPhase('when')}
          />
        </View>
      }
    >
      <TopBar back />
      <AppText variant="title" accessibilityRole="header" style={{ marginTop: spacing.sm, marginBottom: spacing.lg }}>
        {t('book.review.title')}
      </AppText>

      <View style={{ gap: spacing.md }}>
        {/* Your order */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderRadius: radius.xl, padding: spacing.lg, boxShadow: shadows.card }]}>
          <View style={[styles.row, { gap: spacing.md, marginBottom: spacing.lg }]}>
            <TradeIcon trade={trade} size={40} />
            <AppText variant="heading">{t(`trades.${trade}`)}</AppText>
          </View>
          {isProblem ? (
            <View style={{ gap: spacing.sm }}>
              <AppText variant="label" tone="muted">
                {t('book.review.problem')}
              </AppText>
              {isAppliances ? (
                draft.appliances.map((a) => (
                  <View key={a.type} style={{ backgroundColor: colors.surfaceRaised, borderRadius: radius.md, padding: spacing.md }}>
                    <AppText variant="bodyStrong">{applianceService(a.fault) ? getLocalizedText(applianceService(a.fault)!.name, language) : a.fault}</AppText>
                    <AppText tone="muted">{t('appliances.from', { price: formatRupees(applianceService(a.fault)?.pricePaise ?? 0) })}</AppText>
                  </View>
                ))
              ) : (
                <View style={{ backgroundColor: colors.surfaceRaised, borderRadius: radius.md, padding: spacing.md }}>
                  <AppText>{draft.description.trim()}</AppText>
                </View>
              )}
              <View style={[styles.rowBetween, { marginTop: spacing.sm, gap: spacing.md }]}>
                <AppText style={{ flex: 1 }}>{diagnosisService ? getLocalizedText(diagnosisService.name, language) : t('bookings.diagnosisVisit')}</AppText>
                <AppText variant="bodyStrong">
                  {diagnosisService ? formatRupees(diagnosisService.pricePaise) : t('book.review.priceAfterVisit')}
                </AppText>
              </View>
            </View>
          ) : (
            <View style={{ gap: spacing.md }}>
              {lines.map((l) => (
                <View key={l.service.id} style={[styles.row, { gap: spacing.md }]}>
                  <SmallTintTile trade={trade} code={l.service.code} />
                  <View style={{ flex: 1 }}>
                    <AppText variant="bodyStrong" numberOfLines={2}>
                      {getLocalizedText(l.service.name, language)}
                    </AppText>
                    <AppText variant="caption" tone="muted" style={{ fontVariant: ['tabular-nums'] }}>
                      {`${formatRupees(l.service.pricePaise)} × ${l.quantity}`}
                    </AppText>
                  </View>
                  <AppText variant="bodyStrong" style={{ fontVariant: ['tabular-nums'] }}>
                    {formatRupees(l.service.pricePaise * l.quantity)}
                  </AppText>
                </View>
              ))}
            </View>
          )}
          {total != null ? (
            <View style={[styles.rowBetween, { borderTopWidth: 1, borderStyle: 'dashed', borderColor: colors.border, marginTop: spacing.lg, paddingTop: spacing.md }]}>
              <AppText variant="bodyStrong">{t('book.review.total')}</AppText>
              <AppText variant="number" style={{ fontSize: 20, lineHeight: 26 }}>
                {formatRupees(total)}
              </AppText>
            </View>
          ) : null}
          {home && total != null && lines.length > 0 ? (
            <MaterialEstimateBlock key={`${home.id}|${lines.map((l) => `${l.service.id}:${l.quantity}`).join(',')}`} homeId={home.id} items={lines.map((l) => ({ serviceId: l.service.id, quantity: l.quantity }))} servicesPaise={total} />
          ) : null}
        </View>

        {preferred ? (
          <View style={[styles.row, { gap: spacing.md, backgroundColor: colors.primarySoft, borderRadius: radius.md, padding: spacing.md }]}>
            <Repeat color={colors.primary} size={20} />
            <AppText variant="bodyStrong" style={{ flex: 1 }}>
              {t('book.review.askFirst', { name: preferred.name.replace(/ \(demo\)$/, '') })}
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('book.review.askFirstNo')}
              hitSlop={12}
              onPress={() => {
                setPreferredPro(null);
                setPreferred(null);
              }}
            >
              <AppText variant="label" tone="primary" style={{ textDecorationLine: 'underline' }}>
                {t('book.review.askFirstNo')}
              </AppText>
            </Pressable>
          </View>
        ) : null}

        {direct ? (
          <TextField
            label={t('checkout.noteLabel')}
            placeholder={t('checkout.notePlaceholder')}
            value={draft.description}
            onChangeText={setDescription}
            multiline
            maxLength={500}
            textAlignVertical="top"
          />
        ) : null}

        <PhotoPicker photos={photos} onChange={setPhotos} />

        {/* Promises */}
        <View style={[styles.note, { gap: spacing.md, backgroundColor: colors.successSoft, borderRadius: radius.md, padding: spacing.md }]}>
          <ShieldCheck color={colors.success} size={20} />
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="caption">{isProblem ? t('book.review.noteDiagnosis') : t('book.review.noteNoVisitFee')}</AppText>
            {!isProblem ? <AppText variant="caption">{t('book.review.noteGuarantee')}</AppText> : null}
          </View>
        </View>

        {/* Where and when */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderRadius: radius.xl, boxShadow: shadows.card }]}>
          {homes.length > 1 ? (
            <View style={{ padding: spacing.lg, gap: spacing.sm }}>
              <AppText variant="label" tone="muted">
                {t('book.review.address')}
              </AppText>
              {homes.map((h) => {
                const selected = h.id === home.id;
                return (
                  <Pressable
                    key={h.id}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    onPress={() => setHome(h.id)}
                    style={({ pressed }) => [
                      styles.row,
                      {
                        gap: spacing.md,
                        padding: spacing.md,
                        borderRadius: radius.md,
                        borderWidth: 1,
                        borderColor: selected ? colors.primary : colors.border,
                        backgroundColor: selected ? colors.primarySoft : pressed ? colors.background : colors.surface,
                      },
                    ]}
                  >
                    <View style={[styles.radio, { borderColor: selected ? colors.primary : colors.textFaint, backgroundColor: selected ? colors.primary : 'transparent' }]}>
                      {selected ? <Check color={colors.onPrimary} size={13} strokeWidth={3} /> : null}
                    </View>
                    <View style={{ flex: 1 }}>
                      <AppText variant="bodyStrong">{translateHomeLabel(h.label, t)}</AppText>
                      <AppText variant="caption" tone="muted">
                        {h.addressLine}
                        {h.landmark ? `, ${h.landmark}` : ''} – {h.pincode}
                      </AppText>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <View style={[styles.row, { gap: spacing.md, padding: spacing.lg }]} accessible accessibilityLabel={`${t('book.review.address')}: ${translateHomeLabel(home.label, t)}, ${home.addressLine}`}>
              <House color={colors.text} size={18} />
              <AppText style={{ flex: 1 }}>
                <AppText variant="bodyStrong">{translateHomeLabel(home.label, t)}</AppText>
                {` – ${home.addressLine}${home.landmark ? `, ${home.landmark}` : ''}, ${home.pincode}`}
              </AppText>
            </View>
          )}
        </View>
      </View>
    </Screen>
  );
}

/** Small service picture (photo, or drawing on a neutral grey card), for order lines. */
function SmallTintTile({ trade, code }: { trade: BookableTrade; code: string }) {
  const { radius } = useTheme();
  return <ServicePicture code={code} trade={trade} artSize={44} style={{ width: 48, height: 48, borderRadius: radius.md }} />;
}

const styles = StyleSheet.create({
  card: { overflow: 'hidden' },
  page: { flex: 1 },
  chipBar: { borderBottomWidth: 1 },
  tab: { height: CHIP_BAR_HEIGHT - 1, justifyContent: 'center', alignItems: 'center' },
  tabLine: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 3, borderRadius: 2 },
  square: { alignItems: 'center', justifyContent: 'center' },
  track: { height: 6, borderRadius: 3 },
  tradeChoice: { flexBasis: '47%', flexGrow: 1, minHeight: 112 },
  checkDot: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  slot: { flexBasis: '30%', flexGrow: 1, minHeight: 48, justifyContent: 'center' },
  dateChip: { minWidth: 60, minHeight: 64, alignItems: 'center', justifyContent: 'center' },
  note: { flexDirection: 'row', alignItems: 'flex-start' },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
