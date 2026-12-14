import { fitMapView, tilesForView, worldPixel, type GeoPoint } from '@fixzeo/api-client';
import { AppText, useTheme } from '@fixzeo/ui';
import { Bike, House } from 'lucide-react-native';
import { useState } from 'react';
import { Image, Linking, Platform, Pressable, StyleSheet, View } from 'react-native';

export interface MapMarker {
  id: string;
  kind: 'expert' | 'home';
  point: GeoPoint;
}

const MARKER = 36;
// OpenStreetMap's tile policy asks apps to identify themselves; browsers send their own headers.
const TILE_HEADERS = Platform.OS === 'web' ? undefined : { 'User-Agent': 'Fixzeo/1.0 (home services app)' };

/**
 * A small, non-interactive map (OpenStreetMap tiles) framed to show every marker. Plain images, so
 * it works the same on phones and the web build with no map SDK or API key.
 */
export function LiveMap({ markers, height = 200, label }: { markers: MapMarker[]; height?: number; label: string }) {
  const { colors, radius } = useTheme();
  const [width, setWidth] = useState(0);
  const view = fitMapView(
    markers.map((m) => m.point),
    width,
    height,
    MARKER + 8,
  );
  const tiles = width > 0 ? tilesForView(view, width, height) : [];

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}
      style={[styles.box, { height, borderRadius: radius.lg, backgroundColor: colors.surfaceRaised, borderColor: colors.border }]}
    >
      {tiles.map((t) => (
        <Image
          key={`${t.z}/${t.x}/${t.y}/${t.left}`}
          source={{ uri: `https://tile.openstreetmap.org/${t.z}/${t.x}/${t.y}.png`, headers: TILE_HEADERS }}
          style={[styles.tile, { left: t.left, top: t.top }]}
        />
      ))}
      {width > 0
        ? markers.map((m) => {
            const px = worldPixel(m.point, view.zoom);
            const expert = m.kind === 'expert';
            return (
              <View
                key={m.id}
                style={[
                  styles.marker,
                  {
                    left: px.x - view.originX - MARKER / 2,
                    top: px.y - view.originY - MARKER / 2,
                    backgroundColor: expert ? colors.primary : colors.surface,
                    borderColor: expert ? colors.surface : colors.primary,
                    zIndex: expert ? 2 : 1,
                  },
                ]}
              >
                {expert ? <Bike color={colors.onPrimary} size={20} /> : <House color={colors.primary} size={18} />}
              </View>
            );
          })
        : null}
      <Pressable
        accessibilityRole="link"
        hitSlop={12}
        onPress={() => void Linking.openURL('https://www.openstreetmap.org/copyright')}
        style={[styles.credit, { backgroundColor: colors.surface }]}
      >
        <AppText variant="caption" tone="muted" style={styles.creditText}>
          © OpenStreetMap
        </AppText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, position: 'relative' },
  tile: { position: 'absolute', width: 256, height: 256 },
  marker: {
    position: 'absolute',
    width: MARKER,
    height: MARKER,
    borderRadius: MARKER / 2,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  credit: { position: 'absolute', right: 0, bottom: 0, paddingHorizontal: 6, paddingVertical: 2, opacity: 0.85, zIndex: 3 },
  creditText: { fontSize: 10, lineHeight: 14 },
});
