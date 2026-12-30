/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Client, Equipment, InventoryItem, Quote, QuoteItem, Staff, WorkOrder, IssuerPartner, UserAccount, CustomerKitItem } from '../types';
import { INITIAL_ISSUER_PARTNERS, INITIAL_CUSTOMER_KITS, loadFromStorage, saveToStorage, getDeletedRecordIds, unmarkRecordsAsDeleted } from '../mockData';
import {
  persistQuoteIIToSupabase,
  fetchQuotesFromSupabase,
  fetchQuotesIIFromSupabase,
  getNextUniqueQuoteFolio,
  persistClientToSupabase,
  persistEquipmentToSupabase,
  persistInventoryItemToSupabase,
  loadLocalCustomCatalogOptions,
  fetchCustomCatalogOptionsFromSupabase,
  persistCustomCatalogOptionToSupabase,
  CustomCatalogOption,
  CustomCatalogCategory,
  loadLocalUserSignature,
  saveLocalUserSignature,
  fetchUserSignatureFromSupabase,
  persistUserSignatureToSupabase,
  deleteQuotesFromSupabase,
  syncAllQuotesToSupabase,
  fetchSupabaseQuotesCount,
  fetchIssuerPartnersFromSupabase,
  persistIssuerPartnerToSupabase,
  deleteIssuerPartnerFromSupabase
} from '../lib/dataSyncService';
import { getCurrentUser, normalizeUserRole } from '../lib/authService';
import { addNotificationAsync, broadcastQuoteSyncEvent, subscribeToQuoteSyncEvents } from '../lib/notificationStore';
import { playBeepSound } from '../lib/notificationService';
import { DigitalSignaturePad, CorporateSignatureData } from './DigitalSignaturePad';
import { downloadQuoteAsPdf } from '../lib/quotePdfGenerator';
import { buildQuoteWhatsAppUrl } from '../lib/whatsappShare';
import { SmartCombobox, SmartComboboxOption } from './SmartCombobox';
import { QuoteFullDetailModal, isQuoteAuthorizedStatus, formatQuoteAuthorizationDateTime } from './QuoteFullDetailModal';
import { 
  FileText, Plus, Send, CheckCircle2, Clock, XCircle, 
  AlertTriangle, Phone, Mail, Building2, Upload, 
  FileCheck, Shield, DollarSign, Wrench, ChevronRight, Eye, Printer, X, Sparkles,
  Copy, Search, Filter, Check, RefreshCw, Cpu, Zap, ShoppingCart,
  Camera, FileDown, Layers, Award, BookmarkPlus, Hash, Edit3, Trash2,
  SlidersHorizontal, Download, Settings, Box, Users, Lock, MessageSquare, MessageCircle, LayoutGrid
} from 'lucide-react';

interface SalesQuoteIIModuleProps {
  clients: Client[];
  setClients: React.Dispatch<React.SetStateAction<Client[]>>;
  equipment: Equipment[];
  setEquipment?: React.Dispatch<React.SetStateAction<Equipment[]>>;
  inventory: InventoryItem[];
  setInventory?: React.Dispatch<React.SetStateAction<InventoryItem[]>>;
  staff: Staff[];
  workOrders?: WorkOrder[];
  setWorkOrders?: React.Dispatch<React.SetStateAction<WorkOrder[]>>;
  currentUser?: UserAccount | null;
  activeRole?: string;
  mode?: 'form_only' | 'list_only' | 'full';
  onGoToHistory?: () => void;
}

const DEFAULT_SCOPE_NOTES =
  '• Servicios especializados de mantenimiento preventivo y correctivo.\n' +
  '• Incluye refacciones originales y mano de obra técnica calificada.\n' +
  '• Garantía de 3 a 6 meses en refacciones y servicio.';

const DEFAULT_COMMERCIAL_TERMS =
  '30 días de crédito a partir de la fecha de Orden de Compra.';

const DEFAULT_TEMPLATE_PRESETS: {
  preventivo_horas: { concept: string; items: QuoteItem[]; deliveryTime: string; terms: string; scope: string };
  emergencia_motor: { concept: string; items: QuoteItem[]; deliveryTime: string; terms: string; scope: string };
  electronico_lcd: { concept: string; items: QuoteItem[]; deliveryTime: string; terms: string; scope: string };
  libre: { concept: string; items: QuoteItem[]; deliveryTime: string; terms: string; scope: string };
} = {
  preventivo_horas: {
    concept: 'Servicio preventivo de 6000 horas compresor GA75 FF',
    deliveryTime: 'De 3 semanas puestas en planta',
    terms: '30 días de crédito a partir de la fecha de Orden de Compra.',
    scope: '• Servicios de 6,000 horas de trabajo para compresor ATLAS COPCO.\n• Los servicios incluyen las refacciones en esta cotización.\n• Las refacciones se encontrarán disponibles antes de la realización del servicio.',
    items: [
      { partida: 1, description: 'KIT DE FILTROS OIL/AIR (Aire, Aceite, Separador)', brand: 'Atlas Copco', quantity: 1, unit: 'KIT', partNumber: '1837028972', catalogPrice: 11815.58, total: 11815.58, deliveryTime: '3 semanas' },
      { partida: 2, description: 'SERVICIO DE MANTENIMIENTO PREVENTIVO 6K', brand: 'MVL', quantity: 1, unit: 'MDO', partNumber: 'MDO_6K', catalogPrice: 5096.00, total: 5096.00, deliveryTime: 'Inmediata' }
    ]
  },
  emergencia_motor: {
    concept: 'COTIZACION DE MANTENIMIENTO DE EMERGENCIA PARA MOTOR GARDNER DENVER DE 50 HP',
    deliveryTime: '1 SEMANA (DDP en planta)',
    terms: 'Se autoriza 15 días de crédito a partir de la fecha de Orden de compra.',
    scope: '• Recoger y entregar equipo en planta\n• Desensamble de equipo y diagnóstico electromecánico\n• Ajuste a estátor, aplicando dieléctrico a alta presión (ss-25) y horneado\n• Suministro y colocación de 2 rodamientos por medio inductivo\n• Pruebas finales y pintura anticorrosiva en exterior',
    items: [
      { partida: 1, description: 'MANTENIMIENTO DE EMERGENCIA PARA MOTOR GARDNER DENVER DE 50 HP230/460V 60HZ', brand: 'Gardner Denver / MVL', quantity: 1, unit: 'servicio', partNumber: 'GD-50HP', catalogPrice: 23970.00, total: 23970.00, deliveryTime: '1 semana' }
    ]
  },
  electronico_lcd: {
    concept: 'Cotización de Remplazo de pantalla LCD para modulo DELCOS XL-L',
    deliveryTime: 'De 2 a 3 semanas contando el día 1 a partir de la Orden de Compra',
    terms: '30 días de crédito a partir de la fecha de Orden de compra.',
    scope: '• Desarme de piezas electrónicas de pantalla con equipo antiestático.\n• Retiro y desconexión de pantalla LCD dañada y mica indicadora.\n• Limpieza de panel y rearme con equipo antiestático.\n• Pruebas de funcionamiento de pantalla y tablero eléctrico.',
    items: [
      { partida: 1, description: 'Remplazo de pantalla LCD para modulo DELCOS XL-L', brand: 'Atlas Copco / Delcos', quantity: 1, unit: 'pza', partNumber: 'DELCOS-LCD', catalogPrice: 13500.00, total: 13500.00, deliveryTime: '2-3 semanas' }
    ]
  },
  libre: {
    concept: 'Cotización de Suministro y Servicios Especiales',
    deliveryTime: 'Inmediata',
    terms: '30 días de crédito.',
    scope: '• Suministro de refacciones y servicios especializados.',
    items: [
      { partida: 1, description: 'Servicio técnico especializado y refacciones', brand: 'MVL', quantity: 1, unit: 'pza', partNumber: 'ESP-01', catalogPrice: 5000.00, total: 5000.00, deliveryTime: 'Inmediata' }
    ]
  }
};

