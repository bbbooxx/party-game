import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT_DIR = resolve(process.cwd())

describe('offline font and license assets', () => {
  it('bundles SIL OFL 1.1 license (OFL.txt) at project root and public/ for distribution', () => {
    const rootLicensePath = resolve(ROOT_DIR, 'OFL.txt')
    const publicLicensePath = resolve(ROOT_DIR, 'public/OFL.txt')

    expect(existsSync(rootLicensePath)).toBe(true)
    expect(existsSync(publicLicensePath)).toBe(true)

    const content = readFileSync(publicLicensePath, 'utf-8')
    expect(content).toContain('SIL OPEN FONT LICENSE Version 1.1')
    expect(content).toContain('Iansui')
  })

  it('removes external Google Fonts CDN from index.html and uses relative favicon path', () => {
    const html = readFileSync(resolve(ROOT_DIR, 'index.html'), 'utf-8')

    expect(html).not.toContain('fonts.googleapis.com')
    expect(html).not.toContain('fonts.gstatic.com')
    expect(html).toContain('href="./favicon.svg"')
    expect(html).toContain('name="theme-color"')
    expect(html).toContain('#F4F1EA')
  })

  it('imports local @fontsource/iansui stylesheet in app entry', () => {
    const mainEntry = readFileSync(resolve(ROOT_DIR, 'src/main.tsx'), 'utf-8')
    expect(mainEntry).toContain('@fontsource/iansui')
  })
})
