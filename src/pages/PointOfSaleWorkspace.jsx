import { useEffect, useRef, useState } from 'react';
import { Dialog, DialogTitle, DialogContent, DialogActions } from '@mui/material';
import { apiFetch } from '../auth/session';
import { API_URL } from '../config/apiConfig';
import './pointOfSale.css';

async function request(path, body) {
  const response = await apiFetch(`${API_URL}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${localStorage.getItem('authToken')}`, 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data.detail || data.error || Object.values(data).flat().join(' ') || 'No se pudo completar la operación.';
    throw new Error(typeof message === 'string' ? message : JSON.stringify(message));
  }
  return data;
}

function useLoad(path, revision = 0) {
  const [state, setState] = useState({ loading: true, data: null, error: '' });
  useEffect(() => {
    let active = true;
    setState({ loading: true, data: null, error: '' });
    request(path).then(data => { if (active) setState({ loading: false, data, error: '' }); })
      .catch(error => { if (active) setState({ loading: false, data: null, error: error.message }); });
    return () => { active = false; };
  }, [path, revision]);
  return state;
}

function useSubmit() {
  const pending = useRef(null);
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(path, values, done) {
    if (inFlight.current) return;
    const signature = JSON.stringify([path, values]);
    if (pending.current?.signature !== signature) pending.current = { signature, id: crypto.randomUUID() };
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      await request(path, { id: pending.current.id, ...values });
      pending.current = null;
      done();
    } catch (err) { setError(err.message); }
    finally { inFlight.current = false; setBusy(false); }
  }
  return { submit, busy, error };
}

