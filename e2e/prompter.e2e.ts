import { expect, test, type Page } from '@playwright/test'
import { para, seed } from './helpers'

const card = {
  id: 'a',
  title: 'Arcane saison 2',
  status: 'ready',
  sections: [
    { title: 'Accroche', content: para(14) },
    { title: 'Verdict', content: '<p>Huit sur dix, imparfaite mais généreuse.</p>' },
  ],
}
const open = async (page: Page) => {
  await seed(page, [card])
  await page.locator('[title="Lancer le prompteur"]').click()
  await expect(page.locator('.prompter')).toBeVisible()
}
const scrollTop = (page: Page) => page.locator('.prompter-scroll').evaluate((e) => e.scrollTop)

test('répétition : Espace fait défiler une longue section, puis passe à la suivante, puis le bilan', async ({ page }) => {
  await open(page)
  await page.getByTitle(/Répétition chronométrée/).click()
  await page.keyboard.press(' ')
  await page.waitForTimeout(2600) // compte à rebours
  let presses = 0
  while (!(await page.locator('.p-summary').count()) && presses < 40) {
    await page.keyboard.press(' ')
    await page.waitForTimeout(450)
    presses++
  }
  await expect(page.locator('.p-summary')).toContainText('Bilan de la répétition')
  expect(presses).toBeGreaterThan(4) // la longue section a demandé plusieurs appuis
})

test('reprise après une pause : le texte remonte et un compte à rebours laisse se replacer', async ({ page }) => {
  await open(page)
  await page.keyboard.press(' ')
  await page.waitForTimeout(2600 + 2500)
  await page.keyboard.press(' ') // pause
  await page.waitForTimeout(400)
  const paused = await scrollTop(page)
  expect(paused).toBeGreaterThan(100)
  await page.keyboard.press(' ') // reprise
  await expect(page.locator('.countdown')).toBeVisible()
  await page.waitForTimeout(600)
  expect(await scrollTop(page)).toBeLessThan(paused - 50)
})

test('Recommencer remet le chrono à zéro tout de suite, même en pause', async ({ page }) => {
  await open(page)
  await page.keyboard.press(' ')
  await page.waitForTimeout(2600 + 2200)
  await page.keyboard.press(' ')
  await expect(page.locator('.p-timer')).not.toContainText('0:00 /')
  await page.keyboard.press('Home')
  await expect(page.locator('.p-timer')).toContainText('0:00')
})

test('prises marquées au clavier : elles apparaissent dans la fiche', async ({ page }) => {
  await open(page)
  await page.keyboard.press('b')
  await page.keyboard.press('x')
  await expect(page.locator('.toast', { hasText: 'Prise ratée' })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.locator('.kcard-title').click()
  await expect(page.locator('.takes li')).toHaveCount(2)
  await expect(page.locator('.takes li.good')).toHaveCount(1)
})
