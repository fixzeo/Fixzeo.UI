import { createRandomUuid, detectHazard, matchProblem, useBookingClient, type CasePhotoInput, type CatalogService, type NowAvailability } from '@fixzeo/api-client';
import {
  type BookableTrade,
  formatRelativeDay,
  formatSlotTime,
  getBookingErrorMessageKey,
  getDaysFromToday,
  getLocalizedText,
  isBookableTrade,
  QuantityStepper,
  TopBar,
  TradeIcon,
  translateHomeLabel,
  useBookingDraft,
} from '@fixzeo/app-shell';
import { useLanguage, useTranslation } from '@fixzeo/i18n';
import { CUSTOMER_SLOT_DAYS_AHEAD, formatRupees, toIstDateString, MIN_BOOKING_PAISE, getBookableSlotDays, formatSlotHours, type CaseStatus, type Trade } from '@fixzeo/shared';
import { AppText, Button, Screen, TextField, useTheme } from '@fixzeo/ui';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { Check, Sparkles, ChevronRight, Clock, House, MapPin, MessageSquareText, Pencil, Repeat, ShieldCheck, Stethoscope, TriangleAlert, Zap } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { RadarPulse } from '../Booking/LiveJobTracking';
import { PhotoPicker } from '../Booking/BookingPhotos';
import { getPreferredPro, setPreferredPro } from '../Booking/PreferredPro';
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
                <Button variant="warm" label={t('book.services.cta')} disabled={!meetsMinimum} onPress={() => router.push('/book/slot')} />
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
          <Button variant="warm" size="large" label={t('book.problem.cta')} disabled={!ready} onPress={() => router.push('/book/slot')} />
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
            {t(match.needsInspection ? 'book.problem.inspectBody' : 'book.problem.suggestBody')}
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
// /book/slot: when? Now first (quick fix only), or a slot today or tomorrow
// ---------------------------------------------------------------------------
/** 'now', or the IST date (YYYY-MM-DD) whose slots are shown. */
type TimingChoice = 'now' | string;

