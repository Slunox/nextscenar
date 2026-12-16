import { useMemo } from 'react'
import { Flame, Rocket, Timer, X } from 'lucide-react'
import { cardWords, useStore } from '../store'
import { dayKey, loadActivity, medianIdeaToPublish, publishedPerMonth, writingStreak } from '../stats'
import { Modal } from '../ui'
import { useNow } from '../clock'

const plural = (n: number, one: string, many = one + 's') => `${n} ${n > 1 ? many : one}`

/** Statistiques : rythme de publication, délai idée → vidéo, série d'écriture */
export default function StatsDialog({ onClose }: { onClose: () => void }) {
  const cards = useStore((s) => s.cards)
  const now = useNow()
  const stats = useMemo(() => {
    const months = publishedPerMonth(cards, 6, now)
    const days = loadActivity()
    return {
      months,
      max: Math.max(1, ...months.map((m) => m.count)),
      median: medianIdeaToPublish(cards),
      streak: writingStreak(days, now),
      active30: days.filter((d) => d >= dayKey(now - 29 * 86_400_000)).length,
      published: cards.filter((c) => c.status === 'published').length,
      words: cards.reduce((n, c) => n + cardWords(c), 0),
    }
  }, [cards, now])
  const thisMonth = stats.months[stats.months.length - 1].count

  return (
    <Modal onClose={onClose} width={620}>
      <div className="modal-head">
        <h2>Statistiques</h2>
        <button className="btn ghost icon" onClick={onClose} aria-label="Fermer">
          <X size={18} />
        </button>
      </div>
      <div className="modal-body">
        <div className="stats-tiles">
          <div className="stats-tile">
            <Rocket size={18} />
            <strong>{thisMonth}</strong>
            <span>{thisMonth > 1 ? 'vidéos publiées' : 'vidéo publiée'} ce mois-ci</span>
          </div>
          <div className="stats-tile">
            <Timer size={18} />
            <strong>{stats.median === null ? '—' : plural(Math.max(1, Math.round(stats.median)), 'jour')}</strong>
            <span>de l’idée à la publication (médiane)</span>
          </div>
          <div className="stats-tile">
            <Flame size={18} />
            <strong>{plural(stats.streak, 'jour')}</strong>
            <span>d’écriture d’affilée · {stats.active30} sur les 30 derniers</span>
          </div>
        </div>

        <h4 className="stats-title">Vidéos publiées par mois</h4>
        <div className="stats-bars" role="img" aria-label={stats.months.map((m) => `${m.label} : ${m.count}`).join(', ')}>
          {stats.months.map((m) => (
            <div key={m.key} className="stats-bar">
              <span className="stats-count">{m.count || ''}</span>
              <i style={{ height: `${(m.count / stats.max) * 100}%` }} />
              <span className="stats-month">{m.label}</span>
            </div>
          ))}
        </div>

        <p className="hint" style={{ marginTop: 14 }}>
          {plural(stats.published, 'vidéo publiée', 'vidéos publiées')} au total · {stats.words.toLocaleString('fr-FR')} mots écrits dans tes fiches. Les vidéos comptent à
          partir du jour où tu les passes en « Publié ».
        </p>
      </div>
    </Modal>
  )
}
