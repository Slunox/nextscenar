import type { Card } from './types'
import { cardWords, formatDuration, sectionWords } from './store'
import { getStatus } from './templates'
import { cardLook } from './library'
import { timecode } from './youtube'

/**
 * Impression / PDF du script : une page propre (texte noir, titres de sections, durées),
 * le reste de l'appli est masqué le temps de l'impression. « Enregistrer en PDF » se choisit
 * dans la fenêtre d'impression du navigateur.
 */
export function printScript(card: Card, wpm: number) {
  document.getElementById('print-root')?.remove()
  const root = document.createElement('article')
  root.id = 'print-root'
  const el = (tag: string, text?: string, cls?: string) => {
    const n = document.createElement(tag)
    if (text) n.textContent = text
    if (cls) n.className = cls
    return n
  }

  const words = cardWords(card)
  const cat = cardLook(card)
  root.append(el('h1', card.title))
  const meta = [
    `${cat.label} · ${getStatus(card.status).label}`,
    `${words} mots · ≈ ${formatDuration(words, wpm)} à l’oral`,
    card.targetMinutes ? `durée visée ${String(card.targetMinutes).replace('.', ',')} min` : '',
    card.shootDate ? `tournage le ${new Date(card.shootDate + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}` : '',
  ].filter(Boolean)
  root.append(el('p', meta.join(' · '), 'print-meta'))
  const m = card.media
  if (m) root.append(el('p', `${m.title}${m.year ? ` (${m.year})` : ''}${m.creators?.length ? ` — ${m.creators.slice(0, 2).join(', ')}` : ''}`, 'print-media'))

  let t = 0
  for (const s of card.sections) {
    const n = sectionWords(s)
    if (!n && !s.media && !s.items?.length) continue
    const sec = el('section')
    const h = el('h2', s.title + (s.spoiler ? ' — spoiler' : ''))
    h.append(el('span', `${timecode(t)} · ≈ ${formatDuration(n, wpm)}`, 'print-time'))
    sec.append(h)
    const body = el('div', undefined, 'print-body')
    // le texte des sections vient de l'éditeur de l'appli (HTML de TipTap)
    body.innerHTML = s.content
    sec.append(body)
    s.items?.forEach((i) => {
      const sub = el('div', undefined, 'print-body print-sub')
      sub.innerHTML = i.content
      sec.append(sub)
    })
    root.append(sec)
    t += (n / wpm) * 60
  }

  if (card.checklist.length) {
    const box = el('section', undefined, 'print-checklist')
    box.append(el('h2', 'Checklist tournage'))
    const ul = el('ul')
    card.checklist.forEach((i) => ul.append(el('li', `${i.done ? '☑' : '☐'} ${i.text}`)))
    box.append(ul)
    root.append(box)
  }

  document.body.append(root)
  document.documentElement.classList.add('printing')
  const title = document.title
  // nom du fichier PDF proposé par le navigateur
  document.title = card.title
  const done = () => {
    root.remove()
    document.documentElement.classList.remove('printing')
    document.title = title
    window.removeEventListener('afterprint', done)
  }
  window.addEventListener('afterprint', done)
  window.print()
}
