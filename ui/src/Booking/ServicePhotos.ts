import type { ImageSourcePropType } from 'react-native';

/** Real photos of an expert at work, by service code. The Recommended row only lists services that have one. */
const SERVICE_PHOTOS: Record<string, ImageSourcePropType> = {
  el_ceiling_fan_install: require('../assets/services/el_ceiling_fan_install.jpg'),
  el_light_not_working: require('../assets/services/el_light_not_working.jpg'),
  pl_flush_repair: require('../assets/services/pl_flush_repair.jpg'),
  pl_kitchen_sink_blocked: require('../assets/services/pl_kitchen_sink_blocked.jpg'),
  el_tv_mount: require('../assets/services/el_tv_mount.jpg'),
  el_inverter_service: require('../assets/services/el_inverter_service.jpg'),
  pl_tap_install: require('../assets/services/pl_tap_install.jpg'),
  el_fan_regulator: require('../assets/services/el_fan_regulator.jpg'),
};

export function getServicePhoto(code: string): ImageSourcePropType | null {
  return SERVICE_PHOTOS[code.replace(/^dev-/, '')] ?? null;
}

/** The three photos fanned out on the Welcome screen: left, centre, right. */
export const WELCOME_PHOTOS: ImageSourcePropType[] = [SERVICE_PHOTOS.pl_tap_install!, SERVICE_PHOTOS.el_ceiling_fan_install!, SERVICE_PHOTOS.el_tv_mount!];
