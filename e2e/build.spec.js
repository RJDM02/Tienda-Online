const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
  // Never send requests or create sales in the production backend during this smoke test.
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/api/')) {
      const data = url.pathname.includes('listar_item_activo') || url.pathname.includes('listar_item_all') || url.pathname === '/api/pedidos/'
        ? { count: 0, results: [], next: null, previous: null }
        : url.pathname.includes('/listar_imagen/') ? { imagenes: [] }
        : url.pathname.includes('/listar_variaciones_x_item/') ? { variaciones: [] }
        : [];
      return route.fulfill({ json: data, headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
      } });
    }
    if (url.origin !== 'http://127.0.0.1:4173') return route.abort();
    return route.continue();
  });
});

for (const path of ['/', '/shop', '/registro', '/crear-venta']) {
  test(`the production build renders a direct visit to ${path}`, async ({ page }) => {
    const errors = [];
    const failedAssets = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => {
      if (response.url().includes('/assets/') && !response.ok()) failedAssets.push(response.url());
    });
    await page.goto(path);
    await expect(page.locator('#root')).not.toBeEmpty();
    await expect(page.getByText('Cargando página...', { exact: true })).toHaveCount(0);
    await expect(page).toHaveTitle('VideoJuegos Habana');
    expect(await page.evaluate(() => typeof window.__VJH_BUILD__)).toBe('string');
    expect(errors).toEqual([]);
    expect(failedAssets).toEqual([]);
  });
}

test('a guest cannot open the administrative sales route', async ({ page }) => {
  await page.goto('/admin-ventas');
  await expect(page).toHaveURL('http://127.0.0.1:4173/');
  await expect(page.locator('#root')).not.toBeEmpty();
});

test('home avoids administrative bundles and loads the shop when navigating', async ({ page }) => {
  const scripts = [];
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (request.resourceType() === 'script') scripts.push(new URL(request.url()).pathname);
  });
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Empiece su compra' })).toBeVisible();
  expect(scripts.some(path => /\/(Admin|Accounting|Statistics|Remesa|CartesianChart)/.test(path))).toBe(false);
  expect(scripts.some(path => path.includes('/ShopPage-'))).toBe(false);
  await page.getByRole('link', { name: 'Empiece su compra' }).click();
  await expect(page).toHaveURL('http://127.0.0.1:4173/shop');
  await expect.poll(() => scripts.some(path => path.includes('/ShopPage-'))).toBe(true);
  await expect(page.getByText('Cargando página...', { exact: true })).toHaveCount(0);
  expect(errors).toEqual([]);
});

for (const [path, endpoint] of [
  ['/admin-cliente', '/api/listar_cliente_all/'],
  ['/admin-condicion', '/api/listar_condicion/'],
  ['/admin-domicilios', '/api/listar_domicilio/'],
  ['/admin-divisas', '/api/listar_moneda/'],
  ['/admin-regalos', '/api/listar_regalo/'],
  ['/admin-item-images/1', '/api/listar_imagen/1/'],
  ['/admin-item', '/api/listar_item_all/'],
  ['/admin-punto-venta', '/api/listar_inventario_ubicacion/'],
  ['/admin-subcategoria', '/api/listar_subcategoria/'],
  ['/admin-variacion/1', '/api/listar_variaciones_x_item/1/'],
  ['/admin-garantias', '/api/listar_garantia/'],
  ['/admin-trabajador', '/api/listar_trabajador/'],
  ['/notificaciones', '/api/listar_notificaciones_super_administrador/'],
]) {
  test(`the lazy page ${path} loads its data without a request loop`, async ({ page }) => {
    const errors = [];
    let calls = 0;
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => {
      if (new URL(request.url()).pathname === endpoint && request.method() === 'GET') calls += 1;
    });
    await page.addInitScript(() => {
      const user = { user_id: 1, username: 'prueba', rol: 'Super_Administrador', exp: Math.floor(Date.now() / 1000) + 3600 };
      localStorage.setItem('userData', JSON.stringify(user));
      localStorage.setItem('authToken', `e30.${btoa(JSON.stringify(user))}.test`);
    });
    await page.goto(path);
    await expect.poll(() => calls).toBeGreaterThan(0);
    await expect(page.getByText('Cargando página...', { exact: true })).toHaveCount(0);
    // Allow effects caused by the API response to run before checking for repeated fetching.
    await page.waitForTimeout(350);
    expect(calls).toBe(1);
    if (path === '/admin-variacion/1') {
      const nextProduct = page.waitForRequest(request => new URL(request.url()).pathname === '/api/listar_variaciones_x_item/2/');
      await page.evaluate(() => {
        window.history.pushState({}, '', '/admin-variacion/2');
        window.dispatchEvent(new PopStateEvent('popstate'));
      });
      await nextProduct;
      await expect(page).toHaveURL('http://127.0.0.1:4173/admin-variacion/2');
    }
    expect(errors).toEqual([]);
  });
}

for (const role of ['Cliente', 'Gestor de Venta', 'Encargado de Punto de Venta', 'Administrador', 'Super_Administrador']) {
  test(`the built router preserves administrative access for ${role}`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(role => {
      const user = { user_id: 1, username: 'prueba', rol: role, exp: Math.floor(Date.now() / 1000) + 3600 };
      localStorage.setItem('userData', JSON.stringify(user));
      localStorage.setItem('authToken', `e30.${btoa(JSON.stringify(user))}.test`);
    }, role);
    await page.goto('/admin-ventas');
    const allowed = ['Administrador', 'Super_Administrador'].includes(role);
    await expect(page).toHaveURL(`http://127.0.0.1:4173/${allowed ? 'admin-ventas' : ''}`);
    await expect(page.locator('#root')).not.toBeEmpty();
    if (allowed) await expect(page.getByRole('heading', { name: 'Pedidos agrupados' })).toBeVisible();
    expect(errors).toEqual([]);
  });
}
