import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import PointOfSaleWorkspace from './PointOfSaleWorkspace';
import { apiFetch } from '../auth/session';

jest.mock('../auth/session', () => ({ apiFetch: jest.fn() }));
jest.mock('../config/apiConfig', () => ({ API_URL: 'http://localhost/api' }));

const points = [{ id: 1, nombre: 'Centro', activo: true }, { id: 2, nombre: 'Playa', activo: true }];
const stock = [{ id: 10, nombre: 'Consola', cantidad: 5, actualizado: '2026-12-07T10:00:00Z' }];
const page = results => ({ results, count: results.length, next: null, previous: null });
const reply = (data, ok = true) => ({ ok, json: async () => data });
const posts = () => apiFetch.mock.calls.filter(([, options]) => options.method === 'POST');

beforeEach(() => {
  localStorage.setItem('authToken', 'token');
  apiFetch.mockReset();
  apiFetch.mockImplementation(async (url, options) => {
    if (options.method === 'POST') return reply({});
    if (url.includes('listar_punto_venta')) return reply(points);
    if (url.includes('/inventario/')) return reply(url.includes('/2/') ? [{ ...stock[0], id: 20, nombre: 'Mando' }] : stock);
    if (url.includes('/conteos/')) return reply(page([]));
    if (url.includes('/recepciones/')) return reply(page([]));
    if (url.includes('/catalogo-recepcion/')) return reply({ results: [{ producto: 3, nombre: 'Consola' }], condiciones: [{ id: 1, nombre: 'Nuevo' }], subcategorias: [{ id: 2, nombre: 'Consolas / Portátiles' }], garantias: [] });
    if (url.includes('/ventas/')) return reply({ ...page([{ id: 7, nombre: 'Consola', fecha: '2026-12-07', estado: 'procesado', moneda: 'USD', importe: '100.25', cobro_registrado: false }]), totales: [] });
    if (url.includes('/caja/')) return reply({ ...page([]), saldos: { USD: '50.25' }, monedas: ['USD', 'CUP'] });
    throw new Error(`Unexpected URL ${url}`);
  });
});

