import { useTranslation } from '@fixzeo/i18n';
import { AppText, useTheme } from '@fixzeo/ui';
import { useRouter } from 'expo-router';
import { Tabs, type BottomTabBarProps } from 'expo-router/tabs';
import { ClipboardList, House, LayoutGrid, MessageSquareText, UserRound } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useBookingDraft } from '../Booking/BookingDraft';

const TAB_ICONS = { home: House, services: LayoutGrid, bookings: ClipboardList, account: UserRound } as const;
type TabName = keyof typeof TAB_ICONS;

/**
 * Bottom bar: a flat white bar with Home, Services, a centre "Describe the problem" button,
 * Bookings, Account. The current tab is in the brand colour with a short indicator above it.
 */
function CustomerTabBar({ state, navigateToTab }: BottomTabBarProps) {
  const router = useRouter();
  const { t } = useTranslation();
  const { colors, spacing, typography } = useTheme();
  const insets = useSafeAreaInsets();
  const { startProblem } = useBookingDraft();

  const tab = (index: number) => {
    const route = state.routes[index];
    if (!route) return null;
    const name = route.name as TabName;
    const Icon = TAB_ICONS[name] ?? House;
    const focused = state.index === index;
    const color = focused ? colors.primary : colors.textMuted;
    return (
      <Pressable
        key={route.key}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={t(`tabs.${name}`)}
        onPress={() => {
          if (!focused) navigateToTab(route.key);
        }}
        style={({ pressed }) => [styles.tab, { opacity: pressed ? 0.6 : 1 }]}
      >
        <View style={[styles.indicator, { backgroundColor: focused ? colors.primary : 'transparent' }]} />
        <Icon color={color} size={22} strokeWidth={focused ? 2.4 : 1.8} />
        <AppText
          variant="caption"
          numberOfLines={1}
          style={{ color, fontSize: 11, lineHeight: 14, fontFamily: focused ? typography.label.fontFamily : typography.caption.fontFamily }}
        >
          {t(`tabs.${name}`)}
        </AppText>
      </Pressable>
    );
  };

  return (
    <View style={{ backgroundColor: colors.surface, borderTopWidth: 1, borderColor: colors.border, paddingBottom: Math.max(insets.bottom, spacing.xs) }}>
      <View style={[styles.bar, { paddingHorizontal: spacing.xs }]}>
        {tab(0)}
        {tab(1)}
        <View style={styles.tab}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('home.problemTitle')}
            onPress={() => {
              startProblem(null);
              router.push('/book/problem');
            }}
            style={({ pressed }) => [styles.fab, { backgroundColor: pressed ? colors.primaryPressed : colors.primary }]}
          >
            <MessageSquareText color={colors.onPrimary} size={20} />
          </Pressable>
          <AppText variant="label" numberOfLines={1} style={{ color: colors.primary, fontSize: 11, lineHeight: 14 }}>
            {t('tabs.fix')}
          </AppText>
        </View>
        {tab(2)}
        {tab(3)}
      </View>
    </View>
  );
}

/** Layout for the customer's (tabs) group. */
export function CustomerTabs() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <CustomerTabBar {...props} />}>
      <Tabs.Screen name="home" />
      <Tabs.Screen name="services" />
      <Tabs.Screen name="bookings" />
      <Tabs.Screen name="account" />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'stretch', minHeight: 60 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, minHeight: 58 },
  indicator: { position: 'absolute', top: 0, width: 28, height: 3, borderBottomLeftRadius: 3, borderBottomRightRadius: 3 },
  fab: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
