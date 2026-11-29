import { chromium } from 'playwright-core';
import { existsSync, mkdirSync } from 'node:fs';
import { spawn } from 'node:child_process';

const URL = 'http://localhost:5173/';
const CHROME_PATHS = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  `${process.env.LOCALAPPDATA}\\Google\\Chrome\\Application\\chrome.exe`,
];
const chromePath = CHROME_PATHS.find((p) => existsSync(p));
if (!chromePath) {
  console.error('No encontre Chrome instalado.');
  process.exit(2);
}

async function up() {
  try { return (await fetch(URL)).ok; } catch { return false; }
}

let child = null;
if (!(await up())) {
  console.log('Servidor apagado: arrancando vite temporalmente...');
  child = spawn('npx', ['vite'], { shell: true, stdio: 'ignore' });
  for (let i = 0; i < 40 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
}

const problems = [];
const browser = await chromium.launch({
  executablePath: chromePath,
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('console', (m) => {
  if (['error', 'warning'].includes(m.type())) problems.push(`[${m.type()}] ${m.text()}`);
});
page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`));
page.on('requestfailed', (r) => problems.push(`[requestfailed] ${r.url()} ${r.failure()?.errorText}`));

await page.goto(URL, { waitUntil: 'load' });
try {
  await page.waitForFunction('window.__ready === true', null, { timeout: 30000 });
} catch {
  problems.push('[check] la escena no marco __ready en 30 s');
}
await page.waitForTimeout(2500);
mkdirSync('captures', { recursive: true });
await page.screenshot({ path: 'captures/check.png' });
await browser.close();
if (child) child.kill();

console.log('Captura: captures/check.png');
if (problems.length) {
  console.log(`Errores/avisos (${problems.length}):`);
  problems.forEach((p) => console.log(' - ' + p));
  process.exit(1);
}
console.log('Sin errores de consola.');
