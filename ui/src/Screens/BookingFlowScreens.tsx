import { createRandomUuid, detectHazard, matchProblem, useBookingClient, type ApplianceType, type CasePhotoInput, type CatalogService, type NowAvailability } from '@fixzeo/api-client';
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
  useTradeTint,
} from '@fixzeo/app-shell';
import { useLanguage, useTranslation } from '@fixzeo/i18n';
import { formatRupees, toIstDateString, MIN_BOOKING_PAISE, getBookableSlotDays, formatSlotHours, type CaseStatus, type Trade } from '@fixzeo/shared';
import { AppText, Button, Screen, TextField, useTheme } from '@fixzeo/ui';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { Check, Sparkles, ChevronRight, Clock, House, MapPin, MessageSquareText, Pencil, Repeat, ShieldCheck, Stethoscope, TriangleAlert, Zap } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PhotoPicker } from '../Booking/BookingPhotos';
import { getPreferredPro, setPreferredPro } from '../Booking/PreferredPro';
import { ServicePicture } from '../Components/ServicePicture';
import { IconBadge, PageHeader, Panel, SectionTitle } from '../Components/Surfaces';
import { TradeHeroArt } from '../Components/TradeHeroArt';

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
  const { draft, catalog, loading, error, reload, startQuickFix, startProblem, setQuantity, setDescription, lines, total, meetsMinimum } =
    useBookingDraft();
  // Category chip: 'all', a category code, or INSPECTION for the after-inspection price list.
  const [filter, setFilter] = useState('all');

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
  const chips = [
    { key: 'all', label: t('book.services.all') },
    ...(groups.length > 1 ? groups.map((g) => ({ key: g.key, label: g.name ? getLocalizedText(g.name, language) : t('book.services.listTitle') })) : []),
    ...(afterInspection.length ? [{ key: INSPECTION, label: t('book.services.inspectionChip') }] : []),
  ];
  const active = chips.some((c) => c.key === filter) ? filter : 'all';
  const shownGroups = active === 'all' ? groups : groups.filter((g) => g.key === active);
  const showInspection = afterInspection.length > 0 && (active === 'all' || active === INSPECTION);
  const bookInspection = (s?: CatalogService) => {
    startProblem(validTrade);
    if (s) setDescription(t('book.services.inspectionNeed', { name: getLocalizedText(s.name, language) }));
    router.push('/book/problem');
  };
  const count = lines.reduce((n, l) => n + l.quantity, 0);
  const progress = Math.min(1, (total ?? 0) / MIN_BOOKING_PAISE);

  return (
    <Screen
      hero={<TradeHero trade={validTrade} fromPrice={services.length ? formatRupees(Math.min(...services.map((s) => s.pricePaise))) : null} />}
      footer={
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
        ) : undefined
      }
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

      {chips.length > 1 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0, marginHorizontal: -spacing.lg, marginTop: spacing.lg }}
          contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg }}
        >
          {chips.map((c) => {
            const on = c.key === active;
            return (
              <Pressable
                key={c.key}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => setFilter(c.key)}
                style={({ pressed }) => [
                  styles.chip,
                  {
                    borderRadius: radius.pill,
                    borderColor: on ? colors.primary : colors.border,
                    backgroundColor: on ? colors.primary : pressed ? colors.primarySoft : colors.surface,
                  },
                ]}
              >
                <AppText variant="label" style={{ color: on ? colors.onPrimary : colors.text, fontSize: 13, lineHeight: 18 }}>
                  {c.label}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      {shownGroups.map((g) => (
        <View key={g.key} style={{ gap: spacing.md, marginTop: spacing.xl }}>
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
              <View
                key={s.id}
                style={[
                  styles.row,
                  {
                    gap: spacing.md,
                    padding: spacing.md,
                    borderRadius: radius.xl,
                    borderWidth: quantity > 0 ? 1.5 : 0,
                    borderColor: colors.primary,
                    backgroundColor: quantity > 0 ? colors.accentSoft : colors.surface,
                    boxShadow: shadows.card,
                    alignItems: 'flex-start',
                  },
                ]}
              >
                <TintTile code={s.code} trade={s.trade} />
                <View style={{ flex: 1, gap: 2, paddingTop: 2 }}>
                  <AppText variant="bodyStrong" numberOfLines={2}>
                    {name}
                  </AppText>
                  {s.unit ? (
                    <AppText variant="caption" tone="muted">
                      {getLocalizedText(s.unit, language)}
                    </AppText>
                  ) : (
                    <View style={[styles.row, { gap: 4 }]}>
                      <Check color={colors.success} size={14} />
                      <AppText variant="label" tone="success">
                        {t('book.services.fixedPrice')}
                      </AppText>
                    </View>
                  )}
                  <AppText variant="number" style={{ fontSize: 18, lineHeight: 24, marginTop: spacing.xs }}>
                    {formatRupees(s.pricePaise)}
                  </AppText>
                </View>
                <View style={{ alignSelf: 'center' }}>
                  <QuantityStepper name={name} quantity={quantity} onChange={(q) => setQuantity(s.id, q)} />
                </View>
              </View>
            );
          })}
        </View>
      ))}

      {showInspection ? (
        <View style={{ gap: spacing.md, marginTop: spacing.xl }}>
          <View style={[styles.row, { gap: spacing.md, padding: spacing.lg, borderRadius: radius.xl, backgroundColor: colors.ink, alignItems: 'flex-start' }]}>
            <View style={[styles.square, { width: 40, height: 40, borderRadius: radius.md, backgroundColor: colors.overlay }]}>
              <Stethoscope color={colors.onInk} size={20} />
            </View>
            <View style={{ flex: 1, gap: spacing.xs }}>
              <AppText variant="bodyStrong" accessibilityRole="header" style={{ color: colors.onInk }}>
                {t('book.services.inspectionTitle')}
              </AppText>
              <AppText variant="caption" style={{ color: colors.onInkMuted }}>
                {diagnosis
                  ? t('book.services.inspectionBody', { fee: formatRupees(diagnosis.pricePaise) })
                  : t('book.services.inspectionBodyFree')}
              </AppText>
            </View>
          </View>
          <View style={{ borderRadius: radius.xl, backgroundColor: colors.surface, overflow: 'hidden', boxShadow: shadows.card }}>
            {afterInspection.map((s, i) => {
              const name = getLocalizedText(s.name, language);
              const price = formatRupees(s.pricePaise);
              return (
                <Pressable
                  key={s.id}
                  accessibilityRole="button"
                  accessibilityLabel={t('book.services.inspectionHint', { name, price })}
                  onPress={() => bookInspection(s)}
                  style={({ pressed }) => [
                    styles.row,
                    {
                      gap: spacing.md,
                      paddingHorizontal: spacing.md,
                      paddingVertical: spacing.md,
                      alignItems: 'flex-start',
                      borderTopWidth: i ? 1 : 0,
                      borderTopColor: colors.border,
                      backgroundColor: pressed ? colors.primarySoft : 'transparent',
                    },
                  ]}
                >
                  <ServicePicture code={s.code} trade={s.trade} artSize={46} style={{ width: 48, height: 48, borderRadius: radius.md }} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText variant="bodyStrong" numberOfLines={2}>
                      {name}
                    </AppText>
                    {s.description ? (
                      <AppText variant="caption" tone="muted" numberOfLines={3}>
                        {getLocalizedText(s.description, language)}
                      </AppText>
                    ) : null}
                    {s.surveyFirst ? (
                      <AppText variant="label" tone="primary">
                        {t('book.services.surveyFirst')}
                      </AppText>
                    ) : null}
                  </View>
                  <AppText variant="number" style={{ fontSize: 15, lineHeight: 22 }}>
                    {s.surveyFirst ? t('book.services.fromPrice', { price }) : price}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
          <Button variant="secondary" label={diagnosis ? `${t('book.services.inspectionBook')} · ${formatRupees(diagnosis.pricePaise)}` : t('book.services.inspectionBook')} onPress={() => bookInspection()} />
        </View>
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
    </Screen>
  );
}

const INSPECTION = '__inspection';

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

/**
 * The trade's banner: a full-width block in the trade's own light tint from the very top of the
 * screen (under the status bar) with the back arrow, the trade name and price promise, and the
 * trade's animated picture. The tint is light in both themes, so its text is always dark navy.
 */
function TradeHero({ trade, fromPrice }: { trade: BookableTrade; fromPrice: string | null }) {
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

      <SafeAreaView edges={['top']} style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.xl }}>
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

/** Square service picture: its photo, or its drawing on a neutral grey card. */
function TintTile({ code, trade }: { code: string; trade: Trade }) {
  const { radius } = useTheme();
  return <ServicePicture code={code} trade={trade} artSize={72} style={{ width: 80, height: 80, borderRadius: radius.lg }} />;
}

// ---------------------------------------------------------------------------
// /book/problem: describe the problem, book an inspection visit
// ---------------------------------------------------------------------------
export function DescribeProblemScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { spacing, colors } = useTheme();
  const { draft, trades, catalog, setTrade, setDescription, diagnosisService, startProblem, startWithService } = useBookingDraft();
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
      : match && !match.needsInspection && match.suggestions.some((sv) => sv.jobType === 'quick_fix')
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
        {trades.filter((trade) => trade !== 'appliances').map((trade) => {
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
              {s.jobType === 'quick_fix' && !match.needsInspection ? (
                <Button
                  variant="secondary"
                  label={t('book.problem.book')}
                  onPress={() => {
                    startWithService(match.trade, s.id);
                    router.push({ pathname: '/book/[trade]', params: { trade: match.trade } });
                  }}
                />
              ) : null}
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

// ---------------------------------------------------------------------------
// /book/slot: when? Now (quick fix only), tomorrow, or another date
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
  const [days] = useState(() => getBookableSlotDays());
  const openDays = days.filter((d) => d.slots.some((s) => s.available));

  // Is the address served, and can an expert come now? Checked once per visit. If the check
  // itself fails (offline), booking still checks again on the server.
  const [availability, setAvailability] = useState<NowAvailability | null>(null);
  const homeId = home?.id;
  const trade = draft.trade;
  useEffect(() => {
    if (!homeId || !trade) return;
    let live = true;
    client
      .nowAvailability(homeId, trade)
      .then((a) => live && setAvailability(a))
      .catch(() => live && setAvailability('available'));
    return () => {
      live = false;
    };
  }, [client, homeId, trade]);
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
  // Open on the first day with a free slot, so times show at once instead of an empty page.
  const [picked, setPicked] = useState<TimingChoice | null>(() => (draft.when === 'now' && canNow ? 'now' : (slotDate ?? openDays[0]?.date ?? null)));
  // "Now" turned out to be impossible: show nothing picked so a time slot is chosen instead.
  const choice = nowOff && picked === 'now' ? null : picked;

  const activeDay = choice && choice !== 'now' ? days.find((d) => d.date === choice) : undefined;
  const ready = !noArea && ((choice === 'now' && draft.when === 'now' && !nowOff) || (!!activeDay && activeDay.slots.some((s) => s.available && s.start === draft.slotStart)));

  const pick = (c: TimingChoice) => {
    setPicked(c);
    if (c === 'now') setNow();
  };
  const weekdays = t('dates.weekdays').split(',');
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

      {/* Dates: "Now" first (quick fixes only), then every day that still has a free slot */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        accessibilityRole="radiogroup"
        style={{ marginHorizontal: -spacing.lg, marginTop: spacing.md, flexGrow: 0 }}
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.sm, alignItems: 'flex-start' }}
      >
        {canNow ? (
          <DateChip
            selected={choice === 'now'}
            onPress={() => pick('now')}
            accessibilityLabel={`${t('timing.now')}. ${t('timing.nowBody')}`}
            top={<Zap color={choice === 'now' ? colors.primary : colors.textMuted} size={14} />}
            main={t('timing.now')}
            badge={nowOff ? undefined : t('timing.nowBadge')}
            disabled={nowOff}
          />
        ) : null}
        {openDays.map((d, i) => {
          const date = new Date(`${d.date}T00:00:00Z`);
          const offset = getDaysFromToday(d.date);
          const dayName = offset === 0 ? t('book.slot.today') : offset === 1 ? t('book.slot.tomorrow') : (weekdays[date.getUTCDay()] ?? '').slice(0, 3);
          // The month shows on the first date and wherever a new month starts.
          const prev = openDays[i - 1];
          const newMonth = i === 0 || (prev && new Date(`${prev.date}T00:00:00Z`).getUTCMonth() !== date.getUTCMonth());
          return (
            <DateChip
              key={d.date}
              selected={choice === d.date}
              onPress={() => pick(d.date)}
              accessibilityLabel={formatRelativeDay(d.date, t)}
              top={
                <AppText variant="caption" tone="muted">
                  {dayName}
                </AppText>
              }
              main={String(date.getUTCDate())}
              sub={newMonth ? months[date.getUTCMonth()] : undefined}
            />
          );
        })}
      </ScrollView>

      {noArea ? (
        <View style={[styles.note, { marginTop: spacing.lg, gap: spacing.md, backgroundColor: colors.dangerSoft, borderRadius: radius.md, padding: spacing.md }]}>
          <TriangleAlert color={colors.danger} size={18} />
          <AppText variant="caption" style={{ flex: 1 }} accessibilityLiveRegion="polite">
            {t('timing.noArea')}
          </AppText>
        </View>
      ) : draft.mode === 'quick' && nowOff ? (
        <View style={[styles.note, { marginTop: spacing.lg, gap: spacing.md, backgroundColor: colors.surfaceRaised, borderRadius: radius.md, padding: spacing.md }]}>
          <Zap color={colors.textMuted} size={18} />
          <AppText variant="caption" tone="muted" style={{ flex: 1 }} accessibilityLiveRegion="polite">
            {availability === 'closed' ? t('book.errors.now_unavailable') : t('timing.nowBusy')}
          </AppText>
        </View>
      ) : null}

      {choice === 'now' ? (
        <View style={[styles.note, { marginTop: spacing.lg, gap: spacing.md, backgroundColor: colors.surfaceRaised, borderRadius: radius.md, padding: spacing.md }]}>
          <Zap color={colors.primary} size={18} />
          <AppText variant="caption" tone="muted" style={{ flex: 1 }}>
            {t('timing.nowNote')}
          </AppText>
        </View>
      ) : null}

      {activeDay ? (
        <View style={{ marginTop: spacing.xl }}>
          <View style={[styles.rowBetween, { gap: spacing.md, marginBottom: spacing.md }]}>
            <AppText variant="heading" accessibilityRole="header">
              {t('timing.chooseSlot')}
            </AppText>
            <AppText variant="label" tone="muted">
              {formatRelativeDay(activeDay.date, t)}
            </AppText>
          </View>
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
                  onPress={() => setSlot(s.start)}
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

/** One date in the horizontal date strip: a small line on top (weekday or icon) and a bold value. */
function DateChip({
  selected,
  onPress,
  accessibilityLabel,
  top,
  main,
  badge,
  disabled,
  sub,
}: {
  selected: boolean;
  onPress: () => void;
  accessibilityLabel: string;
  top: React.ReactNode;
  main: string;
  badge?: string;
  disabled?: boolean;
  /** Small line under the value (the month). */
  sub?: string;
}) {
  const { colors, spacing, radius } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled }}
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.dateChip,
        {
          opacity: disabled ? 0.45 : 1,
          gap: 2,
          paddingHorizontal: spacing.md,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: selected ? colors.primary : colors.border,
          backgroundColor: selected ? colors.primarySoft : pressed ? colors.background : colors.surface,
        },
      ]}
    >
      {badge ? (
        <View style={[styles.chipBadge, { backgroundColor: colors.primary, borderRadius: radius.sm }]}>
          <AppText variant="label" tone="onPrimary" style={{ fontSize: 10, lineHeight: 13 }}>
            {badge}
          </AppText>
        </View>
      ) : null}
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
  const { draft, homes, home, setHome, lines, diagnosisService, total, reset } = useBookingDraft();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // One id per review visit: pressing Confirm twice, or retrying after a network error, never books twice.
  const bookingId = useRef(createRandomUuid());
  // "Book again": the customer's earlier expert is asked first, alone, for a short while.
  const [preferred, setPreferred] = useState(() => getPreferredPro());
  // Photos picked here are uploaded once the booking is made.
  const [photos, setPhotos] = useState<CasePhotoInput[]>([]);

  const isProblem = draft.mode === 'problem';
  const isAppliances = isProblem && draft.trade === 'appliances';
  // Appliance names in the customer's language (only needed to show the list).
  const [applianceNames, setApplianceNames] = useState<ApplianceType[]>([]);
  useEffect(() => {
    if (!isAppliances) return;
    let live = true;
    client
      .applianceTypes()
      .then((list) => live && setApplianceNames(list))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [client, isAppliances]);
  const applianceName = (code: string) => {
    const found = applianceNames.find((x) => x.code === code);
    return found ? getLocalizedText(found.name, language) : code;
  };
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
                    <AppText variant="bodyStrong">
                      {[applianceName(a.type), a.brand, a.ageYears != null ? t('appliances.years', { count: a.ageYears }) : null].filter(Boolean).join(' · ')}
                    </AppText>
                    <AppText>{a.problem}</AppText>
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
  hero: { overflow: 'hidden' },
  blob: { position: 'absolute', borderRadius: 999, opacity: 0.55 },
  blobSoft: { opacity: 0.08 },
  dots: { position: 'absolute', flexDirection: 'row', flexWrap: 'wrap', width: 44, gap: 6, opacity: 0.35 },
  dot: { width: 4, height: 4, borderRadius: 2 },
  heroPill: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3 },
  square: { alignItems: 'center', justifyContent: 'center' },
  track: { height: 6, borderRadius: 3 },
  tradeChoice: { flexBasis: '47%', flexGrow: 1, minHeight: 112 },
  checkDot: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  slot: { flexBasis: '30%', flexGrow: 1, minHeight: 48, justifyContent: 'center' },
  dateChip: { minWidth: 60, minHeight: 64, alignItems: 'center', justifyContent: 'center' },
  chip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderWidth: 1 },
  chipBadge: { position: 'absolute', top: -8, paddingHorizontal: 5 },
  note: { flexDirection: 'row', alignItems: 'flex-start' },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
