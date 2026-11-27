const paths = {
  ticket:
    '<path d="M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v3a2 2 0 0 0 0 4v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-3a2 2 0 0 0 0-4z"/><path d="M14 7v2m0 3v1m0 3v1"/>',
  list: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M10 9h6m-6 5h6M7 9h.01M7 14h.01"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>',
  user: '<circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>',
  tool: '<path d="M14.5 6.5a5 5 0 0 0-6.1 6.1L3.8 17.2a2.1 2.1 0 0 0 3 3l4.6-4.6a5 5 0 0 0 6.1-6.1l-3.1 3.1-3-3z"/>',
  chart: '<path d="M4 20h17M6 16v-4m5 4V8m5 8V4"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v6l3 2"/>',
  activity: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
  check: '<circle cx="12" cy="12" r="8.5"/><path d="m8 12 3 3 5-6"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  left: '<path d="m15 6-6 6 6 6"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  send: '<path d="m21 3-7 18-4-7-7-4zM10 14 21 3"/>',
  x: '<path d="m6 6 12 12M6 18 18 6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9h.01"/>',
  gear: '<path d="m10 3-.6 2.2-2 .9-2-.9-2 3.4 1.7 1.6-.2 2.5L3 14.3l2 3.5 2.2-.6 2 .9.8 2.9h4l.8-2.9 2-.9 2.2.6 2-3.5-1.9-1.6-.2-2.5 1.7-1.6-2-3.4-2 .9-2-.9L14 3z"/><circle cx="12" cy="12" r="3"/>',
  out: '<path d="M10 4H5v16h5m-1-8h12m-5-5 5 5-5 5"/>',
  print: '<path d="M7 8V3h10v5M7 17H4V9h16v8h-3"/><path d="M7 14h10v7H7z"/>',
  calendar:
    '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4m8-4v4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
};
export const icon = (n) =>
  '<svg class="ic" aria-hidden="true" viewBox="0 0 24 24">' +
  (paths[n] || "") +
  "</svg>";
