const { test, expect } = require('@playwright/test');

const inventory = [
  { id: 1, nombre: 'Laptop HP 12.5 pulgadas · i5 / 8 GB / 128 GB', cantidad: 4 },
  { id: 2, nombre: 'EcoFlow 45W · Panel solar portátil', cantidad: 2 },
  { id: 3, nombre: 'Licuadora Ninja Classic 1000W · Jarra de 72 oz', cantidad: 0 },
  { id: 4, nombre: 'Nintendo Switch OLED · Blanco', cantidad: 6 },
].map(row => ({ ...row, actualizado: '2026-12-07T10:00:00Z' }));
const paginated = results => ({ count: results.length, results, next: null, previous: null });
const sales = {
  ...paginated([
    { id: 421, fecha: '2026-12-07', nombre: inventory[0].nombre, cliente: 'Cliente de prueba', estado: 'procesado', importe: '320.00', moneda: 'Dólares', cobro_registrado: false },
    { id: 420, fecha: '2026-12-06', nombre: inventory[3].nombre, cliente: 'Venta de mostrador', estado: 'procesado', importe: '495.00', moneda: 'Dólares', cobro_registrado: true },
    { id: 419, fecha: '2026-12-06', nombre: inventory[1].nombre, cliente: '', estado: 'cancelado', importe: '190.00', moneda: 'Dólares', cobro_registrado: false },
  ]),
  totales: [{ moneda_nombre: 'Dólares', ventas: '815.00', comision_punto: '25.00' }, { moneda_nombre: 'Pesos cubanos', ventas: '24000.00', comision_punto: '1200.00' }],
};

async function mockWorkspace(page) {
  const state = { empty: false };
  await page.addInitScript(() => {
    const user = { user_id: 1, username: 'revision-local', rol: 'Encargado de Punto de Venta', exp: Math.floor(Date.now() / 1000) + 3600 };
    localStorage.setItem('userData', JSON.stringify(user));
    localStorage.setItem('authToken', `e30.${btoa(JSON.stringify(user))}.test`);
  });
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/api/')) {
      const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      // All requests are simulated; nothing reaches the real backend.
      if (route.request().method() !== 'GET') return route.fulfill({ status: 201, json: {}, headers });
      let data = [];
      if (url.pathname.endsWith('/listar_punto_venta/')) data = [{ id: 1, nombre: 'Lawton', activo: true }];
      if (url.pathname.endsWith('/inventario/')) data = inventory;
      if (url.pathname.endsWith('/catalogo-recepcion/')) data = { results: [{ producto: 1, nombre: inventory[0].nombre }, { variacion: 2, nombre: inventory[3].nombre }], condiciones: [{ id: 1, nombre: 'Nuevo' }], subcategorias: [{ id: 1, nombre: 'Tecnología / Consolas' }], garantias: [{ id: 1, tiempo: '30 días' }] };
      if (url.pathname.endsWith('/recepciones/')) data = paginated(state.empty ? [] : [{ id: '7f539ca0-0b61-4dd9-bfda-fd84172694b1', fecha: '2026-12-07T11:30:00Z', autor: 'Encargado de prueba', nombre: inventory[0].nombre, cantidad_anterior: 4, cantidad_recibida: 10, cantidad_final: 14, motivo: 'Entrega del proveedor. Factura 123.', producto_nuevo: false }]);
      if (url.pathname.endsWith('/ventas/')) data = state.empty ? { ...paginated([]), totales: [] } : sales;
      if (url.pathname.endsWith('/conteos/')) data = paginated(state.empty ? [] : [{ id: 'conteo-demo-001', fecha: '2026-12-07T10:30:00Z', autor: 'Encargado de prueba', lineas: [
        { inventario: 1, nombre: inventory[0].nombre, cantidad_anterior: 5, cantidad_contada: 4, diferencia: -1, motivo: 'Faltante detectado al revisar el almacén del punto.' },
        { inventario: 2, nombre: inventory[1].nombre, cantidad_anterior: 2, cantidad_contada: 2, diferencia: 0, motivo: 'Conteo físico verificado.' },
      ] }]);
      if (url.pathname.endsWith('/caja/')) data = { ...paginated(state.empty ? [] : [
        { id: 'cash-1', fecha: '2026-12-07T10:30:00Z', autor: 'Encargado de prueba', tipo: 'cobro', importe: '495.00', moneda: 'Dólares', metodo: 'efectivo', motivo: 'Pago recibido en mostrador.', venta_id: 420, reembolsado: false },
        { id: 'cash-2', fecha: '2026-12-07T09:30:00Z', autor: 'Administrador de prueba', tipo: 'salida', importe: '20.00', moneda: 'Dólares', metodo: 'efectivo', motivo: 'Entrega para transporte de mercancía.' },
        { id: 'cash-3', fecha: '2026-12-07T08:30:00Z', autor: 'Encargado de prueba', tipo: 'apertura', importe: '50.00', moneda: 'Dólares', metodo: 'efectivo', motivo: 'Fondo inicial verificado.' },
      ]), saldos: state.empty ? {} : { 'Dólares': '525.00' }, monedas: ['Dólares', 'Pesos cubanos'], aperturas: state.empty ? [] : ['Dólares'] };
      return route.fulfill({ json: data, headers });
    }
    if (url.origin !== 'http://127.0.0.1:4173') return route.abort();
    return route.continue();
  });
  return state;
}

