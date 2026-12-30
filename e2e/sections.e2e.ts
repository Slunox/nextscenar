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

test('sous-blocs : texte seul, barre d’outils commune, avis du parent, lecture et prompteur', async ({ page }) => {
  await seed(page, [{ id: 'a', title: 'Arcane', sections: [{ title: 'Points forts', content: '<p>Deux raisons.</p>', tone: 'positive' }, sections[1]] }])
  await page.locator('.kcard-title').click()
  const block = page.locator('.sections .section').first()
  const subs = block.locator('.sub .ProseMirror')
  await block.getByRole('button', { name: 'Sous-bloc' }).click()
  await expect(subs).toBeFocused()
  await page.keyboard.type('La musique')
  await page.keyboard.press('Control+Enter') // sous-bloc suivant
  await expect(subs).toHaveCount(2)
  await expect(subs.nth(1)).toBeFocused()
  await page.keyboard.type('Les visages')
  // une seule barre d'outils : elle agit sur le sous-bloc où l'on écrit
  await expect(block.locator('.toolbar')).toHaveCount(1)
  await page.keyboard.press('Control+a')
  await block.getByTitle('Gras (Ctrl+B)').click()
  await expect(subs.nth(1).locator('strong')).toHaveText('Les visages')
  await expect(block.locator('strong')).toHaveCount(1)
  await subs.nth(0).click()
  await expect(block.getByTitle('Gras (Ctrl+B)')).not.toHaveClass(/on/)
  await expect(page.locator('.tone-head b')).toHaveText('+1') // un bloc = un avis
  await expect(page.locator('.outline-sub')).toHaveText(['1.1La musique', '1.2Les visages'])
  // effacer dans un sous-bloc vide le retire
  await block.getByRole('button', { name: 'Ajouter un sous-bloc' }).click()
  await expect(subs.nth(2)).toBeFocused()
  await page.keyboard.press('Backspace')
  await expect(subs).toHaveCount(2)
  await expect(subs.nth(1)).toBeFocused()
  await block.locator('.sub').nth(1).getByTitle('Monter le sous-bloc').click()
  await expect(subs).toHaveText(['Les visages', 'La musique'])
  await block.locator('.sub').first().hover()
  await block.getByTitle('Supprimer le sous-bloc').first().click()
  await expect(subs).toHaveCount(1)
  await page.getByRole('button', { name: 'Annuler' }).click()
  await expect(subs).toHaveText(['Les visages', 'La musique'])
  await block.getByTitle('Avis : Positif').click()
  await block.getByRole('button', { name: 'Négatif', exact: true }).click()
  await expect(page.locator('.tone-head b')).toHaveText('−1')
  // panneau de droite : replié, et toujours replié après rechargement
  await page.getByTitle('Replier les détails').click()
  await expect(page.locator('.side')).toBeHidden()
  await page.reload()
  await page.locator('.kcard-title').click()
  await expect(page.locator('.side')).toBeHidden()
  await page.getByTitle('Afficher les détails').click()
  await expect(page.locator('.side')).toBeVisible()

  await page.getByRole('button', { name: 'Lecture', exact: true }).click()
  const cluster = page.locator('.r-cluster')
  await expect(cluster.locator('.r-cluster-title')).toHaveText('Points forts')
  await expect(cluster.locator('.r-section.item .r-body')).toHaveText(['Les visages', 'La musique'])
  await expect(cluster.locator('.r-section svg.lucide-frown, .r-section h2')).toHaveCount(0) // avis et titre une seule fois
  await page.getByTitle('Options d’affichage').click()
  await page.getByRole('radio', { name: 'Une par une' }).click()
  await page.keyboard.press('Escape')
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.r-section h2')).toHaveText('Points forts 1/2')
  await page.keyboard.press('Escape')
  await page.getByTitle('Prompteur', { exact: true }).click()
  await expect(page.locator('.p-section')).toHaveCount(4)
  await expect(page.locator('.p-section h2')).toHaveText(['Points forts', 'Deux'])
})

test('film lié : son nom peut remplacer le titre du bloc, avec annulation', async ({ page }) => {
  await seed(page, [{ id: 'a', title: 'Top', sections: [{ title: 'Numéro un', content: '<p>Texte.</p>', media: { type: 'movie', title: 'Dune', year: '2021' } }] }])
  await page.locator('.kcard-title').click()
  const title = page.locator('.section-title')
  const use = page.getByRole('button', { name: 'Utiliser comme titre' })
  await use.click()
  await expect(title).toHaveValue('Dune')
  await expect(use).toHaveCount(0)
  await page.getByRole('button', { name: 'Annuler' }).click()
  await expect(title).toHaveValue('Numéro un')
})
