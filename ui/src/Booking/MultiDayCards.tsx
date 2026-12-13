import { useBookingClient, type LiveStatus } from '@fixzeo/api-client';
import { useTranslation } from '@fixzeo/i18n';
import { AppText, Button, useTheme } from '@fixzeo/ui';
import { CalendarClock, TriangleAlert } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { IconBadge, Panel } from '../Components/Surfaces';
import { getBookingErrorMessageKey } from '../Errors/ErrorMessageKeys';
import { formatSlotTime } from './BookingFormatters';

/** The expert asks for another day: what is done, what is left, when they would come back. */
export function ExtensionRequestCard({ live, onAnswered }: { live: LiveStatus; onAnswered: (approved: boolean) => void }) {
  const client = useBookingClient();
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const [busy, setBusy] = useState<'approve' | 'decline' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ext = live.extension;
  if (!ext) return null;

  async function respond(approve: boolean) {
    if (!ext) return;
    setBusy(approve ? 'approve' : 'decline');
    setError(null);
    try {
      await client.respondExtension(ext.id, approve);
      onAnswered(approve);
    } catch (e) {
      setError(t(getBookingErrorMessageKey(e)));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Panel style={{ borderWidth: 2, borderColor: colors.primary }}>
      <View style={[styles.row, { gap: spacing.md, marginBottom: spacing.md }]}>
        <IconBadge icon={<CalendarClock color={colors.primary} size={18} />} size={36} />
        <View style={{ flex: 1 }}>
          <AppText variant="heading" accessibilityRole="header">
            {t('extension.title')}
          </AppText>
          <AppText variant="caption" tone="muted">
            {t(`extension.reasons.${ext.reason}`)}
          </AppText>
        </View>
      </View>
      <View style={{ gap: spacing.sm }}>
        <View style={{ gap: 2 }}>
          <AppText variant="label" tone="muted">
            {t('extension.done')}
          </AppText>
          <AppText>{ext.done}</AppText>
        </View>
        <View style={{ gap: 2 }}>
          <AppText variant="label" tone="muted">
            {t('extension.left')}
          </AppText>
          <AppText>{ext.left}</AppText>
        </View>
        <View style={{ backgroundColor: colors.primarySoft, borderRadius: radius.md, padding: spacing.md, gap: 2 }}>
          <AppText variant="label">{t('extension.nextVisit')}</AppText>
          <AppText variant="bodyStrong">{formatSlotTime(ext.slotStart, t)}</AppText>
        </View>
        <AppText variant="caption" tone="muted">
          {t('extension.priceSame')}
        </AppText>
        {error ? (
          <AppText variant="caption" tone="danger" align="center" accessibilityLiveRegion="polite">
            {error}
          </AppText>
        ) : null}
        <View style={[styles.row, { gap: spacing.sm }]}>
          <View style={{ flex: 1 }}>
            <Button variant="secondary" label={t('extension.decline')} loading={busy === 'decline'} disabled={!!busy} onPress={() => respond(false)} />
          </View>
          <View style={{ flex: 1 }}>
            <Button label={t('extension.approve')} loading={busy === 'approve'} disabled={!!busy} onPress={() => respond(true)} />
          </View>
        </View>
        <AppText variant="caption" tone="muted" align="center">
          {t('extension.declineHint')}
        </AppText>
      </View>
    </Panel>
  );
}

/** Between visits of a multi-day job: which day is next and when; a warning when the expert is late. */
export function NextVisitBanner({ live }: { live: LiveStatus }) {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  if (live.visitNo < 2 || !live.nextVisit || live.status !== 'accepted') return null;

  return (
    <Panel style={live.late ? { borderWidth: 2, borderColor: colors.danger } : undefined}>
      <View style={[styles.row, { gap: spacing.md }]}>
        <IconBadge
          icon={live.late ? <TriangleAlert color={colors.danger} size={18} /> : <CalendarClock color={colors.primary} size={18} />}
          size={36}
        />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="bodyStrong">
            {t('extension.dayAt', { n: live.visitNo, when: formatSlotTime(live.nextVisit.start, t) })}
          </AppText>
          <AppText variant="caption" tone={live.late ? 'danger' : 'muted'} accessibilityLiveRegion={live.late ? 'polite' : 'none'}>
            {live.late ? t('extension.late') : t('extension.codeHint')}
          </AppText>
        </View>
      </View>
    </Panel>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
});
