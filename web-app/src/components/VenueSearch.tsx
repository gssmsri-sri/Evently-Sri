import { useState } from 'react';
import { mapLink, searchPlaces, type VenueChoice } from '../lib/venue';

interface Props {
  value: VenueChoice;
  onChange: (venue: VenueChoice) => void;
}

/**
 * Venue name and address, with an optional map search. Typing by hand always works:
 * if the search fails, or nothing is picked, the venue is saved without coordinates.
 */
export function VenueSearch({ value, onChange }: Props) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<VenueChoice[]>([]);
  const [status, setStatus] = useState('');
  const [searching, setSearching] = useState(false);

  const search = async () => {
    const q = query.trim();
    if (!q) return;
    setSearching(true);
    setStatus('');
    try {
      const hits = await searchPlaces(q);
      setResults(hits);
      if (hits.length === 0) setStatus('No places found. Type the venue details below instead.');
    } catch {
      setResults([]);
      setStatus('Map search is not available right now. Type the venue details below instead.');
    } finally {
      setSearching(false);
    }
  };

  const pick = (hit: VenueChoice) => {
    onChange(hit);
    setResults([]);
    setQuery('');
    setStatus('');
  };

  // Editing the text by hand drops the pin, because the coordinates may no longer match.
  const typed = (patch: Partial<VenueChoice>) => onChange({ ...value, ...patch, latitude: null, longitude: null });

  return (
    <div className="stack">
      <label className="field">
        Search for the venue on the map (optional)
        <span style={{ display: 'flex', gap: '0.5rem' }}>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void search(); } }}
            placeholder="e.g. Taj Lands End, Bandra"
            style={{ flex: 1 }}
          />
          <button type="button" className="btn btn-secondary" onClick={() => void search()} disabled={searching || !query.trim()}>
            {searching ? 'Searching…' : 'Search'}
          </button>
        </span>
      </label>

      {status && <p className="small muted" role="status">{status}</p>}

      {results.length > 0 && (
        <ul className="card" style={{ listStyle: 'none', margin: 0, padding: '0.25rem', display: 'grid' }} aria-label="Search results">
          {results.map((hit, i) => (
            <li key={`${hit.latitude}-${hit.longitude}-${i}`}>
              <button
                type="button"
                onClick={() => pick(hit)}
                style={{ width: '100%', textAlign: 'left', padding: '0.5rem', background: 'none', border: 0, cursor: 'pointer' }}
              >
                <strong>{hit.name}</strong>
                <span className="small muted" style={{ display: 'block' }}>{hit.address}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <label className="field">
        Venue name
        <input value={value.name} onChange={(e) => typed({ name: e.target.value })} placeholder="Name of the place" />
      </label>
      <label className="field">
        Address (optional)
        <input value={value.address} onChange={(e) => typed({ address: e.target.value })} placeholder="Street, area, city" />
      </label>

      {value.latitude !== null && value.longitude !== null && (
        <p className="small muted">
          Pinned on the map.{' '}
          <a href={mapLink(value)} target="_blank" rel="noopener noreferrer">Open in maps</a>
        </p>
      )}
    </div>
  );
}
