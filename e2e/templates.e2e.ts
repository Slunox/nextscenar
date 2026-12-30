import { expect, test, type Page } from '@playwright/test'
import { seed } from './helpers'

const card = { id: 'c1', title: 'Fiche témoin', sections: [{ title: 'Intro', content: '<p>Bonjour</p>' }] }

async function openLibrary(page: Page) {
  await page.keyboard.press('Control+k')
  await page.keyboard.type('mes modeles')
  await page.keyboard.press('Enter')
  await page.locator('.tpl-tiles').waitFor()
}
async function openTop(page: Page) {
  await seed(page, [card])
  await openLibrary(page)
  await page.getByRole('button', { name: 'Modifier Top', exact: true }).click()
  await page.locator('.tb').first().waitFor()
}
const names = (page: Page) => page.locator('.tb .tb-title').allInnerTexts().then((l) => l.map((t) => t.replace(/\s+/g, ' ').trim()))
const side = (page: Page) => page.locator('.tpl-side .cp-body > b').allInnerTexts()
const closeTo = (page: Page) => page.getByRole('button', { name: 'Terminé' }).click()

test('éditeur : déplacer, dupliquer, insérer, supprimer un bloc, et annuler', async ({ page }) => {
  await openTop(page)
  expect(await names(page)).toEqual(['Intro', '# Rang', 'Mentions honorables', 'Outro'].map((x) => expect.stringMatching(new RegExp(x.replace(' ', '\\s?')))))

  // clavier : Espace, flèche, Espace
  const grips = page.getByRole('button', { name: 'Déplacer le bloc' })
  await grips.last().focus()
  await page.keyboard.press('Space')
  await page.waitForTimeout(150)
  await page.keyboard.press('ArrowUp')
  await page.waitForTimeout(300)
  await page.keyboard.press('Space')
  await expect.poll(() => names(page).then((n) => n[2])).toBe('Outro')

  // souris : le deuxième bloc passe en tête
  await grips.first().scrollIntoViewIfNeeded()
  const from = (await grips.nth(1).boundingBox())!
  const to = (await grips.nth(0).boundingBox())!
  await page.mouse.move(from.x + 8, from.y + 8)
  await page.mouse.down()
  await page.mouse.move(from.x + 8, from.y - 40, { steps: 6 })
  await page.mouse.move(to.x + 8, to.y - 30, { steps: 12 })
  await page.mouse.up()
  await expect.poll(() => names(page).then((n) => n[1])).toBe('Intro')

  // le clic qui termine un glisser est ignoré un court instant
  await page.waitForTimeout(150)
  await page.getByRole('button', { name: 'Dupliquer le bloc' }).nth(1).click()
  await expect.poll(() => names(page).then((n) => n.filter((x) => x === 'Intro').length)).toBe(2)

  await page.getByRole('button', { name: 'Insérer ici' }).first().click()
  await page.getByRole('button', { name: 'Bloc avec film ou série' }).click()
  await expect(page.locator('.tb')).toHaveCount(6)
  // le titre est prêt à être écrit
  await expect(page.locator('.tb').nth(1).locator('.tb-title .ProseMirror')).toBeFocused()
  await page.keyboard.type('Bande-annonce')
  await expect.poll(() => names(page).then((n) => n[1])).toBe('Bande-annonce')
  await expect.poll(() => side(page)).toContain('Bande-annonce')

  await page.getByRole('button', { name: 'Supprimer le bloc' }).nth(1).click()
  await expect(page.locator('.tb')).toHaveCount(5)
  await page.getByRole('button', { name: 'Annuler', exact: true }).click()
  await expect.poll(() => names(page).then((n) => n[1])).toBe('Bande-annonce')
})

