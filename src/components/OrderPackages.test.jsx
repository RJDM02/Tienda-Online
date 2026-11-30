import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import OrderPackages, { eligibleOrderLines } from './OrderPackages';
import apiClient from '../auth/apiClient';

jest.mock('../auth/apiClient', () => ({ get: jest.fn(), patch: jest.fn() }));

// Exercise real Ant Design tables/modals; CI rendering can exceed Jest's 5s default.
jest.setTimeout(15000);

const order = {
  id: 'dff613b4-11cb-4de2-a61a-f427e84024ae', estado: 'parcialmente_procesado',
  totales: { USD: { importe_vigente: '300.00', reembolso_pendiente: '100.00' } },
  lineas: [
    { id: 1, nombre: 'Pistola', estado: 'procesado', importe: '100', moneda: 'USD', cliente: 'Ana', sede: 'Principal' },
    { id: 2, nombre: 'Pistola', estado: 'procesado', importe: '100', moneda: 'USD', cliente: 'Ana', sede: 'Lawton' },
    { id: 3, nombre: 'Otro', estado: 'pendiente', importe: '100', moneda: 'USD', cliente: 'Ana', sede: 'Lawton' },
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
