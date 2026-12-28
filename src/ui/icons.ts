const svg = (body: string) => `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
export const ICONS: Record<string, string> = {
  bucket: svg('<path d="M7 7h11l7 6-2 9a5 5 0 0 1-5 4h-6l2-6-7-13Z"/><path d="M12 26l-3 2M16 26l-1 3M20 25l1 3"/>'),
  engine: svg('<path d="M7 12h4l3-3h7v4h4l2 3v7h-4l-3 3H11l-3-3H5v-8"/><path d="M14 5h7M17.500 5v4M17 14l-3 4h4l-3 4"/>'),
  tracks: svg('<rect x="3" y="11" width="26" height="12" rx="6"/><circle cx="9" cy="17" r="2.600"/><circle cx="16" cy="17" r="2.600"/><circle cx="23" cy="17" r="2.600"/><path d="M8 27h3M15 27h3M22 27h3M8 7h3M15 7h3M22 7h3"/>'),
  arm: svg('<path d="M5 27V17L15 6l11 6-2 7"/><path d="M20 19h7l-1 6h-5l-3-3 2-3ZM2 27h8"/><circle cx="15" cy="6" r="2"/><circle cx="5" cy="17" r="2"/>'),
  magnet: svg('<path d="M7 6v10a9 9 0 0 0 18 0V6h-6v10a3 3 0 0 1-6 0V6H7ZM7 11h6M19 11h6"/>'),
  museum: svg('<path d="M4 12 16 5l12 7H4ZM7 12v11M13 12v11M19 12v11M25 12v11M4 27h24M6 23h20"/>'),
  menu: svg('<path d="M6 10h20M6 16h20M6 22h20"/>'),
  coin: svg('<circle cx="16" cy="16" r="11"/><path d="M11 19c0-6 4-8 10-8 0 6-4 9-8 9M11 22c1-4 3-6 6-7"/>'),
  hook: svg('<path d="M16 4v10M16 14a6 6 0 1 1-6 6M12 4h8"/>'),
};
