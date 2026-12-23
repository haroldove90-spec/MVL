/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { 
  UserCog, CalendarCheck2, Hammer, Building2, 
  ArrowLeft, LogOut, Check, Sparkles, AlertCircle, RefreshCw,
  LayoutGrid, DollarSign, Users, Layers, Package, Clock,
  FileText, Calendar, AlertOctagon, BookOpen, FileCheck, ShieldCheck, ChevronRight, Wrench,
  Compass, UserCheck, Award, Bell, Menu, X
} from 'lucide-react';

// Data models & Storage helpers
import { Client, Equipment, InventoryItem, Staff, WorkOrder, UserRole, PurchaseOrder, UserAccount, Quote } from './types';
import { 
  INITIAL_CLIENTS, INITIAL_EQUIPMENT, INITIAL_INVENTORY, 
  INITIAL_STAFF, INITIAL_WORK_ORDERS, INITIAL_PURCHASE_ORDERS, 
  loadFromStorage, saveToStorage, purgeDemoDataAndCleanSystem, isCleanProductionMode 
} from './mockData';
import { 
  fetchClientsFromSupabase, 
  fetchEquipmentFromSupabase, 
  fetchInventoryFromSupabase,
  fetchStaffFromSupabase,
  fetchCustomCatalogOptionsFromSupabase,
  fetchWorkOrdersFromSupabase,
  fetchPurchaseOrdersFromSupabase,
  fetchQuotesFromSupabase,
  fetchQuotesIIFromSupabase,
  syncAllQuotesToSupabase,
  fetchSupabaseQuotesCount,
  subscribeToAllChanges
} from './lib/dataSyncService';

// Dashboard Components
import AdminDashboard from './components/AdminDashboard';
import CoordinatorDashboard from './components/CoordinatorDashboard';
import TechnicianDashboard from './components/TechnicianDashboard';
import ClientDashboard from './components/ClientDashboard';
import AccountingDashboard from './components/AccountingDashboard';
import PDFReportView from './components/PDFReportView';
import PWAInstallBtn from './components/PWAInstallBtn';
import LoginScreen from './components/LoginScreen';
import SystemPresentationModal from './components/SystemPresentationModal';
import { NotificationBellModal } from './components/NotificationBellModal';
import { CanonicalRole, normalizeUserRole, refreshCurrentUserFromSupabase } from './lib/authService';
import { supabase } from './lib/supabase';