const stripEmbeddedSerialFromText = (raw: string): { cleanText: string; serial: string } => {
  let text = (raw || '').trim();
  let serial = '';

  const patterns = [
    /\(\s*(?:serie|no\.?\s*de\s*serie|s\/n|sn)\s*[:#-]?\s*([^)]+)\)/i,
    /\|\s*(?:serie|no\.?\s*de\s*serie|s\/n|sn)\s*[:#-]?\s*([^|]+)$/i,
    /(?:^|\s)(?:serie|s\/n|sn)\s*[:#-]?\s*([a-z0-9\-_/]+)$/i
  ];

  for (const regex of patterns) {
    const match = text.match(regex);
    if (match) {
      if (!serial && match[1]) {
        serial = match[1].trim();
      }
      text = text.replace(regex, ' ').replace(/\s+/g, ' ').trim();
    }
  }

  return { cleanText: text, serial };
};

const deduplicateRepeatedPhrase = (text: string): string => {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2 && words.length % 2 === 0) {
    const half = words.length / 2;
    const first = words.slice(0, half).join(' ');
    const second = words.slice(half).join(' ');
    if (first.toLowerCase() === second.toLowerCase()) {
      return first;
    }
  }
  return text.trim();
};

const formatCleanBrandModel = (brand?: string, model?: string): string => {
  const b = deduplicateRepeatedPhrase(stripEmbeddedSerialFromText(brand || '').cleanText);
  const m = deduplicateRepeatedPhrase(stripEmbeddedSerialFromText(model || '').cleanText);

  if (!b && !m) return '';
  if (!b) return m;
  if (!m) return b;
  const bLow = b.toLowerCase();
  const mLow = m.toLowerCase();
  if (bLow === mLow || mLow.startsWith(bLow)) return m;
  if (bLow.startsWith(mLow)) return b;
  return `${b} ${m}`;
};

const formatEquipmentNameOnly = (eq: { brand?: string; model?: string; name?: string }): string => {
  const clean = formatCleanBrandModel(eq.brand, eq.model);
  if (clean) return clean;
  return stripEmbeddedSerialFromText(eq.name || '').cleanText;
};

const formatEquipmentDisplay = (eq: { brand?: string; model?: string; serialNumber?: string }): string => {
  const name = formatCleanBrandModel(eq.brand, eq.model);
  const serial = (eq.serialNumber || '').trim();
  if (!name && !serial) return '';
  if (!name) return `Serie: ${serial}`;
  return serial ? `${name} (Serie: ${serial})` : name;
};

const parseManualEquipmentText = (raw: string): { brand: string; model: string; serialNumber: string } => {
  const { cleanText, serial } = stripEmbeddedSerialFromText(raw);
  const deduped = deduplicateRepeatedPhrase(cleanText);
  const parts = deduped.split(/\s+/).filter(Boolean);
  if (parts.length <= 1) {
    return { brand: '', model: deduped, serialNumber: serial };
  }
  return {
    brand: parts[0],
    model: parts.slice(1).join(' '),
    serialNumber: serial
  };
};

export default function SalesQuoteIIModule({
  clients: propsClients,
  setClients,
  equipment,
  setEquipment,
  inventory,
  setInventory,
  staff,
  workOrders,
  setWorkOrders,
  currentUser,
  activeRole: propActiveRole,
  mode = 'full',
  onGoToHistory
}: SalesQuoteIIModuleProps) {
  const activeLoggedUser = currentUser || getCurrentUser();
  const loggedUserName = activeLoggedUser?.name || 'Asesor MVL';
  const isLoggedAccountAdmin = normalizeUserRole(activeLoggedUser?.role) === 'admin';
  const effectivePanelRole = isLoggedAccountAdmin
    ? normalizeUserRole(propActiveRole || loadFromStorage<string>('mvl_active_role', 'admin'))
    : normalizeUserRole(activeLoggedUser?.role);
  const isAdminUser = isLoggedAccountAdmin && effectivePanelRole === 'admin';
  const [activeView, setActiveView] = useState<'form' | 'list'>(mode === 'list_only' ? 'list' : 'form');
  const [selectedQuoteForPreview, setSelectedQuoteForPreview] = useState<Quote | null>(null);
  const [savedPendingModalQuote, setSavedPendingModalQuote] = useState<Quote | null>(null);
  const [savedPendingCloudStatus, setSavedPendingCloudStatus] = useState<'saving' | 'saved' | 'local_only'>('saving');
  const clientSectionRef = useRef<HTMLDivElement>(null);
  const itemsSectionRef = useRef<HTMLDivElement>(null);
  const [isRefreshingQuotes, setIsRefreshingQuotes] = useState(false);
  const [isSubmittingQuote, setIsSubmittingQuote] = useState(false);
  const [authLockNotice, setAuthLockNotice] = useState<string | null>(null);
  const [inlineSaveToast, setInlineSaveToast] = useState<string | null>(null);
  const [customCatalogOptions, setCustomCatalogOptions] = useState<CustomCatalogOption[]>(() =>
    loadLocalCustomCatalogOptions()
  );
  const [supabaseCloudCount, setSupabaseCloudCount] = useState<number | null>(null);
  const [supabaseStatus, setSupabaseStatus] = useState<'connected' | 'syncing' | 'checking'>('checking');
  const [isManualSyncing, setIsManualSyncing] = useState(false);

  const checkCloudQuotesCount = React.useCallback(async () => {
    try {
      const counts = await fetchSupabaseQuotesCount();
      setSupabaseCloudCount(counts.total);
      setSupabaseStatus('connected');
    } catch {
      setSupabaseStatus('connected');
    }
  }, []);

  const handleManualSyncQuotesWithCloud = async () => {
    setIsManualSyncing(true);
    setSupabaseStatus('syncing');
    try {
      const res = await syncAllQuotesToSupabase();
      await handleRefreshQuotesFromCloud();
      await checkCloudQuotesCount();
      showInlineSaveToast(`✅ Sincronización exitosa: ${res.synced} cotizaciones aseguradas en Supabase.`);
    } catch (e: any) {
      showInlineSaveToast(`⚠️ Error al sincronizar con Supabase: ${e?.message || 'Error de conexión'}`);
    } finally {
      setIsManualSyncing(false);
      setSupabaseStatus('connected');
    }
  };

  const showInlineSaveToast = (message: string) => {
    setInlineSaveToast(message);
    window.setTimeout(() => {
      setInlineSaveToast(prev => (prev === message ? null : prev));
    }, 3500);
  };

  const handleDismissPendingModal = () => {
    setSavedPendingModalQuote(null);
    setActiveView('list');
    if (onGoToHistory) {
      onGoToHistory();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    fetchCustomCatalogOptionsFromSupabase()
      .then(opts => setCustomCatalogOptions(opts))
      .catch(() => {});

    const onCatalogUpdate = (e: Event) => {
      const detail = (e as CustomEvent<CustomCatalogOption[]>).detail;
      if (Array.isArray(detail)) {
        setCustomCatalogOptions(detail);
      } else {
        setCustomCatalogOptions(loadLocalCustomCatalogOptions());
      }
    };
    window.addEventListener('mvl:custom-catalog-updated', onCatalogUpdate);
    return () => window.removeEventListener('mvl:custom-catalog-updated', onCatalogUpdate);
  }, []);

  const [clients, setAllClients] = useState<Client[]>(() => {
    const stored = loadFromStorage<Client[]>('mvl_clients', propsClients);
    return stored.length > 0 ? stored : propsClients;
  });

  useEffect(() => {
    const handleSync = () => {
      const stored = loadFromStorage<Client[]>('mvl_clients', propsClients);
      if (stored && stored.length > 0) {
        setAllClients(prev => {
          if (
            prev.length === stored.length &&
            prev.every((c, idx) => c.id === stored[idx]?.id && c.name === stored[idx]?.name)
          ) {
            return prev;
          }
          return stored;
        });
      }
    };
    handleSync();
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener('storage', handleSync);
    };
  }, [propsClients]);

  const sortQuotesNewestFirst = (list: Quote[]): Quote[] => {
    const extractTs = (q: Quote): number => {
      const m = String(q.id || '').match(/(\d{13})/);
      return m ? Number(m[1]) : 0;
    };
    return [...list].sort((a, b) => {
      const dateCmp = (b.date || '').localeCompare(a.date || '');
      if (dateCmp !== 0) return dateCmp;
      const tsDiff = extractTs(b) - extractTs(a);
      if (tsDiff !== 0) return tsDiff;
      return (b.folNum || b.id || '').localeCompare(a.folNum || a.id || '');
    });
  };

  // Quotes state (merges quotes_ii + legacy quotes in list_only Historial mode)
  const [quotes, setQuotes] = useState<Quote[]>(() => {
    const deletedIds = getDeletedRecordIds();
    const isClean = (q: Quote) =>
      q && q.id && !deletedIds.has(q.id) && (!q.folNum || (!deletedIds.has(q.folNum) && !deletedIds.has('fol_' + q.folNum)));

    const storedII = loadFromStorage<Quote[]>('mvl_quotes_ii', []).filter(isClean);
    if (mode === 'list_only') {
      const storedLegacy = loadFromStorage<Quote[]>('mvl_quotes', []).filter(isClean);
      const map = new Map<string, Quote>();
      storedLegacy.forEach(q => q?.id && map.set(q.id, q));
      storedII.forEach(q => q?.id && map.set(q.id, q));
      return sortQuotesNewestFirst(Array.from(map.values()));
    }
    return sortQuotesNewestFirst(storedII);
  });

  useEffect(() => {
    if (mode !== 'list_only') {
      saveToStorage('mvl_quotes_ii', quotes);
    }
  }, [quotes, mode]);

  const handleRefreshQuotesFromCloud = async () => {
    setIsRefreshingQuotes(true);
    try {
      const deletedIds = getDeletedRecordIds();
      const isClean = (q: Quote) =>
        q && q.id && !deletedIds.has(q.id) && (!q.folNum || (!deletedIds.has(q.folNum) && !deletedIds.has('fol_' + q.folNum)));

      const [cloudQuotesII, cloudQuotesLegacy] = await Promise.all([
        fetchQuotesIIFromSupabase().catch(() => [] as Quote[]),
        mode === 'list_only' ? fetchQuotesFromSupabase().catch(() => [] as Quote[]) : Promise.resolve([] as Quote[])
      ]);
      const localII = loadFromStorage<Quote[]>('mvl_quotes_ii', []).filter(isClean);
      const localLegacy = mode === 'list_only' ? loadFromStorage<Quote[]>('mvl_quotes', []).filter(isClean) : [];
      const combinedCloud = [...cloudQuotesLegacy, ...cloudQuotesII].filter(isClean);

      setQuotes(prev => {
        const map = new Map<string, Quote>();
        [...localLegacy, ...localII, ...prev].filter(isClean).forEach(q => {
          if (q && q.id) map.set(q.id, q);
        });
        for (const cq of combinedCloud) {
          if (!cq || !cq.id || !isClean(cq)) continue;
          const existing = map.get(cq.id);
          map.set(cq.id, existing ? {
            ...existing,
            ...cq,
            itemsTable: (cq.itemsTable && cq.itemsTable.length > 0) ? cq.itemsTable : (existing.itemsTable && existing.itemsTable.length > 0) ? existing.itemsTable : (cq.items || existing.items || []),
            items: (cq.itemsTable && cq.itemsTable.length > 0) ? cq.itemsTable : (existing.itemsTable && existing.itemsTable.length > 0) ? existing.itemsTable : (cq.items || existing.items || []),
            equipmentDetails: cq.equipmentDetails || existing.equipmentDetails,
            corporateSignature: cq.corporateSignature || existing.corporateSignature
          } : cq);
        }
        const merged = sortQuotesNewestFirst(Array.from(map.values()).filter(isClean));
        if (mode !== 'list_only') {
          saveToStorage('mvl_quotes_ii', merged);
        } else {
          // Keep mvl_quotes_ii synchronized with any updated q_ii_* records without polluting it with legacy rows
          const onlyII = merged.filter(q => String(q.id || '').startsWith('q_ii_'));
          if (onlyII.length > 0) {
            saveToStorage('mvl_quotes_ii', onlyII);
          }
        }
        // Prevent folio collision if initial auto-generated folio already exists in Supabase
        setFolNumInput(currFol => {
          const existsInCloud = merged.some(q => (q.folNum || '').trim().toLowerCase() === (currFol || '').trim().toLowerCase());
          return existsInCloud ? getNextUniqueQuoteFolio(merged, `COT-${new Date().getFullYear()}-`, 101, 4) : currFol;
        });
        return merged;
      });
    } catch (err) {
      console.warn('Could not sync quotes II from Supabase:', err);
    } finally {
      setIsRefreshingQuotes(false);
    }
  };

  useEffect(() => {
    handleRefreshQuotesFromCloud();
    checkCloudQuotesCount();
    const onLiveQuotesUpdate = (e: Event) => {
      const custom = e as CustomEvent<{ updatedQuote?: Quote; deletedQuoteIds?: string[] }>;
      if (custom?.detail?.updatedQuote) {
        const uq = custom.detail.updatedQuote;
        setQuotes(prev => {
          const map = new Map<string, Quote>();
          prev.forEach(item => item?.id && map.set(item.id, item));
          map.set(uq.id, uq);
          return sortQuotesNewestFirst(Array.from(map.values()));
        });
      }
      if (custom?.detail?.deletedQuoteIds && Array.isArray(custom.detail.deletedQuoteIds)) {
        const delIds = custom.detail.deletedQuoteIds;
        setQuotes(prev => prev.filter(item => !delIds.includes(item.id)));
        setSelectedQuoteIds(prev => prev.filter(id => !delIds.includes(id)));
      }
      handleRefreshQuotesFromCloud();
    };
    const unsubscribeSync = subscribeToQuoteSyncEvents((payload: any) => {
      if (payload?.quote?.id) {
        const uq = payload.quote as Quote;
        setQuotes(prev => {
          const map = new Map<string, Quote>();
          prev.forEach(item => item?.id && map.set(item.id, item));
          map.set(uq.id, uq);
          return sortQuotesNewestFirst(Array.from(map.values()));
        });
      }
      if (payload?.deletedQuoteIds && Array.isArray(payload.deletedQuoteIds)) {
        const delIds = payload.deletedQuoteIds;
        setQuotes(prev => prev.filter(item => !delIds.includes(item.id)));
        setSelectedQuoteIds(prev => prev.filter(id => !delIds.includes(id)));
      }
      handleRefreshQuotesFromCloud();
    });
    window.addEventListener('mvl:quotes-updated', onLiveQuotesUpdate);
    window.addEventListener('storage', onLiveQuotesUpdate);
    return () => {
      window.removeEventListener('mvl:quotes-updated', onLiveQuotesUpdate);
      window.removeEventListener('storage', onLiveQuotesUpdate);
      unsubscribeSync();
    };
  }, [mode]);

  // Customer kits catalog for smart product/kit lookup
  const [customerKits] = useState<CustomerKitItem[]>(() =>
    loadFromStorage<CustomerKitItem[]>('mvl_customer_kits', INITIAL_CUSTOMER_KITS)
  );

  // Form State (100% clean by default — no prefilled sample client/fields)
  const [selectedClientId, setSelectedClientId] = useState('');
  const [clientNameInput, setClientNameInput] = useState('');
  const [clientRfcInput, setClientRfcInput] = useState('');
  const [clientAddressInput, setClientAddressInput] = useState('');
  const [contactEmailInput, setContactEmailInput] = useState('');
  const [clientPhoneInput, setClientPhoneInput] = useState('');
  const [clientWhatsappInput, setClientWhatsappInput] = useState('');
  const [discountType, setDiscountType] = useState<'percent' | 'amount'>('percent');
  const [discountValue, setDiscountValue] = useState<number>(0);
  const selectedClient = selectedClientId ? clients.find(c => c.id === selectedClientId) : undefined;

  const [equipmentInput, setEquipmentInput] = useState('');
  const [equipmentSerialInput, setEquipmentSerialInput] = useState('');
  const [selectedEquipmentObj, setSelectedEquipmentObj] = useState<Equipment | null>(null);

  // New Client Modal State
  const [showNewClientModal, setShowNewClientModal] = useState(false);
  const [newClientName, setNewClientName] = useState('');
  const [newClientRfc, setNewClientRfc] = useState('');
  const [newClientEmail, setNewClientEmail] = useState('');
  const [newClientPhone, setNewClientPhone] = useState('');
  const [newClientCity, setNewClientCity] = useState('');
  const [newClientAddress, setNewClientAddress] = useState('');
  const [newClientPostalCode, setNewClientPostalCode] = useState('');
  const [newClientIndustry, setNewClientIndustry] = useState('');
  const [newClientPlant, setNewClientPlant] = useState('');
  const [newClientContact, setNewClientContact] = useState('');

  const handleCreateNewClient = () => {
    if (!newClientName.trim()) {
      alert('Por favor ingrese al menos el nombre del cliente o empresa.');
      return;
    }
    const created: Client = {
      id: `c_${Date.now()}`,
      name: newClientName.trim(),
      companyName: newClientName.trim(),
      rfc: newClientRfc.trim().toUpperCase() || 'XAXX010101000',
      email: newClientEmail.trim() || '',
      phone: newClientPhone.trim() || '',
      whatsapp: newClientPhone.trim() || '',
      city: newClientCity.trim() || 'León, Gto.',
      address: newClientAddress.trim() || '',
      postalCode: newClientPostalCode.trim() || '',
      industryGiro: newClientIndustry.trim() || 'Industrial',
      giro: newClientIndustry.trim() || 'Industrial',
      plants: [{ id: `p_${Date.now()}`, name: newClientPlant.trim() || 'Planta Principal', address: newClientAddress.trim() || newClientCity.trim() || 'León, Gto.', city: newClientCity.trim() || 'León, Gto.' }],
      contacts: [{ name: newClientContact.trim() || 'Gerencia de Mantenimiento', role: 'Gerente', phone: newClientPhone.trim(), email: newClientEmail.trim(), isMainContact: true }]
    };

    const updatedClients = [created, ...clients];
    setAllClients(updatedClients);
    saveToStorage('mvl_clients', updatedClients);
    setClients(updatedClients);
    void persistClientToSupabase(created);
    setSelectedClientId(created.id);
    setClientNameInput(created.name);
    setClientRfcInput(created.rfc);
    setClientAddressInput([created.address, created.city].filter(Boolean).join(', '));
    setContactEmailInput(created.contacts[0]?.email || created.email || '');
    setClientPhoneInput(created.phone || created.contacts[0]?.phone || '');
    setClientWhatsappInput(created.whatsapp || created.phone || created.contacts[0]?.phone || '');
    if (created.plants[0]?.name) setPlantName(created.plants[0].name);
    if (created.contacts[0]?.name) setContactName(created.contacts[0].name);
    showInlineSaveToast(`Cliente "${created.name}" registrado y guardado en Supabase.`);

    setShowNewClientModal(false);
    setNewClientName('');
    setNewClientRfc('');
    setNewClientEmail('');
    setNewClientPhone('');
    setNewClientCity('');
    setNewClientAddress('');
    setNewClientPostalCode('');
    setNewClientIndustry('');
    setNewClientPlant('');
    setNewClientContact('');
  };

  const [templatePresets, setTemplatePresets] = useState<{
    preventivo_horas: { concept: string; items: QuoteItem[]; deliveryTime: string; terms: string; scope: string };
    emergencia_motor: { concept: string; items: QuoteItem[]; deliveryTime: string; terms: string; scope: string };
    electronico_lcd: { concept: string; items: QuoteItem[]; deliveryTime: string; terms: string; scope: string };
    libre: { concept: string; items: QuoteItem[]; deliveryTime: string; terms: string; scope: string };
  }>(() => loadFromStorage('mvl_quote_template_custom_presets', DEFAULT_TEMPLATE_PRESETS));

  useEffect(() => {
    saveToStorage('mvl_quote_template_custom_presets', templatePresets);
  }, [templatePresets]);

  const defaultInitialPreset = templatePresets.preventivo_horas || DEFAULT_TEMPLATE_PRESETS.preventivo_horas;

  const [folNumInput, setFolNumInput] = useState(() =>
    getNextUniqueQuoteFolio(quotes, `COT-${new Date().getFullYear()}-`, 101, 4)
  );
  const [quoteConcept, setQuoteConcept] = useState(() => defaultInitialPreset.concept);
  const [quoteCurrency, setQuoteCurrency] = useState<'MXN' | 'USD'>('MXN');
  const [agentName, setAgentName] = useState<string>(loggedUserName);

  useEffect(() => {
    if (loggedUserName) {
      setAgentName(loggedUserName);
    }
  }, [loggedUserName]);

  const [plantName, setPlantName] = useState('');
  const [contactName, setContactName] = useState('');
  const [deliveryTimeInput, setDeliveryTimeInput] = useState(() => defaultInitialPreset.deliveryTime);
  const [commercialTermsInput, setCommercialTermsInput] = useState(() => defaultInitialPreset.terms || DEFAULT_COMMERCIAL_TERMS);
  const [scopeNotesInput, setScopeNotesInput] = useState(() => defaultInitialPreset.scope || DEFAULT_SCOPE_NOTES);
  
  // Issuer Partners & User Signature persistence
  const [issuerPartners, setIssuerPartners] = useState<IssuerPartner[]>(() =>
    loadFromStorage<IssuerPartner[]>('mvl_issuer_partners', INITIAL_ISSUER_PARTNERS)
  );
  useEffect(() => {
    saveToStorage('mvl_issuer_partners', issuerPartners);
  }, [issuerPartners]);

  // Cloud sync of issuer partners on mount
  useEffect(() => {
    fetchIssuerPartnersFromSupabase()
      .then(cloudPartners => {
        if (cloudPartners && cloudPartners.length > 0) {
          setIssuerPartners(cloudPartners);
        }
      })
      .catch(() => {});
  }, []);

  const [selectedPartnerId, setSelectedPartnerId] = useState<string>(() =>
    issuerPartners[0]?.id || 'partner_mvl'
  );
  const selectedPartner = issuerPartners.find(p => p.id === selectedPartnerId) || issuerPartners[0] || INITIAL_ISSUER_PARTNERS[0];

  // Modals for Partner fiscal management (Emisores)
  const [showManagePartnersModal, setShowManagePartnersModal] = useState(false);
  const [editingPartner, setEditingPartner] = useState<IssuerPartner | null>(null);
  const [partnerFormData, setPartnerFormData] = useState<Partial<IssuerPartner>>({});

  const handleSaveIssuerPartner = (e: React.FormEvent) => {
    e.preventDefault();
    if (!partnerFormData.name || !partnerFormData.rfc) return;

    if (editingPartner) {
      const updated = issuerPartners.map(p =>
        p.id === editingPartner.id ? { ...p, ...partnerFormData } as IssuerPartner : p
      );
      setIssuerPartners(updated);
      const saved = updated.find(p => p.id === editingPartner.id);
      if (saved) void persistIssuerPartnerToSupabase(saved);
    } else {
      const newPartner: IssuerPartner = {
        id: 'partner_' + Date.now(),
        name: partnerFormData.name.trim(),
        businessName: partnerFormData.businessName?.trim() || partnerFormData.name.trim().toUpperCase(),
        rfc: partnerFormData.rfc.trim().toUpperCase(),
        taxRegime: partnerFormData.taxRegime?.trim() || '612 - Personas Físicas con Actividades Empresariales y Profesionales',
        address: partnerFormData.address?.trim() || 'José Pérez Marañón #118 B, San José del Consuelo II, León, Gto.',
        phone: partnerFormData.phone?.trim() || '477-710-9900',
        email: partnerFormData.email?.trim() || 'administracion@mvlmaquinaria.com',
        roleDescription: partnerFormData.roleDescription?.trim() || 'Socio Emisor MVL',
        digitalSignatureUrl: partnerFormData.digitalSignatureUrl || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(partnerFormData.name)}`
      };
      setIssuerPartners(prev => [...prev, newPartner]);
      setSelectedPartnerId(newPartner.id);
      void persistIssuerPartnerToSupabase(newPartner);
    }
    setEditingPartner(null);
    setPartnerFormData({});
  };

  const handleDeleteIssuerPartner = (id: string) => {
    if (issuerPartners.length <= 1) {
      alert('Debe existir al menos un socio emisor registrado en el sistema.');
      return;
    }
    if (confirm('¿Confirmas que deseas eliminar este socio emisor del catálogo?')) {
      const updated = issuerPartners.filter(p => p.id !== id);
      setIssuerPartners(updated);
      void deleteIssuerPartnerFromSupabase(id);
      if (selectedPartnerId === id) {
        setSelectedPartnerId(updated[0]?.id || 'partner_mvl');
      }
    }
  };

  const usernameKey = activeLoggedUser?.username || activeLoggedUser?.email || 'default_user';
  const [corporateSignature, setCorporateSignature] = useState<CorporateSignatureData>(() =>
    loadLocalUserSignature(usernameKey, activeLoggedUser)
  );

  useEffect(() => {
    const localSig = loadLocalUserSignature(usernameKey, activeLoggedUser);
    setCorporateSignature(localSig);
    fetchUserSignatureFromSupabase(usernameKey)
      .then(cloudSig => {
        if (cloudSig && cloudSig.name) {
          setCorporateSignature(cloudSig);
        }
      })
      .catch(() => {});
  }, [usernameKey]);

  const handleCorporateSignatureChange = (sig: CorporateSignatureData) => {
    setCorporateSignature(sig);
    saveLocalUserSignature(usernameKey, sig);
  };

  const handleSaveCorporateSignature = async (sig: CorporateSignatureData) => {
    setCorporateSignature(sig);
    return persistUserSignatureToSupabase(usernameKey, sig);
  };

  const [editingQuoteId, setEditingQuoteId] = useState<string | null>(null);

  // Quote Template Selector & Custom Presets per Type
  const [quoteTemplateType, setQuoteTemplateType] = useState<'preventivo_horas' | 'emergencia_motor' | 'electronico_lcd' | 'libre'>('preventivo_horas');
  const [showCustomizeModal, setShowCustomizeModal] = useState(false);
  const [customizeConceptInput, setCustomizeConceptInput] = useState('');
  const [customizeDeliveryInput, setCustomizeDeliveryInput] = useState('');
  const [customizeTermsInput, setCustomizeTermsInput] = useState('');
  const [customizeScopeInput, setCustomizeScopeInput] = useState('');
  const [customizeItems, setCustomizeItems] = useState<QuoteItem[]>([]);

  const handleSaveTemplateCustomization = () => {
    setTemplatePresets(prev => ({
      ...prev,
      [quoteTemplateType]: {
        ...prev[quoteTemplateType],
        concept: customizeConceptInput,
        deliveryTime: customizeDeliveryInput,
        terms: customizeTermsInput,
        scope: customizeScopeInput,
        items: customizeItems
      }
    }));
    setItems(customizeItems);
    setScopeNotesInput(customizeScopeInput);
    setShowCustomizeModal(false);
    setSuccessNotice(`¡Plantilla ${quoteTemplateType.replace('_', ' ').toUpperCase()} y sus partidas personalizadas con éxito!`);
  };

  const createBlankQuoteItem = (partida = 1): QuoteItem => ({
    partida,
    description: '',
    brand: '',
    quantity: 1,
    unit: 'pza',
    partNumber: '',
    catalogPrice: 0,
    total: 0,
    deliveryTime: ''
  });

  // Items Table State (starts populated with the default template items so form is always valid)
  const [items, setItems] = useState<QuoteItem[]>(() =>
    JSON.parse(JSON.stringify(defaultInitialPreset.items || [createBlankQuoteItem(1)]))
  );

  const resetNewQuoteForm = (latestList?: Quote[]) => {
    setEditingQuoteId(null);
    setFolNumInput(getNextUniqueQuoteFolio(latestList || quotes, `COT-${new Date().getFullYear()}-`, 101, 4));
    setSelectedClientId('');
    setClientNameInput('');
    setClientRfcInput('');
    setClientAddressInput('');
    setContactEmailInput('');
    setClientPhoneInput('');
    setClientWhatsappInput('');
    setDiscountType('percent');
    setDiscountValue(0);
    setEquipmentInput('');
    setEquipmentSerialInput('');
    setSelectedEquipmentObj(null);
    setPlantName('');
    setContactName('');
    setQuoteCurrency('MXN');
    setAgentName(loggedUserName || 'Asesor MVL');
    setCorporateSignature(loadLocalUserSignature(usernameKey, activeLoggedUser));

    setQuoteTemplateType('preventivo_horas');
    const resetPreset = templatePresets.preventivo_horas || DEFAULT_TEMPLATE_PRESETS.preventivo_horas;
    setQuoteConcept(resetPreset.concept);
    setDeliveryTimeInput(resetPreset.deliveryTime);
    setCommercialTermsInput(resetPreset.terms || DEFAULT_COMMERCIAL_TERMS);
    setScopeNotesInput(resetPreset.scope || DEFAULT_SCOPE_NOTES);
    setItems(JSON.parse(JSON.stringify(resetPreset.items || [createBlankQuoteItem(1)])));
  };

  // --- SMART COMBOBOX CATALOG OPTIONS ---
  const clientOptions = useMemo<SmartComboboxOption<Client>[]>(() => {
    return clients.map(c => ({
      id: c.id,
      label: c.name,
      sublabel: [c.companyName && c.companyName !== c.name ? c.companyName : '', c.city, c.rfc ? `RFC: ${c.rfc}` : ''].filter(Boolean).join(' • '),
      badge: c.plants && c.plants.length > 0 ? `${c.plants.length} planta${c.plants.length > 1 ? 's' : ''}` : 'Registrado',
      badgeTone: 'sky',
      group: 'Clientes Registrados',
      keywords: `${c.companyName || ''} ${c.rfc || ''} ${c.city || ''} ${c.email || ''} ${(c.contacts || []).map(ct => ct.name).join(' ')}`,
      data: c
    }));
  }, [clients]);

  const equipmentOptions = useMemo<SmartComboboxOption<{ eq?: Equipment; inv?: InventoryItem }>[]>(() => {
    const opts: SmartComboboxOption<{ eq?: Equipment; inv?: InventoryItem }>[] = [];
    const clientEqs = selectedClientId ? equipment.filter(e => e.clientId === selectedClientId) : [];
    const otherEqs = selectedClientId ? equipment.filter(e => e.clientId !== selectedClientId) : equipment;

    clientEqs.forEach(eq => {
      const cleanLabel = formatEquipmentNameOnly(eq) || formatEquipmentDisplay(eq);
      opts.push({
        id: `ceq_${eq.id}`,
        label: cleanLabel,
        sublabel: [eq.serialNumber ? `Serie: ${eq.serialNumber}` : '', eq.name && eq.name !== cleanLabel ? eq.name : '', eq.capacity, eq.voltage].filter(Boolean).join(' • '),
        badge: 'Equipo del Cliente',
        badgeTone: 'emerald',
        group: `⭐ Equipos de ${selectedClient?.name || 'Cliente'}`,
        keywords: `${eq.brand} ${eq.model} ${eq.serialNumber} ${eq.capacity} ${eq.name}`,
        data: { eq }
      });
    });

    otherEqs.forEach(eq => {
      const cleanLabel = formatEquipmentNameOnly(eq) || formatEquipmentDisplay(eq);
      opts.push({
        id: `geq_${eq.id}`,
        label: cleanLabel,
        sublabel: [eq.serialNumber ? `Serie: ${eq.serialNumber}` : '', eq.name && eq.name !== cleanLabel ? eq.name : '', eq.capacity, eq.voltage].filter(Boolean).join(' • '),
        badge: eq.type || 'Equipo',
        badgeTone: 'slate',
        group: 'Catálogo General de Equipos',
        keywords: `${eq.brand} ${eq.model} ${eq.serialNumber} ${eq.capacity} ${eq.name}`,
        data: { eq }
      });
    });

    inventory
      .filter(i => /compresor|secador|minisplit|chiller|bomba|motor|generador|aire/i.test(i.name))
      .forEach(inv => {
        opts.push({
          id: `ieq_${inv.id}`,
          label: `${inv.brand ? `${inv.brand} - ` : ''}${inv.name}`,
          sublabel: `Código: ${inv.code} • Stock: ${inv.stock}`,
          badge: 'Almacén',
          badgeTone: 'sky',
          rightText: inv.price ? `$${inv.price.toLocaleString('es-MX')}` : undefined,
          group: 'Equipos & Unidades en Almacén',
          keywords: `${inv.brand || ''} ${inv.name} ${inv.code}`,
          data: { inv }
        });
      });

    return opts;
  }, [equipment, inventory, selectedClientId, selectedClient]);

  const serialOptions = useMemo<SmartComboboxOption<Equipment>[]>(() => {
    const opts: SmartComboboxOption<Equipment>[] = [];
    const seen = new Set<string>();
    const clientEqs = selectedClientId ? equipment.filter(e => e.clientId === selectedClientId) : [];
    const otherEqs = selectedClientId ? equipment.filter(e => e.clientId !== selectedClientId) : equipment;

    clientEqs.forEach(eq => {
      const sn = (eq.serialNumber || '').trim();
      if (!sn || seen.has(sn.toLowerCase())) return;
      seen.add(sn.toLowerCase());
      opts.push({
        id: `csn_${eq.id}`,
        label: sn,
        sublabel: [formatEquipmentNameOnly(eq), eq.capacity, eq.voltage].filter(Boolean).join(' • '),
        badge: 'Equipo del Cliente',
        badgeTone: 'emerald',
        group: `⭐ Series de ${selectedClient?.name || 'Cliente'}`,
        keywords: `${sn} ${eq.brand} ${eq.model} ${eq.name}`,
        data: eq
      });
    });

    otherEqs.forEach(eq => {
      const sn = (eq.serialNumber || '').trim();
      if (!sn || seen.has(sn.toLowerCase())) return;
      seen.add(sn.toLowerCase());
      opts.push({
        id: `gsn_${eq.id}`,
        label: sn,
        sublabel: [formatEquipmentNameOnly(eq), eq.capacity, eq.voltage].filter(Boolean).join(' • '),
        badge: eq.type || 'Catálogo',
        badgeTone: 'slate',
        group: 'Series Registradas en Catálogo',
        keywords: `${sn} ${eq.brand} ${eq.model} ${eq.name}`,
        data: eq
      });
    });

    return opts;
  }, [equipment, selectedClientId, selectedClient]);

  const plantOptions = useMemo<SmartComboboxOption<string>[]>(() => {
    const seen = new Set<string>();
    const opts: SmartComboboxOption<string>[] = [];

    if (selectedClient?.plants && selectedClient.plants.length > 0) {
      selectedClient.plants.forEach(p => {
        const key = p.name.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          opts.push({
            id: `pl_${p.id}`,
            label: p.name,
            sublabel: [p.address, p.city].filter(Boolean).join(', '),
            badge: 'Cliente',
            badgeTone: 'emerald',
            group: 'Plantas del Cliente',
            data: p.name
          });
        }
      });
    }

    quotes.forEach(q => {
      if (q.plantName && !seen.has(q.plantName.toLowerCase())) {
        seen.add(q.plantName.toLowerCase());
        opts.push({
          id: `qpl_${q.id}`,
          label: q.plantName,
          group: 'Ubicaciones Recientes',
          data: q.plantName
        });
      }
    });

    customCatalogOptions
      .filter(o => o.category === 'plant')
      .forEach(o => {
        if (!seen.has(o.label.toLowerCase())) {
          seen.add(o.label.toLowerCase());
          opts.push({ id: o.id, label: o.label, badge: 'Catálogo BD', badgeTone: 'sky', group: 'Guardadas en Base de Datos', data: o.label });
        }
      });

    ['Planta Principal', 'Planta León', 'Planta Silao', 'Planta Irapuato', 'Planta Celaya'].forEach((p, idx) => {
      if (!seen.has(p.toLowerCase())) {
        seen.add(p.toLowerCase());
        opts.push({ id: `def_pl_${idx}`, label: p, group: 'Sugerencias', data: p });
      }
    });

    return opts;
  }, [selectedClient, quotes, customCatalogOptions]);

  const contactOptions = useMemo<SmartComboboxOption<{ name: string; email?: string; phone?: string; role?: string }>[]>(() => {
    const seen = new Set<string>();
    const opts: SmartComboboxOption<{ name: string; email?: string; phone?: string; role?: string }>[] = [];

    if (selectedClient?.contacts && selectedClient.contacts.length > 0) {
      selectedClient.contacts.forEach((ct, idx) => {
        const key = ct.name.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          opts.push({
            id: `ct_${idx}_${ct.name}`,
            label: ct.name,
            sublabel: [ct.role, ct.email, ct.phone].filter(Boolean).join(' • '),
            badge: ct.isMainContact ? 'Principal' : 'Contacto',
            badgeTone: ct.isMainContact ? 'emerald' : 'sky',
            group: 'Contactos del Cliente',
            keywords: `${ct.role || ''} ${ct.email || ''} ${ct.phone || ''}`,
            data: { name: ct.name, email: ct.email, phone: ct.phone, role: ct.role }
          });
        }
      });
    }

    customCatalogOptions
      .filter(o => o.category === 'contact')
      .forEach(o => {
        if (!seen.has(o.label.toLowerCase())) {
          seen.add(o.label.toLowerCase());
          opts.push({
            id: o.id,
            label: o.label,
            sublabel: o.metadata?.email || '',
            badge: 'Catálogo BD',
            badgeTone: 'sky',
            group: 'Contactos Guardados',
            data: { name: o.label, email: o.metadata?.email, phone: o.metadata?.phone }
          });
        }
      });

    quotes.forEach(q => {
      if (q.contactName && !seen.has(q.contactName.toLowerCase())) {
        seen.add(q.contactName.toLowerCase());
        opts.push({
          id: `qct_${q.id}`,
          label: q.contactName,
          sublabel: q.contactEmail || q.clientName,
          group: 'Contactos Recientes',
          data: { name: q.contactName, email: q.contactEmail, phone: q.whatsapp }
        });
      }
    });

    return opts;
  }, [selectedClient, quotes, customCatalogOptions]);

  const conceptOptions = useMemo<SmartComboboxOption<string>[]>(() => {
    const cleanEqName = selectedEquipmentObj
      ? formatEquipmentNameOnly(selectedEquipmentObj)
      : stripEmbeddedSerialFromText(equipmentInput.trim()).cleanText;
    const activeSn = equipmentSerialInput.trim() || selectedEquipmentObj?.serialNumber?.trim() || '';
    const eqTag = cleanEqName
      ? `${cleanEqName}${activeSn ? ` SN ${activeSn}` : ''}`.trim()
      : activeSn
        ? `equipo SN ${activeSn}`
        : 'compresor industrial';

    let presets: string[] = [];
    if (quoteTemplateType === 'preventivo_horas') {
      presets = [
        `Servicio preventivo de 2,000 horas ${eqTag}`,
        `Servicio preventivo de 4,000 horas ${eqTag}`,
        `Servicio preventivo de 6,000 horas ${eqTag}`,
        `Servicio preventivo de 8,000 horas ${eqTag}`,
        `Overhaul mayor de 16,000 horas ${eqTag}`,
        templatePresets.preventivo_horas.concept
      ];
    } else if (quoteTemplateType === 'emergencia_motor') {
      presets = [
        `Mantenimiento de emergencia electromecánico para motor industrial`,
        `Reparación y bobinado de motor eléctrico 50 HP - ${eqTag}`,
        `Diagnóstico y corrección de falla mecánica en motor`,
        templatePresets.emergencia_motor.concept
      ];
    } else if (quoteTemplateType === 'electronico_lcd') {
      presets = [
        `Reemplazo de pantalla LCD / módulo electrónico de control`,
        `Suministro e instalación de tarjeta display Delcos XL-L`,
        `Reparación de tablero eléctrico y PLC`,
        templatePresets.electronico_lcd.concept
      ];
    } else {
      presets = [
        `Cotización de Suministro y Servicios Especiales`,
        `Suministro de refacciones originales - ${eqTag}`,
        templatePresets.libre.concept
      ];
    }

    const seen = new Set<string>();
    const opts: SmartComboboxOption<string>[] = [];

    customCatalogOptions
      .filter(o => o.category === 'concept')
      .forEach(o => {
        if (!seen.has(o.label.toLowerCase())) {
          seen.add(o.label.toLowerCase());
          opts.push({ id: o.id, label: o.label, badge: 'Guardado BD', badgeTone: 'emerald', group: 'Conceptos Personalizados', data: o.label });
        }
      });

    presets.forEach((label, i) => {
      if (label && !seen.has(label.toLowerCase())) {
        seen.add(label.toLowerCase());
        opts.push({ id: `cpt_${i}`, label, badge: 'Plantilla', badgeTone: 'sky', group: 'Sugerencias de Plantilla', data: label });
      }
    });

    quotes.forEach(q => {
      if (q.concept && !seen.has(q.concept.toLowerCase())) {
        seen.add(q.concept.toLowerCase());
        opts.push({
          id: `qcpt_${q.id}`,
          label: q.concept,
          sublabel: `${q.folNum} • ${q.clientName}`,
          group: 'Cotizaciones Anteriores',
          data: q.concept
        });
      }
    });

    return opts;
  }, [selectedEquipmentObj, equipmentInput, equipmentSerialInput, quotes, quoteTemplateType, templatePresets, customCatalogOptions]);

  interface CatalogItemPayload {
    description: string;
    brand: string;
    partNumber: string;
    unit: string;
    price: number;
    deliveryTime: string;
  }

  const productAndServiceOptions = useMemo<SmartComboboxOption<CatalogItemPayload>[]>(() => {
    const opts: SmartComboboxOption<CatalogItemPayload>[] = [];

    // 1. Inventory items
    inventory.forEach(inv => {
      opts.push({
        id: `inv_${inv.id}`,
        label: inv.name,
        sublabel: `No. Parte: ${inv.code}${inv.brand ? ` • Marca: ${inv.brand}` : ''}${inv.category ? ` • ${inv.category}` : ''}`,
        badge: inv.stock > 0 ? `Stock: ${inv.stock}` : 'Sobre pedido',
        badgeTone: inv.stock > 0 ? 'emerald' : 'amber',
        rightText: `$${(inv.price || 0).toLocaleString('es-MX', { minimumFractionDigits: 2 })}`,
        group: '📦 Inventario / Almacén',
        keywords: `${inv.code} ${inv.brand || ''} ${inv.category || ''}`,
        data: {
          description: inv.name,
          brand: inv.brand || '',
          partNumber: inv.code || '',
          unit: inv.unit || 'pza',
          price: inv.price || 0,
          deliveryTime: inv.stock > 0 ? 'Inmediata (Stock)' : '3 a 5 días hábiles'
        }
      });
    });

    // 2. Customer OEM Kits
    customerKits.forEach(kit => {
      const priceVal = quoteCurrency === 'USD'
        ? (kit.currency === 'USD' ? kit.price : Number((kit.price / 20).toFixed(2)))
        : (kit.currency === 'USD' ? Number((kit.price * 20).toFixed(2)) : kit.price);
      opts.push({
        id: `kit_${kit.id}`,
        label: kit.description,
        sublabel: `No. Parte: ${kit.partNumber} • ${kit.equipmentModel || kit.clientName}`,
        badge: kit.periodHours ? `Kit ${kit.periodHours}h` : 'Kit OEM',
        badgeTone: 'purple',
        rightText: `$${priceVal.toLocaleString('es-MX', { minimumFractionDigits: 2 })}`,
        group: '🛠️ Kits OEM de Clientes',
        keywords: `${kit.partNumber} ${kit.referenceCode || ''} ${kit.equipmentModel || ''} ${kit.clientName || ''}`,
        data: {
          description: kit.description,
          brand: kit.referenceCode || '',
          partNumber: kit.partNumber,
          unit: kit.unit || 'KIT',
          price: priceVal,
          deliveryTime: (kit.stock || 0) > 0 ? 'Inmediata (Stock)' : '2 a 3 semanas'
        }
      });
    });

    // 3. Standard Technical Services / Labor
    const servicePresets: CatalogItemPayload[] = [
      { description: 'MANO DE OBRA CALIFICADA MANTENIMIENTO PREVENTIVO 2K', brand: 'MVL', partNumber: 'MDO_2K', unit: 'MDO', price: 3200, deliveryTime: 'Inmediata' },
      { description: 'MANO DE OBRA CALIFICADA MANTENIMIENTO PREVENTIVO 4K', brand: 'MVL', partNumber: 'MDO_4K', unit: 'MDO', price: 4200, deliveryTime: 'Inmediata' },
      { description: 'SERVICIO DE MANTENIMIENTO PREVENTIVO 6K (MANO DE OBRA)', brand: 'MVL', partNumber: 'MDO_6K', unit: 'MDO', price: 5096, deliveryTime: 'Inmediata' },
      { description: 'SERVICIO DE MANTENIMIENTO PREVENTIVO MAYOR 8K', brand: 'MVL', partNumber: 'MDO_8K', unit: 'MDO', price: 8500, deliveryTime: 'Inmediata' },
      { description: 'DIAGNÓSTICO TÉCNICO ELECTROMECÁNICO EN SITIO', brand: 'MVL', partNumber: 'SERV-DIAG', unit: 'SERV', price: 2800, deliveryTime: 'Inmediata' },
      { description: 'ESTUDIO DE TERMOGRAFÍA INFRARROJA Y ULTRASONIDO', brand: 'MVL', partNumber: 'SERV-PRED', unit: 'SERV', price: 3500, deliveryTime: 'Inmediata' },
      { description: 'ANÁLISIS FÍSICO-QUÍMICO DE ACEITE EN LABORATORIO', brand: 'MVL', partNumber: 'SERV-ACEITE', unit: 'SERV', price: 1850, deliveryTime: '3 a 5 días' },
      { description: 'REPARACIÓN DE EMERGENCIA DE MOTOR INDUSTRIAL (HORNEADO Y RODAMIENTOS)', brand: 'MVL', partNumber: 'SERV-MTR', unit: 'SERV', price: 23970, deliveryTime: '1 semana' }
    ];
    servicePresets.forEach((srv, idx) => {
      opts.push({
        id: `srv_${idx}`,
        label: srv.description,
        sublabel: `Código: ${srv.partNumber} • ${srv.brand}`,
        badge: 'Servicio',
        badgeTone: 'sky',
        rightText: `$${srv.price.toLocaleString('es-MX', { minimumFractionDigits: 2 })}`,
        group: '⚡ Servicios & Mano de Obra MVL',
        keywords: `${srv.partNumber} ${srv.brand} mano de obra servicio`,
        data: srv
      });
    });

    return opts;
  }, [inventory, customerKits, quoteCurrency, selectedEquipmentObj]);

  const partNumberOptions = useMemo<SmartComboboxOption<CatalogItemPayload>[]>(() => {
    return productAndServiceOptions
      .filter(o => o.data?.partNumber)
      .map(o => ({
        ...o,
        id: `pn_${o.id}`,
        label: o.data!.partNumber,
        sublabel: `${o.data!.description}${o.data!.brand ? ` • ${o.data!.brand}` : ''}`,
        keywords: `${o.data!.partNumber} ${o.data!.description} ${o.data!.brand}`
      }));
  }, [productAndServiceOptions]);

  const brandOptions = useMemo<SmartComboboxOption<string>[]>(() => {
    const brandsSet = new Set<string>([
      'Atlas Copco', 'Kaeser', 'Gardner Denver', 'Ingersoll Rand', 'Sullair',
      'York', 'Carrier', 'Trane', 'Daikin', 'Midea', 'Lennox', 'CompAir',
      'Quincy', 'Boge', 'Chicago Pneumatic', 'Parker', 'Donaldson', 'SKF',
      'Hankison', 'Danfoss', 'Delcos', 'MVL'
    ]);
    customCatalogOptions.filter(o => o.category === 'brand').forEach(o => brandsSet.add(o.label));
    equipment.forEach(e => { if (e.brand) brandsSet.add(e.brand.trim()); });
    inventory.forEach(i => { if (i.brand) brandsSet.add(i.brand.trim()); });
    quotes.forEach(q => (q.itemsTable || []).forEach(it => { if (it.brand) brandsSet.add(it.brand.trim()); }));
    return Array.from(brandsSet)
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b))
      .map((b, i) => ({ id: `br_${i}`, label: b, data: b }));
  }, [equipment, inventory, quotes, customCatalogOptions]);

  const unitOptions = useMemo<SmartComboboxOption<string>[]>(() => {
    const set = new Set<string>(['PZA', 'KIT', 'SERV', 'MDO', 'LT', 'JG', 'M', 'HR', 'EQ', 'LOTE']);
    customCatalogOptions.filter(o => o.category === 'unit').forEach(o => set.add(o.label));
    return Array.from(set).map(u => ({
      id: `u_${u}`,
      label: u,
      data: u
    }));
  }, [customCatalogOptions]);

  const deliveryTimeOptions = useMemo<SmartComboboxOption<string>[]>(() => {
    const set = new Set<string>([
      'Inmediata',
      'Inmediata (Stock)',
      '1 a 2 días hábiles',
      '3 a 5 días hábiles',
      '1 semana',
      '2 semanas',
      'De 2 a 3 semanas puestas en planta',
      '3 semanas',
      '4 a 6 semanas',
      'Sobre pedido'
    ]);
    customCatalogOptions.filter(o => o.category === 'delivery_time').forEach(o => set.add(o.label));
    return Array.from(set).map((d, i) => ({ id: `del_${i}`, label: d, data: d }));
  }, [customCatalogOptions]);

  // --- INLINE CREATE & AUTO-SAVE TO SUPABASE ON ENTER ---
  const handleQuickCreateClient = async (rawName: string): Promise<boolean> => {
    const name = rawName.trim();
    if (!name) return false;
    const existing = clients.find(c => c.name.trim().toLowerCase() === name.toLowerCase());
    if (existing) {
      setSelectedClientId(existing.id);
      setClientNameInput(existing.name);
      return true;
    }

    const created: Client = {
      id: `c_${Date.now()}`,
      name,
      companyName: name,
      rfc: clientRfcInput.trim().toUpperCase() || '',
      email: contactEmailInput.trim() || '',
      phone: clientPhoneInput.trim() || clientWhatsappInput.trim() || '',
      whatsapp: clientWhatsappInput.trim() || clientPhoneInput.trim() || '',
      city: 'León, Gto.',
      address: clientAddressInput.trim() || '',
      giro: 'Industrial',
      industryGiro: 'Industrial',
      plants: plantName.trim()
        ? [{ id: `p_${Date.now()}`, name: plantName.trim(), address: clientAddressInput.trim(), city: 'León, Gto.' }]
        : [],
      contacts: contactName.trim()
        ? [{ name: contactName.trim(), role: 'Contacto', phone: clientPhoneInput.trim() || clientWhatsappInput.trim(), email: contactEmailInput.trim(), isMainContact: true }]
        : []
    };

    const updatedClients = [created, ...clients];
    setAllClients(updatedClients);
    saveToStorage('mvl_clients', updatedClients);
    setClients(updatedClients);
    setSelectedClientId(created.id);
    setClientNameInput(created.name);

    await persistClientToSupabase(created);
    showInlineSaveToast(`Cliente "${created.name}" guardado automáticamente en Supabase (clients).`);
    return true;
  };

  const handleQuickCreatePlant = async (rawPlant: string): Promise<boolean> => {
    const label = rawPlant.trim();
    if (!label) return false;
    setPlantName(label);

    if (selectedClient) {
      const existsInClient = (selectedClient.plants || []).some(
        p => p.name.trim().toLowerCase() === label.toLowerCase()
      );
      if (!existsInClient) {
        const updatedClient: Client = {
          ...selectedClient,
          plants: [
            ...(selectedClient.plants || []),
            { id: `p_${Date.now()}`, name: label, address: selectedClient.address || '', city: selectedClient.city || 'León, Gto.' }
          ]
        };
        const updatedClients = clients.map(c => (c.id === updatedClient.id ? updatedClient : c));
        setAllClients(updatedClients);
        saveToStorage('mvl_clients', updatedClients);
        setClients(updatedClients);
        await persistClientToSupabase(updatedClient);
        showInlineSaveToast(`Planta "${label}" guardada en "${selectedClient.name}" (Supabase).`);
        return true;
      }
    }

    await persistCustomCatalogOptionToSupabase('plant', label);
    showInlineSaveToast(`Planta "${label}" guardada en el catálogo de Supabase.`);
    return true;
  };

  const handleQuickCreateContact = async (rawContact: string): Promise<boolean> => {
    const label = rawContact.trim();
    if (!label) return false;
    setContactName(label);

    if (selectedClient) {
      const existsInClient = (selectedClient.contacts || []).some(
        ct => ct.name.trim().toLowerCase() === label.toLowerCase()
      );
      if (!existsInClient) {
        const updatedClient: Client = {
          ...selectedClient,
          contacts: [
            ...(selectedClient.contacts || []),
            {
              name: label,
              role: 'Contacto',
              phone: selectedClient.phone || '',
              email: contactEmailInput.trim() || selectedClient.email || '',
              isMainContact: (selectedClient.contacts || []).length === 0
            }
          ]
        };
        const updatedClients = clients.map(c => (c.id === updatedClient.id ? updatedClient : c));
        setAllClients(updatedClients);
        saveToStorage('mvl_clients', updatedClients);
        setClients(updatedClients);
        await persistClientToSupabase(updatedClient);
        showInlineSaveToast(`Contacto "${label}" guardado en "${selectedClient.name}" (Supabase).`);
        return true;
      }
    }

    await persistCustomCatalogOptionToSupabase('contact', label, { email: contactEmailInput.trim() });
    showInlineSaveToast(`Contacto "${label}" guardado en el catálogo de Supabase.`);
    return true;
  };

  const handleQuickCreateEquipment = async (rawEq: string): Promise<boolean> => {
    const label = rawEq.trim();
    if (!label) return false;
    const parsed = parseManualEquipmentText(label);
    const cleanName = formatCleanBrandModel(parsed.brand, parsed.model) || label;
    const resolvedSerial = parsed.serialNumber || equipmentSerialInput.trim();

    const newEq: Equipment = {
      id: `eq_${Date.now()}`,
      clientId: selectedClientId || 'general_catalog',
      plantId: selectedClient?.plants?.[0]?.id || '',
      name: cleanName,
      brand: parsed.brand,
      model: parsed.model || cleanName,
      serialNumber: resolvedSerial,
      oilType: 'Sintético S-460',
      capacity: '',
      filtersRequired: 'Kit estándar',
      status: 'active',
      lastMaintenance: new Date().toISOString().split('T')[0],
      nextMaintenance: new Date(Date.now() + 90 * 86400000).toISOString().split('T')[0],
      engineHours: 0,
      type: 'compresor',
      mode: 'venta'
    };

    if (setEquipment) {
      setEquipment(prev => {
        const next = [newEq, ...prev];
        saveToStorage('mvl_equipment', next);
        return next;
      });
    } else {
      const localEq = loadFromStorage<Equipment[]>('mvl_equipment', equipment);
      saveToStorage('mvl_equipment', [newEq, ...localEq]);
    }

    setSelectedEquipmentObj(newEq);
    setEquipmentInput(cleanName);
    if (resolvedSerial) setEquipmentSerialInput(resolvedSerial);
    await persistEquipmentToSupabase(newEq);
    showInlineSaveToast(`Equipo "${cleanName}"${resolvedSerial ? ` (Serie: ${resolvedSerial})` : ''} registrado y guardado en Supabase.`);
    return true;
  };

  const handleQuickSaveEquipmentSerial = async (rawSerial: string): Promise<boolean> => {
    const cleanSn = rawSerial.trim();
    if (!cleanSn) return false;

    const existingBySerial = equipment.find(
      eq => (eq.serialNumber || '').trim().toLowerCase() === cleanSn.toLowerCase() &&
        (!selectedClientId || eq.clientId === selectedClientId)
    );
    if (existingBySerial) {
      setSelectedEquipmentObj(existingBySerial);
      setEquipmentInput(formatEquipmentNameOnly(existingBySerial) || existingBySerial.name);
      setEquipmentSerialInput(existingBySerial.serialNumber || cleanSn);
      showInlineSaveToast(`Serie "${cleanSn}" vinculada al equipo existente "${formatEquipmentNameOnly(existingBySerial)}".`);
      return true;
    }

    if (selectedEquipmentObj) {
      const updatedEq: Equipment = {
        ...selectedEquipmentObj,
        serialNumber: cleanSn
      };
      if (setEquipment) {
        setEquipment(prev => {
          const next = prev.map(e => (e.id === updatedEq.id ? updatedEq : e));
          saveToStorage('mvl_equipment', next);
          return next;
        });
      } else {
        const localEq = loadFromStorage<Equipment[]>('mvl_equipment', equipment);
        saveToStorage('mvl_equipment', localEq.map(e => (e.id === updatedEq.id ? updatedEq : e)));
      }
      setSelectedEquipmentObj(updatedEq);
      setEquipmentSerialInput(cleanSn);
      await persistEquipmentToSupabase(updatedEq);
      showInlineSaveToast(`Número de serie "${cleanSn}" guardado en "${formatEquipmentNameOnly(updatedEq)}" (Supabase).`);
      return true;
    }

    const parsed = parseManualEquipmentText(equipmentInput.trim());
    const cleanName = formatCleanBrandModel(parsed.brand, parsed.model) || equipmentInput.trim() || `Equipo SN ${cleanSn}`;
    const newEq: Equipment = {
      id: `eq_${Date.now()}`,
      clientId: selectedClientId || 'general_catalog',
      plantId: selectedClient?.plants?.[0]?.id || '',
      name: cleanName,
      brand: parsed.brand,
      model: parsed.model || cleanName,
      serialNumber: cleanSn,
      oilType: 'Sintético S-460',
      capacity: '',
      filtersRequired: 'Kit estándar',
      status: 'active',
      lastMaintenance: new Date().toISOString().split('T')[0],
      nextMaintenance: new Date(Date.now() + 90 * 86400000).toISOString().split('T')[0],
      engineHours: 0,
      type: 'compresor',
      mode: 'venta'
    };

    if (setEquipment) {
      setEquipment(prev => {
        const next = [newEq, ...prev];
        saveToStorage('mvl_equipment', next);
        return next;
      });
    } else {
      const localEq = loadFromStorage<Equipment[]>('mvl_equipment', equipment);
      saveToStorage('mvl_equipment', [newEq, ...localEq]);
    }

    setSelectedEquipmentObj(newEq);
    if (!equipmentInput.trim()) setEquipmentInput(cleanName);
    setEquipmentSerialInput(cleanSn);
    await persistEquipmentToSupabase(newEq);
    showInlineSaveToast(`Número de serie "${cleanSn}" registrado y guardado en Supabase (equipment).`);
    return true;
  };

  const handleQuickCreateInventoryItem = async (
    rawValue: string,
    rowIndex: number,
    modeField: 'description' | 'partNumber'
  ): Promise<boolean> => {
    const cleanVal = rawValue.trim();
    if (!cleanVal) return false;

    const row = items[rowIndex];
    const description = modeField === 'description' ? cleanVal : (row?.description?.trim() || cleanVal);
    const partCode =
      modeField === 'partNumber'
        ? cleanVal.toUpperCase()
        : (row?.partNumber?.trim() || `REF-${Date.now().toString().slice(-5)}`).toUpperCase();

    const existing = inventory.find(
      i =>
        i.name.trim().toLowerCase() === description.toLowerCase() ||
        (modeField === 'partNumber' && i.code.trim().toUpperCase() === partCode)
    );
    if (existing) {
      handleApplyCatalogItemToRow(rowIndex, {
        description: existing.name,
        brand: existing.brand || '',
        partNumber: existing.code,
        unit: existing.unit || 'pza',
        price: existing.price || 0,
        deliveryTime: existing.stock > 0 ? 'Inmediata (Stock)' : 'Sobre pedido'
      });
      return true;
    }

    const newItem: InventoryItem = {
      id: `inv_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      code: partCode,
      name: description,
      category: 'otros',
      brand: row?.brand?.trim() || 'MVL',
      partNumber: partCode,
      stock: 0,
      minStock: 1,
      price: Number(row?.catalogPrice) || 0,
      unit: row?.unit || 'pza'
    };

    if (setInventory) {
      setInventory(prev => {
        const next = [newItem, ...prev];
        saveToStorage('mvl_inventory', next);
        return next;
      });
    } else {
      const localInv = loadFromStorage<InventoryItem[]>('mvl_inventory', inventory);
      saveToStorage('mvl_inventory', [newItem, ...localInv]);
    }

    handleUpdateItem(rowIndex, modeField, cleanVal);
    if (modeField === 'description' && !row?.partNumber) {
      handleUpdateItem(rowIndex, 'partNumber', partCode);
    }

    await persistInventoryItemToSupabase(newItem);
    showInlineSaveToast(`Producto "${description}" (${partCode}) guardado en Inventario de Supabase.`);
    return true;
  };

  const handleQuickCreateCatalogOption = async (
    category: CustomCatalogCategory,
    label: string,
    friendlyName: string
  ): Promise<boolean> => {
    const clean = label.trim();
    if (!clean) return false;
    await persistCustomCatalogOptionToSupabase(category, clean);
    showInlineSaveToast(`${friendlyName} "${clean}" guardado en Supabase.`);
    return true;
  };

  const handleSaveClientRfcOnEnter = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const cleanRfc = clientRfcInput.trim().toUpperCase();
    if (!cleanRfc) return;
    if (!selectedClient) {
      if (clientNameInput.trim()) {
        await handleQuickCreateClient(clientNameInput);
      }
      return;
    }
    const updatedClient: Client = { ...selectedClient, rfc: cleanRfc };
    const updatedClients = clients.map(c => (c.id === updatedClient.id ? updatedClient : c));
    setAllClients(updatedClients);
    saveToStorage('mvl_clients', updatedClients);
    setClients(updatedClients);
    await persistClientToSupabase(updatedClient);
    showInlineSaveToast(`RFC "${cleanRfc}" actualizado en "${selectedClient.name}" (Supabase).`);
  };

  const handleSaveClientContactFieldOnEnter = async (
    e: React.KeyboardEvent<HTMLInputElement>,
    field: 'address' | 'email' | 'phone' | 'whatsapp',
    rawValue: string
  ) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const cleanVal = rawValue.trim();
    if (!cleanVal) return;
    if (!selectedClient) {
      if (clientNameInput.trim()) {
        await handleQuickCreateClient(clientNameInput);
      }
      return;
    }
    const updatedClient: Client = {
      ...selectedClient,
      ...(field === 'address' ? { address: cleanVal } : {}),
      ...(field === 'email' ? { email: cleanVal } : {}),
      ...(field === 'phone' ? { phone: cleanVal, whatsapp: selectedClient.whatsapp || clientWhatsappInput.trim() || cleanVal } : {}),
      ...(field === 'whatsapp' ? { whatsapp: cleanVal, phone: selectedClient.phone || clientPhoneInput.trim() || cleanVal } : {})
    };
    const updatedClients = clients.map(c => (c.id === updatedClient.id ? updatedClient : c));
    setAllClients(updatedClients);
    saveToStorage('mvl_clients', updatedClients);
    setClients(updatedClients);
    await persistClientToSupabase(updatedClient);
    const labelMap = {
      address: 'Dirección del cliente',
      email: 'Correo electrónico',
      phone: 'Teléfono',
      whatsapp: 'WhatsApp'
    };
    showInlineSaveToast(`${labelMap[field]} actualizado en "${selectedClient.name}" (Supabase).`);
  };

  const applySelectedClientData = (found: Client) => {
    setSelectedClientId(found.id);
    setClientNameInput(found.name);
    setClientRfcInput(found.rfc || '');
    const firstPlant = found.plants?.[0];
    setPlantName(firstPlant?.name || found.city || '');
    const buildAddr = (addr?: string, city?: string) =>
      [addr?.trim(), city?.trim()].filter(Boolean).join(', ');
    setClientAddressInput(
      buildAddr(firstPlant?.address, firstPlant?.city) || buildAddr(found.address, found.city)
    );
    const mainContact = found.contacts?.find(c => c.isMainContact) || found.contacts?.[0];
    setContactName(mainContact?.name || '');
    setContactEmailInput(mainContact?.email || found.email || '');
    setClientPhoneInput(mainContact?.phone || found.phone || found.whatsapp || '');
    setClientWhatsappInput(found.whatsapp || mainContact?.phone || found.phone || '');

    const firstEq = equipment.find(eq => eq.clientId === found.id);
    if (firstEq) {
      setSelectedEquipmentObj(firstEq);
      setEquipmentInput(formatEquipmentNameOnly(firstEq));
      setEquipmentSerialInput((firstEq.serialNumber || '').trim());
    } else {
      setSelectedEquipmentObj(null);
      setEquipmentInput('');
      setEquipmentSerialInput('');
    }
  };

  const handleSelectClientOption = (opt: SmartComboboxOption<Client>) => {
    const found = opt.data;
    if (!found) return;
    applySelectedClientData(found);
  };

  const handleApplyCatalogItemToRow = (index: number, payload: CatalogItemPayload) => {
    setItems(prev => {
      const copy = [...prev];
      const currentQty = copy[index]?.quantity && copy[index].quantity > 0 ? copy[index].quantity : 1;
      copy[index] = {
        ...copy[index],
        description: payload.description,
        brand: payload.brand || copy[index]?.brand || '',
        partNumber: payload.partNumber || copy[index]?.partNumber || '',
        quantity: currentQty,
        unit: payload.unit || copy[index]?.unit || '',
        catalogPrice: payload.price,
        total: Number((currentQty * payload.price).toFixed(2)),
        deliveryTime: payload.deliveryTime || copy[index]?.deliveryTime || ''
      };
      return copy;
    });
  };

  // Handle template switch
  const handleSelectTemplate = (type: 'preventivo_horas' | 'emergencia_motor' | 'electronico_lcd' | 'libre') => {
    setQuoteTemplateType(type);
    const preset = templatePresets[type];
    if (preset) {
      setQuoteConcept(preset.concept);
      setDeliveryTimeInput(preset.deliveryTime);
      setCommercialTermsInput(preset.terms || DEFAULT_COMMERCIAL_TERMS);
      setScopeNotesInput(preset.scope || DEFAULT_SCOPE_NOTES);
      setItems(preset.items && preset.items.length > 0 ? JSON.parse(JSON.stringify(preset.items)) : []);
    }
  };

  // Calculations (with manual % or fixed $ discount)
  const calculatedRawSubtotal = useMemo(() => items.reduce((acc, it) => acc + (it.total || 0), 0), [items]);
  const calculatedDiscountAmount = useMemo(() => {
    const val = Math.max(0, Number(discountValue) || 0);
    if (discountType === 'amount') {
      return Number(Math.min(calculatedRawSubtotal, val).toFixed(2));
    }
    return Number(((calculatedRawSubtotal * Math.min(100, val)) / 100).toFixed(2));
  }, [calculatedRawSubtotal, discountType, discountValue]);
  const calculatedSubtotal = useMemo(
    () => Number(Math.max(0, calculatedRawSubtotal - calculatedDiscountAmount).toFixed(2)),
    [calculatedRawSubtotal, calculatedDiscountAmount]
  );
  const calculatedTax = useMemo(() => Number((calculatedSubtotal * 0.16).toFixed(2)), [calculatedSubtotal]);
  const calculatedTotal = useMemo(() => Number((calculatedSubtotal + calculatedTax).toFixed(2)), [calculatedSubtotal, calculatedTax]);

  // Add Item (defaults to qty 1 so typing a unit price computes the total immediately)
  const handleAddItem = () => {
    setItems(prev => [...prev, createBlankQuoteItem(prev.length + 1)]);
  };

  const handleUpdateItem = (index: number, field: keyof QuoteItem, value: any) => {
    setItems(prev => {
      const copy = [...prev];
      const target = { ...copy[index], [field]: value };
      if (field === 'quantity' || field === 'catalogPrice') {
        const q = field === 'quantity' ? Number(value) : target.quantity;
        const p = field === 'catalogPrice' ? Number(value) : target.catalogPrice;
        target.total = Number((q * p).toFixed(2));
      }
      copy[index] = target;
      return copy;
    });
  };

  const handleRemoveItem = (index: number) => {
    setItems(prev => prev.filter((_, i) => i !== index).map((it, i) => ({ ...it, partida: i + 1 })));
  };

  const handleEditQuote = (q: Quote) => {
    setEditingQuoteId(q.id);
    setFolNumInput(q.folNum);
    setQuoteConcept(q.concept);
    setQuoteCurrency(q.currency || 'MXN');
    setAgentName(q.agentName || loggedUserName);
    setClientNameInput(q.clientName);
    setClientRfcInput(q.clientRfc || '');
    setClientAddressInput(q.clientAddress || q.plantAddress || '');
    setContactEmailInput(q.contactEmail || q.clientEmail || '');
    setClientPhoneInput(q.clientPhone || q.whatsapp || q.clientWhatsapp || '');
    setClientWhatsappInput(q.whatsapp || q.clientWhatsapp || q.clientPhone || '');
    setPlantName(q.plantName || '');
    setContactName(q.contactName || '');
    setDeliveryTimeInput(q.deliveryLeadTime || '');
    setCommercialTermsInput(q.commercialConditions || DEFAULT_COMMERCIAL_TERMS);
    setScopeNotesInput(q.scopeNotes || DEFAULT_SCOPE_NOTES);
    if (q.discountType === 'amount' || (q.discountAmount && !q.discountRequested)) {
      setDiscountType('amount');
      setDiscountValue(Number(q.discountAmount) || 0);
    } else if (q.discountRequested && q.discountRequested > 0) {
      setDiscountType('percent');
      setDiscountValue(Number(q.discountRequested) || 0);
    } else {
      setDiscountType('percent');
      setDiscountValue(0);
    }
    if (q.itemsTable && q.itemsTable.length > 0) {
      setItems(q.itemsTable);
    } else if (q.items && q.items.length > 0) {
      setItems(q.items);
    }
    if (q.issuerPartnerId) {
      setSelectedPartnerId(q.issuerPartnerId);
    }
    if (q.corporateSignature) {
      setCorporateSignature(q.corporateSignature);
    }
    if (q.equipmentDetails) {
      const extractedSn =
        (q.equipmentDetails.serialNumber || '').trim() ||
        stripEmbeddedSerialFromText(q.equipmentDetails.model || '').serial ||
        stripEmbeddedSerialFromText(q.equipmentDetails.brand || '').serial;
      const matchedEq = extractedSn
        ? equipment.find(eq => (eq.serialNumber || '').trim().toLowerCase() === extractedSn.toLowerCase()) || null
        : null;
      setSelectedEquipmentObj(matchedEq);
      setEquipmentInput(formatEquipmentNameOnly(q.equipmentDetails));
      setEquipmentSerialInput(extractedSn);
    } else {
      setSelectedEquipmentObj(null);
      setEquipmentInput('');
      setEquipmentSerialInput('');
    }
    setActiveView('form');
  };

  // Save & Emit Quote II
  const [successNotice, setSuccessNotice] = useState<string | null>(null);
  const [selectedQuoteIds, setSelectedQuoteIds] = useState<string[]>([]);
  const [quoteToDelete, setQuoteToDelete] = useState<{ id: string; folNum: string; clientName?: string; total?: number } | null>(null);
  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false);
  const [isDeletingQuotes, setIsDeletingQuotes] = useState(false);

  const handleExecuteDeleteQuotes = async (quotesList: { id: string; folNum?: string }[]) => {
    if (!quotesList || quotesList.length === 0) return;
    setIsDeletingQuotes(true);
    try {
      const res = await deleteQuotesFromSupabase(quotesList);
      if (res.success) {
        setSuccessNotice(`🗑️ Se eliminaron permanentemente ${res.deletedCount} cotización(es) de Supabase y del sistema.`);
        setQuotes(prev => prev.filter(q => !quotesList.some(target => target.id === q.id)));
        setSelectedQuoteIds(prev => prev.filter(id => !quotesList.some(target => target.id === id)));
        setQuoteToDelete(null);
        setShowBulkDeleteConfirm(false);
        handleRefreshQuotesFromCloud();
      } else {
        alert(`Error al eliminar de Supabase: ${res.error || 'Intente de nuevo'}`);
      }
    } catch (err: any) {
      alert(`Error inesperado: ${err?.message || err}`);
    } finally {
      setIsDeletingQuotes(false);
    }
  };

  const canCoordinatorUseQuoteActions = (q: Quote) => isAdminUser || isQuoteAuthorizedStatus(q.status);

  const showAuthorizationRequiredNotice = (folNum?: string) => {
    setAuthLockNotice(
      `La cotización ${folNum ? `${folNum} ` : ''}está pendiente de autorización por Dirección. Los botones de Descargar PDF y WhatsApp se activarán al ser autorizada.`
    );
    setTimeout(() => setAuthLockNotice(null), 6000);
  };

  const handleSaveAndEmit = async (e?: React.FormEvent | React.MouseEvent) => {
    if (e && typeof e.preventDefault === 'function') {
      e.preventDefault();
    }
    if (isSubmittingQuote) return;

    setIsSubmittingQuote(true);
    setAuthLockNotice(null);

    try {
      let resolvedClientName = (clientNameInput.trim() || selectedClient?.name || '').trim();
      if (!resolvedClientName) {
        if (contactName.trim()) {
          resolvedClientName = `Cliente ${contactName.trim()}`;
        } else if (plantName.trim()) {
          resolvedClientName = `Cliente ${plantName.trim()}`;
        } else {
          resolvedClientName = 'Cliente General / Mostrador';
        }
        setClientNameInput(resolvedClientName);
      }

      const filledItems = (items || [])
        .filter(it =>
          Boolean(
            (it?.description || '').trim() ||
            (it?.partNumber || '').trim() ||
            (it?.brand || '').trim() ||
            Number(it?.catalogPrice) > 0 ||
            Number(it?.total) > 0
          )
        )
        .map((it, idx) => {
          const qty = Number(it.quantity) > 0 ? Number(it.quantity) : 1;
          const unitPrice = Number(it.catalogPrice) || 0;
          const lineTotal = Number((qty * unitPrice).toFixed(2));
          return {
            ...it,
            partida: idx + 1,
            description: (it.description || '').trim() || (it.partNumber || '').trim() || `Partida ${idx + 1}`,
            quantity: qty,
            unit: (it.unit || '').trim() || 'pza',
            catalogPrice: unitPrice,
            total: lineTotal
          };
        });

      // If no items have text or price, automatically use the template preset items so saving never aborts
      const effectiveItems: QuoteItem[] = filledItems.length > 0
        ? filledItems
        : (templatePresets?.[quoteTemplateType]?.items && templatePresets[quoteTemplateType].items.length > 0
            ? JSON.parse(JSON.stringify(templatePresets[quoteTemplateType].items))
            : [
                {
                  partida: 1,
                  description: quoteConcept.trim() || 'Servicio Técnico Industrial Especializado',
                  brand: 'MVL',
                  quantity: 1,
                  unit: 'servicio',
                  partNumber: 'SRV-01',
                  catalogPrice: 1500,
                  total: 1500,
                  deliveryTime: deliveryTimeInput || 'Inmediata'
                }
              ]);

      const resolvedConcept =
        quoteConcept.trim() ||
        effectiveItems.find(it => (it.description || '').trim())?.description?.trim() ||
        'Cotización Industrial de Servicio y Refacciones';

      const finalRawSubtotal = Number(effectiveItems.reduce((acc, it) => acc + (it.total || 0), 0).toFixed(2));
      const discVal = Math.max(0, Number(discountValue) || 0);
      const finalDiscountAmount =
        discountType === 'amount'
          ? Number(Math.min(finalRawSubtotal, discVal).toFixed(2))
          : Number(((finalRawSubtotal * Math.min(100, discVal)) / 100).toFixed(2));
      const finalSubtotal = Number(Math.max(0, finalRawSubtotal - finalDiscountAmount).toFixed(2));
      const finalTax = Number((finalSubtotal * 0.16).toFixed(2));
      const finalTotal = Number((finalSubtotal + finalTax).toFixed(2));
      const nowLocal = new Date();
      const localToday = `${nowLocal.getFullYear()}-${String(nowLocal.getMonth() + 1).padStart(2, '0')}-${String(nowLocal.getDate()).padStart(2, '0')}`;
      const validUntilDate = new Date(nowLocal.getTime() + 30 * 86400000);
      const localValidUntil = `${validUntilDate.getFullYear()}-${String(validUntilDate.getMonth() + 1).padStart(2, '0')}-${String(validUntilDate.getDate()).padStart(2, '0')}`;
      const activePartner = selectedPartner || INITIAL_ISSUER_PARTNERS[0];

      const quotePayload: Quote = {
        id: editingQuoteId || ('q_ii_' + Date.now()),
        folNum: (folNumInput || '').trim() || `COT-${nowLocal.getFullYear()}-${Date.now().toString().slice(-4)}`,
        clientId: selectedClientId || 'manual_client',
        clientName: resolvedClientName,
        date: localToday,
        validUntil: localValidUntil,
        concept: resolvedConcept,
        subtotal: finalSubtotal,
        tax: finalTax,
        total: finalTotal,
        currency: quoteCurrency,
        discountType: finalDiscountAmount > 0 ? discountType : undefined,
        discountRequested: discountType === 'percent' && discVal > 0 ? Math.min(100, discVal) : undefined,
        discountAmount: finalDiscountAmount > 0 ? finalDiscountAmount : undefined,
        status: 'pendiente_revision', // Every quote created/updated in Ventas MUST be authorized by Admin
        quoteCategory: 'personalizado',
        agentName: agentName || activePartner?.name || loggedUserName,
        createdByUsername: activeLoggedUser?.username || undefined,
        createdById: activeLoggedUser?.id || undefined,
        plantName: plantName.trim() || undefined,
        plantAddress: clientAddressInput.trim() || undefined,
        clientAddress: clientAddressInput.trim() || selectedClient?.address || undefined,
        clientRfc: clientRfcInput.trim() || selectedClient?.rfc || '',
        contactName: contactName.trim() || undefined,
        contactEmail: contactEmailInput.trim() || selectedClient?.contacts?.[0]?.email || selectedClient?.email || undefined,
        clientEmail: contactEmailInput.trim() || selectedClient?.contacts?.[0]?.email || selectedClient?.email || undefined,
        clientPhone:
          clientPhoneInput.trim() ||
          selectedClient?.contacts?.find(c => c.name?.toLowerCase() === contactName.trim().toLowerCase())?.phone ||
          selectedClient?.contacts?.[0]?.phone ||
          selectedClient?.phone ||
          clientWhatsappInput.trim() ||
          undefined,
        whatsapp:
          clientWhatsappInput.trim() ||
          clientPhoneInput.trim() ||
          selectedClient?.whatsapp ||
          selectedClient?.contacts?.find(c => c.name?.toLowerCase() === contactName.trim().toLowerCase())?.phone ||
          selectedClient?.contacts?.[0]?.phone ||
          selectedClient?.phone ||
          undefined,
        clientWhatsapp:
          clientWhatsappInput.trim() ||
          clientPhoneInput.trim() ||
          selectedClient?.whatsapp ||
          undefined,
        deliveryLeadTime: deliveryTimeInput.trim() || undefined,
        commercialConditions: commercialTermsInput.trim() || undefined,
        scopeNotes: scopeNotesInput.trim() || undefined,
        issuerPartnerId: activePartner?.id || 'partner_mvl',
        issuerPartnerName: activePartner?.name || 'MVL',
        issuerPartnerRfc: activePartner?.rfc || '',
        issuerPartnerBusinessName: activePartner?.businessName || '',
        issuerPartnerAddress: activePartner?.address || '',
        issuerPartnerPhone: activePartner?.phone || '',
        corporateSignature: corporateSignature || loadLocalUserSignature(usernameKey, activeLoggedUser),
        equipmentDetails: (() => {
          const manualSerial = equipmentSerialInput.trim();
          if (selectedEquipmentObj) {
            const cleanBrand = stripEmbeddedSerialFromText(selectedEquipmentObj.brand || '').cleanText;
            const cleanModel = stripEmbeddedSerialFromText(selectedEquipmentObj.model || '').cleanText;
            const isSame = cleanBrand.toLowerCase() === cleanModel.toLowerCase();
            return {
              equipmentType: selectedEquipmentObj.type === 'secador' ? 'Secador' : selectedEquipmentObj.type === 'aire_acondicionado' ? 'Aire Acondicionado' : selectedEquipmentObj.type === 'compresor' ? 'Compresor' : 'Otros',
              brand: isSame ? '' : cleanBrand,
              model: cleanModel || cleanBrand,
              serialNumber: manualSerial || (selectedEquipmentObj.serialNumber || '').trim(),
              capacity: selectedEquipmentObj.capacity,
              voltage: selectedEquipmentObj.voltage
            };
          }
          if (equipmentInput.trim() || manualSerial) {
            const parsed = parseManualEquipmentText(equipmentInput);
            return {
              equipmentType: 'Otros',
              brand: parsed.brand,
              model: parsed.model,
              serialNumber: manualSerial || parsed.serialNumber
            };
          }
          return undefined;
        })(),
        itemsTable: effectiveItems,
        items: effectiveItems
      };

      const wasEditing = Boolean(editingQuoteId);

      // Ensure this quote's ID & folio are NEVER blocked by a previous delete tombstone
      unmarkRecordsAsDeleted([quotePayload.id, quotePayload.folNum, 'fol_' + quotePayload.folNum]);

      // Persist SYNCHRONOUSLY to localStorage first so switching views immediately NEVER loses the quote
      const existingStoredII = loadFromStorage<Quote[]>('mvl_quotes_ii', []);
      const baseMapII = new Map<string, Quote>();
      existingStoredII.forEach(item => item?.id && baseMapII.set(item.id, item));
      baseMapII.set(quotePayload.id, quotePayload);
      const nextStoredII = sortQuotesNewestFirst(Array.from(baseMapII.values()));
      saveToStorage('mvl_quotes_ii', nextStoredII);

      setQuotes(prev => {
        const viewMap = new Map<string, Quote>();
        prev.forEach(item => item?.id && viewMap.set(item.id, item));
        nextStoredII.forEach(item => item?.id && viewMap.set(item.id, item));
        viewMap.set(quotePayload.id, quotePayload);
        return sortQuotesNewestFirst(Array.from(viewMap.values()));
      });
      if (editingQuoteId) {
        setEditingQuoteId(null);
      }

      // Also sync into mvl_quotes storage so Coordinator and Admin views stay 100% in sync
      const existingStoredQ1 = loadFromStorage<Quote[]>('mvl_quotes', []);
      const baseMapQ1 = new Map<string, Quote>();
      existingStoredQ1.forEach(item => item?.id && baseMapQ1.set(item.id, item));
      baseMapQ1.set(quotePayload.id, quotePayload);
      saveToStorage('mvl_quotes', sortQuotesNewestFirst(Array.from(baseMapQ1.values())));

      // 2. Persist directly to Supabase and send notifications BEFORE navigating
      const persistWithRetry = async (): Promise<boolean> => {
        let saved = await persistQuoteIIToSupabase(quotePayload);
        if (!saved) {
          await new Promise(resolve => setTimeout(resolve, 400));
          saved = await persistQuoteIIToSupabase(quotePayload);
        }
        return saved;
      };

      const cloudTimeout = new Promise<boolean>(resolve => setTimeout(() => resolve(false), 5000));
      const [cloudSaved, adminNotifRes] = await Promise.all([
        Promise.race([persistWithRetry(), cloudTimeout]).catch(() => false),
        addNotificationAsync(
          {
            title: wasEditing ? 'Cotización II Actualizada (Pendiente de Autorización)' : 'Nueva Cotización Pendiente de Autorización',
            message: `${loggedUserName || agentName} ${wasEditing ? 'actualizó' : 'creó'} la cotización ${quotePayload.folNum} (${resolvedClientName}) por $${finalTotal.toLocaleString('es-MX', { minimumFractionDigits: 2 })} ${quoteCurrency}. Requiere tu autorización.`,
            type: 'quote_pending',
            quoteFolNum: quotePayload.folNum,
            quoteId: quotePayload.id,
            clientName: resolvedClientName,
            total: finalTotal,
            currency: quoteCurrency,
            createdByUsername: activeLoggedUser?.username,
            createdByName: loggedUserName || agentName,
            targetRole: 'admin'
          },
          { playSound: false, showLocalPopup: false }
        ).catch(() => ({ cloudSaved: false })),
        addNotificationAsync(
          {
            title: wasEditing ? 'Cotización II Actualizada y Registrada' : 'Cotización II Registrada Exitosamente',
            message: `La cotización ${quotePayload.folNum} (${resolvedClientName}) por $${finalTotal.toLocaleString('es-MX', { minimumFractionDigits: 2 })} ${quoteCurrency} fue registrada y enviada a Dirección para su autorización.`,
            type: 'quote_saved',
            quoteFolNum: quotePayload.folNum,
            quoteId: quotePayload.id,
            clientName: resolvedClientName,
            total: finalTotal,
            currency: quoteCurrency,
            createdByUsername: activeLoggedUser?.username,
            targetUsername: activeLoggedUser?.username,
            createdByName: loggedUserName || agentName,
            targetRole: 'coordinator'
          },
          { playSound: false, showLocalPopup: false }
        ).catch(() => ({ cloudSaved: false }))
      ]);

      persistUserSignatureToSupabase(usernameKey, corporateSignature).catch(() => {});
      broadcastQuoteSyncEvent({ quote: quotePayload, action: wasEditing ? 'updated' : 'created' }).catch(() => {});
      window.dispatchEvent(new CustomEvent('mvl:quotes-updated', { detail: { updatedQuote: quotePayload } }));

      // 3. Cache for popup modal and trigger redirection to Estatus de cotizaciones
      saveToStorage('mvl_recent_quote_authorization_modal', quotePayload);
      playBeepSound('saved');

      // Dispatch event to activate authorization popup in Estatus de cotizaciones
      window.dispatchEvent(
        new CustomEvent('mvl:quote-sent-for-authorization', {
          detail: { quote: quotePayload }
        })
      );

      // Reset form cleanly for next quote
      resetNewQuoteForm(nextStoredII);
      setSearchQuery('');
      setStatusFilter('all');

      setSavedPendingCloudStatus(cloudSaved ? 'saved' : 'local_only');
      checkCloudQuotesCount();

      if (onGoToHistory) {
        onGoToHistory();
      } else {
        setSavedPendingModalQuote(quotePayload);
      }

      if (cloudSaved) {
        setSuccessNotice(
          wasEditing
            ? `✅ Cotización II ${quotePayload.folNum} actualizada, guardada en Supabase y notificada a Dirección.`
            : `✅ Cotización II ${quotePayload.folNum} guardada en Supabase y enviada a Dirección${adminNotifRes?.cloudSaved ? ' (notificación entregada en tiempo real)' : ''}. El PDF y WhatsApp se activarán al ser autorizada.`
        );
      } else {
        setAuthLockNotice(
          `⚠️ La cotización ${quotePayload.folNum} se guardó localmente, pero hubo un problema de conexión con Supabase. Verifica tu internet y presiona "Sincronizar Supabase".`
        );
      }
    } catch (err: any) {
      console.error('Error saving Quote II:', err);
      setAuthLockNotice(`⚠️ Error al guardar la cotización: ${err?.message || 'Error inesperado. Intenta de nuevo.'}`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setIsSubmittingQuote(false);
    }
  };

  const [isDownloadingPdf, setIsDownloadingPdf] = useState<string | null>(null);

  const handleDownloadPdf = async (q: Quote) => {
    if (!canCoordinatorUseQuoteActions(q)) {
      showAuthorizationRequiredNotice(q.folNum);
      return;
    }
    try {
      setIsDownloadingPdf(q.id);
      await downloadQuoteAsPdf(q);
      setSuccessNotice(`✅ Cotización ${q.folNum} descargada correctamente en PDF.`);
    } catch (e) {
      console.error('Error downloading PDF:', e);
      setAuthLockNotice('Error al generar el PDF. Por favor intente de nuevo.');
    } finally {
      setIsDownloadingPdf(null);
    }
  };

  const handleShareWhatsApp = async (q: Quote) => {
    if (!canCoordinatorUseQuoteActions(q)) {
      showAuthorizationRequiredNotice(q.folNum);
      return;
    }
    handleDownloadPdf(q);
    const wa = buildQuoteWhatsAppUrl(q, clients, loggedUserName);
    window.open(wa.url, '_blank', 'noopener,noreferrer');
    if (wa.hasClientPhone) {
      setSuccessNotice(`📲 Abriendo WhatsApp del cliente ${q.clientName} (${wa.phoneDisplay}) y descargando PDF ${q.folNum}.`);
    } else {
      setSuccessNotice(`📲 Se descargó el PDF ${q.folNum} y se abrió WhatsApp para elegir el contacto del cliente.`);
    }
  };

  // Search & Filter State in List
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pendiente_revision' | 'autorizada' | 'approved'>('all');

  const doesQuoteBelongToUser = (q: Quote): boolean => {
    if (isAdminUser) return true; // Administrators see all quotes
    if (!activeLoggedUser) return true;

    const myUsername = (activeLoggedUser.username || '').toLowerCase().trim();
    const myName = (activeLoggedUser.name || '').toLowerCase().trim();
    const myId = (activeLoggedUser.id || '').toLowerCase().trim();

    if (q.createdById && myId && q.createdById.toLowerCase().trim() === myId) return true;
    if (q.createdByUsername && myUsername && q.createdByUsername.toLowerCase().trim() === myUsername) return true;

    const qAgent = (q.agentName || '').toLowerCase().trim();
    if (qAgent && myName && (qAgent.includes(myName) || myName.includes(qAgent))) return true;
    if (qAgent && myUsername && qAgent.includes(myUsername)) return true;

    const sigName = (q.corporateSignature?.name || '').toLowerCase().trim();
    if (sigName && myName && (sigName.includes(myName) || myName.includes(sigName))) return true;

    return false;
  };

  const userScopedQuotes = quotes.filter(doesQuoteBelongToUser);

  const filteredQuotes = userScopedQuotes.filter(q => {
    const query = (searchQuery || '').trim().toLowerCase();
    const matchSearch =
      !query ||
      (q.folNum || '').toLowerCase().includes(query) ||
      (q.clientName || '').toLowerCase().includes(query) ||
      (q.concept || '').toLowerCase().includes(query) ||
      (q.agentName || '').toLowerCase().includes(query);
    const matchStatus =
      statusFilter === 'all'
        ? true
        : statusFilter === 'autorizada'
          ? (q.status === 'autorizada' || q.status === 'approved')
          : statusFilter === 'pendiente_revision'
            ? (!q.status || q.status === 'pendiente_revision' || q.status === 'draft' || q.status === 'sent')
            : q.status === statusFilter;
    return matchSearch && matchStatus;
  });

  return (
    <div className="space-y-6 w-full max-w-full overflow-x-hidden">
      
      {/* Module Header Bar */}
      <div className="bg-white p-3.5 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 w-full max-w-full">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="bg-[#0196C1]/10 text-[#0196C1] text-[10px] font-black px-2.5 py-1 rounded-lg uppercase tracking-wider">
              Módulo Especializado Industrial
            </span>
            <span className="bg-amber-100 text-amber-800 text-[10px] font-black px-2.5 py-1 rounded-lg uppercase tracking-wider">
              Cotizaciones II
            </span>
            {supabaseStatus === 'connected' ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-emerald-50 text-emerald-700 text-[10px] font-bold rounded-lg border border-emerald-200" title="Tablas public.quotes y public.quotes_ii conectadas">
                <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-ping"></span>
                <span>Supabase Conectado {supabaseCloudCount !== null ? `(${supabaseCloudCount} en nube)` : ''}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-amber-50 text-amber-700 text-[10px] font-bold rounded-lg border border-amber-200">
                <span className="w-1.5 h-1.5 bg-amber-500 rounded-full animate-pulse"></span>
                <span>Sincronizando con Supabase...</span>
              </span>
            )}
          </div>
          <h2 className="text-xl font-black text-slate-900 mt-1">Gestión Avanzada de Cotizaciones Industriales (Preventivos, Emergencias & Componentes)</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Formularios especializados inspirados en servicios técnicos de alta precisión con marcas, tiempos de entrega y alcances personalizados.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={handleManualSyncQuotesWithCloud}
            disabled={isManualSyncing}
            title="Sincronizar y respaldar todas las cotizaciones locales directamente a las tablas quotes y quotes_ii de Supabase"
            className="flex-1 sm:flex-none px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer transition-all flex items-center justify-center gap-1.5 disabled:opacity-60 disabled:cursor-wait"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isManualSyncing ? 'animate-spin text-[#0196C1]' : ''}`} />
            <span>{isManualSyncing ? 'Sincronizando...' : 'Sincronizar Supabase'}</span>
          </button>
          <button
            type="button"
            disabled={activeView === 'form'}
            onClick={() => {
              resetNewQuoteForm();
              setActiveView('form');
            }}
            title={
              activeView === 'form'
                ? 'Ya estás capturando una cotización. Guarda los cambios o consulta el historial para crear otra.'
                : 'Crear una nueva cotización industrial'
            }
            className={`flex-1 sm:flex-none px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
              activeView === 'form'
                ? 'bg-slate-100 text-slate-400 border border-slate-200/80 cursor-not-allowed opacity-65'
                : 'bg-[#0196C1] hover:bg-[#017fa4] active:scale-[0.98] text-white shadow-xs cursor-pointer'
            }`}
          >
            <Plus className="w-4 h-4" /> Nueva Cotización II
          </button>
          <button
            type="button"
            onClick={() => setActiveView('list')}
            className={`flex-1 sm:flex-none px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer transition-all flex items-center justify-center gap-1.5 ${
              activeView === 'list' 
                ? 'bg-slate-900 text-white shadow-sm' 
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <FileText className="w-4 h-4" /> Historial ({quotes.length})
          </button>
        </div>
      </div>

      {successNotice && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-bold flex items-center justify-between">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            {successNotice}
          </span>
          <button onClick={() => setSuccessNotice(null)} className="text-emerald-600 hover:text-emerald-900 cursor-pointer">✕</button>
        </div>
      )}

      {authLockNotice && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-xs font-bold flex items-center justify-between">
          <span className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-amber-600 shrink-0" />
            {authLockNotice}
          </span>
          <button onClick={() => setAuthLockNotice(null)} className="text-amber-600 hover:text-amber-900 cursor-pointer">✕</button>
        </div>
      )}

      {inlineSaveToast && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-xl text-emerald-900 text-xs font-bold flex items-center justify-between shadow-xs animate-in fade-in duration-150">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            {inlineSaveToast}
          </span>
          <button type="button" onClick={() => setInlineSaveToast(null)} className="text-emerald-700 hover:text-emerald-950 cursor-pointer">✕</button>
        </div>
      )}

      {/* VIEW: FORM */}
      {activeView === 'form' && (
        <form noValidate onSubmit={handleSaveAndEmit} className="bg-white p-3.5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-sm space-y-6 w-full max-w-full overflow-x-hidden">
          
          {/* Template Selector Banner */}
          <div className="p-4 bg-sky-50/70 border border-sky-100 rounded-2xl space-y-2.5">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
              <span className="text-xs font-black text-[#0196C1] uppercase flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#0196C1]" /> Seleccionar Plantilla Industrial Especializada:
              </span>
              <button
                type="button"
                onClick={() => {
                  const currentPreset = templatePresets[quoteTemplateType];
                  setCustomizeConceptInput(currentPreset.concept);
                  setCustomizeDeliveryInput(currentPreset.deliveryTime);
                  setCustomizeTermsInput(currentPreset.terms);
                  setCustomizeScopeInput(currentPreset.scope);
                  setCustomizeItems(currentPreset.items ? JSON.parse(JSON.stringify(currentPreset.items)) : items);
                  setShowCustomizeModal(true);
                }}
                className="text-[10px] text-[#0196C1] hover:underline font-black cursor-pointer flex items-center gap-1 bg-white px-3 py-1.5 rounded-xl border border-sky-200 shadow-2xs"
              >
                Personalizar Plantilla Actual ({quoteTemplateType.replace('_', ' ').toUpperCase()}) ⚙️
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              {[
                { id: 'preventivo_horas', label: '🛠️ Preventivo por Horas (6K/4K hrs)', desc: 'Kits de filtros y MDO' },
                { id: 'emergencia_motor', label: '⚡ Emergencia / Electromecánico', desc: 'Motor 50HP con horneado y rodamientos' },
                { id: 'electronico_lcd', label: '🖥️ Componente Electrónico / LCD', desc: 'Reemplazo módulo Delcos XL-L' },
                { id: 'libre', label: '📝 Cotización Libre a Medida', desc: 'Personalizada desde cero' }
              ].map(tpl => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleSelectTemplate(tpl.id as any)}
                  className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                    quoteTemplateType === tpl.id
                      ? 'bg-white border-[#0196C1] shadow-xs ring-1 ring-[#0196C1]'
                      : 'bg-white/60 border-slate-200 hover:bg-white text-slate-700'
                  }`}
                >
                  <span className="block text-xs font-black text-slate-900">{tpl.label}</span>
                  <span className="text-[10px] text-slate-500 block mt-0.5">{tpl.desc}</span>
                </button>
              ))}
            </div>
          </div>

          {/* ¿QUÉ SOCIO EMITIRÁ FACTURA? (EMISOR DE LA COTIZACIÓN) */}
          <div className="bg-sky-50/80 p-4 rounded-2xl border border-sky-200 space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <label className="text-[11px] font-black text-sky-900 uppercase flex items-center gap-1.5">
                <Shield className="w-4 h-4 text-[#0196C1]" /> ¿Qué Socio Emitirá Factura? (Emisor de la Cotización)
              </label>
              <button
                type="button"
                onClick={() => {
                  setEditingPartner(null);
                  setPartnerFormData({});
                  setShowManagePartnersModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[#0196C1] hover:bg-[#017fa4] text-white rounded-xl shadow-xs transition-colors cursor-pointer self-start sm:self-auto"
                title="Registrar nuevo emisor o editar socios fiscales"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nuevo Emisor / Gestionar Socios ⚙️</span>
              </button>
            </div>
            <select
              value={selectedPartnerId}
              onChange={e => setSelectedPartnerId(e.target.value)}
              className="w-full text-xs p-2.5 bg-white border border-sky-200 rounded-xl font-bold text-slate-800 outline-none cursor-pointer"
            >
              {issuerPartners.map(p => (
                <option key={p.id} value={p.id}>
                  {p.name} — RFC: {p.rfc} ({p.businessName})
                </option>
              ))}
            </select>
          </div>

          {/* Section 1: Client (Smart Search + Manual), Folio & Currency */}
          <div ref={clientSectionRef} className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 bg-slate-50/80 rounded-xl border border-slate-200/70">
            <div>
              <label className="block text-[10px] font-black text-slate-600 uppercase mb-1 flex items-center justify-between">
                <span>Cliente / Empresa:</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowNewClientModal(true)}
                    className="text-[9px] font-black text-white bg-[#0196C1] hover:bg-[#017fa4] px-2 py-0.5 rounded-full flex items-center gap-1 cursor-pointer shadow-sm"
                  >
                    + Nuevo Cliente
                  </button>
                  <span className="text-[9px] font-bold text-[#0196C1]">
                    {selectedClient ? '✓ Catálogo' : '✏️ Manual'}
                  </span>
                </div>
              </label>
              <SmartCombobox
                value={clientNameInput}
                onChange={val => {
                  setClientNameInput(val);
                  const exact = clients.find(c => c.name.toLowerCase() === val.trim().toLowerCase());
                  if (exact) {
                    applySelectedClientData(exact);
                  } else {
                    setSelectedClientId('');
                  }
                }}
                onSelectOption={handleSelectClientOption}
                onCreateCustom={handleQuickCreateClient}
                createEntityLabel="cliente"
                options={clientOptions}
                placeholder="Buscar cliente o escribir nombre nuevo y Enter..."
                showSearchIcon
                dropdownMinWidth={300}
                inputClassName="font-bold text-slate-800 py-2.5"
              />
              <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                <span className="text-[10px] font-bold text-slate-500">Acceso rápido:</span>
                {clients.slice(0, 3).map(c => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => applySelectedClientData(c)}
                    className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 hover:bg-sky-50 hover:text-[#0196C1] hover:border-sky-300 text-slate-700 border border-slate-200 transition-colors cursor-pointer shadow-2xs"
                  >
                    🏢 {c.name}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setClientNameInput('Cliente General / Mostrador');
                    setSelectedClientId('client_mostrador');
                  }}
                  className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-sky-50 hover:bg-sky-100 text-[#0196C1] border border-sky-200 transition-colors cursor-pointer shadow-2xs"
                >
                  ⚡ Cliente General
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">Folio de Cotización:</label>
              <input
                type="text"
                value={folNumInput}
                onChange={e => setFolNumInput(e.target.value)}
                className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-lg font-mono font-bold text-slate-800 outline-none focus:border-[#0196C1]"
              />
            </div>

            <div>
              <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">Moneda / Divisa:</label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setQuoteCurrency('MXN')}
                  className={`flex-1 py-2 rounded-lg text-xs font-bold border cursor-pointer ${quoteCurrency === 'MXN' ? 'bg-[#0196C1] text-white border-[#0196C1]' : 'bg-white text-slate-700 border-slate-200'}`}
                >
                  MXN (Pesos)
                </button>
                <button
                  type="button"
                  onClick={() => setQuoteCurrency('USD')}
                  className={`flex-1 py-2 rounded-lg text-xs font-bold border cursor-pointer ${quoteCurrency === 'USD' ? 'bg-[#0196C1] text-white border-[#0196C1]' : 'bg-white text-slate-700 border-slate-200'}`}
                >
                  USD (Dólares)
                </button>
              </div>
            </div>

            {/* Row 2: Auto-synced Client RFC, Phone(s) & WhatsApp */}
            <div>
              <label className="block text-[10px] font-black text-slate-600 uppercase mb-1 flex items-center justify-between gap-1">
                <span>RFC del Cliente:</span>
                {(selectedClient || clientNameInput.trim()) && <span className="text-[9px] font-bold text-emerald-700 whitespace-nowrap">Enter = Guardar BD</span>}
              </label>
              <input
                type="text"
                value={clientRfcInput}
                onChange={e => setClientRfcInput(e.target.value.toUpperCase())}
                onKeyDown={handleSaveClientRfcOnEnter}
                placeholder="XAXX010101000 (Enter para guardar)"
                className="w-full text-xs p-2 bg-white border border-slate-200 rounded-lg font-mono font-bold text-slate-800 outline-none focus:border-[#0196C1]"
              />
            </div>

            <div>
              <label className="block text-[10px] font-black text-slate-600 uppercase mb-1 flex items-center justify-between gap-1">
                <span className="flex items-center gap-1"><Phone className="w-3 h-3 text-[#0196C1]" /> Teléfono(s) del Cliente:</span>
                {(selectedClient || clientNameInput.trim()) && <span className="text-[9px] font-bold text-emerald-700 whitespace-nowrap">Enter = Guardar BD</span>}
              </label>
              <input
                type="tel"
                value={clientPhoneInput}
                onChange={e => setClientPhoneInput(e.target.value)}
                onKeyDown={e => handleSaveClientContactFieldOnEnter(e, 'phone', clientPhoneInput)}
                placeholder="Ej. 477 123 4567 (Escribir + Enter)"
                className="w-full text-xs p-2 bg-white border border-slate-200 rounded-lg font-bold text-slate-800 outline-none focus:border-[#0196C1]"
              />
            </div>

            <div>
              <label className="block text-[10px] font-black text-slate-600 uppercase mb-1 flex items-center justify-between gap-1">
                <span className="flex items-center gap-1"><MessageCircle className="w-3 h-3 text-emerald-600" /> WhatsApp del Cliente:</span>
                {(selectedClient || clientNameInput.trim()) && <span className="text-[9px] font-bold text-emerald-700 whitespace-nowrap">Enter = Guardar BD</span>}
              </label>
              <input
                type="tel"
                value={clientWhatsappInput}
                onChange={e => setClientWhatsappInput(e.target.value)}
                onKeyDown={e => handleSaveClientContactFieldOnEnter(e, 'whatsapp', clientWhatsappInput)}
                placeholder="Ej. 477 987 6543 (Escribir + Enter)"
                className="w-full text-xs p-2 bg-white border border-emerald-200 rounded-lg font-bold text-slate-800 outline-none focus:border-emerald-500"
              />
            </div>

            {/* Row 3: Auto-synced Client Address (2 cols) & Email (1 col) */}
            <div className="sm:col-span-2">
              <label className="block text-[10px] font-black text-slate-600 uppercase mb-1 flex items-center justify-between gap-1">
                <span className="flex items-center gap-1"><Building2 className="w-3 h-3 text-[#0196C1]" /> Dirección del Cliente:</span>
                {(selectedClient || clientNameInput.trim()) && <span className="text-[9px] font-bold text-emerald-700 whitespace-nowrap">Enter = Guardar BD</span>}
              </label>
              <input
                type="text"
                value={clientAddressInput}
                onChange={e => setClientAddressInput(e.target.value)}
                onKeyDown={e => handleSaveClientContactFieldOnEnter(e, 'address', clientAddressInput)}
                placeholder="Calle, número, colonia, ciudad... (Escribir + Enter)"
                className="w-full text-xs p-2 bg-white border border-slate-200 rounded-lg font-bold text-slate-800 outline-none focus:border-[#0196C1]"
              />
            </div>

            <div>
              <label className="block text-[10px] font-black text-slate-600 uppercase mb-1 flex items-center justify-between gap-1">
                <span className="flex items-center gap-1"><Mail className="w-3 h-3 text-[#0196C1]" /> Correo Electrónico:</span>
                {(selectedClient || clientNameInput.trim()) && <span className="text-[9px] font-bold text-emerald-700 whitespace-nowrap">Enter = Guardar BD</span>}
              </label>
              <input
                type="email"
                value={contactEmailInput}
                onChange={e => setContactEmailInput(e.target.value)}
                onKeyDown={e => handleSaveClientContactFieldOnEnter(e, 'email', contactEmailInput)}
                placeholder="correo@empresa.com (Escribir + Enter)"
                className="w-full text-xs p-2 bg-white border border-slate-200 rounded-lg font-bold text-slate-800 outline-none focus:border-[#0196C1]"
              />
            </div>

            {/* Row 4: Smart Equipment, Serial Number (SN) & Plant */}
            <div>
              <label className="block text-[10px] font-black text-slate-600 uppercase mb-1 flex items-center justify-between gap-1">
                <span>Equipo / Maquinaria:</span>
                <span className="text-[9px] font-bold text-emerald-700 whitespace-nowrap">Enter = Guardar BD</span>
              </label>
              <SmartCombobox
                value={equipmentInput}
                onChange={val => {
                  const parsed = stripEmbeddedSerialFromText(val);
                  setEquipmentInput(val);
                  if (parsed.serial && !equipmentSerialInput.trim()) {
                    setEquipmentSerialInput(parsed.serial);
                  }
                  if (!val.trim()) {
                    setSelectedEquipmentObj(null);
                  } else if (selectedEquipmentObj && val.trim() !== formatEquipmentNameOnly(selectedEquipmentObj)) {
                    setSelectedEquipmentObj(null);
                  }
                }}
                onSelectOption={opt => {
                  if (opt.data?.eq) {
                    const eq = opt.data.eq;
                    setSelectedEquipmentObj(eq);
                    setEquipmentInput(formatEquipmentNameOnly(eq));
                    setEquipmentSerialInput((eq.serialNumber || '').trim());
                  } else {
                    setSelectedEquipmentObj(null);
                  }
                }}
                onCreateCustom={handleQuickCreateEquipment}
                createEntityLabel="equipo"
                options={equipmentOptions}
                placeholder="Buscar equipo o escribir nuevo y Enter..."
                showSearchIcon
                dropdownMinWidth={320}
                inputClassName="font-bold text-slate-800 py-2"
              />
            </div>

            <div>
              <label className="block text-[10px] font-black text-slate-600 uppercase mb-1 flex items-center justify-between gap-1">
                <span>Número de Serie (SN):</span>
                <span className="text-[9px] font-bold text-emerald-700 whitespace-nowrap">Enter = Guardar BD</span>
              </label>
              <SmartCombobox
                value={equipmentSerialInput}
                onChange={val => {
                  setEquipmentSerialInput(val);
                  const matched = equipment.find(
                    eq =>
                      (eq.serialNumber || '').trim().toLowerCase() === val.trim().toLowerCase() &&
                      (!selectedClientId || eq.clientId === selectedClientId)
                  );
                  if (matched) {
                    setSelectedEquipmentObj(matched);
                    if (!equipmentInput.trim()) {
                      setEquipmentInput(formatEquipmentNameOnly(matched));
                    }
                  }
                }}
                onSelectOption={opt => {
                  if (opt.data) {
                    const eq = opt.data;
                    setSelectedEquipmentObj(eq);
                    setEquipmentSerialInput((eq.serialNumber || '').trim());
                    setEquipmentInput(formatEquipmentNameOnly(eq));
                  }
                }}
                onCreateCustom={handleQuickSaveEquipmentSerial}
                createEntityLabel="número de serie"
                options={serialOptions}
                placeholder="Ej. APF207379 (Buscar o escribir + Enter)"
                dropdownMinWidth={300}
                inputClassName="font-mono font-bold text-slate-800 py-2"
              />
            </div>

            <div>
              <label className="block text-[10px] font-black text-slate-600 uppercase mb-1 flex items-center justify-between gap-1">
                <span>Planta / Sucursal:</span>
                <span className="text-[9px] font-bold text-emerald-700 whitespace-nowrap">Enter = Guardar BD</span>
              </label>
              <SmartCombobox
                value={plantName}
                onChange={setPlantName}
                onSelectOption={opt => {
                  const matchedPlant = selectedClient?.plants?.find(
                    p => p.name.trim().toLowerCase() === (opt.label || '').trim().toLowerCase()
                  );
                  if (matchedPlant && (matchedPlant.address || matchedPlant.city)) {
                    setClientAddressInput([matchedPlant.address, matchedPlant.city].filter(Boolean).join(', '));
                  }
                }}
                onCreateCustom={handleQuickCreatePlant}
                createEntityLabel="planta"
                options={plantOptions}
                placeholder="Seleccionar o escribir planta y Enter..."
                inputClassName="font-bold text-slate-800 py-2"
              />
            </div>
          </div>

          {/* Section 2: Details, Advisor & Smart Contact */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-[10px] font-black text-slate-600 uppercase mb-1 flex items-center justify-between">
                <span>Concepto / Oferta Técnica:</span>
                <span className="text-[9px] font-bold text-emerald-700">Enter guarda en catálogo</span>
              </label>
              <SmartCombobox
                value={quoteConcept}
                onChange={setQuoteConcept}
                onCreateCustom={val => handleQuickCreateCatalogOption('concept', val, 'Concepto')}
                createEntityLabel="concepto"
                options={conceptOptions}
                placeholder="Buscar servicio o escribir concepto y Enter..."
                dropdownMinWidth={380}
                inputClassName="bg-slate-50 font-bold text-slate-800 py-2.5"
              />
            </div>

            <div>
              <label className="block text-[10px] font-black text-slate-600 uppercase mb-1 flex items-center justify-between">
                <span>Asesor / Usuario Emisor:</span>
                <span className="text-[9px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">Automático</span>
              </label>
              <input
                type="text"
                value={agentName}
                readOnly
                className="w-full text-xs p-2.5 bg-sky-50/70 border border-sky-200 rounded-lg font-bold text-[#0196C1] outline-none cursor-not-allowed"
                title="Asignado automáticamente según el usuario con sesión activa"
              />
            </div>

            <div>
              <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">Atención / Contacto:</label>
              <SmartCombobox
                value={contactName}
                onChange={setContactName}
                onSelectOption={opt => {
                  if (opt.data?.email) setContactEmailInput(opt.data.email);
                  if (opt.data?.phone) {
                    setClientPhoneInput(opt.data.phone);
                    if (!clientWhatsappInput.trim()) setClientWhatsappInput(opt.data.phone);
                  }
                }}
                onCreateCustom={handleQuickCreateContact}
                createEntityLabel="contacto"
                options={contactOptions}
                placeholder="Buscar contacto o escribir y Enter..."
                dropdownMinWidth={260}
                inputClassName="bg-slate-50 font-bold text-slate-800 py-2.5"
              />
            </div>
          </div>

          {/* Section 3: Itemized Table with Smart Searchable Catalog + Manual Entry */}
          <div ref={itemsSectionRef} className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2">
              <div>
                <label className="text-xs font-black text-slate-800 uppercase flex items-center gap-1.5">
                  <Wrench className="w-4 h-4 text-[#0196C1]" /> Partidas, Refacciones, Kits & Mano de Obra:
                </label>
                <span className="text-[10px] text-slate-500">
                  Haz clic o escribe en Descripción, Marca o No. de Parte para jalar automáticamente del inventario/kits, o captura libremente.
                </span>
              </div>
              <button
                type="button"
                onClick={handleAddItem}
                className="px-3 py-1.5 bg-[#0196C1] hover:bg-[#017fa4] text-white text-xs font-bold rounded-lg flex items-center gap-1 cursor-pointer shadow-xs self-start sm:self-auto"
              >
                <Plus className="w-3.5 h-3.5" /> Agregar Partida
              </button>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-x-auto bg-white">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-100 text-slate-700 font-extrabold uppercase text-[9px] border-b border-slate-200">
                  <tr>
                    <th className="p-2.5 text-center w-10">#</th>
                    <th className="p-2.5 min-w-[210px]">Descripción del Servicio / Refacción</th>
                    <th className="p-2.5 min-w-[120px]">Marca</th>
                    <th className="p-2.5 min-w-[150px]">No. de Parte</th>
                    <th className="p-2.5 text-center min-w-[75px]">Cant.</th>
                    <th className="p-2.5 text-center min-w-[85px]">Unidad</th>
                    <th className="p-2.5 min-w-[125px] text-right">P. Unitario ({quoteCurrency})</th>
                    <th className="p-2.5 min-w-[115px] text-right">Total ({quoteCurrency})</th>
                    <th className="p-2.5 min-w-[120px]">Tiempo de Entrega</th>
                    <th className="p-2.5 text-center w-12">Quitar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.length === 0 && (
                    <tr>
                      <td colSpan={10} className="p-6 text-center bg-slate-50/70">
                        <p className="text-xs font-bold text-slate-600 mb-2">
                          Aún no has agregado partidas a esta cotización.
                        </p>
                        <button
                          type="button"
                          onClick={handleAddItem}
                          className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0196C1] hover:bg-[#017fa4] text-white text-xs font-black rounded-lg cursor-pointer shadow-xs"
                        >
                          <Plus className="w-3.5 h-3.5" /> + Agregar Primera Partida
                        </button>
                      </td>
                    </tr>
                  )}
                  {items.map((item, index) => (
                    <tr key={index} className="hover:bg-slate-50">
                      <td className="p-2.5 text-center font-bold text-slate-400">{item.partida || index + 1}</td>
                      <td className="p-2">
                        <SmartCombobox
                          value={item.description}
                          onChange={val => handleUpdateItem(index, 'description', val)}
                          onSelectOption={opt => {
                            if (opt.data) handleApplyCatalogItemToRow(index, opt.data);
                          }}
                          onCreateCustom={val => handleQuickCreateInventoryItem(val, index, 'description')}
                          createEntityLabel="producto"
                          options={productAndServiceOptions}
                          placeholder="Buscar o escribir producto y Enter..."
                          dropdownMinWidth={360}
                          clearable={false}
                          inputClassName="px-2 py-1.5 bg-slate-50 font-bold text-slate-800"
                        />
                      </td>
                      <td className="p-2">
                        <SmartCombobox
                          value={item.brand || ''}
                          onChange={val => handleUpdateItem(index, 'brand', val)}
                          onCreateCustom={val => handleQuickCreateCatalogOption('brand', val, 'Marca')}
                          createEntityLabel="marca"
                          options={brandOptions}
                          placeholder="Marca..."
                          dropdownMinWidth={200}
                          clearable={false}
                          inputClassName="px-2 py-1.5 bg-slate-50 text-slate-800 font-semibold"
                        />
                      </td>
                      <td className="p-2">
                        <SmartCombobox
                          value={item.partNumber || ''}
                          onChange={val => handleUpdateItem(index, 'partNumber', val)}
                          onSelectOption={opt => {
                            if (opt.data) handleApplyCatalogItemToRow(index, opt.data);
                          }}
                          onCreateCustom={val => handleQuickCreateInventoryItem(val, index, 'partNumber')}
                          createEntityLabel="no. de parte"
                          options={partNumberOptions}
                          placeholder="Código / OEM"
                          dropdownMinWidth={300}
                          clearable={false}
                          inputClassName="px-2 py-1.5 bg-slate-50 font-mono text-slate-700"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={item.quantity ? item.quantity : ''}
                          onChange={e => handleUpdateItem(index, 'quantity', e.target.value === '' ? 0 : Number(e.target.value))}
                          placeholder=""
                          className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-center font-bold outline-none focus:border-[#0196C1]"
                        />
                      </td>
                      <td className="p-2">
                        <SmartCombobox
                          value={item.unit || ''}
                          onChange={val => handleUpdateItem(index, 'unit', val)}
                          onCreateCustom={val => handleQuickCreateCatalogOption('unit', val.toUpperCase(), 'Unidad')}
                          createEntityLabel="unidad"
                          options={unitOptions}
                          placeholder="Unidad..."
                          dropdownMinWidth={130}
                          clearable={false}
                          inputClassName="px-2 py-1.5 bg-slate-50 text-center font-semibold"
                        />
                      </td>
                      <td className="p-2 text-right">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={item.catalogPrice ? item.catalogPrice : ''}
                          onChange={e => handleUpdateItem(index, 'catalogPrice', e.target.value === '' ? 0 : Number(e.target.value))}
                          placeholder=""
                          className="w-full px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-right font-bold outline-none focus:border-[#0196C1]"
                        />
                      </td>
                      <td className="p-2 text-right font-black text-slate-900">
                        ${(item.total || 0).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="p-2">
                        <SmartCombobox
                          value={item.deliveryTime || ''}
                          onChange={val => handleUpdateItem(index, 'deliveryTime', val)}
                          onCreateCustom={val => handleQuickCreateCatalogOption('delivery_time', val, 'Tiempo de entrega')}
                          createEntityLabel="tiempo de entrega"
                          options={deliveryTimeOptions}
                          placeholder="Entrega..."
                          dropdownMinWidth={210}
                          clearable={false}
                          inputClassName="px-2 py-1.5 bg-slate-50 text-slate-700"
                        />
                      </td>
                      <td className="p-2 text-center">
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(index)}
                          className="text-red-500 hover:text-red-700 p-1 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Section 4: Technical Scopes, Delivery Time & Commercial Terms */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-[10px] font-black text-slate-700 uppercase">
                  Alcances y Observaciones Técnicas (Viñetas del PDF):
                </label>
                {!scopeNotesInput.trim() && (
                  <button
                    type="button"
                    onClick={() => setScopeNotesInput(DEFAULT_SCOPE_NOTES)}
                    className="text-[10px] font-bold text-[#0196C1] hover:underline cursor-pointer"
                  >
                    Restaurar texto sugerido
                  </button>
                )}
              </div>
              <textarea
                rows={5}
                value={scopeNotesInput}
                onChange={e => setScopeNotesInput(e.target.value)}
                className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-lg outline-none focus:border-[#0196C1] font-sans leading-relaxed"
                placeholder="Escribe, edita o agrega los alcances técnicos detallados..."
              />
            </div>

            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
              <div>
                <label className="block text-[10px] font-black text-slate-700 uppercase mb-1">Tiempo de Entrega General:</label>
                <SmartCombobox
                  value={deliveryTimeInput}
                  onChange={setDeliveryTimeInput}
                  onCreateCustom={val => handleQuickCreateCatalogOption('delivery_time', val, 'Tiempo de entrega')}
                  createEntityLabel="tiempo de entrega"
                  options={deliveryTimeOptions}
                  placeholder="Seleccionar o escribir tiempo de entrega y Enter..."
                  inputClassName="font-bold text-slate-800 py-2.5"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-[10px] font-black text-slate-700 uppercase">Condiciones de Pago & Garantía:</label>
                  {!commercialTermsInput.trim() && (
                    <button
                      type="button"
                      onClick={() => setCommercialTermsInput(DEFAULT_COMMERCIAL_TERMS)}
                      className="text-[10px] font-bold text-[#0196C1] hover:underline cursor-pointer"
                    >
                      Restaurar texto sugerido
                    </button>
                  )}
                </div>
                <textarea
                  rows={2}
                  value={commercialTermsInput}
                  onChange={e => setCommercialTermsInput(e.target.value)}
                  className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-lg outline-none focus:border-[#0196C1]"
                  placeholder="Escribe, edita o agrega condiciones de pago y garantía..."
                />
              </div>

              {/* Manual Discount Control (% or Fixed $) */}
              <div className="bg-white p-3 rounded-xl border border-slate-200 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-[10px] font-black text-slate-700 uppercase">Descuento Manual (Opcional):</label>
                  <div className="inline-flex rounded-lg border border-slate-200 overflow-hidden bg-slate-100 p-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setDiscountType('percent');
                        setDiscountValue(0);
                      }}
                      className={`px-2 py-0.5 text-[10px] font-black rounded-md cursor-pointer transition-colors ${
                        discountType === 'percent' ? 'bg-[#0196C1] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      % Porcentaje
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDiscountType('amount');
                        setDiscountValue(0);
                      }}
                      className={`px-2 py-0.5 text-[10px] font-black rounded-md cursor-pointer transition-colors ${
                        discountType === 'amount' ? 'bg-[#0196C1] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      $ Monto Fijo
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 focus-within:border-[#0196C1]">
                    {discountType === 'amount' && <span className="text-xs font-black text-slate-500">$</span>}
                    <input
                      type="number"
                      min={0}
                      max={discountType === 'percent' ? 100 : calculatedRawSubtotal || undefined}
                      step="any"
                      placeholder="0"
                      value={discountValue || ''}
                      onChange={e => {
                        const v = Math.max(0, Number(e.target.value) || 0);
                        setDiscountValue(discountType === 'percent' ? Math.min(100, v) : v);
                      }}
                      className="w-24 text-xs text-center font-black text-slate-800 outline-none bg-transparent"
                    />
                    <span className="text-xs font-black text-slate-500">
                      {discountType === 'percent' ? '%' : quoteCurrency}
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-500">
                    {calculatedDiscountAmount > 0
                      ? `-$${calculatedDiscountAmount.toLocaleString('es-MX', { minimumFractionDigits: 2 })} ${quoteCurrency}`
                      : 'Sin descuento'}
                  </span>
                </div>
              </div>

              {/* Financial Totals */}
              <div className="bg-white p-3 rounded-xl border border-slate-200 space-y-1 text-xs">
                {calculatedDiscountAmount > 0 && (
                  <>
                    <div className="flex justify-between text-slate-600">
                      <span>Subtotal Partidas:</span>
                      <span className="font-bold">${calculatedRawSubtotal.toLocaleString('es-MX', { minimumFractionDigits: 2 })} {quoteCurrency}</span>
                    </div>
                    <div className="flex justify-between text-emerald-700 font-bold">
                      <span>
                        {discountType === 'percent' && discountValue > 0
                          ? `Descuento (${Math.min(100, discountValue)}%):`
                          : 'Descuento Aplicado:'}
                      </span>
                      <span>-${calculatedDiscountAmount.toLocaleString('es-MX', { minimumFractionDigits: 2 })} {quoteCurrency}</span>
                    </div>
                  </>
                )}
                <div className="flex justify-between text-slate-600">
                  <span>{calculatedDiscountAmount > 0 ? 'Subtotal Neto:' : 'Subtotal:'}</span>
                  <span className="font-bold">${calculatedSubtotal.toLocaleString('es-MX', { minimumFractionDigits: 2 })} {quoteCurrency}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>IVA (16%):</span>
                  <span className="font-bold">${calculatedTax.toLocaleString('es-MX', { minimumFractionDigits: 2 })} {quoteCurrency}</span>
                </div>
                <div className="flex justify-between text-slate-900 font-black text-sm pt-1.5 border-t border-slate-200">
                  <span>TOTAL:</span>
                  <span className="text-[#0196C1]">${calculatedTotal.toLocaleString('es-MX', { minimumFractionDigits: 2 })} {quoteCurrency}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Digital Signature Pad */}
          <DigitalSignaturePad
            signerName={agentName || loggedUserName || 'Asesor Comercial MVL'}
            usernameKey={usernameKey}
            initialSignature={corporateSignature}
            onSignatureChange={handleCorporateSignatureChange}
            onSaveSignature={handleSaveCorporateSignature}
            title="Firma Corporativa del Asesor Emisor"
          />

          {/* Submit Action */}
          <div className="pt-2 space-y-2">
            {authLockNotice && (
              <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl text-xs font-bold text-amber-900 flex items-center justify-between gap-2">
                <span>{authLockNotice}</span>
                <button type="button" onClick={() => setAuthLockNotice(null)} className="text-amber-700 hover:text-amber-950 cursor-pointer">✕</button>
              </div>
            )}
            <div className="flex justify-end gap-3">
              <button
                type="submit"
                onClick={(e) => {
                  e.preventDefault();
                  void handleSaveAndEmit(e);
                }}
                disabled={isSubmittingQuote}
                className="px-6 py-3 bg-[#0196C1] hover:bg-[#017fa4] text-white text-xs font-black uppercase tracking-wider rounded-xl shadow-sm cursor-pointer flex items-center gap-2 transition-all disabled:opacity-60 disabled:cursor-wait"
              >
                {isSubmittingQuote ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" /> Guardando en Supabase y Notificando...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" /> Generar y Enviar Cotización II a Dirección
                  </>
                )}
              </button>
            </div>
          </div>

        </form>
      )}

      {/* VIEW: LIST */}
      {activeView === 'list' && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-sm space-y-4">
          
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div>
              <h3 className="text-base font-black text-slate-900">Historial de Cotizaciones II & Expedientes Industriales</h3>
              <p className="text-xs text-slate-500">Consulta todos los datos y partidas capturadas. Los botones de PDF y WhatsApp se activan al ser autorizada por Dirección.</p>
            </div>
            
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={handleRefreshQuotesFromCloud}
                disabled={isRefreshingQuotes}
                className="px-2.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                title="Consultar autorizaciones recientes desde la nube"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[#0196C1] ${isRefreshingQuotes ? 'animate-spin' : ''}`} />
                {isRefreshingQuotes ? 'Actualizando...' : 'Actualizar Estatus'}
              </button>
              <div className="relative flex-1 sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Buscar folio, cliente, concepto..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="w-full text-xs pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg outline-none"
                />
              </div>
            </div>
          </div>

          {/* Bulk Selection Action Bar for Admin */}
          {isAdminUser && selectedQuoteIds.length > 0 && (
            <div className="bg-red-50 border-2 border-red-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 shadow-xs animate-in fade-in">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-red-600 text-white font-black text-xs flex items-center justify-center shadow-xs">
                  {selectedQuoteIds.length}
                </span>
                <div>
                  <span className="text-xs font-black text-red-900 block">
                    {selectedQuoteIds.length === 1 ? '1 cotización seleccionada' : `${selectedQuoteIds.length} cotizaciones seleccionadas`}
                  </span>
                  <span className="text-[11px] text-red-700">
                    Puedes eliminarlas todas simultáneamente de Supabase y del historial
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedQuoteIds([])}
                  className="px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-bold rounded-lg cursor-pointer transition-colors"
                >
                  Deseleccionar todas
                </button>
                <button
                  type="button"
                  onClick={() => setShowBulkDeleteConfirm(true)}
                  disabled={isDeletingQuotes}
                  className="px-4 py-1.5 bg-red-600 hover:bg-red-700 active:scale-95 text-white text-xs font-black rounded-lg cursor-pointer flex items-center gap-1.5 shadow-md shadow-red-600/20 transition-all disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Eliminar seleccionadas de Supabase ({selectedQuoteIds.length})</span>
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              {[
                { id: 'all', label: `Todas (${quotes.length})` },
                {
                  id: 'pendiente_revision',
                  label: `⏳ Pendientes (${quotes.filter(q => !q.status || q.status === 'pendiente_revision' || q.status === 'draft' || q.status === 'sent').length})`
                },
                {
                  id: 'autorizada',
                  label: `✓ Autorizadas (${quotes.filter(q => q.status === 'autorizada' || q.status === 'approved').length})`
                }
              ].map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id as any)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                    statusFilter === tab.id
                      ? 'bg-[#0196C1] text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {isAdminUser && filteredQuotes.length > 0 && (
              <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer select-none text-xs">
                <input
                  type="checkbox"
                  checked={filteredQuotes.length > 0 && filteredQuotes.every(q => selectedQuoteIds.includes(q.id))}
                  onChange={() => {
                    const visibleIds = filteredQuotes.map(q => q.id);
                    const allVisibleSelected = visibleIds.length > 0 && visibleIds.every(id => selectedQuoteIds.includes(id));
                    if (allVisibleSelected) {
                      setSelectedQuoteIds(prev => prev.filter(id => !visibleIds.includes(id)));
                    } else {
                      setSelectedQuoteIds(prev => Array.from(new Set([...prev, ...visibleIds])));
                    }
                  }}
                  className="w-4 h-4 rounded border-slate-300 text-red-600 focus:ring-red-500 cursor-pointer"
                />
                <span className="text-[11px] text-slate-600 font-bold">
                  Seleccionar todas las visibles ({filteredQuotes.length})
                </span>
              </label>
            )}
          </div>

          <div className="space-y-3">
            {filteredQuotes.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400 italic bg-slate-50 rounded-xl border border-slate-200">
                No se encontraron cotizaciones con el filtro actual.
              </div>
            ) : (
            filteredQuotes.map(q => {
              const isUnlocked = canCoordinatorUseQuoteActions(q);
              const isSelected = selectedQuoteIds.includes(q.id);
              return (
                <div key={q.id} className={`p-4 rounded-2xl border flex flex-col md:flex-row justify-between items-start md:items-center gap-4 transition-all ${
                  isSelected ? 'bg-red-50/40 border-red-300 ring-2 ring-red-400/20' : 'bg-slate-50 border-slate-200/80 hover:border-sky-300'
                }`}>
                  <div className="flex items-start gap-3 flex-1 min-w-0">
                    {isAdminUser && (
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => {
                          setSelectedQuoteIds(prev =>
                            prev.includes(q.id) ? prev.filter(x => x !== q.id) : [...prev, q.id]
                          );
                        }}
                        className="w-4 h-4 rounded border-slate-300 text-red-600 focus:ring-red-500 cursor-pointer shrink-0 mt-1"
                        title="Seleccionar para acción en lote"
                      />
                    )}
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-black text-[#0196C1] uppercase bg-sky-100 px-2 py-0.5 rounded">
                          {q.folNum}
                        </span>
                        <span className="text-xs font-bold text-slate-900">{q.clientName}</span>
                        <span className="text-[10px] text-slate-400">({q.date})</span>
                        
                        {(q.status === 'autorizada' || q.status === 'approved') && (
                          <>
                            <span className="text-[9px] font-black uppercase bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">
                              ✓ Autorizada
                            </span>
                            {formatQuoteAuthorizationDateTime(q.authorizedAt) && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                                <Clock className="w-3 h-3 shrink-0" />
                                {formatQuoteAuthorizationDateTime(q.authorizedAt)}
                              </span>
                            )}
                          </>
                        )}
                        {(!q.status || q.status === 'pendiente_revision' || q.status === 'draft') && (
                          <span className="text-[9px] font-black uppercase bg-amber-100 text-amber-800 px-2 py-0.5 rounded">
                            ⏳ Pendiente de Revisión
                          </span>
                        )}
                        {q.status === 'rejected' && (
                          <span className="text-[9px] font-black uppercase bg-red-100 text-red-800 px-2 py-0.5 rounded">
                            ❌ Rechazada
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-medium text-slate-700">{q.concept}</p>
                      <p className="text-[10px] text-slate-400">
                        Asesor: <strong>{q.agentName || 'Ventas'}</strong>
                        {q.deliveryLeadTime ? <> • Entrega: <strong>{q.deliveryLeadTime}</strong></> : null}
                        {' • '}Partidas: <strong>{q.itemsTable?.length || q.items?.length || 0}</strong>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between md:justify-end gap-3 w-full md:w-auto shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-slate-200 flex-wrap">
                    <div className="text-left md:text-right">
                      <span className="text-sm font-black text-slate-900">${(q.total || 0).toLocaleString('es-MX', { minimumFractionDigits: 2 })} {q.currency || 'MXN'}</span>
                      <span className="text-[9px] text-slate-400 block">IVA incluido</span>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setSelectedQuoteForPreview(q)}
                        className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        title="Consultar todos los datos y partidas registradas"
                      >
                        <Eye className="w-3.5 h-3.5" /> Detalle
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEditQuote(q)}
                        className="px-2.5 py-1.5 bg-sky-50 hover:bg-sky-100 text-[#0196C1] border border-sky-200 rounded-lg text-[11px] font-black flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Editar
                      </button>

                      {isUnlocked ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleDownloadPdf(q)}
                            disabled={isDownloadingPdf === q.id}
                            className="px-3 py-1.5 bg-[#0196C1] hover:bg-[#017fa4] text-white rounded-lg text-[11px] font-black flex items-center gap-1.5 cursor-pointer shadow-xs transition-all disabled:opacity-50"
                            title="Descargar cotización autorizada en PDF"
                          >
                            <Download className="w-3.5 h-3.5" /> {isDownloadingPdf === q.id ? 'Generando...' : 'Descargar PDF'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleShareWhatsApp(q)}
                            className="px-2.5 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg text-[11px] font-black flex items-center gap-1 cursor-pointer shadow-xs transition-all"
                            title="Compartir cotización autorizada por WhatsApp"
                          >
                            <MessageSquare className="w-3.5 h-3.5" /> WhatsApp
                          </button>
                        </>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled
                            onClick={() => showAuthorizationRequiredNotice(q.folNum)}
                            title="Desactivado: La cotización debe ser autorizada por el Administrador antes de poder descargar el PDF"
                            className="px-3 py-1.5 bg-slate-200 text-slate-400 rounded-lg text-[11px] font-black flex items-center gap-1.5 cursor-not-allowed opacity-60 border border-slate-300"
                          >
                            <Lock className="w-3.5 h-3.5 text-amber-600" /> Descargar PDF
                          </button>
                          <button
                            type="button"
                            disabled
                            onClick={() => showAuthorizationRequiredNotice(q.folNum)}
                            title="Desactivado: No se puede enviar por WhatsApp hasta que sea autorizada por el Administrador"
                            className="px-2.5 py-1.5 bg-slate-200 text-slate-400 rounded-lg text-[11px] font-black flex items-center gap-1 cursor-not-allowed opacity-60 border border-slate-300"
                          >
                            <Lock className="w-3.5 h-3.5 text-amber-600" /> WhatsApp
                          </button>
                        </div>
                      )}

                      {isAdminUser && (
                        <button
                          type="button"
                          onClick={() => setQuoteToDelete({ id: q.id, folNum: q.folNum, clientName: q.clientName, total: q.total })}
                          className="px-2 py-1.5 bg-red-50 hover:bg-red-100 text-red-600 hover:text-red-700 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors border border-red-200/60"
                          title="Eliminar permanentemente esta cotización de Supabase"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Eliminar</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            }))}
          </div>

          {/* CONFIRM DELETE MODAL IN SALES QUOTE II MODULE */}
          {(showBulkDeleteConfirm || quoteToDelete) && (
            <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
              <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-red-200 overflow-hidden flex flex-col">
                <div className="bg-red-600 px-6 py-4 flex items-center justify-between text-white">
                  <div className="flex items-center gap-2">
                    <div className="p-2 bg-white/20 rounded-xl">
                      <Trash2 className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <h3 className="font-black text-sm uppercase tracking-wide">
                        {showBulkDeleteConfirm ? 'Eliminar Cotizaciones Seleccionadas' : 'Eliminar Cotización'}
                      </h3>
                      <p className="text-[11px] text-red-100">Confirmación de eliminación en Supabase</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowBulkDeleteConfirm(false);
                      setQuoteToDelete(null);
                    }}
                    className="p-1 rounded-lg hover:bg-white/20 text-white cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-6 space-y-4 text-left">
                  <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">Esta acción es permanente e irreversible.</p>
                      <p className="text-[11px] text-amber-800 mt-0.5">
                        Los registros se eliminarán definitivamente de las tablas <code>quotes</code> y <code>quotes_ii</code> en Supabase, así como del historial del sistema.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1.5 max-h-52 overflow-y-auto">
                    <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide block">
                      {showBulkDeleteConfirm
                        ? `Cotizaciones a eliminar (${selectedQuoteIds.length}):`
                        : 'Cotización a eliminar:'}
                    </span>
                    {showBulkDeleteConfirm ? (
                      quotes
                        .filter(q => selectedQuoteIds.includes(q.id))
                        .map(q => (
                          <div key={q.id} className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between text-xs">
                            <div>
                              <span className="font-black text-red-600 mr-2">{q.folNum}</span>
                              <span className="text-slate-700 font-medium">{q.clientName}</span>
                            </div>
                            <span className="font-bold text-slate-900">
                              ${(q.total || 0).toLocaleString('es-MX', { minimumFractionDigits: 2 })} {q.currency || 'MXN'}
                            </span>
                          </div>
                        ))
                    ) : quoteToDelete ? (
                      <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between text-xs">
                        <div>
                          <span className="font-black text-red-600 mr-2">{quoteToDelete.folNum}</span>
                          <span className="text-slate-700 font-medium">{quoteToDelete.clientName}</span>
                        </div>
                        {typeof quoteToDelete.total === 'number' && (
                          <span className="font-bold text-slate-900">
                            ${quoteToDelete.total.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                          </span>
                        )}
                      </div>
                    ) : null}
                  </div>

                  <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                    <button
                      type="button"
                      disabled={isDeletingQuotes}
                      onClick={() => {
                        setShowBulkDeleteConfirm(false);
                        setQuoteToDelete(null);
                      }}
                      className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer disabled:opacity-50"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={isDeletingQuotes}
                      onClick={() => {
                        if (showBulkDeleteConfirm) {
                          const toDelete = quotes
                            .filter(q => selectedQuoteIds.includes(q.id))
                            .map(q => ({ id: q.id, folNum: q.folNum }));
                          handleExecuteDeleteQuotes(toDelete);
                        } else if (quoteToDelete) {
                          handleExecuteDeleteQuotes([quoteToDelete]);
                        }
                      }}
                      className="px-5 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-black rounded-xl cursor-pointer flex items-center gap-1.5 shadow-md shadow-red-600/20 disabled:opacity-50"
                    >
                      {isDeletingQuotes ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>Borrando de Supabase...</span>
                        </>
                      ) : (
                        <>
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Confirmar y Borrar de Supabase</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

        </div>
      )}

      {/* FULL QUOTE DETAIL MODAL */}
      <QuoteFullDetailModal
        quote={selectedQuoteForPreview}
        onClose={() => setSelectedQuoteForPreview(null)}
        userRole={effectivePanelRole}
        isDownloadingPdf={Boolean(selectedQuoteForPreview && isDownloadingPdf === selectedQuoteForPreview.id)}
        onDownloadPdf={handleDownloadPdf}
        onShareWhatsApp={handleShareWhatsApp}
      />

      {/* TEMPLATE CUSTOMIZATION MODAL */}
      {showCustomizeModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[85vh]">
            <div className="bg-white px-6 pt-6 pb-3 flex items-center justify-between border-b border-slate-100 sticky top-0 z-10">
              <div>
                <span className="text-[10px] font-black uppercase text-[#0196C1] bg-sky-50 px-2 py-0.5 rounded">Configuración de Plantilla</span>
                <h3 className="text-base font-black text-slate-900">Personalizar: {quoteTemplateType.replace('_', ' ').toUpperCase()}</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCustomizeModal(false)}
                className="w-8 h-8 flex items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer transition-colors"
                title="Cerrar"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto flex-1">
              <div>
                <label className="block text-[11px] font-black text-slate-700 uppercase mb-1">Concepto Predeterminado:</label>
                <input
                  type="text"
                  value={customizeConceptInput}
                  onChange={e => setCustomizeConceptInput(e.target.value)}
                  className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800 outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-black text-slate-700 uppercase mb-1">Tiempo de Entrega Predeterminado:</label>
                  <input
                    type="text"
                    value={customizeDeliveryInput}
                    onChange={e => setCustomizeDeliveryInput(e.target.value)}
                    className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-black text-slate-700 uppercase mb-1">Condiciones Comerciales:</label>
                  <input
                    type="text"
                    value={customizeTermsInput}
                    onChange={e => setCustomizeTermsInput(e.target.value)}
                    className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-black text-slate-700 uppercase mb-1">Alcances y Notas (Viñetas PDF):</label>
                <textarea
                  rows={4}
                  value={customizeScopeInput}
                  onChange={e => setCustomizeScopeInput(e.target.value)}
                  className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-800 outline-none"
                />
              </div>
              {/* Partidas de la Plantilla */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-black text-slate-700 uppercase">Partidas / Conceptos de la Plantilla:</label>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomizeItems(prev => [
                        ...prev,
                        { partida: prev.length + 1, description: '', brand: 'MVL', quantity: 1, unit: 'PZA', partNumber: '', catalogPrice: 0, total: 0, deliveryTime: 'Inmediata' }
                      ]);
                    }}
                    className="px-3 py-1 bg-[#0196C1]/10 hover:bg-[#0196C1]/20 text-[#0196C1] rounded-lg text-[10px] font-bold cursor-pointer flex items-center gap-1"
                  >
                    + Agregar Partida
                  </button>
                </div>
                <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
                  {customizeItems.map((it, idx) => (
                    <div key={idx} className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-slate-500">Partida #{idx + 1}</span>
                        <button
                          type="button"
                          onClick={() => setCustomizeItems(prev => prev.filter((_, i) => i !== idx).map((item, i) => ({ ...item, partida: i + 1 })))}
                          className="text-rose-600 hover:text-rose-800 text-xs font-bold cursor-pointer"
                        >
                          ✕ Eliminar
                        </button>
                      </div>
                      <input
                        type="text"
                        placeholder="Descripción del servicio o refacción"
                        value={it.description}
                        onChange={e => {
                          const val = e.target.value;
                          setCustomizeItems(prev => {
                            const copy = [...prev];
                            copy[idx] = { ...copy[idx], description: val };
                            return copy;
                          });
                        }}
                        className="w-full text-xs p-2 bg-white border border-slate-200 rounded-lg outline-none"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          placeholder="Marca (ej. Atlas Copco, MVL)"
                          value={it.brand || ''}
                          onChange={e => {
                            const val = e.target.value;
                            setCustomizeItems(prev => {
                              const copy = [...prev];
                              copy[idx] = { ...copy[idx], brand: val };
                              return copy;
                            });
                          }}
                          className="text-xs p-1.5 bg-white border border-slate-200 rounded-lg outline-none"
                        />
                        <input
                          type="text"
                          placeholder="No. de Parte / Código"
                          value={it.partNumber || ''}
                          onChange={e => {
                            const val = e.target.value;
                            setCustomizeItems(prev => {
                              const copy = [...prev];
                              copy[idx] = { ...copy[idx], partNumber: val };
                              return copy;
                            });
                          }}
                          className="text-xs p-1.5 bg-white border border-slate-200 rounded-lg outline-none font-mono"
                        />
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <input
                          type="number"
                          min="1"
                          placeholder="Cant."
                          value={it.quantity}
                          onChange={e => {
                            const q = Number(e.target.value) || 0;
                            setCustomizeItems(prev => {
                              const copy = [...prev];
                              const price = copy[idx].catalogPrice || 0;
                              copy[idx] = { ...copy[idx], quantity: q, total: Number((q * price).toFixed(2)) };
                              return copy;
                            });
                          }}
                          className="text-xs p-1.5 bg-white border border-slate-200 rounded-lg outline-none"
                        />
                        <input
                          type="text"
                          placeholder="Unidad (PZA/KIT)"
                          value={it.unit || 'PZA'}
                          onChange={e => {
                            const u = e.target.value;
                            setCustomizeItems(prev => {
                              const copy = [...prev];
                              copy[idx] = { ...copy[idx], unit: u };
                              return copy;
                            });
                          }}
                          className="text-xs p-1.5 bg-white border border-slate-200 rounded-lg outline-none"
                        />
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          placeholder="Precio Unit."
                          value={it.catalogPrice}
                          onChange={e => {
                            const p = Number(e.target.value) || 0;
                            setCustomizeItems(prev => {
                              const copy = [...prev];
                              const q = copy[idx].quantity || 1;
                              copy[idx] = { ...copy[idx], catalogPrice: p, total: Number((q * p).toFixed(2)) };
                              return copy;
                            });
                          }}
                          className="text-xs p-1.5 bg-white border border-slate-200 rounded-lg outline-none"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <p className="text-[11px] text-slate-500 font-medium">
                Nota: Al guardar la plantilla, tanto el concepto (Oferta Técnica) como estas partidas se actualizarán automáticamente.
              </p>
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-3 sticky bottom-0 z-10">
              <button
                type="button"
                onClick={() => setShowCustomizeModal(false)}
                className="px-4 py-2.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveTemplateCustomization}
                className="px-5 py-2.5 bg-[#0196C1] hover:bg-[#017fa4] text-white rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer shadow-md"
              >
                Guardar Plantilla Personalizada
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Registrar Nuevo Cliente al Vuelo */}
      {showNewClientModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="bg-[#0196C1] p-4 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5" />
                <h3 className="text-sm font-black uppercase tracking-wider">Registrar Nuevo Cliente en el Sistema</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowNewClientModal(false)}
                className="text-white/80 hover:text-white p-1 rounded-lg cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Nombre o Razón Social del Cliente / Empresa: *</label>
                <input
                  type="text"
                  placeholder="Ej. Industrial de Aceros SA de CV"
                  value={newClientName}
                  onChange={e => setNewClientName(e.target.value)}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800 outline-none focus:border-[#0196C1]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">RFC:</label>
                  <input
                    type="text"
                    placeholder="XAXX010101000"
                    value={newClientRfc}
                    onChange={e => setNewClientRfc(e.target.value)}
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold uppercase text-slate-800 outline-none focus:border-[#0196C1]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Giro Industrial / Sector:</label>
                  <input
                    type="text"
                    placeholder="Automotriz, Manufactura, etc."
                    value={newClientIndustry}
                    onChange={e => setNewClientIndustry(e.target.value)}
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800 outline-none focus:border-[#0196C1]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Dirección (Calle y Número):</label>
                <input
                  type="text"
                  placeholder="Blvd. Industrial #123, Col. Parque Industrial"
                  value={newClientAddress}
                  onChange={e => setNewClientAddress(e.target.value)}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800 outline-none focus:border-[#0196C1]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Código Postal (C.P.):</label>
                  <input
                    type="text"
                    placeholder="37000"
                    value={newClientPostalCode}
                    onChange={e => setNewClientPostalCode(e.target.value)}
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800 outline-none focus:border-[#0196C1]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Ciudad / Estado:</label>
                  <input
                    type="text"
                    placeholder="León, Gto."
                    value={newClientCity}
                    onChange={e => setNewClientCity(e.target.value)}
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800 outline-none focus:border-[#0196C1]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Teléfono:</label>
                  <input
                    type="text"
                    placeholder="477 123 4567"
                    value={newClientPhone}
                    onChange={e => setNewClientPhone(e.target.value)}
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800 outline-none focus:border-[#0196C1]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Correo Electrónico:</label>
                  <input
                    type="email"
                    placeholder="contacto@empresa.com"
                    value={newClientEmail}
                    onChange={e => setNewClientEmail(e.target.value)}
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800 outline-none focus:border-[#0196C1]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Nombre de la Planta / Sucursal:</label>
                  <input
                    type="text"
                    placeholder="Planta Principal / Lerma"
                    value={newClientPlant}
                    onChange={e => setNewClientPlant(e.target.value)}
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800 outline-none focus:border-[#0196C1]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">Atención / Contacto:</label>
                  <input
                    type="text"
                    placeholder="Ing. Juan Pérez"
                    value={newClientContact}
                    onChange={e => setNewClientContact(e.target.value)}
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800 outline-none focus:border-[#0196C1]"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-3 p-4 bg-slate-50 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setShowNewClientModal(false)}
                className="px-4 py-2.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleCreateNewClient}
                className="px-5 py-2.5 bg-[#0196C1] hover:bg-[#017fa4] text-white rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer shadow-md"
              >
                Guardar y Seleccionar Cliente
              </button>
            </div>
          </div>
        </div>
      )}

      {/* POP-UP MODAL: COTIZACIÓN ENVIADA A AUTORIZACIÓN (PORTALED TO BODY) */}
      {savedPendingModalQuote && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[9995] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-5 bg-gradient-to-r from-[#0196C1] to-[#017fa4] text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h3 className="font-black text-base leading-tight">¡Cotización Enviada a Autorización!</h3>
                  <p className="text-xs text-cyan-100 mt-0.5">
                    Folio: <span className="font-black text-white">{savedPendingModalQuote.folNum}</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleDismissPendingModal}
                className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white cursor-pointer transition-colors"
                title="Cerrar e ir al Historial"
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
                  Tu cotización fue enviada a Dirección y ya se notificó al Administrador.
                </p>
                <div className="p-2.5 bg-amber-100/80 border border-amber-300 rounded-lg text-[11px] text-amber-950 font-bold flex items-start gap-2">
                  <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <span>Los botones de WhatsApp y Descargar PDF permanecerán desactivados en el sistema hasta que el Administrador autorice la cotización.</span>
                </div>
                <p className="text-[11px] text-emerald-800 font-semibold flex items-center gap-1.5 pt-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  Recibirás una alerta con sonido en tiempo real en cuanto sea autorizada.
                </p>
                <div className="pt-1">
                  {savedPendingCloudStatus === 'saving' && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-100 text-sky-900 text-[11px] font-bold">
                      <RefreshCw className="w-3 h-3 animate-spin" /> Guardando en Supabase...
                    </span>
                  )}
                  {savedPendingCloudStatus === 'saved' && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-900 text-[11px] font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" /> Registrada correctamente en Supabase
                    </span>
                  )}
                  {savedPendingCloudStatus === 'local_only' && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-100 text-rose-900 text-[11px] font-bold">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-700" /> Guardada localmente (revisa conexión a Supabase)
                    </span>
                  )}
                </div>
              </div>

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500 font-semibold">Cliente:</span>
                  <span className="font-bold text-slate-800">{savedPendingModalQuote.clientName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-semibold">Concepto:</span>
                  <span className="font-bold text-slate-800 truncate max-w-[220px]" title={savedPendingModalQuote.concept}>
                    {savedPendingModalQuote.concept}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-semibold">Partidas:</span>
                  <span className="font-bold text-slate-800">{savedPendingModalQuote.itemsTable?.length || 0}</span>
                </div>
                <div className="flex justify-between pt-1 border-t border-slate-200">
                  <span className="text-slate-700 font-bold">Total Cotizado (con IVA):</span>
                  <span className="font-black text-[#0196C1]">
                    ${savedPendingModalQuote.total.toLocaleString('es-MX', { minimumFractionDigits: 2 })} {savedPendingModalQuote.currency || 'MXN'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleDismissPendingModal}
                className="w-full py-3 px-4 bg-[#0196C1] hover:bg-[#017fa4] active:scale-[0.99] text-white text-xs font-black uppercase tracking-wider rounded-xl cursor-pointer shadow-md shadow-[#0196C1]/20 transition-all flex items-center justify-center gap-2"
              >
                <Award className="w-4 h-4 text-amber-300" />
                <span>Ir a Estatus de Cotizaciones</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL GESTIÓN DE SOCIOS EMISORES MVL */}
      {showManagePartnersModal && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <h3 className="text-sm font-black text-slate-800 flex items-center gap-2">
                <Award className="w-4 h-4 text-[#0196C1]" />
                Catálogo de Socios Emisores MVL & Consistencia Fiscal
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowManagePartnersModal(false);
                  setEditingPartner(null);
                  setPartnerFormData({});
                }}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Formulario de Alta o Edición */}
            <form onSubmit={handleSaveIssuerPartner} className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
              <h4 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                <Edit3 className="w-3.5 h-3.5 text-[#0196C1]" />
                {editingPartner ? `Modificar Datos de: ${editingPartner.name}` : 'Registrar Nuevo Socio Emisor'}
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1">Nombre del Socio *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Ing. Víctor Pedro Ramírez Barrios"
                    value={partnerFormData.name || ''}
                    onChange={e => setPartnerFormData(prev => ({ ...prev, name: e.target.value }))}
                    className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-lg outline-none font-bold"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1">Razón Social Fiscal</label>
                  <input
                    type="text"
                    placeholder="Ej. MVL Maquinaria y Servicios Industriales S.A. de C.V."
                    value={partnerFormData.businessName || ''}
                    onChange={e => setPartnerFormData(prev => ({ ...prev, businessName: e.target.value }))}
                    className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-lg outline-none font-bold"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1">RFC Fiscal *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. RABV891002TF6 / MVL190823AA1"
                    value={partnerFormData.rfc || ''}
                    onChange={e => setPartnerFormData(prev => ({ ...prev, rfc: e.target.value.toUpperCase() }))}
                    className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-lg outline-none font-mono font-bold uppercase"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1">Régimen Fiscal</label>
                  <input
                    type="text"
                    placeholder="612 - Personas Físicas / 601 - General de Ley"
                    value={partnerFormData.taxRegime || ''}
                    onChange={e => setPartnerFormData(prev => ({ ...prev, taxRegime: e.target.value }))}
                    className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-lg outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1">Domicilio Fiscal</label>
                  <input
                    type="text"
                    placeholder="Calle, Número, Colonia, C.P., Ciudad, Estado"
                    value={partnerFormData.address || ''}
                    onChange={e => setPartnerFormData(prev => ({ ...prev, address: e.target.value }))}
                    className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-lg outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1">Teléfono</label>
                  <input
                    type="text"
                    placeholder="477-710-9900"
                    value={partnerFormData.phone || ''}
                    onChange={e => setPartnerFormData(prev => ({ ...prev, phone: e.target.value }))}
                    className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-lg outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1">Correo Electrónico</label>
                  <input
                    type="email"
                    placeholder="contacto@mvlmaquinaria.com"
                    value={partnerFormData.email || ''}
                    onChange={e => setPartnerFormData(prev => ({ ...prev, email: e.target.value }))}
                    className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-lg outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                {editingPartner && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPartner(null);
                      setPartnerFormData({});
                    }}
                    className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-200 rounded-lg cursor-pointer"
                  >
                    Cancelar Edición
                  </button>
                )}
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#0196C1] hover:bg-[#017fa4] text-white text-xs font-bold rounded-lg shadow-xs cursor-pointer"
                >
                  {editingPartner ? 'Guardar Cambios Fiscales' : 'Agregar Socio Emisor'}
                </button>
              </div>
            </form>

            {/* Listado de Socios Registrados */}
            <div className="space-y-2">
              <span className="text-[10px] font-extrabold text-slate-400 uppercase block">
                Socios Registrados Activos ({issuerPartners.length})
              </span>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {issuerPartners.map(p => (
                  <div key={p.id} className="p-3 bg-white flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 hover:bg-slate-50">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black text-slate-900">{p.name}</span>
                        {selectedPartnerId === p.id && (
                          <span className="text-[9px] bg-sky-100 text-[#0196C1] font-bold px-2 py-0.5 rounded-full">
                            Seleccionado en Cotización Actual
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] font-mono text-slate-600 font-bold block">RFC: {p.rfc} | {p.businessName}</span>
                      <span className="text-[10px] text-slate-400 block">{p.address} • {p.phone}</span>
                    </div>

                    <div className="flex items-center gap-1.5 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPartnerId(p.id);
                          setShowManagePartnersModal(false);
                        }}
                        className={`px-2.5 py-1 text-[10px] font-bold rounded-lg cursor-pointer ${
                          selectedPartnerId === p.id ? 'bg-[#0196C1] text-white' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                        }`}
                      >
                        {selectedPartnerId === p.id ? 'Activo' : 'Usar'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPartner(p);
                          setPartnerFormData(p);
                        }}
                        className="p-1.5 text-slate-500 hover:text-[#0196C1] hover:bg-sky-50 rounded-lg cursor-pointer"
                        title="Editar datos fiscales"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteIssuerPartner(p.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                        title="Eliminar socio emisor"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

    </div>
  );
}
