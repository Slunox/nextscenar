import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { seed, settled } from './helpers'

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
const closeTo = (page: Page) => page.locator('.tpl-bar').getByRole('button', { name: 'Enregistrer' }).click()
const undo = (page: Page) => page.locator('.toast').getByRole('button', { name: 'Annuler', exact: true }).click()

test('éditeur : déplacer, dupliquer, insérer, supprimer un bloc, et annuler', async ({ page }) => {
  await openTop(page)
  expect(await names(page)).toEqual(['Intro', '# Rang', 'Mentions honorables', 'Outro'].map((x) => expect.stringMatching(new RegExp(x.replace(' ', '\\s?')))))

  // clavier : Espace, flèche, Espace
  const grips = page.getByRole('button', { name: 'Déplacer le bloc' })
  await grips.last().focus()
  await page.keyboard.press('Space')
  // chaque touche attend que la précédente soit prise en compte (annonce pour lecteur d'écran), même sur une machine lente
  const said = page.locator('.tpl-editor [aria-live], body > [aria-live]').filter({ hasText: 'was moved over' })
  await expect(said).toHaveCount(1)
  // en attrapant le bloc, la page défile pour le montrer : une flèche pressée avant la fin partirait de l'ancienne position
  await settled(page.locator('.tpl-scroll'))
  const before = await said.innerText()
  await page.keyboard.press('ArrowUp')
  await expect(said).not.toHaveText(before)
  await settled(page.locator('.tpl-scroll'))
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
  await undo(page)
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

  // Échap ferme la liste, pas l'éditeur
  await page.keyboard.type('/')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('menu', { name: 'Insérer une variable' })).toHaveCount(0)
  await page.keyboard.press('Backspace')
  await expect(page.locator('.tpl-editor')).toHaveCount(1)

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
  await undo(page)
  await expect(page.locator('.tpl-vars .tv-chip')).toHaveCount(4)
  await expect(text.locator('.tv-chip')).toHaveCount(2)
})

