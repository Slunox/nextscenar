import { tagHue, useTagFilter } from './tagUtils'

/** Pastille de tag ; cliquable pour filtrer */
export function TagPill({ tag, size = 'md', onClick }: { tag: string; size?: 'sm' | 'md'; onClick?: () => void }) {
  const active = useTagFilter((s) => s.tag === tag)
  const setTag = useTagFilter((s) => s.setTag)
  return (
    <button
      type="button"
      className={`tpill ${size}${active ? ' on' : ''}`}
      style={{ ['--h' as string]: tagHue(tag) }}
      title={active ? 'Retirer le filtre' : `Voir les fiches #${tag}`}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation()
        if (onClick) onClick()
        else setTag(active ? null : tag)
      }}
    >
      #{tag}
    </button>
  )
}
