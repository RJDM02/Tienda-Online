import { useEffect, useRef, useState } from 'react';
import { Dialog, DialogTitle, DialogContent, DialogActions } from '@mui/material';
import { Store, Package, ClipboardCheck, History, ReceiptText, Wallet, RefreshCw, Search, ArrowRight, Plus, Check, Info } from 'lucide-react';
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
  if (state.loading) return <div className="pos-loading" role="status"><RefreshCw size={18} /> Cargando información…</div>;
  if (state.error) return <p className="pos-error" role="alert">{state.error}</p>;
  return null;
}

function Pager({ data, page, setPage }) {
  if (!data.count) return null;
  return <div className="pos-pagination">
    <span>{data.count} {data.count === 1 ? 'registro' : 'registros'}{(data.previous || data.next) && ` · Página ${page}`}</span>
    {(data.previous || data.next) && <div className="pos-button-group"><button type="button" disabled={!data.previous} onClick={() => setPage(page - 1)}>Anterior</button>
      <button type="button" disabled={!data.next} onClick={() => setPage(page + 1)}>Siguiente</button></div>}
  </div>;
}

function EmptyState({ icon: Icon = Package, title, children, action }) {
  return <div className="pos-empty"><span className="pos-empty-icon"><Icon size={28} /></span><h3>{title}</h3><p>{children}</p>{action}</div>;
}

function SectionHeading({ title, children, action }) {
  return <div className="pos-section-heading"><div><h2>{title}</h2><p>{children}</p></div>{action}</div>;
}

function Difference({ value }) {
  return <span className={`pos-badge ${value === 0 ? 'pos-badge-success' : value < 0 ? 'pos-badge-danger' : 'pos-badge-warning'}`}>{value > 0 ? '+' : ''}{value === 0 ? 'Coincide' : value}</span>;
}

