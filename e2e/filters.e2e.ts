import { expect, test } from '@playwright/test'
import { seed } from './helpers'

const LABELS = ['Duel', 'Top acteurs', 'Coup de gueule', 'Réaction trailer', 'Quiz ciné', 'Théorie de fans', 'Récap de saison', 'Coulisses', 'Débat', 'Rétrospective', 'Format court', 'Interview', 'Box-office', 'Anecdotes']
const sections = [{ title: 'Intro', content: '' }]
/** une fiche par modèle créé puis supprimé, deux pour « Avis de film » ; aucune pour les autres modèles d'origine */
const cards = [
  ...LABELS.map((label, i) => ({ id: `c${i}`, title: `Fiche ${label}`, categoryId: `m${i}`, look: { label, emoji: '✨', color: '#7c5cff' }, sections })),
  { id: 'f1', title: 'Dune', categoryId: 'movie-review', sections },
  { id: 'f2', title: 'Alien', categoryId: 'movie-review', sections },
]

for (const [name, width] of [['ordinateur', 1280], ['téléphone', 390]] as const)
  test(`filtres par modèle, ${name} : ceux qui tiennent, les autres dans « Plus »`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await seed(page, cards)
    const bar = page.locator('.chips')
    const chips = bar.locator('> button.chip')
    const more = bar.getByTitle('Autres modèles')
    // les modèles sans fiche n'ont pas de filtre ; ceux de la bibliothèque passent en premier
    await expect(chips.nth(1)).toContainText('Avis de film')
    await expect(chips.filter({ hasText: 'Avis de série' })).toHaveCount(0)
    // la barre se recale quand la police a fini de charger
    const inside = () => bar.evaluate((e) => Math.max(...[...e.querySelectorAll(':scope > .chip, :scope > .more-filter')].map((x) => x.getBoundingClientRect().right)) <= e.getBoundingClientRect().right + 1)
    await expect.poll(inside).toBe(true)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

    // recherche dans « Plus », sans tenir compte des accents
    await more.click()
    await page.getByPlaceholder('Chercher un modèle…').fill('anec')
    const menu = bar.locator('.tag-menu')
    const box = (await menu.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(width)
    await menu.getByRole('button', { name: /Anecdotes/ }).click()
    await expect(page.locator('.kcard-title')).toHaveText(['Fiche Anecdotes'])
    // le filtre actif reste sur la ligne
    await expect(chips.filter({ hasText: 'Anecdotes' })).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(inside).toBe(true)

    await more.click()
    await page.keyboard.press('Escape')
    await expect(menu).toHaveCount(0)
    await bar.getByRole('button', { name: 'Tout', exact: true }).click()
    await expect(page.locator('.kcard-title')).toHaveCount(cards.length)

    // la dernière fiche d'un modèle filtré disparaît : son filtre aussi, et le tableau revient
    await chips.nth(2).click()
    await page.locator('.kcard-title', { hasText: 'Duel' }).click()
    await page.locator('.editor').getByTitle('Supprimer la fiche').click()
    await expect(page.locator('.kcard-title')).toHaveCount(cards.length - 1)
    await expect(chips.filter({ hasText: 'Duel' })).toHaveCount(0)
  })
