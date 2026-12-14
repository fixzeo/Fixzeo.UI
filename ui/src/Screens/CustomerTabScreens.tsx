import { useAuth, useBookingQuery } from '@fixzeo/api-client';
import {
  type BookableTrade,
  BookingCard,
  getBookingErrorMessageKey,
  getLocalizedText,
  TradeIcon,
  translateHomeLabel,
  useBookingDraft,
} from '@fixzeo/app-shell';
import { LANGUAGE_LABELS, LANGUAGES, useLanguage, useTranslation } from '@fixzeo/i18n';
import { formatIndianMobile, formatRupees } from '@fixzeo/shared';
import { AppText, Button, EmptyBookingsArt, NEUTRAL_ART_CARD, ServiceArt, useTheme } from '@fixzeo/ui';
import Constants from 'expo-constants';
import { useFocusEffect, useRouter } from 'expo-router';
import { Check, ChevronRight, Languages, LogOut, MapPin, Plus, Search, X } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, type TextStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getServiceArt } from '../Booking/ServiceIcons';
import { IconBadge, Panel } from '../Components/Surfaces';

/** Page frame for a tab: white page, safe area, padded scroll, big title. */
function TabPage({ title, children, header }: { title: string; children: React.ReactNode; header?: React.ReactNode }) {
  const { colors, spacing } = useTheme();
  return (
    <SafeAreaView edges={['top']} style={[styles.root, { backgroundColor: colors.surface }]}>
      <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.sm, gap: spacing.lg }}>
        <AppText variant="title" accessibilityRole="header">
          {title}
        </AppText>
        {header}
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing['3xl'] * 2, gap: spacing.lg }}
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