function Inventory({ point, revision, refresh, setTab }) {
  const state = useLoad(endpoint(point, 'inventario'), revision);
  const [entries, setEntries] = useState({});
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('todos');
  const [page, setPage] = useState(1);
  const [review, setReview] = useState(null);
  const mutation = useSubmit();
  const rows = state.data || [];
  const chosen = rows.filter(row => entries[row.id]?.count !== undefined && entries[row.id].count !== '');
  const filtered = rows.filter(row => row.nombre.toLocaleLowerCase().includes(search.toLocaleLowerCase()) &&
    (filter === 'todos' || (filter === 'stock' && row.cantidad > 0) || (filter === 'agotados' && row.cantidad === 0) ||
      (filter === 'contados' && entries[row.id]?.count !== undefined && entries[row.id].count !== '')));
  const currentPage = Math.min(page, Math.max(1, Math.ceil(filtered.length / 15)));
  const visible = filtered.slice((currentPage - 1) * 15, currentPage * 15);
  const validCount = chosen.length > 0 && chosen.every(row => {
    const entry = entries[row.id];
    return entry.reason?.trim() && Number.isInteger(Number(entry.count)) && Number(entry.count) >= 0 && Number(entry.count) <= 2147483647;
  });
  function update(row, field, value) {
    setEntries(previous => ({ ...previous, [row.id]: { ...previous[row.id], [field]: value } }));
  }
  function prepare(event) {
    event.preventDefault();
    if (!validCount) return;
    setReview(chosen.map(row => ({ ...row, count: Number(entries[row.id].count), reason: entries[row.id].reason.trim() })));
  }
  return <section>
    <SectionHeading title="Inventario del punto" action={<button type="button" className="pos-secondary" disabled={chosen.length > 0 || state.loading} title={chosen.length ? 'Guarda o descarta el conteo antes de actualizar' : 'Consultar existencias actuales'} onClick={() => { setEntries({}); refresh(); }}><RefreshCw size={16} />Actualizar</button>}>
      Consulta las existencias y registra el resultado de tu conteo físico.
    </SectionHeading>
    <Notice state={state} />
    {state.data && <form onSubmit={prepare}>
      <div className="pos-inventory-summary"><div><Package size={19} /><span><strong>{rows.length}</strong> productos y variantes</span></div><div><strong>{rows.reduce((total, row) => total + row.cantidad, 0)}</strong> unidades disponibles</div><div><span className="pos-muted">Sin existencias</span><strong>{rows.filter(row => row.cantidad === 0).length}</strong></div></div>
      <div className="pos-toolbar">
        <label className="pos-search">Buscar producto<span><Search size={18} /><input type="search" placeholder="Nombre del producto o variante…" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} /></span></label>
        <label>Mostrar<select value={filter} onChange={e => { setFilter(e.target.value); setPage(1); }}><option value="todos">Todos</option><option value="stock">Disponibles</option><option value="agotados">Sin existencias</option><option value="contados">Contados</option></select></label>
      </div>
      {!rows.length ? <EmptyState title="Sin inventario asignado" action={<button type="button" className="pos-primary" disabled={!point.activo} onClick={() => setTab('recepciones')}>Recibir mercancía</button>}>Registra una recepción para añadir mercancía a este punto de venta.</EmptyState> : <>
        <div className="pos-hint"><Info size={16} /><span>Deja en blanco los productos que no has contado. Cada resultado necesita un motivo.</span></div>
        {!visible.length ? <EmptyState icon={Search} title="No hay coincidencias">Prueba con otro nombre o cambia el filtro de existencias.</EmptyState> : <div className="pos-table-wrap"><table className="pos-inventory-table pos-responsive-table"><thead><tr><th>Producto / variante</th><th>En sistema</th><th>Conteo físico</th><th>Diferencia</th><th>Motivo del conteo</th></tr></thead>
          <tbody>{visible.map(row => {
            const entry = entries[row.id] || {};
            const selected = entry.count !== undefined && entry.count !== '';
            return <tr key={row.id} className={selected ? 'pos-row-counted' : ''}>
              <td className="pos-product-cell"><strong>{row.nombre}</strong><small>Inventario #{row.id}</small></td><td data-label="En sistema"><span className={`pos-stock ${row.cantidad === 0 ? 'pos-muted' : ''}`}>{row.cantidad}</span></td>
              <td data-label="Conteo físico"><input aria-label={`Conteo de ${row.nombre}`} type="number" min="0" max="2147483647" step="1" disabled={!point.activo}
                value={entry.count ?? ''} onChange={e => update(row, 'count', e.target.value)} placeholder="Sin contar" /></td>
              <td data-label="Diferencia">{selected ? <Difference value={Number(entry.count) - row.cantidad} /> : <span className="pos-muted">Pendiente</span>}</td>
              <td className="pos-reason-cell" data-label="Motivo"><input aria-label={`Motivo de ${row.nombre}`} maxLength="2000" disabled={!point.activo} required={selected}
                value={entry.reason || ''} onChange={e => update(row, 'reason', e.target.value)} placeholder="Ej.: conteo verificado, faltante…" /></td>
            </tr>;
          })}</tbody></table></div>}
        <Pager data={{ count: filtered.length, previous: currentPage > 1, next: currentPage * 15 < filtered.length }} page={currentPage} setPage={setPage} />
        <div className={`pos-count-footer ${chosen.length ? 'pos-count-footer-active' : ''}`}><div><strong>{chosen.length} productos contados</strong><small>Los cambios se aplican al confirmar el conteo.</small></div><div className="pos-button-group">
          {chosen.length > 0 && <button type="button" className="pos-text-button" onClick={() => setEntries({})}>Descartar borrador</button>}
          <button className="pos-primary" disabled={!point.activo || !validCount}>Revisar conteo<ArrowRight size={16} /></button></div></div>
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

function ReceiptDialog({ point, onClose, refresh }) {
  const [mode, setMode] = useState('existente');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(null);
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');
  const [product, setProduct] = useState({ nombre: '', descripcion: '', condicion: '', sub_categoria: '', precio: '', comision: '0', upc: '', garantia: '' });
  const [review, setReview] = useState(false);
  const mutation = useSubmit();
  const catalog = useLoad(`${endpoint(point, 'catalogo-recepcion')}?q=${encodeURIComponent(query)}`);
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);
  const update = (field, value) => setProduct(previous => ({ ...previous, [field]: value }));
  const valid = Number.isInteger(Number(quantity)) && Number(quantity) > 0 && Number(quantity) <= 2147483647 && reason.trim() &&
    (mode === 'existente' ? selected : product.nombre.trim() && product.condicion && product.sub_categoria && Number(product.precio) > 0 && Number(product.comision) >= 0 && Number(product.comision) <= Number(product.precio));
  function submit(event) {
    event.preventDefault();
    if (!valid || mutation.busy) return;
    if (!review) { setReview(true); return; }
    const identity = mode === 'existente'
      ? (selected.producto ? { producto: selected.producto } : { variacion: selected.variacion })
      : { nuevo_producto: { ...product, nombre: product.nombre.trim(), condicion: Number(product.condicion), sub_categoria: [Number(product.sub_categoria)], garantia: product.garantia ? Number(product.garantia) : null, upc: product.upc.trim() || null } };
    mutation.submit(endpoint(point, 'recepciones'), { ...identity, cantidad: Number(quantity), motivo: reason.trim() }, () => { onClose(); refresh('Recepción registrada. Las unidades se sumaron al inventario.'); });
  }
  return <Dialog className="pos-dialog-shell" open onClose={() => { if (!mutation.busy) onClose(); }} fullWidth maxWidth="sm">
    <form className="pos-dialog pos-receipt-form" onSubmit={submit}>
      <DialogTitle>{review ? 'Confirmar recepción' : 'Recibir mercancía'}</DialogTitle>
      <DialogContent>
        <p className="pos-dialog-location"><Store size={16} />{point.nombre}</p>
        {review ? <div className="pos-receipt-review"><h3>{mode === 'existente' ? selected.nombre : product.nombre}</h3><strong>+{quantity} unidades</strong><p>Se sumarán al stock disponible de {point.nombre} al confirmar.</p>{mode === 'nuevo' && <p>Se creará el producto con precio de venta {money(product.precio)} USD y comisión {money(product.comision)} USD.</p>}<p><b>Motivo / referencia:</b> {reason}</p></div> : <>
          <label>Tipo de recepción<select value={mode} onChange={e => setMode(e.target.value)}><option value="existente">Producto existente</option><option value="nuevo">Crear producto nuevo</option></select></label>
          <Notice state={catalog} />
          {mode === 'existente' ? <>
            <label>Buscar en el catálogo<input type="search" placeholder="Nombre, UPC, modelo o color" value={search} onChange={e => setSearch(e.target.value)} /></label>
            {selected && <div className="pos-receipt-selected"><span><small>Producto seleccionado</small><strong>{selected.nombre}</strong></span><button type="button" onClick={() => setSelected(null)}>Quitar</button></div>}
            {catalog.data && <div className="pos-catalog-results" aria-label="Resultados del catálogo">{catalog.data.results.map(row => <button type="button" key={`${row.producto ? 'p' : 'v'}${row.producto || row.variacion}`} aria-pressed={selected?.producto === row.producto && selected?.variacion === row.variacion} onClick={() => setSelected(row)}><span><strong>{row.nombre}</strong><small>{row.variacion ? 'Variante' : 'Producto'}{row.upc ? ` · UPC ${row.upc}` : ''}</small></span><Plus size={16} /></button>)}{!catalog.data.results.length && <p>No hay coincidencias. Comprueba el nombre antes de crear un producto nuevo.</p>}</div>}
            {catalog.data?.hay_mas && <p className="pos-muted">Hay más resultados. Escribe un nombre más específico.</p>}
          </> : <>
            <p className="pos-hint">Comprueba primero que el producto no exista. Se creará en el catálogo y las unidades se asignarán a este punto.</p>
            <label>Nombre del producto<input required maxLength="100" value={product.nombre} onChange={e => update('nombre', e.target.value)} /></label>
            <label>Descripción<textarea maxLength="5000" value={product.descripcion} onChange={e => update('descripcion', e.target.value)} /></label>
            <div className="pos-form-grid"><label>Condición<select required value={product.condicion} onChange={e => update('condicion', e.target.value)}><option value="">Seleccionar</option>{catalog.data?.condiciones.map(row => <option key={row.id} value={row.id}>{row.nombre}</option>)}</select></label>
              <label>Categoría / subcategoría<select required value={product.sub_categoria} onChange={e => update('sub_categoria', e.target.value)}><option value="">Seleccionar</option>{catalog.data?.subcategorias.map(row => <option key={row.id} value={row.id}>{row.nombre}</option>)}</select></label></div>
            <div className="pos-form-grid"><label>Precio de venta (USD)<input required type="number" min="0.01" max="99999999.99" step="0.01" value={product.precio} onChange={e => update('precio', e.target.value)} /></label><label>Comisión (USD)<input required type="number" min="0" max={product.precio || '0'} step="0.01" value={product.comision} onChange={e => update('comision', e.target.value)} /></label></div>
            <div className="pos-form-grid"><label>UPC (opcional)<input maxLength="50" value={product.upc} onChange={e => update('upc', e.target.value)} /></label><label>Garantía<select value={product.garantia} onChange={e => update('garantia', e.target.value)}><option value="">Sin garantía</option>{catalog.data?.garantias.map(row => <option key={row.id} value={row.id}>{row.tiempo}</option>)}</select></label></div>
          </>}
          <label>Unidades recibidas<input required type="number" min="1" max="2147483647" step="1" value={quantity} onChange={e => setQuantity(e.target.value)} /></label>
          <label>Motivo / referencia de recepción<textarea required maxLength="2000" placeholder="Ej.: entrega del proveedor, factura o referencia" value={reason} onChange={e => setReason(e.target.value)} /></label>
        </>}
        {mutation.error && <p role="alert" className="pos-error">{mutation.error}</p>}
      </DialogContent>
      <DialogActions><button type="button" disabled={mutation.busy} onClick={() => review ? setReview(false) : onClose()}>{review ? 'Volver' : 'Cancelar'}</button><button className="pos-primary" disabled={!valid || mutation.busy}>{mutation.busy ? 'Guardando…' : review ? 'Confirmar recepción' : 'Revisar recepción'}</button></DialogActions>
    </form>
  </Dialog>;
}

function Receipts({ point, revision, refresh }) {
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);
  const state = useLoad(`${endpoint(point, 'recepciones')}?page=${page}`, revision);
  return <section>
    <SectionHeading title="Recepción de mercancía" action={<button className="pos-primary" disabled={!point.activo} onClick={() => setOpen(true)}><Plus size={17} />Recibir mercancía</button>}>Suma las unidades que llegan a tu punto. Cada recepción conserva su responsable y referencia.</SectionHeading>
    <Notice state={state} />
    {state.data && <>{!state.data.results.length ? <EmptyState title="Todavía no hay recepciones">Registra mercancía de un producto existente o crea uno nuevo cuando no esté en el catálogo.</EmptyState> : <div className="pos-table-wrap"><table className="pos-responsive-table"><thead><tr><th>Fecha / responsable</th><th>Producto</th><th>Antes</th><th>Recibido</th><th>Después</th><th>Motivo / referencia</th></tr></thead><tbody>{state.data.results.map(row => <tr key={row.id}><td className="pos-product-cell"><strong>{dateTime(row.fecha)}</strong><small>{row.autor}</small></td><td className="pos-product-cell"><strong>{row.nombre}</strong>{row.producto_nuevo && <small>Producto creado en esta recepción</small>}<small className="pos-reference">{row.id}</small></td><td data-label="Antes">{row.cantidad_anterior}</td><td data-label="Recibido" className="pos-positive">+{row.cantidad_recibida}</td><td data-label="Después">{row.cantidad_final}</td><td data-label="Motivo / referencia" className="pos-reason-cell">{row.motivo}</td></tr>)}</tbody></table></div>}<Pager data={state.data} page={page} setPage={setPage} /></>}
    {open && <ReceiptDialog point={point} onClose={() => setOpen(false)} refresh={message => { setPage(1); refresh(message); }} />}
  </section>;
}

