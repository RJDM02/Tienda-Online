import OrderPackages from '../components/OrderPackages';
import { useState, useEffect } from 'react';
import { Button, message, Modal, Descriptions, Form, Input, Select, DatePicker, Card, Row, Col } from 'antd';
import axios from '../auth/apiClient';
import moment from 'moment';
import OrderSoldAlert from '../components/OrderSoldAlert';
import { API_URL } from '../config/apiConfig';
import { useStockSourceSelection } from '../components/StockSourceSelection';
const { Option } = Select;
const { RangePicker } = DatePicker;

const AdminSalesPage = () => {
  const { chooseStockSources, stockSourceModal } = useStockSourceSelection();
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [detailModalVisible, setDetailModalVisible] = useState(false);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [saleDetails, setSaleDetails] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [couriers, setCouriers] = useState([]);

  const [form] = Form.useForm();
  const [filterForm] = Form.useForm();
  const [editingSaleId, setEditingSaleId] = useState(null);
  const [editLoading, setEditLoading] = useState(false);
  const [domicilios, setDomicilios] = useState([]);
  const [filters, setFilters] = useState({});
  const [months, setMonths] = useState([]);
  const [selectedSaleIds, setSelectedSaleIds] = useState([]);
  const [bulkLoading, setBulkLoading] = useState(false);

  useEffect(() => {
    // Generar meses para el filtro
    const monthsList = Array.from({ length: 12 }, (_, i) => ({
      value: i + 1,
      label: moment().month(i).format('MMMM')
    }));
    setMonths(monthsList);
    
    fetchSales();
    fetchCouriers();

    fetchDomicilios();
  }, []);

  const fetchSales = async () => {
    try {
      const token = localStorage.getItem('authToken');
      const response = await axios.get(`${API_URL}/listar_venta/`, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });

      const sortedSales = response.data.sort((a, b) => {
        return new Date(b.horario_deseado_entrega) - new Date(a.horario_deseado_entrega);
      });
      
      setSales(sortedSales);
      setLoading(false);
    } catch (error) {
      message.error('Error al cargar las ventas');
      setLoading(false);
    }
  };

  const fetchCouriers = async () => {
    try {
      const token = localStorage.getItem('authToken');
      const response = await axios.get(`${API_URL}/listar_mensajero/`, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });
      setCouriers(response.data);
    } catch (error) {
      message.error('Error al cargar los mensajeros');
    }
  };



  const fetchDomicilios = async () => {
    try {
      const token = localStorage.getItem('authToken');
      const response = await axios.get(`${API_URL}/listar_domicilio/`, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });
      setDomicilios(response.data);
    } catch (error) {
      message.error('Error al cargar los domicilios');
    }
  };

  const fetchSaleDetails = async (saleId) => {
    try {
      setDetailLoading(true);
      const token = localStorage.getItem('authToken');
      const response = await axios.get(`${API_URL}/listar_detalle_venta/${saleId}/`, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });
      setSaleDetails(response.data);
      setDetailModalVisible(true);
      setDetailLoading(false);
    } catch (error) {
      message.error('Error al cargar los detalles de la venta');
      setDetailLoading(false);
    }
  };

  const handleEdit = async (saleId) => {
    try {
      setEditLoading(true);
      const token = localStorage.getItem('authToken');
      const response = await axios.get(`${API_URL}/listar_detalle_venta/${saleId}/`, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });
      
      form.setFieldsValue({
        domicilio_id: response.data.domicilio?.id,
        mensajero_id: response.data.mensajero?.id,
        // Parseamos conservando la zona para no perder la hora real que vino del backend
        horario_deseado_entrega: moment.parseZone(response.data.horario_deseado_entrega),
        estado: response.data.estado || 'Pendiente',
        descuento: response.data.porcentaje_descuento || 0,
        vuelto: response.data.vuelto || 0
      });
      
      setEditingSaleId(saleId);
      setEditModalVisible(true);
      setEditLoading(false);
    } catch (error) {
      message.error('Error al cargar los datos para editar');
      setEditLoading(false);
    }
  };

  const handleUpdateSale = async () => {
    try {
      const values = await form.validateFields();
      setEditLoading(true);
      if (values.estado === 'procesado') {
        const sources = await chooseStockSources([editingSaleId]);
        if (!sources) { setEditLoading(false); return; }
        values.punto_venta_origen_id = sources[editingSaleId];
      }
      const token = localStorage.getItem('authToken');
      
      // Enviar hora local para evitar corrimientos UTC en produccion.
      const horarioISO = values.horario_deseado_entrega 
        ? values.horario_deseado_entrega.format('YYYY-MM-DDTHH:mm:ss') 
        : null;
      
      await axios.patch(`${API_URL}/editar_venta/${editingSaleId}/`, {
        ...values,
        horario_deseado_entrega: horarioISO
      }, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });
      
      const currentSale = sales.find(sale => sale.id === editingSaleId);
      if (values.estado === 'procesado' && currentSale && !currentSale.pedido_id) {
        await OrderSoldAlert.sendOrderNotification({ ...currentSale, saleId: editingSaleId, estado: 'procesado' });
      }
      message.success('Venta actualizada correctamente');
      setEditModalVisible(false);
      setSelectedSaleIds([]);
      fetchSales();
      setEditLoading(false);
    } catch (error) {
      message.error(error.response?.data ? JSON.stringify(error.response.data) : 'Error al actualizar la venta');
      setEditLoading(false);
    }
  }; 

  const handleDetails = (saleId) => {
    fetchSaleDetails(saleId);
  };

  const notifyLegacyProcessed = async (saleId) => {
    const sale = sales.find(item => item.id === saleId);
    if (sale && !sale.pedido_id) {
      await OrderSoldAlert.sendOrderNotification({ ...sale, saleId, estado: 'procesado' });
    }
  };

  const handleBulkUpdate = async (estado) => {
    if (!selectedSaleIds.length) {
      message.warning('Seleccione al menos una venta');
      return;
    }

    try {
      setBulkLoading(true);
      let sources;
      if (estado === 'procesado') {
        sources = await chooseStockSources(selectedSaleIds);
        if (!sources) return;
      }
      const token = localStorage.getItem('authToken');
      const response = await axios.patch(`${API_URL}/editar_ventas_masivo/`, {
        venta_ids: selectedSaleIds,
        estado,
        ...(sources ? { origenes: sources } : {})
      }, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });

      const errores = response.data?.errores || [];
      if (errores.length) {
        message.warning(`Se actualizaron algunas ventas, pero ${errores.length} fallaron`);
      } else {
        message.success('Ventas actualizadas correctamente');
      }

      setSelectedSaleIds([]);

      fetchSales();
    } catch (error) {
      message.error(error.response?.data ? JSON.stringify(error.response.data) : 'Error al actualizar ventas seleccionadas');
    } finally {
      setBulkLoading(false);
    }
  };

  const handleCloseDetailModal = () => {
    setDetailModalVisible(false);
    setSaleDetails(null);
  };

  const handleCloseEditModal = () => {
    setEditModalVisible(false);
    form.resetFields();
  };

  const handleFilter = (values) => {
    const { fecha, ...fields } = values;
    setFilters({ ...fields, desde: fecha?.[0]?.format('YYYY-MM-DD'), hasta: fecha?.[1]?.format('YYYY-MM-DD') });
    setSelectedSaleIds([]);
  };

  const resetFilters = () => {
    filterForm.resetFields();
    setFilters({});
    setSelectedSaleIds([]);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-orange-50 to-amber-50 p-6">
      {stockSourceModal}
      <div className="max-w-full mx-auto">
        {/* Header */}
        <div className="bg-white rounded-2xl shadow-lg p-8 mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Listado de Ventas</h1>
          <p className="text-gray-600">Gestiona todas las ventas del sistema</p>
        </div>

        {/* Filtros */}
        <Card className="mb-6 rounded-2xl shadow-lg">
          <Form form={filterForm} onFinish={handleFilter} layout="vertical">
            <Form.Item name="buscar" label="Buscar venta">
              <Input placeholder="Cliente, teléfono o producto" allowClear />
            </Form.Item>
            <Row gutter={16}>
              <Col xs={24} sm={12} md={6} lg={4}>
                <Form.Item name="cliente" label="Cliente">
                  <Input placeholder="Nombre o usuario" className="rounded-xl" />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12} md={6} lg={4}>
                <Form.Item name="telefono_cliente" label="Teléfono Cliente">
                  <Input placeholder="Número de teléfono" className="rounded-xl" />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12} md={6} lg={4}>
                <Form.Item name="gestor" label="Gestor">
                  <Input placeholder="Nombre o usuario" className="rounded-xl" />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12} md={6} lg={4}>
                <Form.Item name="telefono_gestor" label="Teléfono Gestor">
                  <Input placeholder="Número de teléfono" className="rounded-xl" />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12} md={6} lg={4}>
                <Form.Item name="domicilio" label="Domicilio">
                  <Input placeholder="Ubicación" className="rounded-xl" />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12} md={6} lg={4}>
                <Form.Item name="moneda" label="Moneda">
                  <Input placeholder="Nombre de moneda" className="rounded-xl" />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12} md={6} lg={4}>
                <Form.Item name="mes" label="Mes">
                  <Select placeholder="Seleccione mes" className="rounded-xl">
                    {months.map(month => (
                      <Option key={month.value} value={month.value}>{month.label}</Option>
                    ))}
                  </Select>
                </Form.Item>
              </Col>
              <Col xs={24} sm={12} md={6} lg={4}>
                <Form.Item name="fecha" label="Rango de fechas">
                  <RangePicker 
                    className="rounded-xl w-full"
                    format="YYYY-MM-DD"  
                  />
                </Form.Item>
              </Col>
            </Row>
            <Row justify="end" gutter={16}>
              <Col>
                <Button 
                  type="default" 
                  onClick={resetFilters}
                  className="rounded-xl border-gray-300"
                >
                  Limpiar
                </Button>
              </Col>
              <Col>
                <Button 
                  type="primary" 
                  htmlType="submit"
                  className="rounded-xl bg-black hover:bg-gray-800 border-none"
                >
                  Filtrar
                </Button>
              </Col>
            </Row>
          </Form>
        </Card>

        {/* Tabla */}
        <div className="bg-white rounded-2xl shadow-lg overflow-hidden">
          <div className="flex flex-wrap items-center gap-3 p-4 border-b border-gray-100">
            <span className="text-sm text-gray-600">
              {selectedSaleIds.length} seleccionadas
            </span>
            <Button
              type="primary"
              loading={bulkLoading}
              disabled={!selectedSaleIds.length}
              onClick={() => handleBulkUpdate('procesado')}
              className="rounded-xl bg-black hover:bg-gray-800 border-none"
            >
              Aceptar seleccionadas
            </Button>
            <Button
              danger
              loading={bulkLoading}
              disabled={!selectedSaleIds.length}
              onClick={() => handleBulkUpdate('cancelado')}
              className="rounded-xl"
            >
              Cancelar seleccionadas
            </Button>
          </div>
          <OrderPackages scope="pendientes" unified filters={filters} revision={sales} onChanged={fetchSales}
            onEdit={handleEdit} onDetails={handleDetails} couriers={couriers} deliveries={domicilios}
            selectedSaleIds={selectedSaleIds} onSelectSales={setSelectedSaleIds} externalLoading={loading}
            onLegacyProcessed={notifyLegacyProcessed} />
        </div>

        {/* Modal de Detalles */}
        <Modal
          title={`Detalles de Venta #${saleDetails?.id || ''}`}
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
          {detailLoading ? (
            <div className="flex justify-center items-center h-32">
              <div className="w-8 h-8 border-4 border-orange-500 border-t-transparent rounded-full animate-spin"></div>
            </div>
          ) : saleDetails ? (
            <Descriptions bordered column={1} className="rounded-lg">
              <Descriptions.Item label="Punto de Referencia">
                {saleDetails.punto_referencia || 'N/A'}
              </Descriptions.Item>
              <Descriptions.Item label="Nota">
                {saleDetails.nota || 'N/A'}
              </Descriptions.Item>
              <Descriptions.Item label="Porcentaje de Descuento">
                {saleDetails.porcentaje_descuento}%
              </Descriptions.Item>
              
              <Descriptions.Item label="Producto">
                {saleDetails.producto ? (
                  <div>
                    <div><strong>Nombre:</strong> {saleDetails.producto.nombre}</div>
                    <div><strong>Precio:</strong> {saleDetails.producto.precio_post_descuento} {saleDetails.moneda.nombre}</div>
                    <div><strong>Descripción:</strong> {saleDetails.producto.descripcion}</div>
                  </div>
                ) : saleDetails.variacion ? (
                  <div>
                    <div><strong>Nombre:</strong> {saleDetails.variacion.item_info.nombre}</div>
                    <div><strong>Color:</strong> {saleDetails.variacion.color}</div>
                    <div><strong>Modelo:</strong> {saleDetails.variacion.modelo}</div>
                    <div><strong>Precio:</strong> {saleDetails.variacion.precio_post_descuento} {saleDetails.moneda.nombre}</div>
                  </div>
                ) : 'N/A'}
              </Descriptions.Item>

              <Descriptions.Item label="Información del Cliente">
                {saleDetails.cliente ? (
                  <div>
                    <div><strong>Usuario:</strong> {saleDetails.cliente.username}</div>
                    <div><strong>Teléfono:</strong> {saleDetails.cliente.telefono}</div>
                    <div><strong>Correo:</strong> {saleDetails.cliente.correo}</div>
                  </div>
                ) : (
                  <div>
                    <div><strong>Nombre:</strong> {saleDetails.nombre_cliente || 'N/A'}</div>
                    <div><strong>Teléfono:</strong> {saleDetails.telefono_cliente || 'N/A'}</div>
                  </div>
                )}
              </Descriptions.Item>

              {/* Mostrar información del cliente referido en el modal de detalles */}
              {saleDetails.detalle_cliente_referido && (
                <Descriptions.Item label="Cliente Referido">
                  <div style={{ padding: '8px', backgroundColor: '#f0f9ff', borderRadius: '6px' }}>
                    <div><strong>Usuario:</strong> {saleDetails.detalle_cliente_referido.username}</div>
                    <div><strong>Teléfono:</strong> {saleDetails.detalle_cliente_referido.telefono}</div>
                  </div>
                </Descriptions.Item>
              )}

              {saleDetails.gestor && (
                <Descriptions.Item label="Gestor">
                  <div>
                    <div><strong>Nombre:</strong> {saleDetails.gestor.nombre}</div>
                    <div><strong>Usuario:</strong> {saleDetails.gestor.username}</div>
                    <div><strong>Teléfono:</strong> {saleDetails.gestor.telefono}</div>
                    <div><strong>Garantía:</strong> {saleDetails.gestor.detalle_garantia_gestor ? saleDetails.gestor.detalle_garantia_gestor.nombre : "sin garantía de gestor"}</div>
                  </div>
                </Descriptions.Item>
              )}

              {saleDetails.mensajero && (
                <Descriptions.Item label="Mensajero">
                  <div>
                    <div><strong>Nombre:</strong> {saleDetails.mensajero.nombre}</div>
                    <div><strong>Usuario:</strong> {saleDetails.mensajero.username}</div>
                    <div><strong>Teléfono:</strong> {saleDetails.mensajero.telefono}</div>
                  </div>
                </Descriptions.Item>
              )}

              <Descriptions.Item label="Información de Entrega">
                <div>
                  <div><strong>Ubicación:</strong> {saleDetails.domicilio.ubicacion}</div>
                  <div><strong>Precio domicilio:</strong> {saleDetails.domicilio.precio}</div>
                  <div><strong>Horario deseado:</strong> {new Date(saleDetails.horario_deseado_entrega).toLocaleString()}</div>
                </div>
              </Descriptions.Item>

              <Descriptions.Item label="Vuelto para mensajero">
                {Number(saleDetails.vuelto || 0).toFixed(2)} {saleDetails.moneda?.nombre}
              </Descriptions.Item>

              <Descriptions.Item label="Total">
                <strong>{saleDetails.costo_post_descuento} {saleDetails.moneda.nombre}</strong>
              </Descriptions.Item>
            </Descriptions>
          ) : (
            <p>No se encontraron detalles para esta venta</p>
          )}
        </Modal>

        {/* Modal de Edición */}
        <Modal
          title={`Modificar Venta #${editingSaleId || ''}`}
          visible={editModalVisible}
          onCancel={handleCloseEditModal}
          onOk={handleUpdateSale}
          confirmLoading={editLoading}
          width={600}
          bodyStyle={{ padding: '24px' }}
          className="rounded-2xl"
          okButtonProps={{
            className: "bg-black hover:bg-gray-800 text-white border-none shadow-md hover:shadow-lg transition-all duration-300"
          }}
          cancelButtonProps={{
            className: "border-gray-300 text-gray-700 hover:bg-gray-50 transition-all duration-300"
          }}
        >
          <Form form={form} layout="vertical">
            <Form.Item
              name="domicilio_id"
              label="Domicilio"
              rules={[{ required: true, message: 'Seleccione un domicilio' }]}
            >
              <Select 
                placeholder="Seleccione un domicilio"
                className="rounded-xl"
              >
                {domicilios.map(domicilio => (
                  <Option key={domicilio.id} value={domicilio.id}>
                    {domicilio.ubicacion} - {domicilio.precio} USD
                  </Option>
                ))}
              </Select>
            </Form.Item>

            <Form.Item
              name="mensajero_id"
              label="Mensajero"
            >
              <Select 
                placeholder="Seleccione un mensajero" 
                allowClear
                className="rounded-xl"
              >
                {couriers.map(courier => (
                  <Option key={courier.id} value={courier.id}>
                    {courier.nombre} ({courier.username}) - Tel: {courier.telefono}
                  </Option>
                ))}
              </Select>
            </Form.Item>

            <Form.Item
              name="horario_deseado_entrega"
              label="Horario deseado de entrega"
              rules={[{ required: true, message: 'Seleccione una fecha' }]}
            >
              <DatePicker 
                showTime 
                format="YYYY-MM-DD HH:mm:ss" 
                style={{ width: '100%' }}
                className="rounded-xl"
              />
            </Form.Item>

            <Form.Item
              name="estado"
              label="Estado"
              rules={[{ required: false, message: 'Seleccione un estado' }]}
            >
              <Select className="rounded-xl">
                <Option value="">Pendiente</Option>
                <Option value="procesado">Procesado</Option>
                <Option value="cancelado">Cancelado</Option>
              </Select>
            </Form.Item>

            <Form.Item
              name="descuento"
              label="Descuento (%)"
              rules={[
                { required: true, message: 'Ingrese el descuento' },
              ]}
            >
              <Input 
                type="number" 
                min={0} 
                className="rounded-xl"
              />
            </Form.Item>

            <Form.Item
              name="vuelto"
              label="Vuelto a entregar"
            >
              <Input
                type="number"
                min={0}
                step="0.01"
                className="rounded-xl"
              />
            </Form.Item>
          </Form>
        </Modal>
      </div>
    </div>
  );
};

export default AdminSalesPage;
