/** Unit vector in the local frame (x east, y up, z south). */
export interface Direction {
  x: number;
  y: number;
  z: number;
}

/** Direction towards the sun for a local solar time, latitude and declination. */
export function sunDirection(
  hours: number,
  latitudeDeg: number,
  declinationDeg: number,
): Direction {
  const lat = (latitudeDeg * Math.PI) / 180;
  const decl = (declinationDeg * Math.PI) / 180;
  const hourAngle = ((hours - 12) * 15 * Math.PI) / 180;
  const east = -Math.cos(decl) * Math.sin(hourAngle);
  const north =
    Math.cos(lat) * Math.sin(decl) - Math.sin(lat) * Math.cos(decl) * Math.cos(hourAngle);
  const up = Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(hourAngle);
  return { x: east, y: up, z: -north };
}
