import { useEffect, useState } from 'react';
import { Alert, Button, Input, Modal, Select, Space, Table, Tag, message } from 'antd';
import apiClient from '../auth/apiClient';
import { API_URL } from '../config/apiConfig';
import { useStockSourceSelection } from './StockSourceSelection';

export const orderActionState = { procesar: 'pendiente', cancelar: 'pendiente', devolver: 'procesado', editar: 'pendiente', reembolsar: 'devuelto' };
export const eligibleOrderLines = (order, action) => order.lineas.filter(line =>
  line.estado === orderActionState[action] && (action !== 'reembolsar' || !line.reembolso_confirmado));
const labels = { procesar: 'Procesar', cancelar: 'Cancelar', devolver: 'Devolver', editar: 'Asignar entrega', reembolsar: 'Confirmar reembolso' };
const money = (totals, key) => Object.entries(totals).map(([currency, amounts]) => `${amounts[key]} ${currency}`).join(' / ');
export function groupHistoryCosts(order, historySales = []) {
  const salesById = new Map(historySales.map(sale => [String(sale.id), sale]));
  const groups = new Map();
  for (const line of order.lineas || []) {
    if (!line.historial_id) continue;
    const sale = salesById.get(String(line.historial_id));
    const productId = sale?.producto?.id;
    const variationId = sale?.variacion?.id;
    const key = productId != null ? `producto:${productId}`
      : variationId != null ? `variacion:${variationId}`
        : `nombre:${String(line.nombre || 'Producto').trim().toLocaleLowerCase()}`;
    const productName = sale?.producto?.nombre;
    const variationName = sale?.variacion
      ? [sale.variacion.item_info?.nombre, sale.variacion.modelo, sale.variacion.color].filter(Boolean).join(' · ')
      : '';
    const label = productName || variationName || line.nombre || 'Producto';
    const cost = sale?.producto?.costo ?? sale?.variacion?.costo;
    if (!groups.has(key)) {
      groups.set(key, { key, label, historial_ids: [], currentCosts: [] });
    }
    const group = groups.get(key);
    if (!group.historial_ids.includes(line.historial_id)) group.historial_ids.push(line.historial_id);
    if (cost !== undefined && cost !== null) {
      const numericCost = Number(cost);
      group.currentCosts.push(Number.isFinite(numericCost) ? numericCost.toFixed(2) : String(cost));
    }
  }
  return [...groups.values()].map(({ currentCosts, ...group }) => {
    const uniqueCosts = [...new Set(currentCosts)];
    return {
      ...group,
      costo: uniqueCosts.length === 1 ? uniqueCosts[0] : '',
      costos_distintos: uniqueCosts.length > 1,
    };
  });
}
const warranty = value => {
  const duration = String(value ?? '').trim();
  return duration ? (/^\d+$/.test(duration) ? `${duration} días` : duration) : 'Sin garantía';
};
function DeliverySummary({ order }) {
  const change = {};
  order.lineas.filter(line => line.estado === 'pendiente').forEach(line => {
    const amount = Number(line.detalles?.vuelto || 0);
    if (Number.isFinite(amount) && amount > 0) change[line.moneda] = (change[line.moneda] || 0) + amount;
  });
  const warranties = [...new Set(order.lineas.map(line => `${line.nombre}: ${warranty(line.detalles?.garantia)}`))];
  const refunds = Object.entries(order.totales).filter(([, amounts]) => Number(amounts.reembolso_pendiente) > 0)
    .map(([currency, amounts]) => `${Number(amounts.reembolso_pendiente).toFixed(2)} ${currency}`);
  return <Space direction="vertical" size={4}>
    <div><strong>Vuelto para mensajero:</strong> {Object.entries(change).map(([currency, amount]) => `${amount.toFixed(2)} ${currency}`).join(' / ') || 'Sin vuelto pendiente'}</div>
    <div><strong>Garantía:</strong> {warranties.map(value => <div key={value}>{value}</div>)}</div>
    {refunds.length > 0 && <div><strong>Reembolso pendiente:</strong> {refunds.join(' / ')}</div>}
  </Space>;
}
const requestAuth = () => {
  const token = localStorage.getItem('authToken');
  return { headers: token ? { Authorization: `Bearer ${token}` } : {} };
};

