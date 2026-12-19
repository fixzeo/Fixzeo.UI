import { usePolling, useBookingClient, type MaterialEstimate } from '@fixzeo/api-client';
import { getLocalizedText } from '@fixzeo/app-shell';
import { useLanguage, useTranslation } from '@fixzeo/i18n';
import { formatRupees } from '@fixzeo/shared';
import { AppText, useTheme } from '@fixzeo/ui';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

type Say = (key: string, options?: Record<string, unknown>) => string;

/**
 * Booking review: the materials the chosen services normally need, priced from shops near the home.
 * Always shown as an estimate: it is confirmed only when the expert picks a shop, and only used materials are charged.
 * The screen remounts it (key) when the home or the order changes. Nothing shows when the services need no materials, so other bookings look exactly as before.
 */
export function MaterialEstimateBlock({
  homeId,
  items,
  servicesPaise,
}: {
  homeId: string;
  items: { serviceId: string; quantity: number }[];
  servicesPaise: number;
}) {
  const client = useBookingClient();
  const { t } = useTranslation();
  const say = t as unknown as Say;
  const { language } = useLanguage();
  const { colors, spacing } = useTheme();
  const [estimate, setEstimate] = useState<MaterialEstimate | null>(null);

  const load = useCallback(async () => {
    try {
      setEstimate(await client.materialEstimate(homeId, items));
    } catch {
      // The estimate is optional: the booking works without it.
      setEstimate(null);
    }
  }, [client, homeId, items]);
  usePolling(load, 60_000, true);

  if (!estimate || estimate.materials.length === 0) return null;

  return (
    <View style={{ gap: spacing.sm, marginTop: spacing.lg }}>
      <AppText variant="bodyStrong" accessibilityRole="header">
        {say('materials.estimateTitle')}
      </AppText>
      {estimate.materials.map((m) => (
        <View key={m.partId} style={[styles.rowBetween, { gap: spacing.md }]}>
          <View style={{ flex: 1 }}>
            <AppText>
              {getLocalizedText({ en: m.nameEn, hi: m.nameHi }, language)} × {m.qty}
            </AppText>
            {m.available && m.unitPricePaise != null ? (
              <AppText variant="caption" tone="muted">
                {formatRupees(m.unitPricePaise)} {say('materials.perUnit')}
              </AppText>
            ) : (
              <AppText variant="caption" tone="muted">
                {say('materials.estimateNone')}
              </AppText>
            )}
          </View>
          {m.totalPaise != null ? <AppText variant="bodyStrong">{formatRupees(m.totalPaise)}</AppText> : null}
        </View>
      ))}
      <AppText variant="caption" tone="muted">
        {say('materials.estimateHint')}
      </AppText>
      {estimate.estimatedPaise > 0 ? (
        <View style={[styles.rowBetween, { borderTopWidth: 1, borderStyle: 'dashed', borderColor: colors.border, paddingTop: spacing.md }]}>
          <AppText variant="bodyStrong">{say('materials.estimateTotal')}</AppText>
          <AppText variant="bodyStrong">{formatRupees(servicesPaise + estimate.estimatedPaise)}</AppText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