test('receipt requires selection and reason, confirms addition and preserves id on retry', async () => {
  const original = apiFetch.getMockImplementation();
  let failed = false;
  apiFetch.mockImplementation(async (url, options) => {
    if (options.method === 'POST' && !failed) { failed = true; throw new Error('Conexión interrumpida'); }
    return original(url, options);
  });
  render(<PointOfSaleWorkspace />);
  fireEvent.click(await screen.findByRole('button', { name: 'Recepciones', exact: true }));
  fireEvent.click(await screen.findByRole('button', { name: 'Recibir mercancía' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Consola Producto' }));
  fireEvent.change(screen.getByLabelText('Unidades recibidas'), { target: { value: '10' } });
  expect(screen.getByRole('button', { name: 'Revisar recepción' })).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Motivo / referencia de recepción'), { target: { value: 'Factura 123' } });
  fireEvent.click(screen.getByRole('button', { name: 'Revisar recepción' }));
  expect(posts()).toHaveLength(0);
  expect(screen.getByRole('dialog')).toHaveTextContent('+10 unidades');
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar recepción', exact: true }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Conexión interrumpida');
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar recepción', exact: true }));
  await screen.findByText('Recepción registrada. Las unidades se sumaron al inventario.');
  expect(posts()).toHaveLength(2);
  expect(JSON.parse(posts()[0][1].body)).toEqual(JSON.parse(posts()[1][1].body));
  expect(JSON.parse(posts()[0][1].body)).toMatchObject({ producto: 3, cantidad: 10, motivo: 'Factura 123' });
});

test('new product is submitted with its initial receipt and selected category', async () => {
  render(<PointOfSaleWorkspace />);
  fireEvent.click(await screen.findByRole('button', { name: 'Recepciones', exact: true }));
  fireEvent.click(await screen.findByRole('button', { name: 'Recibir mercancía' }));
  await screen.findByRole('button', { name: 'Consola Producto' });
  fireEvent.change(screen.getByLabelText('Tipo de recepción'), { target: { value: 'nuevo' } });
  for (const [label, value] of [['Nombre del producto', 'Mando'], ['Condición', '1'], ['Categoría / subcategoría', '2'], ['Precio de venta (USD)', '25.50'], ['Unidades recibidas', '4'], ['Motivo / referencia de recepción', 'Entrega proveedor']]) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
  fireEvent.click(screen.getByRole('button', { name: 'Revisar recepción' }));
  expect(screen.getByRole('dialog')).toHaveTextContent('Se creará el producto');
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar recepción', exact: true }));
  await screen.findByText('Recepción registrada. Las unidades se sumaron al inventario.');
  expect(JSON.parse(posts()[0][1].body)).toMatchObject({ nuevo_producto: { nombre: 'Mando', condicion: 1, sub_categoria: [2], precio: '25.50' }, cantidad: 4 });
});

test('counts require a reason and confirmation sends the original stock snapshot', async () => {
  render(<PointOfSaleWorkspace />);
  fireEvent.change(await screen.findByLabelText('Conteo de Consola'), { target: { value: '0' } });
  expect(screen.getByRole('button', { name: 'Revisar conteo' })).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Motivo de Consola'), { target: { value: 'Faltante verificado' } });
  fireEvent.click(screen.getByRole('button', { name: 'Revisar conteo' }));
  expect(posts()).toHaveLength(0);
  const dialog = await screen.findByRole('dialog');
  expect(dialog).toHaveTextContent('5 → 0');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar rectificaciones' }));
  await screen.findByText('Conteo registrado.');
  expect(JSON.parse(posts()[0][1].body)).toMatchObject({ lineas: [{ inventario: 10, cantidad_actual: 5, cantidad_contada: 0, actualizado: stock[0].actualizado, motivo: 'Faltante verificado' }] });
});

test('failed count preserves inputs and retries with the same id', async () => {
  const original = apiFetch.getMockImplementation();
  let failed = false;
  apiFetch.mockImplementation(async (url, options) => {
    if (options.method === 'POST' && !failed) { failed = true; throw new Error('Conexión interrumpida'); }
    return original(url, options);
  });
  render(<PointOfSaleWorkspace />);
  fireEvent.change(await screen.findByLabelText('Conteo de Consola'), { target: { value: '4' } });
  fireEvent.change(screen.getByLabelText('Motivo de Consola'), { target: { value: 'Faltante' } });
  fireEvent.click(screen.getByRole('button', { name: 'Revisar conteo' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Confirmar rectificaciones' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Conexión interrumpida');
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar rectificaciones' }));
  await screen.findByText('Conteo registrado.');
  expect(posts()).toHaveLength(2);
  expect(JSON.parse(posts()[0][1].body).id).toBe(JSON.parse(posts()[1][1].body).id);
});

test('changing points clears the old count draft and loads only the selected point', async () => {
  render(<PointOfSaleWorkspace />);
  fireEvent.change(await screen.findByLabelText('Conteo de Consola'), { target: { value: '2' } });
  fireEvent.change(screen.getByLabelText('Punto de venta'), { target: { value: '2' } });
  expect(await screen.findByLabelText('Conteo de Mando')).toHaveValue(null);
  expect(screen.queryByLabelText('Conteo de Consola')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Revisar conteo' })).toBeDisabled();
});

test('a sale collection lets the worker distinguish a bank transfer from cash', async () => {
  render(<PointOfSaleWorkspace />);
  fireEvent.click(await screen.findByRole('button', { name: 'Ventas y contabilidad' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Registrar cobro' }));
  fireEvent.change(screen.getByLabelText('Medio de cobro'), { target: { value: 'transferencia' } });
  fireEvent.change(screen.getByLabelText('Motivo / referencia'), { target: { value: 'Transferencia confirmada 1234' } });
  fireEvent.click(screen.getByRole('button', { name: 'Registrar movimiento' }));
  await screen.findByText('Movimiento de caja registrado.');
  expect(JSON.parse(posts()[0][1].body)).toMatchObject({ tipo: 'cobro', venta_id: 7, metodo: 'transferencia', motivo: 'Transferencia confirmada 1234' });
});

test('unassigned workers see an explanation and do not request inventory', async () => {
  apiFetch.mockResolvedValue(reply([]));
  render(<PointOfSaleWorkspace />);
  await screen.findByText(/No tienes puntos de venta asignados/);
  expect(apiFetch).toHaveBeenCalledTimes(1);
});

test('inventory pagination and search preserve all counted rows in the review', async () => {
  const original = apiFetch.getMockImplementation();
  apiFetch.mockImplementation((url, options) => url.includes('/inventario/')
    ? Promise.resolve(reply(Array.from({ length: 16 }, (_, index) => ({ ...stock[0], id: index + 1, nombre: `Producto ${index + 1}` }))))
    : original(url, options));
  render(<PointOfSaleWorkspace />);
  fireEvent.change(await screen.findByLabelText('Conteo de Producto 1'), { target: { value: '4' } });
  fireEvent.change(screen.getByLabelText('Motivo de Producto 1'), { target: { value: 'Primer faltante' } });
  fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
  fireEvent.change(screen.getByLabelText('Conteo de Producto 16'), { target: { value: '3' } });
  fireEvent.change(screen.getByLabelText('Motivo de Producto 16'), { target: { value: 'Segundo faltante' } });
  fireEvent.change(screen.getByLabelText('Buscar producto'), { target: { value: 'Producto 1' } });
  expect(screen.getByLabelText('Conteo de Producto 1')).toHaveValue(4);
  expect(screen.getByLabelText('Conteo de Producto 16')).toHaveValue(3);
  fireEvent.click(screen.getByRole('button', { name: 'Revisar conteo' }));
  const dialog = await screen.findByRole('dialog');
  expect(dialog).toHaveTextContent('Primer faltante');
  expect(dialog).toHaveTextContent('Segundo faltante');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar rectificaciones' }));
  await screen.findByText('Conteo registrado.');
  expect(JSON.parse(posts()[0][1].body).lineas.map(line => line.inventario)).toEqual([1, 16]);
});

test('empty history hides navigation and an empty cash register starts with opening balance', async () => {
  render(<PointOfSaleWorkspace />);
  fireEvent.click(await screen.findByRole('button', { name: 'Historial de conteos' }));
  await screen.findByText('Todavía no hay conteos registrados');
  expect(screen.queryByRole('button', { name: 'Anterior' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Caja', exact: true }));
  fireEvent.click(await screen.findByRole('button', { name: 'Registrar saldo inicial' }));
  expect(screen.getByLabelText('Tipo')).toHaveValue('apertura');
  expect(screen.getByRole('button', { name: 'Registrar movimiento' })).toBeDisabled();
});

test('cash history errors stay visible instead of displaying a misleading zero balance', async () => {
  const original = apiFetch.getMockImplementation();
  apiFetch.mockImplementation((url, options) => url.includes('/caja/') ? Promise.resolve(reply({ detail: 'Acceso revocado' }, false)) : original(url, options));
  render(<PointOfSaleWorkspace />);
  fireEvent.click(await screen.findByRole('button', { name: 'Caja' }));
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Acceso revocado'));
  expect(screen.queryByText(/Aún no hay movimientos/)).not.toBeInTheDocument();
});
