import { createRequire } from 'node:module'
import { readFileSync, mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { brotliDecompressSync } from 'node:zlib'
import { execFileSync } from 'node:child_process'

/**
 * A Chromium build that runs in this sandbox.
 *
 * Playwright's own browser download host is not reachable from here, so we use
 * the Chromium build shipped inside the `@sparticuz/chromium` package, plus the
 * three system libraries it needs (libnspr4, libnss3, libnssutil3) which come
 * from the same package's `al2023.tar.br` bundle.
 */

const require = createRequire(import.meta.url)

function chromiumPackageDir(): string {
  // The package does not export ./package.json, so resolve the entry point
  // (build/index.js) and walk back up to the package root.
  const entry = require.resolve('@sparticuz/chromium')
  return resolve(dirname(entry), '..')
}

/** Extract the shared libraries and point the loader at them. */
function setupLibraries(): void {
  const root = resolve(process.cwd(), '.playwright-libs')
  // The archive stores its files under lib/, so extract into the parent.
  const dir = join(root, 'lib')
  const needed = ['libnspr4.so', 'libnss3.so', 'libnssutil3.so']

  if (!needed.every((f) => existsSync(join(dir, f)))) {
    const binDir = join(chromiumPackageDir(), 'bin')
    const archive = join(binDir, 'al2023.tar.br')
    if (!existsSync(archive)) return

    const raw = brotliDecompressSync(readFileSync(archive))
    mkdirSync(root, { recursive: true })
    const tarPath = join(root, 'al2023.tar')
    writeFileSync(tarPath, raw)
    execFileSync('tar', ['-xf', tarPath, '-C', root], { stdio: 'ignore' })
  }

  process.env.LD_LIBRARY_PATH = [dir, process.env.LD_LIBRARY_PATH]
    .filter(Boolean)
    .join(':')
}

/** Path to the Chromium binary, extracted on first use. */
export async function chromiumExecutablePath(): Promise<string> {
  setupLibraries()
  const { default: chromium } = await import('@sparticuz/chromium')
  return chromium.executablePath()
}

/** Recommended launch flags for a headless, sandboxed Chromium. */
export async function chromiumLaunchArgs(): Promise<string[]> {
  const { default: chromium } = await import('@sparticuz/chromium')
  return chromium.args
}

/** Where Chromium extracts itself, so the config can point at it. */
export const CHROMIUM_TMP = join(tmpdir(), 'chromium')

/** The directory holding the shared libraries Chromium needs. */
export function chromiumLibraryDir(): string {
  return resolve(process.cwd(), '.playwright-libs', 'lib')
}

/**
 * Environment for the browser process.
 *
 * Playwright does not always pass the parent's LD_LIBRARY_PATH through, so we
 * set it explicitly on the launch options.
 */
export function chromiumEnv(): Record<string, string> {
  setupLibraries()
  const dir = chromiumLibraryDir()
  return {
    ...process.env,
    LD_LIBRARY_PATH: [dir, process.env.LD_LIBRARY_PATH]
      .filter(Boolean)
      .join(':'),
  } as Record<string, string>
}
