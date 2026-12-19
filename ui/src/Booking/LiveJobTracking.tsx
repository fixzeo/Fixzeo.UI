import type { JobStatus, LiveStatus } from '@fixzeo/api-client';
import { useLanguage, useTranslation } from '@fixzeo/i18n';
import { AppText, ExpertAvatar, StatusPill, useTheme } from '@fixzeo/ui';
import { BadgeCheck, Check, PartyPopper, Search } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  ZoomIn,
  useAnimatedStyle,
  useReducedMotion,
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
  // With "reduce motion" on, the rings stay still (one soft ring) instead of pulsing forever.
  const reduceMotion = useReducedMotion();
  useEffect(() => {
    if (reduceMotion) {
      p.value = 0.5;
      return;
    }
    p.value = withDelay(delay, withRepeat(withTiming(1, { duration: 2400, easing: Easing.out(Easing.quad) }), -1, false));
  }, [delay, p, reduceMotion]);
  const style = useAnimatedStyle(() => ({ opacity: 0.55 * (1 - p.value), transform: [{ scale: 0.25 + p.value * 0.75 }] }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { borderRadius: size / 2, backgroundColor: color }, style]}
    />
  );
}

/** Pulsing rings around a search icon: the "looking for an expert" picture. */
export function RadarPulse({ size = 200 }: { size?: number }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Ring delay={0} size={size} color={colors.primary} />
      <Ring delay={800} size={size} color={colors.primary} />
      <Ring delay={1600} size={size} color={colors.primary} />
      <View style={[styles.core, { backgroundColor: colors.primary }]}>
        <Search color={colors.onPrimary} size={34} />
      </View>
    </View>
  );
}

/** "Searching" radar while the request waits for an expert to accept. */
export function ExpertSearchRadar({ live }: { live: LiveStatus }) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const waited = Math.max(0, (now - Date.parse(live.searchStartedAt)) / 1000);
  const size = 200;

  return (
    <Animated.View entering={FadeIn} style={{ alignItems: 'center', gap: spacing.lg, paddingVertical: spacing.lg }}>
      <RadarPulse size={size} />
      <View style={{ gap: spacing.xs, alignItems: 'center' }}>
        <AppText variant="heading" align="center" accessibilityLiveRegion="polite">
          {t('live.searchingTitle')}
        </AppText>
        <AppText tone="muted" align="center">
          {waited > 180 ? t('live.noneYet') : waited > 60 ? t('live.stillSearching') : t('live.searchingBody', { count: Math.max(live.prosAlerted, 1) })}
        </AppText>
        <AppText variant="number" tone="faint">
          {Math.floor(waited / 60)}:{String(Math.floor(waited % 60)).padStart(2, '0')}
        </AppText>
      </View>
    </Animated.View>
  );
}

