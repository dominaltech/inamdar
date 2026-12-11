import React from 'react';
import { PosProvider, usePos } from './context/PosContext';
import { usePosKeyboard } from './hooks/usePosKeyboard';
import HeaderMenuBar from './components/HeaderMenuBar';
import StatusBar from './components/StatusBar';
import OrderWorkspace from './components/OrderWorkspace';
import ReportsView from './components/ReportsView';
import MenuManagementView from './components/MenuManagementView';
import TableManagementView from './components/TableManagementView';
import CustomersManagementView from './components/CustomersManagementView';
import SettingsView from './components/SettingsView';
import LoginModal from './components/LoginModal';
import TableShiftModal from './components/TableShiftModal';
import CancelAuthModal from './components/CancelAuthModal';
import CancelOrderModal from './components/CancelOrderModal';
import ThermalPrintModal from './components/ThermalPrintModal';
import SettlementModal from './components/SettlementModal';
import InfoModal from './components/InfoModal';
import PaxPromptModal from './components/PaxPromptModal';
import BillSettlementMenuModal from './components/BillSettlementMenuModal';
import BatchSettlementModal from './components/BatchSettlementModal';
import DetailsOfBillModal from './components/DetailsOfBillModal';
import DisplayOrderModal from './components/DisplayOrderModal';

// Zero-Dummy Top Menu Modals
import ItemSalesReportModal from './components/modals/ItemSalesReportModal';
import CancelledOrdersReportModal from './components/modals/CancelledOrdersReportModal';
import AuditTrailModal from './components/modals/AuditTrailModal';
import SalesRegisterModal from './components/modals/SalesRegisterModal';
import MenuMasterModal from './components/modals/MenuMasterModal';
import TableMasterModal from './components/modals/TableMasterModal';
import ReasonMasterModal from './components/modals/ReasonMasterModal';
import CreditLedgerModal from './components/modals/CreditLedgerModal';
import RoomPostModal from './components/modals/RoomPostModal';
import StaffMasterModal from './components/modals/StaffMasterModal';
import PrinterSetupModal from './components/modals/PrinterSetupModal';
import CloudConfigModal from './components/modals/CloudConfigModal';

function PosAppContent() {
  const {
    screenMode,
    activeModal,
    closeModal,
    showCancelModal,
    setShowCancelModal,
    cancelModalTableId,
  } = usePos();
  usePosKeyboard();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', width: '100vw', overflow: 'hidden' }}>
      {/* OS & POS Top Menu Header */}
      <HeaderMenuBar />

      {/* Main Screen Content */}
      <div style={{ flex: 1, overflow: 'hidden' }}>
        {screenMode === 'REPORTS' ? (
          <ReportsView />
        ) : screenMode === 'MENU' ? (
          <MenuManagementView />
        ) : screenMode === 'TABLES' ? (
          <TableManagementView />
        ) : screenMode === 'CUSTOMERS' ? (
          <CustomersManagementView />
        ) : screenMode === 'SETTINGS' ? (
          <SettingsView />
        ) : (
          <OrderWorkspace />
        )}
      </div>

      {/* Bottom Status Bar */}
      <StatusBar />

      {/* Modals & Dialogs */}
      <LoginModal />
      <TableShiftModal />
      <CancelAuthModal />
      <CancelOrderModal
        show={showCancelModal}
        tableId={cancelModalTableId}
        onClose={() => setShowCancelModal(false)}
      />
      <ThermalPrintModal />
      <SettlementModal />
      <InfoModal />
      <PaxPromptModal />
      <BillSettlementMenuModal />
      <BatchSettlementModal />
      <DetailsOfBillModal />
      <DisplayOrderModal />

      {/* Zero-Dummy Top Menu Modals (All Working!) */}
      <ItemSalesReportModal isOpen={activeModal === 'ITEM_SALES'} onClose={closeModal} />
      <CancelledOrdersReportModal isOpen={activeModal === 'CANCELLED_ORDERS'} onClose={closeModal} />
      <AuditTrailModal isOpen={activeModal === 'AUDIT_TRAIL'} onClose={closeModal} />
      <SalesRegisterModal isOpen={activeModal === 'SALES_REGISTER'} onClose={closeModal} />
      <MenuMasterModal isOpen={activeModal === 'MENU_MASTER'} onClose={closeModal} />
      <TableMasterModal isOpen={activeModal === 'TABLE_MASTER'} onClose={closeModal} />
      <ReasonMasterModal isOpen={activeModal === 'REASON_MASTER'} onClose={closeModal} />
      <CreditLedgerModal isOpen={activeModal === 'CREDIT_LEDGER'} onClose={closeModal} />
      <RoomPostModal isOpen={activeModal === 'ROOM_POST'} onClose={closeModal} />
      <StaffMasterModal isOpen={activeModal === 'STAFF_MASTER'} onClose={closeModal} />
      <PrinterSetupModal isOpen={activeModal === 'PRINTER_SETUP'} onClose={closeModal} />
      <CloudConfigModal isOpen={activeModal === 'CLOUD_CONFIG'} onClose={closeModal} />
    </div>
  );
}

