const SVG_NS = "http://www.w3.org/2000/svg";

// Minimal geometric vinyl-editorial paths crafted specifically for Ocify.
const PATHS = {
  home: '<path d="M3 10.5L12 3l9 7.5v9.5a1 1 0 0 1-1 1h-5.5v-6.5h-5V21H4a1 1 0 0 1-1-1z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M15.6 15.6L21 21" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
  chart: '<path d="M4 19V11M10 19V5M16 19v-8M21 19v-5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  library: '<rect x="3.5" y="4.5" width="4.5" height="15" rx="1" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="10" y="4.5" width="4.5" height="15" rx="1" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M16.8 5.2l3.8 14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  play: '<path d="M7.5 5.2v13.6L19 12z" fill="currentColor"/>',
  pause: '<rect x="6.5" y="5" width="4" height="14" rx="1" fill="currentColor"/><rect x="13.5" y="5" width="4" height="14" rx="1" fill="currentColor"/>',
  next: '<path d="M5.5 6v12l9.5-6z" fill="currentColor"/><path d="M17.5 6v12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  prev: '<path d="M18.5 6v12L9 12z" fill="currentColor"/><path d="M6.5 6v12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  shuffle: '<path d="M3.5 7h3.2c1.6 0 2.7 1.1 3.9 3.2l2.1 3.6c1 1.7 2.1 2.7 3.7 2.7h4.1M17.5 13.5l3 3-3 3M3.5 16.5h3.2c1.1 0 2-.5 2.8-1.5M14.3 8.8c.8-1.2 1.8-1.8 3.1-1.8h3.1M17.5 4l3 3-3 3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
  repeat: '<path d="M17 4l3 3-3 3M4 11V9a2 2 0 0 1 2-2h14M7 20l-3-3 3-3M20 13v2a2 2 0 0 1-2 2H4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
  repeatOne: '<path d="M17 4l3 3-3 3M4 11V9a2 2 0 0 1 2-2h14M7 20l-3-3 3-3M20 13v2a2 2 0 0 1-2 2H4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><text x="12" y="14.5" text-anchor="middle" font-size="8" font-weight="700" fill="currentColor">1</text>',
  volume: '<path d="M4 9.5h4.2L13 5.5v13l-4.8-4H4z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M16.5 9a4.2 4.2 0 0 1 0 6M19 6.5a7.8 7.8 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  mute: '<path d="M4 9.5h4.2L13 5.5v13l-4.8-4H4z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M16.5 9.5l4.5 5M21 9.5l-4.5 5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  heart: '<path d="M12 19.6S4.5 14.8 4.5 9.4A4.2 4.2 0 0 1 12 6.8a4.2 4.2 0 0 1 7.5 2.6c0 5.4-7.5 10.2-7.5 10.2z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
  heartFill: '<path d="M12 19.6S4.5 14.8 4.5 9.4A4.2 4.2 0 0 1 12 6.8a4.2 4.2 0 0 1 7.5 2.6c0 5.4-7.5 10.2-7.5 10.2z" fill="currentColor"/>',
  plus: '<path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  queue: '<path d="M4 6.5h16M4 11.5h11M4 16.5h9M17.5 12.5v6.5l4.5-3.25z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
  lyrics: '<path d="M5 6h14M5 10.5h11M5 15h14M5 19.5h8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
  eq: '<path d="M6 4v16M12 4v16M18 4v16" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><circle cx="6" cy="9" r="2.2" fill="currentColor"/><circle cx="12" cy="15" r="2.2" fill="currentColor"/><circle cx="18" cy="11" r="2.2" fill="currentColor"/>',
  sun: '<circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  moon: '<path d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
  sidebar: '<rect x="3.5" y="4.5" width="17" height="15" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M9.5 4.5v15" stroke="currentColor" stroke-width="1.6"/>',
  close: '<path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  up: '<path d="M6.5 14.5L12 9l5.5 5.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>',
  down: '<path d="M6.5 9.5L12 15l5.5-5.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>',
  trash: '<path d="M4.5 7h15M9 7V5h6v2M7 7l.8 12h8.4L17 7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
  back: '<path d="M14.5 6L8.5 12l6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  expand: '<path d="M14.5 4.5h5v5M9.5 19.5h-5v-5M19.5 4.5L13.5 10.5M4.5 19.5l6-6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>',
  chevronDown: '<path d="M6 9.5l6 6 6-6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  user: '<circle cx="12" cy="8.5" r="3.6" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M5 19.5c1.4-3.4 4.1-5 7-5s5.6 1.6 7 5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
  logout: '<path d="M10 5H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h4M15 16l4-4-4-4M19 12H9" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>',
  camera: '<path d="M4 8.5A2 2 0 0 1 6 6.5h2.2l1.3-2h5l1.3 2H18a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="12" cy="13" r="3.2" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  cloud: '<path d="M7.5 18.5h9.5a4 4 0 0 0 .8-7.9A5.5 5.5 0 0 0 7.1 8.8 3.8 3.8 0 0 0 7.5 18.5z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
  refresh: '<path d="M20 11a8 8 0 1 0 1.5 4.7M20 5v6h-6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>',
  sparkle: '<path d="M12 3l2.1 6.1L20 11.2l-5.9 2.1L12 19.5l-2.1-6.2L4 11.2l5.9-2.1z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
};

export function createIcon(name, size = 18) {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.innerHTML = PATHS[name] || "";
  return svg;
}

export function setButtonIcon(el, name, size = 18) {
  if (!el) return;
  el.replaceChildren(createIcon(name, size));
}

export const FALLBACK_COVER =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><rect width="240" height="240" fill="#262220"/><circle cx="120" cy="120" r="82" fill="none" stroke="#4D4540" stroke-width="2"/><circle cx="120" cy="120" r="54" fill="none" stroke="#4D4540" stroke-width="1.5"/><circle cx="120" cy="120" r="24" fill="#E86A44"/><circle cx="120" cy="120" r="7" fill="#131110"/></svg>'
  );
