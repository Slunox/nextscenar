import { expect, test } from '@playwright/test'
import { seed } from './helpers'

const cards = [
  { id: 'a', title: 'Arcane saison 2', sections: [{ title: 'Accroche', content: '<p>Une série dont tout le monde parle.</p>' }] },
  { id: 'b', title: 'Severance : la théorie', status: 'idea', sections: [{ title: 'Intro', content: '<p>Et si Lumon mentait ?</p>' }] },
]

test('accueil d’une appli vide', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await expect(page.getByText('Créer ma première fiche')).toBeVisible()
})

test('écrire dans une fiche, le texte est gardé', async ({ page }) => {
  await seed(page, cards)
  await page.locator('.kcard-title', { hasText: 'Arcane' }).click()
  const pm = page.locator('.section .ProseMirror').first()
  await pm.click()
  await page.keyboard.press('End')
  await page.keyboard.type(' Et à raison.')
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.nextscenar).state.cards.find((c: { id: string }) => c.id === 'a').sections[0].content))
    .toContain('Et à raison.')
})

test('palette Ctrl+K : ouvrir une fiche et changer de thème', async ({ page }) => {
  await seed(page, cards)
  await page.keyboard.press('Control+k')
  await page.keyboard.type('severance')
  await page.keyboard.press('Enter')
  await expect(page.locator('.editor')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Control+k')
  await page.keyboard.type('theme clair')
  await page.keyboard.press('Enter')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
})

test('recherche dans le texte, sans accents', async ({ page }) => {
  await seed(page, cards)
  await page.locator('.search input, input[type=search]').first().fill('lumon')
  await expect(page.locator('.kcard')).toHaveCount(1)
  await expect(page.locator('.kcard-snippet mark')).toHaveText('Lumon')
})

test('Échap ferme la fenêtre du dessus, pas la fiche', async ({ page }) => {
  await seed(page, cards)
  await page.locator('.kcard-title', { hasText: 'Arcane' }).click()
  await page.getByTitle('Historique des versions').click()
  const history = page.getByRole('heading', { name: 'Historique' })
  await expect(history).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(history).toHaveCount(0)
  await expect(page.locator('.editor')).toBeVisible()
})
