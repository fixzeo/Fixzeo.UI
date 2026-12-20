import { useTranslation } from '@fixzeo/i18n';
import type { PendingApproval } from '@fixzeo/api-client';
import { AppText, useTheme } from '@fixzeo/ui';
import { useRouter } from 'expo-router';
import { Bell, ChevronRight, ClipboardCheck, Store } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { openBookingApproval, useCustomerNotifications, useOpenInbox } from './CustomerNotifications';

type Say = (key: string, options?: Record<string, unknown>) => string;

/** The line that tells a registered-shop approval from a local-shop purchase, in the customer's language. */
function useApprovalKindText() {
  const { t } = useTranslation();
  const say = t as unknown as Say;
  return (a: PendingApproval) => say(a.hasLocal ? 'notif.materialApproval.local' : 'notif.materialApproval.partner');
}

/** A small round count. Renders nothing for zero. */
function Count({ n, tone = 'danger' }: { n: number; tone?: 'danger' | 'amber' }) {
  const { colors, tints } = useTheme();
  if (n <= 0) return null;
  const bg = tone === 'danger' ? colors.danger : tints.amber.fg;
  return (
    <View style={[styles.count, { backgroundColor: bg }]}>
      <AppText variant="caption" style={{ color: colors.onPrimary, fontSize: 11, lineHeight: 14 }}>
        {n > 99 ? '99+' : n}
      </AppText>
    </View>
  );
}

/** The bell in the Home header: opens the inbox, with the unread count. `onInk` is for the coloured header. */
export function NotificationBell({ onInk = false }: { onInk?: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { unread } = useCustomerNotifications();
  const openInbox = useOpenInbox();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={unread > 0 ? `${t('notif.title')}: ${unread}` : t('notif.title')}
      hitSlop={8}
      onPress={openInbox}
      style={({ pressed }) => [styles.bell, { opacity: pressed ? 0.6 : 1 }]}
    >
      <Bell color={onInk ? colors.onInk : colors.textMuted} size={24} />
      {unread > 0 ? (
        <View style={[styles.bellBadge, { backgroundColor: colors.danger, borderColor: onInk ? colors.ink : colors.surface }]}>
          <AppText variant="caption" style={{ color: colors.onPrimary, fontSize: 10, lineHeight: 12 }}>
            {unread > 9 ? '9+' : unread}
          </AppText>
        </View>
      ) : null}
    </Pressable>
  );
}

/**
 * Home and My Bookings: how many bookings wait for the customer's approval of a material. One booking opens it straight
 * away; several open My Bookings, where each one is marked (there, `inList`, it only counts and does not navigate).
 * It disappears only when nothing is pending any more.
 */
export function ApprovalSummaryBanner({ inList = false }: { inList?: boolean }) {
  const router = useRouter();
  const { t } = useTranslation();
  const say = t as unknown as Say;
  const { colors, spacing, radius, tints } = useTheme();
  const kindText = useApprovalKindText();
  const { approvals } = useCustomerNotifications();
  if (approvals.length === 0) return null;
  const single = approvals.length === 1 ? approvals[0] : null;
  const title = say('notif.approvalBanner', { count: approvals.length });
  const look = { backgroundColor: tints.amber.bg, borderRadius: radius.xl, padding: spacing.md, gap: spacing.md };
  const content = (
    <>
      <View style={[styles.badge, { backgroundColor: colors.surface }]}>
        {single?.hasLocal ? <Store color={tints.amber.fg} size={22} /> : <ClipboardCheck color={tints.amber.fg} size={22} />}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="bodyStrong" style={{ color: tints.amber.fg }}>
          {title}
        </AppText>
        {single ? (
          <AppText variant="caption" style={{ color: tints.amber.fg }}>
            {kindText(single)}
          </AppText>
        ) : null}
      </View>
      {inList ? null : (
        <View style={[styles.row, { gap: spacing.xs }]}>
          <AppText variant="label" style={{ color: tints.amber.fg }}>
            {say('notif.approvalBannerAction')}
          </AppText>
          <ChevronRight color={tints.amber.fg} size={18} />
        </View>
      )}
    </>
  );
  if (inList) return <View style={[styles.banner, look]}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${say('notif.approvalBannerAction')}`}
      onPress={() => (single ? openBookingApproval(router, single.caseId) : router.navigate('/bookings'))}
      style={({ pressed }) => [styles.banner, look, { opacity: pressed ? 0.8 : 1 }]}
    >
      {content}
    </Pressable>
  );
}

/** My Bookings: a strip under one booking's card when a material waits there. Says registered shop or local purchase. */
export function ApprovalStrip({ approval }: { approval: PendingApproval }) {
  const router = useRouter();
  const { t } = useTranslation();
  const say = t as unknown as Say;
  const { spacing, radius, tints } = useTheme();
  const kindText = useApprovalKindText();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${kindText(approval)}. ${say('notif.approvalBannerAction')}`}
      onPress={() => openBookingApproval(router, approval.caseId)}
      style={({ pressed }) => [
        styles.banner,
        { backgroundColor: tints.amber.bg, borderRadius: radius.lg, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, gap: spacing.sm, opacity: pressed ? 0.8 : 1 },
      ]}
    >
      {approval.hasLocal ? <Store color={tints.amber.fg} size={18} /> : <ClipboardCheck color={tints.amber.fg} size={18} />}
      <AppText variant="caption" style={{ flex: 1, color: tints.amber.fg }}>
        {kindText(approval)}
      </AppText>
      <Count n={approval.count > 1 ? approval.count : 0} tone="amber" />
      <ChevronRight color={tints.amber.fg} size={16} />
    </Pressable>
  );
}

/** Booking details: tells the customer the expert is waiting for an approval, which sits right below. */
export function BookingApprovalBanner({ approval }: { approval: PendingApproval }) {
  const { t } = useTranslation();
  const say = t as unknown as Say;
  const { colors, spacing, radius, tints } = useTheme();
  const kindText = useApprovalKindText();
  return (
    <View
      accessibilityRole="alert"
      style={[styles.banner, { backgroundColor: tints.amber.bg, borderRadius: radius.xl, padding: spacing.md, gap: spacing.md }]}
    >
      <View style={[styles.badge, { backgroundColor: colors.surface }]}>
        {approval.hasLocal ? <Store color={tints.amber.fg} size={22} /> : <ClipboardCheck color={tints.amber.fg} size={22} />}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="bodyStrong" style={{ color: tints.amber.fg }}>
          {say('notif.bookingBanner')}
        </AppText>
        <AppText variant="caption" style={{ color: tints.amber.fg }}>
          {kindText(approval)}
        </AppText>
      </View>
      <Count n={approval.count > 1 ? approval.count : 0} tone="amber" />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  banner: { flexDirection: 'row', alignItems: 'center' },
  badge: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  count: { minWidth: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  bell: { padding: 6 },
  bellBadge: { position: 'absolute', top: 0, right: 0, minWidth: 18, height: 18, borderRadius: 9, borderWidth: 2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 },
});
