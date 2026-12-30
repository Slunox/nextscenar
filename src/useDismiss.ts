import { useEffect, type RefObject } from 'react'

/** Referme un menu ouvert : clic en dehors de `ref`, ou Échap */
export function useDismiss(open: boolean, setOpen: (open: false) => void, ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!open) return
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', esc)
    }
  }, [open, setOpen, ref])
}
