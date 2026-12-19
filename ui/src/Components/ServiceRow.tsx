import { useTranslation } from '@fixzeo/i18n';
import { formatRupees, type Trade } from '@fixzeo/shared';
import { AppText, type ServiceArtKind, useTheme } from '@fixzeo/ui';
import { Check } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { ServicePicture } from './ServicePicture';

/**
 * One service as a row: picture on the left, name, "Fixed price" (or its unit), the price, and an action on the
 * right. The trade page and the Services tab both use it so a service looks the same everywhere.
 */
export function ServiceRow({
  trade,
  code,
  artKind,
  name,
  unit,
  pricePaise,
  selected,
  action,
}: {
  trade: Trade;
  code: string;
  /** The drawing to show when the service has no photo. */
  artKind?: ServiceArtKind;
  name: string;
  /** The unit text ("per fan"), when the price is per unit instead of a fixed price. */
  unit: string | null;
  pricePaise: number;
  selected: boolean;
  /** The control on the right: an Add button or a quantity stepper. */
  action: React.ReactNode;
}) {
  const { t } = useTranslation();
  const { colors, spacing, radius, shadows } = useTheme();
  return (
    <View
      style={[
        styles.row,
        {
          gap: spacing.md,
          padding: spacing.md,
          borderRadius: radius.xl,
          borderWidth: selected ? 1.5 : 0,
          borderColor: colors.primary,
          backgroundColor: selected ? colors.accentSoft : colors.surface,
          boxShadow: shadows.card,
          alignItems: 'flex-start',
        },
      ]}
    >
      <ServicePicture code={code} trade={trade} artKind={artKind} artSize={72} style={{ width: 80, height: 80, borderRadius: radius.lg }} />
      <View style={{ flex: 1, gap: 2, paddingTop: 2 }}>
        <AppText variant="bodyStrong" numberOfLines={2}>
          {name}
        </AppText>
        {unit ? (
          <AppText variant="caption" tone="muted">
            {unit}
          </AppText>
        ) : (
          <View style={[styles.row, { gap: 4, alignItems: 'center' }]}>
            <Check color={colors.success} size={14} />
            <AppText variant="label" tone="success">
              {t('book.services.fixedPrice')}
            </AppText>
          </View>
        )}
        <AppText variant="number" style={{ fontSize: 18, lineHeight: 24, marginTop: spacing.xs }}>
          {formatRupees(pricePaise)}
        </AppText>
      </View>
      <View style={{ alignSelf: 'center' }}>{action}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
});
