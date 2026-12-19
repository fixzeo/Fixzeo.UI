import { useBookingClient, type Booking } from '@fixzeo/api-client';
import { getBookingErrorMessageKey } from '@fixzeo/app-shell';
import { useTranslation } from '@fixzeo/i18n';
import { formatRupees, MAX_PRIORITY_PAISE, PRIORITY_STEPS_PAISE } from '@fixzeo/shared';
import { AppText, Button, TextField, useTheme } from '@fixzeo/ui';
import { Pencil, Wallet } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

/**
 * "Add extra to get a faster expert", while an instant booking is still searching. The customer adds +Rs 10,
 * +Rs 20, +Rs 30 or an amount of their own on top of what is already added; the nearest free experts are alerted
 * again. All of it goes to the expert who accepts, and it is paid with the bill, only if an expert comes.
 */
export function PriorityCard({ booking, onAdded }: { booking: Booking; onAdded: () => void }) {
  const client = useBookingClient();
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const current = booking.priorityPaise;
  const room = MAX_PRIORITY_PAISE - current;
  // What the customer is adding now, in paise: from a chip or typed in.
  const [add, setAdd] = useState(0);
  const [custom, setCustom] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<number | null>(null);

  const typedPaise = Math.round(Number(typed.replace(/[^0-9]/g, '') || '0')) * 100;
  const chosen = custom ? typedPaise : add;
  const valid = chosen > 0 && chosen <= room;
  const price = booking.estimatePaise != null ? booking.estimatePaise + current + (valid ? chosen : 0) : null;

  async function confirm() {
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    try {
      await client.addPriority(booking.id, current + chosen);
      setDone(current + chosen);
      setAdd(0);
      setTyped('');
      setCustom(false);
      onAdded();
    } catch (e) {
      setError(t(getBookingErrorMessageKey(e)));
    } finally {
      setBusy(false);
    }
  }

  if (room <= 0 && done == null) return null;

  return (
    <View style={[styles.card, { gap: spacing.md, padding: spacing.lg, borderRadius: radius.xl, borderColor: colors.border, backgroundColor: colors.surface }]}>
      <AppText variant="heading" accessibilityRole="header">
        {t('priority.title')}
      </AppText>

      {done != null ? (
        <AppText variant="caption" tone="success" accessibilityLiveRegion="polite">
          {t('priority.added', { amount: formatRupees(done) })}
        </AppText>
      ) : null}

      {room > 0 ? (
        <>
          <View accessibilityRole="radiogroup" style={[styles.row, { gap: spacing.sm }]}>
            {PRIORITY_STEPS_PAISE.map((step) => {
              const selected = !custom && add === step;
              const disabled = step > room;
              return (
                <Pressable
                  key={step}
                  accessibilityRole="radio"
                  accessibilityState={{ selected, disabled }}
                  accessibilityLabel={t('priority.set', { amount: formatRupees(step) })}
                  disabled={disabled}
                  onPress={() => {
                    setCustom(false);
                    setAdd(selected ? 0 : step);
                  }}
                  style={[
                    styles.chip,
                    {
                      borderRadius: radius.md,
                      borderColor: selected ? colors.primary : colors.border,
                      backgroundColor: selected ? colors.primarySoft : colors.surface,
                      opacity: disabled ? 0.4 : 1,
                    },
                  ]}
                >
                  <AppText variant={selected ? 'bodyStrong' : 'body'} tone={selected ? 'primary' : 'default'}>
                    {`+${formatRupees(step)}`}
                  </AppText>
                </Pressable>
              );
            })}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('priority.other')}
              onPress={() => {
                setCustom((c) => !c);
                setAdd(0);
              }}
              style={[
                styles.pencil,
                { borderRadius: radius.md, borderColor: custom ? colors.primary : colors.border, backgroundColor: custom ? colors.primarySoft : colors.surface },
              ]}
            >
              <Pencil color={custom ? colors.primary : colors.textMuted} size={18} />
            </Pressable>
          </View>

          {custom ? (
            <TextField
              label={t('priority.other')}
              helper={t('priority.otherHint', { max: formatRupees(room) })}
              keyboardType="number-pad"
              value={typed}
              onChangeText={setTyped}
              maxLength={3}
              error={typed !== '' && !valid ? t('priority.otherHint', { max: formatRupees(room) }) : null}
            />
          ) : null}
        </>
      ) : null}

      <View style={[styles.row, { gap: spacing.sm }]}>
        <Wallet color={colors.textMuted} size={16} />
        <AppText variant="caption" style={{ flex: 1 }}>
          {price != null ? `${t('priority.current')}: ${formatRupees(price)}` : `${t('priority.fee')}: ${formatRupees(current + (valid ? chosen : 0))}`}
        </AppText>
      </View>
      <AppText variant="caption" tone="muted">
        {t('priority.note')}
      </AppText>
      {error ? (
        <AppText variant="caption" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}
      {room > 0 ? <Button variant="warm" label={t('priority.confirm')} disabled={!valid} loading={busy} onPress={confirm} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  chip: { flex: 1, minHeight: 48, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  pencil: { width: 48, minHeight: 48, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
});
