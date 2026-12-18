import type { ImageSourcePropType } from 'react-native';

/** Real photos by service code. Wherever a service picture is shown, a photo here replaces its drawing. */
const SERVICE_PHOTOS: Record<string, ImageSourcePropType> = {
  el_ceiling_fan_install: require('../assets/services/el_ceiling_fan_install.jpg'),
  el_ceiling_fan_dead: require('../assets/services/el_ceiling_fan_dead.jpg'),
  el_fan_regulator: require('../assets/services/el_fan_regulator.jpg'),
  el_exhaust_fan_install: require('../assets/services/el_exhaust_fan_install.jpg'),
  el_exhaust_fan_repair: require('../assets/services/el_exhaust_fan_repair.jpg'),
  el_table_fan_repair: require('../assets/services/el_table_fan_repair.jpg'),
  el_light_fitting: require('../assets/services/el_light_fitting.jpg'),
  el_light_not_working: require('../assets/services/el_light_not_working.jpg'),
  el_tubelight: require('../assets/services/el_tubelight.jpg'),
  el_chandelier: require('../assets/services/el_chandelier.jpg'),
  el_doorbell_repair: require('../assets/services/el_doorbell_repair.jpg'),
  el_doorbell_install: require('../assets/services/el_doorbell_install.jpg'),
  el_video_doorbell: require('../assets/services/el_video_doorbell.jpg'),
  el_cctv_install: require('../assets/services/el_cctv_install.jpg'),
  el_home_theatre: require('../assets/services/el_home_theatre.jpg'),
  el_stabiliser: require('../assets/services/el_stabiliser.jpg'),
  el_short_circuit: require('../assets/services/el_short_circuit.jpg'),
  el_socket_board_repair: require('../assets/services/el_socket_board_repair.jpg'),
  el_room_rewiring: require('../assets/services/el_room_rewiring.jpg'),
  el_phase_problem: require('../assets/services/el_phase_problem.jpg'),
  el_earthing: require('../assets/services/el_earthing.jpg'),
  el_underground_cable: require('../assets/services/el_underground_cable.jpg'),
  el_meter_box: require('../assets/services/el_meter_box.jpg'),
  pl_flush_repair: require('../assets/services/pl_flush_repair.jpg'),
  pl_kitchen_sink_blocked: require('../assets/services/pl_kitchen_sink_blocked.jpg'),
  el_tv_mount: require('../assets/services/el_tv_mount.jpg'),
  el_inverter_service: require('../assets/services/el_inverter_service.jpg'),
  pl_tap_install: require('../assets/services/pl_tap_install.jpg'),
};

export function getServicePhoto(code: string): ImageSourcePropType | null {
  return SERVICE_PHOTOS[code.replace(/^dev-/, '')] ?? null;
}

/** The three photos fanned out on the Welcome screen: left, centre, right. Experts at work, not product shots. */
export const WELCOME_PHOTOS: ImageSourcePropType[] = [
  SERVICE_PHOTOS.pl_tap_install!,
  require('../assets/services/welcome_fan.jpg'),
  SERVICE_PHOTOS.el_tv_mount!,
];