export default function App() {
  const [activationState, setActivationState] = React.useState('CHECKING'); // 'CHECKING' | 'LOCKED' | 'ACTIVATED'
  const [password, setPassword] = React.useState('');
  const [error, setError] = React.useState('');

  React.useEffect(() => {
    let mounted = true;
    async function verify() {
      if (typeof window !== 'undefined' && window.electronAPI?.checkActivation) {
        try {
          const res = await window.electronAPI.checkActivation();
          if (mounted) setActivationState(res?.activated ? 'ACTIVATED' : 'LOCKED');
        } catch {
          if (mounted) setActivationState('LOCKED');
        }
      } else {
        if (mounted) setActivationState('ACTIVATED');
      }
    }
    verify();
    return () => { mounted = false; };
  }, []);

  const handleActivate = async (e) => {
    e.preventDefault();
    setError('');
    if (!password.trim()) {
      setError('Please enter the one-time activation password.');
      return;
    }
    if (window.electronAPI?.activateApp) {
      const res = await window.electronAPI.activateApp(password);
      if (res?.success) {
        setActivationState('ACTIVATED');
      } else {
        setError(res?.error || 'Invalid password!');
      }
    }
  };

  if (activationState === 'CHECKING') {
    return (
      <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#ece9d8', fontFamily: 'Tahoma, sans-serif', fontSize: '13px' }}>
        Verifying license...
      </div>
    );
  }

  if (activationState === 'LOCKED') {
    return (
      <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#ece9d8', fontFamily: 'Tahoma, sans-serif' }}>
        <div className="win-window" style={{ width: '400px', border: '2px solid #0054e3', background: '#ece9d8', boxShadow: '4px 4px 12px rgba(0,0,0,0.3)' }}>
          <div className="win-titlebar" style={{ background: 'linear-gradient(90deg, #0054e3 0%, #3d95ff 100%)', color: '#fff', padding: '6px 10px', fontWeight: 'bold', fontSize: '12px' }}>
            Dominal&apos;s POS — One-Time PC Activation
          </div>
          <form onSubmit={handleActivate} style={{ padding: '18px' }}>
            <div style={{ fontSize: '12px', marginBottom: '12px', color: '#222', lineHeight: '1.5' }}>
              <b>Inamdar Restaurant &amp; Takeaway, Solapur</b>
              <br />
              Enter the one-time activation password to unlock this PC. Once activated, it will open directly on this computer.
            </div>
            <label style={{ display: 'block', fontSize: '11px', fontWeight: 'bold', marginBottom: '4px' }}>
              Activation Password:
            </label>
            <input
              type="password"
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter activation password..."
              style={{ width: '100%', padding: '6px 8px', fontSize: '13px', border: '1px solid #7f9db9', marginBottom: '10px', boxSizing: 'border-box' }}
            />
            {error && (
              <div style={{ color: '#c00000', fontSize: '11px', fontWeight: 'bold', marginBottom: '10px' }}>
                {error}
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button
                type="submit"
                style={{ padding: '6px 18px', fontSize: '12px', fontWeight: 'bold', background: '#0054e3', color: '#fff', border: '1px solid #003c9d', cursor: 'pointer' }}
              >
                Activate POS
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <PosProvider>
      <PosAppContent />
    </PosProvider>
  );
}
