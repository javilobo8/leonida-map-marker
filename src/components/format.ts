export interface LngLatLike {
  lng: number;
  lat: number;
}

/** Always '.'-decimal so copied coordinates can be pasted into code or JSON. */
export function formatCoords({ lat, lng }: LngLatLike): string {
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}
