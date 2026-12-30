import { Film } from 'lucide-react'
import type { MediaInfo, Template, Values } from '../../types'
import { expand, fillHtml, titlePieces, type Fill } from '../../variables'
import { ToneIcon } from '../ToneIcon'

/** Titre dont les valeurs des variables ressortent */
export function Filled({ title, fill }: { title: string; fill: Fill }) {
  return titlePieces(title, fill).map((p, i) =>
    p.id ? (
      <span key={i} className={p.missing ? 'tv-miss' : 'tv-val'}>
        {p.text}
      </span>
    ) : (
      p.text
    ),
  )
}

/** Fiche que donnera le modèle avec ces réponses */
export function CardPreview({ template: t, values, film, title }: { template: Template; values: Values; film?: string; title?: string }) {
  const fill: Fill = { vars: t.vars, values, film }
  const blocks = expand(t, values)
  return (
    <div className="cp" style={{ ['--cat' as string]: t.color }}>
      <div className="cp-title">
        <span className="pill" style={{ ['--c' as string]: t.color }}>
          {t.emoji} {t.label || 'Sans nom'}
        </span>
        <b>{title?.trim() || (t.title ? <Filled title={t.title} fill={fill} /> : <span className="muted">Titre à saisir</span>)}</b>
      </div>
      {blocks.map(({ block, rank }) => {
        const f = { ...fill, rank }
        const linked = block.mediaVar ? (values[block.mediaVar] as MediaInfo | undefined) : undefined
        const items = block.items ?? []
        return (
          <div key={`${block.id}-${rank ?? ''}`} className={`cp-item${block.spoiler ? ' spoiler' : ''}`}>
            {(block.withMedia || block.mediaVar) && (
              <span className="cp-poster" style={linked?.poster ? { backgroundImage: `url("${linked.poster}")` } : undefined}>
                {!linked?.poster && (rank ?? <Film size={14} />)}
              </span>
            )}
            <div className="cp-body">
              <b>
                <span>{block.title ? <Filled title={block.title} fill={f} /> : <span className="muted">Sans titre</span>}</span>
                <ToneIcon tone={block.tone} size={13} />
              </b>
              {block.hint && <em>{block.hint}</em>}
              {/* HTML de l'éditeur de modèles ; un fichier importé est nettoyé à la lecture, les réponses sont échappées */}
              {block.content && <div className="cp-text" dangerouslySetInnerHTML={{ __html: fillHtml(block.content, f, true) }} />}
              {items.map((i) => (
                <div key={i.id} className="cp-text cp-sub" dangerouslySetInnerHTML={{ __html: fillHtml(i.content, f, true) }} />
              ))}
            </div>
          </div>
        )
      })}
      {!blocks.length && <p className="hint">Aucun bloc pour l’instant.</p>}
    </div>
  )
}
