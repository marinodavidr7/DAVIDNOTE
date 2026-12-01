import React, { Suspense, lazy } from 'react';
import { store } from '../services/storeService';
import { notificationService } from '../services/notificationService';
import { Cliente, DatosColmado, Movimiento, Autorizado } from '../types';

import { LimitExceededModal } from './LimitExceededModal';
import { EditLimitModal } from './EditLimitModal';
import { EditPaymentDaysModal } from './EditPaymentDaysModal';
import { AuthorizedModal } from './AuthorizedModal';
import { DeleteAuthorizedModal } from './DeleteAuthorizedModal';
import { WhatsAppModal } from './WhatsAppModal';
import { ChangePinModal } from './ChangePinModal';
import { EditClientModal } from './EditClientModal';
import { DeleteClientModal } from './DeleteClientModal';

const ReceiptModal = lazy(() => import('./ReceiptModal').then(m => ({ default: m.ReceiptModal })));
const DeveloperMovementModal = lazy(() => import('./DeveloperMovementModal').then(m => ({ default: m.DeveloperMovementModal })));
const ApkGuideModal = lazy(() => import('./ApkGuideModal').then(m => ({ default: m.ApkGuideModal })));
const GoogleSheetsConfigModal = lazy(() => import('./GoogleSheetsConfigModal').then(m => ({ default: m.GoogleSheetsConfigModal })));
const SupabaseConfigModal = lazy(() => import('./SupabaseConfigModal').then(m => ({ default: m.SupabaseConfigModal })));
const ColmadoSettingsModal = lazy(() => import('./ColmadoSettingsModal').then(m => ({ default: m.ColmadoSettingsModal })));
const NotificationCenterModal = lazy(() => import('./NotificationCenterModal').then(m => ({ default: m.NotificationCenterModal })));
const ClientQrModal = lazy(() => import('./ClientQrModal').then(m => ({ default: m.ClientQrModal })));
const ClientNfcModal = lazy(() => import('./ClientNfcModal').then(m => ({ default: m.ClientNfcModal })));
const ProductsModal = lazy(() => import('./ProductsModal').then(m => ({ default: m.ProductsModal })));
const ReporteQuincenalEmailModal = lazy(() => import('./ReporteQuincenalEmailModal').then(m => ({ default: m.ReporteQuincenalEmailModal })));

export interface AdminModalsContainerProps {
  activeReceipt: Movimiento | null;
  setActiveReceipt: (m: Movimiento | null) => void;
  devMovementModal: any;
  setDevMovementModal: any;
  limitExceededData: any;
  setLimitExceededData: (d: any) => void;
  isApkGuideOpen: boolean;
  setIsApkGuideOpen: (val: boolean) => void;
  isSheetsConfigOpen: boolean;
  setIsSheetsConfigOpen: (val: boolean) => void;
  isSupabaseModalOpen: boolean;
  setIsSupabaseModalOpen: (val: boolean) => void;
  isColmadoSettingsOpen: boolean;
  setIsColmadoSettingsOpen: (val: boolean) => void;
  vistaTablaMovimientos: boolean;
  setVistaTablaMovimientos: (val: boolean) => void;
  datosColmado: DatosColmado;
  setDatosColmado: (d: DatosColmado) => void;
  isNotificationModalOpen: boolean;
  setIsNotificationModalOpen: (val: boolean) => void;
  currentView: string;
  setCurrentView: (v: any) => void;
  currentClient: any;
  setCurrentClient: any;
  adminClientes: any[];
  adminHistorial: Movimiento[];
  openClientDetail: (cli: any) => void;
  setAdminTab: (tab: any) => void;
  setClientTab: (tab: any) => void;
  isQuincenalEmailModalOpen: boolean;
  setIsQuincenalEmailModalOpen: (val: boolean) => void;
  quincenalEmailPeriod: 'actual' | 'anterior';
  onOpenQuincenalEmailModal: (period?: 'actual' | 'anterior') => void;
  editLimitModal: {
    isOpen: boolean;
    targetId: number;
    nombre: string;
    saldo: number;
    limite: number;
    esCliente: boolean;
  };
  setEditLimitModal: React.Dispatch<React.SetStateAction<{
    isOpen: boolean;
    targetId: number;
    nombre: string;
    saldo: number;
    limite: number;
    esCliente: boolean;
  }>>;
  editPaymentDaysModal: {
    isOpen: boolean;
    targetId: number;
    nombre: string;
    dias: string;
  };
  setEditPaymentDaysModal: React.Dispatch<React.SetStateAction<{
    isOpen: boolean;
    targetId: number;
    nombre: string;
    dias: string;
  }>>;
  authModal: any;
  setAuthModal: any;
  deleteAuthModal: {
    autorizado: Autorizado | null;
    targetClienteId: number;
    esCliente: boolean;
  };
  setDeleteAuthModal: React.Dispatch<React.SetStateAction<{
    autorizado: Autorizado | null;
    targetClienteId: number;
    esCliente: boolean;
  }>>;
  setClientAutorizados: (auts: Autorizado[]) => void;
  whatsAppModalCliente: any;
  setWhatsAppModalCliente: (c: any) => void;
  activeQrModalCliente: any;
  setActiveQrModalCliente: (c: any) => void;
  activeNfcModalCliente: any;
  setActiveNfcModalCliente: (c: any) => void;
  selectedClientDetail: any;
  setSelectedClientDetail: any;
  isProductsModalOpen: boolean;
  setIsProductsModalOpen: (val: boolean) => void;
  isChangePinModalOpen: boolean;
  setIsChangePinModalOpen: (val: boolean) => void;
  clientToEdit: any;
  setClientToEdit: (c: any) => void;
  handleEditarCliente: any;
  clientToDelete: any;
  setClientToDelete: (c: any) => void;
  handleEliminarCliente: any;
  showToast: (titulo: string, msj: string, tipo?: 'success' | 'error' | 'info' | 'warning') => void;
  vibrate: (ms?: number) => void;
  refreshAdminDashboard: () => Promise<void>;
  formatoMoneda: (monto: number) => string;
}

