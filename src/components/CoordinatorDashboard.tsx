/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { WorkOrder, Staff, Client, Equipment, InventoryItem, Quote, UserAccount } from '../types';
import { loadFromStorage, saveToStorage, getDeletedRecordIds, markRecordAsDeleted } from '../mockData';
import { getCurrentUser, normalizeUserRole } from '../lib/authService';
import { 
  Calendar, Plus, Clock, FileCheck, CheckCircle2, 
  MapPin, UserCheck, AlertCircle, FileEdit, Eye, Check,
  BookOpen, HelpCircle, Lightbulb, PlayCircle, ChevronRight, Wrench, ShieldCheck,
  Package, Layers, LayoutGrid, Bell, CheckCheck, FileText, Star, Sparkles, Zap, Building2, Award,
  Download, MessageSquare, Lock, RefreshCw, Phone, Search, X, Trash2
} from 'lucide-react';
import SalesQuoteModule from './SalesQuoteModule';
import SalesQuoteIIModule from './SalesQuoteIIModule';
import { SalesAgendaModule } from './SalesAgendaModule';
import {
  getStoredNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  addNotification,
  subscribeToQuoteSyncEvents,
  fetchNotificationsFromSupabase
} from '../lib/notificationStore';
import {
  fetchQuotesFromSupabase,
  fetchQuotesIIFromSupabase,
  persistWorkOrderToSupabase,
  persistInventoryItemToSupabase,
  persistEquipmentToSupabase,
  deleteQuotesFromSupabase
} from '../lib/dataSyncService';
import { downloadQuoteAsPdf } from '../lib/quotePdfGenerator';
import { buildQuoteWhatsAppUrl, resolveClientWhatsApp } from '../lib/whatsappShare';
import { QuoteFullDetailModal, isQuoteAuthorizedStatus, formatQuoteAuthorizationDateTime } from './QuoteFullDetailModal';

export type CoordinatorFilterType = 
  | 'commercial_panel'
  | 'quotes' 
  | 'quotes_ii'
  | 'customer_kits'
  | 'catalog'
  | 'all'
  | 'pending'
  | 'in_progress'
  | 'review'
  | 'completed'
  | 'agenda' 
  | 'quote_authorizations'
  | 'notifications'
  | 'tutorial';

interface CoordinatorDashboardProps {
  workOrders: WorkOrder[];
  setWorkOrders: React.Dispatch<React.SetStateAction<WorkOrder[]>>;
  staff: Staff[];
  clients: Client[];
  setClients?: React.Dispatch<React.SetStateAction<Client[]>>;
  equipment: Equipment[];
  setEquipment?: React.Dispatch<React.SetStateAction<Equipment[]>>;
  inventory: InventoryItem[];
  setInventory: React.Dispatch<React.SetStateAction<InventoryItem[]>>;
  onOpenReport: (ot: WorkOrder) => void;
  statusFilter?: CoordinatorFilterType;
  setStatusFilter?: (val: CoordinatorFilterType) => void;
  currentUser?: UserAccount | null;
}

