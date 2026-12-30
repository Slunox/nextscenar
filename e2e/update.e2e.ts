import { expect, test } from '@playwright/test'
import { seed } from './helpers'

test('nouvelle version : on retrouve la recherche, le filtre et la position', async ({ page }) => {
  await seed(
    page,
    Array.from({ length: 16 }, (_, i) => ({ id: `c${i}`, title: `Fiche ${i}`, status: 'idea', categoryId: i % 2 ? 'movie-review' : 'series-review', sections: [{ title: 'Intro', content: '' }] })),
  )
  const film = page.locator('.chips > .chip', { hasText: 'Avis de film' })
  const col = page.locator('.col-body').first()
  await page.locator('.search input').fill('fiche')
  await film.click()
  await expect(page.locator('.kcard')).toHaveCount(8)
  await col.evaluate((e) => (e.scrollTop = 150))

  // même chemin que le bouton « Recharger » et la mise à jour automatique
  await page.evaluate(() => Object.assign(window, { before: true }))
  await page.evaluate(async (path) => ((await import(path)) as { smoothReload: () => void }).smoothReload(), '/src/smoothReload.ts').catch(() => {})
  await page.waitForFunction(() => !('before' in window) && document.querySelector('.kcard'))
  await expect(page.locator('.search input')).toHaveValue('fiche')
  await expect(film).toHaveClass(/\bon\b/)
  await expect(page.locator('.kcard')).toHaveCount(8)
  expect(await col.evaluate((e) => e.scrollTop)).toBeGreaterThan(140)

  // un rechargement normal repart de zéro
  await page.reload()
  await expect(page.locator('.kcard')).toHaveCount(16)
  await expect(page.locator('.search input')).toHaveValue('')
})