const money = value => Number(value || 0).toLocaleString('es', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dateTime = value => new Date(value).toLocaleString('es');
const endpoint = (point, resource) => `/puntos-venta/${point.id}/${resource}/`;

function Notice({ state }) {
  if (state.loading) return <p role="status">Cargando…</p>;
  if (state.error) return <p className="pos-error" role="alert">{state.error}</p>;
  return null;
}

function Pager({ data, page, setPage }) {
  return <div className="pos-actions">
    <button disabled={!data.previous} onClick={() => setPage(page - 1)}>Anterior</button>
    <span>Página {page} · {data.count} registros</span>
    <button disabled={!data.next} onClick={() => setPage(page + 1)}>Siguiente</button>
  </div>;
}

function Inventory({ point, revision, refresh }) {
  const state = useLoad(endpoint(point, 'inventario'), revision);
  const [entries, setEntries] = useState({});
  const [search, setSearch] = useState('');
  const [review, setReview] = useState(null);
  const mutation = useSubmit();
  const rows = state.data || [];
  const chosen = rows.filter(row => entries[row.id]?.count !== undefined && entries[row.id].count !== '');
  function update(row, field, value) {
    setEntries(previous => ({ ...previous, [row.id]: { ...previous[row.id], [field]: value } }));
  }
  function prepare(event) {
    event.preventDefault();
    setReview(chosen.map(row => ({ ...row, count: Number(entries[row.id].count), reason: entries[row.id].reason.trim() })));
  }
  return <section>
    <p>Registra las cantidades físicas. Al confirmar se rectifica el inventario y se notifica a los administradores y encargados del punto. Cada línea necesita un motivo, incluso si coincide.</p>
    <Notice state={state} />
    {state.data && <form onSubmit={prepare}>
      <div className="pos-actions">
        <label>Buscar producto<input type="search" value={search} onChange={e => setSearch(e.target.value)} /></label>
        <button type="button" onClick={() => { setEntries({}); refresh(); }}>Actualizar inventario y descartar borrador</button>
      </div>
      {!rows.length ? <p>No hay inventario asignado a este punto de venta.</p> : <>
        <div className="pos-table-wrap"><table><thead><tr><th>Producto / variante</th><th>Existencias</th><th>Conteo físico</th><th>Diferencia</th><th>Motivo</th></tr></thead>
          <tbody>{rows.map(row => {
            const entry = entries[row.id] || {};
            const selected = entry.count !== undefined && entry.count !== '';
            return <tr key={row.id} hidden={!row.nombre.toLocaleLowerCase().includes(search.toLocaleLowerCase())}>
              <td>{row.nombre}</td><td>{row.cantidad}</td>
              <td><input aria-label={`Conteo de ${row.nombre}`} type="number" min="0" max="2147483647" step="1" disabled={!point.activo}
                value={entry.count ?? ''} onChange={e => update(row, 'count', e.target.value)} placeholder="Sin contar" /></td>
              <td>{selected ? Number(entry.count) - row.cantidad : '—'}</td>
              <td><input aria-label={`Motivo de ${row.nombre}`} maxLength="2000" disabled={!point.activo} required={selected}
                value={entry.reason || ''} onChange={e => update(row, 'reason', e.target.value)} placeholder="Explica el resultado" /></td>
            </tr>;
          })}</tbody></table></div>
        <div className="pos-actions"><span>{chosen.length} productos contados</span>
          <button className="pos-primary" disabled={!point.activo || !chosen.length || chosen.some(row => !entries[row.id]?.reason?.trim())}>Revisar conteo</button></div>
      </>}
    </form>}
    <Dialog className="pos-dialog-shell" open={!!review} onClose={() => { if (!mutation.busy) setReview(null); }} fullWidth maxWidth="md">
      <DialogTitle>Confirmar conteo · {point.nombre}</DialogTitle>
      <DialogContent className="pos-dialog">
        <p>Las rectificaciones se aplicarán ahora. El historial conservará el autor y los motivos.</p>
        <ul>{review?.map(row => <li key={row.id}><strong>{row.nombre}</strong>: {row.cantidad} → {row.count} (diferencia {row.count - row.cantidad}). {row.reason}</li>)}</ul>
        {mutation.error && <p role="alert" className="pos-error">{mutation.error}</p>}
      </DialogContent>
      <DialogActions><button disabled={mutation.busy} onClick={() => setReview(null)}>Volver</button>
        <button className="pos-primary" disabled={mutation.busy} onClick={() => mutation.submit(endpoint(point, 'conteos'), {
          lineas: review.map(row => ({ inventario: row.id, cantidad_actual: row.cantidad, actualizado: row.actualizado, cantidad_contada: row.count, motivo: row.reason })),
        }, () => { setReview(null); setEntries({}); refresh('Conteo registrado.'); })}>{mutation.busy ? 'Guardando…' : 'Confirmar rectificaciones'}</button>
      </DialogActions>
    </Dialog>
  </section>;
}

function Counts({ point, revision }) {
  const [page, setPage] = useState(1);
  const state = useLoad(`${endpoint(point, 'conteos')}?page=${page}`, revision);
  return <section><p>Historial permanente de conteos y rectificaciones. Para corregir un conteo, registra uno nuevo con su motivo.</p>
    <Notice state={state} />
    {state.data && <>
      {!state.data.results.length && <p>Todavía no hay conteos registrados.</p>}
      {state.data.results.map(count => <article className="pos-count" key={count.id}>
        <h3>{dateTime(count.fecha)} · {count.autor}</h3><small>Referencia: {count.id}</small>
        <div className="pos-table-wrap"><table><thead><tr><th>Producto</th><th>Antes</th><th>Contado</th><th>Diferencia</th><th>Motivo</th></tr></thead>
          <tbody>{count.lineas.map(line => <tr key={line.inventario}><td>{line.nombre}</td><td>{line.cantidad_anterior}</td><td>{line.cantidad_contada}</td><td>{line.diferencia}</td><td>{line.motivo}</td></tr>)}</tbody>
        </table></div>
      </article>)}
      <Pager data={state.data} page={page} setPage={setPage} />
    </>}
  </section>;
}

function CashDialog({ point, initial, currencies = [], onClose, refresh }) {
  const [values, setValues] = useState({ tipo: 'entrada', moneda: currencies[0] || '', importe: '', metodo: 'efectivo', motivo: '', ...initial });
  const mutation = useSubmit();
  const fixed = ['cobro', 'reembolso'].includes(values.tipo);
  const update = (field, value) => setValues(previous => ({ ...previous, [field]: value }));
  return <Dialog className="pos-dialog-shell" open onClose={() => { if (!mutation.busy) onClose(); }} fullWidth maxWidth="sm">
    <form className="pos-dialog" onSubmit={e => { e.preventDefault(); mutation.submit(endpoint(point, 'caja'), values, () => { onClose(); refresh('Movimiento de caja registrado.'); }); }}>
      <DialogTitle>{values.tipo === 'cobro' ? `Registrar cobro de venta #${values.venta_id}` : values.tipo === 'reembolso' ? 'Registrar devolución de dinero' : 'Nuevo movimiento de caja'}</DialogTitle>
      <DialogContent>
        {fixed ? <p>{money(initial.importe)} {initial.moneda}. {values.tipo === 'reembolso' ? 'Confirma únicamente si ya entregaste este dinero al cliente.' : 'Confirma únicamente cuando hayas recibido el dinero.'}</p> : <>
          <label>Tipo<select value={values.tipo} onChange={e => update('tipo', e.target.value)}>
            <option value="entrada">Entrada de efectivo</option><option value="salida">Salida / entrega de efectivo</option><option value="apertura">Saldo inicial de caja</option>
          </select></label>
          <label>Moneda<select required value={values.moneda} onChange={e => update('moneda', e.target.value)}><option value="">Seleccionar</option>{currencies.map(currency => <option key={currency}>{currency}</option>)}</select></label>
          <label>Importe<input type="number" min={values.tipo === 'apertura' ? '0' : '0.01'} step="0.01" max="999999999999.99" required value={values.importe} onChange={e => update('importe', e.target.value)} /></label>
        </>}
        {values.tipo === 'cobro' && <label>Medio de cobro<select value={values.metodo} onChange={e => update('metodo', e.target.value)}><option value="efectivo">Efectivo (entra en caja)</option><option value="transferencia">Transferencia (no entra en caja)</option></select></label>}
        <label>Motivo / referencia<textarea required maxLength="2000" value={values.motivo} onChange={e => update('motivo', e.target.value)} /></label>
        {mutation.error && <p className="pos-error" role="alert">{mutation.error}</p>}
      </DialogContent>
      <DialogActions><button type="button" disabled={mutation.busy} onClick={onClose}>Cancelar</button><button className="pos-primary" disabled={mutation.busy || !values.motivo.trim()}>{mutation.busy ? 'Guardando…' : 'Registrar movimiento'}</button></DialogActions>
    </form>
  </Dialog>;
}

function Sales({ point, revision, refresh }) {
  const [page, setPage] = useState(1);
  const [dates, setDates] = useState({ desde: '', hasta: '' });
  const [collection, setCollection] = useState(null);
  const query = new URLSearchParams({ page, ...Object.fromEntries(Object.entries(dates).filter(([, value]) => value)) });
  const state = useLoad(`${endpoint(point, 'ventas')}?${query}`, revision);
  return <section>
    <p>Ventas del punto de venta, realizadas por cualquier trabajador. Los totales incluyen las ventas procesadas vigentes; las canceladas y devueltas no suman.</p>
    <div className="pos-actions">{['desde', 'hasta'].map(key => <label key={key}>{key === 'desde' ? 'Desde' : 'Hasta'}<input type="date" value={dates[key]} onChange={e => { setDates({ ...dates, [key]: e.target.value }); setPage(1); }} /></label>)}</div>
    <Notice state={state} />
    {state.data && <>
      <div className="pos-cards">{state.data.totales.map(total => <article key={total.moneda_nombre}><span>Ventas vigentes · {total.moneda_nombre}</span><strong>{money(total.ventas)}</strong><small>Comisión del punto: {money(total.comision_punto)}</small></article>)}</div>
      <div className="pos-table-wrap"><table><thead><tr><th>Venta / fecha</th><th>Producto</th><th>Cliente</th><th>Estado</th><th>Importe</th><th>Cobro</th></tr></thead>
        <tbody>{state.data.results.map(sale => <tr key={sale.id}><td>#{sale.id}<br />{sale.fecha}</td><td>{sale.nombre}</td><td>{sale.cliente || '—'}</td><td>{sale.estado}</td><td>{money(sale.importe)} {sale.moneda}</td>
          <td>{sale.cobro_registrado ? 'Registrado' : sale.estado === 'procesado' ? <button disabled={!point.activo} onClick={() => setCollection({ tipo: 'cobro', venta_id: sale.id, moneda: sale.moneda, importe: sale.importe })}>Registrar cobro</button> : '—'}</td></tr>)}</tbody>
      </table></div>
      {!state.data.results.length && <p>No hay ventas en este período.</p>}
      <Pager data={state.data} page={page} setPage={setPage} />
    </>}
    {collection && <CashDialog point={point} initial={collection} onClose={() => setCollection(null)} refresh={refresh} />}
  </section>;
}

function Cash({ point, revision, refresh }) {
  const [page, setPage] = useState(1);
  const [movement, setMovement] = useState(null);
  const state = useLoad(`${endpoint(point, 'caja')}?page=${page}`, revision);
  return <section>
    <p>Saldo esperado de efectivo = saldo inicial + cobros en efectivo + entradas − salidas − reembolsos registrados. Registra los cobros desde Ventas. Las transferencias quedan en el historial y no suman al efectivo.</p>
    <Notice state={state} />
    {state.data && <>
      <div className="pos-cards">{Object.entries(state.data.saldos).map(([currency, balance]) => <article key={currency}><span>Efectivo esperado · {currency}</span><strong>{money(balance)}</strong>{Number(balance) < 0 && <small className="pos-error">Saldo negativo: revisa cobros y movimientos pendientes.</small>}</article>)}</div>
      {!Object.keys(state.data.saldos).length && <p>Aún no hay movimientos de efectivo. Registra el saldo inicial antes de comenzar.</p>}
      <div className="pos-actions"><button className="pos-primary" disabled={!point.activo} onClick={() => setMovement({})}>Registrar movimiento</button></div>
      <div className="pos-table-wrap"><table><thead><tr><th>Fecha / autor</th><th>Movimiento</th><th>Importe</th><th>Medio</th><th>Motivo / referencia</th><th>Devolución</th></tr></thead>
        <tbody>{state.data.results.map(row => <tr key={row.id}><td>{dateTime(row.fecha)}<br />{row.autor}</td><td>{row.tipo}{row.venta_id && ` · Venta #${row.venta_id}`}</td><td>{['salida', 'reembolso'].includes(row.tipo) ? '−' : '+'}{money(row.importe)} {row.moneda}</td><td>{row.metodo}</td><td>{row.motivo}</td>
          <td>{row.reembolsado ? 'Reembolsado' : row.puede_reembolsar ? <button disabled={!point.activo} onClick={() => setMovement({ tipo: 'reembolso', reembolso_de: row.id, moneda: row.moneda, importe: row.importe, metodo: row.metodo })}>Registrar reembolso</button> : '—'}</td></tr>)}</tbody>
      </table></div>
      {!state.data.results.length && <p>No hay movimientos registrados.</p>}
      <Pager data={state.data} page={page} setPage={setPage} />
      {movement && <CashDialog point={point} initial={movement} currencies={state.data.monedas} onClose={() => setMovement(null)} refresh={refresh} />}
    </>}
  </section>;
}

function PointWorkspace({ point }) {
  const [tab, setTab] = useState('inventario');
  const [revision, setRevision] = useState(0);
  const [success, setSuccess] = useState('');
  function refresh(message = '') { setSuccess(message); setRevision(value => value + 1); }
  const props = { point, revision, refresh };
  return <>
    {!point.activo && <p role="status">Punto inactivo: solo consulta.</p>}
    <nav className="pos-tabs" aria-label="Secciones del punto de venta">{[['inventario', 'Inventario y conteo'], ['conteos', 'Historial de conteos'], ['ventas', 'Ventas y contabilidad'], ['caja', 'Caja']].map(([key, label]) => <button key={key} aria-current={tab === key ? 'page' : undefined} onClick={() => { setTab(key); setSuccess(''); }}>{label}</button>)}</nav>
    {success && <p role="status" className="pos-success">{success}</p>}
    {tab === 'inventario' && <Inventory {...props} />}
    {tab === 'conteos' && <Counts {...props} />}
    {tab === 'ventas' && <Sales {...props} />}
    {tab === 'caja' && <Cash {...props} />}
  </>;
}

export default function PointOfSaleWorkspace() {
  const [revision, setRevision] = useState(0);
  const state = useLoad('/listar_punto_venta/', revision);
  const [selected, setSelected] = useState('');
  const points = Array.isArray(state.data) ? state.data : state.data?.results || [];
  const point = points.find(value => String(value.id) === selected) || points[0];
  return <main className="pos-workspace">
    <header><div><h1>Mi punto de venta</h1><p>Inventario, conteos, ventas y caja de los puntos a los que tienes acceso.</p></div><button onClick={() => setRevision(value => value + 1)}>Actualizar puntos</button></header>
    <Notice state={state} />
    {state.data && !points.length && <p>No tienes puntos de venta asignados. Solicita a un administrador que revise tu asignación.</p>}
    {point && <><label className="pos-point-select">Punto de venta<select value={point.id} onChange={e => setSelected(e.target.value)}>{points.map(value => <option key={value.id} value={value.id}>{value.nombre}{value.activo ? '' : ' (inactivo)'}</option>)}</select></label><PointWorkspace key={point.id} point={point} /></>}
  </main>;
}
