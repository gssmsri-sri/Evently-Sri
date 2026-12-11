import type { ScreenSpec } from '../app/screens';

/**
 * Stand-in for a screen that is not built yet. It lists what the screen must show and
 * the states it must handle, so a developer can see the contract while building it.
 * Replace the body with the real screen; keep the state handling.
 */
export const REQUIRED_STATES = ['Loading', 'Empty', 'Error', 'Offline', 'No permission'] as const;

export function ScreenPlaceholder({ screen }: { screen: ScreenSpec }) {
  return (
    <section className="placeholder" aria-labelledby={`screen-${screen.id}`}>
      <p className="placeholder__id">{screen.id}{screen.release ? ` · ${screen.release}` : ''} · {screen.route}</p>
      <h1 id={`screen-${screen.id}`}>{screen.name}</h1>
      <p>Primary action: <strong>{screen.primaryAction}</strong></p>

      <h2>Must show</h2>
      <ul>
        {screen.mustShow.map((item) => <li key={item}>{item}</li>)}
      </ul>

      <h2>States to handle</h2>
      <ul>
        {REQUIRED_STATES.map((state) => <li key={state}>{state}</li>)}
      </ul>
    </section>
  );
}
