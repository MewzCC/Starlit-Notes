import { useId } from 'react'

function Paper() {
  return (
    <g transform="rotate(8 80 80)" stroke="#24221e" strokeWidth="3" fill="#fff9e4">
      <path
        className="ink-limb"
        d="M56 108L52 131L40 137M92 108L100 132L114 134M41 74Q17 67 13 93"
        fill="none"
        strokeWidth="5"
      />
      <path
        d="M33 132Q46 126 56 131L56 141L28 141Q26 136 33 132M97 128Q117 124 123 138L96 140Z"
        fill="#f13942"
      />
      <path d="M9 91Q17 84 23 93L27 99Q24 105 19 100Q22 113 13 108Q2 106 9 91" />
      <path
        d="M30 28L95 22L119 44L121 110L105 117L97 113L87 118L78 114L68 119L55 114L44 119L32 114Z"
        strokeWidth="4"
      />
      <path d="M94 22L96 46L119 44Z" fill="#ffc650" />
      <path d="M43 95H107M43 104H85" stroke="#b8c8d8" strokeWidth="2" />
      <path
        d="M48 40V22C48 9 67 9 67 22V40C67 51 54 51 54 40V23"
        fill="none"
        stroke="#ec4036"
        strokeWidth="5"
      />
      <g className="bot-eyes" fill="#24221e" stroke="none">
        <ellipse cx="55" cy="67" rx="4" ry="8" />
        <ellipse cx="87" cy="65" rx="4" ry="8" />
      </g>
      <path d="M65 76Q73 85 80 75" fill="none" />
      <path
        d="M43 78L47 74M50 80L54 76M91 77L95 73M98 78L102 74"
        stroke="#f13942"
        strokeWidth="2.6"
      />
      <g className="bot-pencil">
        <path className="ink-limb" d="M108 82Q125 100 136 74" fill="none" strokeWidth="5" />
        <g transform="rotate(10 138 80)">
          <rect x="131" y="40" width="13" height="61" rx="2" fill="#ffcc41" />
          <rect x="131" y="41" width="13" height="11" rx="1" fill="#f13942" />
          <path d="M131 101L137 116L144 101Z" />
          <path d="M134 110H141L137 117Z" fill="#24221e" />
        </g>
        <path d="M125 76Q124 68 133 71Q145 70 143 80Q150 88 139 91Q122 92 125 76M136 80L143 80" />
      </g>
    </g>
  )
}

function Captain() {
  const id = useId()
  const paint = (key: string) => 'url(#' + id + key + ')'
  const colors = {
    sea: ['#b6f9ea', '#50c5c0', '#136679'],
    gold: ['#fffed9', '#ffd275', '#9d4a17'],
    red: ['#ffaaa3', '#ff5855', '#d1112e', '#950f21'],
    face: ['#4e5965', '#1f2630', '#101520', '#2d3440'],
    tower: ['#a4b9c0', '#f7f0d8', '#fffae8', '#d9c4a3', '#a7927b'],
    stripe: ['#9f3627', '#e75435', '#f04b2f', '#cb311c', '#871f16'],
  }
  return (
    <>
      <defs>
        {Object.entries(colors).map(([key, palette]) => {
          const stops = palette.map((color, i) => (
            <stop key={color} stopColor={color} offset={i / (palette.length - 1)} />
          ))
          return key === 'stripe' || key === 'tower' ? (
            <linearGradient key={key} id={id + key}>
              {stops}
            </linearGradient>
          ) : (
            <radialGradient key={key} id={id + key} cx="35%" cy="18%" r="85%">
              {stops}
            </radialGradient>
          )
        })}
      </defs>
      <ellipse cx="80" cy="132" rx="63" ry="18" fill={paint('sea')} />
      <ellipse
        className="bot-ripple"
        cx="80"
        cy="131"
        rx="49"
        ry="12"
        fill="none"
        stroke="#d8fff7"
        strokeWidth="2"
      />
      <path
        d="M22 124Q14 128 15 133M133 143Q144 140 144 136"
        fill="none"
        stroke="#4db9c9"
        strokeWidth="2"
      />
      <g className="bot-tower">
        <path className="bot-beam" d="M80 28L1 9V55L80 36L159 55V9Z" fill="#ffde80" />
        <rect x="63" y="25" width="34" height="21" rx="4" fill="#583a22" />
        <rect
          className="bot-lamp"
          x="66"
          y="26"
          width="28"
          height="20"
          rx="4"
          fill={paint('gold')}
        />
        <path d="M71 25V45M87 25V45" stroke="#7b413d" strokeWidth="2" />
        <circle cx="80" cy="9" r="4" fill={paint('gold')} />
        <path d="M56 26Q55 21 80 9Q106 20 104 26Z" fill={paint('stripe')} />
        <rect x="53" y="24" width="54" height="4" rx="2" fill={paint('face')} />
        <path d="M58 42L101 42L112 127Q81 143 46 126Z" fill={paint('tower')} />
        <path d="M51 100Q79 110 106 100L109 117Q79 128 48 117Z" fill={paint('stripe')} />
        <g className="bot-wave">
          <path d="M56 102Q33 114 24 83" stroke="#384558" strokeWidth="8" fill="none" />
          <path d="M56 101Q33 112 24 82" stroke="#ca904b" strokeWidth="4" fill="none" />
          <circle cx="23" cy="78" r="11" fill={paint('red')} />
          <circle cx="29" cy="83" r="6" fill={paint('red')} />
          <path d="M9 81L5 84M12 65L7 61M26 60L28 55" stroke="#ed8234" strokeWidth="3" />
        </g>
        <path d="M104 102Q121 101 131 116" stroke="#384558" strokeWidth="8" fill="none" />
        <path d="M104 100Q121 99 131 115" stroke="#ca904b" strokeWidth="4" fill="none" />
        <circle cx="130" cy="117" r="10" fill={paint('red')} />
        <rect x="45" y="47" width="70" height="47" rx="18" fill={paint('tower')} />
        <rect x="40" y="62" width="79" height="20" rx="5" fill={paint('gold')} />
        <rect
          x="51"
          y="53"
          width="52"
          height="36"
          rx="16"
          fill={paint('face')}
          stroke="#b1814e"
          strokeWidth="2"
        />
        <g className="bot-eyes" fill="#ffdc77">
          <rect x="62" y="63" width="7" height="14" rx="4" />
          <rect x="85" y="63" width="7" height="14" rx="4" />
        </g>
        <path d="M73 78Q77 83 81 78" fill="none" stroke="#ffda78" strokeWidth="2" />
        <rect x="42" y="42" width="76" height="9" rx="4" fill={paint('stripe')} />
        <rect x="46" y="40" width="68" height="4" rx="2" fill={paint('face')} />
        <circle cx="79" cy="47" r="6" fill={paint('gold')} />
      </g>
    </>
  )
}
export default function Mascot({ island }: { island: boolean }) {
  return (
    <svg
      className="bot-art"
      viewBox="0 0 160 160"
      aria-hidden="true"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {island ? <Captain /> : <Paper />}
    </svg>
  )
}
