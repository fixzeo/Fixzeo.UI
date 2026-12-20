import { usePolling, useBookingClient, type CaseMaterials, type CustomerShopOption, type MaterialFulfilment, type MaterialItem, type MaterialMatch } from '@fixzeo/api-client';
import { getBookingErrorMessageKey, getLocalizedText } from '@fixzeo/app-shell';
import { useLanguage, useTranslation } from '@fixzeo/i18n';
import { formatRupees } from '@fixzeo/shared';
import { AppText, Button, StatusPill, TextField, useTheme, type PillTone } from '@fixzeo/ui';
import { useCallback, useState } from 'react';
import { Image, Linking, Pressable, StyleSheet, View } from 'react-native';

import { useApprovalChangeReporter } from '../Notifications/CustomerNotifications';
import { Panel } from './Surfaces';

type Say = (key: string, options?: Record<string, unknown>) => string;

const TONE: Partial<Record<MaterialItem['status'], PillTone>> = {
  ready: 'info',
  issued: 'info',
  partially_consumed: 'info',
  consumed: 'success',
  return_verified: 'success',
  disputed: 'danger',
  approved_local: 'info',
};

const specsText = (specs: Record<string, string> | null | undefined) =>
  Object.entries(specs ?? {})
    .map(([k, v]) => `${k}: ${v}`)
    .join(' · ');

const MATCH_KEY: Record<MaterialMatch, string> = {
  exact: 'materials.matchExact',
  alternative: 'materials.matchAlternative',
  unconfirmed: 'materials.matchUnconfirmed',
};

interface ProductInfo {
  name: string | null;
  brand: string | null;
  model: string | null;
  specs: Record<string, string> | null | undefined;
  photo: string | null;
  match?: MaterialMatch | null;
}

