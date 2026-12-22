
import { configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import OrderPackages, { eligibleOrderLines } from './OrderPackages';
import apiClient from '../auth/apiClient';

jest.mock('../auth/apiClient', () => ({ get: jest.fn(), post: jest.fn(), patch: jest.fn() }));

// Exercise real Ant Design tables/modals; CI rendering can exceed Jest's 5s default.
jest.setTimeout(60000);
configure({ asyncUtilTimeout: 10000 });

const order = {
  id: 'dff613b4-11cb-4de2-a61a-f427e84024ae', estado: 'parcialmente_procesado',
  totales: { USD: { importe_vigente: '300.00', reembolso_pendiente: '100.00' } },
  lineas: [
    { id: 1, nombre: 'Pistola', estado: 'procesado', importe: '100', moneda: 'USD', cliente: 'Ana', sede: 'Principal' },
    { id: 2, nombre: 'Pistola', estado: 'procesado', importe: '100', moneda: 'USD', cliente: 'Ana', sede: 'Lawton' },
    { id: 3, venta_id: 6000, nombre: 'Otro', estado: 'pendiente', importe: '100', moneda: 'USD', cliente: 'Ana', sede: 'Lawton' },
    { id: 4, nombre: 'Devuelto', estado: 'devuelto', importe: '100', moneda: 'USD', reembolso_confirmado: null },
    { id: 5, nombre: 'Pagado', estado: 'devuelto', importe: '100', moneda: 'USD', reembolso_confirmado: '2026-11-28' }
  ]
};

beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', { writable: true, value: query => ({
    matches: false, media: query, addListener: jest.fn(), removeListener: jest.fn(),
    addEventListener: jest.fn(), removeEventListener: jest.fn(), dispatchEvent: jest.fn()
  }) });
  const computedStyle = window.getComputedStyle;
  window.getComputedStyle = element => computedStyle(element);
});

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  localStorage.setItem('authToken', 'admin-access');
  apiClient.get.mockResolvedValue({ data: { results: [order], count: 1 } });
  apiClient.patch.mockResolvedValue({ data: order });
  apiClient.post.mockImplementation((url, body) => Promise.resolve({ data: { ventas: body.venta_ids.map(id => ({
    venta_id: id, nombre: 'Hub USB', grupo: 'producto:1', origen_actual: null,
    opciones: [{ punto_venta_id: null, nombre: 'Sede Principal', disponible: 5, reservadas: 1 }]
  })) } }));
});

