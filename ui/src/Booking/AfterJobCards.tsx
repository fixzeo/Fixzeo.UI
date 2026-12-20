import { BAD_RATING_TAGS, GOOD_RATING_TAGS, useBookingClient, usePolling, type Booking, type JobBill, type LiveStatus } from '@fixzeo/api-client';
import { ChoiceChip, getBookingErrorMessageKey, isBookableTrade, useBookingDraft } from '@fixzeo/app-shell';
import { useTranslation } from '@fixzeo/i18n';
import { formatRupees } from '@fixzeo/shared';
import { AppText, Button, TextField, useTheme } from '@fixzeo/ui';
import { useRouter } from 'expo-router';
import { CircleCheck, Repeat, ShieldAlert, Star, Wallet } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { IconBadge, Panel } from '../Components/Surfaces';
import { setPreferredPro } from './PreferredPro';

/**
 * After the work: the bill and how it was paid, a rating for the expert, "Report a problem" inside the
 * guarantee, and "Book again". Shown for finished bookings only.
 */
export function AfterJobSection({ booking, live, onChanged }: { booking: Booking; live: LiveStatus | null; onChanged: () => void }) {
  const finished = booking.status === 'completed' || booking.status === 'closed';
  // The expert may take a moment to record the cash: look for it until it is there.
  usePolling(async () => onChanged(), 5000, finished && !booking.payment && (booking.estimatePaise ?? 0) > 0);
  if (!finished) return null;
  return (
    <View style={{ gap: 16 }}>
      <PaymentCard booking={booking} />
      <RatingCard booking={booking} live={live} onChanged={onChanged} />
      {booking.status === 'completed' && !booking.adviceOnly ? <ClaimCard booking={booking} onChanged={onChanged} /> : null}
      <BookAgain booking={booking} live={live} />
    </View>
  );
}

/** The bill, split into service charge, priority fee and the materials that were actually used, and whether it is paid. */
function PaymentCard({ booking }: { booking: Booking }) {
  const client = useBookingClient();
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const [bill, setBill] = useState<JobBill | null>(null);
  const load = useCallback(async () => {
    try {
      setBill(await client.jobBill(booking.id));
    } catch {
      // The server did not answer: keep what is shown; it is looked up again shortly.
    }
  }, [client, booking.id]);
  // The amount can still change while the expert closes the materials, so look again until it is paid.
  usePolling(load, 6000, bill?.status !== 'paid');
  if (!bill || bill.totalPaise <= 0) return null;
  const paid = bill.status === 'paid';
  const line = (label: string, paise: number, strong = false) => (
    <View key={label} style={[styles.rowBetween, { gap: spacing.md }]}>
      <AppText variant={strong ? 'bodyStrong' : 'body'} tone={strong ? 'default' : 'muted'}>
        {label}
      </AppText>
      <AppText variant={strong ? 'bodyStrong' : 'body'} style={{ fontVariant: ['tabular-nums'] }}>
        {formatRupees(paise)}
      </AppText>
    </View>
  );
  return (
    <Panel selected={!paid} style={paid ? { backgroundColor: colors.successSoft } : undefined}>
      <View style={[styles.row, { gap: spacing.md }]}>
        <IconBadge
          icon={paid ? <CircleCheck color={colors.onPrimary} size={20} /> : <Wallet color={colors.primary} size={20} />}
          size={40}
          tone={paid ? 'solid' : 'soft'}
        />
        <AppText variant="heading" accessibilityRole="header" style={{ flex: 1 }}>
          {paid ? t('bookings.bill.paid') : t('bookings.bill.title')}
        </AppText>
      </View>
      <View style={{ gap: spacing.xs, marginTop: spacing.md }}>
        {line(t('bookings.bill.labour'), bill.labourPaise)}
        {bill.partsPaise > 0 ? line(t('bookings.bill.parts'), bill.partsPaise) : null}
        {bill.priorityPaise > 0 ? line(t('bookings.bill.priority'), bill.priorityPaise) : null}
        {bill.materialsPaise > 0 ? line(t('bookings.bill.materials'), bill.materialsPaise) : null}
        {bill.localMaterialsPaise > 0 ? line(t('bookings.bill.localMaterials'), bill.localMaterialsPaise) : null}
        {line(t('bookings.bill.total'), bill.totalPaise, true)}
      </View>
      {paid ? null : (
        <AppText variant="caption" tone="muted" style={{ marginTop: spacing.sm }}>
          {bill.openMaterials > 0 ? t('bookings.bill.open') : t('bookings.bill.due')}
        </AppText>
      )}
    </Panel>
  );
}

