/** A venue as stored on an event function. Coordinates are null when the venue was typed by hand. */
export interface VenueChoice {
  name: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
}

export const EMPTY_VENUE: VenueChoice = { name: '', address: '', latitude: null, longitude: null };

interface SearchHit {
  name?: string;
  display_name: string;
  lat: string;
  lon: string;
}

/**
 * Looks up places with OpenStreetMap's Nominatim service (no API key needed).
 * Usage policy: keep to one search per user action. Heavy use needs a paid provider.
 * Throws if the service cannot be reached, so the caller can fall back to manual entry.
 */
export async function searchPlaces(query: string): Promise<VenueChoice[]> {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=${encodeURIComponent(query)}`;
  const res = await fetch(url, { headers: { 'Accept-Language': 'en' } });
  if (!res.ok) throw new Error(`Search failed (${res.status})`);
  const hits = (await res.json()) as SearchHit[];
  return hits.map((h) => ({
    name: h.name?.trim() || h.display_name.split(',')[0].trim(),
    address: h.display_name,
    latitude: Number(h.lat),
    longitude: Number(h.lon),
  }));
}

/** Opens the pin in OpenStreetMap, or a text search when there are no coordinates. */
export function mapLink(venue: { name: string; address: string; latitude: number | null; longitude: number | null }): string {
  if (venue.latitude !== null && venue.longitude !== null) {
    return `https://www.openstreetmap.org/?mlat=${venue.latitude}&mlon=${venue.longitude}#map=17/${venue.latitude}/${venue.longitude}`;
  }
  return `https://www.openstreetmap.org/search?query=${encodeURIComponent(`${venue.name} ${venue.address}`.trim())}`;
}
