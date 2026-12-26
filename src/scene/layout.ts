import * as THREE from 'three';

/**
 * Canonical layout of the Camera-Guided Nerf Turret in centimetres (1 scene unit = 10 mm).
 * The turret faces +Z at pan = 0. The pan axis is the world Y axis through (0, *, 0).
 * The tilt axis runs along X through the panGroup-local point (0, tiltAxisLocalY, 0).
 * Positive pan moves the muzzle toward +X; positive tilt raises the muzzle (+Y).
 */
export const LAYOUT = {
  /** World Y of the pan bearing / rotation plane = origin of panGroup. */
  panAxisY: 42.5,
  /** panGroup-local height of the tilt trunnion axis. */
  tiltAxisLocalY: 18,
  /** panGroup-local |x| of each yoke arm centre line. */
  yokeArmX: 13.5,
  yokeArmThickness: 2.0,
  /** World Y of the bottom face of the pan servo body (pedestal top plate is at 34.0). */
  panServoY: 34.6,
  /** Static parts (world coordinates). */
  controllerPos: [0, 16.8, 6.0] as [number, number, number],
  adapterPos: [0, 24.8, 6.0] as [number, number, number],
  combinedBoardPos: [0, 20.5, 6.2] as [number, number, number],
  cutoffPos: [12.2, 26.4, 5.2] as [number, number, number],
  estopPos: [12.2, 19.6, 5.6] as [number, number, number],
  gogglesPos: [12.0, 32.1, 6.8] as [number, number, number],
  psuPos: [26, 0, 2] as [number, number, number],
  deskPos: [48, 0, 18] as [number, number, number],
  /** panGroup-local positions. */
  tiltServoPos: [14.7, 18, 0] as [number, number, number],
  electronicsBoxPos: [-21.5, 7.5, -1] as [number, number, number],
  /** tiltGroup-local positions (tiltGroup origin is the tilt axis). */
  blasterPos: [0, 2.6, 1.5] as [number, number, number],
  cameraPos: [0, 11.5, 6.0] as [number, number, number],
  /** Wiring endpoints (world) used by static loom. */
  psuOutPos: [20.0, 7.3, 8.7] as [number, number, number],
  controllerUsbPos: [-2.3, 17.6, 7.3] as [number, number, number],
  adapterPowerInPos: [3.3, 22.8, 7.1] as [number, number, number],
  adapterBusOutPos: [2.6, 26.2, 7.1] as [number, number, number],
  combinedUsbPos: [-3.8, 21.6, 7.4] as [number, number, number],
  combinedBusOutPos: [3.8, 24.4, 7.4] as [number, number, number],
} as const;

/** Primary dimensions used in the blueprint / CAD documentation (mm). */
export const DIMENSIONS = {
  overallHeight: 745,
  tripodFootprint: 800,
  baseFootDiameter: 180,
  pedestalDiameter: 90,
  panAxisHeight: 425,
  tiltAxisHeight: 605,
  yokeWidth: 290,
  cameraLensHeight: 735,
  payloadLength: 250,
  cradleLength: 340,
  servoBody: '45.2 x 35.0 x 25.5 (STS3215)',
  cameraBody: '44 x 40 x 52 (zoom)',
  panRange: '±80° software-limited',
  tiltRange: '−20° / +35°',
  footprintNote:
    'Tripod feet at 120° spacing, radius 400 mm; operator desk sits outside the slew envelope.',
} as const;
