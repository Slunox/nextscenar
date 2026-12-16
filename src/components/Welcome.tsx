import { motion } from 'motion/react'
import { CalendarDays, MonitorPlay, PenLine, Plus, Upload } from 'lucide-react'

const STEPS = [
  { Icon: Plus, title: 'Choisis un format', text: 'Avis de série, top 5, actu… la fiche arrive avec son plan tout prêt.' },
  { Icon: PenLine, title: 'Écris ton script', text: 'Section par section, avec la durée à l’oral estimée au fil de l’eau.' },
  { Icon: CalendarDays, title: 'Planifie le tournage', text: 'Glisse tes fiches de colonne en colonne et pose une date au calendrier.' },
  { Icon: MonitorPlay, title: 'Tourne', text: 'Le prompteur fait défiler ton texte pendant que tu enregistres.' },
]

/** Premier lancement : ce que fait l'appli, en quatre étapes */
export function Welcome({ onCreate, onImport }: { onCreate: () => void; onImport: () => void }) {
  return (
    <motion.section className="welcome" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 220, damping: 26 }}>
      <div className="welcome-head">
        <h2>Bienvenue dans ton studio 🎬</h2>
        <p className="muted">De l’idée à la vidéo publiée, tout au même endroit.</p>
      </div>
      <ol className="welcome-steps">
        {STEPS.map(({ Icon, title, text }, i) => (
          <motion.li key={title} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 * i + 0.1 }}>
            <span className="welcome-icon">
              <Icon size={18} />
            </span>
            <strong>
              {i + 1}. {title}
            </strong>
            <span className="muted">{text}</span>
          </motion.li>
        ))}
      </ol>
      <div className="welcome-actions">
        <button className="btn primary" onClick={onCreate}>
          <Plus size={16} /> Créer ma première fiche
        </button>
        <button className="btn ghost" onClick={onImport}>
          <Upload size={15} /> Importer une sauvegarde
        </button>
      </div>
    </motion.section>
  )
}
