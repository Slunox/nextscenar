import { create } from 'zustand'
import type { ReactNode } from 'react'

/** Messages éphémères (affichés par <Toasts /> dans ui.tsx) et confettis */

export interface Toast {
  id: number
  text: ReactNode
  action?: { label: string; run: () => void }
}

export const useToasts = create<{ list: Toast[] }>(() => ({ list: [] }))
let n = 0

export function toast(text: ReactNode, action?: Toast['action'], ms = 3200) {
  const id = ++n
  useToasts.setState((s) => ({ list: [...s.list, { id, text, action }] }))
  setTimeout(() => useToasts.setState((s) => ({ list: s.list.filter((t) => t.id !== id) })), ms)
}

/** Petite explosion de confettis à une position écran. */
export function burst(x: number, y: number, colors = ['#7c5cff', '#ff4f8b', '#ffb547', '#3fd0c9', '#4ade80']) {
  const host = document.createElement('div')
  host.className = 'burst'
  host.style.left = `${x}px`
  host.style.top = `${y}px`
  for (let i = 0; i < 34; i++) {
    const p = document.createElement('i')
    const a = (Math.PI * 2 * i) / 34 + Math.random() * 0.4
    const d = 60 + Math.random() * 110
    p.style.background = colors[i % colors.length]
    p.style.setProperty('--x', `${Math.cos(a) * d}px`)
    p.style.setProperty('--y', `${Math.sin(a) * d - 40}px`)
    p.style.setProperty('--r', `${Math.random() * 720 - 360}deg`)
    p.style.animationDelay = `${Math.random() * 80}ms`
    if (i % 3 === 0) p.style.borderRadius = '50%'
    host.appendChild(p)
  }
  document.body.appendChild(host)
  setTimeout(() => host.remove(), 1300)
}
