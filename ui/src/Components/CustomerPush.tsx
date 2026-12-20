import { useBookingClient } from '@fixzeo/api-client';
import Constants from 'expo-constants';
import { useEffect } from 'react';
import { Platform } from 'react-native';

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

/** Mounted once while signed in. Renders nothing. */
export function CustomerPush() {
  const client = useBookingClient();
  useEffect(() => {
    void registerForPush((token, platform) => client.registerPushToken(token, platform));
  }, [client]);
  return null;
}
