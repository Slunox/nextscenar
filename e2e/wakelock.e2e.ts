import { expect, test, type Page } from '@playwright/test'
import { setVisibility, twoDevices } from './helpers'

const one = (id: string, title: string) => ({ id, title, status: 'ready', sections: [{ title: 'Accroche', content: '<p>Un texte précieux.</p>' }] })

/** compte les verrous d'écran posés par la page */
const fakeWakeLock = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { __locks: { released: boolean }[] }
    w.__locks = []
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: {
        request: async () => {
          const l = { released: false, release: async () => void (l.released = true) }
          w.__locks.push(l)
          return l
        },
      },
    })
  })
const held = (page: Page) => page.evaluate(() => (window as unknown as { __locks: { released: boolean }[] }).__locks.filter((l) => !l.released).length)

test('l’écran reste allumé pendant le prompteur et sur la télécommande', async ({ browser }) => {
  const { pc, phone } = await twoDevices(browser, [one('a', 'Arcane')])
  await fakeWakeLock(pc)
  await fakeWakeLock(phone)
  await pc.locator('[title="Lancer le prompteur"]').click()
  await expect.poll(() => held(pc)).toBe(1)
  expect(await held(phone)).toBe(0)
  await phone.locator('.remote-pill-open').click()
  await expect.poll(() => held(phone)).toBe(1)
  // arrière-plan : le navigateur relâche le verrou ; au retour, il est redemandé
  await pc.evaluate(() => (window as unknown as { __locks: { released: boolean }[] }).__locks.forEach((l) => (l.released = true)))
  await setVisibility(pc, 'hidden')
  expect(await held(pc)).toBe(0)
  await setVisibility(pc, 'visible')
  await expect.poll(() => held(pc)).toBe(1)
  await pc.keyboard.press('Escape')
  await expect.poll(() => held(pc)).toBe(0)
  await expect.poll(() => held(phone)).toBe(0)
})
