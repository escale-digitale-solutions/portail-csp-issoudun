const paths = {
  search:'<circle cx="10.5" cy="10.5" r="6.8"/><path d="m16 16 5 5"/>',
  copy:'<rect x="8" y="8" width="13" height="13" rx="2.5"/><path d="M4.5 16A2.5 2.5 0 0 1 3 13.7V5.5A2.5 2.5 0 0 1 5.5 3h8.2A2.5 2.5 0 0 1 16 4.5"/>',
  alert:'<path d="M10.3 4a2 2 0 0 1 3.4 0l8 13.5A2 2 0 0 1 20 20.5H4a2 2 0 0 1-1.7-3Z"/><path d="M12 9v4m0 3.5v.1"/>',
  sliders:'<path d="M3 7h3m5 0h10M3 17h10m5 0h3"/><circle cx="8.5" cy="7" r="2.5"/><circle cx="15.5" cy="17" r="2.5"/>',
  mail:'<rect x="2" y="4.5" width="20" height="15" rx="3"/><path d="m3 6 9 7 9-7"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14m-8 4v6m4-6v6"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2 6M20 4v7h-7"/>',
  pager: '<rect x="3" y="7" width="18" height="12" rx="3"/><rect x="6" y="10" width="9" height="5" rx="1"/><path d="M18 11h.01M18 15h.01M7 7V5h8v2"/>',
  radio: '<rect x="7" y="6" width="10" height="16" rx="2"/><path d="M9 6V2m6 4V4M10 14h4m-4 3h4"/><rect x="10" y="9" width="4" height="3" rx=".5"/>',
  vehicleRadio: '<rect x="2" y="8" width="15" height="10" rx="2"/><rect x="5" y="11" width="7" height="3" rx=".5"/><path d="M14 12h.01M5 16h5m7-1c1 5 5 5 4 0"/><rect x="19" y="5" width="3" height="10" rx="1"/>',
  computer: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M12 17v4m-5 0h10"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  report: '<path d="M4 10v4h4l10 5V5L8 10zm4 4 2 6m11-11v6"/>',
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

// Larger, two-tone equipment illustrations for the material selector.
const equipment = {
  bip: `
    <ellipse cx="26" cy="37" rx="19" ry="2.3" fill="#133469" fill-opacity=".12" stroke="none"/>
    <path d="M12 12V8a2 2 0 0 1 2-2h18a2 2 0 0 1 2 2v4" fill="#476992"/>
    <path d="M37 11V8h5v3" fill="#ff503c"/>
    <rect x="5" y="10" width="42" height="26" rx="6" fill="#163a89"/>
    <rect x="5" y="10" width="42" height="23.5" rx="5.5" fill="#2869e9"/>
    <path d="M8 15q0-2.5 3-2.5h22" stroke="#75b6ff" stroke-width="1.3"/>
    <rect x="9.5" y="15" width="25.5" height="13.5" rx="2.5" fill="#c6efff"/>
    <path d="M12 16h10l-8 13h-2Z" fill="#f3fbff" stroke="none"/>
    <path d="M14 19.5h5v4h-5zm0 0 2.5 2 2.5-2" stroke-width="1.15"/>
    <path d="M23 20h8m-8 3.5h5" stroke="#355789" stroke-width="1.6"/>
    <path d="M40.5 16v4" stroke="#a9d8ff" stroke-width="2.7"/>
    <circle cx="40.5" cy="27.3" r="2.5" fill="#ff6743" stroke-width="1.35"/>`,
  tph: `
    <ellipse cx="26" cy="41" rx="12" ry="1.8" fill="#133469" fill-opacity=".12" stroke="none"/>
    <g transform="rotate(-7 26 24)">
      <path d="M19 13V4a1.5 1.5 0 1 1 3 0v9m6-1V8h5v4" fill="#294971"/>
      <path d="M14.4 17h2.7v7h-2.7z" fill="#ff503c"/>
      <path d="M27.5 12V9.5h6V12" fill="#ff503c" stroke-width="1.2"/>
      <rect x="17" y="11.5" width="20" height="29" rx="4" fill="#274b7a"/>
      <path d="M19.5 19v-3q0-2 2-2h6" stroke="#618fc4" stroke-width="1.5"/>
      <path d="M34 14v20a4 4 0 0 1-4 4h-9" stroke="#193357" stroke-width="3"/>
      <path d="M22 16.8h7m-7 3.3h9" stroke="#0f2749" stroke-width="1.8"/>
      <circle cx="32.5" cy="16.5" r="1.8" fill="#ff6047" stroke="none"/>
      <rect x="20.5" y="23" width="12.5" height="6.8" rx="1.5" fill="#aaecff" stroke-width="1.5"/>
      <path d="m22 28 3-4h3l-3 4z" fill="#f3ffff" stroke="none"/>
      <path d="M22 33h1m3.3 0h1m3.3 0h1M22 36h1m3.3 0h1m3.3 0h1" stroke="#b3d1f6" stroke-width="1.7"/>
    </g>`,
  ber: `
    <ellipse cx="24" cy="37.5" rx="17.5" ry="2" fill="#133469" fill-opacity=".12" stroke="none"/>
    <path d="M27 27v4c0 10 16 10 16 0v-4" stroke-width="2.3"/>
    <rect x="2.5" y="10" width="31.5" height="20" rx="4" fill="#193452"/>
    <rect x="2.5" y="10" width="31.5" height="17.5" rx="3.5" fill="#345889"/>
    <path d="M6 12.5h15" stroke="#6b9ed4" stroke-width="1.3"/>
    <rect x="6" y="14.5" width="16" height="7.5" rx="1.5" fill="#b9ebff" stroke-width="1.5"/>
    <path d="M9 20v-.7m3 .7v-1.6m3 1.6v-2.5m3 2.5v-3.5" stroke="#316496" stroke-width="1.5"/>
    <circle cx="28" cy="18.2" r="3.4" fill="#172f54"/>
    <path d="m28 18 1.3-2.2" stroke="#edf9ff" stroke-width="1.45"/>
    <path d="M7 24.7h2" stroke="#ff6743"/>
    <path d="M13 24.7h2m4 0h2" stroke="#c6e8ff"/>
    <path d="M27 25v4" stroke="#142d50" stroke-width="3"/>
    <g transform="rotate(8 43 20)">
      <path d="M37 12q0-3 3-3h6q3 0 3 3v6l-2 4v5q0 2-2 2h-4q-2 0-2-2v-5l-2-4z" fill="#284c7b"/>
      <path d="M40 13h6m-6 3h6m-5 3h4" stroke="#a3c6ec" stroke-width="1.5"/>
      <path d="M37 13v4" stroke="#ff6743"/>
    </g>`,
  it: `
    <ellipse cx="26" cy="39" rx="16" ry="2.1" fill="#133469" fill-opacity=".12" stroke="none"/>
    <path d="m22 30-1.6 7h11.2L30 30Z" fill="#98b9e2"/>
    <path d="M21.5 32h9" stroke="#496d9e"/>
    <rect x="5" y="5" width="42" height="26.5" rx="3.8" fill="#d2e6ff"/>
    <path d="M5 26V9q0-4 4-4h34q4 0 4 4v17Z" fill="#173864"/>
    <path d="M8 8h36v15.5H8Z" fill="#2969e8" stroke="none"/>
    <path d="M8 8h32L8 22Z" fill="#4a93fe" stroke="none"/>
    <path d="M8 8h16L8 15Z" fill="#80bfff" stroke="none"/>
    <path d="m44 14-21 9.5h21Z" fill="#1a51c0" stroke="none"/>
    <path d="M24.5 28.7h3" stroke="#4f719c" stroke-width="1.6"/>
    <path d="M16 38q0-2 2-2h16q2 0 2 2v.6H16Z" fill="#c5dcf8"/>`,
  other: `
    <ellipse cx="26" cy="38" rx="20" ry="2" fill="#133469" fill-opacity=".12" stroke="none"/>
    <path d="M17 15V9q0-3 3-3h12q3 0 3 3v6h-4v-5H21v5Z" fill="#32577e"/>
    <rect x="6" y="15" width="40" height="22" rx="3.5" fill="#ed4933"/>
    <path d="M7 31q0 2.5 3 2.5h32q3 0 3-2.5v3q0 2-3 2H10q-3 0-3-2Z" fill="#c32c2e" stroke="none"/>
    <path d="M5 22v-5l4-4h34l4 4v5Z" fill="#ff6245"/>
    <path d="M10 15.5h27" stroke="#ffad8b" stroke-width="1.4"/>
    <path d="M7 23h38" stroke-width="2"/>
    <path d="M12 20h6v7h-6zm22 0h6v7h-6z" fill="#ffe2a2" stroke-width="1.5"/>
    <path d="M14.4 24.5h1.2m20.8 0h1.2" stroke-width="1.3"/>
    <path d="M22 29h8" stroke="#b12d29" stroke-width="2"/>`,
};

export function equipmentIcon(key) {
  const shape = Object.hasOwn(equipment, key) ? equipment[key] : equipment.other;
  return `<svg class="equipment" aria-hidden="true" focusable="false" viewBox="0 0 52 44" fill="none" stroke="#10294a" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${shape}</svg>`;
}
