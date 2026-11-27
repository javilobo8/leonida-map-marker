export interface LngLatLike {
  lng: number;
  lat: number;
}

export function formatCoords({ lat, lng }: LngLatLike): string {
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}

const dateTime = new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short' });
const relative = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });

export function formatDate(ms: number): string {
  return dateTime.format(ms);
}

/** "hace 5 minutos", "ayer"… falls back to a date after a week. */
export function formatRelative(ms: number, now = Date.now()): string {
  const diff = (ms - now) / 1000;
  const abs = Math.abs(diff);
  if (abs < 45) return 'ahora mismo';
  if (abs < 3600) return relative.format(Math.round(diff / 60), 'minute');
  if (abs < 86400) return relative.format(Math.round(diff / 3600), 'hour');
  if (abs < 7 * 86400) return relative.format(Math.round(diff / 86400), 'day');
  return new Intl.DateTimeFormat('es', { dateStyle: 'medium' }).format(ms);
}

export function plural(n: number, one: string, many: string): string {
  return `${n.toLocaleString('es')} ${n === 1 ? one : many}`;
}
