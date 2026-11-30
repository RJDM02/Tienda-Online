import { useEffect, useState } from 'react';
import { Alert, Button, Form, Input, Select, Space } from 'antd';
import { apiFetch } from '../auth/session';
import { API_BASE_URL } from '../config/apiConfig';

export function cupAmount(amount, rate) {
  const scaled = (value, places) => {
    const [whole, fraction = ''] = String(value || '0').split('.');
    if (!/^\d+$/.test(whole) || !/^\d*$/.test(fraction) || fraction.length > places) return null;
    return BigInt(whole + fraction.padEnd(places, '0'));
  };
  const base = scaled(amount, 2), exchange = scaled(rate, 4);
  if (base === null || exchange === null) return '—';
  const cents = (base * exchange + 5000n) / 10000n;
  return `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`;
}

export default function RemesaPayout({ form }) {
  const currency = Form.useWatch('moneda_entrega', form) || 'USD';
  const amount = Form.useWatch('monto_entrega', form);
  const [quote, setQuote] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    let expiry;
    form.setFieldValue('cotizacion_id', undefined);
    setQuote(null);
    setError('');
    if (currency !== 'CUP') return;
    setLoading(true);
    const token = localStorage.getItem('authToken');
    apiFetch(`${API_BASE_URL}/api/remesa/cotizacion-cup/`, { headers: { Authorization: `Bearer ${token}` } }).then(async response => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || data.error || 'No se pudo consultar la tasa.');
      const remaining = Date.parse(data.consultada) + 15 * 60 * 1000 - Date.now();
      if (!data.id || !data.tasa || !Number.isFinite(remaining) || remaining <= 0) throw new Error('La cotizacion vencio. Actualice la tasa.');
      if (active) {
        setQuote(data);
        form.setFieldValue('cotizacion_id', data.id);
        expiry = setTimeout(() => {
          form.setFieldValue('cotizacion_id', undefined);
          setQuote(null);
          setError('La cotizacion vencio. Actualice la tasa antes de confirmar.');
        }, remaining);
      }
    }).catch(failure => { if (active) setError(failure.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; clearTimeout(expiry); };
  }, [currency, revision, form]);

  return <>
    <Form.Item name="moneda_entrega" label="Moneda a entregar">
      <Select options={[{ value: 'USD', label: 'Entregar en USD' }, { value: 'CUP', label: 'Entregar en CUP' }]} />
    </Form.Item>
    <Form.Item name="cotizacion_id" hidden rules={[{ required: currency === 'CUP', message: 'Actualice la tasa de El Toque antes de crear la remesa.' }]}><Input /></Form.Item>
    {currency === 'CUP' && <Space direction="vertical" style={{ width: '100%', marginBottom: 20 }}>
      {error && <Alert type="error" showIcon message={error} />}
      {quote && <Alert type="info" showIcon message={`Entregar al destinatario: ${cupAmount(amount, quote.tasa)} CUP`}
        description={<><div>1 USD = {quote.tasa} CUP · {new Date(quote.fecha).toLocaleString()}</div>
          <a href="https://eltoque.com/tasas-de-cambio-cuba" target="_blank" rel="noreferrer">Fuente: elTOQUE, mercado informal</a>
          <div>Se descontara del fondo CUP. La tasa quedara guardada con esta remesa.</div></>} />}
      <Button onClick={() => setRevision(value => value + 1)} loading={loading}>Actualizar tasa de El Toque</Button>
    </Space>}
  </>;
}

export function RemesaDelivery({ remesa }) {
  return <div><strong>{remesa.importe_entrega ?? remesa.monto_entrega} {remesa.moneda_entrega || 'USD'}</strong>
    {remesa.moneda_entrega === 'CUP' && <div><small>Base: {remesa.monto_entrega} USD · 1 USD = {remesa.tasa_cup} CUP
      {remesa.fecha_tasa && <> · {new Date(remesa.fecha_tasa).toLocaleString()}</>} · elTOQUE</small></div>}
  </div>;
}
