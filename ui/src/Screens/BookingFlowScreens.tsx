import { createRandomUuid, useBookingClient } from '@fixzeo/api-client';
import { useLanguage, useTranslation } from '@fixzeo/i18n';
import { formatRupees, toIstDateString, MIN_BOOKING_PAISE, getBookableSlotDays, formatSlotHours, getTomorrowIstDate } from '@fixzeo/shared';
import { AppText, Button, Screen, TextField, useTheme } from '@fixzeo/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CalendarDays, Clock, MapPin, ShieldCheck, Stethoscope, Sunrise, Zap } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { BOOKABLE_TRADES, isBookableTrade, useBookingDraft } from '../Booking/BookingDraft';
import { formatCalendarDate, formatRelativeDay, formatSlotTime, translateHomeLabel, getLocalizedText } from '../Booking/BookingFormatters';
import { Card, QuantityStepper, TradeIcon } from '../Booking/BookingComponents';
import { TopBar } from '../Components/TopBar';
import { getBookingErrorMessageKey } from '../Errors/ErrorMessageKeys';

function Header({ title, subtitle }: { title: string; subtitle?: string }) {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.sm, marginTop: spacing.md, marginBottom: spacing.xl }}>
      <AppText variant="title" accessibilityRole="header">
        {title}
      </AppText>
      {subtitle ? <AppText tone="muted">{subtitle}</AppText> : null}
    </View>
  );
}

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
  const { spacing, colors } = useTheme();
  const { draft, catalog, loading, error, reload, startQuickFix, startProblem, setQuantity, lines, total, meetsMinimum } =
    useBookingDraft();

  // Opened from a link or after a reload: make sure the draft is for this trade.
  const validTrade = isBookableTrade(trade) ? trade : null;
  useEffect(() => {
    if (validTrade && (draft.mode !== 'quick' || draft.trade !== validTrade)) startQuickFix(validTrade);
  }, [validTrade, draft.mode, draft.trade, startQuickFix]);

  if (!validTrade) return null;
  const services = catalog.filter((s) => s.trade === validTrade && s.jobType === 'quick_fix');
  const diagnosis = catalog.find((s) => s.trade === validTrade && s.jobType === 'diagnose_and_fix');
  const count = lines.reduce((n, l) => n + l.quantity, 0);

  return (
    <Screen
      footer={
        count > 0 ? (
          <View style={{ gap: spacing.sm }}>
            {!meetsMinimum ? (
              <AppText variant="caption" tone="muted" align="center">
                {t('book.services.minimum', { amount: formatRupees(MIN_BOOKING_PAISE) })}
              </AppText>
            ) : null}
            <View style={styles.rowBetween}>
              <AppText variant="bodyStrong">{t('book.services.summary', { count, total: formatRupees(total ?? 0) })}</AppText>
            </View>
            <Button size="large" label={t('book.services.cta')} disabled={!meetsMinimum} onPress={() => router.push('/book/slot')} />
          </View>
        ) : undefined
      }
    >
      <TopBar back />
      <View style={[styles.row, { gap: spacing.md, marginTop: spacing.md }]}>
        <TradeIcon trade={validTrade} size={44} />
        <AppText variant="title" accessibilityRole="header" style={{ flex: 1 }}>
          {t(`trades.${validTrade}`)}
        </AppText>
      </View>
      <AppText tone="muted" style={{ marginTop: spacing.sm, marginBottom: spacing.lg }}>
        {t('book.services.subtitle')}
      </AppText>

      <LoadState loading={loading} error={error} onRetry={reload} />
      {!loading && !error && services.length === 0 ? <AppText tone="muted">{t('book.services.empty')}</AppText> : null}

      <View style={{ borderTopWidth: services.length ? 1 : 0, borderColor: colors.border }}>
        {services.map((s) => {
          const name = getLocalizedText(s.name, language);
          return (
            <View key={s.id} style={[styles.serviceRow, { borderColor: colors.border, paddingVertical: spacing.lg, gap: spacing.md }]}>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="bodyStrong">{name}</AppText>
                <AppText tone="muted">
                  {formatRupees(s.pricePaise)}
                  {s.unit ? ` · ${getLocalizedText(s.unit, language)}` : ''}
                </AppText>
              </View>
              <QuantityStepper name={name} quantity={draft.quantities[s.id] ?? 0} onChange={(q) => setQuantity(s.id, q)} />
            </View>
          );
        })}
      </View>

      {!loading && !error ? (
        <Card
          style={{ marginTop: spacing.xl }}
          onPress={() => {
            startProblem(validTrade);
            router.push('/book/problem');
          }}
          accessibilityLabel={t('book.services.notSure')}
        >
          <View style={[styles.row, { gap: spacing.md }]}>
            <Stethoscope color={colors.primary} size={22} />
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="bodyStrong">{t('book.services.notSure')}</AppText>
              <AppText variant="caption" tone="muted">
                {diagnosis
                  ? t('book.services.notSureBody', { name: `${getLocalizedText(diagnosis.name, language)} (${formatRupees(diagnosis.pricePaise)})` })
                  : t('book.services.notSureBodyFree')}
              </AppText>
            </View>
          </View>
        </Card>
      ) : null}
    </Screen>
  );
}

