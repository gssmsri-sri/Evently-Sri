import { useState, type KeyboardEvent } from 'react';
import { userName } from '../store/actions';
import { compareByName, hasGroupAccess } from '../store/rules';
import type { AppState, EventItem } from '../types';

/** People who can be @mentioned by `me` in this event, in contact order. */
export function mentionableIds(state: AppState, event: EventItem, me: string): string[] {
  return event.members
    .filter((m) => m.userId !== me && hasGroupAccess(event, m))
    .map((m) => m.userId)
    .sort((a, b) => compareByName(userName(state, a), userName(state, b)));
}

/**
 * While the text ends in "@name", suggests people whose first or last name starts with what was typed.
 * Enter, Tab and a click pick a name; Escape closes the list until the text changes.
 */
export function useMentions(state: AppState, candidates: string[], text: string, setText: (value: string) => void) {
  const [picked, setPicked] = useState(0);
  const [closed, setClosed] = useState<string>();
  const typing = text.match(/(?:^|\s)@([\p{L}\p{N}_]*)$/u);
  const query = typing ? typing[1].toLowerCase() : undefined;
  const suggestions =
    query === undefined || closed === text
      ? []
      : candidates.filter((id) => userName(state, id).toLowerCase().split(' ').some((word) => word.startsWith(query))).slice(0, 6);
  const active = Math.min(picked, suggestions.length - 1);

  const pick = (userId: string) => {
    const first = userName(state, userId).split(' ')[0];
    setText(text.replace(/@[\p{L}\p{N}_]*$/u, `@${first} `));
    setPicked(0);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (suggestions.length === 0) return;
    if (e.key === 'ArrowDown') setPicked((i) => (i + 1) % suggestions.length);
    else if (e.key === 'ArrowUp') setPicked((i) => (i - 1 + suggestions.length) % suggestions.length);
    else if (e.key === 'Enter' || e.key === 'Tab') pick(suggestions[active]);
    else if (e.key === 'Escape') setClosed(text);
    else return;
    e.preventDefault();
  };

  const onTextChange = (value: string) => {
    setText(value);
    setPicked(0);
  };

  return { suggestions, active, pick, onKeyDown, onTextChange };
}

/** The list shown above the input. Buttons use mousedown so the input keeps focus. */
export function MentionList({
  state,
  mentions,
}: {
  state: AppState;
  mentions: ReturnType<typeof useMentions>;
}) {
  if (mentions.suggestions.length === 0) return null;
  return (
    <ul aria-label="Mention someone" className="absolute inset-x-0 bottom-full z-10 mb-2 overflow-hidden rounded-xl border border-line bg-card shadow-lg">
      {mentions.suggestions.map((id, i) => (
        <li key={id}>
          <button
            type="button"
            className={`flex min-h-11 w-full items-center px-3 text-left ${i === mentions.active ? 'bg-soft font-bold' : ''}`}
            onMouseDown={(e) => {
              e.preventDefault();
              mentions.pick(id);
            }}
          >
            @{userName(state, id)}
          </button>
        </li>
      ))}
    </ul>
  );
}
