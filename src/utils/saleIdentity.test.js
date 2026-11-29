import { isSellerRole, saleItemKey } from './saleIdentity';

test.each(['Gestor de Venta', 'Encargado de Punto de Venta'])('%s uses the seller checkout', role => {
  expect(isSellerRole(role)).toBe(true);
});

test.each([undefined, 'Cliente', 'Administrador', 'Super_Administrador', 'Mensajero'])('%s is not sent to seller checkout', role => {
  expect(isSellerRole(role)).toBe(false);
});

test('different variants of the same product keep independent seller prices', () => {
  const product = { id: 10 };
  const first = { id: 10, isVariation: true, variationId: 11 };
  const second = { id: 10, isVariation: true, variationId: 12 };
  expect(new Set([product, first, second].map(saleItemKey)).size).toBe(3);
  expect(saleItemKey({ ...first })).toBe(saleItemKey(first));
});
