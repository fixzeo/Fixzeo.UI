import { formatRelativeDay, getDaysFromToday } from '@fixzeo/app-shell';
import { useTranslation } from '@fixzeo/i18n';
import { CUSTOMER_SLOT_DAYS_AHEAD, formatRupees, formatSlotHours, getBookableSlotDays, toIstDateString } from '@fixzeo/shared';
import { AppText, useTheme } from '@fixzeo/ui';
import { Check, Clock, Zap } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { IconBadge } from '../Components/Surfaces';

interface Props {
  /** Instant is offered for quick fixes and described problems; an appliance list only takes a time slot. */
  quick: boolean;
  /** What the booking costs, shown on every row. Null when the price comes after the visit. */
  pricePaise: number | null;
  /** The server said nobody is free now (or Instant is closed): the Instant row is greyed out. */
  instantBlocked: boolean;
  instantMessage?: string | null;
  /** Instant is the chosen option. */
  isNow: boolean;
  /** The chosen slot (ISO start), when a slot is chosen. */
  slotStart: string | null;
  onInstant: () => void;
  onSlot: (start: string) => void;
}

/**
 * "How soon do you need it?": the options as a list, like picking a ride. Instant comes first and is the
 * fastest; below it the next free time today and tomorrow, and "More times" opens every slot of both days.
 */
