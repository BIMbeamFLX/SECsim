/** The app marks on the in-game phone. Each is drawn on the same 40-unit grid. */
const DRAWINGS = {
  // Mapsky's folded chart, with a single route terminating at its marked destination.
  map: `<path class="app-wash" d="m4 10 10-4 12 5 10-4v23l-10 4-12-5-10 4Z"/>
    <path d="m4 10 10-4 12 5 10-4v23l-10 4-12-5-10 4ZM14 7v7m12 11v8"/>
    <path class="app-detail app-trace" pathLength="1" d="m9 24 6-6 5 3 8-8"/><circle class="app-dot" cx="29" cy="12" r="2.4"/> `,
  // A second speech bubble peeks out behind the three typing dots.
  messages: `<path d="M33 14q3 1 3 5v8l1 8-7-4H18q-4 0-5-3"/>
    <path class="app-wash" d="M10 6h15q6 0 6 6v7q0 6-6 6H14l-9 6 1-8q-2-1-2-4v-7q0-6 6-6Z"/>
    <g class="app-dot"><circle cx="11" cy="15.5" r="1.9"/>
      <circle class="app-typing" cx="17.5" cy="15.5" r="1.9"/>
      <circle cx="24" cy="15.5" r="1.9"/></g>`,
  // A week planner with a turned bottom corner and one completed objective.
  missions: `<path class="app-wash" d="M8 7h24v20l-8 8H8Z"/>
    <path d="M8 7h24v20l-8 8H8ZM24 35v-8h8M14 4v6m11-6v6"/>
    <path class="app-detail app-trace" pathLength="1" d="m13 21 4 4 9-10"/>`,
  // A directional pad and two action buttons remain legible to touch and keyboard players.
  controls: `<path class="app-wash" d="M11 11h18c4 0 6 3 7 8l1 7c1 5-2 7-5 4l-5-5H13l-5 5c-3 3-6 1-5-4l1-7c1-5 3-8 7-8Z"/>
    <path d="M11 11h18c4 0 6 3 7 8l1 7c1 5-2 7-5 4l-5-5H13l-5 5c-3 3-6 1-5-4l1-7c1-5 3-8 7-8Z"/>
    <path d="M9 18h8m-4-4v8"/><g class="app-dot"><circle cx="26" cy="20" r="1.7"/><circle class="app-plunger" cx="31" cy="16" r="1.7"/></g>`,
  // Pablo's paddle, its wrapped handle and the ball.
  games: `<path class="app-wash" d="M11 13c3-6 11-10 16-6 6 4 6 11 1 17-4 4-8 4-12 2l-7 9-5-4 8-9c-3-3-3-6-1-9Z"/>
    <path d="M11 13c3-6 11-10 16-6 6 4 6 11 1 17-4 4-8 4-12 2l-7 9-5-4 8-9c-3-3-3-6-1-9Z"/>
    <path class="app-detail" d="m11 17 11 9"/><circle class="app-dot app-ball" cx="33" cy="29" r="3.3"/>`,
  // Three mixer faders echo the volume and quality controls inside the app.
  settings: `<path d="M8 5v7m0 9v14M20 5v30M32 5v5m0 9v16"/>
    <g class="app-wash"><rect x="4" y="12" width="8" height="8" rx="2"/><rect x="28" y="10" width="8" height="8" rx="2"/></g>
    <path d="M5 16h6m18-2h6"/>
    <g class="app-fader"><rect class="app-knob" x="16" y="20" width="8" height="8" rx="2"/><path d="M17 24h6"/></g>`,
  // An open colophon represents both creator credits and map attribution.
  credits: `<path class="app-wash" d="M4 8c6-2 11-1 16 3 5-4 10-5 16-3v23c-6-2-11-1-16 3-5-4-10-5-16-3Z"/>
    <path d="M4 8c6-2 11-1 16 3 5-4 10-5 16-3v23c-6-2-11-1-16 3-5-4-10-5-16-3ZM20 11v23m-12-20 7 2m-7 4 7 2"/>
    <g class="app-leaf"><path class="app-knob" d="M20 11q7-6 16-4v23q-9-2-16 4Z"/><path d="m25 16 7-2m-7 8 7-2"/></g>`,
} as const;

export type PhoneAppId = keyof typeof DRAWINGS;

/** The button's visible label supplies its name. The printed mark is decorative. */
export function phoneAppIcon(id: PhoneAppId): string {
  return `<svg class="phone-app-icon" data-app-icon="${id}" viewBox="0 0 40 40"
    fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"
    stroke-linejoin="round" aria-hidden="true" focusable="false">${DRAWINGS[id]}</svg>`;
}