test('a partial return submits only selected processed units', async () => {
  const onChanged = jest.fn();
  render(<OrderPackages scope="historial" onChanged={onChanged} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Devolver' }));
  const dialog = screen.getByRole('dialog');
  const checkboxes = within(dialog).getAllByRole('checkbox');
  fireEvent.click(checkboxes[2]);
  fireEvent.change(within(dialog).getByLabelText('Motivo'), { target: { value: 'No funciona' } });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar' }));
  await waitFor(() => expect(apiClient.patch).toHaveBeenCalledWith(expect.stringContaining(order.id), {
    accion: 'devolver', lineas: [1], motivo: 'No funciona'
  }, { headers: { Authorization: 'Bearer admin-access' } }));
  await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
});

test('returning all eligible units does not include pending or already returned units', () => {
  expect(eligibleOrderLines(order, 'devolver').map(line => line.id)).toEqual([1, 2]);
  expect(eligibleOrderLines(order, 'cancelar').map(line => line.id)).toEqual([3]);
  expect(eligibleOrderLines(order, 'reembolsar').map(line => line.id)).toEqual([4]);
});

test('refund confirmation requires the payment reference and sends no stock action', async () => {
  render(<OrderPackages scope="historial" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Confirmar reembolso' }));
  const dialog = screen.getByRole('dialog');
  expect(within(dialog).getByRole('button', { name: 'Confirmar' })).toBeDisabled();
  fireEvent.change(within(dialog).getByLabelText('Referencia del pago'), { target: { value: 'Transferencia 123' } });
  localStorage.setItem('authToken', 'renewed-access');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar' }));
  await waitFor(() => expect(apiClient.patch).toHaveBeenCalledWith(expect.stringContaining(order.id), {
    accion: 'reembolsar', lineas: [4], referencia: 'Transferencia 123'
  }, { headers: { Authorization: 'Bearer renewed-access' } }));
});

test('a rejected operation keeps the selection open and does not report success', async () => {
  apiClient.patch.mockRejectedValue({ response: { data: ['La unidad ya cambio de estado'] } });
  const onChanged = jest.fn();
  render(<OrderPackages scope="pendientes" onChanged={onChanged} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Procesar' }));
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Confirmar' }));
  const sourceButton = await screen.findByRole('button', { name: 'Confirmar origen y procesar' });
  await waitFor(() => expect(sourceButton).toBeEnabled());
  fireEvent.click(sourceButton);
  await waitFor(() => expect(apiClient.patch).toHaveBeenCalledTimes(1));
  expect(onChanged).not.toHaveBeenCalled();
  expect(screen.getByRole('dialog')).toBeInTheDocument();
});

test.each(['Administrador', 'Super_Administrador'])('%s sends credentials when listing orders', async rol => {
  localStorage.setItem('userData', JSON.stringify({ rol }));
  render(<OrderPackages scope="pendientes" />);
  await screen.findByRole('button', { name: 'Procesar' });
  expect(apiClient.get).toHaveBeenCalledWith(expect.stringContaining('/pedidos/'), {
    headers: { Authorization: 'Bearer admin-access' },
    params: { ambito: 'pendientes', pagina: 1, buscar: '' }
  });
});

const legacy = {
  id: 'venta-5700', venta_legacy_id: 5700, estado: 'pendiente', totales: order.totales,
  lineas: [{ id: 'venta-5700', venta_id: 5700, nombre: 'Hub USB', estado: 'pendiente', importe: '100', moneda: 'USD', cliente: 'Malvis' }]
};

test.each(['Administrador', 'Super_Administrador'])('%s sees change and product warranties without expanding the order', async rol => {
  localStorage.setItem('userData', JSON.stringify({ rol }));
  const deliveryOrder = { ...order, lineas: [
    { id: 1, nombre: 'Consola', estado: 'pendiente', moneda: 'USD', detalles: { vuelto: '25', garantia: '30' } },
    { id: 2, nombre: 'Mando', estado: 'pendiente', moneda: 'USD', detalles: { vuelto: '0', garantia: '7 días' } },
    { id: 3, nombre: 'Cable', estado: 'pendiente', moneda: 'CUP', detalles: { vuelto: '500' } },
    { id: 4, nombre: 'Cancelado', estado: 'cancelado', moneda: 'USD', detalles: { vuelto: '900' } }
  ] };
  apiClient.get.mockResolvedValue({ data: { results: [deliveryOrder], count: 1 } });
  render(<OrderPackages unified scope="pendientes" />);
  expect(await screen.findByText('25.00 USD / 500.00 CUP')).toBeInTheDocument();
  expect(screen.getByText('Consola: 30 días')).toBeInTheDocument();
  expect(screen.getByText('Mando: 7 días')).toBeInTheDocument();
  expect(screen.getByText('Cable: Sin garantía')).toBeInTheDocument();
  expect(screen.getByText('100.00 USD')).toBeInTheDocument();
  expect(screen.getAllByRole('table')).toHaveLength(1);
});

test('a legacy sale without change or warranty displays explicit empty values', async () => {
  apiClient.get.mockResolvedValue({ data: { results: [legacy], count: 1 } });
  render(<OrderPackages unified scope="pendientes" />);
  expect(await screen.findByText('Sin vuelto pendiente')).toBeInTheDocument();
  expect(screen.getByText('Hub USB: Sin garantía')).toBeInTheDocument();
});

test('unified listing requests shared filters and renders legacy sales alongside orders', async () => {
  apiClient.get.mockResolvedValue({ data: { results: [order, legacy], count: 2 } });
  render(<OrderPackages unified scope="pendientes" filters={{ gestor: 'Osvaldo', moneda: 'USD' }} />);
  expect(await screen.findByText('Venta #5700')).toBeInTheDocument();
  expect(screen.getByText(order.id.slice(0, 8))).toBeInTheDocument();
  expect(screen.getAllByRole('table')).toHaveLength(1);
  expect(apiClient.get).toHaveBeenCalledWith(expect.stringContaining('/pedidos/'), expect.objectContaining({
    params: expect.objectContaining({ incluir_sin_pedido: '1', gestor: 'Osvaldo', moneda: 'USD' })
  }));
});

test('legacy processing uses the original endpoint and preserves its notification callback', async () => {
  apiClient.get.mockResolvedValue({ data: { results: [legacy], count: 1 } });
  const notify = jest.fn();
  render(<OrderPackages unified scope="pendientes" onLegacyProcessed={notify} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Procesar' }));
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Confirmar' }));
  const sourceButton = await screen.findByRole('button', { name: 'Confirmar origen y procesar' });
  await waitFor(() => expect(sourceButton).toBeEnabled());
  expect(apiClient.patch).not.toHaveBeenCalled();
  fireEvent.click(sourceButton);
  await waitFor(() => expect(apiClient.patch).toHaveBeenCalledWith(expect.stringContaining('/editar_venta/5700/'),
    { estado: 'procesado', punto_venta_origen_id: null }, expect.any(Object)));
  await waitFor(() => expect(notify).toHaveBeenCalledWith(5700));
});

test('legacy cancellation requires a reason and sends it to the original endpoint', async () => {
  apiClient.get.mockResolvedValue({ data: { results: [legacy], count: 1 } });
  render(<OrderPackages unified scope="pendientes" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Cancelar' }));
  const dialog = within(screen.getByRole('dialog'));
  expect(dialog.getByRole('button', { name: 'Confirmar' })).toBeDisabled();
  fireEvent.change(dialog.getByLabelText('Motivo'), { target: { value: 'Cliente cancela' } });
  fireEvent.click(dialog.getByRole('button', { name: 'Confirmar' }));
  await waitFor(() => expect(apiClient.patch).toHaveBeenCalledWith(expect.stringContaining('/editar_venta/5700/'),
    { estado: 'cancelado', motivo: 'Cliente cancela' }, expect.any(Object)));
});

test('processing a selected order unit sends its sale origin, not its line ID', async () => {
  const pending = { ...order, lineas: [{ ...order.lineas[2], venta_id: 6000 }] };
  apiClient.get.mockResolvedValue({ data: { results: [pending], count: 1 } });
  render(<OrderPackages scope="pendientes" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Procesar' }));
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Confirmar' }));
  const submit = await screen.findByRole('button', { name: 'Confirmar origen y procesar' });
  await waitFor(() => expect(submit).toBeEnabled());
  fireEvent.click(submit);
  await waitFor(() => expect(apiClient.patch).toHaveBeenCalledWith(expect.stringContaining(`/pedidos/${order.id}/accion/`),
    { accion: 'procesar', lineas: [3], origenes: { 6000: null } }, expect.any(Object)));
});

test('selecting mixed rows includes only active sale IDs, never history or line IDs', async () => {
  const activeOrder = { ...order, lineas: order.lineas.map(line => ({ ...line, venta_id: line.estado === 'pendiente' ? 6000 : null })) };
  apiClient.get.mockResolvedValue({ data: { results: [activeOrder, legacy], count: 2 } });
  const select = jest.fn();
  render(<OrderPackages unified scope="pendientes" onSelectSales={select} />);
  await screen.findByText('Venta #5700');
  fireEvent.click(screen.getAllByRole('checkbox')[0]);
  expect(select).toHaveBeenCalledWith([6000, 5700]);
});

test('combined pagination reaches page two and empty filters never show old rows', async () => {
  apiClient.get.mockResolvedValue({ data: { results: [legacy], count: 21 } });
  const { rerender } = render(<OrderPackages unified scope="pendientes" />);
  await screen.findByText('Venta #5700');
  fireEvent.click(screen.getByTitle('2'));
  await waitFor(() => expect(apiClient.get).toHaveBeenLastCalledWith(expect.any(String), expect.objectContaining({ params: expect.objectContaining({ pagina: 2 }) })));
  apiClient.get.mockResolvedValue({ data: { results: [], count: 0 } });
  rerender(<OrderPackages unified scope="pendientes" filters={{ cliente: 'No existe' }} />);
  await waitFor(() => expect(screen.queryByText('Venta #5700')).not.toBeInTheDocument());
  expect(apiClient.get).toHaveBeenLastCalledWith(expect.any(String), expect.objectContaining({ params: expect.objectContaining({ pagina: 1, cliente: 'No existe' }) }));
});
