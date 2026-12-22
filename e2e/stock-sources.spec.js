const { test, expect } = require('@playwright/test');
test.setTimeout(60000);

const orderId = 'dff613b4-11cb-4de2-a61a-f427e84024ae';
const lines = [11, 12].map(id => ({ id: id + 100, venta_id: id, nombre: `Consola ${id}`,
  cliente: 'Cliente de prueba', telefono: '555', estado: 'pendiente', sede: 'Principal',
  moneda: 'USD', importe: '100', detalles: {}, domicilio: 'Recogida' }));
const order = { id: orderId, estado: 'pendiente', lineas: lines,
  totales: { USD: { importe_vigente: '200', reembolso_pendiente: '0' } } };

async function mockSales(page, role) {
  const patches = [];
  await page.addInitScript(role => {
    const user = { user_id: 1, username: 'local-test', rol: role, exp: Math.floor(Date.now() / 1000) + 3600 };
    localStorage.setItem('userData', JSON.stringify(user));
    localStorage.setItem('authToken', `e30.${btoa(JSON.stringify(user))}.test`);
  }, role);
  await page.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.startsWith('/api/')) {
      const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS' };
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      if (request.method() === 'PATCH') {
        patches.push({ path: url.pathname, body: request.postDataJSON() });
        return route.fulfill({ json: { errores: [] }, headers });
      }
      let data = [];
      if (url.pathname.endsWith('/origenes_venta/')) data = { ventas: request.postDataJSON().venta_ids.map(id => ({
        venta_id: id, nombre: `Consola ${id}`, grupo: 'producto:1', origen_actual: null,
        opciones: [{ punto_venta_id: null, nombre: 'Principal', disponible: 2, reservadas: 2 },
          { punto_venta_id: 2, nombre: 'Lawton', disponible: 3, reservadas: 0 }]
      })) };
      if (url.pathname.endsWith('/pedidos/')) data = { results: [order], count: 1 };
      if (url.pathname.endsWith('/listar_venta/')) data = lines.map(line => ({ id: line.venta_id, pedido_id: orderId }));
      if (url.pathname.endsWith('/listar_domicilio/')) data = [{ id: 1, ubicacion: 'Recogida', precio: 0 }];
      if (url.pathname.includes('/listar_detalle_venta/')) data = {
        domicilio: { id: 1 }, horario_deseado_entrega: '2026-12-22T12:00:00-05:00',
        estado: '', porcentaje_descuento: 0, vuelto: 0,
      };
      return route.fulfill({ json: data, headers });
    }
    if (url.origin !== 'http://127.0.0.1:4173') return route.abort();
    return route.continue();
  });
  await page.goto('/admin-ventas');
  await expect(page.getByRole('heading', { name: 'Listado de Ventas' })).toBeVisible();
  await expect(page.getByText(orderId.slice(0, 8), { exact: true })).toBeVisible();
  return patches;
}

for (const role of ['Administrador', 'Super_Administrador']) {
  for (const mode of ['pedido', 'masivo', 'individual']) {
    test(`${role}: ${mode} requires an origin before confirmation`, async ({ page }) => {
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      const patches = await mockSales(page, role);
      if (mode === 'pedido') {
        await page.getByRole('button', { name: 'Procesar', exact: true }).click();
        await page.getByRole('dialog').getByRole('button', { name: 'Confirmar', exact: true }).click();
      } else if (mode === 'masivo') {
        await page.getByRole('checkbox').first().check();
        await page.getByRole('button', { name: 'Aceptar seleccionadas' }).click();
      } else {
        await page.getByRole('button', { name: /Expand row/ }).click();
        await page.getByRole('button', { name: 'Editar unidad' }).first().click();
        const edit = page.getByRole('dialog', { name: 'Modificar Venta #11' });
        await edit.locator('.ant-select-selector').filter({ has: page.locator('#estado') }).click();
        await page.getByRole('option', { name: 'Procesado', exact: true }).click();
        await edit.getByRole('button', { name: 'OK', exact: true }).click();
      }
      const modal = page.getByRole('dialog', { name: 'Seleccionar local de salida' });
      await expect(modal).toBeVisible();
      const submit = modal.getByRole('button', { name: 'Confirmar origen y procesar' });
      await expect(submit).toBeDisabled();
      expect(patches).toEqual([]);
      for (const id of mode === 'individual' ? [11] : [11, 12]) {
        await modal.getByRole('combobox', { name: `Local de salida venta ${id}` }).click();
        await page.locator('.ant-select-dropdown:visible').getByText('Lawton: 3 disponibles (0 reservadas)', { exact: true }).click();
      }
      await expect(submit).toBeEnabled();
      await submit.click();
      await expect.poll(() => patches.length).toBe(1);
      if (mode === 'individual') {
        expect(patches[0].path).toBe('/api/editar_venta/11/');
        expect(patches[0].body).toMatchObject({ estado: 'procesado', punto_venta_origen_id: 2 });
      } else {
        expect(patches[0].path).toBe(mode === 'pedido' ? `/api/pedidos/${orderId}/accion/` : '/api/editar_ventas_masivo/');
        expect(patches[0].body.origenes).toEqual({ 11: 2, 12: 2 });
      }
      expect(errors).toEqual([]);
    });
  }
}
