import { useState, useEffect, useCallback } from 'react';
import { Table, Button, message, Spin } from 'antd';
import { DeleteOutlined } from '@ant-design/icons';
import axios from '../auth/apiClient';
import dayjs from 'dayjs';
import StockNotifier from '../components/StockNotifier';

import { API_URL } from '../config/apiConfig';
const NotificationsPage = () => {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Obtener datos del usuario y token
  const userData = JSON.parse(localStorage.getItem('userData'));
  const token = localStorage.getItem('authToken');

  // Determinar el rol del usuario
  const isCourier = userData && (userData.rol === 'Mensajero');
  const isManager = userData && ['Gestor de Venta', 'Encargado de Punto de Venta'].includes(userData.rol);
  const isAdmin = userData && (userData.rol === 'Administrador');
  const isRemesasAdmin = userData && (userData.rol === 'Administrador_Remesas');
  const isSuperAdmin = userData && (userData.rol === 'Super_Administrador');

  // Obtener el endpoint correcto según el rol
  const getEndpoint = useCallback(() => {
    if (isSuperAdmin) return `${API_URL}/listar_notificaciones_super_administrador/`;
    if (isAdmin || isRemesasAdmin) return `${API_URL}/listar_notificaciones_administrador/`;
    if (isManager) return `${API_URL}/listar_notificaciones_gestor/`;
    if (isCourier) return `${API_URL}/listar_notificaciones_mensajero/`;
    return null;
  }, [isSuperAdmin, isAdmin, isRemesasAdmin, isManager, isCourier]);

  // Fetch notifications
  const fetchNotifications = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const endpoint = getEndpoint();
      if (!endpoint) {
        throw new Error('No se pudo determinar el endpoint para este usuario');
      }

      const response = await axios.get(endpoint, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
    
      const items = Array.isArray(response.data) ? response.data : [];
      setNotifications(items);
      // Verificar y enviar notificaciones de stock bajo
      items.forEach(notification => {
        if (notification.tipo === 'producto') {
          StockNotifier.sendLowStockNotification(notification);
        }
      });
      setLoading(false);
    } catch (err) {
      console.error('Error fetching notifications:', err);
      setError('Error al cargar las notificaciones');
      setLoading(false);
    }
  }, [getEndpoint, token]);

  // Delete notification
  const handleDeleteNotification = async (id) => {
    try {
      await axios.delete(`${API_URL}/eliminar_notificacion/${id}/`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      
      message.success('Notificación eliminada correctamente');
      // Refresh notifications after deletion
      fetchNotifications();
    } catch (err) {
      console.error('Error deleting notification:', err);
      message.error('Error al eliminar la notificación');
    }
  };

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  // Columns for the table
  const columns = [
    {
      title: 'ID',
      dataIndex: 'id',
      key: 'id',
      width: 80,
    },
    {
      title: 'Descripción',
      dataIndex: 'descripcion',
      key: 'descripcion',
      ellipsis: true,
    },
    {
      title: 'Tipo',
      dataIndex: 'tipo',
      key: 'tipo',
      width: 120,
      render: (tipo) => {
        const tipoMap = {
          'conteo': 'Conteo de inventario',
          'mensajeria': 'Mensajería',
          'producto': 'Producto',
          // Agrega más tipos si es necesario
        };
        return tipoMap[tipo] || tipo;
      },
    },
    {
      title: 'Fecha',
      dataIndex: 'fecha',
      key: 'fecha',
      width: 120,
      render: (fecha) => dayjs(fecha).format('DD/MM/YYYY'),
    },
    {
      title: 'Acción',
      key: 'action',
      width: 100,
      render: (_, record) => (
        <Button
          danger
          icon={<DeleteOutlined />}
          onClick={() => handleDeleteNotification(record.id)}
        />
      ),
    },
  ];

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '60vh' }}>
        <Spin size="large" />
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ padding: '20px', textAlign: 'center' }}>
        <h3>{error}</h3>
        <Button type="primary" onClick={fetchNotifications}>
          Reintentar
        </Button>
      </div>
    );
  }

  return (
    <div style={{ padding: '20px' }}>
      <h1>Notificaciones</h1>
      <Table
        columns={columns}
        dataSource={notifications}
        rowKey="id"
        pagination={{ pageSize: 10 }}
        scroll={{ x: true }}
      />
    </div>
  );
};

export default NotificationsPage;