/** Assigned expert and start code on a navy card, then the job's progress. */
export function AssignedExpertTracker({ live }: { live: LiveStatus }) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { colors, spacing, radius } = useTheme();
  const done = reached(live.status, 'work_done');
  const current = [...STEPS].reverse().find((s) => reached(live.status, s)) ?? STEPS[0];

  return (
    <Animated.View entering={FadeIn} style={{ gap: spacing.lg }}>
      {done ? (
        <View style={[styles.row, { gap: spacing.md, backgroundColor: colors.successSoft, borderRadius: radius.xl, padding: spacing.lg }]}>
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
        <View style={{ backgroundColor: colors.ink, borderRadius: radius.xl, padding: spacing.lg, gap: spacing.md }}>
          <StatusPill tone={done ? 'success' : 'info'} label={t(`live.steps.${current}`)} />
          <View style={[styles.row, { gap: spacing.md }]}>
            {live.pro.photoUrl ? (
              <Image
                source={{ uri: live.pro.photoUrl }}
                accessibilityLabel={t('live.photoOf', { name: live.pro.name })}
                style={[styles.photo, { borderColor: colors.onInk }]}
              />
            ) : (
              <ExpertAvatar size={56} />
            )}
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="title" style={{ color: colors.onInk }} numberOfLines={1}>
                {live.pro.name}
              </AppText>
              {live.pro.verified ? (
                <View style={[styles.row, styles.verified, { backgroundColor: colors.successSoft, borderRadius: radius.pill }]}>
                  <BadgeCheck color={colors.success} size={14} />
                  <AppText variant="label" style={{ color: colors.success }}>
                    {t('live.verified')}
                  </AppText>
                </View>
              ) : null}
              <AppText variant="caption" style={{ color: colors.onInkMuted }}>
                {t('live.level', { level: live.pro.level })}, {t('live.jobsDone', { count: live.pro.jobsDone })}
              </AppText>
              {live.pro.ratingAvg != null && live.pro.ratingCount > 0 ? (
                <AppText variant="caption" style={{ color: colors.onInkMuted }}>
                  {t('live.ratingLine', { avg: live.pro.ratingAvg.toFixed(1), count: live.pro.ratingCount })}
                </AppText>
              ) : null}
              {live.crew ? (
                <AppText variant="caption" style={{ color: colors.onInkMuted }}>
                  {t('live.team', { crew: live.crew.name })}
                </AppText>
              ) : null}
            </View>
          </View>
          {live.partners.length ? (
            <View style={{ gap: spacing.sm }}>
              <AppText variant="label" style={{ color: colors.onInkMuted }}>
                {t('live.alsoComing')}
              </AppText>
              {live.partners.map((p, i) => (
                <View key={i} style={[styles.row, { gap: spacing.md }]}>
                  {p.photoUrl ? (
                    <Image
                      source={{ uri: p.photoUrl }}
                      accessibilityLabel={t('live.photoOf', { name: p.name })}
                      style={[styles.partnerPhoto, { borderColor: colors.onInk }]}
                    />
                  ) : (
                    <ExpertAvatar size={44} />
                  )}
                  <View style={{ flex: 1, gap: 2 }}>
                    <AppText variant="bodyStrong" style={{ color: colors.onInk }} numberOfLines={1}>
                      {p.name}
                    </AppText>
                    <View style={[styles.row, { gap: spacing.sm }]}>
                      {p.verified ? (
                        <View style={[styles.row, styles.verified, { backgroundColor: colors.successSoft, borderRadius: radius.pill }]}>
                          <BadgeCheck color={colors.success} size={14} />
                          <AppText variant="label" style={{ color: colors.success }}>
                            {t('live.verified')}
                          </AppText>
                        </View>
                      ) : null}
                      <AppText variant="caption" style={{ color: colors.onInkMuted }}>
                        {t('live.partnerLevel', { level: p.level })}
                      </AppText>
                    </View>
                  </View>
                </View>
              ))}
            </View>
          ) : null}
          {live.pro.photoUrl && (live.status === 'accepted' || live.status === 'en_route' || live.status === 'arrived') ? (
            <AppText variant="caption" style={{ color: colors.onInkMuted }}>
              {t('live.checkFace')}
            </AppText>
          ) : null}

          {live.startCode ? (
            <View style={{ gap: spacing.sm, marginTop: spacing.xs }}>
              <View accessible style={[styles.row, { gap: spacing.sm }]} accessibilityLabel={`${t('live.code')} ${live.startCode.split('').join(' ')}`}>
                {live.startCode.split('').map((d, i) => (
                  <View key={i} style={[styles.digit, { backgroundColor: colors.onInk, borderRadius: radius.md }]}>
                    <AppText variant="display" style={{ color: colors.ink, fontVariant: ['tabular-nums'] }}>
                      {d}
                    </AppText>
                  </View>
                ))}
              </View>
              <AppText variant="caption" style={{ color: colors.onInkMuted }}>
                {t('live.codeHelp')}
              </AppText>
            </View>
          ) : null}
        </View>
      ) : null}

      <View>
        {STEPS.map((step, i) => {
          const isDone = reached(live.status, step);
          const isCurrent = step === current && !done;
          const isLast = i === STEPS.length - 1;
          const at = live.times[step];
          return (
            <View key={step} style={[styles.row, { alignItems: 'flex-start', gap: spacing.md }]}>
              <View style={{ alignItems: 'center' }}>
                {isCurrent ? (
                  <Animated.View key={step} entering={ZoomIn.springify()} style={[styles.stepDot, { backgroundColor: colors.accent, borderColor: colors.accent }]}>
                    <View style={[styles.innerDot, { backgroundColor: colors.ink }]} />
                  </Animated.View>
                ) : (
                  <View style={[styles.stepDot, { backgroundColor: isDone ? colors.text : colors.background, borderColor: isDone ? colors.text : colors.border }]}>
                    {isDone ? <Check color={colors.background} size={14} strokeWidth={3} /> : null}
                  </View>
                )}
                {!isLast ? <View style={[styles.stepLine, { backgroundColor: reached(live.status, STEPS[i + 1]!) ? colors.text : colors.border }]} /> : null}
              </View>
              <View style={[styles.rowBetween, { flex: 1, paddingBottom: isLast ? 0 : spacing.lg }]}>
                <AppText variant={isDone ? 'bodyStrong' : 'body'} tone={isDone ? 'default' : 'faint'}>
                  {t(`live.steps.${step}`)}
                </AppText>
                {at ? (
                  <AppText variant="caption" tone="muted" style={{ fontVariant: ['tabular-nums'] }}>
                    {new Date(at).toLocaleTimeString(`${language}-IN`, { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })}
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
  core: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photo: { width: 56, height: 56, borderRadius: 28, borderWidth: 2 },
  partnerPhoto: { width: 44, height: 44, borderRadius: 22, borderWidth: 2 },
  verified: { gap: 4, alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2 },
  digit: { minWidth: 52, minHeight: 60, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  innerDot: { width: 8, height: 8, borderRadius: 4 },
  stepDot: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  stepLine: { width: 2, flex: 1, minHeight: 18 },
});
