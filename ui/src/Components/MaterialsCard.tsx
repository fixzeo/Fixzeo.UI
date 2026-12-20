import { usePolling, useBookingClient, type CaseMaterials, type CustomerShopOption, type MaterialFulfilment, type MaterialItem } from '@fixzeo/api-client';
import { getBookingErrorMessageKey, getLocalizedText } from '@fixzeo/app-shell';
import { useLanguage, useTranslation } from '@fixzeo/i18n';
import { formatRupees } from '@fixzeo/shared';
import { AppText, Button, StatusPill, useTheme, type PillTone } from '@fixzeo/ui';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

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

  const [options, setOptions] = useState<CustomerShopOption[]>([]);
  // The shop and the way of getting the material the customer picks in the approval panel (null: as the expert proposed).
  const [chosenShop, setChosenShop] = useState<string | null>(null);
  const [fulfilment, setFulfilment] = useState<MaterialFulfilment>('pickup');
  const [showShops, setShowShops] = useState(false);

  const load = useCallback(async () => {
    const materials = await client.caseMaterials(caseId);
    setData(materials);
    setLoaded(true);
    // Shops around his home are only looked up while something waits for his approval.
    if (materials?.items.some((i) => i.proposalPending)) {
      setOptions(await client.materialOptions(caseId).catch(() => []));
    }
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

  async function approveAll(shopId: string | null, expectedPaise: number | null) {
    setBusy('approve');
    setError(null);
    try {
      await client.approveMaterials(caseId, {
        shopId: shopId ?? undefined,
        fulfilment,
        expectedPaise: expectedPaise ?? undefined,
      });
      setChosenShop(null);
      setShowShops(false);
      await load();
    } catch (e) {
      setError(say(getBookingErrorMessageKey(e)));
      await load().catch(() => undefined);
    } finally {
      setBusy(null);
    }
  }

  async function declineAll(itemIds: string[]) {
    setBusy('decline');
    setError(null);
    try {
      for (const id of itemIds) await client.decideMaterial(id, false);
      await load();
    } catch (e) {
      setError(say(getBookingErrorMessageKey(e)));
    } finally {
      setBusy(null);
    }
  }

  const items = (data?.items ?? []).filter((i) => i.status !== 'cancelled');
  if (items.length === 0) return null;
  const proposals = items.filter((i) => i.proposalPending);
  const proposedShopId = proposals[0]?.proposedShopId ?? null;
  const selectedShop = chosenShop ?? proposedShopId;
  const selectedOption = options.find((o) => o.shopId === selectedShop) ?? null;
  const proposedTotal = proposals.reduce((sum, i) => sum + (i.proposedTotalPaise ?? 0), 0);
  // The total he is looking at: the chosen shop's own total, or the expert's proposal as it stands.
  const shownTotal = selectedShop === proposedShopId || !selectedOption ? proposedTotal : selectedOption.totalPaise;
  const canApprove = selectedShop === proposedShopId || (selectedOption?.allCovered ?? false);
  const canDeliver = selectedOption ? selectedOption.fulfilmentOptions.includes('delivery') : proposals.some((i) => i.proposedShopDelivers);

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
      {proposals.length > 0 ? (
        <View style={{ gap: spacing.md, borderWidth: 2, borderColor: colors.primary, borderRadius: radius.md, padding: spacing.md }}>
          <AppText variant="heading" accessibilityRole="header">
            {say('materials.proposeTitle')}
          </AppText>
          <AppText tone="muted">{say('materials.proposeBody')}</AppText>
          {proposals.map((i) => (
            <View key={i.id} style={[styles.rowBetween, { gap: spacing.md }]}>
              <AppText style={{ flex: 1 }}>
                {getLocalizedText({ en: i.nameEn, hi: i.nameHi }, language)} × {i.qtyNeeded} {say(`proShop.units.${i.unit}`)}
              </AppText>
              {i.proposedUnitPricePaise != null ? <AppText variant="bodyStrong">{formatRupees(Math.round(i.proposedUnitPricePaise * i.qtyNeeded))}</AppText> : null}
            </View>
          ))}
          <AppText variant="bodyStrong">
            {say('materials.proposeShop', { name: selectedOption?.name ?? proposals[0]?.proposedShopName ?? '' })}
            {selectedOption ? ` · ${say('materials.proposeDistance', { km: (selectedOption.distanceM / 1000).toFixed(1) })}` : ''}
          </AppText>
          <AppText variant="caption" tone="muted">
            {say('materials.proposeUpTo', { amount: formatRupees(shownTotal) })}
          </AppText>
          {canDeliver ? (
            <View style={{ gap: spacing.xs }}>
              <AppText variant="label" tone="muted">
                {say('materials.fulfilTitle')}
              </AppText>
              {(['pickup', 'delivery'] as const).map((f) => (
                <Pressable
                  key={f}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: fulfilment === f }}
                  onPress={() => setFulfilment(f)}
                  style={{ borderWidth: 1, borderColor: fulfilment === f ? colors.primary : colors.border, borderRadius: radius.md, padding: spacing.md }}
                >
                  <AppText variant={fulfilment === f ? 'bodyStrong' : 'body'}>{say(f === 'pickup' ? 'materials.fulfilPickup' : 'materials.fulfilDelivery')}</AppText>
                </Pressable>
              ))}
            </View>
          ) : null}
          {options.length > 1 ? (
            <View style={{ gap: spacing.xs }}>
              <Pressable accessibilityRole="button" onPress={() => setShowShops((v) => !v)} style={{ alignSelf: 'flex-start', paddingVertical: spacing.xs }}>
                <AppText variant="label" tone="primary" style={{ textDecorationLine: 'underline' }}>
                  {say('materials.otherShops')}
                </AppText>
              </Pressable>
              {showShops
                ? options.map((o) => (
                    <Pressable
                      key={o.shopId}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: selectedShop === o.shopId, disabled: !o.allCovered }}
                      disabled={!o.allCovered}
                      onPress={() => {
                        setChosenShop(o.shopId);
                        if (!o.fulfilmentOptions.includes('delivery')) setFulfilment('pickup');
                      }}
                      style={{
                        gap: 2,
                        opacity: o.allCovered ? 1 : 0.5,
                        borderWidth: 1,
                        borderColor: selectedShop === o.shopId ? colors.primary : colors.border,
                        borderRadius: radius.md,
                        padding: spacing.md,
                      }}
                    >
                      <View style={[styles.rowBetween, { gap: spacing.sm }]}>
                        <AppText variant="bodyStrong" style={{ flex: 1 }}>
                          {o.name}
                        </AppText>
                        {o.recommended ? <StatusPill tone="success" label={say('materials.recommended')} /> : null}
                      </View>
                      <AppText variant="caption" tone="muted">
                        {say('materials.proposeDistance', { km: (o.distanceM / 1000).toFixed(1) })} · {formatRupees(o.totalPaise)} · {o.allCovered ? say('materials.hasAll') : say('materials.hasSome', { count: o.lines.filter((l) => l.enough).length, total: o.lines.length })}
                        {o.openNow === false ? ` · ${say('materials.closedNow')}` : ''}
                      </AppText>
                    </Pressable>
                  ))
                : null}
            </View>
          ) : null}
          <Button
            label={say('materials.approveAll')}
            loading={busy === 'approve'}
            disabled={busy !== null || !canApprove}
            onPress={() => void approveAll(selectedShop === proposedShopId ? null : selectedShop, shownTotal)}
          />
          <Button variant="secondary" label={say('materials.declineAll')} loading={busy === 'decline'} disabled={busy !== null} onPress={() => void declineAll(proposals.map((i) => i.id))} />
        </View>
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
            ) : i.proposalPending && i.proposedUnitPricePaise != null ? (
              <AppText variant="caption" tone="muted">
                {say('materials.each', { amount: formatRupees(i.proposedUnitPricePaise) })}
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
            {i.approvalNeeded && !i.proposalPending ? (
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
