import { useAuth, useBookingQuery } from '@fixzeo/api-client';
import { LANGUAGE_LABELS, LANGUAGES, useLanguage, useTranslation } from '@fixzeo/i18n';
import { formatIndianMobile, formatRupees } from '@fixzeo/shared';
import { AppText, Button, EmptyBookingsArt, useTheme } from '@fixzeo/ui';
import Constants from 'expo-constants';
import { useFocusEffect, useRouter } from 'expo-router';
import { Check, ChevronRight, LogOut, MapPin, Search, X } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BOOKABLE_TRADES, useBookingDraft, type BookableTrade } from '../Booking/BookingDraft';
import { translateHomeLabel, getLocalizedText } from '../Booking/BookingFormatters';
import { BookingCard, TradeIcon } from '../Booking/BookingComponents';
import { getServiceIcon } from '../Booking/ServiceIcons';
import { getBookingErrorMessageKey } from '../Errors/ErrorMessageKeys';

/** Page frame for a tab: safe area, padded scroll, big title. */
function TabPage({ title, children, header }: { title: string; children: React.ReactNode; header?: React.ReactNode }) {
  const { colors, spacing } = useTheme();
  return (
    <SafeAreaView edges={['top']} style={[styles.root, { backgroundColor: colors.background }]}>
      <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.lg, gap: spacing.md }}>
        <AppText variant="title" accessibilityRole="header">
          {title}
        </AppText>
        {header}
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing['3xl'], gap: spacing.lg }}
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

