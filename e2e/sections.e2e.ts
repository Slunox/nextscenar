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

test('sous-blocs : ajout, avis hérité, plan, lecture et annulation', async ({ page }) => {
  await seed(page, [{ id: 'a', title: 'Arcane', sections: [{ title: 'Points forts', content: '<p>Deux raisons.</p>', tone: 'positive' }, sections[1]] }])
  await page.locator('.kcard-title').click()
  const block = page.locator('.sections .section').first()
  await block.getByRole('button', { name: 'Sous-bloc' }).click()
  await expect(block.locator('.sub-title')).toBeFocused()
  await page.keyboard.type('La musique')
  await page.keyboard.press('Enter') // passe au texte
  await page.keyboard.type('Elle raconte tout.')
  await block.getByRole('button', { name: 'Ajouter un sous-bloc' }).click()
  await expect(block.locator('.sub')).toHaveCount(2)
  await page.keyboard.type('Les visages')
  await expect(page.locator('.tone-head b')).toHaveText('+2')
  await expect(page.locator('.outline-sub')).toHaveText(['La musique', 'Les visages'])
  await block.getByTitle('Monter le sous-bloc').nth(1).click()
  await expect(page.locator('.outline-sub')).toHaveText(['Les visages', 'La musique'])
  await block.getByTitle('Supprimer le sous-bloc').first().click()
  await expect(block.locator('.sub')).toHaveCount(1)
  await page.getByRole('button', { name: 'Annuler' }).click()
  await expect(page.locator('.outline-sub')).toHaveText(['Les visages', 'La musique'])
  // l'avis de la section entraîne les sous-blocs qui le partagent
  await block.locator('.section-rail .tone-pick > button').click()
  await block.locator('.section-rail').getByRole('button', { name: 'Négatif', exact: true }).click()
  await expect(page.locator('.tone-head b')).toHaveText('−2')
  await page.getByRole('button', { name: 'Lecture', exact: true }).click()
  await expect(page.locator('.r-section.item h2')).toHaveText(['Les visages', 'La musique'])
  await expect(page.locator('.r-section.item .r-body')).toHaveText(['Elle raconte tout.'])
  // les sous-blocs sont dans l'ensemble titré « Points forts », annoncé une seule fois
  const cluster = page.locator('.r-cluster')
  await expect(cluster).toHaveCount(1)
  await expect(cluster.locator('.r-cluster-title')).toHaveText('Points forts')
  await expect(cluster.locator('.r-items .r-section.item')).toHaveCount(2)
  await expect(page.locator('.r-section h2', { hasText: 'Points forts' })).toHaveCount(0)
  // une par une : le titre du bloc est rappelé
  await page.getByTitle('Options d’affichage').click()
  await page.getByRole('radio', { name: 'Une par une' }).click()
  await page.keyboard.press('Escape')
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.r-group')).toHaveText('Points forts 1/2')
  await page.keyboard.press('Escape')
  await page.getByTitle('Prompteur', { exact: true }).click()
  await expect(page.locator('.p-section h2')).toHaveText(['Points forts', 'Les visages', 'La musique', 'Deux'])
})
