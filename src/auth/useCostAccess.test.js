import { costAccessFor } from './useCostAccess';

test('only Super_Administrador can see acquisition cost controls', () => {
  expect(costAccessFor(JSON.stringify({ rol: 'Super_Administrador' }))).toBe(true);
});

test.each(['Administrador', 'Gestor de Venta', 'Encargado de Punto de Venta', 'Cliente', 'Mensajero', undefined])(
  '%s cannot see acquisition cost controls', rol => {
    expect(costAccessFor(JSON.stringify({ rol }))).toBe(false);
  }
);

test.each([null, undefined, '', '{invalid', '{}'])('missing or invalid session %s fails closed', snapshot => {
  expect(costAccessFor(snapshot)).toBe(false);
});