export const AdminModalsContainer: React.FC<AdminModalsContainerProps> = ({
  activeReceipt,
  setActiveReceipt,
  devMovementModal,
  setDevMovementModal,
  limitExceededData,
  setLimitExceededData,
  isApkGuideOpen,
  setIsApkGuideOpen,
  isSheetsConfigOpen,
  setIsSheetsConfigOpen,
  isSupabaseModalOpen,
  setIsSupabaseModalOpen,
  isColmadoSettingsOpen,
  setIsColmadoSettingsOpen,
  vistaTablaMovimientos,
  setVistaTablaMovimientos,
  datosColmado,
  setDatosColmado,
  isNotificationModalOpen,
  setIsNotificationModalOpen,
  currentView,
  setCurrentView,
  currentClient,
  setCurrentClient,
  adminClientes,
  adminHistorial,
  openClientDetail,
  setAdminTab,
  setClientTab,
  isQuincenalEmailModalOpen,
  setIsQuincenalEmailModalOpen,
  quincenalEmailPeriod,
  onOpenQuincenalEmailModal,
  editLimitModal,
  setEditLimitModal,
  editPaymentDaysModal,
  setEditPaymentDaysModal,
  authModal,
  setAuthModal,
  deleteAuthModal,
  setDeleteAuthModal,
  setClientAutorizados,
  whatsAppModalCliente,
  setWhatsAppModalCliente,
  activeQrModalCliente,
  setActiveQrModalCliente,
  activeNfcModalCliente,
  setActiveNfcModalCliente,
  selectedClientDetail,
  setSelectedClientDetail,
  isProductsModalOpen,
  setIsProductsModalOpen,
  isChangePinModalOpen,
  setIsChangePinModalOpen,
  clientToEdit,
  setClientToEdit,
  handleEditarCliente,
  clientToDelete,
  setClientToDelete,
  handleEliminarCliente,
  showToast,
  vibrate,
  refreshAdminDashboard,
  formatoMoneda
}) => {
  const isClientSession = currentView === 'client-dashboard' || currentView === 'client-login' || store.tienePortalActivo();

  return (
    <>
      <Suspense fallback={null}>
        {activeReceipt && (
          <ReceiptModal
            movimiento={activeReceipt}
            onClose={() => setActiveReceipt(null)}
            onOpenEdit={isClientSession ? undefined : (m) => {
              setActiveReceipt(null);
              setDevMovementModal({
                isOpen: true,
                mode: 'editar',
                movimiento: m,
                initialClienteId: m.idCliente
              });
            }}
          />
        )}
        {!isClientSession && store.canAdminManageRecords() && devMovementModal.isOpen && (
          <DeveloperMovementModal
            isOpen={devMovementModal.isOpen}
            mode={devMovementModal.mode}
            movimientoToEdit={devMovementModal.movimiento}
            initialClienteId={devMovementModal.initialClienteId}
            onClose={() => setDevMovementModal((prev: any) => ({ ...prev, isOpen: false }))}
            onSuccess={(msg) => {
              showToast(store.isDeveloperSession() ? 'Super Dev' : 'Gestión Administrativa', msg, 'success');
              refreshAdminDashboard();
            }}
          />
        )}

        {store.isDeveloperSession() && isApkGuideOpen && (
          <ApkGuideModal isOpen={true} onClose={() => setIsApkGuideOpen(false)} />
        )}
        {store.isDeveloperSession() && isSheetsConfigOpen && (
          <GoogleSheetsConfigModal
            isOpen={true}
            onClose={() => setIsSheetsConfigOpen(false)}
            onConfigChanged={refreshAdminDashboard}
          />
        )}
        {store.isDeveloperSession() && isSupabaseModalOpen && (
          <SupabaseConfigModal
            isOpen={true}
            onClose={() => setIsSupabaseModalOpen(false)}
            onSynced={refreshAdminDashboard}
          />
        )}
        {isColmadoSettingsOpen && (
          <ColmadoSettingsModal
            isOpen={true}
            onClose={() => setIsColmadoSettingsOpen(false)}
            vistaTablaMovimientos={vistaTablaMovimientos}
            onToggleVistaTabla={(val) => {
              setVistaTablaMovimientos(val);
              showToast('Vista de Movimientos', val ? 'Formato Hoja de Cálculo activado' : 'Formato Tarjetas activado', 'info');
            }}
            onSaved={updated => {
              setDatosColmado(updated);
              showToast('Datos del Colmado Guardados', updated.nombre, 'success');
            }}
            onOpenEmailReports={() => onOpenQuincenalEmailModal('actual')}
          />
        )}
        {isNotificationModalOpen && (
          <NotificationCenterModal
            isOpen={true}
            onClose={() => setIsNotificationModalOpen(false)}
            rol={currentView.startsWith('admin') ? 'admin' : 'cliente'}
            clienteId={currentClient?.id}
            onSelectNotification={(notif) => {
              setIsNotificationModalOpen(false);
              if (currentView.startsWith('admin')) {
                if (notif.clienteId) {
                  const target = adminClientes.find(c => c.id === notif.clienteId);
                  if (target) openClientDetail(target);
                }
              } else if (notif.tipo === 'consumo' || notif.tipo === 'abono') {
                setClientTab('movimientos');
              }
            }}
            onOpenSettings={() => {
              setIsNotificationModalOpen(false);
              if (currentView.startsWith('admin')) {
                setIsColmadoSettingsOpen(true);
              } else {
                setClientTab('perfil');
              }
            }}
          />
        )}
      </Suspense>

      <LimitExceededModal data={limitExceededData} onClose={() => setLimitExceededData(null)} />
      <EditLimitModal
        isOpen={editLimitModal.isOpen}
        nombreCliente={editLimitModal.nombre}
        saldoActual={editLimitModal.saldo}
        limiteActual={editLimitModal.limite}
        onClose={() => setEditLimitModal(prev => ({ ...prev, isOpen: false }))}
        onSave={async nuevo => {
          const res = await store.actualizarLimiteCliente(editLimitModal.targetId, nuevo, editLimitModal.esCliente);
          if (res.success) {
            showToast('Límite actualizado', `Nuevo límite: ${formatoMoneda(nuevo)}`, 'success');
            await refreshAdminDashboard();
            if (selectedClientDetail && selectedClientDetail.id === editLimitModal.targetId) {
              setSelectedClientDetail((prev: any) => prev ? ({ ...prev, limite: nuevo }) : null);
            }
            if (editLimitModal.esCliente && currentClient) {
              const updated = store.getDashboardAdmin();
              updated.then(d => {
                const cli = d.clientes.find(c => c.id === currentClient.id);
                if (cli) setCurrentClient(cli);
              });
            }
          } else {
            showToast('Error', res.message || 'No se pudo actualizar el límite', 'error');
          }
        }}
      />
      <EditPaymentDaysModal
        isOpen={editPaymentDaysModal.isOpen}
        nombreCliente={editPaymentDaysModal.nombre}
        diasActuales={editPaymentDaysModal.dias}
        onClose={() => setEditPaymentDaysModal(prev => ({ ...prev, isOpen: false }))}
        onSave={async dias => {
          await store.actualizarDiasPagoCliente(editPaymentDaysModal.targetId, dias);
          showToast('Días de pago guardados', `Días: ${dias}`, 'success');
          await refreshAdminDashboard();
        }}
      />
      <AuthorizedModal
        isOpen={authModal.isOpen}
        modo={authModal.modo}
        autorizado={authModal.autorizado}
        onClose={() => setAuthModal((prev: any) => ({ ...prev, isOpen: false }))}
        onSave={async (nombre, parentesco, telefono) => {
          if (authModal.modo === 'editar' && authModal.autorizado) {
            await store.editarAutorizado(authModal.autorizado.id, nombre, parentesco, authModal.esCliente, telefono);
            showToast('Autorizado actualizado', nombre, 'success');
          } else {
            await store.agregarAutorizadoCliente(authModal.targetClienteId, nombre, parentesco, authModal.esCliente, telefono);
            const cli = adminClientes.find(c => c.id === authModal.targetClienteId);
            notificationService.notifyNuevoAutorizado(
              cli?.nombre || 'Cliente',
              nombre,
              parentesco,
              authModal.targetClienteId
            ).catch(() => {});
            showToast('Autorizado agregado', nombre, 'success');
            if (currentView === 'admin-autorizado') {
              setCurrentView('admin-dashboard');
              setAdminTab('clientes');
            }
          }
          if (authModal.esCliente) {
            setClientAutorizados(store.getAutorizadosDeCliente(authModal.targetClienteId));
          }
          await refreshAdminDashboard();
        }}
      />
      <DeleteAuthorizedModal
        autorizado={deleteAuthModal.autorizado}
        onClose={() => setDeleteAuthModal({ autorizado: null, targetClienteId: 0, esCliente: false })}
        onConfirm={async () => {
          if (deleteAuthModal.autorizado) {
            await store.eliminarAutorizado(
              deleteAuthModal.autorizado.id,
              deleteAuthModal.targetClienteId,
              deleteAuthModal.esCliente
            );
            showToast('Eliminado', deleteAuthModal.autorizado.nombre, 'success');
            if (deleteAuthModal.esCliente) {
              setClientAutorizados(store.getAutorizadosDeCliente(deleteAuthModal.targetClienteId));
            }
            await refreshAdminDashboard();
          }
        }}
      />
      <WhatsAppModal
        isOpen={!!whatsAppModalCliente}
        cliente={whatsAppModalCliente}
        nombreColmado={datosColmado.nombre}
        onClose={() => setWhatsAppModalCliente(null)}
        showToast={showToast}
        onSent={(c) => {
          vibrate(20);
          store.registrarLog('Colmadero', 'Admin', 'Envío Recordatorio WhatsApp', `Cliente: ${c.nombre} - Monto: ${formatoMoneda(c.saldo)}`);
          showToast('WhatsApp Abierto', `Abriendo recordatorio para ${c.nombre}`, 'success');
        }}
      />
      <Suspense fallback={null}>
        {activeQrModalCliente && (
          <ClientQrModal
            cliente={activeQrModalCliente}
            onClose={() => setActiveQrModalCliente(null)}
          />
        )}
        {activeNfcModalCliente && (
          <ClientNfcModal
            cliente={activeNfcModalCliente}
            onClose={() => setActiveNfcModalCliente(null)}
            onSuccess={async (nuevoUid) => {
              await refreshAdminDashboard();
              if (selectedClientDetail && activeNfcModalCliente && selectedClientDetail.id === activeNfcModalCliente.id) {
                setSelectedClientDetail((prev: any) => prev ? { ...prev, nfcUid: nuevoUid || undefined } : null);
              }
              showToast(
                nuevoUid ? 'NFC Vinculado' : 'NFC Desvinculado',
                nuevoUid ? `Tag UID: ${nuevoUid}` : 'El tag NFC ha sido removido del cliente',
                'success'
              );
            }}
          />
        )}
        {isProductsModalOpen && (
          <ProductsModal
            isOpen={true}
            onClose={() => setIsProductsModalOpen(false)}
          />
        )}
        {!isClientSession && isQuincenalEmailModalOpen && (
          <ReporteQuincenalEmailModal
            isOpen={true}
            onClose={() => setIsQuincenalEmailModalOpen(false)}
            clientes={adminClientes}
            historial={adminHistorial}
            datosColmado={datosColmado}
            initialPeriodType={quincenalEmailPeriod}
            showToast={showToast}
            vibrate={vibrate}
          />
        )}
      </Suspense>
      <ChangePinModal
        isOpen={isChangePinModalOpen}
        cliente={currentClient}
        onClose={() => setIsChangePinModalOpen(false)}
        onSuccess={(nuevoPin) => {
          vibrate(20);
          showToast('PIN Actualizado', 'Tu nuevo PIN ha sido guardado exitosamente', 'success');
          if (currentClient) {
            setCurrentClient((prev: any) => prev ? { ...prev, pin: nuevoPin } : null);
          }
          refreshAdminDashboard();
        }}
      />
      <EditClientModal
        isOpen={!!clientToEdit}
        cliente={clientToEdit}
        onClose={() => setClientToEdit(null)}
        onSave={handleEditarCliente}
      />
      <DeleteClientModal
        isOpen={!!clientToDelete}
        cliente={clientToDelete}
        onClose={() => setClientToDelete(null)}
        onConfirm={handleEliminarCliente}
      />
    </>
  );
};

export default AdminModalsContainer;
