// A miniature of the island at the foot of the notes sidebar.
export default function IslandStamp() {
  return (
    <svg className="islandStamp" viewBox="0 0 180 110" aria-hidden="true">
      <defs>
        <linearGradient id="stampSky" x2="0" y2="1">
          <stop stopColor="var(--sky)" />
          <stop offset="1" stopColor="var(--horizon)" />
        </linearGradient>
      </defs>
      <path fill="url(#stampSky)" d="M0 0H180V110H0z" />
      <circle cx="131" cy="32" r="15" fill="#fff3bb" />
      <circle className="stampShadow" cx="137" cy="26" r="14" fill="var(--sky)" />
      <g
        className="stampBirds"
        fill="none"
        stroke="var(--bird)"
        strokeLinecap="round"
        strokeWidth="1.5"
      >
        <path d="M77 30q5 -2 8 3q1 -5 7 -6M102 18q4 0 6 3q1 -4 5 -4M103 38q3 -1 6 2q1 -4 5 -4" />
      </g>
      <path fill="var(--sea)" d="M0 67h180v43H0z" />
      <path fill="var(--distant)" d="M93 67q11 -6 30 -6l23 -6 17 1 17 -7v21z" />
      <path
        className="stampGlints"
        stroke="#fff9cc"
        strokeLinecap="round"
        opacity=".84"
        strokeWidth="1.6"
        d="M121 72h17m-29 4h18m8 1h9m-19 4h12m-27 3h11m18 6h20m-63 8h22m10 -4h10"
      />
      <path fill="var(--rock)" d="M0 60l16 -7 23 3 10 4 21 3 11 11 14 3 8 7 -103 17" />
      <path fill="var(--grass)" d="M0 57q17 -11 44 0l12 4 12 -2 13 12 -32 -5 -22 4 -27 -3" />
      <path fill="#fff9e7" d="M35 60l4 -31h13l4 32z" />
      <path fill="#cfd6dd" d="M48 31h4l4 30h-8z" />
      <path fill="#d5473c" d="M38 37h15l1 7H37zM36 23l10 -7 9 7z" />
      <path fill="#263c53" d="M36 29h19v3H36zM39 23h13v6H39zM42 51h4v9h-4z" />
      <path className="stampLamp" fill="#ffdb78" d="M41 24h9v5h-9z" />
      <path fill="#fffaf0" d="M13 59V48h15v11zM150 83l8 -13v13zM160 83V73l6 10z" />
      <path fill="#c34537" d="M10 49l8 -7h13l-4 7zM148 85h20l-4 3h-12z" />
      <path fill="var(--shore)" d="M0 68q35 -4 71 15l24 2 10 6 23 6 14 13H0z" />
      <path opacity=".8" stroke="#fff" strokeLinecap="round" d="M63 76h13m75 22h16m-114 -14h25" />
    </svg>
  )
}