export default function App() {
  // --- Persistent core states ---
  const [clients, setClients] = useState<Client[]>(() => 
    loadFromStorage<Client[]>('mvl_clients', INITIAL_CLIENTS)
  );
  const [equipment, setEquipment] = useState<Equipment[]>(() => 
    loadFromStorage<Equipment[]>('mvl_equipment', INITIAL_EQUIPMENT)
  );
  const [inventory, setInventory] = useState<InventoryItem[]>(() => 
    loadFromStorage<InventoryItem[]>('mvl_inventory', INITIAL_INVENTORY)
  );
  const [staff, setStaff] = useState<Staff[]>(() => 
    loadFromStorage<Staff[]>('mvl_staff', INITIAL_STAFF)
  );
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>(() => 
    loadFromStorage<WorkOrder[]>('mvl_work_orders', INITIAL_WORK_ORDERS)
  );
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>(() => 
    loadFromStorage<PurchaseOrder[]>('mvl_purchase_orders', INITIAL_PURCHASE_ORDERS)
  );

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showPresentationModal, setShowPresentationModal] = useState(false);

  // Sync to local storage
  useEffect(() => { saveToStorage('mvl_clients', clients); }, [clients]);
  useEffect(() => { saveToStorage('mvl_equipment', equipment); }, [equipment]);
  useEffect(() => { saveToStorage('mvl_inventory', inventory); }, [inventory]);
  useEffect(() => { saveToStorage('mvl_staff', staff); }, [staff]);
  useEffect(() => { saveToStorage('mvl_work_orders', workOrders); }, [workOrders]);
  useEffect(() => { saveToStorage('mvl_purchase_orders', purchaseOrders); }, [purchaseOrders]);

  // --- Authenticated User Session ---
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(() => {
    const saved = loadFromStorage<UserAccount | null>('mvl_current_user', null);
    if (!saved) return null;
    return { ...saved, role: normalizeUserRole(saved.role) };
  });

  const [activeRole, setActiveRole] = useState<CanonicalRole | null>(() => {
    const savedUser = loadFromStorage<UserAccount | null>('mvl_current_user', null);
    const savedRole = loadFromStorage<string | null>('mvl_active_role', null);
    if (savedUser) {
      const normalizedAccountRole = normalizeUserRole(savedUser.role);
      if (normalizedAccountRole === 'admin' && savedRole) {
        return normalizeUserRole(savedRole);
      }
      return normalizedAccountRole;
    }
    return null;
  });

  const accountRole: CanonicalRole | null = currentUser ? normalizeUserRole(currentUser.role) : null;
  const isAdminAccount = accountRole === 'admin';
  // Non-admin accounts are STRICTLY locked to their own assigned role — never allowed to switch roles
  const effectiveRole: CanonicalRole = isAdminAccount
    ? normalizeUserRole(activeRole || 'admin')
    : (accountRole || 'technician');

  const handleLoginSuccess = (user: UserAccount) => {
    const normalized = normalizeUserRole(user.role);
    const normalizedUser: UserAccount = { ...user, role: normalized };
    setCurrentUser(normalizedUser);
    setActiveRole(normalized);
    saveToStorage('mvl_current_user', normalizedUser);
    saveToStorage('mvl_active_role', normalized);
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setActiveRole(null);
    setSidebarOpen(false);
    localStorage.removeItem('mvl_current_user');
    localStorage.removeItem('mvl_active_role');
  };

  // --- Sub-module Tab/Filter States ---
  const [adminTab, setAdminTab] = useState<'financial' | 'staff' | 'clients' | 'catalog' | 'inventory' | 'purchase_orders' | 'expense_control' | 'quote_authorizations' | 'notifications' | 'tutorial'>(() => {
    const saved = loadFromStorage<string>('mvl_admin_tab', 'financial');
    if (saved === 'customer_kits') return 'financial';
    return (saved as any) || 'financial';
  });
  const [coordFilter, setCoordFilter] = useState<'quotes' | 'quotes_ii' | 'customer_kits' | 'catalog' | 'pending' | 'in_progress' | 'review' | 'completed' | 'agenda' | 'quote_authorizations' | 'notifications' | 'tutorial'>(() => {
    const saved = loadFromStorage<any>('mvl_coord_filter', 'quotes_ii');
    if (saved === 'all') return 'quote_authorizations';
    const allowed = ['quotes_ii', 'agenda', 'quote_authorizations', 'notifications', 'tutorial'];
    return allowed.includes(saved) ? saved : 'quotes_ii';
  });
  const [accountingTab, setAccountingTab] = useState<'fiscal_mvl' | 'billing' | 'clients_fiscal' | 'tutorial'>(() =>
    loadFromStorage<'fiscal_mvl' | 'billing' | 'clients_fiscal' | 'tutorial'>('mvl_accounting_tab', 'fiscal_mvl')
  );
  const [techTab, setTechTab] = useState<'agenda' | 'reporte' | 'tutorial'>(() =>
    loadFromStorage<'agenda' | 'reporte' | 'tutorial'>('mvl_tech_tab', 'agenda')
  );
  const [clientTab, setClientTab] = useState<'equipos' | 'historial' | 'falla' | 'tutorial'>(() =>
    loadFromStorage<'equipos' | 'historial' | 'falla' | 'tutorial'>('mvl_client_tab', 'equipos')
  );

  const [quoteSentForAuthModal, setQuoteSentForAuthModal] = useState<Quote | null>(() => {
    const cached = loadFromStorage<Quote | null>('mvl_recent_quote_authorization_modal', null);
    if (cached) {
      try {
        localStorage.removeItem('mvl_recent_quote_authorization_modal');
      } catch {}
      return cached;
    }
    return null;
  });

  // Enforce strict role lock whenever currentUser or activeRole changes
  useEffect(() => {
    if (!currentUser || !accountRole) return;
    if (!isAdminAccount && activeRole !== accountRole) {
      setActiveRole(accountRole);
      saveToStorage('mvl_active_role', accountRole);
    }
  }, [currentUser, accountRole, isAdminAccount, activeRole]);

  // Live role & status verification against Supabase user_accounts (so role edits take effect immediately)
  useEffect(() => {
    if (!currentUser) return;
    let active = true;

    const verifyUserPermissions = async () => {
      const res = await refreshCurrentUserFromSupabase(currentUser);
      if (!active) return;
      if (res.revoked) {
        handleLogout();
        return;
      }
      if (res.changed && res.user) {
        const nextRole = normalizeUserRole(res.user.role);
        setCurrentUser({ ...res.user, role: nextRole });
        if (nextRole !== 'admin') {
          setActiveRole(nextRole);
          saveToStorage('mvl_active_role', nextRole);
        }
      }
    };

    verifyUserPermissions();

    const handleFocus = () => {
      verifyUserPermissions();
    };
    window.addEventListener('focus', handleFocus);

    const roleChannel = supabase
      .channel(`mvl_user_role_watch_${currentUser.id}_${Date.now()}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'user_accounts' },
        () => {
          verifyUserPermissions();
        }
      )
      .subscribe();

    return () => {
      active = false;
      window.removeEventListener('focus', handleFocus);
      supabase.removeChannel(roleChannel);
    };
  }, [currentUser?.id, currentUser?.username, currentUser?.role]);

  // Sync session and tab/filter states
  useEffect(() => {
    if (!currentUser) return;
    const roleToPersist = isAdminAccount ? effectiveRole : accountRole;
    saveToStorage('mvl_active_role', roleToPersist);
  }, [activeRole, currentUser, isAdminAccount, effectiveRole, accountRole]);
  useEffect(() => { saveToStorage('mvl_admin_tab', adminTab); }, [adminTab]);
  useEffect(() => { saveToStorage('mvl_coord_filter', coordFilter); }, [coordFilter]);
  useEffect(() => { saveToStorage('mvl_accounting_tab', accountingTab); }, [accountingTab]);
  useEffect(() => { saveToStorage('mvl_tech_tab', techTab); }, [techTab]);
  useEffect(() => { saveToStorage('mvl_client_tab', clientTab); }, [clientTab]);

  // Initial cloud sync with Supabase for centralized cross-device consistency
  useEffect(() => {
    let isMounted = true;

    async function loadCloudData() {
      try {
        const [
          cloudClients,
          cloudEquipment,
          cloudInventory,
          cloudStaff,
          cloudWorkOrders,
          cloudPurchaseOrders
        ] = await Promise.all([
          fetchClientsFromSupabase(),
          fetchEquipmentFromSupabase(),
          fetchInventoryFromSupabase(),
          fetchStaffFromSupabase(),
          fetchWorkOrdersFromSupabase(),
          fetchPurchaseOrdersFromSupabase(),
          fetchCustomCatalogOptionsFromSupabase()
        ]);

        if (isMounted) {
          if (cloudClients && cloudClients.length > 0) {
            setClients(cloudClients);
          }
          if (cloudEquipment && cloudEquipment.length > 0) {
            setEquipment(cloudEquipment);
          }
          if (cloudInventory && cloudInventory.length > 0) {
            setInventory(cloudInventory);
          }
          if (cloudStaff && cloudStaff.length > 0) {
            setStaff(cloudStaff);
          }
          if (cloudWorkOrders && cloudWorkOrders.length > 0) {
            setWorkOrders(cloudWorkOrders);
          }
          if (cloudPurchaseOrders && cloudPurchaseOrders.length > 0) {
            setPurchaseOrders(cloudPurchaseOrders);
          }

          // Quotes count verification (no auto-reseeding so deleted quotes remain permanently deleted)
          fetchSupabaseQuotesCount().catch(() => {});
        }
      } catch (e) {
        console.warn('Initial cloud sync notice:', e);
      }
    }

    loadCloudData();

    // Subscribe to live changes across workstations
    const unsubscribe = subscribeToAllChanges((entity) => {
      if (!isMounted) return;
      if (entity === 'clients') {
        fetchClientsFromSupabase().then(res => res && setClients(res));
      } else if (entity === 'equipment') {
        fetchEquipmentFromSupabase().then(res => res && setEquipment(res));
      } else if (entity === 'inventory') {
        fetchInventoryFromSupabase().then(res => res && setInventory(res));
      } else if (entity === 'staff') {
        fetchStaffFromSupabase().then(res => res && setStaff(res));
      } else if (entity === 'work_orders') {
        fetchWorkOrdersFromSupabase().then(res => res && setWorkOrders(res));
      } else if (entity === 'purchase_orders') {
        fetchPurchaseOrdersFromSupabase().then(res => res && setPurchaseOrders(res));
      } else if (entity === 'quotes') {
        window.dispatchEvent(new CustomEvent('mvl:quotes-updated', { detail: { source: 'realtime' } }));
      } else if (entity === 'custom_catalog') {
        fetchCustomCatalogOptionsFromSupabase().then(res => {
          window.dispatchEvent(new CustomEvent('mvl:custom-catalog-updated', { detail: res }));
        });
      }
    });

    const handleQuoteSentForAuth = (e: Event) => {
      const custom = e as CustomEvent<{ quote?: Quote }>;
      if (custom?.detail?.quote) {
        setQuoteSentForAuthModal(custom.detail.quote);
        setCoordFilter('quote_authorizations');
        setAdminTab('quote_authorizations');
      }
    };
    window.addEventListener('mvl:quote-sent-for-authorization', handleQuoteSentForAuth);

    return () => {
      isMounted = false;
      unsubscribe();
      window.removeEventListener('mvl:quote-sent-for-authorization', handleQuoteSentForAuth);
    };
  }, []);

  const handleSelectRole = (role: UserRole | null) => {
    if (!isAdminAccount) {
      // Strictly block non-admin accounts from switching into any other role
      const lockedRole = accountRole || 'technician';
      setActiveRole(lockedRole);
      saveToStorage('mvl_active_role', lockedRole);
      return;
    }
    setActiveRole(role ? normalizeUserRole(role) : 'admin');
    if (role === null) {
      setAdminTab('financial');
      setCoordFilter('quotes_ii');
      setAccountingTab('fiscal_mvl');
      setTechTab('agenda');
      setClientTab('equipos');
    }
  };

  const [selectedPdfOt, setSelectedPdfOt] = useState<WorkOrder | null>(null);

  const handleCloseReport = () => { setSelectedPdfOt(null); };
  const handleOpenReport = (ot: WorkOrder) => { setSelectedPdfOt(ot); };

  const handleResetDemoData = () => {
    if (confirm('¿Está seguro de reiniciar los datos del sistema a los valores de fábrica?')) {
      localStorage.clear();
      setClients(INITIAL_CLIENTS);
      setEquipment(INITIAL_EQUIPMENT);
      setInventory(INITIAL_INVENTORY);
      setStaff(INITIAL_STAFF);
      setWorkOrders(INITIAL_WORK_ORDERS);
      setPurchaseOrders(INITIAL_PURCHASE_ORDERS);
      handleSelectRole(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFB] text-[#282829] font-sans selection:bg-[#0196C1]/20 selection:text-[#0196C1]">
      
      {/* Dynamic PDF Report overlay rendering */}
      {selectedPdfOt && (
        <PDFReportView
          workOrder={selectedPdfOt}
          client={clients.find(c => c.id === selectedPdfOt.clientId) || clients[0]}
          equipment={equipment.find(e => e.id === selectedPdfOt.equipmentId) || equipment[0]}
          onClose={handleCloseReport}
        />
      )}

      {/* Executive Presentation & User Manual PDF Modal */}
      <SystemPresentationModal
        isOpen={showPresentationModal}
        onClose={() => setShowPresentationModal(false)}
      />

      {!currentUser ? (
        // ==================== REAL AUTHENTICATION / LOGIN SCREEN ====================
        <LoginScreen
          onLoginSuccess={handleLoginSuccess}
          onOpenPresentation={() => setShowPresentationModal(true)}
        />
      ) : (
        // ==================== FULLSCREEN APP WITH UNIVERSAL HEADER & SIDEBAR DRAWER ====================
        <div className="w-full max-w-full overflow-x-hidden min-h-screen flex flex-col bg-[#F8FAFB]">
          
          {/* UNIVERSAL TOP HEADER (Visible on Mobile, Tablet, and Fullscreen Desktop) */}
          <header className="w-full max-w-full overflow-x-hidden bg-[#282829] text-white px-2 sm:px-4 py-2 sm:py-2.5 shadow-md flex justify-between items-center sticky top-0 z-40 border-b-[3px] border-[#0196C1]">
            <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 flex-1 sm:flex-initial overflow-hidden">
              <button
                onClick={() => setSidebarOpen(true)}
                className="p-1.5 sm:p-2 bg-[#0196C1]/20 hover:bg-[#0196C1]/30 text-white rounded-xl flex items-center justify-center cursor-pointer transition-colors border border-[#0196C1]/40 shrink-0"
                title="Abrir Menú Lateral"
              >
                <Menu className="w-4 h-4 sm:w-5 sm:h-5 text-[#0196C1]" />
              </button>
              <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 overflow-hidden">
                <img src="https://appdesignproyectos.com/mvl.png" alt="MVL Logo" className="h-5 sm:h-7 object-contain bg-white/5 p-0.5 sm:p-1 rounded-lg shrink-0" />
                <div className="min-w-0">
                  {isAdminAccount ? (
                    <select
                      value={effectiveRole}
                      onChange={(e) => handleSelectRole(e.target.value as UserRole)}
                      className="text-[10px] sm:text-xs text-amber-300 font-bold bg-[#1e1e1f] border border-amber-400/50 rounded px-1 sm:px-1.5 py-0.5 leading-none focus:outline-hidden cursor-pointer max-w-[85px] min-[390px]:max-w-[115px] sm:max-w-none truncate shrink min-w-0"
                    >
                      <option value="admin">👑 Socios / Admin</option>
                      <option value="coordinator">💼 Ventas / Coord</option>
                      <option value="accounting">📊 Contabilidad</option>
                      <option value="technician">🛠️ Técnico</option>
                      <option value="client">🏢 Cliente</option>
                    </select>
                  ) : (
                    <span className="text-[10px] sm:text-xs text-slate-300 font-bold block leading-none max-w-[90px] min-[390px]:max-w-[125px] sm:max-w-none truncate">
                      {effectiveRole === 'admin' ? '👑 Socios / Admin' :
                       effectiveRole === 'coordinator' ? '💼 Ventas' :
                       effectiveRole === 'accounting' ? '📊 Contabilidad' :
                       effectiveRole === 'technician' ? '🛠️ Técnico' : '🏢 Cliente'}
                    </span>
                  )}
                  <span className="text-[8px] sm:text-[9px] text-[#0196C1] font-bold hidden sm:block mt-0.5">Panel Activo</span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              <NotificationBellModal
                role={effectiveRole}
                currentUser={currentUser}
                clients={clients}
                onGoToAdminAuthorizations={
                  isAdminAccount
                    ? () => {
                        setActiveRole('admin');
                        setAdminTab('quote_authorizations');
                      }
                    : undefined
                }
                onGoToSalesQuotes={
                  isAdminAccount || accountRole === 'coordinator'
                    ? () => {
                        if (isAdminAccount) setActiveRole('coordinator');
                        setCoordFilter('quote_authorizations');
                      }
                    : undefined
                }
              />
              <button
                type="button"
                onClick={() => setShowPresentationModal(true)}
                className="inline-flex items-center justify-center p-1.5 sm:px-2.5 sm:py-1.5 bg-[#0196C1] hover:bg-[#017fa4] text-white text-[10px] sm:text-[11px] font-bold rounded-lg shadow-sm cursor-pointer transition-colors shrink-0"
                title="Ver Presentación Ejecutiva y Descargar Manual en PDF"
              >
                <FileText className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                <span className="hidden sm:inline ml-1">Manual PDF</span>
              </button>
              <span className="text-[10px] text-[#0196C1] font-mono font-bold bg-[#0196C1]/10 px-2 py-1 rounded hidden md:inline-block">
                @{currentUser?.username || 'admin'}
              </span>
              <button
                onClick={handleLogout}
                className="inline-flex items-center justify-center p-1.5 sm:px-2.5 sm:py-1.5 bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/30 text-[10px] sm:text-[11px] font-bold rounded-lg shadow-sm cursor-pointer shrink-0"
                title="Cerrar Sesión"
              >
                <LogOut className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                <span className="hidden sm:inline ml-1">Salir</span>
              </button>
            </div>
          </header>

          {/* SIDEBAR DRAWER (Hidden by default in all sizes, opens via hamburger menu toggle button) */}
          {sidebarOpen && (
            <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex">
              <aside className="w-64 bg-[#282829] text-white flex-col justify-between shrink-0 h-screen overflow-y-auto border-r-[3px] border-[#0196C1] shadow-2xl animate-in slide-in-from-left duration-200 flex relative z-50">
                <div className="absolute top-4 right-4 z-10">
                  <button
                    onClick={() => setSidebarOpen(false)}
                    className="w-8 h-8 flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold cursor-pointer transition-colors"
                    title="Cerrar Menú"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="p-5 space-y-6">
                  
                  {/* Branding Header */}
                  <div className="space-y-3 pb-4 border-b border-slate-700/80">
                    <div className="flex items-center justify-between">
                      <img src="https://appdesignproyectos.com/mvl.png" alt="MVL Logo" className="h-9 object-contain bg-white/5 p-1 rounded-xl" />
                      <span className="text-[9px] font-black uppercase text-[#0196C1] bg-[#0196C1]/10 px-2 py-0.5 rounded border border-[#0196C1]/30">v2.5 PRO</span>
                    </div>
                    <div>
                      <h1 className="text-xs font-black uppercase tracking-wider text-slate-300">
                        {effectiveRole === 'admin' ? '👑 Socios / Dirección' :
                         effectiveRole === 'coordinator' ? '💼 Ventas / Coordinador' :
                         effectiveRole === 'accounting' ? '📊 Contabilidad & SAT' :
                         effectiveRole === 'technician' ? '🛠️ Técnico / Campo' : '🏢 Cliente Industrial'}
                      </h1>
                      <p className="text-[10px] text-[#0196C1] font-semibold mt-0.5">Control de Compresores</p>
                    </div>

                    {/* ADMIN ONLY ROLE SELECTOR / SWITCHER IN SIDEBAR */}
                    {isAdminAccount && (
                      <div className="pt-2 border-t border-slate-700/50">
                        <label className="text-[9px] font-black uppercase tracking-wider text-amber-400 block mb-1.5 flex items-center gap-1">
                          <Compass className="w-3 h-3 text-amber-400" />
                          <span>Navegar Roles (Admin)</span>
                        </label>
                        <select
                          value={effectiveRole}
                          onChange={(e) => handleSelectRole(e.target.value as UserRole)}
                          className="w-full bg-[#1e1e1f] border border-amber-400/40 text-amber-200 text-xs font-bold rounded-lg px-2.5 py-1.5 focus:outline-hidden focus:border-amber-400 transition-all cursor-pointer shadow-inner"
                        >
                          <option value="admin">👑 1. Socios / Dirección</option>
                          <option value="coordinator">💼 2. Ventas / Coordinador</option>
                          <option value="accounting">📊 3. Contabilidad & SAT</option>
                          <option value="technician">🛠️ 4. Técnico / Campo</option>
                          <option value="client">🏢 5. Cliente Industrial</option>
                        </select>
                      </div>
                    )}
                  </div>

              {/* Navigation Menu Links */}
              <nav className="space-y-1.5">
                <p className="text-[9px] font-black uppercase tracking-widest text-slate-500 px-3 mb-2">Módulos del Rol</p>

                {/* ROLE 1: ADMIN (strictly gated to Admin accounts only) */}
                {isAdminAccount && effectiveRole === 'admin' && (
                  <>
                    <button
                      onClick={() => { setAdminTab('financial'); setSidebarOpen(false); }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        adminTab === 'financial' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <DollarSign className="w-4 h-4 shrink-0" />
                      <span>Finanzas & Métricas</span>
                    </button>
                    <button
                      onClick={() => { setAdminTab('staff'); setSidebarOpen(false); }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        adminTab === 'staff' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <Users className="w-4 h-4 shrink-0" />
                      <span>Gestión de Personal</span>
                    </button>
                    <button
                      onClick={() => { setAdminTab('clients'); setSidebarOpen(false); }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        adminTab === 'clients' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <Building2 className="w-4 h-4 shrink-0" />
                      <span>CRM Clientes & Plantas</span>
                    </button>
                    <button
                      onClick={() => { setAdminTab('catalog'); setSidebarOpen(false); }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        adminTab === 'catalog' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <Layers className="w-4 h-4 shrink-0" />
                      <span>Marcas & Precios</span>
                    </button>
                    <button
                      onClick={() => { setAdminTab('inventory'); setSidebarOpen(false); }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        adminTab === 'inventory' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <Package className="w-4 h-4 shrink-0" />
                      <span>Inventario & Refacciones</span>
                    </button>
                    <button
                      onClick={() => { setAdminTab('purchase_orders'); setSidebarOpen(false); }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        adminTab === 'purchase_orders' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <FileText className="w-4 h-4 shrink-0" />
                      <span>Órdenes de Compra</span>
                    </button>
                    <button
                      onClick={() => { setAdminTab('quote_authorizations'); setSidebarOpen(false); }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        adminTab === 'quote_authorizations' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <Award className="w-4 h-4 shrink-0 text-amber-400" />
                      <span>Autorización Cotizaciones</span>
                    </button>
                    <button
                      onClick={() => { setAdminTab('expense_control'); setSidebarOpen(false); }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        adminTab === 'expense_control' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <DollarSign className="w-4 h-4 shrink-0" />
                      <span>Control de Gastos</span>
                    </button>
                    <button
                      onClick={() => { setAdminTab('notifications'); setSidebarOpen(false); }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        adminTab === 'notifications' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <Bell className="w-4 h-4 shrink-0 text-cyan-300" />
                      <span>Notificaciones</span>
                    </button>
                    <button
                      onClick={() => { setAdminTab('tutorial'); setSidebarOpen(false); }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        adminTab === 'tutorial' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <BookOpen className="w-4 h-4 shrink-0" />
                      <span>Guía / Manual</span>
                    </button>
                  </>
                )}

                {/* ROLE 2: COORDINATOR / VENTAS */}
                {(isAdminAccount || accountRole === 'coordinator') && effectiveRole === 'coordinator' && (
                  <>
                    <button
                      onClick={() => { setCoordFilter('quotes_ii'); setSidebarOpen(false); }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        coordFilter === 'quotes_ii' ? 'bg-amber-600 text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white border border-amber-400/40'
                      }`}
                    >
                      <Sparkles className="w-4 h-4 shrink-0 text-amber-400" />
                      <span>⚡ Cotizaciones II (Industrial)</span>
                    </button>
                    <button
                      onClick={() => { setCoordFilter('agenda'); setSidebarOpen(false); }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        coordFilter === 'agenda' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <Calendar className="w-4 h-4 shrink-0 text-amber-400" />
                      <span>Agenda de Visitas</span>
                    </button>
                    <button
                      onClick={() => { setCoordFilter('quote_authorizations'); setSidebarOpen(false); }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        coordFilter === 'quote_authorizations' ? 'bg-amber-600 text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white border border-amber-400/40'
                      }`}
                    >
                      <Award className="w-4 h-4 shrink-0 text-amber-400" />
                      <span>Estatus de Cotizaciones</span>
                    </button>
                    <button
                      onClick={() => { setCoordFilter('notifications'); setSidebarOpen(false); }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        coordFilter === 'notifications' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <Bell className="w-4 h-4 shrink-0 text-cyan-300" />
                      <span>Notificaciones</span>
                    </button>
                    <button
                      onClick={() => { setCoordFilter('tutorial'); setSidebarOpen(false); }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        coordFilter === 'tutorial' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <BookOpen className="w-4 h-4 shrink-0" />
                      <span>Guía / Manual</span>
                    </button>
                  </>
                )}

                {/* ROLE 3: ACCOUNTING */}
                {(isAdminAccount || accountRole === 'accounting') && effectiveRole === 'accounting' && (
                  <>
                    <button
                      onClick={() => { setAccountingTab('fiscal_mvl'); setSidebarOpen(false); }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        accountingTab === 'fiscal_mvl' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <FileCheck className="w-4 h-4 shrink-0" />
                      <span>Expediente Fiscal MVL</span>
                    </button>
                    <button
                      onClick={() => { setAccountingTab('billing'); setSidebarOpen(false); }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        accountingTab === 'billing' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <FileText className="w-4 h-4 shrink-0" />
                      <span>Facturación & Cotizaciones</span>
                    </button>
                    <button
                      onClick={() => { setAccountingTab('clients_fiscal'); setSidebarOpen(false); }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        accountingTab === 'clients_fiscal' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <Building2 className="w-4 h-4 shrink-0" />
                      <span>Clientes SAT & Crédito</span>
                    </button>
                    <button
                      onClick={() => { setAccountingTab('tutorial'); setSidebarOpen(false); }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        accountingTab === 'tutorial' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <BookOpen className="w-4 h-4 shrink-0" />
                      <span>Guía / Manual</span>
                    </button>
                  </>
                )}

                {/* ROLE 4: TECHNICIAN */}
                {(isAdminAccount || accountRole === 'technician') && effectiveRole === 'technician' && (
                  <>
                    <button
                      onClick={() => { setTechTab('agenda'); setSidebarOpen(false); }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        techTab === 'agenda' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <Calendar className="w-4 h-4 shrink-0" />
                      <span>Mi Agenda de Trabajo</span>
                    </button>
                    <button
                      onClick={() => { setTechTab('reporte'); setSidebarOpen(false); }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        techTab === 'reporte' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <Hammer className="w-4 h-4 shrink-0" />
                      <span>Captura de Reporte</span>
                    </button>
                    <button
                      onClick={() => { setTechTab('tutorial'); setSidebarOpen(false); }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        techTab === 'tutorial' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <BookOpen className="w-4 h-4 shrink-0" />
                      <span>Guía / Manual</span>
                    </button>
                  </>
                )}

                {/* ROLE 5: CLIENT */}
                {(isAdminAccount || accountRole === 'client') && effectiveRole === 'client' && (
                  <>
                    <button
                      onClick={() => { setClientTab('equipos'); setSidebarOpen(false); }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        clientTab === 'equipos' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <LayoutGrid className="w-4 h-4 shrink-0" />
                      <span>Mis Equipos & IoT</span>
                    </button>
                    <button
                      onClick={() => { setClientTab('historial'); setSidebarOpen(false); }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        clientTab === 'historial' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <FileText className="w-4 h-4 shrink-0" />
                      <span>Historial & PDF</span>
                    </button>
                    <button
                      onClick={() => { setClientTab('falla'); setSidebarOpen(false); }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        clientTab === 'falla' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <AlertOctagon className="w-4 h-4 shrink-0" />
                      <span>Reportar Incidencia</span>
                    </button>
                    <button
                      onClick={() => { setClientTab('tutorial'); setSidebarOpen(false); }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        clientTab === 'tutorial' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <BookOpen className="w-4 h-4 shrink-0" />
                      <span>Guía / Manual</span>
                    </button>
                  </>
                )}

              </nav>

            </div>

            {/* Bottom Actions in Sidebar */}
            <div className="p-4 border-t border-slate-700/80 space-y-3 bg-[#1e1e1f]">
              {/* User Identity Card */}
              <div className="p-2.5 bg-white/5 border border-white/10 rounded-xl flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#0196C1]/20 border border-[#0196C1]/40 flex items-center justify-center font-black text-[#0196C1] text-xs uppercase shrink-0">
                  {currentUser?.name ? currentUser.name.substring(0, 2) : 'US'}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-bold text-white truncate">{currentUser?.name || 'Usuario'}</p>
                  <p className="text-[9px] text-[#0196C1] font-mono truncate">@{currentUser?.username || 'usuario'}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setSidebarOpen(false);
                  setShowPresentationModal(true);
                }}
                className="w-full py-2 px-3 bg-[#0196C1]/20 hover:bg-[#0196C1]/30 text-sky-300 border border-[#0196C1]/40 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center justify-center gap-2 active:scale-98"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Presentación y Manual PDF</span>
              </button>

              <button
                onClick={handleLogout}
                className="w-full py-2 px-3 bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/30 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center justify-center gap-2 active:scale-98"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Cerrar Sesión</span>
              </button>
              <div className="text-[10px] text-slate-500 text-center font-medium">
                MVL Control Industrial © {new Date().getFullYear()}
              </div>
            </div>
          </aside>
          <div className="flex-1" onClick={() => setSidebarOpen(false)} />
        </div>
      )}

          {/* MAIN CONTENT AREA */}
          <main className="flex-1 min-w-0 w-full max-w-full overflow-x-hidden p-2.5 sm:p-4 md:p-6 lg:p-8">
            
            {/* RETURN TO ADMIN BANNER - Visible only when currentUser is Admin and viewing another role */}
            {isAdminAccount && effectiveRole !== 'admin' && (
              <div className="mb-5 bg-gradient-to-r from-amber-500 via-amber-600 to-orange-600 text-white p-3.5 sm:p-4 rounded-2xl shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-amber-400/40">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center text-white shrink-0">
                    <Compass className="w-5 h-5 animate-spin-slow" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs sm:text-sm font-black uppercase tracking-wide">
                        Modo Navegación de Administrador
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-black/25 text-amber-100 font-bold">
                        Viendo como: {
                          effectiveRole === 'coordinator' ? '💼 Ventas / Coordinador' :
                          effectiveRole === 'accounting' ? '📊 Contabilidad & SAT' :
                          effectiveRole === 'technician' ? '🛠️ Técnico / Campo' : '🏢 Cliente Industrial'
                        }
                      </span>
                    </div>
                    <p className="text-[11px] text-amber-100 mt-0.5">
                      Estás explorando y operando este rol con tus privilegios de Administrador Maestro.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleSelectRole('admin')}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer shadow-md active:scale-98 shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5 text-amber-400" />
                  <span>Regresar a Dashboard Admin</span>
                </button>
              </div>
            )}

            <AnimatePresence mode="wait">
              <motion.div
                key={`${effectiveRole}-${adminTab}-${coordFilter}-${accountingTab}-${techTab}-${clientTab}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.15 }}
                className="w-full max-w-7xl mx-auto min-w-0 overflow-x-hidden"
              >
                {isAdminAccount && effectiveRole === 'admin' && (
                  <AdminDashboard
                    staff={staff}
                    setStaff={setStaff}
                    inventory={inventory}
                    setInventory={setInventory}
                    clients={clients}
                    setClients={setClients}
                    equipment={equipment}
                    setEquipment={setEquipment}
                    workOrders={workOrders}
                    setWorkOrders={setWorkOrders}
                    purchaseOrders={purchaseOrders}
                    setPurchaseOrders={setPurchaseOrders}
                    activeTab={adminTab}
                    setActiveTab={setAdminTab}
                    currentUser={currentUser}
                    onSwitchRole={isAdminAccount ? handleSelectRole : undefined}
                    onCleanDemoData={() => {
                      setClients([]);
                      setEquipment([]);
                      setInventory([]);
                      setWorkOrders([]);
                      setPurchaseOrders([]);
                    }}
                  />
                )}

                {(isAdminAccount || accountRole === 'coordinator') && effectiveRole === 'coordinator' && (
                  <CoordinatorDashboard
                    workOrders={workOrders}
                    setWorkOrders={setWorkOrders}
                    staff={staff}
                    clients={clients}
                    setClients={setClients}
                    equipment={equipment}
                    setEquipment={setEquipment}
                    inventory={inventory}
                    setInventory={setInventory}
                    onOpenReport={handleOpenReport}
                    statusFilter={coordFilter}
                    setStatusFilter={setCoordFilter}
                    currentUser={currentUser}
                  />
                )}

                {(isAdminAccount || accountRole === 'accounting') && effectiveRole === 'accounting' && (
                  <AccountingDashboard
                    clients={clients}
                    setClients={setClients}
                    workOrders={workOrders}
                    activeTab={accountingTab}
                    setActiveTab={setAccountingTab}
                  />
                )}

                {(isAdminAccount || accountRole === 'technician') && effectiveRole === 'technician' && (
                  <TechnicianDashboard
                    workOrders={workOrders}
                    setWorkOrders={setWorkOrders}
                    staff={staff}
                    inventory={inventory}
                    equipment={equipment}
                    clients={clients}
                    activeTab={techTab}
                    setActiveTab={setTechTab}
                  />
                )}

                {(isAdminAccount || accountRole === 'client') && effectiveRole === 'client' && (
                  <ClientDashboard
                    clients={clients}
                    equipment={equipment}
                    workOrders={workOrders}
                    setWorkOrders={setWorkOrders}
                    onOpenReport={handleOpenReport}
                    activeTab={clientTab}
                    setActiveTab={setClientTab}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </main>





          </div>
        )}

        {/* Global Modal: Quote Sent For Authorization */}
        {quoteSentForAuthModal && typeof document !== 'undefined' && createPortal(
          <div id="global-quote-sent-for-auth-modal" className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200 text-left">
              <div className="p-5 bg-gradient-to-r from-[#0196C1] to-[#017fa4] text-white flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0 shadow-xs">
                    <Check className="w-6 h-6 text-white" />
                  </div>
                  <div>
                    <h3 className="font-black text-base leading-tight">¡Cotización Enviada para su Autorización!</h3>
                    <p className="text-xs text-cyan-100 mt-0.5 font-medium">
                      Folio: <span className="font-black text-white">{quoteSentForAuthModal.folNum}</span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setQuoteSentForAuthModal(null);
                    window.dispatchEvent(new CustomEvent('mvl:quote-sent-for-authorization-dismissed'));
                  }}
                  className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white cursor-pointer transition-colors"
                  title="Cerrar"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl space-y-2">
                  <div className="flex items-center gap-2 text-amber-900 font-black text-xs">
                    <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Pendiente de Autorización por Dirección</span>
                  </div>
                  <p className="text-xs text-amber-900 leading-relaxed font-medium">
                    Tu cotización ha sido registrada con éxito y enviada a Dirección para su revisión y autorización oficial.
                  </p>
                  <div className="p-2.5 bg-amber-100/80 border border-amber-300 rounded-lg text-[11px] text-amber-950 font-bold flex items-start gap-2">
                    <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <span>Los botones de WhatsApp y Descargar PDF se habilitarán automáticamente en cuanto el Administrador autorice la cotización.</span>
                  </div>
                  <p className="text-[11px] text-emerald-800 font-semibold flex items-center gap-1.5 pt-1">
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    Recibirás una notificación y alerta sonora en tiempo real en cuanto sea autorizada.
                  </p>
                  <div className="pt-1">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-900 text-[11px] font-bold">
                      <Check className="w-3.5 h-3.5 text-emerald-700" /> Registrada correctamente en la nube (Supabase)
                    </span>
                  </div>
                </div>

                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-semibold">Cliente:</span>
                    <span className="font-bold text-slate-800">{quoteSentForAuthModal.clientName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-semibold">Concepto:</span>
                    <span className="font-bold text-slate-800 truncate max-w-[220px]" title={quoteSentForAuthModal.concept}>
                      {quoteSentForAuthModal.concept}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-semibold">Partidas:</span>
                    <span className="font-bold text-slate-800">{quoteSentForAuthModal.itemsTable?.length || (quoteSentForAuthModal as any).items?.length || 0}</span>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-slate-200">
                    <span className="text-slate-700 font-bold">Total Cotizado (con IVA):</span>
                    <span className="font-black text-[#0196C1]">
                      ${quoteSentForAuthModal.total.toLocaleString('es-MX', { minimumFractionDigits: 2 })} {quoteSentForAuthModal.currency || 'MXN'}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setQuoteSentForAuthModal(null);
                    window.dispatchEvent(new CustomEvent('mvl:quote-sent-for-authorization-dismissed'));
                  }}
                  className="w-full py-3 px-4 bg-[#0196C1] hover:bg-[#017fa4] active:scale-[0.99] text-white text-xs font-black uppercase tracking-wider rounded-xl cursor-pointer shadow-md shadow-[#0196C1]/20 transition-all flex items-center justify-center gap-2"
                >
                  <Award className="w-4 h-4 text-amber-300" />
                  <span>Entendido / Ver en Estatus de Cotizaciones</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
      </div>
  );
}