/** Small muted card heading with an icon in a soft circle. */
function CardLabel({ icon, label }: { icon: React.ReactNode; label: string }) {
  const { spacing } = useTheme();
  return (
    <View style={[styles.row, { gap: spacing.sm }]}>
      <IconBadge icon={icon} size={30} />
      <AppText variant="label" tone="muted">
        {label}
      </AppText>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Services tab: search plus every service, grouped by trade
// ---------------------------------------------------------------------------
export function ServicesTabScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { colors, spacing, radius, typography, shadows } = useTheme();
  const { catalog, trades, loading, error, reload, startQuickFix, startWithService, startProblem } = useBookingDraft();
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const [filter, setFilter] = useState<BookableTrade | 'all'>('all');

  const q = query.trim().toLowerCase();
  const groups = useMemo(
    () =>
      trades.map((trade) => ({
        trade,
        services: catalog.filter(
          (s) =>
            s.trade === trade &&
            s.jobType === 'quick_fix' &&
            (!q || s.name.en.toLowerCase().includes(q) || s.name.hi.includes(q) || t(`trades.${trade}`).toLowerCase().includes(q)),
        ),
      })).filter((g) => g.services.length > 0),
    [catalog, trades, q, t],
  );

  const open = (trade: BookableTrade, serviceId?: string) => {
    if (serviceId) startWithService(trade, serviceId);
    else startQuickFix(trade);
    router.push({ pathname: '/book/[trade]', params: { trade } });
  };

  const shown = filter === 'all' ? groups : groups.filter((g) => g.trade === filter);

  return (
    <TabPage
      title={t('servicesTab.title')}
      header={
        <View style={{ gap: spacing.md }}>
          <View
            style={[
              styles.row,
              {
                gap: spacing.sm,
                paddingHorizontal: spacing.lg,
                borderRadius: radius.pill,
                borderWidth: 1.5,
                borderColor: focused ? colors.primary : colors.border,
                backgroundColor: colors.surface,
                boxShadow: focused ? `0px 0px 0px 4px ${colors.primarySoft}` : shadows.card,
              },
            ]}
          >
            <Search color={focused ? colors.primary : colors.textFaint} size={20} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              placeholder={t('servicesTab.search')}
              placeholderTextColor={colors.textFaint}
              accessibilityLabel={t('servicesTab.search')}
              style={[styles.search, NO_WEB_OUTLINE, { color: colors.text, fontFamily: typography.body.fontFamily }]}
            />
            {query ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('servicesTab.clearSearch')}
                onPress={() => setQuery('')}
                hitSlop={8}
                style={[styles.clear, { backgroundColor: colors.surfaceRaised }]}
              >
                <X color={colors.textMuted} size={16} />
              </Pressable>
            ) : null}
          </View>

          {/* Trade filter: narrows the list below to one trade */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ flexGrow: 0, marginHorizontal: -spacing.lg }}
            contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg }}
          >
            {(['all', ...trades] as const).map((key) => {
              const active = filter === key;
              return (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => setFilter(key)}
                  style={({ pressed }) => [
                    styles.row,
                    styles.chip,
                    {
                      gap: spacing.xs,
                      borderRadius: radius.pill,
                      borderColor: active ? colors.primary : colors.border,
                      backgroundColor: active ? colors.primary : pressed ? colors.primarySoft : colors.surface,
                    },
                  ]}
                >
                  {key === 'all' ? null : <ServiceArt kind={key} size={22} />}
                  <AppText variant="label" style={{ color: active ? colors.onPrimary : colors.text, fontSize: 14, lineHeight: 18 }}>
                    {key === 'all' ? t('servicesTab.all') : t(`trades.${key}`)}
                  </AppText>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      }
    >
      {loading ? <ActivityIndicator color={colors.primary} /> : null}
      {/* The price list didn't load: say so, rather than "no results". */}
      {!loading && error && catalog.length === 0 ? (
        <Panel style={{ gap: spacing.lg, alignItems: 'center', paddingVertical: spacing['2xl'] }}>
          <AppText tone="muted" align="center" accessibilityLiveRegion="polite">
            {t(getBookingErrorMessageKey(error))}
          </AppText>
          <Button variant="secondary" label={t('common.retry')} onPress={reload} />
        </Panel>
      ) : null}
      {!loading && !(error && catalog.length === 0) && shown.length === 0 ? (
        <Panel style={{ gap: spacing.lg, alignItems: 'center', paddingVertical: spacing['2xl'] }}>
          <IconBadge icon={<Search color={colors.primary} size={24} />} size={56} />
          <AppText tone="muted" align="center">
            {t('servicesTab.noResults')}
          </AppText>
          <Button
            variant="secondary"
            label={t('home.problemCta')}
            onPress={() => {
              startProblem(null);
              router.push('/book/problem');
            }}
          />
        </Panel>
      ) : null}
      {shown.map((g) => {
        const pairs: (typeof g.services)[] = [];
        for (let i = 0; i < g.services.length; i += 2) pairs.push(g.services.slice(i, i + 2));
        return (
          <View key={g.trade} style={{ gap: spacing.md }}>
            <View style={[styles.row, { gap: spacing.md }]}>
              <TradeIcon trade={g.trade} size={40} />
              <View style={{ flex: 1 }}>
                <AppText variant="heading" accessibilityRole="header">
                  {t(`trades.${g.trade}`)}
                </AppText>
                <AppText variant="caption" tone="muted">
                  {t('book.services.count', { count: g.services.length })}
                </AppText>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${t('home.seeAll')}: ${t(`trades.${g.trade}`)}`}
                onPress={() => open(g.trade)}
                hitSlop={14}
                style={({ pressed }) => [styles.row, { gap: 2, opacity: pressed ? 0.6 : 1 }]}
              >
                <AppText variant="label" tone="primary">
                  {t('home.seeAll')}
                </AppText>
                <ChevronRight color={colors.primaryText} size={16} />
              </Pressable>
            </View>
            {pairs.map((pair) => (
              <View key={pair[0]!.id} style={[styles.row, { gap: spacing.md, alignItems: 'stretch' }]}>
                {pair.map((svc) => (
                  <ServiceCard
                    key={svc.id}
                    trade={g.trade}
                    code={svc.code}
                    name={getLocalizedText(svc.name, language)}
                    price={svc.pricePaise}
                    onPress={() => open(g.trade, svc.id)}
                  />
                ))}
                {pair.length === 1 ? <View style={{ flex: 1 }} /> : null}
              </View>
            ))}
          </View>
        );
      })}
    </TabPage>
  );
}

/** A service as a picture card: the illustration on a grey card, then name, price and a "+". */
function ServiceCard({ trade, code, name, price, onPress }: { trade: BookableTrade; code: string; name: string; price: number; onPress: () => void }) {
  const { colors, spacing, radius, shadows } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${formatRupees(price)}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        { borderRadius: radius.xl, backgroundColor: colors.surface, boxShadow: shadows.card, transform: [{ scale: pressed ? 0.98 : 1 }] },
      ]}
    >
      <View style={[styles.cardArt, { backgroundColor: NEUTRAL_ART_CARD.bg }]}>
        <ServiceArt kind={getServiceArt(code, trade)} size={104} neutral />
      </View>
      <View style={{ flex: 1, padding: spacing.md, gap: spacing.sm, justifyContent: 'space-between' }}>
        <AppText variant="bodyStrong" numberOfLines={2} style={{ fontSize: 15, lineHeight: 20 }}>
          {name}
        </AppText>
        <View style={[styles.row, { justifyContent: 'space-between' }]}>
          <AppText variant="number" style={{ fontSize: 16, lineHeight: 22 }}>
            {formatRupees(price)}
          </AppText>
          <View style={[styles.plus, { backgroundColor: colors.primarySoft }]}>
            <Plus color={colors.primaryText} size={16} strokeWidth={2.5} />
          </View>
        </View>
      </View>
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Bookings tab
// ---------------------------------------------------------------------------
export function BookingsTabScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const list = useBookingQuery((c) => c.listBookings(), []);
  const reload = list.reload;
  useFocusEffect(useCallback(() => reload(), [reload]));

  return (
    <TabPage title={t('bookings.title')}>
      {list.loading && !list.data ? <ActivityIndicator color={colors.primary} /> : null}
      {list.error && !list.data ? (
        <Panel style={{ gap: spacing.lg }}>
          <AppText tone="muted" align="center">
            {t(getBookingErrorMessageKey(list.error))}
          </AppText>
          <Button variant="secondary" label={t('common.retry')} onPress={reload} />
        </Panel>
      ) : null}
      {list.data && list.data.length === 0 ? (
        <Panel style={{ gap: spacing.lg, alignItems: 'center', paddingVertical: spacing['2xl'] }}>
          <EmptyBookingsArt width={160} />
          <AppText tone="muted" align="center">
            {t('bookings.empty')}
          </AppText>
          <Button label={t('bookings.emptyCta')} onPress={() => router.navigate('/services')} />
        </Panel>
      ) : null}
      {list.data?.map((b) => (
        <BookingCard key={b.id} booking={b} onPress={() => router.push({ pathname: '/bookings/[id]', params: { id: b.id } })} />
      ))}
    </TabPage>
  );
}

// ---------------------------------------------------------------------------
// Account tab: profile, language, address, sign out
// ---------------------------------------------------------------------------
export function AccountTabScreen() {
  const { session, account, signOut } = useAuth();
  const { t } = useTranslation();
  const { language, setLanguage } = useLanguage();
  const { colors, spacing, radius } = useTheme();
  const { homes } = useBookingDraft();
  const [busy, setBusy] = useState(false);
  const [askSignOut, setAskSignOut] = useState(false);
  const name = account?.fullName ?? '';

  return (
    <TabPage title={t('account.title')}>
      {/* Profile */}
      <View style={[styles.row, { gap: spacing.lg, backgroundColor: colors.ink, borderRadius: radius.xl, padding: spacing.xl }]}>
        <View style={[styles.avatar, { backgroundColor: colors.surfaceRaised }]}>
          <AppText variant="title" tone="primary">
            {(name[0] ?? 'F').toUpperCase()}
          </AppText>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="heading" style={{ color: colors.onInk }}>
            {name}
          </AppText>
          {session ? (
            <AppText style={{ color: colors.onInkMuted, fontVariant: ['tabular-nums'] }}>{formatIndianMobile(session.phone)}</AppText>
          ) : null}
        </View>
      </View>

      {/* Language */}
      <Panel style={{ gap: spacing.md }}>
        <CardLabel icon={<Languages color={colors.primary} size={16} />} label={t('account.language')} />
        <View accessibilityRole="radiogroup" style={[styles.row, { gap: spacing.sm }]}>
          {LANGUAGES.map((lang) => {
            const selected = lang === language;
            return (
              <Pressable
                key={lang}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => setLanguage(lang)}
                style={({ pressed }) => [
                  styles.langOption,
                  {
                    borderRadius: radius.md,
                    paddingHorizontal: spacing.sm,
                    gap: spacing.xs,
                    borderWidth: 1.5,
                    borderColor: selected ? colors.primary : colors.border,
                    backgroundColor: selected ? colors.primary : pressed ? colors.primarySoft : colors.surface,
                  },
                ]}
              >
                <AppText variant="bodyStrong" tone={selected ? 'onPrimary' : 'default'}>
                  {LANGUAGE_LABELS[lang]}
                </AppText>
                {selected ? <Check color={colors.onPrimary} size={16} /> : null}
              </Pressable>
            );
          })}
        </View>
      </Panel>

      {/* Saved addresses */}
      {homes.length ? (
        <Panel style={{ gap: spacing.md }}>
          <CardLabel icon={<MapPin color={colors.primary} size={16} />} label={t('account.address')} />
          {homes.map((h, i) => (
            <View
              key={h.id}
              style={{ gap: 2, paddingTop: i ? spacing.md : 0, borderTopWidth: i ? 1 : 0, borderColor: colors.border }}
            >
              <AppText variant="bodyStrong">{translateHomeLabel(h.label, t)}</AppText>
              <AppText tone="muted">
                {h.addressLine}
                {h.landmark ? `, ${h.landmark}` : ''} – {h.pincode}
              </AppText>
            </View>
          ))}
        </Panel>
      ) : null}

      {/* Sign out asks once first, as in the pro app. */}
      {askSignOut ? (
        <View style={[styles.row, { gap: spacing.sm }]}>
          <View style={{ flex: 1 }}>
            <Button variant="secondary" label={t('common.cancel')} disabled={busy} onPress={() => setAskSignOut(false)} />
          </View>
          <View style={{ flex: 1 }}>
            <Button
              variant="danger"
              label={t('home.signOut')}
              icon={<LogOut color={colors.onPrimary} size={20} />}
              loading={busy}
              onPress={async () => {
                setBusy(true);
                try {
                  await signOut();
                } finally {
                  setBusy(false);
                }
              }}
            />
          </View>
        </View>
      ) : (
        <Button variant="secondary" label={t('home.signOut')} icon={<LogOut color={colors.primary} size={20} />} onPress={() => setAskSignOut(true)} />
      )}
      <AppText variant="caption" tone="faint" align="center">
        {t('account.version', { version: Constants.expoConfig?.version ?? '' })}
      </AppText>
    </TabPage>
  );
}

// The pill around the search field already shows focus; drop the browser's own ring on web
// (React Native's style types have no 'none', which react-native-web passes through).
const NO_WEB_OUTLINE = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as unknown as TextStyle) : null;

const styles = StyleSheet.create({
  root: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  // The pill around the field already shows focus: no second browser outline on web.
  search: { flex: 1, minHeight: 50, fontSize: 16 },
  chip: { minHeight: 44, paddingHorizontal: 14, borderWidth: 1 },
  card: { flex: 1, overflow: 'hidden' },
  cardArt: { height: 108, alignItems: 'center', justifyContent: 'center' },
  plus: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  clear: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  langOption: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 48 },
});