function RatingCard({ booking, live, onChanged }: { booking: Booking; live: LiveStatus | null; onChanged: () => void }) {
  const client = useBookingClient();
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const [stars, setStars] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (booking.rating) {
    return (
      <Panel>
        <View style={[styles.row, { gap: spacing.sm }]}>
          <Stars value={booking.rating.stars} size={20} readOnly label={(n) => t('bookings.rate.star', { n })} />
          <AppText variant="bodyStrong" style={{ flex: 1 }}>
            {t('bookings.rate.thanks', { stars: booking.rating.stars })}
          </AppText>
        </View>
      </Panel>
    );
  }

  const name = live?.pro?.name ?? null;
  const options = stars >= 4 ? GOOD_RATING_TAGS : stars >= 1 ? BAD_RATING_TAGS : [];

  async function send() {
    setBusy(true);
    setError(null);
    try {
      await client.rateJob(booking.id, stars, tags, comment.trim() || null);
      onChanged();
    } catch (e) {
      setError(t(getBookingErrorMessageKey(e)));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel>
      <View style={{ gap: spacing.md }}>
        <AppText variant="heading" accessibilityRole="header">
          {name ? t('bookings.rate.title', { name }) : t('bookings.rate.titleNoName')}
        </AppText>
        <Stars
          value={stars}
          size={34}
          onChange={(n) => {
            setStars(n);
            setTags([]);
          }}
          label={(n) => t('bookings.rate.star', { n })}
        />
        {options.length ? (
          <View style={[styles.wrap, { gap: spacing.sm }]}>
            {options.map((tag) => (
              <ChoiceChip
                key={tag}
                label={t(`bookings.rate.tags.${tag}`)}
                selected={tags.includes(tag)}
                onPress={() => setTags((cur) => (cur.includes(tag) ? cur.filter((x) => x !== tag) : cur.length < 4 ? [...cur, tag] : cur))}
              />
            ))}
          </View>
        ) : null}
        {stars > 0 ? <TextField label={t('bookings.rate.comment')} value={comment} onChangeText={setComment} maxLength={300} multiline /> : null}
        {error ? (
          <AppText variant="caption" tone="danger" accessibilityLiveRegion="polite">
            {error}
          </AppText>
        ) : null}
        {stars > 0 ? <Button label={t('bookings.rate.submit')} loading={busy} onPress={send} /> : null}
      </View>
    </Panel>
  );
}

/** Five stars. Tap one to choose; filled up to the chosen one. */
function Stars({ value, size, onChange, readOnly = false, label }: { value: number; size: number; onChange?: (n: number) => void; readOnly?: boolean; label: (n: number) => string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.row, { gap: 6 }]}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable
          key={n}
          disabled={readOnly}
          accessibilityRole="button"
          accessibilityLabel={label(n)}
          accessibilityState={{ selected: n <= value }}
          hitSlop={4}
          onPress={() => onChange?.(n)}
        >
          <Star color={n <= value ? colors.warm : colors.textFaint} fill={n <= value ? colors.warm : 'transparent'} size={size} />
        </Pressable>
      ))}
    </View>
  );
}

const CLAIM_TONE = { open: 'warning', in_progress: 'warning', resolved: 'success', rejected: 'muted' } as const;

