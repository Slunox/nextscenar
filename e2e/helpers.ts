import type { Browser, Locator, Page } from '@playwright/test'

type SeedCard = { id: string; title: string; status?: string; sections: { title: string; content: string }[]; [k: string]: unknown }

/** remplit l'appli de fiches (stockage local), sans rappel de sauvegarde */
export async function seed(page: Page, cards: SeedCard[]) {
  await page.goto('/')
  await page.evaluate((cards) => {
    localStorage.clear()
    const full = cards.map((c) => ({
      categoryId: 'series-review',
      status: 'writing',
      tags: [],
      checklist: [],
      createdAt: 1,
      updatedAt: 1,
      ...c,
      sections: c.sections.map((s, j) => ({ id: `${c.id}-${j}`, ...s })),
    }))
    localStorage.setItem('nextscenar', JSON.stringify({ state: { cards: full }, version: 2 }))
    localStorage.setItem('nextscenar-last-backup', String(Date.now()))
    localStorage.setItem('nextscenar-view', 'board')
  }, cards)
  await page.reload()
  await page.locator('.kcard').first().waitFor()
}

export const para = (n: number, text = 'On sent que chaque plan a été pensé, chaque silence pesé, et la mise en scène laisse respirer les personnages.') =>
  Array.from({ length: n }, () => `<p>${text}</p>`).join('')

/** attend la fin d'un défilement : 20 images de suite sans bouger, quelle que soit la vitesse de la machine */
export const settled = (scroller: Locator) =>
  scroller.evaluate(
    (el) =>
      new Promise<void>((done) => {
        let last = el.scrollTop
        let still = 0
        const frame = () => {
          still = Math.abs(el.scrollTop - last) < 1 ? still + 1 : 0
          last = el.scrollTop
          if (still < 20) requestAnimationFrame(frame)
          else done()
        }
        requestAnimationFrame(frame)
      }),
  )

/**
 * Remplace la reconnaissance vocale du navigateur par une fausse, pilotée par le test :
 * window.__say(texte, définitif) simule ce qui est entendu, window.__silence() une coupure.
 */
export async function fakeSpeech(page: Page) {
  await page.addInitScript(() => {
    type R = { running: boolean; onresult?: (e: unknown) => void; onend?: () => void }
    const w = window as unknown as Record<string, unknown>
    class FakeRec {
      running = false
      onresult?: (e: unknown) => void
      onend?: () => void
      start() {
        this.running = true
        w.__live = this
      }
      stop() {
        this.running = false
        setTimeout(() => this.onend?.(), 10)
      }
      abort() {
        this.stop()
      }
    }
    w.SpeechRecognition = FakeRec
    w.webkitSpeechRecognition = FakeRec
    w.__say = (text: string, final: boolean) => {
      const r = w.__live as R | undefined
      if (!r?.running) return false
      const res = Object.assign([{ transcript: text }], { isFinal: final })
      r.onresult?.({ resultIndex: 0, results: [res] })
      return true
    }
    w.__silence = () => {
      const r = w.__live as R
      r.running = false
      r.onend?.()
    }
  })
}
export const say = (page: Page, text: string, final = false) => page.evaluate(([t, f]) => (window as unknown as { __say: (t: string, f: boolean) => boolean }).__say(t, f), [text, final] as const)

/**
 * Deux appareils connectés au même compte : ce que l'un écrit pour la télécommande
 * arrive chez les deux, comme le document Firestore partagé.
 */
export async function twoDevices(browser: Browser, cards: SeedCard[]) {
  const pc = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage()
  const phone = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage()
  const pages = [pc, phone]
  let doc: { remote: unknown; remoteCmd: unknown } = { remote: null, remoteCmd: null }
  const deliver = async () => {
    for (const q of pages)
      await q
        .evaluate((d) => (window as unknown as { __remote?: { useRemote: { setState: (s: unknown) => void } } }).__remote?.useRemote.setState({ host: d.remote, command: d.remoteCmd }), doc)
        .catch(() => {})
  }
  for (const p of pages) {
    await seed(p, cards)
    await p.exposeFunction('__relay', async (field: 'remote' | 'remoteCmd', value: unknown) => {
      doc = { ...doc, [field]: value }
      await deliver()
    })
    await p.evaluate(async () => {
      const m = await import('/src/remote.ts')
      ;(window as unknown as { __remote: unknown }).__remote = m
      m.useRemote.setState({ write: (f: string, v: unknown) => (window as unknown as { __relay: (f: string, v: unknown) => Promise<void> }).__relay(f, v) })
    })
  }
  return { pc, phone, doc: () => doc }
}

export const setVisibility = (page: Page, state: 'visible' | 'hidden') =>
  page.evaluate((s) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => s })
    document.dispatchEvent(new Event('visibilitychange'))
  }, state)
