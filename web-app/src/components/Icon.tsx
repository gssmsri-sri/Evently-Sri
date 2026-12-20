/** Line icons on a 24px grid, drawn with currentColor so they follow the theme. Replaces emoji. */
const PATHS = {
  home: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M8 3v4M16 3v4M3 10h18" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  bell: <><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9z" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0z" /></>,
  users: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.3A6.5 6.5 0 0 1 21.5 20" /></>,
  folder: <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
  cake: <><path d="M4 21h16M5 21v-6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v6" /><path d="M5 17c2 1.4 3.4 1.4 5.2 0s3.2-1.4 4.6 0 3 1.4 4.200 0" /><path d="M12 13V9M12 6.2c.8-.8.8-1.6 0-2.4-.8.8-.8 1.6 0 2.4z" /></>,
  heart: <path d="M12 20s-7.5-4.5-7.5-10.2A4.2 4.2 0 0 1 12 7.4a4.2 4.2 0 0 1 7.5 2.4C19.5 15.5 12 20 12 20z" />,
  house: <><path d="M3 11 12 4l9 7" /><path d="M5 9.5V20h14V9.5" /><path d="M12 17s-2.8-1.7-2.8-3.7a1.5 1.5 0 0 1 2.8-.7 1.5 1.5 0 0 1 2.8.7c0 2-2.8 3.7-2.8 3.7z" /></>,
  plane: <><path d="M21 3 3 10.5l7 3 3 7z" /><path d="M10 13.5 21 3" /></>,
  party: <><path d="m4 20 3.5-10 6.5 6.5z" /><path d="M12 4v2M19 5l-1.5 1.5M20 12h-2M15.500 9.500c1-1 1.500-2.200 1.500-3.500" /></>,
  spark: <path d="M12 3l2 5.5L19.500 10.500 14 12.500 12 18l-2-5.500-5.500-2L10 8.500z" />,
  chat: <path d="M21 12a8 8 0 0 1-11.500 7.200L4 20l1.100-4.400A8 8 0 1 1 21 12z" />,
  image: <><rect x="3" y="4" width="18" height="16" rx="3" /><circle cx="9" cy="10" r="1.8" /><path d="m4 18 5-5 4 4 3-3 4 4" /></>,
  tasks: <><rect x="5" y="4" width="14" height="17" rx="3" /><path d="M9 3h6v3H9zM9 13l2 2 4-4" /></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="3" /><path d="m4 8 8 6 8-6" /></>,
  live: <path d="M13 2 4 14h7l-1 8 9-12h-7z" />,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  eye: <><path d="M2 12s3.600-6.500 10-6.500S22 12 22 12s-3.600 6.500-10 6.500S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  baby: <><circle cx="12" cy="12" r="9" /><path d="M9 14.500c1.700 1.600 4.300 1.600 6 0M9.500 10h.01M14.500 10h.01" /></>,
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg
      className={`icon${className ? ` ${className}` : ''}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {PATHS[name]}
    </svg>
  );
}
