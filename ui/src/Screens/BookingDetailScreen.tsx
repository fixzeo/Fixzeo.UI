import { usePolling, useBookingClient, useBookingQuery, type Booking, type LiveStatus } from '@fixzeo/api-client';
import {
  BookingStatusChip,
  formatSlotTime,
  getBookingErrorMessageKey,
  getLocalizedText,
  SosButton,
  TopBar,
  TradeIcon,
  translateHomeLabel,
} from '@fixzeo/app-shell';
import { useLanguage, useTranslation } from '@fixzeo/i18n';
import { formatRupees, type CaseStatus } from '@fixzeo/shared';
import { AppText, Button, Screen, useTheme } from '@fixzeo/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CalendarDays, CircleCheck, ClipboardList, MapPin, Zap } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AfterJobSection } from '../Booking/AfterJobCards';
import { PhotoStrip } from '../Booking/BookingPhotos';
import { MaterialsCard } from '../Components/MaterialsCard';
import { WorkshopCard } from '../Components/WorkshopCard';
import { AssignedExpertTracker, ExpertSearchRadar } from '../Booking/LiveJobTracking';
import { ExpertLiveMap } from '../Booking/ExpertLiveMap';
import { ExtensionRequestCard, NextVisitBanner } from '../Booking/MultiDayCards';
import { NoExpertCard } from '../Booking/NoExpertCard';
import { PriorityCard } from '../Booking/PriorityCard';
import { IconBadge, Panel } from '../Components/Surfaces';
import { BookingApprovalBanner } from '../Notifications/ApprovalBanners';
import { useApprovalFor, useRefreshOnFocus } from '../Notifications/CustomerNotifications';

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
  const { id, confirmed, photosFailed, approval } = useLocalSearchParams<{ id: string; confirmed?: string; photosFailed?: string; approval?: string }>();
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { colors, spacing, radius } = useTheme();
  const booking = useBookingQuery((c) => c.getBooking(id), [id]);
  const [askCancel, setAskCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The customer just said no to another day: say what happens next (the request card is gone).
  const [declinedDay, setDeclinedDay] = useState(false);

  const b = booking.data;

  // A material waits for his approval: say so, and put the approval first, like the other decisions waiting for him.
  // Once shown it stays first for as long as the screen is open, so it does not jump when he decides.
  useRefreshOnFocus();
  const pending = useApprovalFor(id);
  const [approvalFirst, setApprovalFirst] = useState(approval === '1');
  if (pending && !approvalFirst) setApprovalFirst(true);

  // Live job state (who is coming, start code, progress), refreshed every 3 seconds.
  const [lastLive, setLive] = useState<LiveStatus | null>(null);
  const tracking = !!b && !FINISHED.includes(b.status);
  usePolling(async () => setLive(await client.liveStatus(id)), 3000, tracking);
  // Polling stops once the booking is finished. A completed job keeps its last live view (work done, SOS
  // window); a cancelled or lost one must not keep showing the expert and the start code.
  const live = b?.status === 'cancelled' || b?.status === 'lost' ? null : lastLive;
  const liveStep = live?.status;
  const reloadBooking = booking.reload;
  useEffect(() => {
    if (liveStep) reloadBooking();
  }, [liveStep, reloadBooking]);
  // While the expert inspects, the quote arrives without a job step changing: check for it.
  usePolling(async () => reloadBooking(), 5000, b?.status === 'inspected');
  // A finished booking is not polled, but its expert (name, rating) is still wanted for rating and "Book again".
  const finishedStatus = b?.status === 'completed' || b?.status === 'closed';
  useEffect(() => {
    if (finishedStatus && !lastLive) client.liveStatus(id).then(setLive, () => undefined);
  }, [finishedStatus, lastLive, client, id]);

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

  const materials =
    b && ['approved', 'in_progress', 'completed', 'quoted'].includes(b.status) ? <MaterialsCard caseId={b.id} live={!FINISHED.includes(b.status)} /> : null;
  const canCancel = !!b && CANCELLABLE.includes(b.status) && (!live || LIVE_CANCELLABLE.includes(live.status));
  // No bar at all when it would be empty (e.g. while the expert inspects): an empty bar looks broken.
  const hasFooter = !!b && (!!error || askCancel || canCancel || confirmed);

  return (
    <Screen
      footer={
        hasFooter ? (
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
                    <Button variant="danger" label={t('bookings.cancelYes')} loading={cancelling} onPress={cancel} />
                  </View>
                </View>
              </>
            ) : (
              <>
                {canCancel ? <Button variant="ghost" label={t('bookings.cancel')} onPress={() => setAskCancel(true)} /> : null}
                {confirmed ? <Button variant="warm" label={t('bookings.backHome')} onPress={() => router.dismissTo('/home')} /> : null}
              </>
            )}
          </View>
        ) : undefined
      }
    >
      <TopBar back fallback="/bookings" />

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
          {/* "Booking confirmed!" only while things are on track: not once nobody accepted the instant job. */}
          {confirmed && b.status !== 'cancelled' && !(live && (live.status !== 'requested' || live.searchExpired)) ? (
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
          {/* While nobody has accepted yet: add extra to get a faster expert */}
          {live && tracking && live.status === 'requested' && !live.searchExpired && b.requestedNow ? (
            <PriorityCard
              booking={b}
              onAdded={async () => {
                setLive(await client.liveStatus(id));
                reloadBooking();
              }}
            />
          ) : null}
          {live && tracking && live.status === 'requested' && live.searchExpired ? (
            <NoExpertCard
              caseId={id}
              onChanged={async () => {
                setLive(await client.liveStatus(id));
                reloadBooking();
              }}
            />
          ) : null}
          {/* A material waiting for his approval: the banner, then the approval itself, above the progress steps. */}
          {pending ? <BookingApprovalBanner approval={pending} /> : null}
          {approvalFirst ? materials : null}
          {/* A decision waiting for the customer comes first, above the progress steps. */}
          {live && live.extension ? (
            <ExtensionRequestCard
              live={live}
              onAnswered={async (approved) => {
                setDeclinedDay(!approved);
                setLive(await client.liveStatus(id));
              }}
            />
          ) : null}
          {declinedDay && live && !live.extension && live.status === 'started' ? (
            <Panel style={{ backgroundColor: colors.surfaceRaised }}>
              <AppText accessibilityLiveRegion="polite">{t('extension.declinedNote')}</AppText>
            </Panel>
          ) : null}
          {live && live.status !== 'requested' && live.status !== 'matched' && live.status !== 'cancelled' ? <AssignedExpertTracker live={live} /> : null}
          {live ? <NextVisitBanner live={live} /> : null}
          {live && live.status === 'en_route' ? <ExpertLiveMap jobId={live.jobId} /> : null}
          {photosFailed ? (
            <Panel style={{ backgroundColor: colors.surfaceRaised }}>
              <AppText accessibilityLiveRegion="polite">{t('bookings.photos.failed')}</AppText>
            </Panel>
          ) : null}
          {/* Inspection jobs: parts the expert says he is bringing, a hint at the quote price. A Direct Service has one material flow (below) instead. */}
          {b.jobType !== 'quick_fix' && live && live.bringing.length && ['accepted', 'en_route', 'arrived'].includes(live.status) ? (
            <Panel style={{ gap: spacing.sm }}>
              <AppText variant="bodyStrong">{t('bookings.bringing.title', { name: (live.pro?.name ?? '').replace(/ \(demo\)$/, '').split(' ')[0] })}</AppText>
              {live.bringing.map((p, k) => (
                <View key={`${p.name.en}-${k}`} style={[styles.rowBetween, { gap: spacing.md }]}>
                  <AppText style={{ flex: 1 }}>
                    {getLocalizedText(p.name, language)}
                    {p.quantity > 1 ? ` × ${p.quantity}` : ''}
                  </AppText>
                  {p.pricePaise != null ? <AppText tone="muted">{t('bookings.bringing.each', { price: formatRupees(p.pricePaise) })}</AppText> : null}
                </View>
              ))}
              <AppText variant="caption" tone="muted">
                {t('bookings.bringing.hint')}
              </AppText>
            </Panel>
          ) : null}
          {b.photos.length ? <PhotoStrip photos={b.photos} /> : null}
          {live && sosAvailable(live) ? <SosButton onRaise={(where) => client.raiseSos(live.jobId, where)} /> : null}

          {b.trade === 'appliances' && ['approved', 'in_progress', 'completed'].includes(b.status) ? (
            <WorkshopCard caseId={b.id} live={!FINISHED.includes(b.status)} />
          ) : null}
          {approvalFirst ? null : materials}
          <QuoteSection booking={b} onChanged={reloadBooking} />
          <AfterJobSection booking={b} live={live} onChanged={reloadBooking} />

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
                  <AppText variant="bodyStrong">{nowText(b, live, t)}</AppText>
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
            {b.appliances.length ? (
              <View style={{ gap: spacing.sm, marginBottom: spacing.lg }}>
                {b.appliances.map((a) => (
                  <View key={a.type} style={{ backgroundColor: colors.surfaceRaised, borderRadius: radius.md, padding: spacing.md }}>
                    <AppText variant="bodyStrong">
                      {[getLocalizedText(a.name, language), a.brand, a.ageYears != null ? t('appliances.years', { count: a.ageYears }) : null].filter(Boolean).join(' · ')}
                    </AppText>
                    <AppText>{a.problem}</AppText>
                  </View>
                ))}
              </View>
            ) : b.description ? (
              <View style={{ backgroundColor: colors.surfaceRaised, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.lg }}>
                <AppText>{b.description}</AppText>
              </View>
            ) : null}
            <View style={{ gap: spacing.sm }}>
              {b.items.length === 0 ? <AppText>{t('bookings.diagnosisVisit')}</AppText> : null}
              {/* Once a quote is approved, the bill is the quote (the visit fee is waived). */}
              {(billFromQuote(b) ? b.quote!.items : b.items).map((i) => (
                <View key={i.serviceId} style={[styles.rowBetween, { gap: spacing.md }]}>
                  <AppText style={{ flex: 1 }}>
                    {getLocalizedText(i.name, language)}
                    {i.quantity > 1 ? ` × ${i.quantity}` : ''}
                  </AppText>
                  <AppText style={{ fontVariant: ['tabular-nums'] }}>{formatRupees(i.unitPricePaise * i.quantity)}</AppText>
                </View>
              ))}
              {billFromQuote(b) && b.quote!.parts.length ? (
                <>
                  <AppText variant="label" tone="muted" style={{ marginTop: spacing.xs }}>
                    {t('bookings.quote.parts')}
                  </AppText>
                  {b.quote!.parts.map((p) => (
                    <View key={p.partId} style={[styles.rowBetween, { gap: spacing.md }]}>
                      <AppText style={{ flex: 1 }}>
                        {getLocalizedText(p.name, language)}
                        {p.quantity > 1 ? ` × ${p.quantity}` : ''}
                      </AppText>
                      <AppText style={{ fontVariant: ['tabular-nums'] }}>{formatRupees(p.unitPricePaise * p.quantity)}</AppText>
                    </View>
                  ))}
                </>
              ) : null}
              {billFromQuote(b) ? (
                <AppText variant="caption" tone="muted">
                  {t('bookings.quote.feeWaivedDone')}
                </AppText>
              ) : null}
              {b.priorityPaise > 0 ? (
                <View style={[styles.rowBetween, { gap: spacing.md }]}>
                  <AppText style={{ flex: 1 }}>{t('priority.fee')}</AppText>
                  <AppText style={{ fontVariant: ['tabular-nums'] }}>{formatRupees(b.priorityPaise)}</AppText>
                </View>
              ) : null}
            </View>
            <View
              style={[
                styles.rowBetween,
                { backgroundColor: colors.surfaceRaised, borderRadius: radius.md, marginTop: spacing.lg, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
              ]}
            >
              {/* "Labour" only while the bill is labour alone; an approved quote adds parts. */}
              <AppText variant="bodyStrong">{billFromQuote(b) && b.quote!.parts.length ? t('bookings.quote.total') : t('book.review.total')}</AppText>
              <AppText variant="number" style={{ fontSize: 22, lineHeight: 28 }}>
                {b.estimatePaise != null ? formatRupees(b.estimatePaise + b.priorityPaise) : t('book.review.priceAfterVisit')}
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
  const [askApprove, setAskApprove] = useState(false);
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
  // The expert found nothing to fix: advice only, and only the visit fee is due.
  if (booking.adviceOnly) {
    return (
      <Panel>
        <View style={[styles.row, { gap: spacing.md, marginBottom: spacing.md }]}>
          <IconBadge icon={<ClipboardList color={colors.primary} size={18} />} size={36} />
          <AppText variant="heading" accessibilityRole="header" style={{ flex: 1 }}>
            {t('bookings.advice.title')}
          </AppText>
        </View>
        {booking.adviceNote ? (
          <View style={{ backgroundColor: colors.surfaceRaised, borderRadius: radius.md, padding: spacing.md }}>
            <AppText>{booking.adviceNote}</AppText>
          </View>
        ) : null}
        <AppText variant="caption" tone="muted" style={{ marginTop: spacing.md }}>
          {t('bookings.advice.body', { fee })}
        </AppText>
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
      setAskApprove(false);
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
    <Panel selected={waiting}>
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
        {quote.parts.length ? (
          <>
            <AppText variant="label" tone="muted" style={{ marginTop: spacing.xs }}>
              {t('bookings.quote.parts')}
            </AppText>
            {quote.parts.map((p) => (
              <View key={p.partId} style={[styles.rowBetween, { gap: spacing.md }]}>
                <AppText style={{ flex: 1 }}>
                  {getLocalizedText(p.name, language)}
                  {p.quantity > 1 ? ` × ${p.quantity}` : ''}
                </AppText>
                <AppText style={{ fontVariant: ['tabular-nums'] }}>{formatRupees(p.unitPricePaise * p.quantity)}</AppText>
              </View>
            ))}
          </>
        ) : null}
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
                  <Button variant="danger" label={t('bookings.quote.declineYes')} loading={busy === 'decline'} disabled={!!busy} onPress={() => respond(false)} />
                </View>
              </View>
            </>
          ) : askApprove ? (
            <>
              <AppText variant="caption" align="center">
                {t('bookings.quote.approveConfirm', { total: formatRupees(quote.totalPaise) })}
              </AppText>
              <View style={[styles.row, { gap: spacing.sm }]}>
                <View style={{ flex: 1 }}>
                  <Button variant="secondary" label={t('bookings.quote.keep')} disabled={!!busy} onPress={() => setAskApprove(false)} />
                </View>
                <View style={{ flex: 1 }}>
                  <Button label={t('bookings.quote.approveYes')} loading={busy === 'approve'} disabled={!!busy} onPress={() => respond(true)} />
                </View>
              </View>
            </>
          ) : (
            <>
              <Button size="large" label={t('bookings.quote.approve')} disabled={!!busy} onPress={() => setAskApprove(true)} />
              <Button variant="ghost" label={t('bookings.quote.decline')} disabled={!!busy} onPress={() => setAskDecline(true)} />
            </>
          )}
        </View>
      ) : declined || !(booking.status === 'completed' || booking.status === 'closed') ? (
        // Once the job is finished, "your expert is working on it" is no longer true: the status pill
        // says Completed and the bill says the visit fee was waived.
        <AppText variant="caption" style={{ marginTop: spacing.md, color: declined ? colors.textMuted : colors.success }}>
          {declined ? t('bookings.quote.declined') : t('bookings.quote.approved')}
        </AppText>
      ) : null}
    </Panel>
  );
}

/** An approved quote replaces the inspection fee in the bill. */
function billFromQuote(b: Booking): boolean {
  return !!b.quote && (b.status === 'approved' || b.status === 'in_progress' || b.status === 'completed');
}

/** What an instant booking's time line says: the wait while it is coming, the booked day for a later visit, otherwise just "Instant booking". */
function nowText(b: Booking, live: LiveStatus | null, t: ReturnType<typeof useTranslation>['t']): string {
  if (live?.nextVisit) return formatSlotTime(live.nextVisit.start, t);
  const coming = !live || ['requested', 'matched', 'accepted', 'en_route'].includes(live.status);
  // Typed loosely: the translation keys are so many that TypeScript gives up checking this one.
  const tr = t as unknown as (key: string) => string;
  return CANCELLABLE.includes(b.status) && coming ? tr('timing.nowLabel') : tr('timing.nowBooked');
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
