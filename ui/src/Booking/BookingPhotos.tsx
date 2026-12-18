import type { CasePhoto, CasePhotoInput, CasePhotoKind } from '@fixzeo/api-client';
import { useTranslation } from '@fixzeo/i18n';
import { AppText, Button, useTheme } from '@fixzeo/ui';
import { Camera, Images, X } from 'lucide-react-native';
import { useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, View } from 'react-native';

import { Panel } from '../Components/Surfaces';

const MAX_PHOTOS = 4;

type Picked = { photo: CasePhotoInput['photo'] } | 'denied' | null;

/** The picker loads only when it is used. Camera on a phone, the file chooser on the web. */
async function pick(source: 'camera' | 'library'): Promise<Picked> {
  const picker = await import('expo-image-picker');
  if (source === 'camera') {
    const permission = await picker.requestCameraPermissionsAsync();
    if (!permission.granted) return 'denied';
  }
  const options = { mediaTypes: ['images' as const], quality: 0.6, allowsEditing: false };
  const result = source === 'camera' ? await picker.launchCameraAsync(options) : await picker.launchImageLibraryAsync(options);
  const asset = result.canceled ? null : result.assets[0];
  return asset ? { photo: { uri: asset.uri, mimeType: asset.mimeType ?? null } } : null;
}

/**
 * Photos for the booking, chosen before it is sent: up to 4, each marked "problem" or "model sticker".
 * They are uploaded right after the booking is made. Optional, but the hint says why it helps.
 */
export function PhotoPicker({ photos, onChange }: { photos: CasePhotoInput[]; onChange: (next: CasePhotoInput[]) => void }) {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const [denied, setDenied] = useState(false);
  const full = photos.length >= MAX_PHOTOS;

  async function add(source: 'camera' | 'library') {
    setDenied(false);
    const result = await pick(source);
    if (result === 'denied') return setDenied(true);
    if (result) onChange([...photos, { photo: result.photo, kind: photos.some((p) => p.kind === 'problem') ? 'model_sticker' : 'problem' }]);
  }
  const setKind = (i: number, kind: CasePhotoKind) => onChange(photos.map((p, k) => (k === i ? { ...p, kind } : p)));

  return (
    <Panel style={{ gap: spacing.md }}>
      <View style={{ gap: 2 }}>
        <AppText variant="bodyStrong">{t('bookings.photos.title')}</AppText>
        <AppText variant="caption" tone="muted">
          {t('bookings.photos.hint')}
        </AppText>
      </View>
      {photos.length ? (
        <View style={[styles.wrap, { gap: spacing.md }]}>
          {photos.map((p, i) => (
            <View key={p.photo.uri} style={{ width: 92, gap: spacing.xs }}>
              <View>
                <Image source={{ uri: p.photo.uri }} style={{ width: 92, height: 92, borderRadius: radius.md, backgroundColor: colors.surfaceRaised }} accessibilityIgnoresInvertColors />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('bookings.photos.remove')}
                  hitSlop={8}
                  onPress={() => onChange(photos.filter((_, k) => k !== i))}
                  style={[styles.remove, { backgroundColor: colors.overlay }]}
                >
                  <X color={colors.onInk} size={14} />
                </Pressable>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={p.kind === 'problem' ? t('bookings.photos.problem') : t('bookings.photos.sticker')}
                onPress={() => setKind(i, p.kind === 'problem' ? 'model_sticker' : 'problem')}
              >
                <AppText variant="label" tone="primary" numberOfLines={1}>
                  {p.kind === 'problem' ? t('bookings.photos.problem') : t('bookings.photos.sticker')}
                </AppText>
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
      {!full ? (
        <View style={[styles.row, { gap: spacing.sm }]}>
          {Platform.OS !== 'web' ? (
            <View style={{ flex: 1 }}>
              <Button variant="secondary" label={t('bookings.photos.camera')} icon={<Camera color={colors.primary} size={18} />} onPress={() => void add('camera')} />
            </View>
          ) : null}
          <View style={{ flex: 1 }}>
            <Button variant="secondary" label={t('bookings.photos.pick')} icon={<Images color={colors.primary} size={18} />} onPress={() => void add('library')} />
          </View>
        </View>
      ) : null}
      <AppText variant="caption" tone="muted">
        {t('bookings.photos.count', { count: photos.length })}
      </AppText>
      {denied ? (
        <AppText variant="caption" tone="danger" accessibilityLiveRegion="polite">
          {t('bookings.photos.denied')}
        </AppText>
      ) : null}
    </Panel>
  );
}

/** Photos already on a booking, as small pictures. */
export function PhotoStrip({ photos }: { photos: CasePhoto[] }) {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  if (!photos.length) return null;
  return (
    <Panel style={{ gap: spacing.md }}>
      <AppText variant="bodyStrong">{t('bookings.photos.yours')}</AppText>
      <View style={[styles.wrap, { gap: spacing.md }]}>
        {photos.map((p) => (
          <View key={p.url} style={{ gap: spacing.xs }}>
            <Image source={{ uri: p.url }} style={{ width: 92, height: 92, borderRadius: radius.md, backgroundColor: colors.surfaceRaised }} accessibilityIgnoresInvertColors />
            <AppText variant="caption" tone="muted">
              {p.kind === 'problem' ? t('bookings.photos.problem') : t('bookings.photos.sticker')}
            </AppText>
          </View>
        ))}
      </View>
    </Panel>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  remove: { position: 'absolute', top: 4, right: 4, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
