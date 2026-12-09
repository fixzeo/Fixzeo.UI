import type { Trade } from '@fixzeo/shared';
import type { ServiceArtKind } from '@fixzeo/ui';

/** One distinct scene per rate-card service code; falls back to the trade's scene. */
const BY_CODE: Record<string, ServiceArtKind> = {
  tap_repair: 'tap',
  basin_blockage: 'sink',
  toilet_blockage: 'toilet',
  flush_tank_repair: 'flush',
  jet_spray_install: 'jetspray',
  geyser_install: 'geyserInstall',
  geyser_repair: 'geyser',
  drain_blockage: 'drain',
  water_pump_repair: 'pump',
  pipe_joint_leak: 'pipe',
  waste_pipe_leak: 'wastePipe',
  plumbing_diagnosis: 'plumbCheck',
  ceiling_fan_repair: 'fan',
  fan_install: 'fanInstall',
  switch_socket_replace: 'socket',
  switchboard_repair: 'switchboard',
  mcb_fuse_problem: 'power',
  light_install: 'bulb',
  room_no_power: 'noPower',
  tv_wall_mount: 'tv',
  inverter_install: 'inverter',
  doorbell: 'bell',
  electrical_health_check: 'elecCheck',
  door_lock_install: 'lock',
  door_alignment: 'door',
  curtain_rod: 'curtain',
  shelf_install: 'shelf',
  bed_assembly_double: 'bed',
  wall_drilling: 'drill',
  grout_refill: 'tiles',
  silicone_reseal: 'silicone',
  leak_detective_visit: 'leakCheck',
};

export function getServiceArt(code: string, trade: Trade): ServiceArtKind {
  return BY_CODE[code.replace(/^dev-/, '')] ?? trade;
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
