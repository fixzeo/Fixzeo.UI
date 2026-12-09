import { AppText, useTheme } from '@fixzeo/ui';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

/**
 * Shared building blocks for every screen: a soft shadowed card, a round icon badge,
 * a page header (badge, title, subtitle) and a section title.
 */

/** White card with a hairline border and a soft shadow. Pressable when onPress is set; `selected` adds a forest outline. */
export function Panel({
  children,
  onPress,
  selected = false,
  accessibilityLabel,
  accessibilityRole,
  style,
  padded = true,
}: {
  children: ReactNode;
  onPress?: () => void;
  selected?: boolean;
  accessibilityLabel?: string;
  accessibilityRole?: 'button' | 'radio' | 'checkbox';
  style?: StyleProp<ViewStyle>;
  padded?: boolean;
}) {
  const { colors, radius, spacing, shadows } = useTheme();
  const base: ViewStyle = {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: selected ? 2 : 1,
    borderColor: selected ? colors.primary : colors.border,
    padding: padded ? spacing.lg : 0,
    boxShadow: selected ? shadows.raised : shadows.card,
  };
  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <Pressable
      accessibilityRole={accessibilityRole ?? 'button'}
      accessibilityState={accessibilityRole === 'radio' || accessibilityRole === 'checkbox' ? { checked: selected, selected } : undefined}
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [base, pressed && { backgroundColor: colors.background, transform: [{ scale: 0.99 }] }, style]}
    >
      {children}
    </Pressable>
  );
}

/** Round icon well. `tone="solid"` is forest with a cream icon; `soft` is sage-tinted. */
export function IconBadge({ icon, size = 44, tone = 'soft' }: { icon: ReactNode; size?: number; tone?: 'soft' | 'solid' | 'cream' }) {
  const { colors } = useTheme();
  const bg = tone === 'solid' ? colors.primary : tone === 'cream' ? colors.surfaceRaised : colors.primarySoft;
  return <View style={[styles.badge, { width: size, height: size, borderRadius: size / 2, backgroundColor: bg }]}>{icon}</View>;
}

/** Screen title block: optional icon badge, a serif title and a muted subtitle. */
export function PageHeader({ icon, title, subtitle, right }: { icon?: ReactNode; title: string; subtitle?: string; right?: ReactNode }) {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.md, marginTop: spacing.sm, marginBottom: spacing.xl }}>
      {icon || right ? (
        <View style={[styles.row, { justifyContent: 'space-between' }]}>
          {icon ? <IconBadge icon={icon} size={52} /> : <View />}
          {right}
        </View>
      ) : null}
      <View style={{ gap: spacing.xs }}>
        <AppText variant="title" accessibilityRole="header">
          {title}
        </AppText>
        {subtitle ? <AppText tone="muted">{subtitle}</AppText> : null}
      </View>
    </View>
  );
}

/** Small section heading inside a page, with an optional action on the right. */
export function SectionTitle({ children, right }: { children: string; right?: ReactNode }) {
  const { spacing } = useTheme();
  return (
    <View style={[styles.row, { justifyContent: 'space-between', marginBottom: spacing.sm, gap: spacing.md }]}>
      <AppText variant="heading" accessibilityRole="header" style={{ flexShrink: 1 }}>
        {children}
      </AppText>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  badge: { alignItems: 'center', justifyContent: 'center' },
});
