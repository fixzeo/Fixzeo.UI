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

/** Bottom bar: Home, Services, a raised centre button ("Describe the problem"), Bookings, Account. */
function CustomerTabBar({ state, navigateToTab }: BottomTabBarProps) {
  const router = useRouter();
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const { startProblem } = useBookingDraft();

  const tab = (index: number) => {
    const route = state.routes[index];
    if (!route) return null;
    const name = route.name as TabName;
    const Icon = TAB_ICONS[name] ?? House;
    const focused = state.index === index;
    return (
      <Pressable
        key={route.key}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={t(`tabs.${name}`)}
        onPress={() => {
          if (!focused) navigateToTab(route.key);
        }}
        style={styles.tab}
      >
        <Icon color={focused ? colors.primary : colors.textFaint} size={24} strokeWidth={focused ? 2.4 : 2} />
        <AppText variant="caption" style={{ color: focused ? colors.primary : colors.textFaint, fontWeight: focused ? '700' : '500' }}>
          {t(`tabs.${name}`)}
        </AppText>
      </Pressable>
    );
  };

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          paddingBottom: Math.max(insets.bottom, spacing.sm),
        },
      ]}
    >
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
          style={({ pressed }) => [
            styles.fab,
            { backgroundColor: pressed ? colors.primaryPressed : colors.primary, borderColor: colors.surface, shadowColor: colors.primary },
          ]}
        >
          <MessageSquareText color={colors.onPrimary} size={26} />
        </Pressable>
        <AppText variant="caption" style={{ color: colors.primary, fontWeight: '700', marginTop: 2 }}>
          {t('tabs.fix')}
        </AppText>
      </View>
      {tab(2)}
      {tab(3)}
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
  bar: { flexDirection: 'row', alignItems: 'flex-end', borderTopWidth: 1, paddingTop: 6 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 2, minHeight: 52 },
  fab: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -28,
    borderWidth: 4,
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
});
