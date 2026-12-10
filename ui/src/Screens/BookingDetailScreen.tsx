import { usePolling, useBookingClient, useBookingQuery, type Booking, type LiveStatus } from '@fixzeo/api-client';
import { useLanguage, useTranslation } from '@fixzeo/i18n';
import { formatRupees, type CaseStatus } from '@fixzeo/shared';
import { AppText, Button, Screen, useTheme } from '@fixzeo/ui';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { CalendarDays, CircleCheck, ClipboardList, MapPin, Zap } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { formatSlotTime, translateHomeLabel, getLocalizedText } from '../Booking/BookingFormatters';
import { AssignedExpertTracker, ExpertSearchRadar } from '../Booking/LiveJobTracking';
import { ExpertLiveMap } from '../Booking/ExpertLiveMap';
import { ExtensionRequestCard, NextVisitBanner } from '../Booking/MultiDayCards';
import { NoExpertCard } from '../Booking/NoExpertCard';
import { BookingStatusChip, TradeIcon } from '../Booking/BookingComponents';
import { SosButton } from '../Components/SosButton';
import { IconBadge, Panel } from '../Components/Surfaces';
import { TopBar } from '../Components/TopBar';
import { getBookingErrorMessageKey } from '../Errors/ErrorMessageKeys';

const CANCELLABLE: CaseStatus[] = ['new', 'triaged', 'inspection_booked', 'scheduled'];
const FINISHED: CaseStatus[] = ['completed', 'closed', 'cancelled', 'lost'];
/** Cancel stays open until the expert is on the way. */
const LIVE_CANCELLABLE = ['requested', 'matched', 'accepted'];
const SOS_AFTER_DONE_MS = 30 * 60 * 1000;

/** SOS is offered from "on the way" until 30 minutes after the work is done (the server checks the same). */
function sosAvailable(live: LiveStatus): boolean {
  if (live.status === 'en_route' || live.status === 'arrived' || live.status === 'started') return true;
  const done = live.times.work_done;
  return live.status === 'work_done' && !!done && Date.now() - Date.parse(done) < SOS_AFTER_DONE_MS;
}

