import { useBookingClient, usePolling, type AppNotification } from '@fixzeo/api-client';
import { getBookingErrorMessageKey, TopBar } from '@fixzeo/app-shell';
import { useLanguage, useTranslation } from '@fixzeo/i18n';
import { AppText, Button, Screen, useTheme } from '@fixzeo/ui';
import { useRouter } from 'expo-router';
import { Bell, ChevronRight } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { caseIdOf, openBookingApproval, useCustomerNotifications, useRefreshOnFocus } from '../Notifications/CustomerNotifications';
import { IconBadge, Panel } from '../Components/Surfaces';

type Say = (key: string, options?: Record<string, unknown>) => string;

/** How many notifications the inbox loads. */
const PAGE = 50;

/** The line for one notification, built from its kind and params in the customer's language. */
function textFor(n: AppNotification, say: Say): string {
  const source = n.params.source === 'local' ? 'local' : 'partner';
  switch (n.kind) {
    case 'material_approval':
      return say(`notif.materialApproval.${source}`);
    case 'material_decision':
      return say(n.params.result === 'approved' ? (source === 'local' ? 'notif.materialDecision.approvedLocal' : 'notif.materialDecision.approved') : 'notif.materialDecision.declined');
    default:
      // Offers, shop and workshop updates are for experts and businesses; a customer should never get them.
      return say('notif.title');
  }
}

/** Newest first, whatever order the rows arrive in. */
const newestFirst = (a: AppNotification, b: AppNotification) => Date.parse(b.createdAt) - Date.parse(a.createdAt);

/**
 * /notifications: the customer's inbox. Tapping a row marks it read and opens its booking at the material approval.
 * Reading a notification never touches the approval banners: those come from the live material lines.
 */
export function NotificationsScreen() {
  const router = useRouter();
  const client = useBookingClient();
  const { t } = useTranslation();
  const say = t as unknown as Say;
  const { language } = useLanguage();
  const { colors, spacing, radius } = useTheme();
  const { refresh } = useCustomerNotifications();
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  // The last tap that is being handled, so a double tap on a row opens the booking once.
  const opening = useRef<string | null>(null);

  const load = useCallback(async () => {
    try {
      const rows = await client.notifications(PAGE);
      setItems([...rows].sort(newestFirst));
      setError(null);
    } catch (e) {
      // Keep what is on screen when a refresh fails; only a first load with nothing to show becomes an error.
      setError(e);
    }
  }, [client]);
  usePolling(load, 30_000, true);
  useEffect(() => client.onNotification(() => void load()), [client, load]);
  useRefreshOnFocus();

  async function markAll() {
    setBusy(true);
    try {
      await client.markNotificationsRead();
      setItems((cur) => cur?.map((n) => ({ ...n, read: true })) ?? cur);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
      await Promise.all([load(), refresh()]);
    }
  }

  async function open(n: AppNotification) {
    if (opening.current === n.id) return;
    opening.current = n.id;
    const caseId = caseIdOf(n.params);
    setItems((cur) => cur?.map((x) => (x.id === n.id ? { ...x, read: true } : x)) ?? cur);
    if (caseId) openBookingApproval(router, caseId);
    try {
      if (!n.read) await client.markNotificationsRead([n.id]);
    } catch {
      // The booking is already open; the next refresh brings the true read state back.
    } finally {
      await Promise.all([load(), refresh()]);
      setTimeout(() => {
        opening.current = null;
      }, 800);
    }
  }

  const unread = (items ?? []).some((n) => !n.read);
  return (
    <Screen>
      <TopBar back fallback="/home" />
      <View style={{ gap: spacing.lg, marginTop: spacing.md }}>
        <AppText variant="title" accessibilityRole="header">
          {say('notif.title')}
        </AppText>

        {unread ? <Button variant="secondary" label={say('notif.markAll')} loading={busy} onPress={() => void markAll()} /> : null}

        {!items && !error ? <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xl }} /> : null}
        {!items && error ? (
          <Panel style={{ gap: spacing.lg }}>
            <AppText tone="muted" align="center">
              {say(getBookingErrorMessageKey(error))}
            </AppText>
            <Button variant="secondary" label={say('common.retry')} onPress={() => void load()} />
          </Panel>
        ) : null}
        {items && items.length === 0 ? (
          <Panel style={{ gap: spacing.md, alignItems: 'center', paddingVertical: spacing['2xl'] }}>
            <IconBadge icon={<Bell color={colors.primary} size={26} />} size={56} />
            <AppText tone="muted" align="center">
              {say('notif.empty')}
            </AppText>
          </Panel>
        ) : null}

        {(items ?? []).map((n) => (
          <Pressable
            key={n.id}
            accessibilityRole="button"
            accessibilityLabel={`${n.read ? '' : '• '}${textFor(n, say)}`}
            onPress={() => void open(n)}
            style={({ pressed }) => [
              styles.row,
              {
                gap: spacing.md,
                padding: spacing.md,
                borderRadius: radius.xl,
                backgroundColor: n.read ? colors.surface : colors.primarySoft,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            {!n.read ? <View style={[styles.dot, { backgroundColor: colors.primary }]} /> : null}
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant={n.read ? 'body' : 'bodyStrong'}>{textFor(n, say)}</AppText>
              <AppText variant="caption" tone="muted">
                {new Date(n.createdAt).toLocaleString(language)}
              </AppText>
            </View>
            {caseIdOf(n.params) ? <ChevronRight color={colors.textFaint} size={18} /> : null}
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