test('« Film de la fiche » et « Rang » s’ajoutent à n’importe quel modèle, et se retirent', async ({ page }) => {
  await seed(page, [card])
  await openLibrary(page)
  await page.getByRole('button', { name: /Partir de zéro/ }).click()
  const bar = page.locator('.tpl-vars')
  const menu = page.getByRole('menu', { name: 'Insérer une variable' })
  const title = page.getByRole('textbox', { name: 'Titre des fiches créées' })
  const film = { name: 'Film de la fiche' }

  // par la liste « / » : le film sera demandé à la création
  await title.click()
  await page.keyboard.type('Avis : /')
  await menu.getByRole('menuitem', film).click()
  await expect(title.locator('.tv-chip')).toHaveText('Film de la fiche')
  await expect(bar.locator('.tv-chip')).toHaveText('Film de la fiche')
  await expect(page.locator('.tpl-side .cp-title b')).toHaveText('Avis : Le film choisi')

  // retiré, il quitte aussi les textes ; annuler le remet
  await bar.locator('.tv-chip').click()
  await expect(page.locator('.vp-uses li')).toHaveText(['Titre de la fiche'])
  await page.getByRole('button', { name: 'Retirer du modèle' }).click()
  await expect(title.locator('.tv-chip')).toHaveCount(0)
  await expect(bar.locator('.tv-chip')).toHaveCount(0)
  await undo(page)
  await expect(title.locator('.tv-chip')).toHaveCount(1)
  await bar.locator('.tv-chip').click()
  await page.getByRole('button', { name: 'Retirer du modèle' }).click()

  // ou par « Nouvelle variable »
  await bar.getByRole('button', { name: 'Nouvelle variable' }).click()
  await page.getByRole('radio', film).click()
  await page.getByRole('button', { name: 'Ajouter la variable' }).click()
  await expect(page.locator('.vp')).toHaveCount(0)
  await expect(bar.locator('.tv-chip')).toHaveText('Film de la fiche')

  // le rang dans un bloc simple : le nombre est créé, le bloc se répète
  const block = page.locator('.tb').first()
  await block.getByRole('textbox', { name: 'Titre du bloc' }).click()
  await page.keyboard.press('End')
  await page.keyboard.type(' /')
  await menu.getByRole('menuitem', { name: 'Rang' }).click()
  await page.locator('.vp').getByRole('textbox', { name: 'Nom', exact: true }).fill('Places')
  await page.locator('.vp').getByRole('button', { name: /Créer/ }).click()
  await expect(block.locator('.tb-cap.rep')).toBeVisible()
  await expect(block.locator('.tb-title .tv-chip')).toHaveText('Rang')
  await expect(page.locator('.tpl-side .cp-item')).toHaveCount(5)
  await expect(page.locator('.tpl-side .cp-body > b').last()).toContainText('5')
  await closeTo(page)
  await expect(page.locator('.tpl-editor')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.locator('.tpl-tiles')).toHaveCount(0)

  await newCard(page, 'Nouveau modèle')
  await expect(page.locator('.modal')).toContainText('De quel film ou série parles-tu ?')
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
  await expect(tiles).toHaveCount(7)
  // Échap demande quoi faire, puis ferme l'éditeur, pas la bibliothèque derrière
  await page.keyboard.press('Escape')
  await page.locator('.modal', { hasText: 'Garder ce nouveau modèle' }).getByRole('button', { name: 'Enregistrer' }).click()
  await expect(page.locator('.tpl-editor')).toHaveCount(0)
  await expect(tiles.last()).toHaveText('Le duel')

  const duel = page.locator('.tpl-tile', { hasText: 'Le duel' })
  await duel.getByTitle('Dupliquer').click()
  await closeTo(page)
  await expect(tiles.last()).toHaveText('Le duel (copie)')
  await page.locator('.tpl-tile').last().getByTitle('Supprimer le modèle').click()
  await expect(page.locator('.tpl-tile')).toHaveCount(8)
  await undo(page)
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

test('annuler dans l’éditeur ne change rien, et prévient s’il y a quelque chose à perdre', async ({ page }) => {
  await seed(page, [card])
  await openLibrary(page)
  const tiles = page.locator('.tpl-tile')
  const editor = page.locator('.tpl-editor')
  const cancel = page.locator('.tpl-bar').getByRole('button', { name: 'Annuler', exact: true })
  const ask = page.locator('.modal', { hasText: 'Garder' })

  // page blanche pas touchée : rien à demander
  await page.getByRole('button', { name: /Partir de zéro/ }).click()
  await cancel.click()
  await expect(editor).toHaveCount(0)
  await expect(tiles).toHaveCount(7)

  // nouveau modèle commencé
  await page.getByRole('button', { name: /Partir de zéro/ }).click()
  await page.getByLabel('Nom du modèle').fill('Brouillon')
  await cancel.click()
  await ask.getByRole('button', { name: 'Continuer' }).click()
  await expect(ask).toHaveCount(0)
  await expect(page.getByLabel('Nom du modèle')).toHaveValue('Brouillon')
  await cancel.click()
  await ask.getByRole('button', { name: 'Ne pas garder' }).click()
  await expect(editor).toHaveCount(0)
  await expect(tiles).toHaveCount(7)

  // modèle existant : il reste comme avant, et n'est pas marqué « Modifié »
  const free = tiles.filter({ hasText: 'Une page blanche avec intro' })
  await free.getByRole('button', { name: /^Modifier/ }).click()
  await page.getByRole('button', { name: 'Supprimer le bloc' }).first().click()
  await expect(page.locator('.tb')).toHaveCount(2)
  await cancel.click()
  await ask.getByRole('button', { name: 'Ne pas garder' }).click()
  await expect(editor).toHaveCount(0)
  await expect(page.locator('.toast', { hasText: 'supprimé' })).toHaveCount(0)
  await expect(free).toContainText('D’origine')
  await free.getByRole('button', { name: /^Modifier/ }).click()
  await expect(page.locator('.tb')).toHaveCount(3)
  await closeTo(page)
  await expect(free).toContainText('D’origine')
})

test('supprimer un modèle d’origine, annuler, puis tout supprimer et remettre', async ({ page }) => {
  await seed(page, [card])
  await openLibrary(page)
  const tiles = page.locator('.tpl-tile')
  const gone = page.locator('.tpl-removed')
  const news = tiles.filter({ hasText: 'Une annonce, un trailer' })
  await news.getByTitle('Supprimer le modèle').click()
  await expect(tiles).toHaveCount(6)
  await undo(page)
  await expect(tiles).toHaveCount(7)
  await expect(gone).toHaveCount(0)

  for (let left = 6; left >= 0; left--) {
    await tiles.first().getByTitle('Supprimer le modèle').click()
    await expect(tiles).toHaveCount(left)
  }
  // plus rien à proposer, même après rechargement
  await page.reload()
  await page.locator('.kcard').first().waitFor()
  await page.keyboard.press('n')
  await expect(page.locator('.modal')).toContainText('Aucun modèle à proposer')
  await expect(page.locator('.cat-tile')).toHaveCount(0)
  await page.getByRole('button', { name: 'Gérer mes modèles' }).click()

  await gone.getByRole('button', { name: /Actu/ }).click()
  await expect(tiles).toHaveCount(1)
  await gone.getByRole('button', { name: 'Tout remettre' }).click()
  await expect(tiles).toHaveCount(7)
  await expect(gone).toHaveCount(0)
})

const newCard = async (page: Page, name: string) => {
  await page.keyboard.press('Control+k')
  await page.keyboard.type('nouvelle fiche')
  await page.keyboard.press('Enter')
  await page.locator('.cat-tile', { hasText: name }).click()
}
const titles = (page: Page) => page.locator('.editor .section-title').evaluateAll((l) => l.map((e) => (e as HTMLInputElement).value))

test('créer un top 7 avec ses questions, puis passer à 10 et à 3 sans perdre un texte', async ({ page }) => {
  await seed(page, [card])
  await newCard(page, 'Classement thématique')
  const dialog = page.locator('.modal')
  await expect(dialog.locator('.cp-item')).toHaveCount(8)
  await dialog.getByRole('button', { name: 'Créer la fiche' }).click()
  await expect(dialog.getByRole('alert')).toHaveText('Il manque cette réponse.')
  await expect(dialog.getByLabel('Thème')).toBeFocused()
  await dialog.getByLabel('Thème').fill('films de SF')
  await dialog.getByLabel('Nombre, autre nombre').fill('7')
  await expect(dialog.locator('.cp-item')).toHaveCount(10)
  await dialog.getByRole('button', { name: 'Créer la fiche' }).click()
  await expect(page.locator('.title-input')).toHaveValue('Top 7 : films de SF')
  await expect.poll(() => titles(page)).toEqual(['Intro', '#7', '#6', '#5', '#4', '#3', '#2', '#1', 'Mentions honorables', 'Outro'])

  // un texte dans #6
  await page.locator('[data-section]').nth(2).locator('.ProseMirror').first().click()
  await page.keyboard.type('Alien, évidemment')

  await page.getByRole('button', { name: 'Modifier les réponses' }).click()
  await dialog.getByRole('button', { name: '10', exact: true }).click()
  await expect(dialog.locator('.aj-list .new')).toHaveCount(3)
  await dialog.getByRole('button', { name: 'Appliquer' }).click()
  await expect(page.locator('.title-input')).toHaveValue('Top 10 : films de SF')
  await expect.poll(() => titles(page).then((t) => t.slice(0, 6))).toEqual(['Intro', '#10', '#9', '#8', '#7', '#6'])

  await page.getByRole('button', { name: 'Modifier les réponses' }).click()
  await dialog.getByRole('button', { name: '3', exact: true }).click()
  await expect(dialog.locator('.aj-warn')).toContainText('#6')
  await dialog.getByRole('button', { name: 'Appliquer' }).click()
  await expect.poll(() => titles(page)).toEqual(['Intro', '#6', '#3', '#2', '#1', 'Mentions honorables', 'Outro'])
  await expect(page.locator('[data-section]').nth(1)).toContainText('Alien, évidemment')
  await page.getByRole('button', { name: 'Annuler', exact: true }).last().click()
  await expect.poll(() => titles(page).then((t) => t.length)).toBe(13)
})

test('une fiche devient un modèle, partagé en fichier puis importé ailleurs', async ({ page, browser }) => {
  await seed(page, [card])
  await page.locator('.kcard').first().click()
  await page.getByRole('button', { name: 'Enregistrer comme modèle' }).click()
  await page.getByLabel('Nom du modèle').fill('Mon format')
  await page.getByRole('button', { name: 'Garder les textes écrits' }).click()
  await page.getByRole('button', { name: 'Créer le modèle' }).click()
  await expect(page.locator('.tb')).toHaveCount(1)
  await expect(page.locator('.tb .prose')).toContainText('Bonjour')
  await closeTo(page)
  // le modèle se ferme, pas la fiche dessous
  await expect(page.locator('.tpl-editor')).toHaveCount(0)
  await expect(page.locator('.editor')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(page.locator('.editor')).toHaveCount(0)

  await openLibrary(page)
  const download = page.waitForEvent('download')
  await page.locator('.tpl-tile', { hasText: 'Mon format' }).getByTitle('Exporter en fichier').click()
  const file = await download
  expect(file.suggestedFilename()).toBe('modele-mon-format.json')

  const other = await (await browser.newContext()).newPage()
  await seed(other, [card])
  await openLibrary(other)
  await other.locator('input[type=file][accept*=".json"]').setInputFiles({ name: 'modele.json', mimeType: 'application/json', buffer: readFileSync(await file.path()) })
  await expect(other.locator('.toast').last()).toContainText('importé')
  await expect(other.getByLabel('Nom du modèle')).toHaveValue('Mon format')
  await expect(other.locator('.tb .prose')).toContainText('Bonjour')
  await other.context().close()
})
