import { expect, test, type Page } from '@playwright/test'
import { seed } from './helpers'

const one = (id: string, title: string) => ({ id, title, status: 'ready', sections: [{ title: 'Accroche', content: '<p>Un texte précieux.</p>' }] })
const remove = async (page: Page, title: string) => {
  await page.locator('.kcard-title', { hasText: title }).click()
  await page.locator('.editor').getByTitle('Supprimer la fiche').click()
  await expect(page.locator('.kcard-title', { hasText: title })).toHaveCount(0)
}
const openTrash = async (page: Page) => {
  await page.getByRole('button', { name: 'Réglages' }).click()
  await page.getByRole('button', { name: 'Corbeille' }).click()
  await expect(page.getByRole('heading', { name: 'Corbeille' })).toBeVisible()
}

test('restaurer une fiche supprimée, même après rechargement', async ({ page }) => {
  await seed(page, [one('a', 'Arcane'), one('b', 'Dune')])
  await remove(page, 'Arcane')
  await page.waitForTimeout(300)
  await page.reload()
  await openTrash(page)
  await expect(page.locator('.trash-list li')).toHaveCount(1)
  await page.getByRole('button', { name: 'Restaurer' }).click()
  await expect(page.locator('.trash-list li')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.locator('.kcard-title', { hasText: 'Arcane' }).click()
  await expect(page.locator('.section .ProseMirror')).toHaveText('Un texte précieux.')
})

test('la toute dernière fiche passe aussi par la corbeille, puis s’efface en deux clics', async ({ page }) => {
  await seed(page, [one('a', 'Arcane')])
  await remove(page, 'Arcane')
  await openTrash(page)
  await expect(page.locator('.trash-list li')).toHaveCount(1)
  await page.getByTitle('Effacer définitivement').click()
  await expect(page.locator('.trash-list li')).toHaveCount(1)
  await page.getByTitle('Effacer définitivement').click()
  await expect(page.getByText('La corbeille est vide.')).toBeVisible()
  await page.keyboard.press('Escape')
  await openTrash(page)
  await expect(page.getByText('La corbeille est vide.')).toBeVisible()
})
