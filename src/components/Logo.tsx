import logo from '../assets/logo.webp'

/** Logo NextScenar : clap, plume et pellicule (image source : design/logo.webp). */
export function LogoMark({ size = 36, animated = false }: { size?: number; animated?: boolean }) {
  return <img src={logo} width={size} height={size} alt="" className={animated ? 'logo-mark animated' : 'logo-mark'} draggable={false} />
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
