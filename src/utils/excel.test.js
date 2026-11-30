import * as XLSX from 'xlsx';

test('the Excel distribution preserves sales text, amounts and currency totals', () => {
  const rows = [
    { ID: 954, 'Nombre/Modelo': 'Máquina 💵', 'Precio Venta': '80.00', Moneda: 'Dolares(1)' },
    {}, {}, { 'Nombre/Modelo': 'Total Dolares:', 'Precio Venta': '80.00' },
  ];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(rows), 'Ventas Diarias');
  const bytes = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' });
  const restored = XLSX.read(bytes, { type: 'array' });
  expect(restored.SheetNames).toEqual(['Ventas Diarias']);
  expect(XLSX.utils.sheet_to_json(restored.Sheets['Ventas Diarias'])).toEqual([rows[0], rows[3]]);
});
