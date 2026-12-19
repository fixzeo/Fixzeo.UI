import type { Trade } from '@fixzeo/shared';
import { NEUTRAL_ART_CARD, ServiceArt, type ServiceArtKind } from '@fixzeo/ui';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { getServiceArt } from '../Booking/ServiceIcons';
import { getServicePhoto } from '../Booking/ServicePhotos';

/**
 * A service's picture: its real photo when there is one, otherwise its drawing on the neutral grey card.
 * The caller sets the size and corner radius through `style`; the photo fills the whole box.
 */
export function ServicePicture({
  code,
  trade,
  artSize,
  artKind,
  style,
}: {
  code: string;
  trade: Trade;
  artSize: number;
  /** The drawing to use when the service has no photo (default: the service's own drawing). */
  artKind?: ServiceArtKind;
  style?: StyleProp<ViewStyle>;
}) {
  const photo = getServicePhoto(code);
  return (
    <View style={[styles.box, { backgroundColor: NEUTRAL_ART_CARD.bg }, style]}>
      {photo ? (
        <Image source={photo} resizeMode="cover" style={styles.photo} accessibilityIgnoresInvertColors />
      ) : (
        <ServiceArt kind={artKind ?? getServiceArt(code, trade)} size={artSize} neutral />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  // Explicit size: on web an Image without one takes its file's size and ignores absolute fill.
  photo: { width: '100%', height: '100%' },
});
