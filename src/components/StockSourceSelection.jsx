import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Modal, Select, Spin } from 'antd';
import apiClient from '../auth/apiClient';
import { API_URL } from '../config/apiConfig';

const locationKey = value => value === null ? 'principal' : String(value);
export function sourceSelectionValid(rows, selected) {
  if (!rows.length) return false;
  const used = {};
  return rows.every(row => {
    const option = row.opciones.find(item => locationKey(item.punto_venta_id) === selected[row.venta_id]);
    if (!option) return false;
    const key = `${row.grupo}:${locationKey(option.punto_venta_id)}`;
    used[key] = (used[key] || 0) + 1;
    return used[key] <= option.disponible;
  });
}

export function useStockSourceSelection() {
  const resolver = useRef(null);
  const [ids, setIds] = useState(null);
  const [rows, setRows] = useState([]);
  const [selected, setSelected] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => () => resolver.current?.(null), []);
  useEffect(() => {
    if (!ids) return undefined;
    let alive = true;
    setLoading(true); setError(''); setRows([]); setSelected({});
    const token = localStorage.getItem('authToken');
    apiClient.post(`${API_URL}/origenes_venta/`, { venta_ids: ids }, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    }).then(({ data }) => {
      if (!alive) return;
      setRows(data.ventas);
      setSelected(Object.fromEntries(data.ventas.filter(row => row.opciones.length === 1)
        .map(row => [row.venta_id, locationKey(row.opciones[0].punto_venta_id)])));
    }).catch(failure => {
      if (alive) setError(JSON.stringify(failure.response?.data || 'No se pudieron consultar las existencias.'));
    }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [ids, revision]);

  function finish(value) {
    resolver.current?.(value);
    resolver.current = null;
    setIds(null);
  }
  function choose(saleIds) {
    resolver.current?.(null);
    setRows([]); setSelected({}); setError(''); setLoading(true);
    setIds([...saleIds]);
    return new Promise(resolve => { resolver.current = resolve; });
  }
  const valid = !loading && !error && sourceSelectionValid(rows, selected);
  const modal = <Modal title="Seleccionar local de salida" open={ids !== null}
    onCancel={() => finish(null)} okText="Confirmar origen y procesar" cancelText="Volver"
    okButtonProps={{ disabled: !valid }} onOk={() => {
      if (valid) finish(Object.fromEntries(rows.map(row => [row.venta_id,
        selected[row.venta_id] === 'principal' ? null : Number(selected[row.venta_id])])));
    }} width={720}>
    <p>Selecciona de dónde saldrá cada unidad. La disponibilidad incluye las unidades ya reservadas para estas ventas.</p>
    {error && <Alert type="error" message={error} />}
    <Button onClick={() => setRevision(value => value + 1)} disabled={loading}>Actualizar existencias</Button>
    {loading ? <Spin /> : <div style={{ maxHeight: '55vh', overflowY: 'auto' }}>
      {rows.map(row => <div key={row.venta_id} style={{ marginTop: 16 }}>
        <label htmlFor={`source-${row.venta_id}`}>{row.nombre} · Venta #{row.venta_id} · 1 unidad</label>
        <Select id={`source-${row.venta_id}`} aria-label={`Local de salida venta ${row.venta_id}`}
          style={{ width: '100%' }} placeholder="Selecciona un local" value={selected[row.venta_id]}
          onChange={value => setSelected(previous => ({ ...previous, [row.venta_id]: value }))}
          options={row.opciones.map(option => ({ value: locationKey(option.punto_venta_id),
            label: `${option.nombre}: ${option.disponible} disponibles (${option.reservadas} reservadas)${option.punto_venta_id === row.origen_actual ? ' · origen actual' : ''}` }))} />
        {!row.opciones.length && <Alert type="warning" message="No hay un local activo con disponibilidad." />}
      </div>)}
      {rows.length > 0 && !valid && <p>Selecciona un origen para cada unidad sin superar las existencias de cada local.</p>}
    </div>}
  </Modal>;
  return { chooseStockSources: choose, stockSourceModal: modal };
}
