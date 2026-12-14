import { estimateArrival, formatDistance, usePolling, useBookingClient, type LiveLocation } from '@fixzeo/api-client';
import { getBookingErrorMessageKey, readDeviceLocation } from '@fixzeo/app-shell';
import { useTranslation } from '@fixzeo/i18n';
import { AppText, Button, useTheme } from '@fixzeo/ui';
import { Navigation } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { LiveMap, type MapMarker } from '../Components/LiveMap';
import { Panel } from '../Components/Surfaces';

type UpdatedKey = 'track.updatedNow' | 'track.updatedSeconds' | 'track.updatedMinutes';

function updatedKey(at: string, now: number): { key: UpdatedKey; n: number } {
  const seconds = Math.max(0, Math.round((now - Date.parse(at)) / 1000));
  if (seconds < 10) return { key: 'track.updatedNow', n: 0 };
  if (seconds < 60) return { key: 'track.updatedSeconds', n: seconds };
  return { key: 'track.updatedMinutes', n: Math.round(seconds / 60) };
}

/**
 * Customer view while the expert is on the way: a map with the expert and the home, and an arrival
 * estimate (like a delivery app). Refreshed every 8 seconds; the expert's phone sends every 10.
 */
export function ExpertLiveMap({ jobId }: { jobId: string }) {
  const client = useBookingClient();
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const [data, setData] = useState<{ live: LiveLocation | null; at: number } | null>(null);
  const [pinning, setPinning] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);

  // Polling tries again every 8 seconds; until the first answer, a failure is shown under the spinner.
  const [loadError, setLoadError] = useState<unknown>(null);
  usePolling(
    async () => {
      try {
        setData({ live: await client.liveLocation(jobId), at: Date.now() });
        setLoadError(null);
      } catch (e) {
        setLoadError(e);
        throw e;
      }
    },
    8000,
    true,
  );

  async function pinHere(homeId: string) {
    setPinning(true);
    setPinError(null);
    const found = await readDeviceLocation();
    try {
      if (!found.ok) {
        setPinError(t('track.pinFailed'));
        return;
      }
      await client.pinHome(homeId, { lat: found.where.lat, lng: found.where.lng });
      setData({ live: await client.liveLocation(jobId), at: Date.now() });
    } catch (e) {
      setPinError(t(getBookingErrorMessageKey(e)));
    } finally {
      setPinning(false);
    }
  }

  const live = data?.live;
  if (!data) {
    return (
      <Panel style={{ alignItems: 'center', padding: spacing.xl, gap: spacing.sm }}>
        <ActivityIndicator color={colors.primary} />
        {loadError ? (
          <AppText variant="caption" tone="muted" align="center" accessibilityLiveRegion="polite">
            {t(getBookingErrorMessageKey(loadError))}
          </AppText>
        ) : null}
      </Panel>
    );
  }
  if (!live) return null;

  const markers: MapMarker[] = [];
  if (live.home) markers.push({ id: 'home', kind: 'home', point: live.home });
  if (live.expert) markers.push({ id: 'expert', kind: 'expert', point: live.expert });
  const eta = live.expert && live.home ? estimateArrival(live.expert, live.home) : null;
  const updated = live.expert ? updatedKey(live.expert.at, data.at) : null;

  return (
    <Panel style={{ gap: spacing.md }}>
      <View style={[styles.row, { gap: spacing.sm }]}>
        <Navigation color={colors.primary} size={20} />
        <AppText variant="label" tone="muted">
          {t('track.title')}
        </AppText>
      </View>

      {eta ? (
        <View style={{ gap: 2 }} accessibilityLiveRegion="polite">
          <AppText variant="title" style={{ fontVariant: ['tabular-nums'] }}>
            {eta.minutes === 0 ? t('track.etaNow') : t('track.eta', { min: eta.minutes })}
          </AppText>
          <AppText tone="muted" style={{ fontVariant: ['tabular-nums'] }}>
            {t('track.away', { distance: formatDistance(eta.roadMeters) })}
            {updated ? ` · ${t(updated.key, { n: updated.n })}` : ''}
          </AppText>
        </View>
      ) : null}

      {!live.expert ? (
        <View style={[styles.row, { gap: spacing.sm }]}>
          <ActivityIndicator color={colors.primary} size="small" />
          <AppText tone="muted" style={{ flex: 1 }}>
            {t('track.waiting')}
          </AppText>
        </View>
      ) : null}

      {markers.length ? <LiveMap markers={markers} height={210} label={t('track.mapLabel')} /> : null}

      {live.expert && !eta && updated ? (
        <AppText variant="caption" tone="muted">
          {t(updated.key, { n: updated.n })}
        </AppText>
      ) : null}
      {eta ? (
        <AppText variant="caption" tone="faint">
          {t('track.estimate')}
        </AppText>
      ) : null}

      {!live.home ? (
        <View style={{ gap: spacing.sm }}>
          <AppText tone="muted">{t('track.noPin')}</AppText>
          <Button variant="secondary" label={t('track.pinHere')} loading={pinning} onPress={() => pinHere(live.homeId)} />
          {pinError ? (
            <AppText variant="caption" tone="danger" accessibilityLiveRegion="polite">
              {pinError}
            </AppText>
          ) : null}
        </View>
      ) : null}
    </Panel>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
});