// ---------------------------------------------------------------------------
// /bookings/[id]: one booking, with cancel
// ---------------------------------------------------------------------------
export function BookingDetailScreen() {
  const router = useRouter();
  const client = useBookingClient();
  const { id, confirmed } = useLocalSearchParams<{ id: string; confirmed?: string }>();
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { colors, spacing, radius } = useTheme();
  const booking = useBookingQuery((c) => c.getBooking(id), [id]);
  const [askCancel, setAskCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const b = booking.data;

  // Live job state (who is coming, start code, progress), refreshed every 3 seconds.
  const [live, setLive] = useState<LiveStatus | null>(null);
  const tracking = !!b && !FINISHED.includes(b.status);
  usePolling(async () => setLive(await client.liveStatus(id)), 3000, tracking);
  const liveStep = live?.status;
  const reloadBooking = booking.reload;
  useEffect(() => {
    if (liveStep) reloadBooking();
  }, [liveStep, reloadBooking]);
  // While the expert inspects, the quote arrives without a job step changing: check for it.
  usePolling(async () => reloadBooking(), 5000, b?.status === 'inspected');

  async function cancel() {
    setCancelling(true);
    setError(null);
    try {
      await client.cancel(id);
      setAskCancel(false);
      booking.reload();
    } catch (e) {
      setError(t(getBookingErrorMessageKey(e)));
    } finally {
      setCancelling(false);
    }
  }

  const canCancel = !!b && CANCELLABLE.includes(b.status) && (!live || LIVE_CANCELLABLE.includes(live.status));

  return (
    <Screen
      footer={
        b ? (
          <View style={{ gap: spacing.sm }}>
            {error ? (
              <AppText variant="caption" tone="danger" align="center">
                {error}
              </AppText>
            ) : null}
            {askCancel ? (
              <>
                <AppText variant="caption" tone="muted" align="center">
                  {t('bookings.cancelConfirm')}
                </AppText>
                <View style={[styles.row, { gap: spacing.sm }]}>
                  <View style={{ flex: 1 }}>
                    <Button variant="secondary" label={t('bookings.cancelNo')} onPress={() => setAskCancel(false)} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button label={t('bookings.cancelYes')} loading={cancelling} onPress={cancel} />
                  </View>
                </View>
              </>
            ) : (
              <>
                {canCancel ? <Button variant="ghost" label={t('bookings.cancel')} onPress={() => setAskCancel(true)} /> : null}
                {confirmed ? <Button label={t('bookings.backHome')} onPress={() => router.dismissTo('/home')} /> : null}
              </>
            )}
          </View>
        ) : undefined
      }
    >
      <TopBar back />

      {booking.loading && !b ? <ActivityIndicator color={colors.primary} style={{ marginTop: spacing['2xl'] }} /> : null}
      {booking.error && !b ? (
        <Panel style={{ gap: spacing.lg, marginTop: spacing.xl }}>
          <AppText tone="muted" align="center">
            {t(getBookingErrorMessageKey(booking.error))}
          </AppText>
          <Button variant="secondary" label={t('common.retry')} onPress={booking.reload} />
        </Panel>
      ) : null}

      {b ? (
        <View style={{ gap: spacing.lg, marginTop: spacing.md }}>
          {confirmed && b.status !== 'cancelled' && !(live && live.status !== 'requested') ? (
            <View style={[styles.row, { gap: spacing.md, backgroundColor: colors.successSoft, borderRadius: radius.xl, padding: spacing.lg }]}>
              <IconBadge icon={<CircleCheck color={colors.onPrimary} size={26} />} size={52} tone="solid" />
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="heading" accessibilityRole="header" style={{ color: colors.success }}>
                  {t('bookings.confirmedTitle')}
                </AppText>
                <AppText variant="caption">{t('bookings.confirmedBody')}</AppText>
              </View>
            </View>
          ) : (
            <AppText variant="title" accessibilityRole="header">
              {t('bookings.detailTitle')}
            </AppText>
          )}

          {live && tracking && (live.status === 'requested' || live.status === 'matched') && !live.searchExpired ? <ExpertSearchRadar live={live} /> : null}
          {live && tracking && live.status === 'requested' && live.searchExpired ? (
            <NoExpertCard
              caseId={id}
              onChanged={async () => {
                setLive(await client.liveStatus(id));
                reloadBooking();
              }}
            />
          ) : null}
          {live && live.status !== 'requested' && live.status !== 'matched' && live.status !== 'cancelled' ? <AssignedExpertTracker live={live} /> : null}
          {live && live.extension ? (
            <ExtensionRequestCard live={live} onAnswered={async () => setLive(await client.liveStatus(id))} />
          ) : null}
          {live ? <NextVisitBanner live={live} /> : null}
          {live && live.status === 'en_route' ? <ExpertLiveMap jobId={live.jobId} /> : null}
          {live && sosAvailable(live) ? <SosButton onRaise={(where) => client.raiseSos(live.jobId, where)} /> : null}

          <QuoteSection booking={b} onChanged={reloadBooking} />

          <Panel>
            <View style={[styles.rowBetween, { gap: spacing.md }]}>
              <View style={[styles.row, { gap: spacing.md, flex: 1 }]}>
                <TradeIcon trade={b.trade} size={44} />
                <AppText variant="heading" style={{ flex: 1 }}>
                  {t(`trades.${b.trade}`)}
                </AppText>
              </View>
              <BookingStatusChip status={b.status} />
            </View>
            <View style={{ gap: spacing.md, marginTop: spacing.lg, paddingTop: spacing.lg, borderTopWidth: 1, borderColor: colors.border }}>
              {b.slotStart ? (
                <View style={[styles.row, { gap: spacing.md }]}>
                  <IconBadge icon={<CalendarDays color={colors.primary} size={16} />} size={32} />
                  <AppText variant="bodyStrong">{formatSlotTime(b.slotStart, t)}</AppText>
                </View>
              ) : b.requestedNow ? (
                <View style={[styles.row, { gap: spacing.md }]}>
                  <IconBadge icon={<Zap color={colors.primary} size={16} />} size={32} />
                  <AppText variant="bodyStrong">{t('timing.nowLabel')}</AppText>
                </View>
              ) : null}
              {b.home ? (
                <View style={[styles.row, { gap: spacing.md }]}>
                  <IconBadge icon={<MapPin color={colors.primary} size={16} />} size={32} />
                  <AppText style={{ flex: 1 }}>
                    {translateHomeLabel(b.home.label, t)}, {b.home.addressLine}
                  </AppText>
                </View>
              ) : null}
            </View>
          </Panel>

          <Panel>
            {b.description ? (
              <View style={{ backgroundColor: colors.surfaceRaised, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.lg }}>
                <AppText>{b.description}</AppText>
              </View>
            ) : null}
            <View style={{ gap: spacing.sm }}>
              {b.items.length === 0 ? <AppText>{t('bookings.diagnosisVisit')}</AppText> : null}
              {b.items.map((i) => (
                <View key={i.serviceId} style={[styles.rowBetween, { gap: spacing.md }]}>
                  <AppText style={{ flex: 1 }}>
                    {getLocalizedText(i.name, language)}
                    {i.quantity > 1 ? ` × ${i.quantity}` : ''}
                  </AppText>
                  <AppText style={{ fontVariant: ['tabular-nums'] }}>{formatRupees(i.unitPricePaise * i.quantity)}</AppText>
                </View>
              ))}
            </View>
            <View
              style={[
                styles.rowBetween,
                { backgroundColor: colors.surfaceRaised, borderRadius: radius.md, marginTop: spacing.lg, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
              ]}
            >
              <AppText variant="bodyStrong">{t('book.review.total')}</AppText>
              <AppText variant="number" style={{ fontSize: 22, lineHeight: 28 }}>
                {b.estimatePaise != null ? formatRupees(b.estimatePaise) : t('book.review.priceAfterVisit')}
              </AppText>
            </View>
          </Panel>
        </View>
      ) : null}
    </Screen>
  );
}

/**
 * Inspection visits: "inspecting" while the expert works out the quote, then the quote with
 * Approve (visit fee waived) / Decline (only the visit fee is due), then the decision.
 */
function QuoteSection({ booking, onChanged }: { booking: Booking; onChanged: () => void }) {
  const client = useBookingClient();
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { colors, spacing, radius } = useTheme();
  const [busy, setBusy] = useState<'approve' | 'decline' | null>(null);
  const [askDecline, setAskDecline] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (booking.jobType !== 'diagnose_and_fix') return null;
  const fee = formatRupees(booking.items.reduce((sum, i) => sum + i.unitPricePaise * i.quantity, 0));

  if (booking.status === 'inspected' && !booking.quote) {
    return (
      <Panel>
        <View style={[styles.row, { gap: spacing.md }]}>
          <IconBadge icon={<ClipboardList color={colors.primary} size={18} />} size={36} />
          <AppText style={{ flex: 1 }}>{t('bookings.quote.inspecting')}</AppText>
          <ActivityIndicator color={colors.primary} />
        </View>
      </Panel>
    );
  }
  const quote = booking.quote;
  if (!quote) return null;

  async function respond(approve: boolean) {
    setBusy(approve ? 'approve' : 'decline');
    setError(null);
    try {
      await client.respondQuote(booking.id, approve);
      setAskDecline(false);
      onChanged();
    } catch (e) {
      setError(t(getBookingErrorMessageKey(e)));
    } finally {
      setBusy(null);
    }
  }

  const waiting = booking.status === 'quoted';
  const declined = !waiting && booking.status === 'closed';

  return (
    <Panel style={{ borderWidth: waiting ? 2 : 1, borderColor: waiting ? colors.primary : colors.border }}>
      <View style={[styles.row, { gap: spacing.md, marginBottom: spacing.md }]}>
        <IconBadge icon={<ClipboardList color={colors.primary} size={18} />} size={36} />
        <AppText variant="heading" accessibilityRole="header" style={{ flex: 1 }}>
          {t('bookings.quote.title')}
        </AppText>
      </View>
      <View style={{ gap: spacing.sm }}>
        {quote.items.map((i) => (
          <View key={i.serviceId} style={[styles.rowBetween, { gap: spacing.md }]}>
            <AppText style={{ flex: 1 }}>
              {getLocalizedText(i.name, language)}
              {i.quantity > 1 ? ` × ${i.quantity}` : ''}
            </AppText>
            <AppText style={{ fontVariant: ['tabular-nums'] }}>{formatRupees(i.unitPricePaise * i.quantity)}</AppText>
          </View>
        ))}
      </View>
      {quote.note ? (
        <View style={{ backgroundColor: colors.surfaceRaised, borderRadius: radius.md, padding: spacing.md, marginTop: spacing.md, gap: 2 }}>
          <AppText variant="label" tone="muted">
            {t('bookings.quote.note')}
          </AppText>
          <AppText>{quote.note}</AppText>
        </View>
      ) : null}
      <View style={[styles.rowBetween, { backgroundColor: colors.primarySoft, borderRadius: radius.md, marginTop: spacing.md, padding: spacing.md }]}>
        <AppText variant="bodyStrong">{t('bookings.quote.total')}</AppText>
        <AppText variant="number" style={{ fontSize: 22, lineHeight: 28 }}>
          {formatRupees(quote.totalPaise)}
        </AppText>
      </View>

      {waiting ? (
        <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
          <AppText variant="caption" tone="muted">
            {t('bookings.quote.feeWaived', { fee })}
          </AppText>
          {error ? (
            <AppText variant="caption" tone="danger" align="center" accessibilityLiveRegion="polite">
              {error}
            </AppText>
          ) : null}
          {askDecline ? (
            <>
              <AppText variant="caption" align="center">
                {t('bookings.quote.declineConfirm', { fee })}
              </AppText>
              <View style={[styles.row, { gap: spacing.sm }]}>
                <View style={{ flex: 1 }}>
                  <Button variant="secondary" label={t('bookings.quote.keep')} onPress={() => setAskDecline(false)} />
                </View>
                <View style={{ flex: 1 }}>
                  <Button label={t('bookings.quote.declineYes')} loading={busy === 'decline'} disabled={!!busy} onPress={() => respond(false)} />
                </View>
              </View>
            </>
          ) : (
            <>
              <Button size="large" label={t('bookings.quote.approve')} loading={busy === 'approve'} disabled={!!busy} onPress={() => respond(true)} />
              <Button variant="ghost" label={t('bookings.quote.decline')} disabled={!!busy} onPress={() => setAskDecline(true)} />
            </>
          )}
        </View>
      ) : (
        <AppText variant="caption" style={{ marginTop: spacing.md, color: declined ? colors.textMuted : colors.success }}>
          {declined ? t('bookings.quote.declined') : t('bookings.quote.approved')}
        </AppText>
      )}
    </Panel>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
