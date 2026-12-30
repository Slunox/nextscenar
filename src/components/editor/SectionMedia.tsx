import { Film, Heading, X } from 'lucide-react'
import type { Section } from '../../types'
import { useStore } from '../../store'
import { toast } from '../../notify'

/** Film ou série lié à une section, avec la reprise de son nom comme titre */
export function SectionMedia({ cardId, section, onPick }: { cardId: string; section: Section; onPick: () => void }) {
  const update = useStore((s) => s.updateSection)
  const m = section.media
  if (!m && !section.mediaSlot) return null

  const useName = () => {
    const before = section.title
    update(cardId, section.id, { title: m!.title })
    toast(<>Titre du bloc : <b>{m!.title}</b></>, { label: 'Annuler', run: () => update(cardId, section.id, { title: before }) }, 6000)
  }

  return (
    <div className="section-media">
      {m ? (
        <div className="mini-media">
          <div className="p" style={m.poster ? { backgroundImage: `url("${m.poster}")` } : undefined} />
          <div className="grow">
            <b>{m.title}</b>
            <small>
              {[m.type === 'tv' ? 'Série' : 'Film', m.year, m.type === 'tv' && m.seasons ? `${m.seasons} saisons` : null, m.genres?.slice(0, 2).join(', ')]
                .filter(Boolean)
                .join(' · ')}
            </small>
            {section.title.trim() !== m.title && (
              <button className="use-name" title={`Remplacer le titre du bloc par « ${m.title} »`} onClick={useName}>
                <Heading size={12} /> Utiliser comme titre
              </button>
            )}
          </div>
          <button className="btn ghost sm" onClick={onPick}>
            Changer
          </button>
          <button className="btn ghost sm icon" title="Retirer" onClick={() => update(cardId, section.id, { media: undefined })}>
            <X size={14} />
          </button>
        </div>
      ) : (
        <button className="link-media" onClick={onPick}>
          <Film size={15} /> Lier un film ou une série (TMDB)
        </button>
      )}
    </div>
  )
}
