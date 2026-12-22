import { configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { sourceSelectionValid, useStockSourceSelection } from './StockSourceSelection';
import apiClient from '../auth/apiClient';

jest.mock('../auth/apiClient', () => ({ post: jest.fn() }));
jest.setTimeout(60000);
configure({ asyncUtilTimeout: 10000 });

const options = [
  { punto_venta_id: null, nombre: 'Principal', disponible: 1, reservadas: 1 },
  { punto_venta_id: 2, nombre: 'Lawton', disponible: 2, reservadas: 0 },
];
const row = { venta_id: 7, grupo: 'producto:1', nombre: 'Consola', origen_actual: null, opciones: options };

function Harness({ onSelected }) {
  const { chooseStockSources, stockSourceModal } = useStockSourceSelection();
  return <>{stockSourceModal}<button onClick={async () => onSelected(await chooseStockSources([7]))}>Procesar</button></>;
}

beforeAll(() => {
  window.matchMedia = () => ({ matches: false, addListener: jest.fn(), removeListener: jest.fn(),
    addEventListener: jest.fn(), removeEventListener: jest.fn() });
  const original = window.getComputedStyle;
  window.getComputedStyle = element => original(element);
});
beforeEach(() => {
  apiClient.post.mockReset();
  localStorage.setItem('authToken', 'admin-access');
  apiClient.post.mockResolvedValue({ data: { ventas: [row] } });
});

test('multiple locations require an explicit selection and send the selected site', async () => {
  const chosen = jest.fn();
  render(<Harness onSelected={chosen} />);
  fireEvent.click(screen.getByRole('button', { name: 'Procesar' }));
  const select = await screen.findByRole('combobox', { name: 'Local de salida venta 7' });
  expect(screen.getByRole('button', { name: 'Confirmar origen y procesar' })).toBeDisabled();
  fireEvent.mouseDown(select);
  fireEvent.click(await screen.findByText('Lawton: 2 disponibles (0 reservadas)'));
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar origen y procesar' }));
  await waitFor(() => expect(chosen).toHaveBeenCalledWith({ 7: 2 }));
  expect(apiClient.post).toHaveBeenCalledWith(expect.stringContaining('/origenes_venta/'),
    { venta_ids: [7] }, { headers: { Authorization: 'Bearer admin-access' } });
});

test('the only available source is preselected, including reserved stock', async () => {
  apiClient.post.mockResolvedValue({ data: { ventas: [{ ...row, opciones: [options[0]] }] } });
  const chosen = jest.fn();
  render(<Harness onSelected={chosen} />);
  fireEvent.click(screen.getByRole('button', { name: 'Procesar' }));
  const button = await screen.findByRole('button', { name: 'Confirmar origen y procesar' });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
  await waitFor(() => expect(chosen).toHaveBeenCalledWith({ 7: null }));
});

test('canceling source selection does not confirm the sale', async () => {
  const chosen = jest.fn();
  render(<Harness onSelected={chosen} />);
  fireEvent.click(screen.getByRole('button', { name: 'Procesar' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Volver' }));
  await waitFor(() => expect(chosen).toHaveBeenCalledWith(null));
});

test('failed availability lookup blocks processing and can be retried', async () => {
  apiClient.post.mockRejectedValueOnce(new Error('network'));
  render(<Harness onSelected={jest.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Procesar' }));
  await screen.findByRole('alert');
  expect(screen.getByRole('button', { name: 'Confirmar origen y procesar' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Actualizar existencias' }));
  await screen.findByRole('combobox', { name: 'Local de salida venta 7' });
  expect(apiClient.post).toHaveBeenCalledTimes(2);
});

test('combined units cannot exceed a location capacity and variants are separate', () => {
  const second = { ...row, venta_id: 8 };
  expect(sourceSelectionValid([row, second], { 7: 'principal', 8: 'principal' })).toBe(false);
  expect(sourceSelectionValid([row, second], { 7: 'principal', 8: '2' })).toBe(true);
  expect(sourceSelectionValid([row, second], { 7: '2' })).toBe(false);
  expect(sourceSelectionValid([row, { ...second, grupo: 'variacion:1' }], { 7: 'principal', 8: 'principal' })).toBe(true);
  expect(sourceSelectionValid([{ ...row, opciones: [] }], { 7: 'principal' })).toBe(false);
});
