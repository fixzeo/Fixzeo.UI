import type { JobStatus, LiveStatus } from '@fixzeo/api-client';
import { useLanguage, useTranslation } from '@fixzeo/i18n';
import { AppText, ExpertAvatar, useTheme } from '@fixzeo/ui';
import { BadgeCheck, Check, KeyRound, PartyPopper, Search } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

const STEPS = ['accepted', 'en_route', 'arrived', 'started', 'work_done'] as const;
const ORDER: JobStatus[] = ['requested', 'matched', 'accepted', 'en_route', 'arrived', 'started', 'work_done', 'paid', 'closed'];

function reached(status: JobStatus, step: (typeof STEPS)[number]) {
  return ORDER.indexOf(status) >= ORDER.indexOf(step);
}

/** One expanding ring of the radar. */
function Ring({ delay, size, color }: { delay: number; size: number; color: string }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withDelay(delay, withRepeat(withTiming(1, { duration: 2400, easing: Easing.out(Easing.quad) }), -1, false));
  }, [delay, p]);
  const style = useAnimatedStyle(() => ({ opacity: 0.55 * (1 - p.value), transform: [{ scale: 0.25 + p.value * 0.75 }] }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { borderRadius: size / 2, backgroundColor: color }, style]}
    />
  );
}

/** Uber-style "searching" radar while the request waits for an expert to accept. */
export function ExpertSearchRadar({ live }: { live: LiveStatus }) {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const waited = Math.max(0, (now - Date.parse(live.searchStartedAt)) / 1000);
  const size = 200;

  return (
    <Animated.View entering={FadeIn} style={{ alignItems: 'center', gap: spacing.lg, paddingVertical: spacing.lg }}>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <Ring delay={0} size={size} color={colors.primary} />
        <Ring delay={800} size={size} color={colors.primary} />
        <Ring delay={1600} size={size} color={colors.primary} />
        <View style={[styles.core, { backgroundColor: colors.primary, shadowColor: colors.primary }]}>
          <Search color={colors.onPrimary} size={34} />
        </View>
      </View>
      <View style={{ gap: spacing.xs, alignItems: 'center' }}>
        <AppText variant="heading" align="center" accessibilityLiveRegion="polite">
          {t('live.searchingTitle')}
        </AppText>
        <AppText tone="muted" align="center">
          {waited > 180 ? t('live.noneYet') : waited > 60 ? t('live.stillSearching') : t('live.searchingBody', { count: Math.max(live.prosAlerted, 1) })}
        </AppText>
        <AppText variant="caption" tone="faint">
          {Math.floor(waited / 60)}:{String(Math.floor(waited % 60)).padStart(2, '0')}
        </AppText>
      </View>
    </Animated.View>
  );
}

/** Assigned expert, the start code and the job's progress. */
export function AssignedExpertTracker({ live }: { live: LiveStatus }) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { colors, spacing, radius } = useTheme();
  const done = reached(live.status, 'work_done');

  return (
    <Animated.View entering={FadeIn} style={{ gap: spacing.md }}>
      {done ? (
        <View style={[styles.row, { gap: spacing.md, backgroundColor: colors.successSoft, borderRadius: radius.lg, padding: spacing.lg }]}>
          <PartyPopper color={colors.success} size={32} />
          <View style={{ flex: 1 }}>
            <AppText variant="heading" style={{ color: colors.success }}>
              {t('live.doneTitle')}
            </AppText>
            <AppText variant="caption">{t('live.doneBody')}</AppText>
          </View>
        </View>
      ) : null}

      {live.pro ? (
        <View style={[styles.row, styles.card, { gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.surface, borderColor: colors.border }]}>
          <ExpertAvatar size={60} />
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="caption" tone="success" style={{ fontWeight: '700' }}>
              {t('live.acceptedTitle')}
            </AppText>
            <View style={[styles.row, { gap: 4 }]}>
              <AppText variant="heading">{live.pro.name}</AppText>
              <BadgeCheck color={colors.primary} size={18} />
            </View>
            <AppText variant="caption" tone="muted">
              {t('live.level', { level: live.pro.level })} · {t('live.jobsDone', { count: live.pro.jobsDone })}
            </AppText>
          </View>
        </View>
      ) : null}

      {live.startCode ? (
        <View style={[styles.codeBox, { borderRadius: radius.lg, backgroundColor: colors.primary, padding: spacing.lg, gap: spacing.sm }]}>
          <View style={[styles.row, { gap: spacing.sm }]}>
            <KeyRound color={colors.onPrimary} size={18} />
            <AppText variant="bodyStrong" tone="onPrimary">
              {t('live.code')}
            </AppText>
          </View>
          <View style={[styles.row, { gap: spacing.sm }]} accessibilityLabel={`${t('live.code')} ${live.startCode.split('').join(' ')}`}>
            {live.startCode.split('').map((d, i) => (
              <View key={i} style={[styles.digit, { backgroundColor: colors.surface, borderRadius: radius.md }]}>
                <AppText variant="title" tone="primary">
                  {d}
                </AppText>
              </View>
            ))}
          </View>
          <AppText variant="caption" tone="onPrimary" style={{ opacity: 0.85 }}>
            {t('live.codeHelp')}
          </AppText>
        </View>
      ) : null}

      <View style={[styles.card, { padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.surface, borderColor: colors.border }]}>
        {STEPS.map((step, i) => {
          const isDone = reached(live.status, step);
          const isLast = i === STEPS.length - 1;
          const at = live.times[step];
          return (
            <View key={step} style={[styles.row, { alignItems: 'flex-start', gap: spacing.md }]}>
              <View style={{ alignItems: 'center' }}>
                <View style={[styles.stepDot, { backgroundColor: isDone ? colors.success : colors.surfaceRaised, borderColor: isDone ? colors.success : colors.border }]}>
                  {isDone ? <Check color={colors.onPrimary} size={14} strokeWidth={3} /> : null}
                </View>
                {!isLast ? <View style={[styles.stepLine, { backgroundColor: reached(live.status, STEPS[i + 1]!) ? colors.success : colors.border }]} /> : null}
              </View>
              <View style={[styles.rowBetween, { flex: 1, paddingBottom: isLast ? 0 : spacing.lg }]}>
                <AppText variant={isDone ? 'bodyStrong' : 'body'} tone={isDone ? 'default' : 'faint'}>
                  {t(`live.steps.${step}`)}
                </AppText>
                {at ? (
                  <AppText variant="caption" tone="muted">
                    {new Date(at).toLocaleTimeString(language === 'hi' ? 'hi-IN' : 'en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })}
                  </AppText>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  card: { borderWidth: 1 },
  core: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOpacity: 0.4,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  codeBox: {},
  digit: { width: 52, height: 60, alignItems: 'center', justifyContent: 'center' },
  stepDot: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  stepLine: { width: 2, flex: 1, minHeight: 18 },
});
