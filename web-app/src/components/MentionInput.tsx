import { useState, type KeyboardEvent } from 'react';
import { byName } from '../lib/model';

export interface Mentionable {
  userId: string;
  name: string;
}

/** Users named in the text with @Full Name (case-insensitive), matched against the candidates. */
export function mentionedUserIds(text: string, candidates: Mentionable[]): string[] {
  const lower = text.toLowerCase();
  return candidates.filter((c) => lower.includes(`@${c.name.toLowerCase()}`)).map((c) => c.userId);
}

const TRIGGER = /(?:^|\s)@([^@\n]*)$/;

/**
 * Text box that suggests people when you type @. Pick with a click, or with Enter or Tab.
 * Mentions are saved by the caller using mentionedUserIds().
 */
export function MentionInput({
  value,
  onChange,
  candidates,
  placeholder,
  ariaLabel,
  disabled,
}: {
  value: string;
  onChange: (value: string) => void;
  candidates: Mentionable[];
  placeholder?: string;
  ariaLabel: string;
  disabled?: boolean;
}) {
  const [active, setActive] = useState(0);
  const [dismissed, setDismissed] = useState(false);

  const match = TRIGGER.exec(value);
  const query = match ? match[1].toLowerCase() : '';
  const suggestions = match
    ? candidates
        .filter((c) => c.name.toLowerCase().includes(query))
        .sort((a, b) => byName(a.name, b.name))
    : [];
  const open = suggestions.length > 0 && !dismissed;
  const index = Math.min(active, Math.max(suggestions.length - 1, 0));

  const pick = (c: Mentionable) => {
    onChange(value.replace(TRIGGER, (whole) => whole.replace(/@[^@\n]*$/, `@${c.name} `)));
    setActive(0);
    setDismissed(false);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!open) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((index + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((index - 1 + suggestions.length) % suggestions.length);
    } else if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      pick(suggestions[index]);
    } else if (e.key === 'Escape') {
      setDismissed(true);
    }
  };

  return (
    <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
      <input
        aria-label={ariaLabel}
        placeholder={placeholder}
        value={value}
        disabled={disabled}
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        aria-autocomplete="list"
        style={{ width: '100%' }}
        onChange={(e) => {
          onChange(e.target.value);
          setDismissed(false);
          setActive(0);
        }}
        onKeyDown={onKeyDown}
      />
      {open && (
        <ul
          role="listbox"
          aria-label="People to mention"
          className="card"
          style={{ position: 'absolute', left: 0, right: 0, bottom: '100%', marginBottom: '0.25rem', padding: '0.25rem', zIndex: 20, listStyle: 'none', maxHeight: '16rem', overflowY: 'auto' }}
        >
          {suggestions.map((c, i) => (
            <li key={c.userId} role="option" aria-selected={i === index}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(c)}
                style={{
                  width: '100%', textAlign: 'left', padding: '0.5rem 0.75rem', border: 0, borderRadius: 'var(--radius-sm, 8px)',
                  background: i === index ? 'var(--soft)' : 'transparent', cursor: 'pointer', font: 'inherit', color: 'inherit',
                }}
              >
                @{c.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
