/** Amène à la première question sans réponse */
export const showMissing = (id: string) =>
  requestAnimationFrame(() => {
    const el = document.querySelector<HTMLElement>(`[data-q="${id}"]`)
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    el?.querySelector<HTMLElement>('input, button')?.focus({ preventScroll: true })
  })
