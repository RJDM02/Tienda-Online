import { useState, lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Navbar from './components/Navbar';

import LoginModal from './components/LoginModal';
import PrivateRoute from './components/PrivateRoute'; 

import { CartProvider } from './context/CartContext';

import './App.css';

const HomePage = lazy(() => import('./pages/HomePage'));
const ShopPage = lazy(() => import('./pages/ShopPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const CreateCategoryPage = lazy(() => import('./pages/CreateCategoryPage'));
const CreateSubcategoryPage = lazy(() => import('./pages/CreateSubcategoryPage'));
const AdminCategoriesPage = lazy(() => import('./pages/AdminCategoriesPage'));
const AdminSubcategoriesPage = lazy(() => import('./pages/AdminSubcategoryPage'));
const CreateWorkerPage = lazy(() => import('./pages/CreateWorkerPage'));
const AdminWorkerPage = lazy(() => import('./pages/AdminWorkerPage'));
const AdminClientPage = lazy(() => import('./pages/AdminClientPage'));
const CreateItemPage = lazy(() => import('./pages/CreateItemPage'));
const AdminItemPage = lazy(() => import('./pages/AdminItemPage'));
const AdminItemImagesPage = lazy(() => import('./pages/AdminItemImagesPage'));
const AdminVariacionPage = lazy(() => import('./pages/AdminVariacionPage'));
const CreateVariacionPage = lazy(() => import('./pages/CreateVariacionPage'));
const AdminDivisaPage = lazy(() => import('./pages/AdminDivisaPage'));
const AdminDeliveryPage = lazy(() => import('./pages/AdminDeliveryPage'));
const ProductView = lazy(() => import('./pages/ProductView'));
const AdminGiftPage = lazy(() => import('./pages/AdminGiftPage'));
const AdminWarrantyPage = lazy(() => import('./pages/AdminWarrantyPage'));
const AdminCouponPage = lazy(() => import('./pages/AdminCouponPage'));
const CreateSalesPage = lazy(() => import('./pages/CreateSalesPage'));
const AdminSalesPage = lazy(() => import('./pages/AdminSalesPage'));
const RecordSalesPage = lazy(() => import('./pages/RecordSalesPage'));
const MessengerListPage = lazy(() => import('./pages/MessengerListPage'));
const SalesManagerPage = lazy(() => import('./pages/SalesManagerPage'));
const DataClientePage = lazy(() => import('./pages/DataClientePage'));
const AdminConditionPage = lazy(() => import('./pages/AdminConditionPage'));
const AccountingManagerPage = lazy(() => import('./pages/AccountingManagerPage'));
const AccountingAdminPage = lazy(() => import('./pages/AccountingAdminPage'));
const RecordsSalesManagerPage = lazy(() => import('./pages/RecordsSalesManagerPage'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'));
const StatisticsPage = lazy(() => import('./pages/StatisticsPage'));
const ProductInventoryAgingPage = lazy(() => import('./pages/ProductInventoryAgingPage'));
const AdminHomePage = lazy(() => import('./pages/AdminHomePage'));
const AdminReturnsPage = lazy(() => import('./pages/AdminReturnsPage'));
const AccountingAdminPageManager = lazy(() => import('./pages/AccountingAdminPageManager'));
const CreateSalesPageAdmin = lazy(() => import('./pages/CreateSalesPageAdmin'));
const CreateSalesPageManager = lazy(() => import('./pages/CreateSalesPageManager'));
const AccountingClientReferidosPage = lazy(() => import('./pages/AccountingClientReferidosPage'));
const InfoManagerPage = lazy(() => import('./pages/InfoManagerPage'));
const RemesaCreatePage = lazy(() => import('./pages/RemesaCreatePage'));
const RemesaHistoryPage = lazy(() => import('./pages/RemesaHistoryPage'));
const RemesaFundsPage = lazy(() => import('./pages/RemesaFundsPage'));
const RemesaManagePage = lazy(() => import('./pages/RemesaManagePage'));
const RemesaAccountingPage = lazy(() => import('./pages/RemesaAccountingPage'));
const RemesaClientCreatePage = lazy(() => import('./pages/RemesaClientCreatePage'));
const AdminPointOfSalePage = lazy(() => import('./pages/AdminPointOfSalePage'));
const PointOfSaleWorkspace = lazy(() => import('./pages/PointOfSaleWorkspace'));

function App() {
  const [showLogin, setShowLogin] = useState(false);

  return (
    <Router>
      <CartProvider>
        <div className="App">
          <Navbar onShowLogin={() => setShowLogin(true)} />
          
          <Suspense fallback={<div role="status" aria-live="polite" className="p-6 text-center">Cargando página...</div>}>
          <Routes>
            <Route path="/mi-punto-venta" element={
              <PrivateRoute allowedRoles={['Super_Administrador', 'Administrador', 'Encargado de Punto de Venta']}>
                <PointOfSaleWorkspace />
              </PrivateRoute>
            } />
            <Route path="/" element={<HomePage onShowLogin={() => setShowLogin(true)} />} />
            <Route path="/shop" element={<ShopPage />} />
            <Route path="/registro" element={<RegisterPage onShowLogin={() => setShowLogin(true)} />} />
            <Route path="/product/:id" element={<ProductView onShowLogin={() => setShowLogin(true)}/>} />
            <Route path="/crear-venta" element={<CreateSalesPage />} />
            <Route path="/datos-cliente" element={<DataClientePage />} />
            <Route 
              path="/crear-categoria" 
              element={
                <PrivateRoute allowedRoles={['Super_Administrador', 'Administrador']}>
                  <CreateCategoryPage />
                </PrivateRoute>
              } 
            />
            
            <Route 
              path="/crear-subcategoria" 
              element={
                <PrivateRoute allowedRoles={['Super_Administrador', 'Administrador']}>
                  <CreateSubcategoryPage />
                </PrivateRoute>
              } 
            />
          
            <Route 
              path="/admin-categoria" 
              element={
                <PrivateRoute allowedRoles={['Super_Administrador', 'Administrador']}>
                  <AdminCategoriesPage />
                </PrivateRoute>
              } 
            />
            
            <Route 
              path="/admin-subcategoria" 
              element={
                <PrivateRoute allowedRoles={['Super_Administrador', 'Administrador']}>
                  <AdminSubcategoriesPage />
                </PrivateRoute>
              } 
            />
            
            <Route 
              path="/crear-trabajador" 
              element={
                <PrivateRoute allowedRoles={['Super_Administrador', 'Administrador']}>
                  <CreateWorkerPage />
                </PrivateRoute>
              } 
            />
            
            <Route 
              path="/admin-trabajador" 
              element={
                <PrivateRoute allowedRoles={['Super_Administrador', 'Administrador']}> 
                  <AdminWorkerPage/>
                </PrivateRoute>
              } 
            />
            
            <Route 
              path="/admin-cliente" 
              element={
                <PrivateRoute allowedRoles={['Super_Administrador', 'Administrador']}> 
                  <AdminClientPage/>
                </PrivateRoute>
              } 
            />
            
            <Route 
              path="/crear-item" 
              element={
                <PrivateRoute allowedRoles={['Super_Administrador', 'Administrador']}> 
                  <CreateItemPage/>
                </PrivateRoute>
              } 
            />
            
            <Route 
              path="/admin-item" 
              element={
                <PrivateRoute allowedRoles={['Super_Administrador', 'Administrador']}> 
                  <AdminItemPage/>
                </PrivateRoute>
              } 
            />
            
            <Route 
              path="/admin-item-images/:id" 
              element={
                <PrivateRoute allowedRoles={['Super_Administrador', 'Administrador']}> 
                  <AdminItemImagesPage/>
                </PrivateRoute>
              } 
            />
            
            <Route 
              path="/admin-variacion/:itemId" 
              element={
                <PrivateRoute allowedRoles={['Super_Administrador', 'Administrador']}> 
                  <AdminVariacionPage/>
                </PrivateRoute>
              } 
            />
            
            <Route 
              path="/crear-variacion/:itemId" 
              element={
                <PrivateRoute allowedRoles={['Super_Administrador', 'Administrador']}> 
                  <CreateVariacionPage/>
                </PrivateRoute>
              } 
            />
            
            <Route 
              path="/admin-divisas" 
              element={
                <PrivateRoute allowedRoles={['Super_Administrador', 'Administrador']}> 
                  <AdminDivisaPage/>
                </PrivateRoute>
              } 
            />
            
            <Route 
              path="/admin-domicilios" 
              element={
                <PrivateRoute allowedRoles={['Super_Administrador', 'Administrador']}> 
                  <AdminDeliveryPage/>
                </PrivateRoute>
              } 
            />
            
            <Route 
              path="/admin-regalos" 
              element={
                <PrivateRoute allowedRoles={['Super_Administrador', 'Administrador']}> 
                  <AdminGiftPage/>
                </PrivateRoute>
              } 
            />

            <Route 
              path="/admin-condicion" 
              element={
                <PrivateRoute allowedRoles={['Super_Administrador', 'Administrador']}> 
                  <AdminConditionPage/>
                </PrivateRoute>
              } 
            />
            
            <Route 
              path="/admin-garantias" 
              element={
                <PrivateRoute allowedRoles={['Super_Administrador', 'Administrador']}> 
                  <AdminWarrantyPage/>
                </PrivateRoute>
              } 

            />
            <Route
              path="/admin-cupones"
              element={
                <PrivateRoute allowedRoles={['Super_Administrador', 'Administrador']}>
                  <AdminCouponPage/>
                </PrivateRoute>
              }
            />
            <Route
              path="/admin-punto-venta"
              element={
                <PrivateRoute allowedRoles={['Super_Administrador', 'Administrador']}>
                  <AdminPointOfSalePage/>
                </PrivateRoute>
              }
            />
            <Route 
              path="/admin-ventas" 
              element={
                <PrivateRoute allowedRoles={['Super_Administrador', 'Administrador']}> 
                  <AdminSalesPage/>
                </PrivateRoute>
              } 
            />
            <Route 
              path="/admin-contabilidad-gestor" 
              element={
                <PrivateRoute allowedRoles={['Super_Administrador', 'Administrador']}> 
                  <AccountingManagerPage/>
                </PrivateRoute>
              } 
            />
            <Route 
              path="/admin-contabilidad-cliente" 
              element={
                <PrivateRoute allowedRoles={['Super_Administrador', 'Administrador']}> 
                  <AccountingClientReferidosPage/>
                </PrivateRoute>
              } 
            />
            <Route 
              path="/admin-contabilidad-general-admin" 
              element={
                <PrivateRoute allowedRoles={['Super_Administrador', 'Administrador']}> 
                  <AccountingAdminPageManager/>
                </PrivateRoute>
              } 
            />
            <Route 
              path="/create-venta-admin" 
              element={
                <PrivateRoute allowedRoles={['Super_Administrador', 'Administrador']}> 
                  <CreateSalesPageAdmin/>
                </PrivateRoute>
              } 
            />
            <Route 
              path="/admin-contabilidad-general" 
              element={
                <PrivateRoute allowedRoles={['Super_Administrador']}> 
                  <AccountingAdminPage/>
                </PrivateRoute>
              } 
            />
            <Route 
              path="/admin-homepage" 
              element={
                <PrivateRoute allowedRoles={['Super_Administrador']}> 
                  <AdminHomePage/>
                </PrivateRoute>
              } 
            />
            <Route 
              path="/admin-devoluciones" 
              element={
                <PrivateRoute allowedRoles={['Super_Administrador']}> 
                  <AdminReturnsPage/>
                </PrivateRoute>
              } 
            />
            <Route 
              path="/record-ventas" 
              element={
                <PrivateRoute allowedRoles={['Super_Administrador', 'Administrador']}> 
                  <RecordSalesPage/>
                </PrivateRoute>
              } 
            />
            <Route 
              path="/statistics" 
              element={
                <PrivateRoute allowedRoles={['Super_Administrador', 'Administrador']}> 
                  <StatisticsPage/>
                </PrivateRoute>
              } 
            />
            <Route
              path="/analytics-antiguedad-productos"
              element={
                <PrivateRoute allowedRoles={['Super_Administrador', 'Administrador']}>
                  <ProductInventoryAgingPage />
                </PrivateRoute>
              }
            />
            <Route 
              path="/record-ventas-manager" 
              element={
                <PrivateRoute allowedRoles={['Super_Administrador', 'Administrador','Gestor de Venta']}> 
                  <RecordsSalesManagerPage/>
                </PrivateRoute>
              } 
            />
             <Route
             path="/notificaciones"
              element={
                <PrivateRoute allowedRoles={['Super_Administrador', 'Administrador','Administrador_Remesas','Gestor de Venta','Mensajero','Encargado de Punto de Venta']}>
                  <NotificationsPage/>
                </PrivateRoute>
              }
            />
            <Route 
              path="/mensajeria-lista" 
              element={
                <PrivateRoute allowedRoles={['Mensajero']}> 
                  <MessengerListPage/>
                </PrivateRoute>
              } 
            />
            <Route
              path="/admin-ventas-gestor"
              element={
                <PrivateRoute allowedRoles={['Gestor de Venta', 'Encargado de Punto de Venta']}>
                  <SalesManagerPage/>
                </PrivateRoute>
              }
            />
            <Route
              path="/info-gestor"
              element={
                <PrivateRoute allowedRoles={['Gestor de Venta']}>
                  <InfoManagerPage/>
                </PrivateRoute>
              }
            />
            <Route
              path="/crear-venta-manager"
              element={
                <PrivateRoute allowedRoles={['Gestor de Venta', 'Encargado de Punto de Venta']}>
                  <CreateSalesPageManager/>
                </PrivateRoute>
              }
            />
            <Route
              path="/remesa-crear"
              element={
                <PrivateRoute allowedRoles={['Super_Administrador', 'Administrador', 'Administrador_Remesas', 'Gestor de Venta']}>
                  <RemesaCreatePage />
                </PrivateRoute>
              }
            />
            <Route
              path="/remesa-gestionar"
              element={
                <PrivateRoute allowedRoles={['Super_Administrador', 'Administrador_Remesas']}>
                  <RemesaManagePage />
                </PrivateRoute>
              }
            />
            <Route
              path="/remesa-historial"
              element={
                <PrivateRoute allowedRoles={['Super_Administrador', 'Administrador_Remesas', 'Gestor de Venta', 'Cliente_Remesas']}>
                  <RemesaHistoryPage />
                </PrivateRoute>
              }
            />
            <Route
              path="/remesa-fondos"
              element={
                <PrivateRoute allowedRoles={['Super_Administrador', 'Administrador']}>
                  <RemesaFundsPage />
                </PrivateRoute>
              }
            />
            <Route
              path="/remesa-crear-cliente"
              element={
                <PrivateRoute allowedRoles={['Super_Administrador', 'Administrador_Remesas', 'Gestor de Venta']}>
                  <RemesaClientCreatePage />
                </PrivateRoute>
              }
            />
            <Route
              path="/remesa-contabilidad"
              element={
                <PrivateRoute allowedRoles={['Super_Administrador', 'Administrador', 'Administrador_Remesas', 'Gestor de Venta']}>
                  <RemesaAccountingPage />
                </PrivateRoute>
              }
            />
          </Routes>
          </Suspense>
          
          <LoginModal 
            open={showLogin} 
            onClose={() => setShowLogin(false)} 
          />
        </div>
      </CartProvider>
    </Router>
  );
}

export default App;
