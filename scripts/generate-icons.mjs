import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'

const root = path.resolve(import.meta.dirname, '..')
const publicDir = path.join(root, 'public')
const iconsDir = path.join(publicDir, 'icons')

const mark = `
  <g fill="none" stroke="#F6F1E6" stroke-width="20" stroke-linecap="round" stroke-linejoin="round">
    <path d="M256 182c-36-26-84-36-138-30v208c54-6 102 4 138 30 36-26 84-36 138-30V152c-54-6-102 4-138 30Z"/>
    <path d="M256 182v208"/>
    <path d="M164 218c22-2 42 2 58 10M164 266c22-2 42 2 58 10M290 228c16-8 36-12 58-10M290 276c16-8 36-12 58-10"/>
  </g>
  <circle cx="354" cy="158" r="30" fill="#D9A441"/>
`

function svg({ rounded = true, safe = false } = {}) {
  const inset = safe ? 52 : 0
  const scale = safe ? 0.78 : 1
  const size = 512
  const inner = size - inset * 2
  const translate = inset + (inner - size * scale) / 2
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    ${rounded ? '<rect width="512" height="512" rx="116" fill="#1F3D35"/>' : '<rect width="512" height="512" fill="#1F3D35"/>'}
    ${rounded ? '<rect x="22" y="22" width="468" height="468" rx="98" fill="none" stroke="#31574B" stroke-width="2"/>' : ''}
    <g transform="translate(${translate} ${translate}) scale(${scale})">${mark}</g>
  </svg>`
}

await mkdir(iconsDir, { recursive: true })

const favicon = svg({ rounded: true })
await writeFile(path.join(publicDir, 'favicon.svg'), favicon)

const jobs = [
  { file: path.join(iconsDir, 'icon-192.png'), size: 192, source: svg({ rounded: true }) },
  { file: path.join(iconsDir, 'icon-512.png'), size: 512, source: svg({ rounded: true }) },
  {
    file: path.join(iconsDir, 'icon-maskable-512.png'),
    size: 512,
    source: svg({ rounded: false, safe: true }),
  },
  { file: path.join(publicDir, 'apple-touch-icon.png'), size: 180, source: svg({ rounded: false, safe: true }) },
]

for (const job of jobs) {
  await sharp(Buffer.from(job.source)).resize(job.size, job.size).png().toFile(job.file)
}

console.log('Generated LifeLog icons.')
