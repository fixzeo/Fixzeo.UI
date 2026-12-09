import { usePolling, useBookingClient, useBookingQuery, type LiveStatus } from '@fixzeo/api-client';
import { useLanguage, useTranslation } from '@fixzeo/i18n';
import { formatRupees, type CaseStatus } from '@fixzeo/shared';
import { AppText, Button, Screen, useTheme } from '@fixzeo/ui';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { CalendarDays, CircleCheck, MapPin, Zap } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { formatSlotTime, translateHomeLabel, getLocalizedText } from '../Booking/BookingFormatters';
import { AssignedExpertTracker, ExpertSearchRadar } from '../Booking/LiveJobTracking';
import { BookingStatusChip, TradeIcon } from '../Booking/BookingComponents';
import { IconBadge, Panel } from '../Components/Surfaces';
import { TopBar } from '../Components/TopBar';
import { getBookingErrorMessageKey } from '../Errors/ErrorMessageKeys';

const CANCELLABLE: CaseStatus[] = ['new', 'triaged', 'inspection_booked', 'scheduled'];
const FINISHED: CaseStatus[] = ['completed', 'closed', 'cancelled', 'lost'];
/** Cancel stays open until the expert is on the way. */
const LIVE_CANCELLABLE = ['requested', 'matched', 'accepted'];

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

          {live && tracking && (live.status === 'requested' || live.status === 'matched') ? <ExpertSearchRadar live={live} /> : null}
          {live && live.status !== 'requested' && live.status !== 'matched' && live.status !== 'cancelled' ? <AssignedExpertTracker live={live} /> : null}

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

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
