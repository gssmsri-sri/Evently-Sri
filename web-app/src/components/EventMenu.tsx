import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { ROUTES } from '../app/routes';
import { Icon, type IconName } from './Icon';

/** The admin menu in an event header: Files, Settings and Event Summary. */
export function EventMenu({ eventId }: { eventId: string }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const { pathname } = useLocation();

  const items: { to: string; label: string; icon: IconName; tint: string }[] = [
    { to: ROUTES.eventFiles(eventId), label: 'Files', icon: 'folder', tint: 'peach' },
    { to: ROUTES.eventSettings(eventId), label: 'Settings', icon: 'sliders', tint: 'mint' },
    { to: ROUTES.eventWrapUp(eventId), label: 'Event Summary', icon: 'checkc', tint: 'lavender' },
  ];

  // Close after going to another page.
  useEffect(() => setOpen(false), [pathname]);

  // Close on a tap or click outside, and on Escape.
  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent | TouchEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', outside);
    document.addEventListener('touchstart', outside);
    return () => {
      document.removeEventListener('mousedown', outside);
      document.removeEventListener('touchstart', outside);
    };
  }, [open]);

  useEffect(() => {
    if (open) wrap.current?.querySelector<HTMLElement>('.event-menu__item')?.focus();
  }, [open]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      setOpen(false);
      button.current?.focus();
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const links = Array.from(wrap.current?.querySelectorAll<HTMLElement>('.event-menu__item') ?? []);
    if (links.length === 0) return;
    e.preventDefault();
    const i = links.indexOf(document.activeElement as HTMLElement);
    const next = e.key === 'ArrowDown' ? (i + 1) % links.length : (i <= 0 ? links.length - 1 : i - 1);
    links[next].focus();
  };

  return (
    <div className="event-menu" ref={wrap} onKeyDown={onKeyDown}>
      <button
        ref={button}
        type="button"
        className="back event-menu__button"
        aria-label="Event menu"
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="more" />
      </button>
      {open && (
        <nav className="event-menu__panel" aria-label="Event menu">
          {items.map((it) => (
            <NavLink key={it.to} to={it.to} className="event-menu__item">
              <span className={`event-menu__icon tint-${it.tint}`}><Icon name={it.icon} /></span>
              <span className="event-menu__label">{it.label}</span>
              <Icon name="arrow" className="event-menu__go" />
            </NavLink>
          ))}
        </nav>
      )}
    </div>
  );
}
