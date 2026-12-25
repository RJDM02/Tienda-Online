import OrderPackages from '../components/OrderPackages';
import useCostAccess from '../auth/useCostAccess';
import { apiFetch as fetch } from '../auth/session';
import { useState, useEffect, useMemo } from 'react';
import { Table, Spin, Alert, Tag, Button, Descriptions, Modal, Input, message, DatePicker, Grid } from 'antd';
import { 
  DollarOutlined, 
  EuroOutlined, 
  MoneyCollectOutlined,
  InfoCircleOutlined,
  GiftOutlined,
  SafetyCertificateOutlined,
  EditOutlined,
  RollbackOutlined
} from '@ant-design/icons';
import dayjs from 'dayjs';

import { API_URL } from '../config/apiConfig';
const RecordSalesPage = () => {
  const isSuperAdmin = useCostAccess();
  const [reloadOrders, setReloadOrders] = useState(0);
  const screens = Grid.useBreakpoint();
  const isMobile = !screens.md;
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedSale, setSelectedSale] = useState(null);
  const [detailModalVisible, setDetailModalVisible] = useState(false);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [costEdits, setCostEdits] = useState([]);
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState(null);
  const [returnModalVisible, setReturnModalVisible] = useState(false);
  const [currentReturnSale, setCurrentReturnSale] = useState(null);
  const [returnReason, setReturnReason] = useState('');
  const [returnLoading, setReturnLoading] = useState(false);
  const [returnError, setReturnError] = useState(null);
  const [filters, setFilters] = useState({
    cliente: '',
    telefono: '',
    producto: '',
    fecha: null
  });

  useEffect(() => {
    const fetchSalesData = async () => {
      try {
        const token = localStorage.getItem('authToken');
        
        const response = await fetch(`${API_URL}/listar_historial_venta/`, {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${token}`
          }
        });

        if (!response.ok) {
          throw new Error('Error al obtener el historial');
        }

        const data = await response.json();

        const sortedSales = data.sort((a, b) => {
          return new Date(b.fecha) - new Date(a.fecha);
        });
        
        setSales(sortedSales);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchSalesData();
  }, [reloadOrders]);

  const handleEditCosto = (record) => {
    const product = record.producto;
    const variation = record.variacion;
    const label = product?.nombre || [variation?.item_info?.nombre, variation?.modelo, variation?.color]
      .filter(Boolean).join(' · ') || 'Producto';
    setCostEdits([{
      key: `${product ? 'producto' : 'variacion'}:${product?.id ?? variation?.id ?? record.id}`,
      label,
      historial_ids: [record.id],
      costo: product?.costo ?? variation?.costo ?? '',
      costos_distintos: false,
    }]);
    setEditModalVisible(true);
    setEditError(null);
  };

  const handleEditCostGroups = (groups) => {
    setCostEdits(groups.map(group => ({ ...group, costo: group.costo ?? '' })));
    setEditModalVisible(true);
    setEditError(null);
  };

  const handleSaveCosto = async () => {
    if (!costEdits.length || costEdits.some(group => group.costo === '' || !Number.isFinite(Number(group.costo)) || Number(group.costo) < 0)) {
      setEditError('Indica un costo válido para cada producto.');
      return;
    }

    try {
      setEditLoading(true);
      const token = localStorage.getItem('authToken');
      
      const response = await fetch(`${API_URL}/editar_costos_masivo/`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          grupos: costEdits.map(group => ({
            historial_ids: group.historial_ids,
            costo: String(group.costo),
          }))
        })
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        const detail = data.detail || data.grupos || data.error;
        throw new Error(typeof detail === 'string' ? detail : JSON.stringify(detail || 'Error al actualizar los costos'));
      }

      const costsByHistoryId = new Map();
      costEdits.forEach(group => group.historial_ids.forEach(id => costsByHistoryId.set(id, String(group.costo))));
      setSales(prevSales => prevSales.map(sale => {
        const costo = costsByHistoryId.get(sale.id);
        if (costo !== undefined) {
          if (sale.producto) {
            return { ...sale, producto: { ...sale.producto, costo } };
          } else if (sale.variacion) {
            return { ...sale, variacion: { ...sale.variacion, costo } };
          }
        }
        return sale;
      }));

      setEditModalVisible(false);
      message.success('Costos actualizados para las ventas seleccionadas.');
    } catch (err) {
      setEditError(err.message);
    } finally {
      setEditLoading(false);
    }
  };

  const openReturnModal = (record) => {
    setCurrentReturnSale(record);
    setReturnReason('');
    setReturnError(null);
    setReturnModalVisible(true);
  };

  const closeReturnModal = () => {
    setReturnModalVisible(false);
    setCurrentReturnSale(null);
    setReturnReason('');
    setReturnError(null);
  };

  const handleConfirmReturn = async () => {
    const cleanReason = returnReason.trim();
    if (!cleanReason) {
      setReturnError('Debe escribir el motivo de la devolución');
      return;
    }

    if (!currentReturnSale) {
      setReturnError('No se encontró la venta a devolver');
      return;
    }

    try {
      setReturnLoading(true);
      const token = localStorage.getItem('authToken');

      const response = await fetch(`${API_URL}/gestionar_devolucion/${currentReturnSale.id}/`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          motivo: cleanReason
        })
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error || payload.message || 'Error al gestionar la devolución');
      }

      setSales((prevSales) => prevSales.filter((sale) => sale.id !== currentReturnSale.id));
      message.success('Devolución gestionada correctamente');
      closeReturnModal();
    } catch (err) {
      setReturnError(err.message);
    } finally {
      setReturnLoading(false);
    }
  };

  const getCurrencyIcon = (monedaNombre) => {
    switch (monedaNombre) {
      case 'Dolar':
        return <DollarOutlined className="text-green-600" />;
      case 'Euro':
        return <EuroOutlined className="text-blue-600" />;
      case 'Tranferecia en moneda nacional':
        return <MoneyCollectOutlined className="text-purple-600" />;
      default:
        return null;
    }
  };

  const getStatusTag = (estado) => {
    let color;
    switch (estado) {
      case 'procesado':
        color = 'blue';
        break;
      case 'cancelado':
        color = 'red';
        break;
      case 'completado':
        color = 'green';
        break;
      default:
        color = 'gray';
    }
    return <Tag color={color} className="font-medium">{estado}</Tag>;
  };

  const handleShowDetails = (record) => {
    setSelectedSale(record);
    setDetailModalVisible(true);
  };

  const handleCloseDetailModal = () => {
    setDetailModalVisible(false);
    setSelectedSale(null);
  };

  const handleFilterChange = (field, value) => {
    setFilters((prev) => ({ ...prev, [field]: value }));
  };

  const clearFilters = () => {
    setFilters({
      cliente: '',
      telefono: '',
      producto: '',
      fecha: null
    });
  };

  const normalizedText = (value) => (value || '').toString().toLowerCase().trim();

  const filteredSales = useMemo(() => {
    const clienteFilter = normalizedText(filters.cliente);
    const telefonoFilter = normalizedText(filters.telefono);
    const productoFilter = normalizedText(filters.producto);

    return sales.filter((sale) => {
      const clienteValue = normalizedText(sale.cliente?.username || sale.nombre_cliente);
      const telefonoValue = normalizedText(sale.cliente?.telefono || sale.telefono_cliente);
      const productoValue = normalizedText([
        sale.producto?.nombre,
        sale.variacion?.item_info?.nombre,
        sale.variacion?.modelo
      ].filter(Boolean).join(' '));

      if (clienteFilter && !clienteValue.includes(clienteFilter)) {
        return false;
      }

      if (telefonoFilter && !telefonoValue.includes(telefonoFilter)) {
        return false;
      }

      if (productoFilter && !productoValue.includes(productoFilter)) {
        return false;
      }

      if (filters.fecha) {
        const saleDate = dayjs(sale.fecha);
        if (!saleDate.isValid() || !saleDate.isSame(filters.fecha, 'day')) {
          return false;
        }
      }

      return true;
    });
  }, [sales, filters]);

  const columns = [
    {
      title: 'Producto',
      dataIndex: 'producto',
      key: 'producto',
      render: (producto) => (
        <div className="space-y-1">
          <div className="font-medium">{producto?.nombre || 'N/A'}</div>
          {producto?.regalo && (
            <Tag icon={<GiftOutlined />} color="green">
              Regalo: {producto.regalo_nombre}
            </Tag>
          )}
          {producto?.garantia && (
            <Tag icon={<SafetyCertificateOutlined />} color="orange">
              Garantía: {producto.garantia_tiempo}
            </Tag>
          )}
        </div>
      ),
    },
    {
      title: 'Variación',
      dataIndex: 'variacion',
      key: 'variacion',
      render: (variacion) => (
        <div className="space-y-1">
          <div>{variacion?.item_info?.nombre || 'N/A'}</div>
          {variacion?.color && <Tag className="bg-blue-100 text-blue-800">{variacion.color}</Tag>}
          {variacion?.modelo && <Tag className="bg-purple-100 text-purple-800">{variacion.modelo}</Tag>}
        </div>
      ),
    },
    {
      title: 'Precio',
      dataIndex: 'costo_post_descuento',
      key: 'precio',
      render: (precio, record) => (
        <div className="flex items-center">
          <span className="font-bold">{precio}</span> 
          {record.moneda && (
            <span className="ml-2 flex items-center">
              {getCurrencyIcon(record.moneda.nombre)} 
              <span className="ml-1">{record.moneda.nombre}</span>
              {record.moneda.cambio && record.moneda.cambio !== 1 && (
                <span className="text-xs text-gray-500 ml-1">(1:{record.moneda.cambio})</span>
              )}
            </span>
          )}
        </div>
      ),
    },
    {
      title: 'Costo',
      dataIndex: 'costo',
      key: 'costo',
      render: (_, record) => {
        // Verificamos si existe costo en producto o variación
        const costo = record.producto?.costo || record.variacion?.costo;
        
        return (
          <div className="flex items-center">
            {costo ? (
              <>
                <span className="font-bold">{costo}</span> 
                {record.moneda && (
                  <span className="ml-2 flex items-center">
                    {getCurrencyIcon(record.moneda.nombre)} 
                    <span className="ml-1">{record.moneda.nombre}</span>
                  </span>
                )}
              </>
            ) : (
              <Tag color="gray">N/A</Tag>
            )}
          </div>
        );
      },
    },
    {
      title: 'Cliente',
      key: 'cliente',
      render: (_, record) => (
        <div>
          <div className="font-medium">{record.cliente?.username || record.nombre_cliente || 'N/A'}</div>
          <div className="text-gray-600">{record.cliente?.telefono || record.telefono_cliente || ''}</div>
          
          {/* Mostrar información del cliente referido si existe */}
          {record.detalle_cliente_referido && (
            <div style={{ marginTop: '8px', padding: '8px', backgroundColor: '#f0f9ff', borderRadius: '6px', border: '1px solid #e0f2fe' }}>
              <Tag color="blue" style={{ marginBottom: '4px' }}>Cliente Referido</Tag>
              <div><strong>Usuario:</strong> {record.detalle_cliente_referido.username}</div>
              <div><strong>Teléfono:</strong> {record.detalle_cliente_referido.telefono}</div>
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Domicilio',
      dataIndex: 'domicilio',
      key: 'domicilio',
      render: (domicilio) => (
        <div>
          <div>{domicilio?.ubicacion || 'N/A'}</div>
          {domicilio?.precio && (
            <div className="text-gray-600">Costo: {domicilio.precio}</div>
          )}
        </div>
      ),
    },
    {
      title: 'Estado',
      dataIndex: 'estado',
      key: 'estado',
      render: (estado) => getStatusTag(estado),
    },
    {
      title: 'Fecha',
      dataIndex: 'fecha',
      key: 'fecha',
      render: (fecha) => new Date(fecha).toLocaleString(),
    },
    {
      title: 'Acciones',
      key: 'actions',
      fixed: 'right',
      width: isMobile ? 170 : 300,
      render: (_, record) => (
        <div className="flex gap-2">
          <Button 
            onClick={() => handleShowDetails(record)}
            icon={<InfoCircleOutlined />}
            size={isMobile ? 'small' : 'middle'}
            className="bg-blue-600 hover:bg-blue-700 text-white border-none shadow-md hover:shadow-lg transition-all duration-300"
            title="Detalles"
          >
            {!isMobile && 'Detalles'}
          </Button>
          {isSuperAdmin && (<Button
            onClick={() => handleEditCosto(record)}
            icon={<EditOutlined />}
            size={isMobile ? 'small' : 'middle'}
            className="bg-green-600 hover:bg-green-700 text-white border-none shadow-md hover:shadow-lg transition-all duration-300"
            title="Editar"
          >
            {!isMobile && 'Editar'}
          </Button>)}
          <Button
            onClick={() => openReturnModal(record)}
            icon={<RollbackOutlined />}
            size={isMobile ? 'small' : 'middle'}
            disabled={record.estado !== 'procesado'}
            className="bg-red-600 hover:bg-red-700 text-white border-none shadow-md hover:shadow-lg transition-all duration-300"
            title="Devolución"
          >
            {!isMobile && 'Devolucion'}
          </Button>
        </div>
      ),
    },
  ];

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-orange-50 to-amber-50 flex justify-center items-center">
        <Spin size="large" className="text-orange-500" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-orange-50 to-amber-50 p-6">
        <div className="max-w-full mx-auto">
          <Alert 
            message="Error" 
            description={error} 
            type="error" 
            showIcon 
            className="rounded-2xl"
          />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-orange-50 to-amber-50 p-6">
      <div className="max-w-full mx-auto">
        {/* Header */}
        <div className="bg-white rounded-2xl shadow-lg p-8 mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Historial de Ventas</h1>
          <p className="text-gray-600">Registro completo de todas las ventas realizadas</p>
        </div>

        <OrderPackages scope="historial" revision={sales} historySales={sales} onChanged={() => setReloadOrders(value => value + 1)}
          onHistoryDetails={id => handleShowDetails(sales.find(sale => sale.id === id))}
          onHistoryCostGroup={isSuperAdmin ? handleEditCostGroups : undefined} />
        <h2>Ventas anteriores sin pedido agrupado</h2>
        {/* Filtros */}
        <div className="bg-white rounded-2xl shadow-lg p-6 mb-6">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
            <Input
              placeholder="Filtrar por cliente"
              value={filters.cliente}
              onChange={(e) => handleFilterChange('cliente', e.target.value)}
              allowClear
            />
            <Input
              placeholder="Filtrar por teléfono"
              value={filters.telefono}
              onChange={(e) => handleFilterChange('telefono', e.target.value)}
              allowClear
            />
            <Input
              placeholder="Filtrar por producto"
              value={filters.producto}
              onChange={(e) => handleFilterChange('producto', e.target.value)}
              allowClear
            />
            <DatePicker
              className="w-full"
              value={filters.fecha}
              onChange={(date) => handleFilterChange('fecha', date)}
              format="DD/MM/YYYY"
              placeholder="Filtrar por fecha"
              allowClear
            />
            <Button onClick={clearFilters}>
              Limpiar filtros
            </Button>
          </div>
        </div>

        {/* Tabla */}
        <div className="bg-white rounded-2xl shadow-lg overflow-hidden">
          <Table 
            columns={isSuperAdmin ? columns : columns.filter(column => column.key !== 'costo')}
            dataSource={filteredSales.filter(sale => !sale.pedido_id)}
            rowKey="id"
            bordered
            pagination={{ 
              pageSize: 10,
              className: 'px-6 py-4 bg-white rounded-b-2xl',
              showSizeChanger: true,
              showTotal: (total, range) => `${range[0]}-${range[1]} de ${total} registros`
            }}
            scroll={{ x: true }}
            className="rounded-2xl"
            rowClassName="hover:bg-orange-50 transition-colors duration-200"
            loading={loading}
          />
        </div>

        {/* Modal de Detalles */}
        <Modal
          title={`Detalles de Venta #${selectedSale?.id || ''}`}
          visible={detailModalVisible}
          onCancel={handleCloseDetailModal}
          footer={[
            <Button 
              key="close" 
              onClick={handleCloseDetailModal}
              className="bg-black hover:bg-gray-800 text-white border-none shadow-md hover:shadow-lg transition-all duration-300"
            >
              Cerrar
            </Button>,
          ]}
          width={800}
          bodyStyle={{ padding: '24px' }}
          className="rounded-2xl"
        >
          {selectedSale && (
            <Descriptions bordered column={1} className="rounded-lg">
              <Descriptions.Item label="Producto">
                {selectedSale.producto ? (
                  <div className="space-y-2">
                    <div><strong>Nombre:</strong> {selectedSale.producto.nombre}</div>
                    <div><strong>Descripción:</strong> {selectedSale.producto.descripcion || 'N/A'}</div>
                    <div><strong>Precio:</strong> {selectedSale.producto.precio_post_descuento} {selectedSale.moneda.nombre}</div>
                    {selectedSale.producto.regalo && (
                      <div>
                        <strong>Regalo:</strong> {selectedSale.producto.regalo_nombre}
                      </div>
                    )}
                    {selectedSale.producto.garantia && (
                      <div>
                        <strong>Garantía:</strong> {selectedSale.producto.garantia_tiempo}
                      </div>
                    )}
                  </div>
                ) : selectedSale.variacion ? (
                  <div className="space-y-2">
                    <div><strong>Nombre:</strong> {selectedSale.variacion.item_info.nombre}</div>
                    <div><strong>Color:</strong> {selectedSale.variacion.color}</div>
                    <div><strong>Modelo:</strong> {selectedSale.variacion.modelo}</div>
                    <div><strong>Precio:</strong> {selectedSale.variacion.precio_post_descuento} {selectedSale.moneda.nombre}</div>
                  </div>
                ) : 'N/A'}
              </Descriptions.Item>

              <Descriptions.Item label="Información del Cliente">
                {selectedSale.cliente ? (
                  <div className="space-y-1">
                    <div><strong>Usuario:</strong> {selectedSale.cliente.username}</div>
                    <div><strong>Teléfono:</strong> {selectedSale.cliente.telefono}</div>
                    <div><strong>Correo:</strong> {selectedSale.cliente.correo || 'N/A'}</div>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <div><strong>Nombre:</strong> {selectedSale.nombre_cliente || 'N/A'}</div>
                    <div><strong>Teléfono:</strong> {selectedSale.telefono_cliente || 'N/A'}</div>
                  </div>
                )}
              </Descriptions.Item>

              {/* Mostrar información del cliente referido en el modal de detalles */}
              {selectedSale.detalle_cliente_referido && (
                <Descriptions.Item label="Cliente Referido">
                  <div style={{ padding: '8px', backgroundColor: '#f0f9ff', borderRadius: '6px' }}>
                    <div><strong>Usuario:</strong> {selectedSale.detalle_cliente_referido.username}</div>
                    <div><strong>Teléfono:</strong> {selectedSale.detalle_cliente_referido.telefono}</div>
                  </div>
                </Descriptions.Item>
              )}

              {selectedSale.gestor && (
                <Descriptions.Item label="Gestor">
                  <div className="space-y-1">
                    <div><strong>Nombre:</strong> {selectedSale.gestor.nombre}</div>
                    <div><strong>Usuario:</strong> {selectedSale.gestor.username}</div>
                    <div><strong>Teléfono:</strong> {selectedSale.gestor.telefono}</div>
                  </div>
                </Descriptions.Item>
              )}

              {selectedSale.mensajero && (
                <Descriptions.Item label="Mensajero">
                  <div className="space-y-1">
                    <div><strong>Nombre:</strong> {selectedSale.mensajero.nombre}</div>
                    <div><strong>Usuario:</strong> {selectedSale.mensajero.username}</div>
                    <div><strong>Teléfono:</strong> {selectedSale.mensajero.telefono}</div>
                  </div>
                </Descriptions.Item>
              )}

              <Descriptions.Item label="Información de Entrega">
                <div className="space-y-1">
                  <div><strong>Ubicación:</strong> {selectedSale.domicilio?.ubicacion || 'N/A'}</div>
                  <div><strong>Precio domicilio:</strong> {selectedSale.domicilio?.precio || 'N/A'}</div>
                  <div><strong>Horario deseado:</strong> {selectedSale.horario_deseado_entrega ? new Date(selectedSale.horario_deseado_entrega).toLocaleString() : 'N/A'}</div>
                  <div><strong>Punto de referencia:</strong> {selectedSale.punto_referencia || 'N/A'}</div>
                </div>
              </Descriptions.Item>

              <Descriptions.Item label="Información Adicional">
                <div className="space-y-1">
                  <div><strong>Estado:</strong> {getStatusTag(selectedSale.estado)}</div>
                  <div><strong>Fecha de venta:</strong> {new Date(selectedSale.fecha).toLocaleString()}</div>
                  <div><strong>Descuento aplicado:</strong> {selectedSale.porcentaje_descuento || 0}%</div>
                  <div><strong>Notas:</strong> {selectedSale.nota || 'N/A'}</div>
                </div>
              </Descriptions.Item>

              <Descriptions.Item label="Total">
                <div className="text-xl font-bold">
                  {selectedSale.costo_post_descuento} {selectedSale.moneda.nombre}
                </div>
              </Descriptions.Item>
            </Descriptions>
          )}
        </Modal>

        {/* Modal de Edición de Costo */}
        <Modal
          title={costEdits.length > 1
            ? `Editar costos de ${costEdits.length} productos`
            : `Editar costo - ${costEdits[0]?.label || 'Producto'}`}
          visible={isSuperAdmin && editModalVisible}
          onCancel={() => !editLoading && setEditModalVisible(false)}
          footer={[
            <Button key="cancel" onClick={() => setEditModalVisible(false)}>
              Cancelar
            </Button>,
            <Button 
              key="save" 
              type="primary" 
              onClick={handleSaveCosto}
              loading={editLoading}
              className="bg-green-600 hover:bg-green-700 border-none"
            >
              Guardar costos
            </Button>,
          ]}
          className="rounded-2xl"
        >
          {editError && (
            <Alert 
              message="Error" 
              description={editError} 
              type="error" 
              showIcon 
              className="mb-4 rounded-lg"
            />
          )}
          
          <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-1">
            {costEdits.map(group => (
              <div key={group.key} className="rounded-lg border border-gray-200 bg-gray-50 p-4">
                <label className="mb-1 block font-medium text-gray-900">
                  {group.label}
                </label>
                <p className="mb-3 text-sm text-gray-600">
                  Se aplicará a {group.historial_ids.length} {group.historial_ids.length === 1 ? 'venta' : 'ventas'} de este producto.
                </p>
                {group.costos_distintos && (
                  <Alert
                    type="info"
                    showIcon
                    className="mb-3"
                    message="Estas ventas tienen costos distintos. El valor nuevo los unificará."
                  />
                )}
                <Input
                  aria-label={`Nuevo costo para ${group.label}`}
                  type="number"
                  min="0"
                  step="0.01"
                  value={group.costo}
                  onChange={event => setCostEdits(current => current.map(item =>
                    item.key === group.key ? { ...item, costo: event.target.value } : item))}
                  placeholder="Ingrese el costo"
                  className="w-full"
                />
              </div>
            ))}
          </div>
        </Modal>

        <Modal
          title={`Gestionar Devolución - Venta #${currentReturnSale?.id || ''}`}
          visible={returnModalVisible}
          onCancel={closeReturnModal}
          footer={[
            <Button key="cancel-return" onClick={closeReturnModal}>
              Cancelar
            </Button>,
            <Button
              key="confirm-return"
              type="primary"
              danger
              loading={returnLoading}
              onClick={handleConfirmReturn}
            >
              Confirmar Devolución
            </Button>,
          ]}
        >
          {returnError && (
            <Alert
              message="Error"
              description={returnError}
              type="error"
              showIcon
              className="mb-4 rounded-lg"
            />
          )}
          <div className="space-y-3">
            <div className="text-sm text-gray-700">
              <strong>Producto:</strong>{' '}
              {currentReturnSale?.producto?.nombre || currentReturnSale?.variacion?.item_info?.nombre || 'N/A'}
            </div>
            {currentReturnSale?.variacion?.modelo && (
              <div className="text-sm text-gray-700">
                <strong>Variación:</strong> {currentReturnSale.variacion.modelo}
              </div>
            )}
            <Input.TextArea
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
              placeholder="Escriba el motivo de la devolución"
              rows={4}
              maxLength={500}
              showCount
            />
          </div>
        </Modal>
      </div>
    </div>
  );
};

export default RecordSalesPage;