/** A product with its photo, brand, model, specifications and (when known) how well it matches the need. */
function ProductBlock({ product }: { product: ProductInfo }) {
  const client = useBookingClient();
  const { t } = useTranslation();
  const say = t as unknown as Say;
  const { colors, spacing, radius } = useTheme();
  const specs = specsText(product.specs);
  if (!product.name && !product.brand && !product.model && !specs && !product.photo) return null;
  return (
    <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' }}>
      {product.photo ? (
        <Image
          source={{ uri: client.productPhotoUrl(product.photo) }}
          style={{ width: 64, height: 64, borderRadius: radius.md, backgroundColor: colors.border }}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
        />
      ) : null}
      <View style={{ flex: 1, gap: 2 }}>
        {product.name ? <AppText variant="bodyStrong">{product.name}</AppText> : null}
        {product.brand ? <AppText variant="caption" tone="muted">{say('materials.productBrand', { brand: product.brand })}</AppText> : null}
        {product.model ? <AppText variant="caption" tone="muted">{say('materials.productModel', { model: product.model })}</AppText> : null}
        {specs ? <AppText variant="caption" tone="muted">{specs}</AppText> : null}
        {product.match ? (
          <View style={{ alignSelf: 'flex-start', marginTop: spacing.xs }}>
            <StatusPill tone={product.match === 'unconfirmed' ? 'warning' : 'success'} label={say(MATCH_KEY[product.match])} />
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** What the expert asked for, when he was specific. */
function NeedBlock({ item }: { item: MaterialItem }) {
  const { t } = useTranslation();
  const say = t as unknown as Say;
  const specs = specsText(item.needSpecs);
  if (!item.needBrand && !item.needModel && !specs && !item.needNote) return null;
  return (
    <View style={{ gap: 2 }}>
      <AppText variant="label" tone="muted">{say('materials.needTitle')}</AppText>
      {item.needBrand ? <AppText variant="caption">{say('materials.productBrand', { brand: item.needBrand })}</AppText> : null}
      {item.needModel ? <AppText variant="caption">{say('materials.productModel', { model: item.needModel })}</AppText> : null}
      {specs ? <AppText variant="caption">{specs}</AppText> : null}
      {item.needNote ? <AppText variant="caption">{item.needNote}</AppText> : null}
    </View>
  );
}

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
  // Tells the banners and the bell at once when something starts or stops waiting for his approval.
  const reportApproval = useApprovalChangeReporter();
  const [data, setData] = useState<CaseMaterials | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [options, setOptions] = useState<CustomerShopOption[]>([]);
  // The shop and the way of getting the material the customer picks in the approval panel (null: as the expert proposed).
  const [chosenShop, setChosenShop] = useState<string | null>(null);
  const [fulfilment, setFulfilment] = useState<MaterialFulfilment>('pickup');
  const [showShops, setShowShops] = useState(false);
  // "Something looks wrong" on a local purchase: the line that is open and what the customer wrote.
  const [flagFor, setFlagFor] = useState<string | null>(null);
  const [flagText, setFlagText] = useState('');

  const load = useCallback(async () => {
    const materials = await client.caseMaterials(caseId);
    setData(materials);
    setLoaded(true);
    const waiting = !!materials?.items.some((i) => i.status !== 'cancelled' && (i.approvalNeeded || i.proposalPending));
    reportApproval(waiting);
    // Shops around his home are only looked up while something waits for his approval.
    if (materials?.items.some((i) => i.proposalPending)) {
      setOptions(await client.materialOptions(caseId).catch(() => []));
    }
  }, [client, caseId, reportApproval]);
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

  async function approveLocal(item: MaterialItem) {
    setBusy(`${item.id}:true`);
    setError(null);
    try {
      await client.approveLocalMaterial(item.id, item.proposedTotalPaise ?? undefined);
      await load();
    } catch (e) {
      setError(say(getBookingErrorMessageKey(e)));
      await load().catch(() => undefined);
    } finally {
      setBusy(null);
    }
  }

  async function openReceipt(path: string) {
    setError(null);
    try {
      const url = await client.materialReceiptUrl(path);
      if (url) await Linking.openURL(url);
    } catch (e) {
      setError(say(getBookingErrorMessageKey(e)));
    }
  }

  async function sendFlag(itemId: string) {
    setBusy(`${itemId}:flag`);
    setError(null);
    try {
      await client.flagLocalPurchase(itemId, flagText.trim());
      setFlagFor(null);
      setFlagText('');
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

  const LocalBlock = ({ bought }: { bought: boolean }) => (
    <View style={{ gap: 2 }}>
      <AppText variant="bodyStrong" tone="danger">
        {say('materials.localLabel')}
      </AppText>
      {bought ? null : (
        <AppText variant="caption" tone="muted">
          {say('materials.localBody')}
        </AppText>
      )}
    </View>
  );
  const items = (data?.items ?? []).filter((i) => i.status !== 'cancelled');
  if (items.length === 0) return null;
  // Local-shop proposals are approved one by one; partner-shop proposals go through the shop approval panel.
  const proposals = items.filter((i) => i.proposalPending && i.source !== 'local');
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
      {data?.blockedByStaff ? (
        <AppText variant="caption" tone="danger">
          {say('materials.staffReview')}
        </AppText>
      ) : null}
      {proposals.length > 0 ? (
        <View style={{ gap: spacing.md, borderWidth: 2, borderColor: colors.primary, borderRadius: radius.md, padding: spacing.md }}>
          <AppText variant="heading" accessibilityRole="header">
            {say('materials.proposeTitle')}
          </AppText>
          <AppText tone="muted">{say('materials.proposeBody')}</AppText>
          {proposals.map((i) => {
            const optLine = selectedOption?.lines.find((l) => l.partId === i.partId) ?? null;
            const product: ProductInfo =
              optLine && selectedShop !== proposedShopId
                ? { name: optLine.productName, brand: optLine.brand, model: optLine.model, specs: optLine.specs, photo: optLine.photo, match: optLine.match }
                : {
                    name: i.productName,
                    brand: i.productBrand,
                    model: i.productModel,
                    specs: i.productSpecs,
                    photo: i.productPhoto,
                    match: optLine?.match ?? null,
                  };
            return (
              <View key={i.id} style={{ gap: spacing.xs }}>
                <View style={[styles.rowBetween, { gap: spacing.md }]}>
                  <AppText style={{ flex: 1 }}>
                    {getLocalizedText({ en: i.nameEn, hi: i.nameHi }, language)} × {i.qtyNeeded} {say(`proShop.units.${i.unit}`)}
                  </AppText>
                  {i.proposedUnitPricePaise != null ? <AppText variant="bodyStrong">{formatRupees(Math.round(i.proposedUnitPricePaise * i.qtyNeeded))}</AppText> : null}
                </View>
                <NeedBlock item={i} />
                <ProductBlock product={product} />
              </View>
            );
          })}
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
                      {o.lines.map((l) => (
                        <ProductBlock key={l.partId} product={{ name: l.productName, brand: l.brand, model: l.model, specs: l.specs, photo: l.photo, match: l.match }} />
                      ))}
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
        const localDetails = (item: MaterialItem) => {
          const purchased = ['issued', 'partially_consumed', 'consumed'].includes(item.status);
          return (
            <View style={{ gap: spacing.xs }}>
              {item.proposalPending ? (
                <View style={{ gap: spacing.xs }}>
                  {item.localShopName ? <AppText variant="bodyStrong">{say('materials.localShop', { name: item.localShopName })}</AppText> : null}
                  {item.localShopArea ? <AppText variant="caption" tone="muted">{item.localShopArea}</AppText> : null}
                  {item.proposedTotalPaise != null ? (
                    <AppText variant="caption" tone="muted">
                      {say('materials.localUpTo', { amount: formatRupees(item.proposedTotalPaise), qty: `${item.qtyNeeded} ${say(`proShop.units.${item.unit}`)}` })}
                    </AppText>
                  ) : null}
                  {item.estUnitPricePaise != null ? (
                    <AppText variant="caption" tone="muted">
                      {say('materials.localTypical', { amount: formatRupees(item.estUnitPricePaise) })}
                    </AppText>
                  ) : null}
                  <Button label={say('materials.localApprove')} loading={busy === `${item.id}:true`} disabled={busy !== null} onPress={() => void approveLocal(item)} />
                  <Button variant="secondary" label={say('materials.localDecline')} loading={busy === `${item.id}:false`} disabled={busy !== null} onPress={() => void decide(item.id, false)} />
                </View>
              ) : null}
              {item.status === 'approved_local' ? (
                <AppText variant="caption" tone="muted">
                  {say('materials.localWaiting')}
                </AppText>
              ) : null}
              {purchased || item.status === 'disputed' ? (
                <View style={{ gap: spacing.xs }}>
                  {item.receiptAmountPaise != null ? (
                    <AppText variant="caption" tone="muted">
                      {say('materials.localReceiptAmount', { amount: formatRupees(item.receiptAmountPaise) })}
                    </AppText>
                  ) : null}
                  {item.receiptPath ? (
                    <Button variant="secondary" label={say('materials.localViewReceipt')} onPress={() => void openReceipt(item.receiptPath as string)} />
                  ) : null}
                  {item.issuePricePaise != null ? (
                    <AppText variant="caption" tone="muted">
                      {say('materials.localCharged', { amount: formatRupees(item.issuePricePaise) })}
                    </AppText>
                  ) : null}
                  {item.status === 'disputed' ? (
                    <AppText variant="caption" tone="danger">
                      {say('materials.localFlagged')}
                    </AppText>
                  ) : flagFor === item.id ? (
                    <View style={{ gap: spacing.sm }}>
                      <TextField label={say('materials.localFlag')} helper={say('materials.localFlagHint')} value={flagText} onChangeText={setFlagText} multiline maxLength={500} />
                      <Button label={say('materials.localFlagSend')} loading={busy === `${item.id}:flag`} disabled={busy !== null || flagText.trim().length < 3} onPress={() => void sendFlag(item.id)} />
                    </View>
                  ) : (
                    <Pressable accessibilityRole="button" onPress={() => setFlagFor(item.id)} style={{ alignSelf: 'flex-start', paddingVertical: spacing.xs }}>
                      <AppText variant="label" tone="primary" style={{ textDecorationLine: 'underline' }}>
                        {say('materials.localFlag')}
                      </AppText>
                    </Pressable>
                  )}
                </View>
              ) : null}
            </View>
          );
        };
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
            {i.source === 'local' ? <LocalBlock bought={!!i.receiptPath} /> : null}
            <NeedBlock item={i} />
            {i.source === 'local' ? (
              i.localProduct || i.productBrand || i.productModel ? (
                <ProductBlock product={{ name: i.localProduct ?? i.productName, brand: i.productBrand, model: i.productModel, specs: i.productSpecs, photo: i.productPhoto }} />
              ) : null
            ) : (
              <ProductBlock product={{ name: i.productName, brand: i.productBrand, model: i.productModel, specs: i.productSpecs, photo: i.productPhoto }} />
            )}
            {i.blocked ? (
              <View style={{ gap: 2 }}>
                <AppText variant="bodyStrong" tone="danger">
                  {say('materials.blockedTitle')}
                </AppText>
                <AppText variant="caption" tone="muted">
                  {say('materials.declinedBanner')}
                </AppText>
              </View>
            ) : null}
            {i.source === 'local' ? localDetails(i) : null}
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
