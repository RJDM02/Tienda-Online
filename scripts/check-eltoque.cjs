/* Diagnostic only: no application requests, database writes or rate persistence. */
const { chromium } = require('@playwright/test');

const URL = 'https://eltoque.com/tasas-de-cambio-cuba';
const months = 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ');

async function main() {
  let browser;
  try {
    browser = await chromium.launch({
      headless: true,
      ...(process.env.PW_BROWSER_CHANNEL ? { channel: process.env.PW_BROWSER_CHANNEL } : {}),
    });
    const context = await browser.newContext({ locale: 'es-CU', timezoneId: 'America/Havana' });
    const page = await context.newPage();
    const response = await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
    console.log('HTTP inicial:', response?.status());
    // Allow normal client-side rendering, without interacting with verification challenges.
    await page.waitForFunction(() => /Mercado Informal de Divisas en Cuba/i.test(document.body?.innerText || ''), { }, { timeout: 15000 }).catch(() => {});
    const text = (await page.locator('body').innerText({ timeout: 5000 })).replace(/\s+/g, ' ');
    console.log('URL final:', page.url());
    const title = await page.title();
    console.log('Título:', title);
    const challenge = /just a moment|un momento|verify you are human|verifica que eres humano|checking your browser/i.test(`${title} ${text}`);
    console.log('Pantalla de verificación:', challenge);
    if (challenge) throw new Error('El navegador también recibe una pantalla de verificación. No se obtuvo una tasa.');
    const marker = /Mercado Informal de Divisas en Cuba\s*\(Tiempo Real\)/i.exec(text);
    if (!marker) throw new Error('No aparece la tabla del mercado informal.');
    const section = text.slice(marker.index + marker[0].length);
    const date = /(\d{1,2}) de (\w+) de (\d{4}) a las (\d{1,2}):(\d{2})\s*([ap])\.?\s*m\.?/i.exec(section);
    if (!date) throw new Error('No se encontró la fecha de publicación.');
    const matches = [...section.slice(0, date.index).matchAll(/(?<!\d)1\s+USD\s+Dólar Estadounidense\s+((?:\d+|\d{1,3}(?:,\d{3})+)\.\d{2})\s*CUP/gi)];
    if (matches.length !== 1) throw new Error('No se identificó una única tasa de USD en efectivo.');
    const rate = matches[0][1].replaceAll(',', '');
    if (!(Number(rate) > 0 && Number(rate) < 1000000)) throw new Error('Tasa fuera de rango.');
    const publishedDay = `${date[3]}-${String(months.indexOf(date[2].toLowerCase()) + 1).padStart(2, '0')}-${date[1].padStart(2, '0')}`;
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Havana', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    console.log('USD efectivo → CUP:', rate);
    console.log('Fecha publicada:', date[0]);
    console.log('Fecha de hoy en La Habana:', today);
    if (publishedDay !== today) throw new Error('La fecha publicada no corresponde a hoy.');
    console.log('LECTURA CORRECTA. Diagnóstico únicamente; no se guardó ni aplicó esta tasa.');
  } catch (error) {
    console.error('DIAGNÓSTICO:', error.message);
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close();
  }
}

main();
