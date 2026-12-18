import { useEffect } from 'react'
import { Mic, MicOff } from 'lucide-react'
import { dictationSupported, spokenEntries, startDictation, stopDictation, useDictation } from '../dictation'

/** bouton micro : chaque phrase reconnue est passée à `onEntry` */
export function DictateButton({ id, onEntry, title, className = 'btn ghost sm icon' }: { id: string; onEntry: (text: string) => void; title: string; className?: string }) {
  const live = useDictation((s) => s.active === id)
  useEffect(() => () => stopDictation(id), [id])
  if (!dictationSupported()) return null
  return (
    <button
      className={`${className} mic${live ? ' live' : ''}`}
      title={live ? 'Arrêter la dictée' : title}
      aria-pressed={live}
      onClick={(e) => {
        e.stopPropagation()
        if (live) stopDictation(id)
        else startDictation(id, (phrase) => spokenEntries(phrase).forEach(onEntry))
      }}
    >
      {live ? <MicOff size={15} /> : <Mic size={15} />}
    </button>
  )
}

/** ce qui est en train d'être entendu, sous le bouton */
export function DictationLive({ id, hint }: { id: string; hint: string }) {
  const live = useDictation((s) => s.active === id)
  const interim = useDictation((s) => (s.active === id ? s.interim : ''))
  if (!live) return null
  return (
    <div className="dictating" aria-live="polite">
      <span className="rec-dot" />
      {interim || hint}
    </div>
  )
}
