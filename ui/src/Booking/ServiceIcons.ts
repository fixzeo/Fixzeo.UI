import type { Trade } from '@fixzeo/shared';
import {
  BatteryCharging,
  Bell,
  DoorOpen,
  Drill,
  Droplet,
  Droplets,
  Fan,
  Hammer,
  Heater,
  Lightbulb,
  Lock,
  PlugZap,
  ShowerHead,
  Toilet,
  Tv,
  Umbrella,
  Wrench,
  Zap,
} from 'lucide-react-native';

type Icon = typeof Zap;

/** Icon per rate-card service code; falls back to the trade icon. */
const BY_CODE: Record<string, Icon> = {
  tap_repair: Droplet,
  basin_blockage: Droplets,
  toilet_blockage: Toilet,
  flush_tank_repair: Toilet,
  jet_spray_install: ShowerHead,
  geyser_install: Heater,
  geyser_repair: Heater,
  drain_blockage: ShowerHead,
  water_pump_repair: Wrench,
  pipe_joint_leak: Wrench,
  waste_pipe_leak: Wrench,
  ceiling_fan_repair: Fan,
  fan_install: Fan,
  switch_socket_replace: PlugZap,
  switchboard_repair: PlugZap,
  mcb_fuse_problem: Zap,
  light_install: Lightbulb,
  room_no_power: Zap,
  tv_wall_mount: Tv,
  inverter_install: BatteryCharging,
  doorbell: Bell,
  door_lock_install: Lock,
  door_alignment: DoorOpen,
  shelf_install: Hammer,
  bed_assembly_double: Hammer,
  wall_drilling: Drill,
  grout_refill: Umbrella,
  silicone_reseal: Umbrella,
};

const BY_TRADE: Record<Trade, Icon> = {
  plumbing: Droplets,
  electrical: Zap,
  carpentry: Hammer,
  waterproofing: Umbrella,
  cleaning: Wrench,
};

export function getServiceIcon(code: string, trade: Trade): Icon {
  return BY_CODE[code.replace(/^dev-/, '')] ?? BY_TRADE[trade];
}

/** Services shown on Home under "Popular services", in this order (those missing are skipped). */
export const POPULAR_SERVICE_CODES = [
  'tap_repair',
  'ceiling_fan_repair',
  'switch_socket_replace',
  'toilet_blockage',
  'geyser_repair',
  'door_lock_install',
  'tv_wall_mount',
];
