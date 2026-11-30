/* Read-only diagnostic of the public calculator linked by elTOQUE. */
const { chromium } = require('@playwright/test');
const SOURCE = 'https://iframe.cubanomic.com/calculator/fiat';

async function main() {
  let browser;
  try {
    browser = await chromium.launch({ headless: true,
      ...(process.env.PW_BROWSER_CHANNEL ? { channel: process.env.PW_BROWSER_CHANNEL } : {}),
    });
    const context = await browser.newContext({ locale: 'es-CU', timezoneId: 'America/Havana' });
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    const response = await page.goto(SOURCE, { waitUntil: 'networkidle', timeout: 30000 });
    console.log('HTTP:', response?.status());
    if (!response?.ok()) throw new Error('No se pudo cargar la calculadora pública.');
    await page.locator('.change-date b').waitFor();
    await page.locator('#qty').fill('1');
    await page.locator('select').selectOption({ label: 'USD' });
    const cup = page.locator('.price-box').filter({ hasText: /\bCUP\s*$/ });
    await cup.waitFor();
    if (await cup.count() !== 1) throw new Error('Resultado CUP ambiguo.');
    const rawRate = (await cup.locator('b').innerText()).trim();
    if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)\.\d{2}$/.test(rawRate)) throw new Error('Formato de tasa inesperado.');
    const rate = rawRate.replaceAll(',', '');
    if (!(Number(rate) > 0 && Number(rate) < 1000000)) throw new Error('Tasa inválida.');
    if (await page.locator('#qty').inputValue() !== '1' || await page.locator('select').inputValue() !== 'USD') {
      throw new Error('La selección de moneda o cantidad cambió.');
    }
    const date = (await page.locator('.change-date b').innerText()).trim();
    const time = (await page.locator('.change-type b').innerText()).trim();
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Havana', year: 'numeric', month: 'numeric', day: 'numeric',
    }).formatToParts(new Date()).map(p => [p.type, p.value]));
    const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(date);
    if (!match || Number(match[1]) !== Number(parts.day) || Number(match[2]) !== Number(parts.month) || match[3] !== parts.year) {
      throw new Error(`La fecha publicada no es la de hoy en La Habana: ${date}`);
    }
    console.log(JSON.stringify({ fuente: SOURCE, moneda: 'USD', cantidad: 1, moneda_destino: 'CUP', tasa: rate, fecha_publicada: date, hora_publicada: time }, null, 2));
    console.log('LECTURA CORRECTA. No se guardó ni aplicó esta tasa.');
  } catch (error) {
    console.error('DIAGNÓSTICO:', error.message);
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close();
  }
}

main();
