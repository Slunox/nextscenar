import { useId } from 'react'

/** Logo NextScenar : un clap de cinéma dont le corps porte un bouton lecture. */
export function LogoMark({ size = 36, animated = false }: { size?: number; animated?: boolean }) {
  const id = useId().replace(/:/g, '')
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={animated ? 'logo-mark animated' : 'logo-mark'} aria-hidden>
      <defs>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7c5cff" />
          <stop offset=".55" stopColor="#ff4f8b" />
          <stop offset="1" stopColor="#ffb547" />
        </linearGradient>
        <clipPath id={`c${id}`}>
          <rect x="12" y="13" width="40" height="11" rx="3" />
        </clipPath>
      </defs>
      <rect width="64" height="64" rx="16" fill={`url(#g${id})`} />
      <g className="logo-clap">
        <rect x="12" y="13" width="40" height="11" rx="3" fill="#14121f" />
        <g clipPath={`url(#c${id})`} fill="#fff">
          <path d="M14 30 L22 6 L28 6 L20 30Z M26 30 L34 6 L40 6 L32 30Z M38 30 L46 6 L52 6 L44 30Z" />
        </g>
      </g>
      <rect x="12" y="27" width="40" height="25" rx="4" fill="#14121f" />
      <path d="M28 33.5 L39 39.5 L28 45.5Z" fill="#fff" />
    </svg>
  )
}

export function Logo() {
  return (
    <div className="logo">
      <LogoMark animated />
      <div className="logo-text">
        <span className="logo-name">
          Next<b>Scenar</b>
        </span>
        <span className="logo-tag">studio d’écriture vidéo</span>
      </div>
    </div>
  )
}
