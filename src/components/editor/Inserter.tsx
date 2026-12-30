import { Plus } from 'lucide-react'

/** Entre deux sections : un trait s'étire au survol et le « + » s'ouvre pour en glisser une nouvelle ici */
export function Inserter({ onAdd, first }: { onAdd: () => void; first?: boolean }) {
  return (
    <div className={`inserter${first ? ' first' : ''}`}>
      <button onClick={onAdd} aria-label={first ? 'Ajouter une section au début' : 'Ajouter une section ici'}>
        <Plus size={14} />
        <span>Ajouter une section</span>
      </button>
    </div>
  )
}
