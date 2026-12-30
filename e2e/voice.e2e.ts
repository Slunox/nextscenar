import { expect, test } from '@playwright/test'
import { fakeSpeech, para, say, seed } from './helpers'

test('dicter une section : ponctuation, majuscules, nouveau paragraphe', async ({ page }) => {
  await fakeSpeech(page)
  await seed(page, [{ id: 'a', title: 'Arcane', sections: [{ title: 'Accroche', content: '' }] }])
  await page.locator('.kcard-title').click()
  await page.locator('.section button.mic').first().click()
  await say(page, 'une série dont tout le monde', false)
  await expect(page.locator('.dictating')).toContainText('une série dont tout le monde')
  await say(page, 'une série dont tout le monde parle virgule à raison point d’interrogation', true)
  await page.evaluate(() => (window as unknown as { __silence: () => void }).__silence()) // pause : la dictée continue
  await say(page, 'à la ligne trois ans d’attente point', true)
  await page.locator('.section button.mic').first().click()
  await expect(page.locator('.dictating')).toHaveCount(0)
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.nextscenar).state.cards[0].sections[0].content))
    .toBe('<p>Une série dont tout le monde parle, à raison ?</p><p>Trois ans d’attente.</p>')
})

test('prompteur à la voix : le texte avance quand on parle et attend quand on se tait', async ({ page }) => {
  await fakeSpeech(page)
  const long = (i: number) => `<p>Phrase numéro ${i} où le chat ${['orange', 'gris', 'noir', 'blanc', 'roux', 'tigré'][i % 6]} traverse lentement la grande cuisine éclairée.</p>`
  await seed(page, [
    { id: 'a', title: 'Arcane', status: 'ready', sections: [{ title: 'Accroche', content: Array.from({ length: 12 }, (_, i) => long(i)).join('') }, { title: 'Verdict', content: para(3) }] },
  ])
  await page.locator('[title="Lancer le prompteur"]').click()
  await page.getByTitle(/suit ta voix/).click()
  await page.keyboard.press(' ')
  await page.waitForTimeout(2600)
  const top = () => page.locator('.prompter-scroll').evaluate((e) => Math.round(e.scrollTop))
  const start = await top()
  // on lit la 8e phrase : le texte la rejoint
  await say(page, 'phrase numéro 7 où le chat gris traverse lentement')
  await expect.poll(top).toBeGreaterThan(start + 200)
  // le défilement finit en douceur, plus ou moins vite selon la machine
  await expect
    .poll(async () => {
      const a = await top()
      await page.waitForTimeout(500)
      return Math.abs((await top()) - a)
    })
    .toBeLessThan(2)
  const reading = await top()
  // on se tait : le texte ne bouge plus
  await page.waitForTimeout(1000)
  expect(Math.abs((await top()) - reading)).toBeLessThan(3)
  // un mot hors script ne fait pas sauter le texte
  await say(page, 'attends je reprends')
  await page.waitForTimeout(800)
  expect(Math.abs((await top()) - reading)).toBeLessThan(3)
})

test('noter des idées à la voix : une fiche par phrase', async ({ page }) => {
  await fakeSpeech(page)
  await seed(page, [{ id: 'a', title: 'Arcane', sections: [{ title: 'Accroche', content: '<p>x</p>' }] }])
  await page.getByTitle('Dicter des idées : une fiche par phrase').click()
  await say(page, 'un top des pires fins de séries à la ligne la théorie Severance', true)
  await page.getByTitle('Arrêter la dictée').click()
  await expect(page.locator('.kcard-title', { hasText: 'Un top des pires fins de séries' })).toBeVisible()
  await expect(page.locator('.kcard-title', { hasText: 'La théorie Severance' })).toBeVisible()
})

test('dicter la checklist : un élément par phrase', async ({ page }) => {
  await fakeSpeech(page)
  await seed(page, [{ id: 'a', title: 'Arcane', sections: [{ title: 'Accroche', content: '<p>x</p>' }] }])
  await page.locator('.kcard-title').click()
  await page.getByTitle('Dicter des éléments : un par phrase').click()
  await say(page, 'charger le micro point', true)
  await say(page, 'vérifier la lumière', true)
  await page.getByTitle('Arrêter la dictée').click()
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.nextscenar).state.cards[0].checklist.map((c: { text: string }) => c.text)))
    .toEqual(['Charger le micro', 'Vérifier la lumière'])
})
