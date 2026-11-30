import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Form, Button, InputNumber } from 'antd';
import RemesaPayout, { cupAmount, RemesaDelivery } from './RemesaPayout';
import { apiFetch } from '../auth/session';

jest.mock('../auth/session', () => ({ apiFetch: jest.fn() }));
jest.setTimeout(15000);

beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', { writable: true, value: query => ({ matches: false, media: query,
    addListener: jest.fn(), removeListener: jest.fn(), addEventListener: jest.fn(), removeEventListener: jest.fn() }) });
});

beforeEach(() => { jest.clearAllMocks(); localStorage.setItem('authToken', 'test-token'); });

function Fixture({ onFinish = jest.fn(), currency = 'CUP' }) {
  const [form] = Form.useForm();
  return <Form form={form} initialValues={{ moneda_entrega: currency, monto_entrega: 100 }} onFinish={onFinish}>
    <Form.Item name="monto_entrega"><InputNumber aria-label="Monto base" /></Form.Item>
    <RemesaPayout form={form} /><Button htmlType="submit">Crear</Button>
  </Form>;
}

test('CUP preview rounds money exactly without floating point drift', () => {
  expect(cupAmount('100', '400.1250')).toBe('40012.50');
  expect(cupAmount('0.01', '400.5000')).toBe('4.01');
  expect(cupAmount('1000000.01', '985.0000')).toBe('985000009.85');
  expect(cupAmount('-1', '400')).toBe('—');
});

test('quote preview sends credentials and submits its identifier with the original USD base', async () => {
  apiFetch.mockResolvedValue({ ok: true, json: async () => ({ id: 'quote-id', tasa: '400.1250', fecha: new Date().toISOString(), consultada: new Date().toISOString() }) });
  const submit = jest.fn();
  render(<Fixture onFinish={submit} />);
  await screen.findByText('Entregar al destinatario: 40012.50 CUP');
  expect(apiFetch).toHaveBeenCalledWith(expect.stringContaining('/cotizacion-cup/'), { headers: { Authorization: 'Bearer test-token' } });
  fireEvent.click(screen.getByText('Crear'));
  await waitFor(() => expect(submit).toHaveBeenCalledWith(expect.objectContaining({ moneda_entrega: 'CUP', monto_entrega: 100, cotizacion_id: 'quote-id' })));
});

test('blocked public page prevents CUP submission but USD does not need a quote', async () => {
  apiFetch.mockResolvedValue({ ok: false, json: async () => ({ detail: 'Tasa no disponible' }) });
  const submit = jest.fn();
  const { unmount } = render(<Fixture onFinish={submit} />);
  await screen.findByText('Tasa no disponible');
  fireEvent.click(screen.getByText('Crear'));
  await waitFor(() => expect(screen.getByText('Actualizar tasa de El Toque')).toBeInTheDocument());
  expect(submit).not.toHaveBeenCalled();
  unmount();
  apiFetch.mockClear();
  render(<Fixture currency="USD" onFinish={submit} />);
  fireEvent.click(screen.getByText('Crear'));
  await waitFor(() => expect(submit).toHaveBeenCalled());
  expect(apiFetch).not.toHaveBeenCalled();
});

test('historical remittances display USD while converted remittances show the frozen CUP amount', () => {
  const { rerender } = render(<RemesaDelivery remesa={{ monto_entrega: '100.00' }} />);
  expect(screen.getByText('100.00 USD')).toBeInTheDocument();
  rerender(<RemesaDelivery remesa={{ monto_entrega: '100.00', moneda_entrega: 'CUP', importe_entrega: '40012.50', tasa_cup: '400.1250' }} />);
  expect(screen.getByText('40012.50 CUP')).toBeInTheDocument();
  expect(screen.getByText(/Base: 100.00 USD/)).toBeInTheDocument();
});
