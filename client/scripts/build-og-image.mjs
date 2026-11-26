// Renders the share banner (scripts/og-image.html) to public/og-image.jpg, 1200 × 630.
//   npm run og-image
// Needs Google Chrome or Chromium, Python 3 with Pillow (for the JPEG), and internet
// access for the fonts. Re-run after changing the banner, then commit the new JPEG.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const source = path.join(here, 'og-image.html');
const output = path.resolve(here, '../public/og-image.jpg');
const browser = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) => p && existsSync(p));
if (!browser) throw new Error('Chrome was not found. Set CHROME_PATH to its location.');

const dir = mkdtempSync(path.join(tmpdir(), 'qelite-og-'));
const png = path.join(dir, 'og.png');
try {
  execFileSync(browser, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--hide-scrollbars', '--allow-file-access-from-files',
    `--user-data-dir=${path.join(dir, 'profile')}`, '--force-device-scale-factor=1', '--window-size=1200,630',
    '--virtual-time-budget=8000', `--screenshot=${png}`, pathToFileURL(source).href,
  ], { stdio: 'ignore', timeout: 60000 });
  if (!existsSync(png)) throw new Error('Chrome did not write the screenshot.');
  execFileSync('python3', ['-c', [
    'import sys; from PIL import Image',
    'im = Image.open(sys.argv[1]).convert("RGB")',
    'assert im.size == (1200, 630), im.size',
    'im.save(sys.argv[2], "JPEG", quality=90, optimize=True, progressive=True)',
  ].join('\n'), png, output]);
  console.log(`og-image.jpg written (${Math.round(statSync(output).size / 1024)} KB)`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