for (const [size, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
  test(`POS ${size}: sections, receipts, dialogs and empty states without overflow`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const state = await mockWorkspace(page);
    await page.goto('/mi-punto-venta');
    await expect(page.getByLabel(`Conteo de ${inventory[0].nombre}`)).toBeVisible();
    const screenshot = async name => {
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      const dialogOpen = await page.getByRole('dialog').count() > 0;
      if (!dialogOpen) await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: testInfo.outputPath(`${size}-${name}.png`), fullPage: !dialogOpen, animations: 'disabled' });
    };
    const tabs = page.getByRole('navigation', { name: 'Secciones del punto de venta' });
    await screenshot('inventory');
    await tabs.getByRole('button', { name: 'Recepciones', exact: true }).click();
    await expect(page.getByText('Entrega del proveedor. Factura 123.')).toBeVisible();
    await screenshot('receipts');
    await page.getByRole('button', { name: 'Recibir mercancía', exact: true }).click();
    await page.getByRole('button', { name: `${inventory[0].nombre} Producto`, exact: true }).click();
    await page.getByLabel('Unidades recibidas').fill('10');
    await page.getByLabel('Motivo / referencia de recepción').fill('Factura 123');
    await screenshot('receipt-dialog');
    await page.getByRole('button', { name: 'Revisar recepción' }).click();
    await expect(page.getByRole('dialog')).toContainText('+10 unidades');
    await screenshot('receipt-confirm');
    await page.getByRole('button', { name: 'Confirmar recepción', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.getByRole('button', { name: 'Recibir mercancía', exact: true }).click();
    await page.getByRole('combobox', { name: 'Tipo de recepción', exact: true }).selectOption('nuevo');
    await page.getByLabel('Nombre del producto', { exact: true }).fill('Mando inalámbrico');
    await page.getByRole('combobox', { name: 'Condición', exact: true }).selectOption('1');
    await page.getByRole('combobox', { name: 'Categoría / subcategoría', exact: true }).selectOption('1');
    await page.getByLabel('Precio de venta (USD)', { exact: true }).fill('25.50');
    await page.getByLabel('Unidades recibidas').fill('4');
    await page.getByLabel('Motivo / referencia de recepción').fill('Alta y recepción del proveedor');
    await screenshot('receipt-new-product');
    await page.getByRole('button', { name: 'Revisar recepción' }).click();
    await expect(page.getByRole('dialog')).toContainText('Se creará el producto');
    await page.getByRole('button', { name: 'Volver', exact: true }).click();
    await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await tabs.getByRole('button', { name: 'Inventario y conteo', exact: true }).click();
    await page.getByLabel(`Conteo de ${inventory[0].nombre}`).fill('3');
    await page.getByLabel(`Motivo de ${inventory[0].nombre}`).fill('Faltante verificado en conteo local.');
    await page.getByRole('button', { name: 'Revisar conteo' }).click();
    await expect(page.getByRole('dialog')).toContainText('4 → 3');
    await screenshot('count-dialog');
    await page.getByRole('button', { name: 'Volver', exact: true }).click();
    await tabs.getByRole('button', { name: 'Historial de conteos' }).click();
    await expect(page.getByText('Faltante detectado al revisar el almacén del punto.')).toBeVisible();
    await screenshot('history');
    await tabs.getByRole('button', { name: 'Ventas y contabilidad' }).click();
    await expect(page.locator('.pos-summary-card')).toHaveCount(2);
    await expect(page.getByLabel('Hasta')).toBeVisible();
    await screenshot('sales');
    await page.getByRole('button', { name: 'Registrar cobro', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await screenshot('payment-dialog');
    await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await tabs.getByRole('button', { name: 'Caja', exact: true }).click();
    await expect(page.getByText('525,00')).toBeVisible();
    await screenshot('cash');
    state.empty = true;
    await tabs.getByRole('button', { name: 'Historial de conteos' }).click();
    await expect(page.getByText('Todavía no hay conteos registrados')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Anterior', exact: true })).toHaveCount(0);
    await screenshot('empty-history');
    await tabs.getByRole('button', { name: 'Caja', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Registrar saldo inicial' })).toBeVisible();
    await expect(page.locator('.pos-panel table')).toHaveCount(0);
    await screenshot('empty-cash');
    await page.getByRole('button', { name: 'Registrar saldo inicial' }).click();
    await expect(page.getByRole('combobox', { name: 'Tipo', exact: true })).toHaveValue('apertura');
    await screenshot('opening-dialog');
    expect(errors).toEqual([]);
  });
}
