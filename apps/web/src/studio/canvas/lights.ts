/**
 * Light helpers for the Studio: azimuth (compass angle, degrees) and
 * elevation (height above the horizon, degrees) describe the light.
 */

/** Unit vector pointing from the glyph toward the light. */
export function lightVector(azimuthDeg: number, elevationDeg: number): { x: number; y: number; z: number } {
  const az = (azimuthDeg * Math.PI) / 180;
  const el = (elevationDeg * Math.PI) / 180;
  return {
    x: Math.cos(el) * Math.cos(az),
    y: Math.cos(el) * Math.sin(az),
    z: Math.sin(el),
  };
}

/**
 * Position of the light dot inside the Light Orb: azimuth sets the angle,
 * elevation sets the radius (90° = center, 0° = rim).
 */
export function lightOrbPosition(
  azimuthDeg: number,
  elevationDeg: number,
  radius: number,
): { x: number; y: number } {
  const az = (azimuthDeg * Math.PI) / 180;
  const r = radius * (1 - elevationDeg / 90);
  return { x: Math.cos(az) * r, y: -Math.sin(az) * r };
}

/** Inverse of lightOrbPosition: pointer offset from the orb center → azimuth/elevation. */
export function lightOrbFromOffset(
  dx: number,
  dy: number,
  radius: number,
): { azimuth: number; elevation: number } {
  const dist = Math.min(Math.hypot(dx, dy), radius);
  const azimuth = ((Math.atan2(-dy, dx) * 180) / Math.PI + 360) % 360;
  const elevation = Math.round((1 - dist / radius) * 90);
  return { azimuth: Math.round(azimuth), elevation };
}
