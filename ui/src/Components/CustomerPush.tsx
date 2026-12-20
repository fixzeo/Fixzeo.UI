import { useBookingClient } from '@fixzeo/api-client';
import Constants from 'expo-constants';
import { usePathname, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { caseIdOf, openBookingApproval, useCustomerNotifications } from '../Notifications/CustomerNotifications';

/**
 * Asks for permission and gives this phone's Expo push token to the server, so the customer is alerted when the
 * expert needs a material approved. It does nothing on the web, without an Expo project id in the app config, or when
 * the person says no. Whether a push then arrives depends on the Expo and FCM/APNs credentials and the send-push
 * function being set up; this only registers the phone. Approvals can always be done in the booking itself.
 */
async function registerForPush(save: (token: string, platform: 'ios' | 'android') => Promise<void>) {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return;
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  const projectId = extra?.eas?.projectId;
  if (!projectId) return;
  try {
    const Notifications = await import('expo-notifications');
    Notifications.setNotificationHandler({
      handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
    });
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', { name: 'Fixzeo', importance: Notifications.AndroidImportance.MAX });
    }
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return;
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    await save(data, Platform.OS);
  } catch {
    // Push is optional: the booking screens refresh on their own, so a failure here stays quiet.
  }
}

type TapResponse = import('expo-notifications').NotificationResponse;

/**
 * Mounted once while signed in. Registers this phone for push and opens the booking when a push is tapped, whether the
 * app was already open or was started by the tap. Renders nothing.
 */
export function CustomerPush() {
  const client = useBookingClient();
  const router = useRouter();
  const pathname = usePathname();
  const { refresh } = useCustomerNotifications();
  // Always the latest values, so the tap listener is set up once and a tap never uses a stale screen or client.
  const live = useRef({ client, router, pathname, refresh });
  useEffect(() => {
    live.current = { client, router, pathname, refresh };
  });
  // Taps already handled: the same push can be reported twice (listener and "last response"), and must open once.
  const handled = useRef(new Set<string>());

  useEffect(() => {
    void registerForPush((token, platform) => client.registerPushToken(token, platform));
  }, [client]);

  useEffect(() => {
    if (Platform.OS !== 'ios' && Platform.OS !== 'android') return;
    let stop: (() => void) | undefined;
    let cancelled = false;

    async function onTap(Notifications: typeof import('expo-notifications'), response: TapResponse) {
      const id = response.notification.request.identifier;
      if (handled.current.has(id)) return;
      handled.current.add(id);
      Notifications.clearLastNotificationResponse();
      const caseId = caseIdOf(response.notification.request.content.data);
      if (!caseId) return;
      const { client: c, router: r, pathname: here, refresh: reload } = live.current;
      if (here !== `/bookings/${caseId}`) openBookingApproval(r, caseId);
      try {
        // A push has no inbox row of its own: mark this booking's unread approval requests read, as a tap in the inbox does.
        const rows = await c.notifications(50);
        const ids = rows.filter((n) => !n.read && n.kind === 'material_approval' && caseIdOf(n.params) === caseId).map((n) => n.id);
        if (ids.length > 0) await c.markNotificationsRead(ids);
      } catch {
        // The booking is open; the inbox shows the true read state on its next refresh.
      }
      await reload();
    }

    void (async () => {
      try {
        const Notifications = await import('expo-notifications');
        if (cancelled) return;
        const sub = Notifications.addNotificationResponseReceivedListener((response) => void onTap(Notifications, response));
        stop = () => sub.remove();
        // The app was started by the tap: the response is already waiting.
        const first = Notifications.getLastNotificationResponse();
        if (first) void onTap(Notifications, first);
      } catch {
        // Push is optional: the bell and banners work without it.
      }
    })();
    return () => {
      cancelled = true;
      stop?.();
    };
  }, []);
  return null;
}