export default function CoordinatorDashboard({
  workOrders,
  setWorkOrders,
  staff,
  clients,
  setClients,
  equipment,
  setEquipment,
  inventory,
  setInventory,
  onOpenReport,
  statusFilter: propStatusFilter,
  setStatusFilter: propSetStatusFilter,
  currentUser
}: CoordinatorDashboardProps) {
  const [showCreateModal, setShowCreateModal] = useState(false);
  
  // Create form states
  const [otType, setOtType] = useState<'preventive' | 'corrective'>('preventive');
  const [selectedEqId, setSelectedEqId] = useState(equipment[0]?.id || '');
  const [selectedTechId, setSelectedTechId] = useState('');
  const [scheduledDate, setScheduledDate] = useState(new Date().toISOString().split('T')[0]);
  const [observations, setObservations] = useState('');

  // Active filter with parent-control fallback
  const [localStatusFilter, setLocalStatusFilter] = useState<CoordinatorFilterType>('quotes_ii');
  const rawStatusFilter = propStatusFilter !== undefined ? propStatusFilter : localStatusFilter;
  const statusFilter = rawStatusFilter === 'all' ? 'quote_authorizations' : rawStatusFilter;
  const setStatusFilter = propSetStatusFilter !== undefined ? propSetStatusFilter : setLocalStatusFilter;

  // Live reactive state for Quote Authorizations & Notifications (zero refresh needed)
  const mergeQuoteSources = useCallback((primary: Quote[], secondary: Quote[]): Quote[] => {
    const deletedIds = getDeletedRecordIds();
    const isClean = (q: Quote) =>
      q && q.id && !deletedIds.has(q.id) && (!q.folNum || (!deletedIds.has(q.folNum) && !deletedIds.has('fol_' + q.folNum)));
    const map = new Map<string, Quote>();
    [...secondary, ...primary].filter(isClean).forEach(q => {
      if (!q || !q.id) return;
      const existing = map.get(q.id);
      if (!existing) {
        const safeItems = (q.itemsTable && q.itemsTable.length > 0)
          ? q.itemsTable
          : (q.items && q.items.length > 0)
          ? q.items
          : [];
        map.set(q.id, {
          ...q,
          itemsTable: safeItems,
          items: safeItems
        });
        return;
      }

      // Safeguard: NEVER wipe or shrink itemsTable when merging with a secondary or un-hydrated quote
      const existingItems = (existing.itemsTable && existing.itemsTable.length > 0)
        ? existing.itemsTable
        : (existing.items && existing.items.length > 0)
        ? existing.items
        : [];
      const newItems = (q.itemsTable && q.itemsTable.length > 0)
        ? q.itemsTable
        : (q.items && q.items.length > 0)
        ? q.items
        : [];
      const bestItems = newItems.length >= existingItems.length && newItems.length > 0
        ? newItems
        : existingItems.length > 0
        ? existingItems
        : newItems;

      map.set(q.id, {
        ...existing,
        ...q,
        itemsTable: bestItems,
        items: bestItems,
        equipmentDetails: q.equipmentDetails || existing.equipmentDetails,
        corporateSignature: q.corporateSignature || existing.corporateSignature
      });
    });
    return Array.from(map.values()).sort((a, b) => {
      const mA = String(a.id || '').match(/(\d{10,})/);
      const mB = String(b.id || '').match(/(\d{10,})/);
      const tA = mA ? Number(mA[1]) : (a.date ? Date.parse(a.date) || 0 : 0);
      const tB = mB ? Number(mB[1]) : (b.date ? Date.parse(b.date) || 0 : 0);
      if (tB !== tA) return tB - tA;
      return (b.folNum || b.id).localeCompare(a.folNum || a.id);
    });
  }, []);

  const areQuotesEqual = (a: Quote[], b: Quote[]): boolean => {
    if (a === b) return true;
    if (!a || !b) return false;
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      const qa = a[i];
      const qb = b[i];
      const itemsA = qa.itemsTable?.length ?? qa.items?.length ?? 0;
      const itemsB = qb.itemsTable?.length ?? qb.items?.length ?? 0;
      if (
        qa.id !== qb.id ||
        qa.status !== qb.status ||
        qa.authorizedAt !== qb.authorizedAt ||
        qa.authorizedBy !== qb.authorizedBy ||
        qa.total !== qb.total ||
        qa.folNum !== qb.folNum ||
        qa.clientName !== qb.clientName ||
        qa.concept !== qb.concept ||
        qa.whatsapp !== qb.whatsapp ||
        qa.date !== qb.date ||
        itemsA !== itemsB
      ) {
        return false;
      }
    }
    return true;
  };

  const [authQuotes, setAuthQuotes] = useState<Quote[]>(() => {
    const localQ1 = loadFromStorage<Quote[]>('mvl_quotes', []);
    const localQ2 = loadFromStorage<Quote[]>('mvl_quotes_ii', []);
    return mergeQuoteSources(localQ2, localQ1);
  });
  const [authSubFilter, setAuthSubFilter] = useState<'all' | 'pending' | 'authorized'>('all');
  const [authViewTab, setAuthViewTab] = useState<'quotes' | 'notifications'>('quotes');
  const [authNotifFilter, setAuthNotifFilter] = useState<'all' | 'unread' | 'authorized'>('all');
  const [authQuoteSearch, setAuthQuoteSearch] = useState('');
  const [authNotifSearch, setAuthNotifSearch] = useState('');
  const [isSyncingAuthQuotes, setIsSyncingAuthQuotes] = useState(false);
  const [downloadingAuthQuoteId, setDownloadingAuthQuoteId] = useState<string | null>(null);
  const [inspectingAuthQuote, setInspectingAuthQuote] = useState<Quote | null>(null);
  const [authActionToast, setAuthActionToast] = useState<{ type: 'success' | 'info' | 'warning'; text: string } | null>(null);
  const [recentlyCreatedQuoteId, setRecentlyCreatedQuoteId] = useState<string | null>(null);
  const [sentForAuthModalQuote, setSentForAuthModalQuote] = useState<Quote | null>(() => {
    const cached = loadFromStorage<Quote | null>('mvl_recent_quote_authorization_modal', null);
    if (cached) {
      try {
        localStorage.removeItem('mvl_recent_quote_authorization_modal');
      } catch {}
      return cached;
    }
    return null;
  });
  const [, setNotifTick] = useState(0);
  const [quoteToDelete, setQuoteToDelete] = useState<Quote | null>(null);
  const [isDeletingQuote, setIsDeletingQuote] = useState(false);

  const showAuthToast = useCallback((type: 'success' | 'info' | 'warning', text: string) => {
    setAuthActionToast({ type, text });
    window.setTimeout(() => {
      setAuthActionToast(prev => (prev?.text === text ? null : prev));
    }, 4500);
  }, []);

  const handleExecuteDeleteQuote = async (target: Quote) => {
    if (!target) return;
    setIsDeletingQuote(true);
    try {
      const res = await deleteQuotesFromSupabase([{ id: target.id, folNum: target.folNum }]);
      if (res.success) {
        setAuthQuotes(prev => prev.filter(q => q.id !== target.id && (!target.folNum || q.folNum !== target.folNum)));
        if (inspectingAuthQuote && (inspectingAuthQuote.id === target.id || inspectingAuthQuote.folNum === target.folNum)) {
          setInspectingAuthQuote(null);
        }
        showAuthToast('success', `🗑️ Cotización ${target.folNum || target.id} eliminada permanentemente.`);
        setQuoteToDelete(null);
      } else {
        showAuthToast('warning', `⚠️ No se pudo eliminar la cotización: ${res.error || 'Error desconocido'}`);
      }
    } catch (err: any) {
      console.error('[CoordinatorDashboard] Error eliminando cotización:', err);
      showAuthToast('warning', `⚠️ Ocurrió un error al eliminar: ${err?.message || 'Intente nuevamente'}`);
    } finally {
      setIsDeletingQuote(false);
    }
  };

  const doesQuoteBelongToCoordinator = useCallback((q: Quote): boolean => {
    const activeUser = currentUser || getCurrentUser();
    // Administrators see all quotes created by all coordinators
    if (activeUser && normalizeUserRole(activeUser.role) === 'admin') return true;
    if (!activeUser) return true;

    const myUsername = (activeUser.username || '').toLowerCase().trim();
    const myName = (activeUser.name || '').toLowerCase().trim();
    const myId = (activeUser.id || '').toLowerCase().trim();

    if (q.createdById && myId && q.createdById.toLowerCase().trim() === myId) return true;
    if (q.createdByUsername && myUsername && q.createdByUsername.toLowerCase().trim() === myUsername) return true;

    const qAgent = (q.agentName || '').toLowerCase().trim();
    if (qAgent && myName && (qAgent.includes(myName) || myName.includes(qAgent))) return true;
    if (qAgent && myUsername && qAgent.includes(myUsername)) return true;

    const sigName = (q.corporateSignature?.name || '').toLowerCase().trim();
    if (sigName && myName && (sigName.includes(myName) || myName.includes(sigName))) return true;

    return false;
  }, [currentUser]);

  const syncAuthQuotesFromCloud = useCallback(async (showSpinner = false) => {
    if (showSpinner) setIsSyncingAuthQuotes(true);
    try {
      const localQ1 = loadFromStorage<Quote[]>('mvl_quotes', []);
      const localQ2 = loadFromStorage<Quote[]>('mvl_quotes_ii', []);
      const [cloudQ1, cloudQ2] = await Promise.all([
        fetchQuotesFromSupabase().catch(() => [] as Quote[]),
        fetchQuotesIIFromSupabase().catch(() => [] as Quote[]),
      ]);
      const allCloud = [...(cloudQ1 || []), ...(cloudQ2 || [])];
      const allLocal = [...localQ1, ...localQ2];
      const combined = mergeQuoteSources(allCloud, allLocal);
      setAuthQuotes(prev => (areQuotesEqual(prev, combined) ? prev : combined));
      setInspectingAuthQuote(prev => {
        if (!prev) return null;
        const matched = combined.find(item => item.id === prev.id);
        if (!matched) return prev;
        const prevItemsCount = prev.itemsTable?.length ?? prev.items?.length ?? 0;
        const matchedItemsCount = matched.itemsTable?.length ?? matched.items?.length ?? 0;
        return matched.status !== prev.status ||
          matched.authorizedAt !== prev.authorizedAt ||
          matched.total !== prev.total ||
          matchedItemsCount !== prevItemsCount
          ? matched
          : prev;
      });
    } finally {
      if (showSpinner) setIsSyncingAuthQuotes(false);
    }
  }, [mergeQuoteSources]);

  useEffect(() => {
    const handleQuotesUpdated = (e: Event) => {
      const custom = e as CustomEvent<{ updatedQuote?: Quote; deletedQuoteIds?: string[]; deletedFolios?: string[]; source?: string }>;
      if (custom?.detail?.source === 'cloud_sync') {
        return;
      }
      if (custom?.detail?.deletedQuoteIds && Array.isArray(custom.detail.deletedQuoteIds)) {
        const delIds = custom.detail.deletedQuoteIds;
        setAuthQuotes(prev => prev.filter(item => !delIds.includes(item.id)));
      }
      if (custom?.detail?.updatedQuote) {
        const uq = custom.detail.updatedQuote;
        setAuthQuotes(prev => {
          const idx = prev.findIndex(item => item.id === uq.id);
          if (idx !== -1) {
            const cur = prev[idx];
            const curItems = cur.itemsTable?.length ?? cur.items?.length ?? 0;
            const uqItems = uq.itemsTable?.length ?? uq.items?.length ?? 0;
            if (cur.status === uq.status && cur.authorizedAt === uq.authorizedAt && cur.total === uq.total && curItems === uqItems) {
              return prev;
            }
            const next = [...prev];
            next[idx] = uq;
            return next;
          }
          return [uq, ...prev];
        });
        setInspectingAuthQuote(prev => (prev && prev.id === uq.id ? uq : prev));
      } else {
        syncAuthQuotesFromCloud(false);
      }
    };

    const handleQuoteSentForAuth = (e: Event) => {
      const custom = e as CustomEvent<{ quote?: Quote }>;
      if (custom?.detail?.quote) {
        const q = custom.detail.quote;
        setSentForAuthModalQuote(q);
        setRecentlyCreatedQuoteId(q.id);
        setStatusFilter('quote_authorizations');
        setAuthSubFilter('all');
        setAuthQuotes(prev => {
          const filtered = prev.filter(item => item.id !== q.id);
          return [q, ...filtered];
        });
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    };

    const handleNotificationsUpdated = () => {
      setNotifTick(t => t + 1);
    };

    const handleFocus = () => {
      syncAuthQuotesFromCloud(false);
      fetchNotificationsFromSupabase()
        .then(() => setNotifTick(t => t + 1))
        .catch(() => {});
    };

    const handleAuthModalDismissed = () => {
      setSentForAuthModalQuote(null);
    };

    syncAuthQuotesFromCloud(false);
    fetchNotificationsFromSupabase()
      .then(() => setNotifTick(t => t + 1))
      .catch(() => {});
    window.addEventListener('mvl:quotes-updated', handleQuotesUpdated);
    window.addEventListener('mvl:quote-sent-for-authorization', handleQuoteSentForAuth);
    window.addEventListener('mvl:quote-sent-for-authorization-dismissed', handleAuthModalDismissed);
    window.addEventListener('mvl_notifications_updated', handleNotificationsUpdated);
    window.addEventListener('focus', handleFocus);

    const unsubscribeQuoteSync = subscribeToQuoteSyncEvents(() => {
      syncAuthQuotesFromCloud(false);
      fetchNotificationsFromSupabase()
        .then(() => setNotifTick(t => t + 1))
        .catch(() => {});
    });

    const pollInterval = window.setInterval(() => {
      syncAuthQuotesFromCloud(false);
    }, 25000);

    return () => {
      window.removeEventListener('mvl:quotes-updated', handleQuotesUpdated);
      window.removeEventListener('mvl:quote-sent-for-authorization', handleQuoteSentForAuth);
      window.removeEventListener('mvl:quote-sent-for-authorization-dismissed', handleAuthModalDismissed);
      window.removeEventListener('mvl_notifications_updated', handleNotificationsUpdated);
      window.removeEventListener('focus', handleFocus);
      unsubscribeQuoteSync();
      window.clearInterval(pollInterval);
    };
  }, [syncAuthQuotesFromCloud, setStatusFilter]);

  const handleDownloadAuthorizedPdf = async (q: Quote) => {
    if (!isQuoteAuthorizedStatus(q.status)) {
      showAuthToast('warning', `⏳ La cotización ${q.folNum} aún está pendiente de autorización por Dirección.`);
      return;
    }
    try {
      setDownloadingAuthQuoteId(q.id);
      await downloadQuoteAsPdf(q);
      showAuthToast('success', `✅ Cotización ${q.folNum} descargada en PDF correctamente.`);
    } catch (err) {
      console.error('Error downloading authorized quote PDF:', err);
      showAuthToast('warning', 'Ocurrió un error al generar el PDF. Intenta nuevamente.');
    } finally {
      setDownloadingAuthQuoteId(null);
    }
  };

  const handleShareAuthorizedWhatsApp = async (q: Quote) => {
    if (!isQuoteAuthorizedStatus(q.status)) {
      showAuthToast('warning', `⏳ La cotización ${q.folNum} debe ser autorizada por Dirección antes de compartirse por WhatsApp.`);
      return;
    }
    const wa = buildQuoteWhatsAppUrl(q, clients, currentUser?.name || getCurrentUser()?.name);
    // Download PDF so the sales agent can attach it immediately in WhatsApp
    handleDownloadAuthorizedPdf(q);
    window.open(wa.url, '_blank', 'noopener,noreferrer');
    if (wa.hasClientPhone) {
      showAuthToast('success', `📲 Abriendo WhatsApp del cliente ${q.clientName} (${wa.phoneDisplay}) y descargando PDF ${q.folNum}.`);
    } else {
      showAuthToast('info', `📲 El cliente ${q.clientName} no tiene WhatsApp registrado en el directorio; se abrió WhatsApp para seleccionar contacto y se descargó el PDF.`);
    }
  };

  // Filtered orders
  const filteredOrders = workOrders.filter(o => {
    if (statusFilter === 'all') return true;
    return o.status === statusFilter;
  });

  // Handle Create Work Order
  const handleCreateOT = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEqId) return;

    const selectedEq = equipment.find(eq => eq.id === selectedEqId);
    const selectedTech = staff.find(s => s.id === selectedTechId);
    if (!selectedEq) return;

    const newCode = `OT-${1000 + workOrders.length + 1}`;
    
    // Auto-generate checklists based on type
    const baseChecklist = otType === 'preventive' 
      ? [
          { id: 'c1', task: 'Revisión de niveles de refrigerante y aceite', checked: false },
          { id: 'c2', task: 'Inspección de válvulas y tuberías', checked: false },
          { id: 'c3', task: 'Lectura de controladores de presión', checked: false },
          { id: 'c4', task: 'Limpieza exterior del intercambiador', checked: false }
        ]
      : [
          { id: 'c1', task: 'Diagnóstico de falla reportada por cliente', checked: false },
          { id: 'c2', task: 'Pruebas de componentes eléctricos de control', checked: false },
          { id: 'c3', task: 'Sustitución de refacción averiada', checked: false }
        ];

    const newOT: WorkOrder = {
      id: `ot${Date.now()}`,
      code: newCode,
      equipmentId: selectedEqId,
      clientId: selectedEq.clientId,
      plantId: selectedEq.plantId,
      type: otType,
      status: 'pending',
      scheduledDate,
      engineHours: selectedEq.engineHours,
      assignedTechnicianId: selectedTechId || 's2', // Default to Roberto Sánchez
      assignedTechnicianName: selectedTech?.name || 'Técnico Externo',
      checklist: baseChecklist,
      observations: observations,
      partsUsed: []
    };

    setWorkOrders(prev => [newOT, ...prev]);
    const matchedClient = clients.find(c => c.id === selectedEq.clientId);
    persistWorkOrderToSupabase(newOT, {
      clientName: matchedClient?.name || matchedClient?.companyName,
      equipmentName: `${selectedEq.brand} ${selectedEq.model}`.trim() || selectedEq.name
    });
    setShowCreateModal(false);
    setObservations('');
  };

  // Approve Technical Report (and discount stock!)
  const handleApproveReport = (otId: string) => {
    const ot = workOrders.find(o => o.id === otId);
    if (!ot) return;

    // Deduct stock from global inventory based on pieces used & sync to Supabase
    const updatedInventoryItems: InventoryItem[] = [];
    setInventory(prev => prev.map(inv => {
      const usedPart = ot.partsUsed.find(p => p.itemId === inv.id);
      if (usedPart) {
        const nextInv: InventoryItem = {
          ...inv,
          stock: Math.max(0, inv.stock - usedPart.quantity)
        };
        updatedInventoryItems.push(nextInv);
        return nextInv;
      }
      return inv;
    }));
    updatedInventoryItems.forEach(item => persistInventoryItemToSupabase(item));

    // Update OT state to completed & approved & sync to Supabase
    const completedOt: WorkOrder = {
      ...ot,
      status: 'completed',
      approvedByCoordinator: true
    };
    setWorkOrders(prev => prev.map(o => (o.id === otId ? completedOt : o)));
    const matchedClient = clients.find(c => c.id === ot.clientId);
    const matchedEq = equipment.find(e => e.id === ot.equipmentId);
    persistWorkOrderToSupabase(completedOt, {
      clientName: matchedClient?.name || matchedClient?.companyName,
      equipmentName: matchedEq ? `${matchedEq.brand} ${matchedEq.model}`.trim() || matchedEq.name : undefined
    });

    // Update equipment technical profile (engine hours, last & next maintenance dates)
    if (setEquipment && ot.equipmentId) {
      let updatedEq: Equipment | null = null;
      setEquipment(prev => prev.map(eq => {
        if (eq.id === ot.equipmentId) {
          const nowIso = new Date().toISOString().split('T')[0];
          const nextDate = new Date(Date.now() + 90 * 86400000).toISOString().split('T')[0];
          updatedEq = {
            ...eq,
            engineHours: ot.engineHours && ot.engineHours > 0 ? ot.engineHours : eq.engineHours,
            lastMaintenance: nowIso,
            nextMaintenance: nextDate
          };
          return updatedEq;
        }
        return eq;
      }));
      if (updatedEq) persistEquipmentToSupabase(updatedEq);
    }
  };

  // Render Pop-Up modal indicating that the quotation has been sent for authorization
  const renderSentForAuthModal = () => {
    if (!sentForAuthModalQuote || typeof document === 'undefined') return null;
    if (document.getElementById('global-quote-sent-for-auth-modal')) return null;
    return createPortal(
      <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200">
        <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200 text-left">
          <div className="p-5 bg-gradient-to-r from-[#0196C1] to-[#017fa4] text-white flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0 shadow-xs">
                <CheckCircle2 className="w-6 h-6 text-white" />
              </div>
              <div>
                <h3 className="font-black text-base leading-tight">¡Cotización Enviada para su Autorización!</h3>
                <p className="text-xs text-cyan-100 mt-0.5 font-medium">
                  Folio: <span className="font-black text-white">{sentForAuthModalQuote.folNum}</span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSentForAuthModalQuote(null)}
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
                <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <span>Los botones de WhatsApp y Descargar PDF se habilitarán automáticamente en cuanto el Administrador autorice la cotización.</span>
              </div>
              <p className="text-[11px] text-emerald-800 font-semibold flex items-center gap-1.5 pt-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                Recibirás una notificación y alerta sonora en tiempo real en cuanto sea autorizada.
              </p>
              <div className="pt-1">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-900 text-[11px] font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" /> Registrada correctamente en la nube (Supabase)
                </span>
              </div>
            </div>

            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500 font-semibold">Cliente:</span>
                <span className="font-bold text-slate-800">{sentForAuthModalQuote.clientName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 font-semibold">Concepto:</span>
                <span className="font-bold text-slate-800 truncate max-w-[220px]" title={sentForAuthModalQuote.concept}>
                  {sentForAuthModalQuote.concept}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 font-semibold">Partidas:</span>
                <span className="font-bold text-slate-800">{sentForAuthModalQuote.itemsTable?.length || (sentForAuthModalQuote as any).items?.length || 0}</span>
              </div>
              <div className="flex justify-between pt-1 border-t border-slate-200">
                <span className="text-slate-700 font-bold">Total Cotizado (con IVA):</span>
                <span className="font-black text-[#0196C1]">
                  ${sentForAuthModalQuote.total.toLocaleString('es-MX', { minimumFractionDigits: 2 })} {sentForAuthModalQuote.currency || 'MXN'}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSentForAuthModalQuote(null)}
              className="w-full py-3 px-4 bg-[#0196C1] hover:bg-[#017fa4] active:scale-[0.99] text-white text-xs font-black uppercase tracking-wider rounded-xl cursor-pointer shadow-md shadow-[#0196C1]/20 transition-all flex items-center justify-center gap-2"
            >
              <Award className="w-4 h-4 text-amber-300" />
              <span>Entendido / Ver en Estatus de Cotizaciones</span>
            </button>
          </div>
        </div>
      </div>,
      document.body
    );
  };

  // Render Confirmation Modal for Deleting Quotation
  const renderDeleteQuoteModal = () => {
    if (!quoteToDelete || typeof document === 'undefined') return null;
    return createPortal(
      <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200">
        <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200 text-left">
          <div className="p-5 bg-gradient-to-r from-rose-600 to-rose-700 text-white flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0 shadow-xs">
                <Trash2 className="w-6 h-6 text-white" />
              </div>
              <div>
                <h3 className="font-black text-base leading-tight">¿Eliminar Cotización?</h3>
                <p className="text-xs text-rose-100 mt-0.5 font-medium">
                  Folio: <span className="font-black text-white">{quoteToDelete.folNum || quoteToDelete.id}</span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                if (!isDeletingQuote) setQuoteToDelete(null);
              }}
              disabled={isDeletingQuote}
              className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white cursor-pointer transition-colors disabled:opacity-50"
              title="Cerrar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 space-y-4">
            <div className="p-3.5 bg-rose-50/70 border border-rose-200 rounded-xl space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-slate-500 uppercase">Cliente:</span>
                <span className="text-xs font-bold text-slate-800 text-right truncate max-w-[240px]">
                  {quoteToDelete.clientName || 'Cliente General'}
                </span>
              </div>
              {quoteToDelete.concept && (
                <div className="flex items-start justify-between gap-2 pt-1.5 border-t border-rose-100">
                  <span className="text-[10px] font-bold text-slate-500 uppercase shrink-0">Concepto:</span>
                  <span className="text-[11px] text-slate-700 font-medium text-right line-clamp-2">
                    {quoteToDelete.concept}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between pt-1.5 border-t border-rose-100">
                <span className="text-[10px] font-bold text-slate-500 uppercase">Total Cotizado:</span>
                <span className="text-sm font-black text-slate-900">
                  ${(quoteToDelete.total || 0).toLocaleString('es-MX', { minimumFractionDigits: 2 })} {quoteToDelete.currency || 'MXN'}
                </span>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed font-normal">
              Esta acción eliminará de forma permanente la cotización tanto de tu panel como de la base de datos central en la nube (Supabase). No se podrá recuperar.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setQuoteToDelete(null)}
                disabled={isDeletingQuote}
                className="px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => handleExecuteDeleteQuote(quoteToDelete)}
                disabled={isDeletingQuote}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-rose-600 hover:bg-rose-700 active:scale-[0.99] text-white text-xs font-black uppercase tracking-wider rounded-xl cursor-pointer shadow-md shadow-rose-600/20 transition-all disabled:opacity-50"
              >
                <Trash2 className="w-4 h-4" />
                <span>{isDeletingQuote ? 'Eliminando...' : 'Sí, Eliminar Permanentemente'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>,
      document.body
    );
  };

  // Navigation header for Coordinator
  const navHeader = (
    <div className="bg-white p-2.5 rounded-2xl border border-slate-200/90 shadow-xs flex flex-wrap items-center gap-1.5 mb-6">
      <button
        type="button"
        onClick={() => setStatusFilter('commercial_panel')}
        className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
          statusFilter === 'commercial_panel' 
            ? 'bg-[#0196C1] text-white shadow-xs' 
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
        }`}
      >
        <Star className="w-4 h-4 text-amber-400 fill-amber-300" />
        <span>Panel Comercial & Prioridades</span>
      </button>

      <button
        type="button"
        onClick={() => setStatusFilter('customer_kits')}
        className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
          statusFilter === 'customer_kits' 
            ? 'bg-[#00A2E8] text-white shadow-xs' 
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
        }`}
      >
        <Wrench className="w-4 h-4 text-sky-400" />
        <span>2. Kit de Clientes</span>
      </button>

      <button
        type="button"
        onClick={() => setStatusFilter('catalog')}
        className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
          statusFilter === 'catalog' 
            ? 'bg-indigo-600 text-white shadow-xs' 
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
        }`}
      >
        <Package className="w-4 h-4 text-indigo-300" />
        <span>3. Catálogo de Equipos y Refacciones</span>
      </button>

      <button
        type="button"
        onClick={() => setStatusFilter('quotes_ii')}
        className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
          statusFilter === 'quotes_ii' 
            ? 'bg-amber-600 text-white shadow-xs' 
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-amber-300/50'
        }`}
      >
        <Sparkles className="w-4 h-4 text-amber-400" />
        <span>⚡ Cotizaciones II (Industrial)</span>
      </button>

      <button
        type="button"
        onClick={() => setStatusFilter('pending')}
        className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
          ['pending', 'in_progress', 'review', 'completed'].includes(statusFilter)
            ? 'bg-slate-800 text-white shadow-xs' 
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
        }`}
      >
        <Clock className="w-4 h-4 text-amber-400" />
        <span>4. Órdenes de Trabajo OT ({workOrders.length})</span>
      </button>

      <button
        type="button"
        onClick={() => setStatusFilter('quote_authorizations')}
        className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
          statusFilter === 'quote_authorizations' 
            ? 'bg-amber-600 text-white shadow-xs' 
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-amber-300/50'
        }`}
      >
        <Award className="w-4 h-4 text-amber-400" />
        <span>Estatus de Cotizaciones</span>
      </button>

      <div className="ml-auto flex items-center gap-2">
        <button
          type="button"
          onClick={() => setStatusFilter('notifications')}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            statusFilter === 'notifications' 
              ? 'bg-[#0196C1] text-white shadow-xs' 
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-slate-200'
          }`}
        >
          <Bell className="w-4 h-4 text-cyan-300" />
          <span>Notificaciones</span>
        </button>
        <button
          type="button"
          onClick={() => setStatusFilter('tutorial')}
          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            statusFilter === 'tutorial' 
              ? 'bg-[#0196C1] text-white shadow-xs' 
              : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>Guía</span>
        </button>
      </div>
    </div>
  );

  if (statusFilter === 'commercial_panel') {
    const quotes = authQuotes.filter(doesQuoteBelongToCoordinator);
    const openQuotes = quotes.filter(q => q.status === 'sent' || q.status === 'draft' || q.status === 'pendiente_revision');
    const closedSalesTotal = quotes.filter(q => q.status === 'approved' || q.status === 'autorizada').reduce((acc, q) => acc + q.total, 0);

    return (
      <div className="space-y-6 text-left">
        {/* Banner header */}
        <div className="bg-gradient-to-r from-slate-900 via-[#1e1e1f] to-[#282829] text-white p-6 rounded-2xl shadow-lg border-l-4 border-[#0196C1] flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div className="space-y-1">
            <span className="text-[10px] font-black uppercase text-amber-400 tracking-wider bg-amber-400/20 px-2.5 py-1 rounded-lg">
              Asesor Comercial / Nivel Operativo
            </span>
            <h2 className="text-xl font-black text-white">Panel Comercial & Control Diario de Ventas</h2>
            <p className="text-xs text-slate-300">
              Prioridades del día, control de visitas, seguimientos comerciales y solicitudes de procesos especiales.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              alert('📊 Reporte Comercial Mensual generado correctamente. Descargando resumen ejecutivo de cotizaciones y visitas.');
            }}
            className="px-4 py-2.5 bg-[#0196C1] hover:bg-[#017fa4] text-white text-xs font-bold rounded-xl shadow-md cursor-pointer transition-all flex items-center gap-2"
          >
            <FileText className="w-4 h-4" /> Generar Reporte Mensual
          </button>
        </div>

        {/* Control Diario Ventas (Metrics Grid) */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs space-y-1">
            <span className="text-[10px] font-black text-slate-400 uppercase">Visitas de Semana</span>
            <p className="text-2xl font-black text-slate-800">3 <span className="text-xs font-normal text-slate-400">/ Meta 5</span></p>
            <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden mt-1">
              <div className="bg-[#0196C1] h-full w-3/5" />
            </div>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs space-y-1">
            <span className="text-[10px] font-black text-amber-600 uppercase">Seguimiento Para Hoy</span>
            <p className="text-2xl font-black text-amber-700">2 <span className="text-xs font-normal text-slate-400">citas / avisos</span></p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs space-y-1">
            <span className="text-[10px] font-black text-sky-600 uppercase">Cotizaciones Abiertas</span>
            <p className="text-2xl font-black text-[#0196C1]">{openQuotes.length}</p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs space-y-1">
            <span className="text-[10px] font-black text-emerald-600 uppercase">Ventas Cerradas</span>
            <p className="text-2xl font-black text-emerald-700">${closedSalesTotal.toLocaleString('es-MX', { maximumFractionDigits: 0 })} MXN</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Prioridades del Día */}
          <div className="md:col-span-2 space-y-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
              <div className="flex justify-between items-center pb-3 border-b border-slate-100">
                <h3 className="text-sm font-black text-slate-800 flex items-center gap-2">
                  <Star className="w-4 h-4 text-amber-500 fill-amber-400" /> Prioridades del Día & Seguimientos
                </h3>
                <div className="flex gap-1.5 text-[11px]">
                  <span className="px-2.5 py-1 bg-amber-50 text-amber-800 font-bold rounded-lg border border-amber-200">Semanal</span>
                  <span className="px-2.5 py-1 bg-slate-50 text-slate-600 font-bold rounded-lg border border-slate-200">15 Días</span>
                  <span className="px-2.5 py-1 bg-slate-50 text-slate-600 font-bold rounded-lg border border-slate-200">Mensual</span>
                </div>
              </div>

              <div className="space-y-3">
                <div className="p-3.5 bg-amber-50/60 rounded-xl border border-amber-200 flex items-start gap-3">
                  <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="text-xs space-y-1">
                    <span className="font-bold text-amber-900 block">Prioridad 1: Cotizaciones sin respuesta (&gt;3 días)</span>
                    <p className="text-slate-600">Revisar estatus con Grupo Industrial Monterrey (Folio COT-2026-001) y enviar recordatorio de seguimiento.</p>
                  </div>
                </div>

                <div className="p-3.5 bg-sky-50/60 rounded-xl border border-sky-200 flex items-start gap-3">
                  <Calendar className="w-5 h-5 text-[#0196C1] shrink-0 mt-0.5" />
                  <div className="text-xs space-y-1">
                    <span className="font-bold text-sky-900 block">Visita Programada para Hoy (10:00 hrs)</span>
                    <p className="text-slate-600">CDI Corte y Doblez Industrial — Levantamiento técnico para compresor de tornillo.</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Solicitudes y Procesos */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-3">
              <h3 className="text-sm font-black text-slate-800">Solicitudes y Procesos Comerciales</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    addNotification({
                      title: 'Solicitud Alta CRM / Constancia Fiscal',
                      message: `El asesor comercial solicitó validación de Constancia Fiscal para nuevo cliente ante Socios y Coordinación de Ventas.`,
                      type: 'quote_pending',
                      targetRole: 'admin'
                    });
                    alert('✅ Solicitud enviada al Coordinador y Socios para verificación de Constancia Fiscal.');
                  }}
                  className="p-4 bg-slate-50 hover:bg-slate-100 rounded-xl border border-slate-200 text-left cursor-pointer transition-all space-y-1"
                >
                  <span className="text-xs font-black text-slate-900 block flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-[#0196C1]" /> Solicitud Nuevo Cliente Alta CRM
                  </span>
                  <p className="text-[11px] text-slate-500">Mandar alerta a Coordinador & Socios para verificar datos con Constancia Fiscal.</p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    addNotification({
                      title: 'Solicitud de Campaña de Mercado y Publicidad',
                      message: `El asesor comercial solicitó apoyo con campaña de mercado y publicidad digital.`,
                      type: 'general',
                      targetRole: 'admin'
                    });
                    alert('📢 Solicitud de campaña de marketing enviada con éxito.');
                  }}
                  className="p-4 bg-slate-50 hover:bg-slate-100 rounded-xl border border-slate-200 text-left cursor-pointer transition-all space-y-1"
                >
                  <span className="text-xs font-black text-slate-900 block flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-amber-500" /> Solicitud de Campañas & Marketing
                  </span>
                  <p className="text-[11px] text-slate-500">Requerir apoyo para prospección, mercado y publicidad.</p>
                </button>
              </div>
            </div>
          </div>

          {/* Acciones Rápidas */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs h-fit space-y-4">
            <h3 className="text-sm font-black text-slate-800 flex items-center gap-1.5">
              <Zap className="w-4 h-4 text-amber-500" /> Acciones Rápidas
            </h3>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => setStatusFilter('quotes_ii')}
                className="w-full py-2.5 px-4 bg-[#0196C1] hover:bg-[#017fa4] text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer flex items-center justify-between"
              >
                <span>+ Nueva Cotización</span>
                <span className="text-[10px] bg-white/20 px-2 py-0.5 rounded">Con Seguimiento</span>
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('agenda')}
                className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer flex items-center justify-between"
              >
                <span>📅 Registrar Visita</span>
                <span className="text-[10px] bg-white/20 px-2 py-0.5 rounded">Con Cita</span>
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('commercial_panel')}
                className="w-full py-2.5 px-4 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer flex items-center justify-between"
              >
                <span>⭐ Mis Pendientes</span>
                <span className="text-[10px] bg-amber-400 text-slate-900 font-bold px-2 py-0.5 rounded">2 Activos</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (statusFilter === 'quote_authorizations' || statusFilter === 'notifications') {
    const isExplicitNotifTab = statusFilter === 'notifications';
    const activeTab = isExplicitNotifTab ? 'notifications' : authViewTab;

    // Scoped quotes: Admin sees all coordinators' quotes, coordinator sees strictly their own
    const scopedAuthQuotes = authQuotes.filter(doesQuoteBelongToCoordinator);

    const activeUser = currentUser || getCurrentUser();
    const isMasterAdmin = activeUser && normalizeUserRole(activeUser.role) === 'admin';
    const myUsername = (activeUser?.username || '').toLowerCase().trim();
    const myName = (activeUser?.name || '').toLowerCase().trim();

    const allCoordinatorNotifs = getStoredNotifications().filter(n => {
      if (n.type === 'quote_pending') return false;
      const isTargetCoordinator = n.targetRole === 'coordinator' || n.targetRole === 'all' || !n.targetRole;
      if (!isTargetCoordinator) return false;
      if (isMasterAdmin) return true; // Admins see all

      // 1. Target username match
      if (n.targetUsername) {
        const tUser = n.targetUsername.toLowerCase().trim();
        if (myUsername && tUser === myUsername) return true;
        if (myName && tUser === myName) return true;
        return false;
      }

      // 2. Creator username match
      if (n.createdByUsername) {
        const cUser = n.createdByUsername.toLowerCase().trim();
        if (myUsername && cUser === myUsername) return true;
        if (myName && cUser === myName) return true;
        return false;
      }

      // 3. Matched quote ownership check
      const matchedQ = authQuotes.find(q => (n.quoteId && q.id === n.quoteId) || (n.quoteFolNum && q.folNum === n.quoteFolNum));
      if (matchedQ) return doesQuoteBelongToCoordinator(matchedQ);

      // 4. Quote notifications with author name check
      if (n.type === 'quote_authorized' || n.type === 'quote_saved') {
        if (n.createdByName && myName && (n.createdByName.toLowerCase().includes(myName) || myName.includes(n.createdByName.toLowerCase()))) return true;
        if (n.createdByName && myUsername && (n.createdByName.toLowerCase().includes(myUsername) || myUsername.includes(n.createdByName.toLowerCase()))) return true;
        return false;
      }

      // Discard quote notifications without author confirmation
      if (n.quoteFolNum || n.quoteId) return false;

      return true;
    });

    const unreadNotifsCount = allCoordinatorNotifs.filter(n => !n.read).length;
    const authorizedNotifsCount = allCoordinatorNotifs.filter(n => n.type === 'quote_authorized').length;

    const pendingCount = scopedAuthQuotes.filter(q => !isQuoteAuthorizedStatus(q.status) && q.status !== 'rejected').length;
    const authorizedCount = scopedAuthQuotes.filter(q => isQuoteAuthorizedStatus(q.status)).length;

    const visibleQuotes = scopedAuthQuotes.filter(q => {
      if (authSubFilter === 'pending') {
        if (isQuoteAuthorizedStatus(q.status) || q.status === 'rejected') return false;
      }
      if (authSubFilter === 'authorized') {
        if (!isQuoteAuthorizedStatus(q.status)) return false;
      }
      if (authQuoteSearch.trim()) {
        const qry = authQuoteSearch.toLowerCase().trim();
        const matchesFolio = (q.folNum || '').toLowerCase().includes(qry);
        const matchesClient = (q.clientName || '').toLowerCase().includes(qry);
        const matchesConcept = (q.concept || '').toLowerCase().includes(qry);
        const matchesAgent = (q.agentName || '').toLowerCase().includes(qry);
        if (!matchesFolio && !matchesClient && !matchesConcept && !matchesAgent) return false;
      }
      return true;
    });

    const visibleNotifs = allCoordinatorNotifs.filter(n => {
      if (authNotifFilter === 'unread' && n.read) return false;
      if (authNotifFilter === 'authorized' && n.type !== 'quote_authorized') return false;
      if (authNotifSearch.trim()) {
        const qry = authNotifSearch.toLowerCase().trim();
        const matchesTitle = (n.title || '').toLowerCase().includes(qry);
        const matchesMsg = (n.message || '').toLowerCase().includes(qry);
        const matchesFolio = (n.quoteFolNum || '').toLowerCase().includes(qry);
        const matchesClient = (n.clientName || '').toLowerCase().includes(qry);
        if (!matchesTitle && !matchesMsg && !matchesFolio && !matchesClient) return false;
      }
      return true;
    });

    const findQuoteForNotification = (n: any): Quote | undefined => {
      if (!n) return undefined;
      return scopedAuthQuotes.find(q => (n.quoteId && q.id === n.quoteId) || (n.quoteFolNum && q.folNum === n.quoteFolNum));
    };

    return (
      <div className="bg-white p-3.5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-xs space-y-5 text-left w-full max-w-full overflow-x-hidden">
        {/* Module Header */}
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 pb-4 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-black uppercase text-amber-600 tracking-wider">Módulo de Seguimiento y Autorizaciones</span>
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                En tiempo real
              </span>
              {isMasterAdmin ? (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#0196C1] bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-full">
                  🛡️ Vista Director / Admin (Todas las cotizaciones)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-700 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-full">
                  👤 Mostrando únicamente tus cotizaciones
                </span>
              )}
            </div>
            <h2 className="text-lg sm:text-xl font-black text-slate-800 mt-0.5">Estatus de Cotizaciones y Notificaciones</h2>
            <p className="text-xs text-slate-500">
              {isMasterAdmin 
                ? 'Monitorea todas las cotizaciones autorizadas y pendientes de todos los coordinadores, descarga PDFs oficiales y autoriza expedientes.'
                : 'Monitorea tus cotizaciones autorizadas y pendientes por Dirección, descarga PDFs oficiales, envía por WhatsApp y consulta tu historial.'}
            </p>
          </div>
          <div className="flex flex-col items-start sm:items-end gap-2 self-start sm:self-auto shrink-0">
            <div className="flex items-center gap-2">
              {activeTab === 'notifications' && (
                <button
                  type="button"
                  onClick={() => {
                    markAllNotificationsAsRead('coordinator');
                    setNotifTick(t => t + 1);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shadow-xs"
                >
                  <CheckCheck className="w-3.5 h-3.5 text-cyan-300" />
                  <span>Marcar todas leídas</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => syncAuthQuotesFromCloud(true)}
                disabled={isSyncingAuthQuotes}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-2xs"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncingAuthQuotes ? 'animate-spin text-[#0196C1]' : ''}`} />
                <span>{isSyncingAuthQuotes ? 'Sincronizando...' : 'Actualizar'}</span>
              </button>
            </div>

            {/* Atajo directo para generar una nueva cotización abajo de Actualizar */}
            <button
              type="button"
              onClick={() => setStatusFilter('quotes_ii')}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0196C1] hover:bg-[#017fa4] active:scale-[0.98] text-white rounded-xl text-xs font-black shadow-sm transition-all cursor-pointer tracking-wide"
              title="Generar nueva cotización industrial"
            >
              <Plus className="w-4 h-4 text-white" />
              <span>+ Nueva Cotización</span>
            </button>
          </div>
        </div>

        {/* Primary View Switcher Tabs: Cotizaciones vs Notificaciones */}
        <div className="flex border-b border-slate-200 gap-2 overflow-x-auto no-scrollbar w-full max-w-full pb-1">
          <button
            type="button"
            onClick={() => {
              setAuthViewTab('quotes');
              if (statusFilter === 'notifications') setStatusFilter('quote_authorizations');
            }}
            className={`pb-3 px-3 text-xs font-black transition-all flex items-center gap-2 border-b-2 cursor-pointer ${
              activeTab === 'quotes'
                ? 'border-amber-500 text-amber-600 font-black'
                : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300'
            }`}
          >
            <Award className="w-4 h-4 text-amber-500" />
            <span>Cotizaciones Autorizadas y Pendientes</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
              activeTab === 'quotes' ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600'
            }`}>
              {authQuotes.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setAuthViewTab('notifications');
              if (statusFilter === 'quote_authorizations') {
                // Stay in quote_authorizations filter so url/state is smooth, just viewing notifications tab
              }
            }}
            className={`pb-3 px-3 text-xs font-black transition-all flex items-center gap-2 border-b-2 cursor-pointer ${
              activeTab === 'notifications'
                ? 'border-[#0196C1] text-[#0196C1] font-black'
                : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300'
            }`}
          >
            <Bell className="w-4 h-4 text-cyan-500" />
            <span>Historial de Notificaciones</span>
            {unreadNotifsCount > 0 ? (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500 text-white animate-pulse">
                {unreadNotifsCount} nueva{unreadNotifsCount > 1 ? 's' : ''}
              </span>
            ) : (
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                activeTab === 'notifications' ? 'bg-sky-100 text-sky-800' : 'bg-slate-100 text-slate-600'
              }`}>
                {allCoordinatorNotifs.length}
              </span>
            )}
          </button>
        </div>

        {/* Global Action Toast Notification */}
        {authActionToast && (
          <div
            className={`px-4 py-3 rounded-xl text-xs font-bold border flex items-center justify-between gap-2 ${
              authActionToast.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : authActionToast.type === 'warning'
                ? 'bg-amber-50 border-amber-200 text-amber-800'
                : 'bg-sky-50 border-sky-200 text-sky-800'
            }`}
          >
            <span>{authActionToast.text}</span>
            <button
              type="button"
              onClick={() => setAuthActionToast(null)}
              className="text-[11px] font-black opacity-70 hover:opacity-100 cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        )}

        {/* TAB 1: COTIZACIONES VIEW */}
        {activeTab === 'quotes' && (
          <div className="space-y-4">
            {/* Quick Unread Alert Banner */}
            {unreadNotifsCount > 0 && (
              <div className="bg-sky-50 border border-sky-200 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-sky-900 font-medium">
                  <span className="w-2 h-2 rounded-full bg-[#0196C1] animate-ping" />
                  <Bell className="w-4 h-4 text-[#0196C1] shrink-0" />
                  <span>
                    Tienes <strong>{unreadNotifsCount} notificación{unreadNotifsCount > 1 ? 'es' : ''} nueva{unreadNotifsCount > 1 ? 's' : ''}</strong> sobre cotizaciones autorizadas o avisos operativos.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setAuthViewTab('notifications')}
                  className="px-3 py-1.5 bg-[#0196C1] hover:bg-[#017fa4] text-white font-bold rounded-lg transition-colors cursor-pointer shrink-0 text-xs self-start sm:self-auto"
                >
                  Ver Historial de Notificaciones →
                </button>
              </div>
            )}

            {/* Sub-filters and Search Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAuthSubFilter('all')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                    authSubFilter === 'all'
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  Todas ({authQuotes.length})
                </button>
                <button
                  type="button"
                  onClick={() => setAuthSubFilter('authorized')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                    authSubFilter === 'authorized'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Autorizadas ({authorizedCount})
                </button>
                <button
                  type="button"
                  onClick={() => setAuthSubFilter('pending')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                    authSubFilter === 'pending'
                      ? 'bg-amber-500 text-white shadow-xs'
                      : 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  Pendientes ({pendingCount})
                </button>
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={authQuoteSearch}
                  onChange={e => setAuthQuoteSearch(e.target.value)}
                  placeholder="Buscar por folio, cliente o concepto..."
                  className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-[#0196C1]"
                />
              </div>
            </div>

            {/* Quotes List Cards */}
            <div className="space-y-3">
              {visibleQuotes.length === 0 ? (
                <div className="p-12 text-center text-slate-400 text-xs italic bg-slate-50/50 rounded-xl border border-dashed border-slate-200">
                  No hay cotizaciones registradas con el filtro o búsqueda actual.
                </div>
              ) : (
                visibleQuotes.map(q => {
                  const isAuthorized = isQuoteAuthorizedStatus(q.status);
                  const isPending = !isAuthorized && q.status !== 'rejected';
                  const waInfo = resolveClientWhatsApp(q, clients);
                  const isThisDownloading = downloadingAuthQuoteId === q.id;

                  const isRecent = recentlyCreatedQuoteId === q.id;

                  return (
                    <div
                      key={q.id}
                      className={`p-4 rounded-xl border transition-all flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 ${
                        isRecent
                          ? 'bg-amber-50/95 border-[#0196C1] ring-2 ring-[#0196C1]/40 shadow-md'
                          : isAuthorized
                          ? 'bg-emerald-50/35 border-emerald-200/90 hover:border-emerald-300 shadow-xs'
                          : isPending
                          ? 'bg-amber-50/60 border-amber-200'
                          : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="space-y-1.5 flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-black text-[#0196C1] uppercase bg-sky-100 px-2 py-0.5 rounded">{q.folNum}</span>
                          <span className="text-xs font-bold text-slate-800">{q.clientName}</span>
                          {isRecent && (
                            <span className="text-[9px] font-black uppercase bg-emerald-600 text-white px-2 py-0.5 rounded shadow-xs flex items-center gap-1 animate-pulse">
                              ✨ Recién Registrada
                            </span>
                          )}
                          {isPending ? (
                            <span className="text-[9px] font-black uppercase bg-amber-100 text-amber-800 px-2 py-0.5 rounded">⏳ Pendiente de autorización Admin</span>
                          ) : isAuthorized ? (
                            <>
                              <span className="text-[9px] font-black uppercase bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">✅ Autorizada por Admin</span>
                              {formatQuoteAuthorizationDateTime(q.authorizedAt) && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-white border border-emerald-200 px-2 py-0.5 rounded">
                                  <Clock className="w-3 h-3 shrink-0" />
                                  {formatQuoteAuthorizationDateTime(q.authorizedAt)}
                                </span>
                              )}
                            </>
                          ) : (
                            <span className="text-[9px] font-black uppercase bg-slate-100 text-slate-800 px-2 py-0.5 rounded">{q.status}</span>
                          )}
                          {Boolean(waInfo.cleanDigits) && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-white border border-emerald-200 px-2 py-0.5 rounded">
                              <Phone className="w-3 h-3" />
                              WA: {waInfo.display}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-700 font-medium">{q.concept}</p>
                        <p className="text-[11px] text-slate-500">
                          Total: <strong className="text-slate-800">${(q.total || 0).toLocaleString('es-MX', { minimumFractionDigits: 2 })} {q.currency || 'MXN'}</strong>
                          {' • '}Asesor: {q.agentName || 'Ventas'}
                          {q.date ? ` • Fecha: ${q.date}` : ''}
                        </p>
                      </div>

                      {/* Action Buttons */}
                      <div className="flex flex-wrap items-center gap-2 shrink-0 w-full lg:w-auto justify-end">
                        <button
                          type="button"
                          onClick={() => setInspectingAuthQuote(q)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                          title="Ver cotización completa y partidas"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#0196C1]" />
                          Ver Detalle
                        </button>

                        {isAuthorized ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleDownloadAuthorizedPdf(q)}
                              disabled={isThisDownloading}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0196C1] hover:bg-[#017fa4] text-white rounded-xl text-xs font-black shadow-xs transition-all cursor-pointer disabled:opacity-60"
                              title={`Descargar PDF oficial de ${q.folNum}`}
                            >
                              <Download className={`w-3.5 h-3.5 ${isThisDownloading ? 'animate-bounce' : ''}`} />
                              {isThisDownloading ? 'Generando...' : 'Descargar PDF'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleShareAuthorizedWhatsApp(q)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black shadow-xs transition-all cursor-pointer"
                              title={
                                waInfo.cleanDigits
                                  ? `Enviar cotización por WhatsApp al cliente (${waInfo.display})`
                                  : 'Abrir WhatsApp para compartir cotización con el cliente'
                              }
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              WhatsApp Cliente
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => showAuthToast('warning', `⏳ La cotización ${q.folNum} aún requiere autorización de Dirección para habilitar la descarga de PDF oficial.`)}
                              className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-400 border border-slate-200 rounded-xl text-xs font-bold cursor-pointer"
                              title="Requiere autorización por Administración"
                            >
                              <Lock className="w-3.5 h-3.5 text-amber-500" />
                              PDF Bloqueado
                            </button>
                            <button
                              type="button"
                              onClick={() => showAuthToast('warning', `⏳ La cotización ${q.folNum} debe ser autorizada por Dirección antes de poder enviarse por WhatsApp al cliente.`)}
                              className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-400 border border-slate-200 rounded-xl text-xs font-bold cursor-pointer"
                              title="Requiere autorización por Administración"
                            >
                              <Lock className="w-3.5 h-3.5 text-amber-500" />
                              WhatsApp Bloqueado
                            </button>
                          </>
                        )}

                        <button
                          type="button"
                          onClick={() => setQuoteToDelete(q)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-rose-50 text-rose-600 hover:text-rose-700 border border-rose-200 hover:border-rose-300 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                          title={`Eliminar cotización ${q.folNum || ''}`}
                        >
                          <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                          Eliminar
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* TAB 2: HISTORIAL DE NOTIFICACIONES VIEW */}
        {activeTab === 'notifications' && (
          <div className="space-y-4">
            {/* Sub-filters and Search Bar for Notifications */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAuthNotifFilter('all')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                    authNotifFilter === 'all'
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  Todas ({allCoordinatorNotifs.length})
                </button>
                <button
                  type="button"
                  onClick={() => setAuthNotifFilter('unread')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                    authNotifFilter === 'unread'
                      ? 'bg-rose-600 text-white shadow-xs'
                      : 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
                  }`}
                >
                  <Bell className="w-3.5 h-3.5" />
                  No Leídas ({unreadNotifsCount})
                </button>
                <button
                  type="button"
                  onClick={() => setAuthNotifFilter('authorized')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                    authNotifFilter === 'authorized'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Solo Autorizaciones ({authorizedNotifsCount})
                </button>
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={authNotifSearch}
                  onChange={e => setAuthNotifSearch(e.target.value)}
                  placeholder="Buscar en notificaciones..."
                  className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-[#0196C1]"
                />
              </div>
            </div>

            {/* Notifications Feed */}
            <div className="space-y-3">
              {visibleNotifs.length === 0 ? (
                <div className="p-12 text-center text-slate-400 text-xs italic bg-slate-50/50 rounded-xl border border-dashed border-slate-200">
                  No hay notificaciones registradas con los filtros seleccionados.
                </div>
              ) : (
                visibleNotifs.map(n => {
                  const matchedQ = findQuoteForNotification(n);
                  const isAuthNotif = n.type === 'quote_authorized';

                  return (
                    <div
                      key={n.id}
                      className={`p-4 rounded-xl border transition-all flex flex-col sm:flex-row items-start gap-3.5 ${
                        n.read
                          ? 'bg-slate-50/70 border-slate-200 opacity-90'
                          : isAuthNotif
                          ? 'bg-emerald-50/60 border-emerald-300 shadow-xs ring-1 ring-emerald-400/30'
                          : 'bg-sky-50/70 border-sky-200 shadow-xs'
                      }`}
                    >
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        isAuthNotif
                          ? 'bg-emerald-100 text-emerald-700'
                          : n.type === 'quote_saved'
                          ? 'bg-sky-100 text-[#0196C1]'
                          : n.type === 'quote_pending'
                          ? 'bg-amber-100 text-amber-700'
                          : 'bg-slate-100 text-slate-700'
                      }`}>
                        {isAuthNotif ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                        ) : n.type === 'quote_saved' ? (
                          <FileCheck className="w-5 h-5 text-[#0196C1]" />
                        ) : (
                          <FileText className="w-5 h-5" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-black text-slate-900 uppercase tracking-wide">
                              {n.title}
                            </span>
                            {!n.read && (
                              <span className="text-[9px] font-black uppercase bg-rose-500 text-white px-2 py-0.5 rounded-full">
                                Nueva
                              </span>
                            )}
                            {n.quoteFolNum && (
                              <span className="text-[10px] font-black bg-sky-100 text-sky-800 px-2 py-0.5 rounded">
                                {n.quoteFolNum}
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] font-medium text-slate-400">{n.timestamp}</span>
                        </div>

                        <p className="text-xs text-slate-700 leading-relaxed font-normal">{n.message}</p>

                        {/* Direct Quote Context & Quick Actions */}
                        <div className="flex items-center gap-2 mt-2 pt-2 border-t border-slate-200/60 flex-wrap">
                          {!n.read && (
                            <button
                              type="button"
                              onClick={() => {
                                markNotificationAsRead(n.id);
                                setNotifTick(t => t + 1);
                              }}
                              className="text-[11px] font-bold text-[#0196C1] hover:underline flex items-center gap-1 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" /> Marcar como leída
                            </button>
                          )}

                          {matchedQ && (
                            <>
                              <button
                                type="button"
                                onClick={() => setInspectingAuthQuote(matchedQ)}
                                className="text-[11px] font-black text-slate-700 hover:text-slate-900 bg-white border border-slate-200 hover:bg-slate-50 px-2.5 py-1 rounded-lg flex items-center gap-1 cursor-pointer"
                              >
                                <Eye className="w-3 h-3 text-[#0196C1]" /> Ver Cotización Completa
                              </button>

                              {isQuoteAuthorizedStatus(matchedQ.status) && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleDownloadAuthorizedPdf(matchedQ)}
                                    className="text-[11px] font-black text-white bg-[#0196C1] hover:bg-[#017fa4] px-2.5 py-1 rounded-lg flex items-center gap-1 cursor-pointer shadow-xs"
                                  >
                                    <Download className="w-3 h-3" /> Descargar PDF
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleShareAuthorizedWhatsApp(matchedQ)}
                                    className="text-[11px] font-black text-white bg-emerald-600 hover:bg-emerald-700 px-2.5 py-1 rounded-lg flex items-center gap-1 cursor-pointer shadow-xs"
                                  >
                                    <MessageSquare className="w-3 h-3" /> WhatsApp
                                  </button>
                                </>
                              )}

                              <button
                                type="button"
                                onClick={() => setQuoteToDelete(matchedQ)}
                                className="text-[11px] font-bold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 px-2.5 py-1 rounded-lg flex items-center gap-1 cursor-pointer"
                                title={`Eliminar cotización ${matchedQ.folNum || ''}`}
                              >
                                <Trash2 className="w-3 h-3 text-rose-500" /> Eliminar
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Modal for viewing complete quote details */}
        <QuoteFullDetailModal
          quote={inspectingAuthQuote}
          onClose={() => setInspectingAuthQuote(null)}
          userRole="coordinator"
          isDownloadingPdf={Boolean(inspectingAuthQuote && downloadingAuthQuoteId === inspectingAuthQuote.id)}
          onDownloadPdf={handleDownloadAuthorizedPdf}
          onShareWhatsApp={handleShareAuthorizedWhatsApp}
          onDeleteQuote={(q) => setQuoteToDelete(q)}
        />

        {renderSentForAuthModal()}
        {renderDeleteQuoteModal()}
      </div>
    );
  }

  if (statusFilter === 'quotes' || statusFilter === 'quotes_ii') {
    return (
      <div className="space-y-4">
        <SalesQuoteIIModule
          clients={clients}
          setClients={setClients || (() => {})}
          equipment={equipment}
          setEquipment={setEquipment}
          inventory={inventory}
          setInventory={setInventory}
          staff={staff}
          workOrders={workOrders}
          setWorkOrders={setWorkOrders}
          currentUser={currentUser}
          activeRole="coordinator"
          mode="full"
          onGoToHistory={() => setStatusFilter('quote_authorizations')}
        />
      </div>
    );
  }

  if (statusFilter === 'agenda') {
    return (
      <div className="space-y-4">
        <SalesAgendaModule
          clients={clients}
          agentName={currentUser?.name || getCurrentUser()?.name || staff[0]?.name || 'Asesor MVL'}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      
      {/* Top statistics overview */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div 
          onClick={() => setStatusFilter('pending')}
          className={`bg-white p-4 rounded-xl border border-slate-100 shadow-xs cursor-pointer hover:border-[#0196C1] transition-all ${statusFilter === 'pending' ? 'ring-2 ring-[#0196C1]/20 border-[#0196C1]' : ''}`}
        >
          <div className="flex justify-between items-center">
            <span className="text-xs text-slate-400 font-medium">Asignadas</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-bold text-slate-800 mt-2">
            {workOrders.filter(o => o.status === 'pending').length}
          </p>
        </div>

        <div 
          onClick={() => setStatusFilter('in_progress')}
          className={`bg-white p-4 rounded-xl border border-slate-100 shadow-xs cursor-pointer hover:border-[#0196C1] transition-all ${statusFilter === 'in_progress' ? 'ring-2 ring-[#0196C1]/20 border-[#0196C1]' : ''}`}
        >
          <div className="flex justify-between items-center">
            <span className="text-xs text-slate-400 font-medium">En Campo</span>
            <MapPin className="w-4 h-4 text-sky-500 animate-bounce" />
          </div>
          <p className="text-2xl font-bold text-slate-800 mt-2">
            {workOrders.filter(o => o.status === 'in_progress').length}
          </p>
        </div>

        <div 
          onClick={() => setStatusFilter('review')}
          className={`bg-white p-4 rounded-xl border border-slate-100 shadow-xs cursor-pointer hover:border-[#0196C1] transition-all ${statusFilter === 'review' ? 'ring-2 ring-[#0196C1]/20 border-[#0196C1]' : ''}`}
        >
          <div className="flex justify-between items-center">
            <span className="text-xs text-slate-400 font-medium">Por Aprobar</span>
            <FileCheck className="w-4 h-4 text-orange-500" />
          </div>
          <p className="text-2xl font-bold text-slate-800 mt-2">
            {workOrders.filter(o => o.status === 'review').length}
          </p>
        </div>

        <div 
          onClick={() => setStatusFilter('completed')}
          className={`bg-white p-4 rounded-xl border border-slate-100 shadow-xs cursor-pointer hover:border-[#0196C1] transition-all ${statusFilter === 'completed' ? 'ring-2 ring-[#0196C1]/20 border-[#0196C1]' : ''}`}
        >
          <div className="flex justify-between items-center">
            <span className="text-xs text-slate-400 font-medium">Finalizadas</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-bold text-slate-800 mt-2">
            {workOrders.filter(o => o.status === 'completed').length}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        
        {/* --- Left / Mid Columns: Work Orders and Scheduling --- */}
        <div className="md:col-span-2 space-y-4">
          <div className="flex justify-between items-center bg-white p-4 rounded-xl border border-slate-100 shadow-xs">
            <h3 className="text-sm font-bold text-slate-800">Programa de Órdenes de Trabajo</h3>
            <button
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0196C1] hover:bg-[#017fa4] text-white text-xs font-bold rounded-lg shadow-sm transition-all cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Nueva OT
            </button>
          </div>

          {/* Quick status tabs to filter the list */}
          <div className="hidden lg:flex gap-2 text-xs">
            <button 
              onClick={() => setStatusFilter('all')} 
              className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer ${statusFilter === 'all' ? 'bg-[#0196C1]/10 text-[#0196C1]' : 'bg-white hover:bg-slate-50 border border-slate-100'}`}
            >
              Ver Todo ({workOrders.length})
            </button>
            <button 
              onClick={() => setStatusFilter('pending')} 
              className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer ${statusFilter === 'pending' ? 'bg-[#0196C1]/10 text-[#0196C1]' : 'bg-white hover:bg-slate-50 border border-slate-100'}`}
            >
              Pendientes
            </button>
            <button 
              onClick={() => setStatusFilter('review')} 
              className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer ${statusFilter === 'review' ? 'bg-[#0196C1]/10 text-[#0196C1]' : 'bg-white hover:bg-slate-50 border border-slate-100'}`}
            >
              En Revisión
            </button>
            <button 
              onClick={() => setStatusFilter('tutorial')} 
              className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer flex items-center gap-1 ${statusFilter === 'tutorial' ? 'bg-[#0196C1] text-white font-bold' : 'bg-white hover:bg-slate-50 border border-slate-100 text-slate-700'}`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              Tutorial / Guía
            </button>
          </div>

          {/* Tutorial / Guía view for Coordinator */}
          {statusFilter === 'tutorial' ? (
            <div className="space-y-6 text-left">
              {/* Header Banner */}
              <div className="bg-gradient-to-r from-[#282829] to-slate-800 text-white p-6 rounded-2xl shadow-md border-l-4 border-[#0196C1] flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-2 px-2.5 py-1 bg-[#0196C1]/20 rounded-lg text-[#0196C1] text-xs font-extrabold uppercase tracking-wide">
                    <BookOpen className="w-4 h-4" /> Manual del Rol Coordinador
                  </div>
                  <h2 className="text-xl font-black text-white">Guía de Operaciones y Control de Servicio</h2>
                  <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
                    Aprende el ciclo de vida completo de las Órdenes de Trabajo: desde la creación y asignación a técnicos en campo, hasta la validación de firmas, descuento de inventario y generación de reportes PDF.
                  </p>
                </div>
                <div className="bg-white/10 px-4 py-2.5 rounded-xl border border-white/10 backdrop-blur-xs text-right">
                  <span className="block text-[10px] text-slate-300 uppercase tracking-wider font-semibold">Perfil Activo</span>
                  <span className="text-sm font-bold text-sky-400">Coordinador de Servicio</span>
                </div>
              </div>

              {/* Step by Step Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">

                {/* 1. Monitoreo y Filtros de Estado */}
                <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs space-y-3">
                  <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
                    <div className="w-9 h-9 bg-amber-50 text-amber-600 rounded-xl flex items-center justify-center font-bold">
                      <Clock className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-800">1. Filtrar y Organizar Órdenes de Trabajo</h3>
                      <p className="text-[11px] text-slate-400 font-medium">Visualización en tiempo real del estado de cada servicio</p>
                    </div>
                  </div>
                  <ul className="space-y-2 text-xs text-slate-600 leading-relaxed">
                    <li className="flex items-start gap-2">
                      <span className="w-4 h-4 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">A</span>
                      <span><strong>Asignadas (Pendientes):</strong> Órdenes programadas que aún no han sido iniciadas por el técnico.</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="w-4 h-4 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">B</span>
                      <span><strong>En Campo (Activas):</strong> Compresores en proceso de mantenimiento o revisión técnica activa.</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="w-4 h-4 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">C</span>
                      <span><strong>Por Aprobar (Revisión):</strong> Trabajos terminados por el técnico en espera de tu validación final.</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="w-4 h-4 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">D</span>
                      <span><strong>Finalizadas (Cerradas):</strong> Servicios aprobados, firmados por el cliente y guardados en el historial.</span>
                    </li>
                  </ul>
                </div>

                {/* 2. Crear Nueva Orden de Trabajo */}
                <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs space-y-3">
                  <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
                    <div className="w-9 h-9 bg-[#0196C1]/10 text-[#0196C1] rounded-xl flex items-center justify-center font-bold">
                      <Plus className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-800">2. Crear y Asignar Nueva OT</h3>
                      <p className="text-[11px] text-slate-400 font-medium">Proceso para programar una visita técnica</p>
                    </div>
                  </div>
                  <ol className="space-y-2 text-xs text-slate-600 leading-relaxed list-decimal pl-4">
                    <li>Haz clic en el botón azul <strong>"+ Nueva OT"</strong>.</li>
                    <li>Selecciona el <strong>Tipo de Servicio</strong>: <em>Mantenimiento Preventivo</em> o <em>Reparación Correctiva</em>.</li>
                    <li>Elige el <strong>Equipo / Compresor</strong> de la lista desplegable (se llenará solo el cliente y la planta).</li>
                    <li>Selecciona al <strong>Técnico Responsable</strong> de tu equipo.</li>
                    <li>Indica la <strong>Fecha Programada</strong> y escribe instrucciones especiales para el técnico.</li>
                    <li>Presiona <strong>"Guardar y Asignar OT"</strong>.</li>
                  </ol>
                </div>

                {/* 3. Aprobación y Descuento de Inventario */}
                <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs space-y-3">
                  <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
                    <div className="w-9 h-9 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center font-bold">
                      <CheckCircle2 className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-800">3. Revisión y Aprobación Técnica</h3>
                      <p className="text-[11px] text-slate-400 font-medium">Validación de evidencia y afectación automática de stock</p>
                    </div>
                  </div>
                  <ul className="space-y-2 text-xs text-slate-600 leading-relaxed">
                    <li className="flex items-start gap-2">
                      <span className="w-4 h-4 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">1</span>
                      <span>Cuando el técnico completa el trabajo, la OT aparecerá con el distintivo <strong>"Por Aprobar"</strong>.</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="w-4 h-4 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">2</span>
                      <span>Haz clic en la orden para verificar las fotografías de "Antes y Después", horómetro y firma del cliente.</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="w-4 h-4 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">3</span>
                      <span>Presiona <strong>"Aprobar y Cerrar OT"</strong>. Al hacerlo, el sistema descontará automáticamente del inventario global las refacciones utilizadas (filtros, aceites, sellos).</span>
                    </li>
                  </ul>
                </div>

                {/* 4. Descarga de Reportes PDF */}
                <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs space-y-3">
                  <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
                    <div className="w-9 h-9 bg-purple-50 text-purple-600 rounded-xl flex items-center justify-center font-bold">
                      <Eye className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-800">4. Generar y Descargar Reporte PDF</h3>
                      <p className="text-[11px] text-slate-400 font-medium">Documento oficial con membrete, firmas y fotos</p>
                    </div>
                  </div>
                  <ul className="space-y-2 text-xs text-slate-600 leading-relaxed">
                    <li className="flex items-start gap-2">
                      <span className="w-4 h-4 rounded-full bg-purple-100 text-purple-700 text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">1</span>
                      <span>Ubica cualquier orden en la lista y presiona el ícono de <strong>Ojo / Documento (PDF)</strong>.</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="w-4 h-4 rounded-full bg-purple-100 text-purple-700 text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">2</span>
                      <span>Se abrirá el visor del informe oficial técnico con el logotipo de MVL, datos de la planta, horómetro, lista de cotejo, refacciones e imágenes.</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="w-4 h-4 rounded-full bg-purple-100 text-purple-700 text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">3</span>
                      <span>Presiona <strong>"Imprimir / Guardar PDF"</strong> para entregarlo al cliente por correo o WhatsApp.</span>
                    </li>
                  </ul>
                </div>

              </div>

              {/* Tip box */}
              <div className="bg-sky-50 p-4 rounded-2xl border border-sky-200/60 flex items-start gap-3">
                <Lightbulb className="w-5 h-5 text-[#0196C1] shrink-0 mt-0.5" />
                <div className="text-xs text-sky-900 leading-relaxed">
                  <strong className="block font-bold">Consejo de Coordinación:</strong>
                  Si un cliente reporta una falla urgente desde su portal, la solicitud aparecerá automáticamente en tu panel como una OT de tipo <em>Correctivo</em> asignada para atender a la brevedad.
                </div>
              </div>
            </div>
          ) : (
          /* List of Work Orders */
          <div className="space-y-3">
            {filteredOrders.length === 0 ? (
              <div className="bg-white p-8 rounded-2xl text-center border border-slate-100 text-slate-400 text-xs italic">
                Ninguna orden de servicio bajo esta selección.
              </div>
            ) : (
              filteredOrders.map((ot) => {
                const eq = equipment.find(e => e.id === ot.equipmentId);
                const cl = clients.find(c => c.id === ot.clientId);
                return (
                  <div key={ot.id} className="bg-white p-4 rounded-xl border border-slate-100 shadow-xs space-y-3">
                    <div className="flex justify-between items-start">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-extrabold text-slate-800 text-sm">{ot.code}</span>
                          <span className={`px-2 py-0.5 text-[9px] font-bold rounded-full uppercase ${
                            ot.type === 'preventive' ? 'bg-sky-50 text-sky-700 border border-sky-100' : 'bg-rose-50 text-rose-700 border border-rose-100'
                          }`}>
                            {ot.type === 'preventive' ? 'Preventivo' : 'Correctivo'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 font-semibold">{cl?.name} • {eq?.brand} {eq?.model}</p>
                      </div>

                      {/* Status pill */}
                      <span className={`px-2 py-1 text-[10px] font-bold rounded-lg uppercase ${
                        ot.status === 'pending' ? 'bg-amber-50 text-amber-600' :
                        ot.status === 'in_progress' ? 'bg-sky-50 text-sky-600 animate-pulse' :
                        ot.status === 'review' ? 'bg-orange-50 text-orange-600' : 'bg-emerald-50 text-emerald-600'
                      }`}>
                        {ot.status === 'pending' ? 'Pendiente' :
                         ot.status === 'in_progress' ? 'En Sitio' :
                         ot.status === 'review' ? 'Por Revisar' : 'Aprobada'}
                      </span>
                    </div>

                    <div className="flex justify-between items-center pt-2.5 border-t border-slate-50 text-xs">
                      <div className="text-slate-500 space-y-0.5">
                        <p>Fecha: <span className="font-semibold text-slate-700">{ot.scheduledDate}</span></p>
                        <p>Asignado: <span className="font-semibold text-slate-700">{ot.assignedTechnicianName}</span></p>
                      </div>

                      <div className="flex gap-1.5">
                        {ot.status === 'review' && (
                          <button
                            onClick={() => handleApproveReport(ot.id)}
                            className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold rounded-lg flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3 h-3" /> Aprobar Reporte
                          </button>
                        )}
                        {(ot.status === 'review' || ot.status === 'completed') && (
                          <button
                            onClick={() => onOpenReport(ot)}
                            className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-bold rounded-lg flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" /> Reporte Técnico
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
          )}
        </div>

        {/* --- Right Column: Real-time Field Monitors --- */}
        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-xs h-fit space-y-4">
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
            <UserCheck className="w-4 h-4 text-[#0196C1]" />
            Estatus de Técnicos en Campo
          </h3>
          
          <div className="space-y-3">
            {staff.filter(s => s.role === 'technician').map((tech) => {
              // Find if they have an active work order
              const activeOrder = workOrders.find(o => o.assignedTechnicianId === tech.id && o.status === 'in_progress');
              const isBusy = !!activeOrder;

              return (
                <div key={tech.id} className="p-3 bg-slate-50 rounded-xl border border-slate-100 space-y-2">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-bold text-slate-800">{tech.name}</span>
                    <span className={`w-2.5 h-2.5 rounded-full ${isBusy ? 'bg-sky-500 animate-ping' : 'bg-emerald-500'}`} />
                  </div>

                  <div className="text-[11px] text-slate-500">
                    {isBusy ? (
                      <div className="space-y-1">
                        <p className="text-sky-700 font-semibold flex items-center gap-1">
                          <Clock className="w-3 h-3" /> Trabajando en {activeOrder.code}
                        </p>
                        <p className="text-[10px]">Sitio: Planta del cliente</p>
                      </div>
                    ) : (
                      <p className="text-emerald-700 font-semibold">Disponible para servicio</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* --- Create work order Modal --- */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 text-left border border-slate-100 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-md font-bold text-slate-900">Programar Servicio (OT)</h3>
              <button 
                onClick={() => setShowCreateModal(false)}
                className="text-slate-400 hover:text-slate-600 font-bold cursor-pointer"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleCreateOT} className="space-y-3 text-xs">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Tipo de Orden de Trabajo</label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setOtType('preventive')}
                    className={`flex-1 py-2 rounded-lg font-bold border transition-colors ${otType === 'preventive' ? 'bg-sky-50 border-[#0196C1] text-[#0196C1]' : 'bg-slate-50 text-slate-600 border-slate-200'}`}
                  >
                    Preventiva
                  </button>
                  <button
                    type="button"
                    onClick={() => setOtType('corrective')}
                    className={`flex-1 py-2 rounded-lg font-bold border transition-colors ${otType === 'corrective' ? 'bg-rose-50 border-rose-500 text-rose-600' : 'bg-slate-50 text-slate-600 border-slate-200'}`}
                  >
                    Correctiva (Falla)
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Seleccionar Máquina del Cliente</label>
                <select
                  value={selectedEqId}
                  onChange={(e) => setSelectedEqId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none"
                >
                  {equipment.map(eq => {
                    const cl = clients.find(c => c.id === eq.clientId);
                    return (
                      <option key={eq.id} value={eq.id}>
                        [{cl?.name.substring(0, 15)}] {eq.brand} {eq.model} (S/N: {eq.serialNumber})
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Asignar Técnico Responsable</label>
                <select
                  value={selectedTechId}
                  onChange={(e) => setSelectedTechId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none"
                >
                  <option value="">Seleccione un técnico...</option>
                  {staff.filter(s => s.role === 'technician' && s.active).map(s => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Fecha Programada</label>
                  <input
                    type="date"
                    value={scheduledDate}
                    onChange={(e) => setScheduledDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Instrucciones / Notas Técnicas</label>
                <textarea
                  placeholder="ej. Revisar ruidos extraños en válvula solenoide..."
                  value={observations}
                  onChange={(e) => setObservations(e.target.value)}
                  rows={2}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2 bg-[#0196C1] hover:bg-[#017fa4] text-white font-bold rounded-lg transition-colors cursor-pointer"
              >
                Generar y Asignar Orden
              </button>
            </form>
          </div>
        </div>
      )}

      {renderSentForAuthModal()}
      {renderDeleteQuoteModal()}
    </div>
  );
}
