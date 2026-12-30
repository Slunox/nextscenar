import { expect, test } from '@playwright/test'
import { seed } from './helpers'

const sections = [
  { title: 'Un', content: '<p>Dix mots pour bien peser dans la balance de la fiche.</p>' },
  { title: 'Deux', content: '<p>Dix mots pour bien peser dans la balance de la fiche.</p>' },
]
const titles = '.sections .section-title'

test('ajouter une section entre deux autres ou tout au début, titre prêt à taper', async ({ page }) => {
  await seed(page, [{ id: 'a', title: 'Arcane', sections }])
  await page.locator('.kcard-title').click()
  // l'animation ne part qu'au survol du bouton, pas de toute la largeur
  const add = page.getByRole('button', { name: 'Ajouter une section ici' })
  const box = (await add.boundingBox())!
  await page.mouse.move(box.x - 120, box.y + box.height / 2)
  await page.waitForTimeout(500)
  expect((await add.boundingBox())!.width).toBeLessThan(40)
  await add.hover()
  await expect.poll(async () => (await add.boundingBox())!.width).toBeGreaterThan(120)
  await add.click()
  await expect(page.locator(titles)).toHaveCount(3)
  await expect(page.locator(titles).nth(1)).toBeFocused()
  await page.keyboard.type('Milieu')
  await expect(page.locator(titles).nth(1)).toHaveValue('Milieu')
  await page.getByRole('button', { name: 'Ajouter une section au début' }).click()
  await expect(page.locator(titles).nth(0)).toBeFocused()
  await page.keyboard.type('Début')
  await expect(page.locator(titles).nth(0)).toHaveValue('Début')
  await expect(page.locator(titles).nth(3)).toHaveValue('Deux')
})

test('avis des sections : la balance du plan suit ; une suppression s’annule', async ({ page }) => {
  await seed(page, [{ id: 'a', title: 'Arcane', sections }])
  await page.locator('.kcard-title').click()
  const block = (i: number) => page.locator('.sections .section').nth(i)
  await block(0).getByTitle('Avis : Neutre').click()
  await page.keyboard.press('Escape') // ferme le choix, pas la fiche
  await expect(page.locator('.tone-menu')).toHaveCount(0)
  await block(0).getByTitle('Avis : Neutre').click()
  await page.getByRole('button', { name: 'Positif', exact: true }).click()
  await expect(page.locator('.tone-gauge')).toContainText('+1')
  await block(1).getByTitle('Avis : Neutre').click()
  await block(1).getByRole('button', { name: 'Négatif', exact: true }).click()
  await expect(page.locator('.tone-head b')).toHaveText('0')
  await block(0).getByTitle('Marquer comme spoiler').click()
  await expect(block(0)).toHaveClass(/spoiler/)
  await block(0).getByTitle('Supprimer la section').click()
  await expect(page.locator(titles)).toHaveCount(1)
  await page.getByRole('button', { name: 'Annuler' }).click()
  await expect(page.locator(titles).nth(0)).toHaveValue('Un')
  await expect(block(0)).toHaveClass(/tone-positive/)
})