export default function OrderPackages({ scope, revision, onChanged, onEdit, onDetails, onHistoryDetails, onHistoryCostGroup, historySales = [], couriers = [], deliveries = [], unified = false, filters, selectedSaleIds = [], onSelectSales, externalLoading = false, onLegacyProcessed }) {
  const [messageApi, messageHolder] = message.useMessage();
  const { chooseStockSources, stockSourceModal } = useStockSourceSelection();
  const [data, setData] = useState({ results: [], count: 0 });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [operation, setOperation] = useState(null);
  const [selected, setSelected] = useState([]);
  const [reason, setReason] = useState('');
  const [courier, setCourier] = useState();
  const [delivery, setDelivery] = useState();
  const [saving, setSaving] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [sort, setSort] = useState('');
  const filterKey = JSON.stringify(filters || {});

  useEffect(() => { setPage(1); }, [filterKey]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    apiClient.get(`${API_URL}/pedidos/`, { ...requestAuth(), params: { ambito: scope, pagina: page, buscar: search,
      ...(unified ? { incluir_sin_pedido: '1', orden: sort, ...JSON.parse(filterKey) } : {}) } })
      .then(response => { if (alive) { setData(response.data); setError(''); } })
      .catch(() => { if (alive) setError('No se pudieron cargar los pedidos.'); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [scope, page, search, revision, refresh, unified, filterKey, sort]);

  function open(order, action) {
    setOperation({ order, action });
    setSelected(eligibleOrderLines(order, action).map(line => line.id));
    setReason(''); setCourier(undefined); setDelivery(undefined);
  }

  async function confirm() {
    if (!selected.length) return;
    setSaving(true);
    const { order, action } = operation;
    const payload = { accion: action, lineas: selected };
    if (['cancelar', 'devolver'].includes(action)) payload.motivo = reason;
    if (action === 'reembolsar') payload.referencia = reason;
    if (action === 'editar') {
      if (courier !== undefined) payload.mensajero_id = courier;
      if (delivery !== undefined) payload.domicilio_id = delivery;
    }
    try {
      let sources;
      if (action === 'procesar') {
        const saleIds = order.venta_legacy_id ? [order.venta_legacy_id]
          : order.lineas.filter(line => selected.includes(line.id)).map(line => line.venta_id);
        sources = await chooseStockSources(saleIds);
        if (!sources) return;
        payload.origenes = sources;
      }
      if (order.venta_legacy_id) {
        const legacyPayload = action === 'editar'
          ? { ...(courier !== undefined ? { mensajero_id: courier } : {}), ...(delivery !== undefined ? { domicilio_id: delivery } : {}) }
          : { estado: action === 'procesar' ? 'procesado' : 'cancelado', ...(reason ? { motivo: reason } : {}) };
        if (action === 'procesar') legacyPayload.punto_venta_origen_id = sources[order.venta_legacy_id];
        await apiClient.patch(`${API_URL}/editar_venta/${order.venta_legacy_id}/`, legacyPayload, requestAuth());
        if (action === 'procesar') await onLegacyProcessed?.(order.venta_legacy_id);
      } else {
        await apiClient.patch(`${API_URL}/pedidos/${order.id}/accion/`, payload, requestAuth());
      }
      onSelectSales?.([]);
      setOperation(null); setPage(1); setRefresh(value => value + 1);
      onChanged?.(); messageApi.success('Pedido actualizado');
    } catch (failure) {
      const detail = failure.response?.data;
      messageApi.error(typeof detail === 'string' ? detail : JSON.stringify(detail || 'No se pudo completar la operación'));
      setRefresh(value => value + 1);
    } finally { setSaving(false); }
  }

  const lineColumns = [
    { title: 'Unidad', dataIndex: 'id' }, { title: 'Producto', dataIndex: 'nombre' },
    { title: 'Estado', dataIndex: 'estado', render: state => <Tag>{state}</Tag> },
    { title: 'Sede de origen', dataIndex: 'sede' },
    { title: 'Importe', render: (_, line) => `${line.importe} ${line.moneda}` },
    { title: 'Devolución / reembolso', render: (_, line) => line.estado === 'devuelto'
      ? `${line.motivo} · ${line.reembolso_importe} ${line.moneda} · ${line.reembolso_confirmado ? `Pagado: ${line.reembolso_referencia}` : 'Pendiente de pago'}` : line.motivo },
    { title: 'Acciones', render: (_, line) => <Space wrap>
      {line.venta_id && onEdit && <Button onClick={() => onEdit(line.venta_id)}>Editar unidad</Button>}
      {line.venta_id && onDetails && <Button onClick={() => onDetails(line.venta_id)}>Detalles</Button>}
      {line.historial_id && onHistoryDetails && <Button onClick={() => onHistoryDetails(line.historial_id)}>Detalles</Button>}
    </Space> }
  ];

  return <section className="bg-white rounded-2xl shadow-lg p-4 mb-6">
    {messageHolder}
    {stockSourceModal}
    <h2>{unified ? 'Ventas' : 'Pedidos agrupados'}</h2>
    <p>Los importes corresponden a los productos. El domicilio se gestiona por separado.</p>
    {!unified && <Input.Search placeholder="Buscar cliente, teléfono o producto" allowClear onSearch={value => { setSearch(value); setPage(1); onSelectSales?.([]); }} />}
    {error && <Alert type="error" message={error} showIcon />}
    <Table rowKey="id" loading={loading || externalLoading} dataSource={data.results} scroll={{ x: unified ? 1400 : onHistoryCostGroup ? 1100 : 950 }}
      rowSelection={onSelectSales ? {
        selectedRowKeys: data.results.filter(order => {
          const ids = order.lineas.filter(line => line.estado === 'pendiente' && line.venta_id).map(line => line.venta_id);
          return ids.length && ids.every(id => selectedSaleIds.includes(id));
        }).map(order => order.id),
        onChange: (_, rows) => onSelectSales(rows.flatMap(order => order.lineas.filter(line => line.estado === 'pendiente' && line.venta_id).map(line => line.venta_id)))
      } : undefined}
      onChange={(_, __, sorter, extra) => { if (extra.action === 'sort') { setSort(sorter.order ? `domicilio_${sorter.order === 'ascend' ? 'asc' : 'desc'}` : ''); setPage(1); onSelectSales?.([]); } }}
      pagination={{ current: page, pageSize: 20, total: data.count, onChange: value => { setPage(value); onSelectSales?.([]); }, showSizeChanger: false }}
      expandable={{ expandedRowRender: order => <Table rowKey="id" dataSource={order.lineas} columns={lineColumns} pagination={false} scroll={{ x: 850 }} /> }}
      columns={[
        { title: unified ? 'Venta / Pedido' : 'Pedido', dataIndex: 'id', render: (id, order) => <span title={id}>{order.venta_legacy_id ? `Venta #${order.venta_legacy_id}` : id.slice(0, 8)}</span> },
        ...(unified ? [{ title: 'Productos', render: (_, order) => [...new Set(order.lineas.map(line => line.nombre))].join(', ') },
          { title: 'Domicilio', key: 'domicilio', sorter: true, render: (_, order) => [...new Set(order.lineas.map(line => line.domicilio).filter(Boolean))].join(' / ') },
          { title: 'Horario entrega', dataIndex: 'entrega', render: value => value ? new Date(value).toLocaleString() : 'Sin horario' },
          { title: 'Mensajero', render: (_, order) => [...new Set(order.lineas.filter(line => line.estado === 'pendiente').map(line => line.detalles?.messenger || 'Sin asignar'))].join(' / ') }
        ] : []),
        { title: 'Cliente', render: (_, order) => `${order.lineas[0]?.cliente || ''} · ${order.lineas[0]?.telefono || ''}` },
        { title: 'Estado', dataIndex: 'estado' },
        { title: 'Unidades', render: (_, order) => order.lineas.length },
        { title: 'Importe vigente', render: (_, order) => money(order.totales, 'importe_vigente') },
        unified
          ? { title: 'Vuelto / Garantía / Reembolso', render: (_, order) => <DeliverySummary order={order} /> }
          : { title: 'Reembolso pendiente', render: (_, order) => money(order.totales, 'reembolso_pendiente') },
        ...(onHistoryCostGroup ? [{ title: 'Costos', key: 'costos', render: (_, order) => {
          const groups = groupHistoryCosts(order, historySales);
          return groups.length
            ? <Button onClick={() => onHistoryCostGroup(groups)}>Editar costos ({groups.length} productos)</Button>
            : null;
        } }] : []),
        { title: 'Acciones', render: (_, order) => <Space wrap>{Object.keys(labels).filter(action =>
          (action !== 'editar' || couriers.length || deliveries.length) && eligibleOrderLines(order, action).length
        ).map(action => <Button key={action} onClick={() => open(order, action)}>{labels[action]}</Button>)}</Space> }
      ]} />
    <Modal title={operation ? `${labels[operation.action]} unidades del pedido` : ''} open={!!operation}
      onCancel={() => !saving && setOperation(null)} onOk={confirm} confirmLoading={saving}
      okButtonProps={{ disabled: !selected.length || (operation?.action === 'editar' && courier === undefined && delivery === undefined) || (['cancelar', 'devolver', 'reembolsar'].includes(operation?.action) && !reason.trim()) }}
      okText="Confirmar" cancelText="Cerrar" width={850}>
      {operation && <>
        <p>Selecciona las unidades. Seleccionarlas todas aplica la acción a todas las unidades disponibles.</p>
        {operation.action === 'devolver' && <Alert type="info" message="Se repondrá el stock y se registrará el importe del producto pendiente de reembolso. Esto no ejecuta un pago." />}
        {operation.action === 'reembolsar' && <Alert type="warning" message="Confirma únicamente después de haber devuelto el dinero. Se registrará el pago completo de las unidades seleccionadas." />}
        <Table rowKey="id" dataSource={eligibleOrderLines(operation.order, operation.action)} pagination={false}
          columns={lineColumns.slice(0, 5)} rowSelection={{ selectedRowKeys: selected, onChange: setSelected }} />
        {['cancelar', 'devolver', 'reembolsar'].includes(operation.action) && <Input.TextArea
          aria-label={operation.action === 'reembolsar' ? 'Referencia del pago' : 'Motivo'}
          placeholder={operation.action === 'reembolsar' ? 'Referencia del pago realizado' : 'Motivo'} value={reason} onChange={event => setReason(event.target.value)} />}
        {operation.action === 'editar' && <Space wrap>
          <Select placeholder="Mensajero" style={{ width: 230 }} value={courier} onChange={setCourier}
            options={couriers.map(item => ({ value: item.id, label: item.nombre || item.username }))} />
          <Select placeholder="Destino" style={{ width: 230 }} value={delivery} onChange={setDelivery}
            options={deliveries.map(item => ({ value: item.id, label: item.ubicacion }))} />
        </Space>}
      </>}
    </Modal>
  </section>;
}
