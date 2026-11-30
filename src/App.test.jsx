import React from 'react';
import { render, screen, cleanup } from '@testing-library/react';
import PrivateRoute from './components/PrivateRoute';

// Test the real access guard independently of router packaging and page APIs.
jest.mock('react-router-dom', () => ({
  Navigate: ({ to }) => <div data-testid="redirect">{to}</div>,
}), { virtual: true });

beforeEach(() => { localStorage.clear(); });
afterEach(cleanup);

const sellerRoles = ['Gestor de Venta', 'Encargado de Punto de Venta'];
const adminRoles = ['Administrador', 'Super_Administrador'];

function open(allowedRoles) {
  render(<PrivateRoute allowedRoles={allowedRoles}><div>Formulario de venta</div></PrivateRoute>);
}

test.each(sellerRoles)('%s can open the seller checkout', rol => {
  localStorage.setItem('authToken', 'test');
  localStorage.setItem('userData', JSON.stringify({ rol }));
  open(sellerRoles);
  expect(screen.getByText('Formulario de venta')).toBeInTheDocument();
});

test.each(adminRoles)('%s can open administrative checkout', rol => {
  localStorage.setItem('authToken', 'test');
  localStorage.setItem('userData', JSON.stringify({ rol }));
  open(adminRoles);
  expect(screen.getByText('Formulario de venta')).toBeInTheDocument();
});

test.each(['Cliente', 'Gestor de Venta', 'Encargado de Punto de Venta', 'Mensajero'])('%s cannot open administrative checkout', rol => {
  localStorage.setItem('authToken', 'test');
  localStorage.setItem('userData', JSON.stringify({ rol }));
  open(adminRoles);
  expect(screen.getByTestId('redirect')).toHaveTextContent('/');
  expect(screen.queryByText('Formulario de venta')).not.toBeInTheDocument();
});

test('a guest cannot enter a protected checkout', () => {
  open(adminRoles);
  expect(screen.getByTestId('redirect')).toHaveTextContent('/');
});
