const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
  // Never send requests or create sales in the production backend during this smoke test.
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/api/')) {
      const data = url.pathname.includes('listar_item_activo') || url.pathname === '/api/pedidos/'
        ? { count: 0, results: [], next: null, previous: null }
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
