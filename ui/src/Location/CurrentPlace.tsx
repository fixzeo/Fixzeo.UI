import type { GeoPoint } from '@fixzeo/api-client';
import { useTranslation } from '@fixzeo/i18n';
import { AppText, useTheme } from '@fixzeo/ui';
import * as Location from 'expo-location';
import { MapPin } from 'lucide-react-native';
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useBookingDraft } from '../Booking/BookingDraft';
import { describePlace, readDeviceLocation, type PlaceGuess } from './DeviceLocation';

export type CurrentPlace =
  | { state: 'idle' }
  | { state: 'locating' }
  | { state: 'found'; point: GeoPoint; place: PlaceGuess | null }
  | { state: 'off' };

const Ctx = createContext<{ current: CurrentPlace; retry: () => void }>({ current: { state: 'idle' }, retry: () => undefined });

/** Where the phone is now, for customers who have not saved an address yet. */
export const useCurrentPlace = () => use(Ctx);

/**
 * Customers without a saved address: read the phone's location on arrival (the phone asks for
 * permission the first time), showing "Fetching your location…" until it is known, then Home with
 * the area at the top. The full address is asked for later, when they book. If location is off or
 * refused, Home opens anyway.
 */
export function CurrentPlaceGate({ children }: { children: ReactNode }) {
  const { homes, loading } = useBookingDraft();
  const needed = !loading && homes.length === 0;
  const [current, setCurrent] = useState<CurrentPlace>({ state: 'idle' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!needed) return;
    let cancelled = false;
    setCurrent({ state: 'locating' });
    readDeviceLocation().then(async (found) => {
      if (cancelled) return;
      if (!found.ok) {
        setCurrent({ state: 'off' });
        return;
      }
      const point = { lat: found.where.lat, lng: found.where.lng };
      const place = await describePlace(point);
      if (!cancelled) setCurrent({ state: 'found', point, place });
    });
    return () => {
      cancelled = true;
    };
  }, [needed, attempt]);

  // Try again. If the person refused location for good, the phone will not ask again: open the
  // app's settings instead so they can turn it on there.
  const retry = useCallback(() => {
    void (async () => {
      if (Platform.OS !== 'web') {
        const permission = await Location.getForegroundPermissionsAsync().catch(() => null);
        if (permission && permission.status !== 'granted' && !permission.canAskAgain) {
          await Linking.openSettings().catch(() => undefined);
          return;
        }
      }
      setAttempt((n) => n + 1);
    })();
  }, []);
  const value = useMemo(() => ({ current, retry }), [current, retry]);

  // Only the first look-up takes over the screen; a retry from Home updates the header in place.
  if (needed && attempt === 0 && (current.state === 'idle' || current.state === 'locating')) return <FetchingLocationView />;
  return <Ctx value={value}>{children}</Ctx>;
}

function FetchingLocationView() {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.surface, gap: spacing.xl }]} accessibilityLiveRegion="polite">
      <Animated.View entering={ZoomIn.duration(400)} style={[styles.circle, { backgroundColor: colors.primarySoft }]}>
        <MapPin color={colors.primary} size={44} />
      </Animated.View>
      <AppText variant="bodyStrong">{t('location.fetching')}</AppText>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  circle: { width: 168, height: 168, borderRadius: 84, alignItems: 'center', justifyContent: 'center' },
});
