import axios from '../auth/apiClient';
import { submitCheckout } from './checkout';

jest.mock('../auth/apiClient', () => ({ post: jest.fn() }));

beforeEach(() => {
  sessionStorage.clear();
  jest.clearAllMocks();
  Object.defineProperty(global, 'crypto', { configurable: true,
    value: { randomUUID: jest.fn().mockReturnValueOnce('first-key').mockReturnValueOnce('next-key') } });
});

test('sends the whole cart in one request without choosing a location', async () => {
  axios.post.mockResolvedValue({ data: { success: true } });
  const rows = [{ producto_id: 1 }, { producto_id: 1 }, { variacion_id: 2 }];
  await submitCheckout('/api/crear_venta/', rows, { headers: { Authorization: 'test' } });
  expect(axios.post).toHaveBeenCalledTimes(1);
  expect(axios.post).toHaveBeenCalledWith('/api/crear_venta/',
    { checkout_id: 'first-key', ventas: rows }, { headers: { Authorization: 'test' } });
});

test('keeps the same key after a lost response and a repeated submit', async () => {
  axios.post.mockRejectedValueOnce(new Error('network')).mockResolvedValue({ data: {} });
  await expect(submitCheckout('/sale/', [{ producto_id: 1 }])).rejects.toThrow('network');
  await submitCheckout('/sale/', [{ producto_id: 1 }]);
  await submitCheckout('/sale/', [{ producto_id: 1 }]);
  expect(axios.post.mock.calls.map(call => call[1].checkout_id)).toEqual(['first-key', 'first-key', 'first-key']);
});

test('a different checkout receives a new key', async () => {
  axios.post.mockResolvedValue({ data: {} });
  await submitCheckout('/sale/', [{ producto_id: 1 }]);
  await submitCheckout('/sale/', [{ producto_id: 2 }]);
  expect(axios.post.mock.calls.map(call => call[1].checkout_id)).toEqual(['first-key', 'next-key']);
});

test('a new cart with identical products creates a new order while retries reuse the old key', async () => {
  axios.post.mockResolvedValue({ data: {} });
  const rows = [{ producto_id: 1 }];
  await submitCheckout('/sale/', rows, {}, ['cart-unit-1']);
  await submitCheckout('/sale/', rows, {}, ['cart-unit-1']);
  await submitCheckout('/sale/', rows, {}, ['cart-unit-2']);
  expect(axios.post.mock.calls.map(call => call[1].checkout_id)).toEqual(['first-key', 'first-key', 'next-key']);
});
