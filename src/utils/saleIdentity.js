export const isSellerRole = role => ['Gestor de Venta', 'Encargado de Punto de Venta'].includes(role);

export const saleItemKey = item => item.isVariation
  ? `variacion:${item.variationId}`
  : `producto:${item.id}`;