function ClaimCard({ booking, onChanged }: { booking: Booking; onChanged: () => void }) {
  const client = useBookingClient();
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const [writing, setWriting] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const openClaim = booking.claims.some((c) => c.status === 'open' || c.status === 'in_progress');

  async function send() {
    setBusy(true);
    setError(null);
    try {
      await client.reportProblem(booking.id, text);
      setSent(true);
      setWriting(false);
      setText('');
      onChanged();
    } catch (e) {
      setError(t(getBookingErrorMessageKey(e)));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel>
      <View style={{ gap: spacing.md }}>
        {booking.claims.map((c) => (
          <View key={c.id} style={{ gap: spacing.xs, backgroundColor: colors.surfaceRaised, borderRadius: radius.md, padding: spacing.md }}>
            <View style={[styles.rowBetween, { gap: spacing.sm }]}>
              <AppText variant="label" tone="muted">
                {t('bookings.claim.yours')}
              </AppText>
              <AppText variant="label" style={{ color: CLAIM_TONE[c.status] === 'success' ? colors.success : colors.primary }}>
                {t(`bookings.claim.status.${c.status}`)}
              </AppText>
            </View>
            <AppText>{c.description}</AppText>
            {c.resolutionNote ? (
              <>
                <AppText variant="label" tone="muted" style={{ marginTop: spacing.xs }}>
                  {t('bookings.claim.note')}
                </AppText>
                <AppText>{c.resolutionNote}</AppText>
              </>
            ) : null}
          </View>
        ))}
        {sent && !writing ? (
          <AppText variant="caption" tone="success" accessibilityLiveRegion="polite">
            {t('bookings.claim.sent')}
          </AppText>
        ) : null}
        {writing ? (
          <>
            <View style={[styles.row, { gap: spacing.sm }]}>
              <ShieldAlert color={colors.primary} size={18} />
              <AppText variant="heading" accessibilityRole="header" style={{ flex: 1 }}>
                {t('bookings.claim.title')}
              </AppText>
            </View>
            <AppText variant="caption" tone="muted">
              {t('bookings.claim.hint')}
            </AppText>
            <TextField label={t('bookings.claim.open')} value={text} onChangeText={setText} placeholder={t('bookings.claim.placeholder')} maxLength={500} multiline />
            {error ? (
              <AppText variant="caption" tone="danger" accessibilityLiveRegion="polite">
                {error}
              </AppText>
            ) : null}
            <Button label={t('bookings.claim.send')} loading={busy} disabled={text.trim().length < 10} onPress={send} />
            <Button variant="ghost" label={t('common.close')} onPress={() => setWriting(false)} />
          </>
        ) : !openClaim ? (
          <Button variant="secondary" label={t('bookings.claim.open')} icon={<ShieldAlert color={colors.primary} size={18} />} onPress={() => setWriting(true)} />
        ) : null}
      </View>
    </Panel>
  );
}

/** "Book <expert> again": the same work, with that expert asked first. */
function BookAgain({ booking, live }: { booking: Booking; live: LiveStatus | null }) {
  const router = useRouter();
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { startWithService, setQuantity, startProblem, setDescription, reset } = useBookingDraft();
  const pro = live?.pro ?? null;
  if (!isBookableTrade(booking.trade)) return null;
  const trade = booking.trade;

  function again() {
    reset();
    setPreferredPro(pro ? { id: pro.id, name: pro.name } : null);
    if (booking.jobType === 'quick_fix' && booking.items.length) {
      booking.items.forEach((i, k) => {
        if (k === 0) startWithService(trade, i.serviceId);
        setQuantity(i.serviceId, i.quantity);
      });
      router.push({ pathname: '/book/[trade]', params: { trade } });
    } else {
      startProblem(trade);
      setDescription(booking.description ?? '');
      router.push('/book/problem');
    }
  }

  return (
    <Button
      variant="secondary"
      label={pro ? t('bookings.againWith', { name: pro.name.replace(/ \(demo\)$/, '').split(' ')[0] }) : t('bookings.again')}
      icon={<Repeat color={colors.primary} size={18} />}
      onPress={again}
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
});
