import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'

export function offlineShell() {
  return {
    name: 'acs-offline-shell',
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const hash = createHash('sha256')
        const worker = readFileSync(new URL('./src/offline-worker.js', import.meta.url), 'utf8')
        hash.update(worker)

        const publicFiles = ['/favicon.svg', '/icons.svg', ...readdirSync(new URL('./public/products/', import.meta.url))
          .filter((name) => name.endsWith('.svg')).map((name) => '/products/' + name)]
        for (const file of publicFiles) hash.update(readFileSync(new URL('./public' + file, import.meta.url)))

        const appFiles = Object.values(bundle).sort((a, b) => a.fileName.localeCompare(b.fileName))
          .map((file) => {
            hash.update(file.fileName)
            hash.update(file.type === 'chunk' ? file.code : file.source)
            return '/' + file.fileName
          })
        const cache = { version: hash.digest('hex').slice(0, 16), files: [...appFiles, ...publicFiles] }
        this.emitFile({ type: 'asset', fileName: 'offline-worker.js', source: `const shell = ${JSON.stringify(cache)}\n${worker}` })
      },
    },
  }
}
