import { isBookingError, useBookingClient } from '@fixzeo/api-client';
import { useTranslation } from '@fixzeo/i18n';
import { formatSlotHours, getBookableSlotDays } from '@fixzeo/shared';
import { AppText, Button, useTheme } from '@fixzeo/ui';
import { SearchX } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ChoiceChip } from '../Components/ChoiceChip';
import { IconBadge, Panel } from '../Components/Surfaces';
import { getBookingErrorMessageKey } from '../Errors/ErrorMessageKeys';
import { formatRelativeDay } from './BookingFormatters';

/** Days offered when moving to a time slot. */
const DAYS_SHOWN = 7;

/**
 * An instant booking nobody accepted in time. The customer can look again (only if an expert is
 * free now), book the same job for a time slot, or cancel for free (the screen's cancel button).
 */
export function NoExpertCard({ caseId, onChanged }: { caseId: string; onChanged: () => void }) {
  const client = useBookingClient();
  const { t } = useTranslation();
  const { spacing, colors } = useTheme();
  const days = useMemo(() => getBookableSlotDays().filter((d) => d.slots.some((s) => s.available)).slice(0, DAYS_SHOWN), []);
  const [picking, setPicking] = useState(false);
  const [date, setDate] = useState(days[0]?.date ?? '');
  const [slot, setSlot] = useState<string | null>(null);
  const [busy, setBusy] = useState<'retry' | 'move' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const day = days.find((d) => d.date === date);

  async function retry() {
    setBusy('retry');
    setError(null);
    try {
      await client.retryNowSearch(caseId);
      onChanged();
    } catch (e) {
      // Nobody free right now: point to a time slot instead.
      if (isBookingError(e) && e.code === 'no_expert_nearby') setPicking(true);
      setError(t(getBookingErrorMessageKey(e)));
    } finally {
      setBusy(null);
    }
  }

  async function move() {
    if (!slot) return;
    setBusy('move');
    setError(null);
    try {
      await client.moveNowToSlot(caseId, slot);
      onChanged();
    } catch (e) {
      setError(t(getBookingErrorMessageKey(e)));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Panel>
      <View style={[styles.row, { gap: spacing.md, marginBottom: spacing.md }]}>
        <IconBadge icon={<SearchX color={colors.primary} size={18} />} size={36} />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="heading" accessibilityRole="header">
            {t('noExpert.title')}
          </AppText>
          <AppText variant="caption" tone="muted">
            {t('noExpert.body')}
          </AppText>
        </View>
      </View>

      {picking ? (
        <View style={{ gap: spacing.sm }}>
          <AppText variant="label" tone="muted">
            {t('noExpert.pickTime')}
          </AppText>
          <View style={styles.wrap} accessibilityRole="radiogroup">
            {days.map((d) => (
              <View key={d.date} style={{ marginRight: spacing.sm, marginBottom: spacing.sm }}>
                <ChoiceChip
                  label={formatRelativeDay(d.date, t)}
                  selected={d.date === date}
                  onPress={() => {
                    setDate(d.date);
                    setSlot(null);
                  }}
                />
              </View>
            ))}
          </View>
          <View style={styles.wrap} accessibilityRole="radiogroup">
            {(day?.slots ?? []).map((s) => (
              <View key={s.start} style={{ marginRight: spacing.sm, marginBottom: spacing.sm }}>
                <ChoiceChip label={formatSlotHours(s.startHour)} selected={slot === s.start} disabled={!s.available} onPress={() => setSlot(s.start)} />
              </View>
            ))}
          </View>
          <AppText variant="caption" tone="muted">
            {t('noExpert.samePrice')}
          </AppText>
        </View>
      ) : null}

      {error ? (
        <AppText variant="caption" tone="danger" align="center" accessibilityLiveRegion="polite" style={{ marginTop: spacing.sm }}>
          {error}
        </AppText>
      ) : null}

      <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
        {picking ? (
          <Button size="large" label={t('noExpert.bookSlot')} disabled={!slot || !!busy} loading={busy === 'move'} onPress={move} />
        ) : (
          <Button size="large" label={t('noExpert.pickTimeCta')} disabled={!!busy} onPress={() => setPicking(true)} />
        )}
        <Button variant="secondary" label={t('noExpert.retry')} disabled={!!busy} loading={busy === 'retry'} onPress={retry} />
        <AppText variant="caption" tone="muted" align="center">
          {t('noExpert.cancelHint')}
        </AppText>
      </View>
    </Panel>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
});
