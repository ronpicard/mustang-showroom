/** Line icons drawn for this app, 24 units square, in the current text colour. */
const PATHS = {
  parts: 'M4 6h16M4 12h16M4 18h10',
  turntable: 'M4 13c0 2.2 3.6 4 8 4s8-1.8 8-4-3.6-4-8-4c-1.6 0-3.1.2-4.4.7M10 6.5 7.2 9.6l3.6 2',
  lights: 'M13 6h-1.5C7.4 6 5 8.7 5 12s2.4 6 6.5 6H13zM16.5 7.5l3.5-1M16.5 12H20.5M16.5 16.5l3.5 1',
  sound: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11',
  muted: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5',
  about: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 11v5.5M12 7.6v.2',
  close: 'M6 6l12 12M18 6 6 18',
  previous: 'M14.5 5.5 8 12l6.5 6.5',
  next: 'M9.5 5.5 16 12l-6.5 6.5',
  paint: 'M12 3.5c3.5 4 5.5 6.8 5.5 9.8a5.5 5.5 0 0 1-11 0c0-3 2-5.8 5.5-9.8z',
  explode: 'M9.5 9.5h5v5h-5zM7 7 3.5 3.5M17 7l3.5-3.5M7 17l-3.5 3.5M17 17l3.5 3.5M3.5 7V3.5H7M17 3.5h3.5V7M7 20.5H3.5V17M20.5 17v3.5H17',
  open: 'M4 18h16M4 18 17.5 7.5M12 18v-3',
  engine: 'M12 4v8M7.2 6.8a7.5 7.5 0 1 0 9.6 0',
} as const

export type IconName = keyof typeof PATHS

export default function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} />
    </svg>
  )
}
