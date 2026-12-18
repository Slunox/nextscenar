// Icônes de l'appli, générées depuis design/logo.webp (1024 px) : node scripts/icons.mjs
import sharp from 'sharp'
import { writeFile } from 'node:fs/promises'

const src = new URL('../design/logo.webp', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')
const out = (f) => new URL(`../${f}`, import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')

// le carré arrondi, sans la marge transparente autour
const rounded = () => sharp(src).extract({ left: 101, top: 101, width: 822, height: 822 })
// le même sans les coins transparents (iPhone et Android arrondissent eux-mêmes l'icône)
const bleed = () => sharp(src).extract({ left: 167, top: 167, width: 690, height: 690 })

const png = (img, size) => img.resize(size, size, { kernel: 'lanczos3' }).png({ compressionLevel: 9, palette: true, quality: 92, effort: 10 })

await png(rounded(), 64).toFile(out('public/pwa-64x64.png'))
await png(rounded(), 192).toFile(out('public/pwa-192x192.png'))
await png(rounded(), 512).toFile(out('public/pwa-512x512.png'))
await png(bleed(), 512).toFile(out('public/maskable-icon-512x512.png'))
await png(bleed(), 180).toFile(out('public/apple-touch-icon-180x180.png'))
// logo affiché dans l'appli (en-tête, écran de connexion)
await rounded().resize(160, 160, { kernel: 'lanczos3' }).webp({ quality: 90 }).toFile(out('src/assets/logo.webp'))

// favicon.ico : une image PNG de 48 px dans un conteneur ICO
const ico48 = await png(rounded(), 48).toBuffer()
const head = Buffer.alloc(22)
head.writeUInt16LE(0, 0) // réservé
head.writeUInt16LE(1, 2) // type icône
head.writeUInt16LE(1, 4) // une image
head.writeUInt8(48, 6)
head.writeUInt8(48, 7)
head.writeUInt16LE(1, 10) // plans
head.writeUInt16LE(32, 12) // bits par pixel
head.writeUInt32LE(ico48.length, 14)
head.writeUInt32LE(22, 18)
await writeFile(out('public/favicon.ico'), Buffer.concat([head, ico48]))
console.log('icônes générées')
