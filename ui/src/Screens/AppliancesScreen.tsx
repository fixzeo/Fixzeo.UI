import { useBookingClient, type ApplianceType } from '@fixzeo/api-client';
import { getLocalizedText, TopBar, useBookingDraft } from '@fixzeo/app-shell';
import { useLanguage, useTranslation } from '@fixzeo/i18n';
import { formatRupees } from '@fixzeo/shared';
import { AppText, Button, Screen, TextField, useTheme } from '@fixzeo/ui';
import { useRouter } from 'expo-router';
import { Plus, WashingMachine, X } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { PageHeader, Panel, SectionTitle } from '../Components/Surfaces';

/** The inspection visit fee (waived when the customer goes ahead with the repair). */
const VISIT_FEE_PAISE = 9900;
const MAX_APPLIANCES = 5;

/**
 * Book one or more home appliances for a visit: pick each appliance, say its brand, age and the problem.
 * An expert from a partner repair shop that fixes all of them is sent; the server decides who is eligible.
 */
export function AppliancesScreen() {
  const router = useRouter();
  const client = useBookingClient();
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { colors, spacing, radius } = useTheme();
  const { draft, startAppliances, setAppliances } = useBookingDraft();
  const [types, setTypes] = useState<ApplianceType[] | null>(null);
  // Appliances with an expert who can repair them now; null until known (then everything is allowed).
  const [covered, setCovered] = useState<string[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [adding, setAdding] = useState(true);
  const [type, setType] = useState<string | null>(null);
  const [brand, setBrand] = useState('');
  const [age, setAge] = useState('');
  const [problem, setProblem] = useState('');

  useEffect(() => {
    startAppliances();
  }, [startAppliances]);

  const load = useCallback(() => {
    setLoadFailed(false);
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

  const list = draft.mode === 'problem' && draft.trade === 'appliances' ? draft.appliances : [];
  const nameOf = (code: string) => {
    const found = types?.find((x) => x.code === code);
    return found ? getLocalizedText(found.name, language) : code;
  };
  const taken = new Set(list.map((a) => a.type));
  const ageNumber = age.trim() === '' ? null : Number(age);
  const ageOk = ageNumber === null || (Number.isInteger(ageNumber) && ageNumber >= 0 && ageNumber <= 40);
  const canSave = !!type && problem.trim().length >= 3 && ageOk;
  const showForm = (adding || list.length === 0) && list.length < MAX_APPLIANCES;
  const someNotCovered = !!covered && !!types && types.some((x) => !covered.includes(x.code));

  function save() {
    if (!type || !canSave) return;
    setAppliances([...list, { type, brand: brand.trim() || null, ageYears: ageNumber, problem: problem.trim() }]);
    setType(null);
    setBrand('');
    setAge('');
    setProblem('');
    setAdding(false);
  }

  return (
    <Screen
      footer={
        <View style={{ gap: spacing.sm }}>
          {list.length === 0 ? (
            <AppText variant="caption" tone="muted" align="center" accessibilityLiveRegion="polite">
              {t('appliances.needOne')}
            </AppText>
          ) : null}
          <Button variant="warm" size="large" label={t('appliances.cta')} disabled={list.length === 0} onPress={() => router.push('/book/slot')} />
        </View>
      }
    >
      <TopBar back />
      <PageHeader icon={<WashingMachine color={colors.primary} size={24} />} title={t('appliances.title')} subtitle={t('appliances.subtitle')} />

      {list.length ? (
        <>
          <SectionTitle>{t('appliances.yourList')}</SectionTitle>
          <View style={{ gap: spacing.sm }}>
            {list.map((a) => (
              <Panel key={a.type}>
                <View style={[styles.row, { gap: spacing.md, alignItems: 'flex-start' }]}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText variant="bodyStrong">
                      {[nameOf(a.type), a.brand, a.ageYears != null ? t('appliances.years', { count: a.ageYears }) : null].filter(Boolean).join(' · ')}
                    </AppText>
                    <AppText tone="muted">{a.problem}</AppText>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('appliances.remove', { name: nameOf(a.type) })}
                    onPress={() => setAppliances(list.filter((x) => x.type !== a.type))}
                    hitSlop={12}
                    style={{ padding: 4 }}
                  >
                    <X color={colors.textMuted} size={20} />
                  </Pressable>
                </View>
              </Panel>
            ))}
          </View>
        </>
      ) : null}

      {showForm ? (
        <>
          <SectionTitle>{t('appliances.pickType')}</SectionTitle>
          {!types ? (
            loadFailed ? (
              <Button variant="secondary" label={t('common.retry')} onPress={load} />
            ) : (
              <ActivityIndicator color={colors.primary} />
            )
          ) : (
            <View accessibilityRole="radiogroup" style={[styles.wrap, { gap: spacing.sm }]}>
              {types
                .filter((x) => !taken.has(x.code))
                .map((x) => {
                  const on = type === x.code;
                  const open = !covered || covered.includes(x.code);
                  return (
                    <Pressable
                      key={x.code}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: on, disabled: !open }}
                      disabled={!open}
                      onPress={() => setType(x.code)}
                      style={({ pressed }) => [
                        styles.chip,
                        {
                          borderRadius: radius.pill,
                          paddingHorizontal: spacing.lg,
                          opacity: open ? 1 : 0.5,
                          borderColor: on ? colors.primary : colors.border,
                          backgroundColor: on ? colors.primary : pressed ? colors.primarySoft : colors.surface,
                        },
                      ]}
                    >
                      <AppText variant="label" style={{ color: on ? colors.onPrimary : colors.text }}>
                        {getLocalizedText(x.name, language)}
                      </AppText>
                      {!open ? (
                        <AppText variant="caption" tone="muted">
                          {t('appliances.noExpert')}
                        </AppText>
                      ) : null}
                    </Pressable>
                  );
                })}
            </View>
          )}
          {someNotCovered ? (
            <AppText variant="caption" tone="muted" style={{ marginTop: spacing.sm }}>
              {t('appliances.noExpertBody')}
            </AppText>
          ) : null}

          {type ? (
            <Panel style={{ marginTop: spacing.lg }}>
              <View style={{ gap: spacing.md }}>
                <TextField label={t('appliances.brand')} value={brand} onChangeText={setBrand} maxLength={40} />
                <TextField
                  label={t('appliances.age')}
                  value={age}
                  onChangeText={(v) => setAge(v.replace(/[^0-9]/g, '').slice(0, 2))}
                  keyboardType="number-pad"
                />
                <TextField
                  label={t('appliances.problem')}
                  placeholder={t('appliances.problemHint')}
                  value={problem}
                  onChangeText={setProblem}
                  multiline
                  maxLength={300}
                  textAlignVertical="top"
                />
                <Button variant="secondary" label={t('appliances.save')} disabled={!canSave} onPress={save} />
              </View>
            </Panel>
          ) : null}
        </>
      ) : list.length >= MAX_APPLIANCES ? (
        <AppText variant="caption" tone="muted" style={{ marginTop: spacing.md }}>
          {t('appliances.limit')}
        </AppText>
      ) : (
        <Pressable
          accessibilityRole="button"
          onPress={() => setAdding(true)}
          style={[styles.row, { gap: spacing.sm, marginTop: spacing.lg, padding: spacing.md }]}
        >
          <Plus color={colors.primary} size={20} />
          <AppText variant="bodyStrong" tone="primary">
            {t('appliances.add')}
          </AppText>
        </Pressable>
      )}

      <SectionTitle>{t('appliances.howTitle')}</SectionTitle>
      <View style={{ gap: spacing.sm }}>
        <AppText tone="muted">{t('appliances.how1')}</AppText>
        <AppText tone="muted">{t('appliances.how2', { fee: formatRupees(VISIT_FEE_PAISE) })}</AppText>
        <AppText tone="muted">{t('appliances.how3')}</AppText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  chip: { borderWidth: 1, minHeight: 44, justifyContent: 'center', alignItems: 'center', gap: 2, paddingVertical: 6 },
});