test('variables : « / » insère, crée et insère ; renommer se voit partout ; supprimer prévient', async ({ page }) => {
  await openTop(page)
  const text = page.locator('.tb').first().getByRole('textbox', { name: 'Texte du bloc' })
  await text.click()
  await page.keyboard.type('Voici mon top /')
  await expect(page.getByRole('menu', { name: 'Insérer une variable' })).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(text.locator('.tv-chip')).toHaveText('Nombre')
  await expect(page.locator('.tpl-side .cp-item').first()).toContainText('Voici mon top 5')

  // création depuis le menu
  await page.keyboard.type('avec /')
  await page.getByRole('menuitem', { name: 'Nouvelle variable' }).click()
  const panel = page.locator('.vp')
  await panel.getByRole('button', { name: 'Créer et insérer' }).click()
  await expect(panel.getByRole('alert')).toContainText('Donne un nom')
  await panel.getByLabel('Nom').fill('Ton')
  await panel.getByRole('radio', { name: 'Choix' }).click()
  await panel.getByLabel('Réponse 1').fill('drôle')
  await panel.getByLabel('Réponse 2').fill('sérieux')
  await panel.getByRole('group', { name: 'Ton' }).getByRole('button', { name: 'sérieux' }).click()
  await panel.getByRole('button', { name: 'Créer et insérer' }).click()
  await expect(panel).toHaveCount(0)
  await expect(text.locator('.tv-chip')).toHaveText(['Nombre', 'Ton'])
  await expect(page.locator('.tpl-side .cp-item').first()).toContainText('Voici mon top 5 avec sérieux')

  // renommer
  await text.locator('.tv-chip').last().click()
  await panel.getByLabel('Nom').fill('Ambiance')
  await panel.getByRole('button', { name: 'Enregistrer' }).click()
  await expect(text.locator('.tv-chip').last()).toHaveText('Ambiance')
  await expect(panel).toHaveCount(0)

  // le nombre pilote le bloc répété : son type est bloqué, sa suppression liste les endroits
  await page.locator('.tpl-vars .tv-chip').first().click()
  await expect(panel.getByRole('radio', { name: 'Texte' })).toBeDisabled()
  await panel.getByRole('button', { name: 'Supprimer' }).click()
  await expect(panel.locator('.vp-uses li')).toHaveCount(4)
  await panel.getByRole('button', { name: 'Supprimer' }).click()
  await expect(page.locator('.tpl-vars .tv-chip')).toHaveCount(3)
  await expect(page.locator('.tb-cap.rep')).toHaveCount(0)
  await page.getByRole('button', { name: 'Annuler', exact: true }).click()
  await expect(page.locator('.tpl-vars .tv-chip')).toHaveCount(4)
  await expect(text.locator('.tv-chip')).toHaveCount(2)
})

test('« Essayer avec » change l’aperçu, sans toucher au modèle', async ({ page }) => {
  await openTop(page)
  const bar = page.locator('.tpl-try')
  await expect.poll(() => side(page).then((l) => l.length)).toBe(8)
  await bar.getByLabel('Nombre, autre nombre').fill('7')
  await bar.getByLabel('Thème').fill('films <b>noirs</b>')
  await expect.poll(() => side(page)).toEqual(['Intro', '#7', '#6', '#5', '#4', '#3', '#2', '#1', 'Mentions honorables', 'Outro'])
  await expect(page.locator('.tpl-side .cp-title b').first()).toHaveText('Top 7 : films <b>noirs</b>')
  await bar.getByRole('button', { name: 'Mentions honorables' }).last().click()
  await expect.poll(() => side(page)).not.toContain('Mentions honorables')
  await page.getByRole('tab', { name: 'Fiche obtenue' }).click()
  await expect(page.locator('.tpl-page .cp-item')).toHaveCount(9)
  await closeTo(page)
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('nextscenar')!).state.templates ?? {})).toEqual({})
})

test('bibliothèque : créer, dupliquer, masquer, supprimer, revenir à l’original', async ({ page }) => {
  await seed(page, [card])
  await openLibrary(page)
  const tiles = page.locator('.tpl-tile h3')
  await page.getByRole('button', { name: /Partir de zéro/ }).click()
  await page.getByLabel('Nom du modèle').fill('Le duel')
  // seul bloc : il ne peut pas être supprimé
  await expect(page.getByRole('button', { name: 'Supprimer le bloc' })).toBeDisabled()
  await page.getByRole('tab', { name: 'Réglages' }).click()
  await page.getByLabel('Description').fill('Deux films, un gagnant')
  await closeTo(page)
  await expect(tiles.last()).toHaveText('Le duel')

  const duel = page.locator('.tpl-tile', { hasText: 'Le duel' })
  await duel.getByTitle('Dupliquer').click()
  await closeTo(page)
  await expect(tiles.last()).toHaveText('Le duel (copie)')
  await page.locator('.tpl-tile').last().getByTitle('Supprimer le modèle').click()
  await expect(page.locator('.tpl-tile')).toHaveCount(8)
  await page.getByRole('button', { name: 'Annuler', exact: true }).click()
  await expect(page.locator('.tpl-tile')).toHaveCount(9)

  const news = page.locator('.tpl-tile', { hasText: 'Une annonce, un trailer' })
  await news.getByTitle('Masquer à la création').click()
  await expect(news).toContainText('Masqué')
  await news.getByRole('button', { name: /Modifier/ }).click()
  await page.getByLabel('Nom du modèle').fill('Brèves')
  await closeTo(page)
  await expect(news.locator('h3')).toHaveText('Brèves')
  await news.getByTitle('Revenir à l’original').click()
  await expect(news.locator('h3')).toHaveText('Actu / News')

  // tout est gardé au rechargement
  await page.reload()
  await page.locator('.kcard').first().waitFor()
  await openLibrary(page)
  await expect(tiles).toHaveCount(9)
  await expect(news).toContainText('Masqué')
})
