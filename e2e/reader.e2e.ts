import { expect, test, type Page } from '@playwright/test'
import { para, seed } from './helpers'

const card = {
  id: 'a',
  title: 'Arcane',
  sections: [
    { title: 'Accroche', content: `<p>Une <mark>idée forte</mark> pour commencer.</p>${para(6)}` },
    { title: 'La musique', content: '<p>Elle porte tout. Le reste suit.</p>', tone: 'positive', media: { type: 'tv', title: 'Arcane', year: '2021', poster: '/pwa-192x192.png' } },
    { title: 'La fin', content: '<p>Il meurt.</p>', spoiler: true, tone: 'negative' },
    { title: 'Verdict', content: '<p>Huit sur dix.</p>' },
    { title: 'Pas encore écrite', content: '' },
  ],
}
const open = async (page: Page) => {
  await seed(page, [card])
  await page.locator('.kcard-title').click()
  await page.getByRole('button', { name: 'Lecture', exact: true }).click()
  await expect(page.locator('.reader')).toBeVisible()
}
const option = (page: Page, name: string) => page.locator('.reader-row', { hasText: name }).locator('.switch')

test('lecture : taille, titres, repères et spoilers, gardés d’une fois sur l’autre', async ({ page }) => {
  await open(page)
  await expect(page.locator('.r-section')).toHaveCount(4) // la section vide n'encombre pas
  await expect(page.locator('.r-section').nth(1).locator('.r-media img')).toBeVisible()
  await page.getByTitle('Texte plus grand (+)').click()
  await page.keyboard.press('+')
  await expect(page.locator('.reader-text')).toHaveCSS('font-size', '28px')
  await page.getByTitle('Options d’affichage').click()
  await option(page, 'Titres des sections').click()
  await expect(page.locator('.r-section h2', { hasText: 'Accroche' })).toHaveCount(0)
  await option(page, 'Sections spoiler').click()
  await expect(page.locator('.r-section')).toHaveCount(3)
  await option(page, 'Repères seulement').click()
  await expect(page.locator('.r-section').nth(0).locator('li')).toHaveText(['idée forte'])
  await expect(page.locator('.r-section').nth(1).locator('li')).toHaveText(['Elle porte tout. …'])
  // Échap : le panneau, puis la lecture, et la fiche reste ouverte
  await page.keyboard.press('Escape')
  await expect(page.locator('.reader-panel')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.locator('.reader')).toHaveCount(0)
  await expect(page.locator('.editor')).toBeVisible()
  await page.getByRole('button', { name: 'Lecture', exact: true }).click()
  await expect(page.locator('.reader-text')).toHaveCSS('font-size', '28px')
  await expect(page.locator('.r-section')).toHaveCount(3)
})

test('lecture : « C’est dit » passe à la suite et survit à une fermeture', async ({ page }) => {
  await open(page)
  await page.locator('.r-said').first().click()
  await expect(page.locator('.reader-left')).toContainText('1/4')
  await expect(page.locator('.reader-steps button').nth(1)).toHaveClass(/cur/)
  await page.getByTitle('Options d’affichage').click()
  await page.getByRole('radio', { name: 'Une par une' }).click()
  await page.keyboard.press('Escape')
  await expect(page.locator('.r-section h2')).toHaveText(/La musique/)
  await page.keyboard.press('Enter')
  await expect(page.locator('.r-section h2')).toHaveText(/La fin/)
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.r-section h2')).toHaveText(/Verdict/)
  await page.waitForTimeout(200)
  await page.reload()
  await page.locator('.kcard-title').click()
  await page.getByRole('button', { name: 'Lecture', exact: true }).click()
  await expect(page.locator('.reader-left')).toContainText('2/4')
})
