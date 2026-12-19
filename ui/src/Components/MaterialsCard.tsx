import { usePolling, useBookingClient, type CaseMaterials, type MaterialItem } from '@fixzeo/api-client';
import { getBookingErrorMessageKey, getLocalizedText } from '@fixzeo/app-shell';
import { useLanguage, useTranslation } from '@fixzeo/i18n';
import { formatRupees } from '@fixzeo/shared';
import { AppText, Button, StatusPill, useTheme, type PillTone } from '@fixzeo/ui';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Panel } from './Surfaces';

type Say = (key: string, options?: Record<string, unknown>) => string;

const TONE: Partial<Record<MaterialItem['status'], PillTone>> = {
  ready: 'info',
  issued: 'info',
  partially_consumed: 'info',
  consumed: 'success',
  return_verified: 'success',
  disputed: 'danger',
};

/**
 * The materials the expert fetched from a shop for this booking. The customer pays only for what is used, at the
 * price fixed when the shop was chosen, and decides on anything that was not in the quote he approved.
 * Nothing shows when no materials were asked for.
 */
export function MaterialsCard({ caseId, live }: { caseId: string; live: boolean }) {
  const client = useBookingClient();
  const { t } = useTranslation();
  const say = t as unknown as Say;
  const { language } = useLanguage();
  const { colors, spacing, radius } = useTheme();
  const [data, setData] = useState<CaseMaterials | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setData(await client.caseMaterials(caseId));
    setLoaded(true);
  }, [client, caseId]);
  // Poll while the booking is live; a finished booking is read once.
  usePolling(load, 6000, live || !loaded);

  async function decide(itemId: string, approve: boolean) {
    setBusy(`${itemId}:${approve}`);
    setError(null);
    try {
      await client.decideMaterial(itemId, approve);
      await load();
    } catch (e) {
      setError(say(getBookingErrorMessageKey(e)));
    } finally {
      setBusy(null);
    }
  }

  const items = (data?.items ?? []).filter((i) => i.status !== 'cancelled');
  if (items.length === 0) return null;

  return (
    <Panel style={{ gap: spacing.md }}>
      <AppText variant="bodyStrong">{say('materials.title')}</AppText>
      <AppText variant="caption" tone="muted">
        {say('materials.hint')}
      </AppText>
      {error ? (
        <AppText variant="caption" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}
      {items.map((i) => {
        const name = getLocalizedText({ en: i.nameEn, hi: i.nameHi }, language);
        const unit = say(`proShop.units.${i.unit}`);
        return (
          <View key={i.id} style={{ gap: spacing.xs, backgroundColor: colors.background, borderRadius: radius.md, padding: spacing.md }}>
            <View style={[styles.rowBetween, { gap: spacing.sm }]}>
              <AppText variant="bodyStrong" style={{ flex: 1 }}>
                {name} × {i.qtyNeeded} {unit}
              </AppText>
              <StatusPill tone={TONE[i.status] ?? 'neutral'} label={say(`materials.status.${i.status}`)} />
            </View>
            {i.qtyConsumed > 0 && i.issuePricePaise != null ? (
              <AppText variant="caption" tone="muted">
                {say('materials.used', { qty: i.qtyConsumed, amount: formatRupees(Math.round(i.qtyConsumed * i.issuePricePaise)) })} · {say('materials.each', { amount: formatRupees(i.issuePricePaise) })}
              </AppText>
            ) : i.estUnitPricePaise != null ? (
              <AppText variant="caption" tone="muted">
                {i.shopId ? say('materials.each', { amount: formatRupees(i.estUnitPricePaise) }) : say('materials.estimated', { amount: formatRupees(i.estUnitPricePaise) })}
              </AppText>
            ) : null}
            {i.ownShop && i.shopId ? (
              <AppText variant="caption" tone="muted">
                {say('materials.ownShop')}
              </AppText>
            ) : null}
            {i.approvalNeeded ? (
              <View style={{ gap: spacing.xs }}>
                <AppText variant="bodyStrong" tone="danger">
                  {say('materials.approveTitle')}
                </AppText>
                <AppText variant="caption" tone="muted">
                  {say('materials.approveBody')}
                </AppText>
                <Button label={say('materials.approve')} loading={busy === `${i.id}:true`} disabled={busy !== null} onPress={() => void decide(i.id, true)} />
                <Button variant="secondary" label={say('materials.decline')} loading={busy === `${i.id}:false`} disabled={busy !== null} onPress={() => void decide(i.id, false)} />
              </View>
            ) : null}
          </View>
        );
      })}
      {data && data.billablePaise > 0 ? (
        <View style={[styles.rowBetween, { gap: spacing.md }]}>
          <AppText variant="bodyStrong">{say('materials.billed')}</AppText>
          <AppText variant="bodyStrong">{formatRupees(data.billablePaise)}</AppText>
        </View>
      ) : null}
    </Panel>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