export function HowSoon({ quick, pricePaise, instantBlocked, instantMessage, isNow, slotStart, onInstant, onSlot }: Props) {
  const { t } = useTranslation();
  const { spacing, colors, radius } = useTheme();
  // Computed once per visit, so the lists do not shift while choosing.
  const days = useMemo(() => getBookableSlotDays(new Date(), CUSTOMER_SLOT_DAYS_AHEAD), []);
  const [more, setMore] = useState(false);
  const selectedDate = slotStart ? toIstDateString(new Date(slotStart)) : null;
  const price = pricePaise != null ? formatRupees(pricePaise) : null;

  return (
    <View style={{ gap: spacing.sm }}>
      <AppText variant="heading" accessibilityRole="header">
        {t('checkout.howSoon')}
      </AppText>
      <View accessibilityRole="radiogroup" style={{ gap: spacing.sm }}>
        {quick ? (
          <Row
            selected={isNow && !instantBlocked}
            disabled={instantBlocked}
            label={`${t('checkout.instant')}. ${instantBlocked ? t('timing.noneTitle') : t('checkout.instantBody')}`}
            onPress={onInstant}
            icon={<IconBadge icon={<Zap color={instantBlocked ? colors.textMuted : colors.onPrimary} size={20} />} size={46} tone={instantBlocked ? 'cream' : 'solid'} />}
            title={t('checkout.instant')}
            tag={instantBlocked ? null : t('checkout.fastest')}
            body={instantBlocked ? (instantMessage ?? t('timing.noneTitle')) : t('checkout.instantBody')}
            price={price}
          />
        ) : null}
        {days.map((d) => {
          const first = d.slots.find((s) => s.available);
          const selected = selectedDate === d.date && !isNow;
          const offset = getDaysFromToday(d.date);
          const name = offset === 0 ? t('book.slot.today') : t('book.slot.tomorrow');
          const chosen = selected && slotStart ? d.slots.find((s) => s.start === slotStart) : undefined;
          const when = chosen ?? first;
          return (
            <Row
              key={d.date}
              selected={selected}
              disabled={!first}
              label={`${name}. ${first ? formatSlotHours(when!.startHour) : t('checkout.noSlot')}`}
              onPress={() => first && onSlot((chosen ?? first).start)}
              icon={<IconBadge icon={<Clock color={colors.primary} size={20} />} size={46} tone="soft" />}
              title={name}
              body={first ? (chosen ? formatSlotHours(chosen.startHour) : t('checkout.slotBody', { time: formatSlotHours(first.startHour) })) : t('checkout.noSlot')}
              price={first ? price : null}
            />
          );
        })}
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={more ? t('checkout.fewerTimes') : t('checkout.moreTimes')}
        onPress={() => setMore((m) => !m)}
        style={{ alignSelf: 'flex-start', paddingVertical: spacing.xs }}
      >
        <AppText variant="label" tone="primary" style={{ textDecorationLine: 'underline' }}>
          {more ? t('checkout.fewerTimes') : t('checkout.moreTimes')}
        </AppText>
      </Pressable>

      {more
        ? days.map((d) => (
            <View key={d.date} style={{ gap: spacing.sm }}>
              <AppText variant="label" tone="muted">
                {formatRelativeDay(d.date, t)}
              </AppText>
              <View accessibilityRole="radiogroup" style={[styles.wrap, { gap: spacing.sm }]}>
                {d.slots.map((s) => {
                  const selected = !isNow && s.start === slotStart;
                  return (
                    <Pressable
                      key={s.start}
                      accessibilityRole="radio"
                      accessibilityState={{ selected, disabled: !s.available }}
                      accessibilityLabel={`${formatSlotHours(s.startHour)}${s.available ? '' : `, ${t('book.slot.full')}`}`}
                      disabled={!s.available}
                      onPress={() => onSlot(s.start)}
                      style={({ pressed }) => [
                        styles.slot,
                        {
                          borderRadius: radius.md,
                          paddingVertical: spacing.md,
                          paddingHorizontal: spacing.xs,
                          borderWidth: 1,
                          borderColor: selected ? colors.primary : colors.border,
                          backgroundColor: selected ? colors.primarySoft : pressed ? colors.background : colors.surface,
                          opacity: s.available ? 1 : 0.45,
                        },
                      ]}
                    >
                      <AppText variant={selected ? 'bodyStrong' : 'body'} tone={selected ? 'primary' : 'default'} align="center" style={{ fontSize: 15 }}>
                        {formatSlotHours(s.startHour)}
                      </AppText>
                      {!s.available ? (
                        <AppText variant="caption" tone="faint" align="center">
                          {t('book.slot.full')}
                        </AppText>
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ))
        : null}
    </View>
  );
}

/** One option: icon, title (with an optional tag), one line under it, and the price. */
function Row({
  selected,
  disabled,
  label,
  onPress,
  icon,
  title,
  tag,
  body,
  price,
}: {
  selected: boolean;
  disabled: boolean;
  label: string;
  onPress: () => void;
  icon: React.ReactNode;
  title: string;
  tag?: string | null;
  body: string;
  price: string | null;
}) {
  const { spacing, colors, radius } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled }}
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          gap: spacing.md,
          padding: spacing.md,
          borderRadius: radius.md,
          borderWidth: 1.5,
          borderColor: selected ? colors.primary : colors.border,
          backgroundColor: selected ? colors.primarySoft : pressed ? colors.background : colors.surface,
          opacity: disabled ? 0.7 : 1,
        },
      ]}
    >
      {icon}
      <View style={{ flex: 1, gap: 2 }}>
        <View style={[styles.row, { gap: spacing.sm }]}>
          <AppText variant="bodyStrong">{title}</AppText>
          {tag ? (
            <View style={{ backgroundColor: colors.warm, borderRadius: radius.sm, paddingHorizontal: 6, paddingVertical: 1 }}>
              <AppText variant="label" style={{ fontSize: 11, lineHeight: 15, color: colors.onWarm }}>
                {tag}
              </AppText>
            </View>
          ) : null}
        </View>
        <AppText variant="caption" tone="muted">
          {body}
        </AppText>
      </View>
      {price ? (
        <AppText variant="bodyStrong" style={{ fontVariant: ['tabular-nums'] }}>
          {price}
        </AppText>
      ) : null}
      {selected ? <Check color={colors.primary} size={20} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  slot: { flexBasis: '30%', flexGrow: 1, minHeight: 48, justifyContent: 'center' },
});
