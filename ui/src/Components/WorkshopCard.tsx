import { usePolling, useBookingClient, type WorkshopOrder, type WorkshopStatus } from '@fixzeo/api-client';
import { getBookingErrorMessageKey } from '@fixzeo/app-shell';
import { useLanguage, useTranslation } from '@fixzeo/i18n';
import { formatRupees } from '@fixzeo/shared';
import { AppText, Button, useTheme } from '@fixzeo/ui';
import { Check, Phone } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Image, Linking, StyleSheet, View } from 'react-native';

import { Panel } from './Surfaces';

type Say = (key: string, options?: Record<string, unknown>) => string;

const STAGE_KEY: Record<WorkshopStatus, string> = {
  proposed: 'workshop.stageProposed',
  approved: 'workshop.stageApproved',
  picked_up: 'workshop.stagePickedUp',
  at_shop: 'workshop.stageAtShop',
  diagnosed: 'workshop.stageDiagnosed',
  repairing: 'workshop.stageRepairing',
  ready: 'workshop.stageReady',
  delivered: 'workshop.stageDelivered',
};

/**
 * An appliance that goes to a workshop: the shop the expert proposed (the customer approves it), the codes to
 * give at pickup and delivery, the promised date, and every step with its photos. Nothing shows when the
 * booking has no workshop order.
 */
export function WorkshopCard({ caseId, live }: { caseId: string; live: boolean }) {
  const client = useBookingClient();
  const { t } = useTranslation();
  const say = t as unknown as Say;
  const { language } = useLanguage();
  const { colors, spacing, radius } = useTheme();
  const [order, setOrder] = useState<WorkshopOrder | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState<'approve' | 'decline' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setOrder(await client.workshop(caseId));
    setLoaded(true);
  }, [client, caseId]);
  // Poll while the booking is live; a finished booking is read once.
  usePolling(load, 5000, live || !loaded);

  async function respond(approve: boolean) {
    setBusy(approve ? 'approve' : 'decline');
    setError(null);
    try {
      await client.respondWorkshop(caseId, approve);
      await load();
    } catch (e) {
      setError(say(getBookingErrorMessageKey(e)));
    } finally {
      setBusy(null);
    }
  }

  if (!order) return null;
  const when = (iso: string) => new Date(iso).toLocaleDateString(language === 'hi' ? 'hi-IN' : language === 'te' ? 'te-IN' : 'en-IN', { day: 'numeric', month: 'short' });

  return (
    <Panel style={{ gap: spacing.md }}>
      <AppText variant="bodyStrong">{say('workshop.title')}</AppText>

      {order.status === 'proposed' ? (
        <View style={{ gap: spacing.sm }}>
          <AppText variant="bodyStrong">{say('workshop.proposedTitle')}</AppText>
          <AppText tone="muted">
            {say('workshop.proposedBody', {
              shop: order.shop.name,
              address: order.shop.address,
              time: order.promisedHours === 24 ? say('workshop.timeDay') : say('workshop.timeHours', { count: order.promisedHours }),
              value: formatRupees(order.declaredValuePaise),
            })}
          </AppText>
          <Button label={say('workshop.approve')} loading={busy === 'approve'} disabled={busy !== null} onPress={() => void respond(true)} />
          <Button variant="secondary" label={say('workshop.decline')} loading={busy === 'decline'} disabled={busy !== null} onPress={() => void respond(false)} />
          <AppText variant="caption" tone="muted">
            {say('workshop.declineNote')}
          </AppText>
        </View>
      ) : (
        <View style={{ gap: spacing.sm }}>
          <View style={[styles.pill, { backgroundColor: order.status === 'delivered' ? colors.successSoft : colors.primarySoft, borderRadius: radius.pill, paddingHorizontal: spacing.md }]}>
            {order.status === 'delivered' ? <Check color={colors.success} size={14} /> : null}
            <AppText variant="label" style={{ color: order.status === 'delivered' ? colors.success : colors.primary }}>
              {say(STAGE_KEY[order.status])}
            </AppText>
          </View>
          <AppText tone="muted">
            {order.shop.name}, {order.shop.address}
          </AppText>
          {order.dueAt && order.status !== 'delivered' ? (
            <AppText variant="caption" tone={order.overdue ? 'danger' : 'muted'}>
              {order.overdue ? say('workshop.overdue') : say('workshop.due', { date: when(order.dueAt) })}
            </AppText>
          ) : null}
          <Button
            variant="ghost"
            label={say('workshop.callShop')}
            icon={<Phone color={colors.primary} size={16} />}
            onPress={() => void Linking.openURL(`tel:${order.shop.phone}`)}
          />
        </View>
      )}

      {order.pickupCode ? (
        <View style={{ backgroundColor: colors.primarySoft, borderRadius: radius.md, padding: spacing.md, gap: 2 }}>
          <AppText variant="label">{say('workshop.handoverCode')}</AppText>
          <AppText variant="heading" style={{ letterSpacing: 6 }}>
            {order.pickupCode}
          </AppText>
          <AppText variant="caption" tone="muted">
            {say('workshop.handoverBody')}
          </AppText>
        </View>
      ) : null}
      {order.deliveryCode ? (
        <View style={{ backgroundColor: colors.primarySoft, borderRadius: radius.md, padding: spacing.md, gap: 2 }}>
          <AppText variant="label">{say('workshop.deliveryCode')}</AppText>
          <AppText variant="heading" style={{ letterSpacing: 6 }}>
            {order.deliveryCode}
          </AppText>
          <AppText variant="caption" tone="muted">
            {say('workshop.deliveryBody')}
          </AppText>
        </View>
      ) : null}

      {order.events.length ? (
        <View style={{ gap: spacing.md }}>
          <AppText variant="label" tone="muted">
            {say('workshop.photos')}
          </AppText>
          {order.events.map((e) => (
            <View key={`${e.stage}-${e.at}`} style={{ gap: spacing.xs }}>
              <View style={[styles.row, { gap: spacing.sm }]}>
                <Check color={colors.success} size={16} />
                <AppText variant="bodyStrong" style={{ flex: 1 }}>
                  {say(STAGE_KEY[e.stage])}
                </AppText>
                <AppText variant="caption" tone="muted">
                  {when(e.at)}
                </AppText>
              </View>
              {e.note ? <AppText tone="muted">“{e.note}”</AppText> : null}
              {e.photoUrls.length ? (
                <View style={[styles.wrap, { gap: spacing.sm }]}>
                  {e.photoUrls.map((u) => (
                    <Image key={u} source={{ uri: u }} style={{ width: 88, height: 88, borderRadius: radius.md, backgroundColor: colors.surfaceRaised }} accessibilityIgnoresInvertColors />
                  ))}
                </View>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}

      {order.status !== 'proposed' ? (
        <AppText variant="caption" tone="muted">
          {say('workshop.guarantee')}
        </AppText>
      ) : null}
      {error ? (
        <AppText variant="caption" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}
    </Panel>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  pill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
});
