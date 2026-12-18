import { expect, test } from '@playwright/test'
import { para, setVisibility, twoDevices } from './helpers'

const cards = [
  { id: 'a', title: 'Arcane saison 2', status: 'ready', sections: [{ title: 'Accroche', content: para(6) }, { title: 'Verdict', content: para(2) }] },
  { id: 'b', title: 'Dune 3', status: 'ready', sections: [{ title: 'Intro', content: para(2) }] },
]

test('le téléphone pilote le prompteur de l’ordinateur', async ({ browser }) => {
  const { pc, phone } = await twoDevices(browser, cards)
  await pc.locator('.kcard', { hasText: 'Arcane' }).locator('[title="Lancer le prompteur"]').click()
  await phone.locator('.remote-pill-open').click()
  await phone.locator('.remote-play').click()
  await expect(pc.locator('.play-btn')).toBeVisible()
  await pc.waitForTimeout(2600 + 2500)
  await phone.locator('.remote-play').click() // pause
  await expect(phone.locator('.remote-time')).not.toHaveText('0:00')
  // Recommencer en pause : le téléphone revient à 0:00 tout de suite
  await phone.getByRole('button', { name: 'Recommencer' }).click()
  await expect(phone.locator('.remote-time')).toHaveText('0:00', { timeout: 1500 })
  // section suivante
  await phone.getByLabel('Section suivante').click()
  await expect(phone.locator('.remote-section strong')).toHaveText('Verdict')
  // une prise marquée depuis le téléphone est enregistrée dans la fiche de l’ordinateur
  await phone.locator('.remote-take.good').click()
  await expect(phone.locator('.remote-take.good')).toContainText('Notée')
  await expect
    .poll(() => pc.evaluate(() => JSON.parse(localStorage.nextscenar).state.cards.find((c: { id: string }) => c.id === 'a').takes?.length ?? 0))
    .toBe(1)
})

test('la télécommande disparaît quand l’appli du prompteur passe en arrière-plan', async ({ browser }) => {
  const { pc, phone } = await twoDevices(browser, cards)
  await pc.locator('.kcard', { hasText: 'Arcane' }).locator('[title="Lancer le prompteur"]').click()
  await expect(phone.locator('.remote-pill')).toBeVisible()
  await setVisibility(pc, 'hidden')
  await expect(phone.locator('.remote-pill')).toHaveCount(0)
  await setVisibility(pc, 'visible')
  await expect(phone.locator('.remote-pill')).toBeVisible()
})

test('la pastille se masque à la main et revient au prompteur suivant', async ({ browser }) => {
  const { pc, phone } = await twoDevices(browser, cards)
  await pc.locator('.kcard', { hasText: 'Arcane' }).locator('[title="Lancer le prompteur"]').click()
  await phone.getByRole('button', { name: 'Masquer la télécommande' }).click()
  await expect(phone.locator('.remote-pill')).toHaveCount(0)
  await pc.keyboard.press('Escape')
  await pc.locator('.kcard', { hasText: 'Dune' }).locator('[title="Lancer le prompteur"]').click()
  await expect(phone.locator('.remote-pill')).toBeVisible()
})