export function ChooseTimeScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { spacing, colors, radius } = useTheme();
  const client = useBookingClient();
  const { draft, home, loading, setSlot, setNow } = useBookingDraft();
  // Computed once per visit, so the lists do not shift while choosing.
  const [days] = useState(() => getBookableSlotDays(new Date(), CUSTOMER_SLOT_DAYS_AHEAD));
  const openDays = days.filter((d) => d.slots.some((s) => s.available));

  // Is the address served, and is an expert free near it right now? Asked once per visit and again on "Try
  // again", behind a short "searching" screen so the customer sees the instant option being looked for. If
  // the check itself fails (offline), booking still checks again on the server.
  const [availability, setAvailability] = useState<NowAvailability | null>(null);
  const homeId = home?.id;
  const trade = draft.trade;
  // Only a quick fix can be instant, and a customer coming back with a slot already chosen keeps it.
  const wantsSearch = draft.mode === 'quick' && !draft.slotStart;
  const [searching, setSearching] = useState(wantsSearch);
  const [searchRound, setSearchRound] = useState(0);
  useEffect(() => {
    if (!homeId || !trade || !searching) return;
    let live = true;
    const minimum = new Promise<void>((resolve) => setTimeout(resolve, SEARCH_MIN_MS));
    client
      .nowAvailability(homeId, trade)
      .catch((): NowAvailability => 'available')
      .then(async (a) => {
        await minimum;
        if (!live) return;
        setAvailability(a);
        setSearching(false);
      });
    return () => {
      live = false;
    };
  }, [client, homeId, trade, searching, searchRound]);
  // Five open bookings is the limit: say so here, before the customer picks a time and checks out.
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
  const noArea = availability === 'no_service_area';
  const nowOff = availability != null && availability !== 'available';
  const canNow = draft.mode === 'quick' && !noArea;

  const slotDate = draft.slotStart ? toIstDateString(new Date(draft.slotStart)) : null;
  // Instant and the time slots are on the page together. Instant is the first choice when an expert is free;
  // otherwise (or if the customer already chose a slot) the day with a free slot is open.
  const [picked, setPicked] = useState<TimingChoice | null>(null);
  const choice: TimingChoice | null = picked ?? (canNow && !nowOff && !draft.slotStart ? 'now' : (slotDate ?? openDays[0]?.date ?? null));
  const instantSelected = choice === 'now' && canNow && !nowOff;
  const activeDay = choice && choice !== 'now' ? days.find((d) => d.date === choice) : (days.find((d) => d.date === (slotDate ?? openDays[0]?.date)) ?? undefined);
  const ready = !noArea && ((instantSelected && draft.when === 'now') || (!!activeDay && activeDay.slots.some((s) => s.available && s.start === draft.slotStart)));

  // Instant is the first choice: select it for the customer as soon as an expert is found.
  useEffect(() => {
    if (instantSelected && draft.when !== 'now') setNow();
  }, [instantSelected, draft.when, setNow]);

  const pick = (c: TimingChoice) => {
    setPicked(c);
    if (c === 'now') setNow();
  };
  const retrySearch = () => {
    setPicked(null);
    setAvailability(null);
    setSearching(true);
    setSearchRound((n) => n + 1);
  };
  const months = t('dates.months').split(',');

  // No address yet (customers add it when they first book): ask for it before showing times, since
  // times and the service area depend on it.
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

  if (searching) {
    return (
      <Screen
        footer={<Button variant="secondary" size="large" label={t('timing.searchSkip')} onPress={() => setSearching(false)} />}
      >
        <TopBar back />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.xl, paddingVertical: spacing.xl * 2 }}>
          <RadarPulse size={220} />
          <View style={{ gap: spacing.xs, alignItems: 'center' }}>
            <AppText variant="heading" align="center" accessibilityLiveRegion="polite">
              {t('timing.searchTitle')}
            </AppText>
            <AppText tone="muted" align="center">
              {t('timing.searchBody')}
            </AppText>
          </View>
        </View>
      </Screen>
    );
  }

  return (
    <Screen footer={<Button variant="warm" size="large" label={t('timing.cta')} disabled={!ready || tooManyOpen} onPress={() => router.push('/book/review')} />}>
      <TopBar back />

      {tooManyOpen ? (
        <View style={[styles.note, { marginBottom: spacing.md, gap: spacing.md, backgroundColor: colors.dangerSoft, borderRadius: radius.md, padding: spacing.md }]}>
          <TriangleAlert color={colors.danger} size={18} />
          <AppText variant="caption" style={{ flex: 1 }} accessibilityLiveRegion="polite">
            {t('book.errors.too_many_open')}
          </AppText>
        </View>
      ) : null}

      {/* Where */}
      {home ? (
        <View style={[styles.row, { gap: spacing.sm, paddingBottom: spacing.md, borderBottomWidth: 1, borderColor: colors.border }]}>
          <House color={colors.primary} size={18} />
          <AppText numberOfLines={1} style={{ flex: 1 }}>
            <AppText variant="bodyStrong">{translateHomeLabel(home.label, t)}</AppText>
            {` – ${home.addressLine}`}
          </AppText>
        </View>
      ) : null}

      <AppText variant="heading" accessibilityRole="header" style={{ marginTop: spacing.xl }}>
        {t('timing.title')}
      </AppText>

      {/* Instant (quick fixes only): the first choice, with the time slots below on the same page */}
      {canNow ? (
        <View style={{ marginTop: spacing.lg, gap: spacing.sm }}>
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ selected: instantSelected, disabled: nowOff }}
            accessibilityLabel={`${t(nowOff ? 'timing.noneTitle' : 'timing.foundTitle')}. ${t('timing.nowLabel')}`}
            disabled={nowOff}
            onPress={() => pick('now')}
            style={[
              styles.row,
              {
                gap: spacing.md,
                padding: spacing.md,
                borderRadius: radius.md,
                borderWidth: 1.5,
                borderColor: instantSelected ? colors.primary : colors.border,
                backgroundColor: instantSelected ? colors.primarySoft : colors.surface,
                opacity: nowOff ? 0.8 : 1,
              },
            ]}
          >
            <IconBadge icon={<Zap color={nowOff ? colors.textMuted : colors.onPrimary} size={20} />} size={44} tone={nowOff ? 'cream' : 'solid'} />
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="bodyStrong">{t(nowOff ? 'timing.noneTitle' : 'timing.foundTitle')}</AppText>
              <AppText variant="caption" tone="muted" accessibilityLiveRegion="polite">
                {!nowOff ? t('timing.foundBody') : availability === 'closed' ? t('book.errors.now_unavailable') : t('timing.noneBody')}
              </AppText>
            </View>
            {instantSelected ? <Check color={colors.primary} size={22} /> : null}
          </Pressable>
          {nowOff ? <Button variant="secondary" label={t('timing.retry')} onPress={retrySearch} /> : null}
          {instantSelected ? (
            <AppText variant="caption" tone="muted">
              {t('timing.nowNote')}
            </AppText>
          ) : null}
        </View>
      ) : null}

      {noArea ? (
        <View style={[styles.note, { marginTop: spacing.lg, gap: spacing.md, backgroundColor: colors.dangerSoft, borderRadius: radius.md, padding: spacing.md }]}>
          <TriangleAlert color={colors.danger} size={18} />
          <AppText variant="caption" style={{ flex: 1 }} accessibilityLiveRegion="polite">
            {t('timing.noArea')}
          </AppText>
        </View>
      ) : (
        <>
          {/* Today or tomorrow: nothing later is offered */}
          {canNow ? (
            <AppText variant="heading" accessibilityRole="header" style={{ marginTop: spacing.xl }}>
              {t('timing.orSlot')}
            </AppText>
          ) : null}
          <View accessibilityRole="radiogroup" style={[styles.row, { gap: spacing.sm, marginTop: spacing.md }]}>
            {openDays.map((d) => {
              const date = new Date(`${d.date}T00:00:00Z`);
              const offset = getDaysFromToday(d.date);
              const dayName = offset === 0 ? t('book.slot.today') : t('book.slot.tomorrow');
              return (
                <DateChip
                  key={d.date}
                  selected={activeDay?.date === d.date && !instantSelected}
                  onPress={() => pick(d.date)}
                  accessibilityLabel={formatRelativeDay(d.date, t)}
                  top={
                    <AppText variant="caption" tone="muted">
                      {dayName}
                    </AppText>
                  }
                  main={String(date.getUTCDate())}
                  sub={months[date.getUTCMonth()]}
                />
              );
            })}
          </View>
        </>
      )}

      {activeDay && !noArea ? (
        <View style={{ marginTop: spacing.lg }}>
          <View accessibilityRole="radiogroup" style={[styles.wrap, { gap: spacing.sm }]}>
            {activeDay.slots.map((s) => {
              const selected = s.start === draft.slotStart;
              return (
                <Pressable
                  key={s.start}
                  accessibilityRole="radio"
                  accessibilityState={{ selected, disabled: !s.available }}
                  accessibilityLabel={`${formatSlotHours(s.startHour)}${s.available ? '' : `, ${t('book.slot.full')}`}`}
                  disabled={!s.available}
                  onPress={() => {
                    setSlot(s.start);
                    setPicked(activeDay.date);
                  }}
                  style={({ pressed }) => [
                    styles.slot,
                    {
                      borderRadius: radius.md,
                      paddingVertical: spacing.md,
                      paddingHorizontal: spacing.xs,
                      borderWidth: 1,
                      borderColor: selected ? colors.primary : colors.border,
                      backgroundColor: selected ? colors.primarySoft : pressed ? colors.background : colors.surface,
                      opacity: s.available ? 1 : 0.45,
                    },
                  ]}
                >
                  <AppText variant={selected ? 'bodyStrong' : 'body'} tone={selected ? 'primary' : 'default'} align="center" style={{ fontSize: 15 }}>
                    {formatSlotHours(s.startHour)}
                  </AppText>
                  {!s.available ? (
                    <AppText variant="caption" tone="faint" align="center">
                      {t('book.slot.full')}
                    </AppText>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}
    </Screen>
  );
}

/** One day (today or tomorrow): a small weekday line on top, the date and the month. */
function DateChip({
  selected,
  onPress,
  accessibilityLabel,
  top,
  main,
  sub,
}: {
  selected: boolean;
  onPress: () => void;
  accessibilityLabel: string;
  top: React.ReactNode;
  main: string;
  /** Small line under the value (the month). */
  sub?: string;
}) {
  const { colors, spacing, radius } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [
        styles.dateChip,
        {
          gap: 2,
          paddingHorizontal: spacing.md,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: selected ? colors.primary : colors.border,
          backgroundColor: selected ? colors.primarySoft : pressed ? colors.background : colors.surface,
        },
      ]}
    >
      {top}
      <AppText variant="bodyStrong" tone={selected ? 'primary' : 'default'} style={{ fontSize: 17 }}>
        {main}
      </AppText>
      {sub ? (
        <AppText variant="label" tone="muted" style={{ fontSize: 11, lineHeight: 14 }}>
          {sub}
        </AppText>
      ) : null}
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// /book/review: check and confirm
// ---------------------------------------------------------------------------
export function ReviewBookingScreen() {
  const router = useRouter();
  const client = useBookingClient();
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { spacing, colors, radius, shadows } = useTheme();
  const { draft, homes, home, setHome, lines, diagnosisService, total, reset, catalog } = useBookingDraft();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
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
  const isNow = draft.when === 'now' && !isProblem;
  if (!draft.trade || (!isNow && !draft.slotStart) || !home) {
    return (
      <Screen>
        <TopBar back />
        <LoadState loading={false} error={new Error()} onRetry={() => router.back()} />
      </Screen>
    );
  }
  const trade = draft.trade;
  const slotStart = isNow ? null : draft.slotStart;

  async function confirm() {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const id = await client.book({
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
      setError(t(getBookingErrorMessageKey(e)));
      setSaving(false);
    }
  }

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
            label={total != null ? t('book.review.ctaWithPrice', { total: formatRupees(total) }) : t('book.review.cta')}
            loading={saving}
            onPress={confirm}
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
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t('book.review.time')}: ${slotStart ? formatSlotTime(slotStart, t) : t('timing.nowLabel')}. ${t('book.review.change')}`}
            onPress={() => router.back()}
            style={({ pressed }) => [
              styles.row,
              { gap: spacing.md, padding: spacing.lg, borderTopWidth: 1, borderColor: colors.border, backgroundColor: pressed ? colors.background : 'transparent' },
            ]}
          >
            {isNow ? <Zap color={colors.text} size={18} /> : <Clock color={colors.text} size={18} />}
            <AppText variant="bodyStrong" style={{ flex: 1 }}>
              {slotStart ? formatSlotTime(slotStart, t) : t('timing.nowLabel')}
            </AppText>
            <Pencil color={colors.textMuted} size={18} />
          </Pressable>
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
