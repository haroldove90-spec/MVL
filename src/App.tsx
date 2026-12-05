/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  UserCog, CalendarCheck2, Hammer, Building2, 
  ArrowLeft, LogOut, Check, Sparkles, AlertCircle, RefreshCw,
  LayoutGrid, DollarSign, Users, Layers, Package, Clock,
  FileText, Calendar, AlertOctagon, BookOpen, FileCheck, ShieldCheck, ChevronRight, Wrench,
  Compass, UserCheck, Award, Bell, Menu, X
} from 'lucide-react';

// Data models & Storage helpers
import { Client, Equipment, InventoryItem, Staff, WorkOrder, UserRole, PurchaseOrder, UserAccount } from './types';
import { 
  INITIAL_CLIENTS, INITIAL_EQUIPMENT, INITIAL_INVENTORY, 
  INITIAL_STAFF, INITIAL_WORK_ORDERS, INITIAL_PURCHASE_ORDERS, 
  loadFromStorage, saveToStorage, purgeDemoDataAndCleanSystem, isCleanProductionMode 
} from './mockData';
import { 
  fetchClientsFromSupabase, 
  fetchEquipmentFromSupabase, 
  fetchStaffFromSupabase,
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

  // Sync to local storage
  useEffect(() => { saveToStorage('mvl_clients', clients); }, [clients]);
  useEffect(() => { saveToStorage('mvl_equipment', equipment); }, [equipment]);
  useEffect(() => { saveToStorage('mvl_inventory', inventory); }, [inventory]);
  useEffect(() => { saveToStorage('mvl_staff', staff); }, [staff]);
  useEffect(() => { saveToStorage('mvl_work_orders', workOrders); }, [workOrders]);
  useEffect(() => { saveToStorage('mvl_purchase_orders', purchaseOrders); }, [purchaseOrders]);

  // Normalize legacy/alias roles so navigation & views always render reliably
  const normalizeRole = (role?: string | null): 'admin' | 'coordinator' | 'accounting' | 'technician' | 'client' => {
    if (!role) return 'admin';
    const r = role.toLowerCase();
    if (r === 'admin' || r === 'socios') return 'admin';
    if (r === 'coordinator' || r === 'ventas' || r === 'sales') return 'coordinator';
    if (r === 'accounting' || r === 'contabilidad') return 'accounting';
    if (r === 'technician' || r === 'tecnico') return 'technician';
    if (r === 'client' || r === 'cliente') return 'client';
    return 'coordinator';
  };

  // --- Authenticated User Session ---
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(() =>
    loadFromStorage<UserAccount | null>('mvl_current_user', null)
  );

  const [activeRole, setActiveRole] = useState<UserRole | null>(() => {
    const savedUser = loadFromStorage<UserAccount | null>('mvl_current_user', null);
    const savedRole = loadFromStorage<UserRole | null>('mvl_active_role', null);
    if (savedUser) {
      if (normalizeRole(savedUser.role) === 'admin' && savedRole) {
        return normalizeRole(savedRole);
      }
      return normalizeRole(savedUser.role);
    }
    return savedRole ? normalizeRole(savedRole) : null;
  });

  const effectiveRole = normalizeRole(activeRole || currentUser?.role);
  const isAdminAccount = normalizeRole(currentUser?.role) === 'admin';

  const handleLoginSuccess = (user: UserAccount) => {
    const normalized = normalizeRole(user.role);
    setCurrentUser(user);
    setActiveRole(normalized);
    saveToStorage('mvl_current_user', user);
    saveToStorage('mvl_active_role', normalized);
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setActiveRole(null);
    localStorage.removeItem('mvl_current_user');
    localStorage.removeItem('mvl_active_role');
  };

  // --- Sub-module Tab/Filter States ---
  const [adminTab, setAdminTab] = useState<'financial' | 'staff' | 'clients' | 'catalog' | 'inventory' | 'purchase_orders' | 'expense_control' | 'quote_authorizations' | 'notifications' | 'tutorial'>(() => {
    const saved = loadFromStorage<string>('mvl_admin_tab', 'financial');
    if (saved === 'customer_kits') return 'financial';
    return (saved as any) || 'financial';
  });
  const [coordFilter, setCoordFilter] = useState<'quotes' | 'quotes_ii' | 'customer_kits' | 'catalog' | 'all' | 'pending' | 'in_progress' | 'review' | 'completed' | 'agenda' | 'notifications' | 'tutorial'>(() =>
    loadFromStorage<any>('mvl_coord_filter', 'quotes')
  );
  const [accountingTab, setAccountingTab] = useState<'fiscal_mvl' | 'billing' | 'clients_fiscal' | 'tutorial'>(() =>
    loadFromStorage<'fiscal_mvl' | 'billing' | 'clients_fiscal' | 'tutorial'>('mvl_accounting_tab', 'fiscal_mvl')
  );
  const [techTab, setTechTab] = useState<'agenda' | 'reporte' | 'tutorial'>(() =>
    loadFromStorage<'agenda' | 'reporte' | 'tutorial'>('mvl_tech_tab', 'agenda')
  );
  const [clientTab, setClientTab] = useState<'equipos' | 'historial' | 'falla' | 'tutorial'>(() =>
    loadFromStorage<'equipos' | 'historial' | 'falla' | 'tutorial'>('mvl_client_tab', 'equipos')
  );

  // Sync session and tab/filter states
  useEffect(() => { saveToStorage('mvl_active_role', activeRole); }, [activeRole]);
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
        const [cloudClients, cloudEquipment, cloudStaff] = await Promise.all([
          fetchClientsFromSupabase(),
          fetchEquipmentFromSupabase(),
          fetchStaffFromSupabase()
        ]);

        if (isMounted) {
          if (cloudClients && cloudClients.length > 0) {
            setClients(cloudClients);
          }
          if (cloudEquipment && cloudEquipment.length > 0) {
            setEquipment(cloudEquipment);
          }
          if (cloudStaff && cloudStaff.length > 0) {
            setStaff(cloudStaff);
          }
        }
      } catch (e) {
        console.warn('Initial cloud sync notice:', e);
      }
    }

    loadCloudData();

    // Subscribe to live changes across workstations
    const unsubscribe = subscribeToAllChanges((entity, payload) => {
      if (!isMounted) return;
      if (entity === 'clients') {
        fetchClientsFromSupabase().then(res => res && setClients(res));
      } else if (entity === 'equipment') {
        fetchEquipmentFromSupabase().then(res => res && setEquipment(res));
      } else if (entity === 'staff') {
        fetchStaffFromSupabase().then(res => res && setStaff(res));
      }
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, []);

  const handleSelectRole = (role: UserRole | null) => {
    setActiveRole(role ? normalizeRole(role) : null);
    if (role === null) {
      setAdminTab('financial');
      setCoordFilter('quotes');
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

      {!currentUser ? (
        // ==================== REAL AUTHENTICATION / LOGIN SCREEN ====================
        <LoginScreen onLoginSuccess={handleLoginSuccess} />
      ) : (
        // ==================== FULLSCREEN APP WITH UNIVERSAL HEADER & SIDEBAR DRAWER ====================
        <div className="min-h-screen flex flex-col lg:flex-row bg-[#F8FAFB]">
          
          {/* UNIVERSAL TOP HEADER (Visible on Mobile, Tablet, and Fullscreen Desktop) */}
          <header className="w-full bg-[#282829] text-white px-4 py-3 shadow-md flex justify-between items-center sticky top-0 z-40 border-b-[3px] border-[#0196C1]">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setSidebarOpen(true)}
                className="p-2 bg-[#0196C1]/20 hover:bg-[#0196C1]/30 text-white rounded-xl flex items-center justify-center cursor-pointer transition-colors border border-[#0196C1]/40"
                title="Abrir Menú Lateral"
              >
                <Menu className="w-5 h-5 text-[#0196C1]" />
              </button>
              <div className="flex items-center gap-2.5">
                <img src="https://appdesignproyectos.com/mvl.png" alt="MVL Logo" className="h-7 object-contain bg-white/5 p-1 rounded-lg" />
                <div>
                  {isAdminAccount ? (
                    <select
                      value={effectiveRole}
                      onChange={(e) => handleSelectRole(e.target.value as UserRole)}
                      className="text-[11px] text-amber-300 font-bold bg-[#1e1e1f] border border-amber-400/50 rounded px-1.5 py-0.5 leading-none focus:outline-hidden cursor-pointer"
                    >
                      <option value="admin">👑 Socios / Admin</option>
                      <option value="coordinator">💼 Ventas / Coordinador</option>
                      <option value="accounting">📊 Contabilidad</option>
                      <option value="technician">🛠️ Técnico</option>
                      <option value="client">🏢 Cliente</option>
                    </select>
                  ) : (
                    <span className="text-[11px] text-slate-300 font-bold block leading-none">
                      {effectiveRole === 'admin' ? '👑 1. Socios / Dirección' :
                       effectiveRole === 'coordinator' ? '💼 2. Ventas / Coordinador' :
                       effectiveRole === 'accounting' ? '📊 3. Contabilidad & SAT' :
                       effectiveRole === 'technician' ? '🛠️ 4. Técnico / Campo' : '🏢 5. Cliente Industrial'}
                    </span>
                  )}
                  <span className="text-[9px] text-[#0196C1] font-bold block mt-0.5">Panel Activo</span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-[#0196C1] font-mono font-bold bg-[#0196C1]/10 px-2 py-1 rounded hidden sm:inline-block">
                @{currentUser?.username || 'admin'}
              </span>
              <button
                onClick={handleLogout}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/30 text-[11px] font-bold rounded-lg shadow-sm cursor-pointer"
                title="Cerrar Sesión"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Salir</span>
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

                {/* ROLE 1: ADMIN */}
                {effectiveRole === 'admin' && (
                  <>
                    <button
                      onClick={() => setAdminTab('financial')}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        adminTab === 'financial' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <DollarSign className="w-4 h-4 shrink-0" />
                      <span>Finanzas & Métricas</span>
                    </button>
                    <button
                      onClick={() => setAdminTab('staff')}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        adminTab === 'staff' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <Users className="w-4 h-4 shrink-0" />
                      <span>Gestión de Personal</span>
                    </button>
                    <button
                      onClick={() => setAdminTab('clients')}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        adminTab === 'clients' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <Building2 className="w-4 h-4 shrink-0" />
                      <span>CRM Clientes & Plantas</span>
                    </button>
                    <button
                      onClick={() => setAdminTab('catalog')}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        adminTab === 'catalog' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <Layers className="w-4 h-4 shrink-0" />
                      <span>Marcas & Precios</span>
                    </button>
                    <button
                      onClick={() => setAdminTab('inventory')}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        adminTab === 'inventory' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <Package className="w-4 h-4 shrink-0" />
                      <span>Inventario & Refacciones</span>
                    </button>
                    <button
                      onClick={() => setAdminTab('purchase_orders')}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        adminTab === 'purchase_orders' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <FileText className="w-4 h-4 shrink-0" />
                      <span>Órdenes de Compra</span>
                    </button>
                    <button
                      onClick={() => setAdminTab('quote_authorizations')}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        adminTab === 'quote_authorizations' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <Award className="w-4 h-4 shrink-0 text-amber-400" />
                      <span>Autorización Cotizaciones</span>
                    </button>
                    <button
                      onClick={() => setAdminTab('expense_control')}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        adminTab === 'expense_control' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <DollarSign className="w-4 h-4 shrink-0" />
                      <span>Control de Gastos</span>
                    </button>
                    <button
                      onClick={() => setAdminTab('notifications')}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        adminTab === 'notifications' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <Bell className="w-4 h-4 shrink-0 text-cyan-300" />
                      <span>Notificaciones</span>
                    </button>
                    <button
                      onClick={() => setAdminTab('tutorial')}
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
                {effectiveRole === 'coordinator' && (
                  <>
                    <button
                      onClick={() => setCoordFilter('quotes')}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        coordFilter === 'quotes' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <FileCheck className="w-4 h-4 shrink-0 text-emerald-400" />
                      <span>Cotizaciones</span>
                    </button>
                    <button
                      onClick={() => setCoordFilter('all')}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        coordFilter === 'all' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <LayoutGrid className="w-4 h-4 shrink-0" />
                      <span>Historial Cotizaciones</span>
                    </button>
                    <button
                      onClick={() => setCoordFilter('quotes_ii')}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        coordFilter === 'quotes_ii' ? 'bg-amber-600 text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white border border-amber-400/40'
                      }`}
                    >
                      <Sparkles className="w-4 h-4 shrink-0 text-amber-400" />
                      <span>⚡ Cotizaciones II (Industrial)</span>
                    </button>
                    <button
                      onClick={() => setCoordFilter('agenda')}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        coordFilter === 'agenda' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <Calendar className="w-4 h-4 shrink-0 text-amber-400" />
                      <span>Agenda de Visitas</span>
                    </button>
                    <button
                      onClick={() => setCoordFilter('quote_authorizations')}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        coordFilter === 'quote_authorizations' ? 'bg-amber-600 text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white border border-amber-400/40'
                      }`}
                    >
                      <Award className="w-4 h-4 shrink-0 text-amber-400" />
                      <span>Estatus Autorizaciones</span>
                    </button>
                    <button
                      onClick={() => setCoordFilter('notifications')}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        coordFilter === 'notifications' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <Bell className="w-4 h-4 shrink-0 text-cyan-300" />
                      <span>Notificaciones</span>
                    </button>
                    <button
                      onClick={() => setCoordFilter('tutorial')}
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
                {effectiveRole === 'accounting' && (
                  <>
                    <button
                      onClick={() => setAccountingTab('fiscal_mvl')}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        accountingTab === 'fiscal_mvl' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <FileCheck className="w-4 h-4 shrink-0" />
                      <span>Expediente Fiscal MVL</span>
                    </button>
                    <button
                      onClick={() => setAccountingTab('billing')}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        accountingTab === 'billing' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <FileText className="w-4 h-4 shrink-0" />
                      <span>Facturación & Cotizaciones</span>
                    </button>
                    <button
                      onClick={() => setAccountingTab('clients_fiscal')}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        accountingTab === 'clients_fiscal' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <Building2 className="w-4 h-4 shrink-0" />
                      <span>Clientes SAT & Crédito</span>
                    </button>
                    <button
                      onClick={() => setAccountingTab('tutorial')}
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
                {effectiveRole === 'technician' && (
                  <>
                    <button
                      onClick={() => setTechTab('agenda')}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        techTab === 'agenda' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <Calendar className="w-4 h-4 shrink-0" />
                      <span>Mi Agenda de Trabajo</span>
                    </button>
                    <button
                      onClick={() => setTechTab('reporte')}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        techTab === 'reporte' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <Hammer className="w-4 h-4 shrink-0" />
                      <span>Captura de Reporte</span>
                    </button>
                    <button
                      onClick={() => setTechTab('tutorial')}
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
                {effectiveRole === 'client' && (
                  <>
                    <button
                      onClick={() => setClientTab('equipos')}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        clientTab === 'equipos' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <LayoutGrid className="w-4 h-4 shrink-0" />
                      <span>Mis Equipos & IoT</span>
                    </button>
                    <button
                      onClick={() => setClientTab('historial')}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        clientTab === 'historial' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <FileText className="w-4 h-4 shrink-0" />
                      <span>Historial & PDF</span>
                    </button>
                    <button
                      onClick={() => setClientTab('falla')}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                        clientTab === 'falla' ? 'bg-[#0196C1] text-white shadow-md' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <AlertOctagon className="w-4 h-4 shrink-0" />
                      <span>Reportar Incidencia</span>
                    </button>
                    <button
                      onClick={() => setClientTab('tutorial')}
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
          <main className="flex-1 min-w-0 p-4 sm:p-6 md:p-8 lg:p-8 pb-24 lg:pb-8">
            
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
                className="w-full max-w-7xl mx-auto"
              >
                {effectiveRole === 'admin' && (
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
                    onSwitchRole={handleSelectRole}
                    onCleanDemoData={() => {
                      setClients([]);
                      setEquipment([]);
                      setInventory([]);
                      setWorkOrders([]);
                      setPurchaseOrders([]);
                    }}
                  />
                )}

                {effectiveRole === 'coordinator' && (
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

                {effectiveRole === 'accounting' && (
                  <AccountingDashboard
                    clients={clients}
                    setClients={setClients}
                    workOrders={workOrders}
                    activeTab={accountingTab}
                    setActiveTab={setAccountingTab}
                  />
                )}

                {effectiveRole === 'technician' && (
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

                {effectiveRole === 'client' && (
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

          {/* MOBILE / TABLET FIXED BOTTOM NAVIGATION BAR (100% SYNCHRONIZED WITH ACTIVE ROLE MODULES) */}
          <nav
            aria-label="Navegación de módulos móvil y tablet"
            className="lg:hidden fixed bottom-0 left-0 right-0 bg-[#282829] border-t-3 border-[#0196C1] shadow-[0_-8px_30px_rgb(0,0,0,0.3)] z-50 overflow-x-auto"
          >
            <div className="flex items-stretch justify-around min-w-full w-max h-16 px-1">
              {effectiveRole === 'admin' && (
                <>
                  <button
                    type="button"
                    onClick={() => setAdminTab('financial')}
                    className={`flex flex-col items-center justify-center min-w-[62px] flex-1 px-1.5 h-full py-1 transition-all duration-200 cursor-pointer shrink-0 ${
                      adminTab === 'financial' ? 'text-[#0196C1] font-bold bg-[#0196C1]/10' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <DollarSign className="w-5 h-5 mb-0.5" />
                    <span className="text-[8px] uppercase tracking-wider font-semibold whitespace-nowrap">Finanzas</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdminTab('staff')}
                    className={`flex flex-col items-center justify-center min-w-[62px] flex-1 px-1.5 h-full py-1 transition-all duration-200 cursor-pointer shrink-0 ${
                      adminTab === 'staff' ? 'text-[#0196C1] font-bold bg-[#0196C1]/10' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Users className="w-5 h-5 mb-0.5" />
                    <span className="text-[8px] uppercase tracking-wider font-semibold whitespace-nowrap">Personal</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdminTab('clients')}
                    className={`flex flex-col items-center justify-center min-w-[62px] flex-1 px-1.5 h-full py-1 transition-all duration-200 cursor-pointer shrink-0 ${
                      adminTab === 'clients' ? 'text-[#0196C1] font-bold bg-[#0196C1]/10' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Building2 className="w-5 h-5 mb-0.5" />
                    <span className="text-[8px] uppercase tracking-wider font-semibold whitespace-nowrap">CRM</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdminTab('catalog')}
                    className={`flex flex-col items-center justify-center min-w-[62px] flex-1 px-1.5 h-full py-1 transition-all duration-200 cursor-pointer shrink-0 ${
                      adminTab === 'catalog' ? 'text-[#0196C1] font-bold bg-[#0196C1]/10' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Layers className="w-5 h-5 mb-0.5" />
                    <span className="text-[8px] uppercase tracking-wider font-semibold whitespace-nowrap">Marcas</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdminTab('inventory')}
                    className={`flex flex-col items-center justify-center min-w-[62px] flex-1 px-1.5 h-full py-1 transition-all duration-200 cursor-pointer shrink-0 ${
                      adminTab === 'inventory' ? 'text-[#0196C1] font-bold bg-[#0196C1]/10' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Package className="w-5 h-5 mb-0.5" />
                    <span className="text-[8px] uppercase tracking-wider font-semibold whitespace-nowrap">Stock</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdminTab('purchase_orders')}
                    className={`flex flex-col items-center justify-center min-w-[62px] flex-1 px-1.5 h-full py-1 transition-all duration-200 cursor-pointer shrink-0 ${
                      adminTab === 'purchase_orders' ? 'text-[#0196C1] font-bold bg-[#0196C1]/10' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <FileText className="w-5 h-5 mb-0.5" />
                    <span className="text-[8px] uppercase tracking-wider font-semibold whitespace-nowrap">Órdenes</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdminTab('quote_authorizations')}
                    className={`flex flex-col items-center justify-center min-w-[66px] flex-1 px-1.5 h-full py-1 transition-all duration-200 cursor-pointer shrink-0 ${
                      adminTab === 'quote_authorizations' ? 'text-amber-400 font-bold bg-amber-400/10' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Award className="w-5 h-5 mb-0.5 text-amber-400" />
                    <span className="text-[8px] uppercase tracking-wider font-semibold whitespace-nowrap">Autorizar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdminTab('expense_control')}
                    className={`flex flex-col items-center justify-center min-w-[62px] flex-1 px-1.5 h-full py-1 transition-all duration-200 cursor-pointer shrink-0 ${
                      adminTab === 'expense_control' ? 'text-[#0196C1] font-bold bg-[#0196C1]/10' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <DollarSign className="w-5 h-5 mb-0.5" />
                    <span className="text-[8px] uppercase tracking-wider font-semibold whitespace-nowrap">Gastos</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdminTab('notifications')}
                    className={`flex flex-col items-center justify-center min-w-[66px] flex-1 px-1.5 h-full py-1 transition-all duration-200 cursor-pointer shrink-0 ${
                      adminTab === 'notifications' ? 'text-cyan-300 font-bold bg-cyan-400/10' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Bell className="w-5 h-5 mb-0.5 text-cyan-300" />
                    <span className="text-[8px] uppercase tracking-wider font-semibold whitespace-nowrap">Alertas</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdminTab('tutorial')}
                    className={`flex flex-col items-center justify-center min-w-[62px] flex-1 px-1.5 h-full py-1 transition-all duration-200 cursor-pointer shrink-0 ${
                      adminTab === 'tutorial' ? 'text-[#0196C1] font-bold bg-[#0196C1]/10' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <BookOpen className="w-5 h-5 mb-0.5" />
                    <span className="text-[8px] uppercase tracking-wider font-semibold whitespace-nowrap">Guía</span>
                  </button>
                </>
              )}

              {effectiveRole === 'coordinator' && (
                <>
                  <button
                    type="button"
                    onClick={() => setCoordFilter('quotes')}
                    className={`flex flex-col items-center justify-center min-w-[68px] flex-1 px-1.5 h-full py-1 transition-all duration-200 cursor-pointer shrink-0 ${
                      coordFilter === 'quotes' ? 'text-[#0196C1] font-bold bg-[#0196C1]/10' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <FileCheck className="w-5 h-5 mb-0.5 text-emerald-400" />
                    <span className="text-[8px] uppercase tracking-wider font-semibold whitespace-nowrap">Cotizaciones</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCoordFilter('all')}
                    className={`flex flex-col items-center justify-center min-w-[68px] flex-1 px-1.5 h-full py-1 transition-all duration-200 cursor-pointer shrink-0 ${
                      coordFilter === 'all' ? 'text-[#0196C1] font-bold bg-[#0196C1]/10' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <LayoutGrid className="w-5 h-5 mb-0.5" />
                    <span className="text-[8px] uppercase tracking-wider font-semibold whitespace-nowrap">Historial</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCoordFilter('quotes_ii')}
                    className={`flex flex-col items-center justify-center min-w-[74px] flex-1 px-1.5 h-full py-1 transition-all duration-200 cursor-pointer shrink-0 ${
                      coordFilter === 'quotes_ii' ? 'text-amber-400 font-bold bg-amber-500/15' : 'text-amber-200/80 hover:text-amber-300'
                    }`}
                  >
                    <Sparkles className="w-5 h-5 mb-0.5 text-amber-400" />
                    <span className="text-[8px] uppercase tracking-wider font-bold whitespace-nowrap">Cotiz. II</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCoordFilter('agenda')}
                    className={`flex flex-col items-center justify-center min-w-[68px] flex-1 px-1.5 h-full py-1 transition-all duration-200 cursor-pointer shrink-0 ${
                      coordFilter === 'agenda' ? 'text-[#0196C1] font-bold bg-[#0196C1]/10' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Calendar className="w-5 h-5 mb-0.5 text-amber-400" />
                    <span className="text-[8px] uppercase tracking-wider font-semibold whitespace-nowrap">Agenda</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCoordFilter('tutorial')}
                    className={`flex flex-col items-center justify-center min-w-[64px] flex-1 px-1.5 h-full py-1 transition-all duration-200 cursor-pointer shrink-0 ${
                      coordFilter === 'tutorial' ? 'text-[#0196C1] font-bold bg-[#0196C1]/10' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <BookOpen className="w-5 h-5 mb-0.5" />
                    <span className="text-[8px] uppercase tracking-wider font-semibold whitespace-nowrap">Guía</span>
                  </button>
                </>
              )}

              {effectiveRole === 'accounting' && (
                <>
                  <button
                    type="button"
                    onClick={() => setAccountingTab('fiscal_mvl')}
                    className={`flex flex-col items-center justify-center min-w-[70px] flex-1 px-1.5 h-full py-1 transition-all duration-200 cursor-pointer shrink-0 ${
                      accountingTab === 'fiscal_mvl' ? 'text-[#0196C1] font-bold bg-[#0196C1]/10' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <FileCheck className="w-5 h-5 mb-0.5" />
                    <span className="text-[8px] uppercase tracking-wider font-semibold whitespace-nowrap">Fiscal MVL</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAccountingTab('billing')}
                    className={`flex flex-col items-center justify-center min-w-[70px] flex-1 px-1.5 h-full py-1 transition-all duration-200 cursor-pointer shrink-0 ${
                      accountingTab === 'billing' ? 'text-[#0196C1] font-bold bg-[#0196C1]/10' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <FileText className="w-5 h-5 mb-0.5" />
                    <span className="text-[8px] uppercase tracking-wider font-semibold whitespace-nowrap">Facturación</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAccountingTab('clients_fiscal')}
                    className={`flex flex-col items-center justify-center min-w-[74px] flex-1 px-1.5 h-full py-1 transition-all duration-200 cursor-pointer shrink-0 ${
                      accountingTab === 'clients_fiscal' ? 'text-[#0196C1] font-bold bg-[#0196C1]/10' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Building2 className="w-5 h-5 mb-0.5" />
                    <span className="text-[8px] uppercase tracking-wider font-semibold whitespace-nowrap">Clientes SAT</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAccountingTab('tutorial')}
                    className={`flex flex-col items-center justify-center min-w-[64px] flex-1 px-1.5 h-full py-1 transition-all duration-200 cursor-pointer shrink-0 ${
                      accountingTab === 'tutorial' ? 'text-[#0196C1] font-bold bg-[#0196C1]/10' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <BookOpen className="w-5 h-5 mb-0.5" />
                    <span className="text-[8px] uppercase tracking-wider font-semibold whitespace-nowrap">Guía</span>
                  </button>
                </>
              )}

              {effectiveRole === 'technician' && (
                <>
                  <button
                    type="button"
                    onClick={() => setTechTab('agenda')}
                    className={`flex flex-col items-center justify-center min-w-[80px] flex-1 px-2 h-full py-1 transition-all duration-200 cursor-pointer shrink-0 ${
                      techTab === 'agenda' ? 'text-[#0196C1] font-bold bg-[#0196C1]/10' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Calendar className="w-5 h-5 mb-0.5" />
                    <span className="text-[9px] uppercase tracking-wider font-semibold whitespace-nowrap">Mi Agenda</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTechTab('reporte')}
                    className={`flex flex-col items-center justify-center min-w-[80px] flex-1 px-2 h-full py-1 transition-all duration-200 cursor-pointer shrink-0 ${
                      techTab === 'reporte' ? 'text-[#0196C1] font-bold bg-[#0196C1]/10' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Hammer className="w-5 h-5 mb-0.5" />
                    <span className="text-[9px] uppercase tracking-wider font-semibold whitespace-nowrap">Reporte</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTechTab('tutorial')}
                    className={`flex flex-col items-center justify-center min-w-[80px] flex-1 px-2 h-full py-1 transition-all duration-200 cursor-pointer shrink-0 ${
                      techTab === 'tutorial' ? 'text-[#0196C1] font-bold bg-[#0196C1]/10' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <BookOpen className="w-5 h-5 mb-0.5" />
                    <span className="text-[9px] uppercase tracking-wider font-semibold whitespace-nowrap">Guía</span>
                  </button>
                </>
              )}

              {effectiveRole === 'client' && (
                <>
                  <button
                    type="button"
                    onClick={() => setClientTab('equipos')}
                    className={`flex flex-col items-center justify-center min-w-[70px] flex-1 px-1.5 h-full py-1 transition-all duration-200 cursor-pointer shrink-0 ${
                      clientTab === 'equipos' ? 'text-[#0196C1] font-bold bg-[#0196C1]/10' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <LayoutGrid className="w-5 h-5 mb-0.5" />
                    <span className="text-[8px] uppercase tracking-wider font-semibold whitespace-nowrap">Equipos</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setClientTab('historial')}
                    className={`flex flex-col items-center justify-center min-w-[70px] flex-1 px-1.5 h-full py-1 transition-all duration-200 cursor-pointer shrink-0 ${
                      clientTab === 'historial' ? 'text-[#0196C1] font-bold bg-[#0196C1]/10' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <FileText className="w-5 h-5 mb-0.5" />
                    <span className="text-[8px] uppercase tracking-wider font-semibold whitespace-nowrap">Historial</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setClientTab('falla')}
                    className={`flex flex-col items-center justify-center min-w-[70px] flex-1 px-1.5 h-full py-1 transition-all duration-200 cursor-pointer shrink-0 ${
                      clientTab === 'falla' ? 'text-[#0196C1] font-bold bg-[#0196C1]/10' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <AlertOctagon className="w-5 h-5 mb-0.5" />
                    <span className="text-[8px] uppercase tracking-wider font-semibold whitespace-nowrap">Incidencia</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setClientTab('tutorial')}
                    className={`flex flex-col items-center justify-center min-w-[64px] flex-1 px-1.5 h-full py-1 transition-all duration-200 cursor-pointer shrink-0 ${
                      clientTab === 'tutorial' ? 'text-[#0196C1] font-bold bg-[#0196C1]/10' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <BookOpen className="w-5 h-5 mb-0.5" />
                    <span className="text-[8px] uppercase tracking-wider font-semibold whitespace-nowrap">Guía</span>
                  </button>
                </>
              )}
            </div>
          </nav>

        </div>
      )}

    </div>
  );
}
