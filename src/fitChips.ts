const GAP = 6

/**
 * Filtres à montrer sur la ligne (leurs positions dans la liste) : tous s'ils tiennent,
 * sinon les premiers en laissant la place du bouton « Plus ». Le filtre actif reste
 * toujours visible, à la suite des autres s'il vient de « Plus ».
 */
export function fitChips(widths: number[], room: number, plus: number, active = -1): number[] {
  const all = widths.map((_, i) => i)
  if (widths.reduce((sum, w) => sum + w + GAP, 0) <= room) return all
  const take = (left: number) => {
    let n = 0
    while (n < widths.length && widths[n] + GAP <= left) left -= widths[n++] + GAP
    return all.slice(0, n)
  }
  const left = room - plus - GAP
  const first = take(left)
  if (active < 0 || first.includes(active)) return first
  return [...take(left - widths[active] - GAP), active]
}