function Counts({ point, revision, setTab }) {
  const [page, setPage] = useState(1);
  const state = useLoad(`${endpoint(point, 'conteos')}?page=${page}`, revision);
  return <section><SectionHeading title="Historial de conteos">Consulta quién contó, qué cambió y por qué. Los registros se conservan sin sobrescribirse.</SectionHeading>
    <Notice state={state} />
    {state.data && <>
      {!state.data.results.length && <EmptyState icon={ClipboardCheck} title="Todavía no hay conteos registrados">El primer conteo guardará aquí las cantidades, las diferencias y sus motivos.<button className="pos-secondary" onClick={() => setTab('inventario')}>Ir al inventario<ArrowRight size={16} /></button></EmptyState>}
      {state.data.results.map(count => <article className="pos-count" key={count.id}>
        <div className="pos-count-heading"><span className="pos-count-symbol"><ClipboardCheck size={20} /></span><div><h3>{dateTime(count.fecha)}</h3><p>{count.autor}</p></div><span className="pos-badge">{count.lineas.length} productos · {count.lineas.filter(line => line.diferencia !== 0).length} rectificados</span></div>
        <div className="pos-table-wrap"><table className="pos-responsive-table"><thead><tr><th>Producto</th><th>Antes</th><th>Contado</th><th>Diferencia</th><th>Motivo</th></tr></thead>
          <tbody>{count.lineas.map(line => <tr key={line.inventario}><td className="pos-product-cell"><strong>{line.nombre}</strong></td><td data-label="Antes">{line.cantidad_anterior}</td><td data-label="Contado">{line.cantidad_contada}</td><td data-label="Diferencia"><Difference value={line.diferencia} /></td><td data-label="Motivo" className="pos-reason-cell">{line.motivo}</td></tr>)}</tbody>
        </table></div>
        <small className="pos-reference">Referencia: {count.id}</small>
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
      <DialogTitle>{values.tipo === 'cobro' ? `Registrar cobro de venta #${values.venta_id}` : values.tipo === 'reembolso' ? 'Registrar devolución de dinero' : values.tipo === 'apertura' ? 'Registrar saldo inicial' : 'Nuevo movimiento de caja'}</DialogTitle>
      <DialogContent>
        <p className="pos-dialog-location"><Store size={16} />{point.nombre}</p>
        {fixed ? <><div className="pos-payment-amount"><span>Importe de la operación</span><strong>{money(initial.importe)} <small>{initial.moneda}</small></strong></div><p>{values.tipo === 'reembolso' ? 'Confirma únicamente si ya entregaste este dinero al cliente.' : 'Confirma únicamente cuando hayas recibido el dinero.'}</p></> : <>
          <label>Tipo<select value={values.tipo} onChange={e => update('tipo', e.target.value)}>
            <option value="entrada">Entrada de efectivo</option><option value="salida">Salida / entrega de efectivo</option><option value="apertura">Saldo inicial de caja</option>
          </select></label>
          <div className="pos-form-grid"><label>Moneda<select required value={values.moneda} onChange={e => update('moneda', e.target.value)}><option value="">Seleccionar</option>{currencies.map(currency => <option key={currency}>{currency}</option>)}</select></label>
          <label>Importe<input type="number" min={values.tipo === 'apertura' ? '0' : '0.01'} step="0.01" max="999999999999.99" required value={values.importe} onChange={e => update('importe', e.target.value)} /></label>
          </div>
        </>}
        {values.tipo === 'cobro' && <label>Medio de cobro<select value={values.metodo} onChange={e => update('metodo', e.target.value)}><option value="efectivo">Efectivo (entra en caja)</option><option value="transferencia">Transferencia (no entra en caja)</option></select></label>}
        <label>Motivo / referencia<textarea required maxLength="2000" placeholder="Describe el movimiento o indica la referencia del pago" value={values.motivo} onChange={e => update('motivo', e.target.value)} /></label>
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
    <SectionHeading title="Ventas y contabilidad">Todas las ventas de este punto, con sus importes y cobros registrados.</SectionHeading>
    <div className="pos-toolbar pos-date-filters">{['desde', 'hasta'].map(key => <label key={key}>{key === 'desde' ? 'Desde' : 'Hasta'}<input type="date" value={dates[key]} onChange={e => { setDates({ ...dates, [key]: e.target.value }); setPage(1); }} /></label>)}
      {(dates.desde || dates.hasta) ? <button className="pos-text-button" onClick={() => { setDates({ desde: '', hasta: '' }); setPage(1); }}>Limpiar fechas</button> : <span className="pos-filter-caption">Todo el historial</span>}
    </div>
    <Notice state={state} />
    {state.data && <>
      {state.data.totales.length > 0 && <><div className="pos-cards">{state.data.totales.map(total => <article key={total.moneda_nombre} className="pos-summary-card"><div className="pos-card-label"><span>{total.moneda_nombre || 'Sin moneda'}</span><ReceiptText size={18} /></div><span className="pos-muted">Ventas vigentes</span><strong>{money(total.ventas)}</strong><small>Comisión del punto <b>{money(total.comision_punto)}</b></small></article>)}</div>
        <p className="pos-summary-note">Totales del período, sin ventas canceladas ni devueltas. Los cobros se registran por separado.</p></>}
      {state.data.results.length > 0 ? <div className="pos-table-wrap"><table className="pos-responsive-table pos-sales-table"><thead><tr><th>Venta / fecha</th><th>Producto</th><th>Cliente</th><th>Estado</th><th>Importe</th><th>Cobro</th></tr></thead>
        <tbody>{state.data.results.map(sale => <tr key={sale.id}><td className="pos-sale-id"><strong>#{sale.id}</strong><small>{sale.fecha}</small></td><td className="pos-product-cell"><strong>{sale.nombre}</strong></td><td data-label="Cliente">{sale.cliente || 'Sin nombre'}</td><td data-label="Estado"><span className={`pos-badge ${sale.estado === 'procesado' ? 'pos-badge-success' : ''}`}>{sale.estado === 'procesado' ? 'Procesada' : 'Cancelada'}</span></td><td data-label="Importe" className="pos-amount">{money(sale.importe)} <small>{sale.moneda}</small></td>
          <td data-label="Cobro">{sale.cobro_registrado ? <span className="pos-paid"><Check size={15} />Registrado</span> : sale.estado === 'procesado' ? <button className="pos-secondary" disabled={!point.activo} onClick={() => setCollection({ tipo: 'cobro', venta_id: sale.id, moneda: sale.moneda, importe: sale.importe })}>Registrar cobro</button> : '—'}</td></tr>)}</tbody>
      </table></div> : <EmptyState icon={ReceiptText} title="No hay ventas en este período">Las ventas del punto aparecerán aquí. Puedes cambiar las fechas para consultar otro período.</EmptyState>}
      <Pager data={state.data} page={page} setPage={setPage} />
    </>}
    {collection && <CashDialog point={point} initial={collection} onClose={() => setCollection(null)} refresh={refresh} />}
  </section>;
}

function Cash({ point, revision, refresh, setTab }) {
  const [page, setPage] = useState(1);
  const [movement, setMovement] = useState(null);
  const state = useLoad(`${endpoint(point, 'caja')}?page=${page}`, revision);
  return <section>
    <SectionHeading title="Caja del punto" action={state.data?.count > 0 && <button className="pos-primary" disabled={!point.activo} onClick={() => setMovement({})}><Plus size={17} />Registrar movimiento</button>}>
      Controla el efectivo esperado y consulta cada entrada y salida.
    </SectionHeading>
    <Notice state={state} />
    {state.data && <>
      {state.data.count === 0 ? <EmptyState icon={Wallet} title="Empieza con el saldo de tu caja" action={<button className="pos-primary" disabled={!point.activo} onClick={() => setMovement({ tipo: 'apertura' })}><Plus size={17} />Registrar saldo inicial</button>}>Indica cuánto efectivo tienes en cada moneda. Después registra los cobros y movimientos para mantener el saldo al día.</EmptyState> : <>
        <div className="pos-cards">{Object.entries(state.data.saldos).map(([currency, balance]) => <article className="pos-summary-card pos-cash-card" key={currency}><div className="pos-card-label"><span>{currency}</span><Wallet size={18} /></div><span className="pos-muted">Efectivo esperado</span><strong>{money(balance)}</strong>{Number(balance) < 0 ? <small className="pos-negative">Saldo negativo: revisa los movimientos.</small> : <small>Según movimientos registrados</small>}</article>)}</div>
        {!Object.keys(state.data.saldos).length && <p className="pos-hint"><Info size={16} />Aún no hay movimientos en efectivo. Las transferencias no suman al saldo de caja.</p>}
        <div className="pos-table-title"><h3>Movimientos de caja</h3><span>{state.data.count} registros</span></div>
        <div className="pos-table-wrap"><table className="pos-responsive-table"><thead><tr><th>Fecha / autor</th><th>Movimiento</th><th>Importe</th><th>Medio</th><th>Motivo / referencia</th><th>Devolución</th></tr></thead>
          <tbody>{state.data.results.map(row => <tr key={row.id}><td className="pos-product-cell"><strong>{dateTime(row.fecha)}</strong><small>{row.autor}</small></td><td data-label="Movimiento"><span className="pos-badge">{{ apertura: 'Saldo inicial', entrada: 'Entrada', salida: 'Salida', cobro: 'Cobro', reembolso: 'Reembolso' }[row.tipo]}</span>{row.venta_id && <small>Venta #{row.venta_id}</small>}</td><td data-label="Importe" className={`pos-amount ${['salida', 'reembolso'].includes(row.tipo) ? 'pos-negative' : 'pos-positive'}`}>{['salida', 'reembolso'].includes(row.tipo) ? '−' : '+'}{money(row.importe)} <small>{row.moneda}</small></td><td data-label="Medio">{row.metodo === 'efectivo' ? 'Efectivo' : 'Transferencia'}</td><td data-label="Motivo" className="pos-reason-cell">{row.motivo}</td>
            <td data-label="Devolución">{row.reembolsado ? 'Reembolsado' : row.puede_reembolsar ? <button className="pos-secondary" disabled={!point.activo} onClick={() => setMovement({ tipo: 'reembolso', reembolso_de: row.id, moneda: row.moneda, importe: row.importe, metodo: row.metodo })}>Registrar reembolso</button> : '—'}</td></tr>)}</tbody>
        </table></div>
      </>}
      <Pager data={state.data} page={page} setPage={setPage} />
      <div className="pos-cash-help"><Info size={18} /><div><strong>¿Cómo se calcula el saldo?</strong><p>Saldo inicial + cobros en efectivo + entradas − salidas − reembolsos. Las transferencias quedan registradas, pero no suman al efectivo.</p><button className="pos-text-button" onClick={() => setTab('ventas')}>Ir a ventas para registrar cobros<ArrowRight size={15} /></button></div></div>
      {movement && <CashDialog point={point} initial={movement} currencies={state.data.monedas} onClose={() => setMovement(null)} refresh={refresh} />}
    </>}
  </section>;
}

function PointWorkspace({ point }) {
  const [tab, setTab] = useState('inventario');
  const [revision, setRevision] = useState(0);
  const [success, setSuccess] = useState('');
  function refresh(message = '') { setSuccess(message); setRevision(value => value + 1); }
  const props = { point, revision, refresh, setTab };
  return <>
    {!point.activo && <p role="status">Punto inactivo: solo consulta.</p>}
    <nav className="pos-tabs" aria-label="Secciones del punto de venta">{[['inventario', 'Inventario y conteo', Package], ['recepciones', 'Recepciones', Plus], ['conteos', 'Historial de conteos', History], ['ventas', 'Ventas y contabilidad', ReceiptText], ['caja', 'Caja', Wallet]].map(([key, label, Icon]) => <button key={key} aria-current={tab === key ? 'page' : undefined} onClick={() => { setTab(key); setSuccess(''); }}><Icon size={18} /><span>{label}</span></button>)}</nav>
    <div className="pos-panel">
    {success && <p role="status" className="pos-success">{success}</p>}
    {tab === 'inventario' && <Inventory {...props} />}
    {tab === 'recepciones' && <Receipts {...props} />}
    {tab === 'conteos' && <Counts {...props} />}
    {tab === 'ventas' && <Sales {...props} />}
    {tab === 'caja' && <Cash {...props} />}
    </div>
  </>;
}

export default function PointOfSaleWorkspace() {
  const [revision, setRevision] = useState(0);
  const state = useLoad('/listar_punto_venta/', revision);
  const [selected, setSelected] = useState('');
  const points = Array.isArray(state.data) ? state.data : state.data?.results || [];
  const point = points.find(value => String(value.id) === selected) || points[0];
  return <main className="pos-workspace"><div className="pos-container">
    <header className="pos-page-heading"><div><span className="pos-eyebrow">OPERACIÓN DIARIA</span><h1>Mi punto de venta</h1><p>El inventario y las cuentas de tu punto, en un solo lugar.</p></div><div className="pos-location-control">
      {point && <label className="pos-point-select">Punto de venta<div><Store size={18} /><select value={point.id} onChange={e => setSelected(e.target.value)}>{points.map(value => <option key={value.id} value={value.id}>{value.nombre}{value.activo ? '' : ' (inactivo)'}</option>)}</select></div></label>}
      <button className="pos-icon-button" title="Actualizar puntos" aria-label="Actualizar puntos" disabled={state.loading} onClick={() => setRevision(value => value + 1)}><RefreshCw size={18} /></button>
    </div></header>
    <Notice state={state} />
    {state.data && !points.length && <EmptyState icon={Store} title="No tienes puntos de venta asignados">Solicita a un administrador que revise tu asignación.</EmptyState>}
    {point && <PointWorkspace key={point.id} point={point} />}
  </div></main>;
}
