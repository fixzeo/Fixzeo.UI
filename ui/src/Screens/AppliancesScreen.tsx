import { useBookingClient, type ApplianceType } from '@fixzeo/api-client';
import { getLocalizedText, useBookingDraft } from '@fixzeo/app-shell';
import { useLanguage, useTranslation } from '@fixzeo/i18n';
import { AppText, Button, Screen, type ServiceArtKind, useTheme } from '@fixzeo/ui';
import { useRouter } from 'expo-router';
import { formatRupees } from '@fixzeo/shared';
import { Check, ChevronRight, Stethoscope } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { ServiceRow } from '../Components/ServiceRow';
import { TradeHero } from '../Components/TradeHero';

/** The drawing for each appliance until real photos are added; anything not listed uses the generic appliance drawing. */
const APPLIANCE_ART: Record<string, ServiceArtKind> = {
  washing_machine: 'washer',
  ro: 'ro',
  geyser: 'geyser',
  water_pump: 'pump',
  tv: 'tv',
  stabiliser: 'inverter',
};

const MAX_APPLIANCES = 5;

/**
 * Book appliance repairs like any other trade: pick the problem from the list, one per appliance. An expert from a
 * partner repair shop that fixes all the chosen appliances is sent; the server decides who is eligible.
 */
export function AppliancesScreen() {
  const router = useRouter();
  const client = useBookingClient();
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { colors, spacing, radius } = useTheme();
  const { draft, catalog, startAppliances, startProblem, setAppliances } = useBookingDraft();
  const [types, setTypes] = useState<ApplianceType[] | null>(null);
  // Appliances with an expert who can repair them now; null until known (then everything is allowed).
  const [covered, setCovered] = useState<string[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    startAppliances();
  }, [startAppliances]);

  const load = useCallback(() => {
    client
      .applianceTypes()
      .then(setTypes)
      .catch(() => setLoadFailed(true));
    client
      .applianceCoverage()
      .then(setCovered)
      .catch(() => setCovered(null));
  }, [client]);
  useEffect(load, [load]);
  // Retry clears the error first; the first load starts with it already false, so the effect sets no state itself.
  const retry = () => {
    setLoadFailed(false);
    load();
  };

  const list = draft.mode === 'problem' && draft.trade === 'appliances' ? draft.appliances : [];
  const faultsOf = (code: string) => catalog.filter((x) => x.trade === 'appliances' && x.applianceType === code);
  const diagnosis = catalog.find((x) => x.trade === 'appliances' && x.jobType === 'diagnose_and_fix');
  // Not sure which service? Describe the problem instead and an expert comes to check it.
  const describe = () => {
    startProblem('appliances');
    router.push('/book/problem');
  };
  const limitReached = list.length >= MAX_APPLIANCES;
  const shown = types ? types.filter((x) => faultsOf(x.code).length > 0) : [];

  // One problem per appliance: picking another replaces it, picking the same one takes it off the list.
  function toggle(type: string, fault: string) {
    const current = list.find((a) => a.type === type);
    if (current?.fault === fault) {
      setAppliances(list.filter((a) => a.type !== type));
      return;
    }
    if (!current && limitReached) return;
    const next = { type, brand: null, ageYears: null, fault, problem: '' };
    setAppliances(current ? list.map((a) => (a.type === type ? next : a)) : [...list, next]);
  }

  return (
    <Screen
      hero={<TradeHero trade="appliances" fromPrice={null} />}
      footer={
        <View style={{ gap: spacing.sm }}>
          {list.length === 0 ? (
            <AppText variant="caption" tone="muted" align="center" accessibilityLiveRegion="polite">
              {t('appliances.needOne')}
            </AppText>
          ) : limitReached ? (
            <AppText variant="caption" tone="muted" align="center">
              {t('appliances.limit')}
            </AppText>
          ) : null}
          <Button variant="warm" size="large" label={t('appliances.cta')} disabled={list.length === 0} onPress={() => router.push('/book/review')} />
        </View>
      }
    >
      {!types ? (
        loadFailed ? (
          <Button variant="secondary" label={t('common.retry')} onPress={retry} />
        ) : (
          <ActivityIndicator color={colors.primary} />
        )
      ) : (
        <View style={{ gap: spacing.md }}>
          {shown.map((x) => {
            const open = !covered || covered.includes(x.code);
            const chosen = list.find((a) => a.type === x.code)?.fault;
            return (
              <View key={x.code} style={{ gap: spacing.md }}>
                {faultsOf(x.code).map((f) => {
                  const on = chosen === f.code;
                  const name = getLocalizedText(f.name, language);
                  return (
                    <ServiceRow
                      key={f.code}
                      trade="appliances"
                      code={f.code}
                      artKind={APPLIANCE_ART[x.code] ?? 'appliances'}
                      name={name}
                      unit={open ? t('appliances.startingPrice') : t('appliances.noExpert')}
                      pricePaise={f.pricePaise}
                      selected={on}
                      action={
                        open ? (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityState={{ selected: on }}
                            accessibilityLabel={`${on ? t('appliances.added') : t('book.services.add')}: ${name}`}
                            disabled={!on && limitReached}
                            onPress={() => toggle(x.code, f.code)}
                            style={[styles.add, { backgroundColor: on ? colors.primarySoft : colors.primary, borderColor: colors.primary, opacity: !on && limitReached ? 0.5 : 1 }]}
                          >
                            {on ? <Check color={colors.primary} size={16} /> : null}
                            <AppText variant="label" style={{ color: on ? colors.primaryText : colors.onPrimary }}>
                              {on ? t('appliances.added') : t('book.services.add')}
                            </AppText>
                          </Pressable>
                        ) : null
                      }
                    />
                  );
                })}
              </View>
            );
          })}
        </View>
      )}

      {types ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('book.services.inspectionTitle')}
          onPress={describe}
          style={({ pressed }) => [
            styles.card,
            { gap: spacing.md, marginTop: spacing.xl, padding: spacing.lg, borderRadius: radius.xl, backgroundColor: colors.ink, opacity: pressed ? 0.9 : 1 },
          ]}
        >
          <View style={[styles.icon, { borderRadius: radius.md, backgroundColor: colors.overlay }]}>
            <Stethoscope color={colors.onInk} size={20} />
          </View>
          <View style={{ flex: 1, gap: spacing.xs }}>
            <AppText variant="bodyStrong" accessibilityRole="header" style={{ color: colors.onInk }}>
              {t('book.services.inspectionTitle')}
            </AppText>
            <AppText variant="caption" style={{ color: colors.onInkMuted }}>
              {diagnosis ? t('book.services.inspectionBody', { fee: formatRupees(diagnosis.pricePaise) }) : t('book.services.inspectionBodyFree')}
            </AppText>
          </View>
          <ChevronRight color={colors.onInk} size={20} />
        </Pressable>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center' },
  icon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  add: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 44, minWidth: 84, paddingHorizontal: 16, borderRadius: 12, borderWidth: 1 },
});