// ---------------------------------------------------------------------------
// Services tab: search plus every service, grouped by trade
// ---------------------------------------------------------------------------
export function ServicesTabScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { colors, spacing, radius } = useTheme();
  const { catalog, loading, startQuickFix, startWithService, startProblem } = useBookingDraft();
  const [query, setQuery] = useState('');

  const q = query.trim().toLowerCase();
  const groups = useMemo(
    () =>
      BOOKABLE_TRADES.map((trade) => ({
        trade,
        services: catalog.filter(
          (s) =>
            s.trade === trade &&
            s.jobType === 'quick_fix' &&
            (!q || s.name.en.toLowerCase().includes(q) || s.name.hi.includes(q) || t(`trades.${trade}`).toLowerCase().includes(q)),
        ),
      })).filter((g) => g.services.length > 0),
    [catalog, q, t],
  );

  const open = (trade: BookableTrade, serviceId?: string) => {
    if (serviceId) startWithService(trade, serviceId);
    else startQuickFix(trade);
    router.push({ pathname: '/book/[trade]', params: { trade } });
  };

  return (
    <TabPage
      title={t('servicesTab.title')}
      header={
        <View
          style={[
            styles.row,
            {
              gap: spacing.sm,
              paddingHorizontal: spacing.md,
              borderRadius: radius.pill,
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
            },
          ]}
        >
          <Search color={colors.textFaint} size={20} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t('servicesTab.search')}
            placeholderTextColor={colors.textFaint}
            accessibilityLabel={t('servicesTab.search')}
            style={[styles.search, { color: colors.text }]}
          />
          {query ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t('servicesTab.clearSearch')} onPress={() => setQuery('')} hitSlop={8}>
              <X color={colors.textFaint} size={18} />
            </Pressable>
          ) : null}
        </View>
      }
    >
      {loading ? <ActivityIndicator color={colors.primary} /> : null}
      {!loading && groups.length === 0 ? (
        <View style={{ gap: spacing.md, alignItems: 'center', marginTop: spacing.xl }}>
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
        </View>
      ) : null}
      {groups.map((g) => (
        <View
          key={g.trade}
          style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.lg }]}
        >
          <Pressable accessibilityRole="button" onPress={() => open(g.trade)} style={[styles.row, { gap: spacing.md, marginBottom: spacing.md }]}>
            <TradeIcon trade={g.trade} size={40} filled />
            <AppText variant="heading" style={{ flex: 1 }}>
              {t(`trades.${g.trade}`)}
            </AppText>
            <ChevronRight color={colors.textFaint} size={20} />
          </Pressable>
          <View style={[styles.grid, { rowGap: spacing.lg }]}>
            {g.services.map((s) => {
              const Icon = getServiceIcon(s.code, s.trade);
              const name = getLocalizedText(s.name, language);
              return (
                <Pressable
                  key={s.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${name}, ${formatRupees(s.pricePaise)}`}
                  onPress={() => open(g.trade, s.id)}
                  style={({ pressed }) => [styles.tile, { opacity: pressed ? 0.7 : 1 }]}
                >
                  <View style={[styles.box, { borderRadius: radius.md, backgroundColor: colors.primarySoft }]}>
                    <Icon color={colors.primary} size={24} />
                  </View>
                  <AppText variant="caption" align="center" numberOfLines={2} style={{ fontWeight: '500' }}>
                    {name}
                  </AppText>
                  <AppText variant="caption" tone="faint" align="center" style={{ fontSize: 11 }}>
                    {formatRupees(s.pricePaise)}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
    </TabPage>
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
        <View style={{ gap: spacing.lg }}>
          <AppText tone="muted" align="center">
            {t(getBookingErrorMessageKey(list.error))}
          </AppText>
          <Button variant="secondary" label={t('common.retry')} onPress={reload} />
        </View>
      ) : null}
      {list.data && list.data.length === 0 ? (
        <View style={{ gap: spacing.lg, alignItems: 'center', marginTop: spacing.xl }}>
          <EmptyBookingsArt width={160} />
          <AppText tone="muted" align="center">
            {t('bookings.empty')}
          </AppText>
          <Button label={t('bookings.emptyCta')} onPress={() => router.navigate('/services')} />
        </View>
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
  const name = account?.fullName ?? '';

  const card = [styles.card, { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.lg }];

  return (
    <TabPage title={t('account.title')}>
      <View style={[...card, styles.row, { gap: spacing.lg }]}>
        <View style={[styles.avatar, { backgroundColor: colors.primary, borderRadius: radius.pill }]}>
          <AppText variant="title" tone="onPrimary">
            {(name[0] ?? 'F').toUpperCase()}
          </AppText>
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="heading">{name}</AppText>
          {session ? <AppText tone="muted">{formatIndianMobile(session.phone)}</AppText> : null}
        </View>
      </View>

      <View style={[...card, { gap: spacing.md }]}>
        <AppText variant="label" tone="muted" style={styles.upper}>
          {t('account.language')}
        </AppText>
        <View style={[styles.row, { gap: spacing.sm }]}>
          {LANGUAGES.map((lang) => {
            const selected = lang === language;
            return (
              <Pressable
                key={lang}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => setLanguage(lang)}
                style={[
                  styles.langOption,
                  {
                    borderRadius: radius.md,
                    padding: spacing.md,
                    borderColor: selected ? colors.primary : colors.border,
                    backgroundColor: selected ? colors.primarySoft : colors.surface,
                  },
                ]}
              >
                <AppText variant="bodyStrong" tone={selected ? 'primary' : 'default'}>
                  {LANGUAGE_LABELS[lang]}
                </AppText>
                {selected ? <Check color={colors.primary} size={18} /> : null}
              </Pressable>
            );
          })}
        </View>
      </View>

      {homes.length ? (
        <View style={[...card, { gap: spacing.md }]}>
          <AppText variant="label" tone="muted" style={styles.upper}>
            {t('account.address')}
          </AppText>
          {homes.map((h) => (
            <View key={h.id} style={[styles.row, { gap: spacing.sm, alignItems: 'flex-start' }]}>
              <MapPin color={colors.primary} size={18} />
              <View style={{ flex: 1 }}>
                <AppText variant="bodyStrong">{translateHomeLabel(h.label, t)}</AppText>
                <AppText tone="muted">
                  {h.addressLine}
                  {h.landmark ? `, ${h.landmark}` : ''} – {h.pincode}
                </AppText>
              </View>
            </View>
          ))}
        </View>
      ) : null}

      <Button
        variant="secondary"
        label={t('home.signOut')}
        icon={<LogOut color={colors.primary} size={20} />}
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
      <AppText variant="caption" tone="faint" align="center">
        {t('account.version', { version: Constants.expoConfig?.version ?? '' })}
      </AppText>
    </TabPage>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  search: { flex: 1, minHeight: 46, fontSize: 16 },
  card: { borderWidth: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  tile: { width: '33.33%', alignItems: 'center', gap: 4, paddingHorizontal: 4 },
  box: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center' },
  langOption: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1.5, minHeight: 48 },
  upper: { textTransform: 'uppercase' },
});
