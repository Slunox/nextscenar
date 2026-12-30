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
  await page.getByRole('button', { name: 'Ajouter une section ici' }).click()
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
  await expect(page.locator('.tone-gauge')).toContainText('100 %')
  await block(1).getByTitle('Avis : Neutre').click()
  await block(1).getByRole('button', { name: 'Négatif', exact: true }).click()
  await expect(page.locator('.tone-gauge')).toContainText('Équilibré')
  await block(0).getByTitle('Marquer comme spoiler').click()
  await expect(block(0)).toHaveClass(/spoiler/)
  await block(0).getByTitle('Supprimer la section').click()
  await expect(page.locator(titles)).toHaveCount(1)
  await page.getByRole('button', { name: 'Annuler' }).click()
  await expect(page.locator(titles).nth(0)).toHaveValue('Un')
  await expect(block(0)).toHaveClass(/tone-positive/)
})
