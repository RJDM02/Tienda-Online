import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import CreateSalesPage from './CreateSalesPage';
import CreateSalesPageManager from './CreateSalesPageManager';
import apiClient from '../auth/apiClient';

const mockNavigate = jest.fn();
let mockLocation;
jest.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
  useLocation: () => mockLocation,
}));
jest.mock('../auth/apiClient', () => ({ get: jest.fn() }));
jest.mock('../context/CartContext', () => ({ useCart: () => ({ clearCart: jest.fn() }) }));

beforeEach(() => {
  localStorage.clear();
  mockLocation = { state: undefined };
  window.history.replaceState({}, '', '/?ref=url-code');
  apiClient.get.mockResolvedValue({ data: [] });
});

test('the guest referral initializes once and does not overwrite user edits or reload lookup data', async () => {
  const { rerender } = render(<CreateSalesPage />);
  const referral = await screen.findByRole('textbox', { name: 'Código de Referido' });
  await waitFor(() => expect(referral).toHaveValue('url-code'));
  fireEvent.change(referral, { target: { value: 'manual-code' } });
  rerender(<CreateSalesPage />);
  expect(referral).toHaveValue('manual-code');
  expect(apiClient.get).toHaveBeenCalledTimes(2);
});

test('an existing cart referral keeps its precedence over the URL', async () => {
  mockLocation = { state: { cartItems: [], referralCode: 'cart-code' } };
  render(<CreateSalesPage />);
  expect(await screen.findByRole('textbox', { name: 'Código de Referido' })).toHaveValue('cart-code');
});

test.each(['Gestor de Venta', 'Encargado de Punto de Venta'])(
  '%s opening checkout without route state does not repeatedly load data', async role => {
    const user = { user_id: 1, rol: role, exp: Math.floor(Date.now() / 1000) + 3600 };
    localStorage.setItem('authToken', `e30.${btoa(JSON.stringify(user))}.test`);
    const { rerender } = render(<CreateSalesPageManager />);
    await screen.findByRole('heading', { name: 'Venta Gestor' });
    fireEvent.change(screen.getByRole('textbox', { name: /Nombre Completo/ }), { target: { value: 'Cliente prueba' } });
    rerender(<CreateSalesPageManager />);
    expect(screen.getByRole('textbox', { name: /Nombre Completo/ })).toHaveValue('Cliente prueba');
    expect(apiClient.get).toHaveBeenCalledTimes(3);
    expect(mockNavigate).not.toHaveBeenCalled();
  }
);