// ---------------------------------------------------------------------------
// /book/problem: describe the problem, book an inspection visit
// ---------------------------------------------------------------------------
export function DescribeProblemScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { spacing, colors, radius } = useTheme();
  const { draft, setTrade, setDescription, diagnosisService, startProblem } = useBookingDraft();
  const description = draft.description;
  const ready = !!draft.trade && description.trim().length >= 10;

  useEffect(() => {
    if (draft.mode !== 'problem') startProblem(null);
  }, [draft.mode, startProblem]);

  return (
    <Screen footer={<Button size="large" label={t('book.problem.cta')} disabled={!ready} onPress={() => router.push('/book/slot')} />}>
      <TopBar back />
      <Header title={t('book.problem.title')} subtitle={t('book.problem.subtitle')} />

      <AppText variant="label" tone="muted" style={{ textTransform: 'uppercase', marginBottom: spacing.sm }}>
        {t('book.problem.tradeLabel')}
      </AppText>
      <View accessibilityRole="radiogroup" style={[styles.wrap, { gap: spacing.sm, marginBottom: spacing.xl }]}>
        {BOOKABLE_TRADES.map((trade) => {
          const selected = draft.trade === trade;
          return (
            <Pressable
              key={trade}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => setTrade(trade)}
              style={[
                styles.choice,
                {
                  borderRadius: radius.pill,
                  borderColor: selected ? colors.primary : colors.border,
                  backgroundColor: selected ? colors.primarySoft : colors.surface,
                  paddingHorizontal: spacing.lg,
                },
              ]}
            >
              <AppText variant="bodyStrong" tone={selected ? 'primary' : 'default'}>
                {t(`trades.${trade}`)}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      <TextField
        label={t('book.problem.label')}
        placeholder={t('book.problem.placeholder')}
        value={description}
        onChangeText={setDescription}
        multiline
        maxLength={2000}
        helper={t('book.problem.helper')}
        textAlignVertical="top"
      />

      {draft.trade ? (
        <View style={[styles.note, { marginTop: spacing.xl, gap: spacing.sm, backgroundColor: colors.primarySoft, borderRadius: radius.md, padding: spacing.lg }]}>
          <Stethoscope color={colors.primary} size={18} />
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

// ---------------------------------------------------------------------------
// /book/slot: when? Now (quick fix only), tomorrow, or another date
// ---------------------------------------------------------------------------
type TimingChoice = 'now' | 'tomorrow' | 'custom';

export function ChooseTimeScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { spacing, colors, radius } = useTheme();
  const { draft, setSlot, setNow } = useBookingDraft();
  // Computed once per visit, so the lists do not shift while choosing.
  const [days] = useState(() => getBookableSlotDays());
  const [tomorrowDate] = useState(() => getTomorrowIstDate());
  const canNow = draft.mode === 'quick';

  const slotDate = draft.slotStart ? toIstDateString(new Date(draft.slotStart)) : null;
  const [choice, setChoice] = useState<TimingChoice | null>(() =>
    draft.when === 'now' && canNow ? 'now' : slotDate ? (slotDate === tomorrowDate ? 'tomorrow' : 'custom') : null,
  );
  const otherDays = days.filter((d) => d.date !== tomorrowDate && d.slots.some((s) => s.available));
  const [customDate, setCustomDate] = useState<string | null>(slotDate && slotDate !== tomorrowDate ? slotDate : null);

  const activeDate = choice === 'tomorrow' ? tomorrowDate : choice === 'custom' ? customDate : null;
  const activeDay = days.find((d) => d.date === activeDate);
  const ready = (choice === 'now' && draft.when === 'now') || (!!activeDay && activeDay.slots.some((s) => s.available && s.start === draft.slotStart));

  const pick = (c: TimingChoice) => {
    setChoice(c);
    if (c === 'now') setNow();
  };

  return (
    <Screen footer={<Button size="large" label={t('timing.cta')} disabled={!ready} onPress={() => router.push('/book/review')} />}>
      <TopBar back />
      <Header title={t('timing.title')} />

      <View accessibilityRole="radiogroup" style={{ gap: spacing.md }}>
        {canNow ? (
          <TimingOption
            selected={choice === 'now'}
            onPress={() => pick('now')}
            icon={<Zap color={choice === 'now' ? colors.onPrimary : colors.accent} size={22} fill={choice === 'now' ? colors.onPrimary : colors.accent} />}
            iconBg={choice === 'now' ? colors.accent : colors.accentSoft}
            title={t('timing.now')}
            body={t('timing.nowBody')}
            badge={t('timing.nowBadge')}
          />
        ) : null}
        <TimingOption
          selected={choice === 'tomorrow'}
          onPress={() => pick('tomorrow')}
          icon={<Sunrise color={choice === 'tomorrow' ? colors.onPrimary : colors.primary} size={22} />}
          iconBg={choice === 'tomorrow' ? colors.primary : colors.primarySoft}
          title={t('timing.tomorrow')}
          body={t('timing.tomorrowBody', { date: formatCalendarDate(tomorrowDate, t) })}
        />
        <TimingOption
          selected={choice === 'custom'}
          onPress={() => pick('custom')}
          icon={<CalendarDays color={choice === 'custom' ? colors.onPrimary : colors.primary} size={22} />}
          iconBg={choice === 'custom' ? colors.primary : colors.primarySoft}
          title={t('timing.pickDate')}
          body={t('timing.pickDateBody')}
        />
      </View>

      {choice === 'now' ? (
        <View style={[styles.note, { marginTop: spacing.xl, gap: spacing.sm, backgroundColor: colors.accentSoft, borderRadius: radius.md, padding: spacing.lg }]}>
          <Zap color={colors.accent} size={18} />
          <AppText variant="caption" style={{ flex: 1 }}>
            {t('timing.nowNote')}
          </AppText>
        </View>
      ) : null}

      {choice === 'custom' ? (
        <View style={{ marginTop: spacing.xl }}>
          <DateGrid days={otherDays.map((d) => d.date)} selected={customDate} onSelect={setCustomDate} />
        </View>
      ) : null}

      {activeDay ? (
        <View style={{ marginTop: spacing.xl }}>
          <AppText variant="label" tone="muted" style={[styles.upper, { marginBottom: spacing.md }]}>
            {t('timing.chooseSlot')} · {formatRelativeDay(activeDay.date, t)}
          </AppText>
          <View accessibilityRole="radiogroup" style={[styles.wrap, { gap: spacing.md }]}>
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
                  style={[
                    styles.slot,
                    {
                      borderRadius: radius.md,
                      padding: spacing.md,
                      gap: spacing.xs,
                      borderColor: selected ? colors.primary : colors.border,
                      backgroundColor: selected ? colors.primary : s.available ? colors.surface : colors.surfaceRaised,
                      opacity: s.available ? 1 : 0.5,
                    },
                  ]}
                >
                  <Clock color={selected ? colors.onPrimary : colors.textMuted} size={16} />
                  <AppText variant="bodyStrong" tone={selected ? 'onPrimary' : 'default'}>
                    {formatSlotHours(s.startHour)}
                  </AppText>
                  {!s.available ? (
                    <AppText variant="caption" tone="faint">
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

function TimingOption({
  selected,
  onPress,
  icon,
  iconBg,
  title,
  body,
  badge,
}: {
  selected: boolean;
  onPress: () => void;
  icon: React.ReactNode;
  iconBg: string;
  title: string;
  body: string;
  badge?: string;
}) {
  const { colors, spacing, radius } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={`${title}. ${body}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          gap: spacing.md,
          padding: spacing.lg,
          borderWidth: 1.5,
          borderRadius: radius.lg,
          borderColor: selected ? colors.primary : colors.border,
          backgroundColor: selected ? colors.primarySoft : pressed ? colors.surfaceRaised : colors.surface,
        },
      ]}
    >
      <View style={[styles.optionIcon, { backgroundColor: iconBg, borderRadius: radius.pill }]}>{icon}</View>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={[styles.row, { gap: spacing.sm }]}>
          <AppText variant="heading">{title}</AppText>
          {badge ? (
            <View style={{ backgroundColor: colors.accentSoft, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 }}>
              <AppText variant="caption" style={{ color: colors.text, fontWeight: '700', fontSize: 11 }}>
                {badge}
              </AppText>
            </View>
          ) : null}
        </View>
        <AppText variant="caption" tone="muted">
          {body}
        </AppText>
      </View>
      <View style={[styles.radio, { borderColor: selected ? colors.primary : colors.border }]}>
        {selected ? <View style={[styles.radioDot, { backgroundColor: colors.primary }]} /> : null}
      </View>
    </Pressable>
  );
}

/** Month-style grid of bookable dates (weekday columns, Sunday first). */
function DateGrid({ days, selected, onSelect }: { days: string[]; selected: string | null; onSelect: (date: string) => void }) {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  if (!days.length) return null;
  const weekdays = t('dates.weekdays').split(',');
  const months = t('dates.months').split(',');
  const first = new Date(`${days[0]}T00:00:00Z`);
  const lead = first.getUTCDay();
  const cells: (string | null)[] = [...Array<null>(lead).fill(null), ...days];
  while (cells.length % 7) cells.push(null);

  return (
    <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, backgroundColor: colors.surface }}>
      <View style={styles.row}>
        {weekdays.map((w) => (
          <AppText key={w} variant="caption" tone="faint" align="center" style={styles.cell}>
            {w.slice(0, 2)}
          </AppText>
        ))}
      </View>
      <View style={styles.wrap}>
        {cells.map((date, i) => {
          if (!date) return <View key={`e${i}`} style={styles.cell} />;
          const d = new Date(`${date}T00:00:00Z`);
          const isSel = date === selected;
          const showMonth = d.getUTCDate() === 1 || date === days[0];
          return (
            <View key={date} style={[styles.cell, { padding: 2 }]}>
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ selected: isSel }}
                accessibilityLabel={formatRelativeDay(date, t)}
                onPress={() => onSelect(date)}
                style={({ pressed }) => [
                  styles.dayCell,
                  { borderRadius: radius.md, backgroundColor: isSel ? colors.primary : pressed ? colors.primarySoft : 'transparent' },
                ]}
              >
                <AppText variant="bodyStrong" tone={isSel ? 'onPrimary' : 'default'}>
                  {d.getUTCDate()}
                </AppText>
                {showMonth ? (
                  <AppText variant="caption" tone={isSel ? 'onPrimary' : 'faint'} style={{ fontSize: 10, lineHeight: 12 }}>
                    {months[d.getUTCMonth()]}
                  </AppText>
                ) : null}
              </Pressable>
            </View>
          );
        })}
      </View>
    </View>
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
  const { spacing, colors, radius } = useTheme();
  const { draft, homes, home, setHome, lines, diagnosisService, total, reset } = useBookingDraft();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // One id per review visit: pressing Confirm twice, or retrying after a network error, never books twice.
  const bookingId = useRef(createRandomUuid());

  const isProblem = draft.mode === 'problem';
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
        items: isProblem
          ? diagnosisService
            ? [{ serviceId: diagnosisService.id, quantity: 1 }]
            : []
          : lines.map((l) => ({ serviceId: l.service.id, quantity: l.quantity })),
        slotStart,
        description: draft.description.trim() || undefined,
      });
      reset();
      router.dismissAll();
      router.push({ pathname: '/bookings/[id]', params: { id, confirmed: '1' } });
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
            size="large"
            label={total != null ? t('book.review.ctaWithPrice', { total: formatRupees(total) }) : t('book.review.cta')}
            loading={saving}
            onPress={confirm}
          />
        </View>
      }
    >
      <TopBar back />
      <Header title={t('book.review.title')} />

      <View style={{ gap: spacing.md }}>
        {/* Address */}
        <Card>
          <AppText variant="label" tone="muted" style={styles.upper}>
            {t('book.review.address')}
          </AppText>
          <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
            {homes.map((h) => {
              const selected = h.id === home.id;
              return (
                <Pressable
                  key={h.id}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  disabled={homes.length < 2}
                  onPress={() => setHome(h.id)}
                  style={[styles.row, { gap: spacing.sm, opacity: selected || homes.length < 2 ? 1 : 0.6 }]}
                >
                  <MapPin color={selected ? colors.primary : colors.textFaint} size={18} />
                  <View style={{ flex: 1 }}>
                    <AppText variant="bodyStrong">{translateHomeLabel(h.label, t)}</AppText>
                    <AppText tone="muted">
                      {h.addressLine}
                      {h.landmark ? `, ${h.landmark}` : ''} – {h.pincode}
                    </AppText>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </Card>

        {/* Time */}
        <Card>
          <View style={styles.rowBetween}>
            <AppText variant="label" tone="muted" style={styles.upper}>
              {t('book.review.time')}
            </AppText>
            <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={8}>
              <AppText variant="bodyStrong" tone="primary">
                {t('book.review.change')}
              </AppText>
            </Pressable>
          </View>
          <View style={[styles.row, { gap: spacing.sm, marginTop: spacing.sm }]}>
            {isNow ? <Zap color={colors.accent} size={18} fill={colors.accent} /> : <CalendarDays color={colors.primary} size={18} />}
            <AppText variant="bodyStrong">{slotStart ? formatSlotTime(slotStart, t) : t('timing.nowLabel')}</AppText>
          </View>
        </Card>

        {/* Work */}
        <Card>
          <View style={[styles.row, { gap: spacing.md, marginBottom: spacing.md }]}>
            <TradeIcon trade={trade} size={36} />
            <AppText variant="bodyStrong">{t(`trades.${trade}`)}</AppText>
          </View>
          {isProblem ? (
            <View style={{ gap: spacing.sm }}>
              <AppText variant="label" tone="muted" style={styles.upper}>
                {t('book.review.problem')}
              </AppText>
              <AppText>{draft.description.trim()}</AppText>
              <View style={[styles.rowBetween, { marginTop: spacing.sm }]}>
                <AppText>{diagnosisService ? getLocalizedText(diagnosisService.name, language) : t('bookings.diagnosisVisit')}</AppText>
                <AppText variant="bodyStrong">
                  {diagnosisService ? formatRupees(diagnosisService.pricePaise) : t('book.review.priceAfterVisit')}
                </AppText>
              </View>
            </View>
          ) : (
            <View style={{ gap: spacing.sm }}>
              {lines.map((l) => (
                <View key={l.service.id} style={[styles.rowBetween, { gap: spacing.md }]}>
                  <AppText style={{ flex: 1 }}>
                    {getLocalizedText(l.service.name, language)}
                    {l.quantity > 1 ? ` × ${l.quantity}` : ''}
                  </AppText>
                  <AppText>{formatRupees(l.service.pricePaise * l.quantity)}</AppText>
                </View>
              ))}
            </View>
          )}
          {total != null ? (
            <View style={[styles.rowBetween, { borderTopWidth: 1, borderColor: colors.border, marginTop: spacing.md, paddingTop: spacing.md }]}>
              <AppText variant="bodyStrong">{t('book.review.total')}</AppText>
              <AppText variant="heading">{formatRupees(total)}</AppText>
            </View>
          ) : null}
        </Card>

        {/* Promises */}
        <View style={[styles.note, { gap: spacing.sm, backgroundColor: colors.successSoft, borderRadius: radius.md, padding: spacing.lg }]}>
          <ShieldCheck color={colors.success} size={18} />
          <View style={{ flex: 1, gap: spacing.xs }}>
            <AppText variant="caption">{isProblem ? t('book.review.noteDiagnosis') : t('book.review.noteNoVisitFee')}</AppText>
            {!isProblem ? <AppText variant="caption">{t('book.review.noteGuarantee')}</AppText> : null}
          </View>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  serviceRow: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1 },
  choice: { minHeight: 44, justifyContent: 'center', borderWidth: 1.5 },
  slot: { flexBasis: '30%', flexGrow: 1, borderWidth: 1.5 },
  note: { flexDirection: 'row', alignItems: 'flex-start' },
  upper: { textTransform: 'uppercase' },
  optionIcon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 12, height: 12, borderRadius: 6 },
  cell: { width: '14.2857%' },
  dayCell: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
