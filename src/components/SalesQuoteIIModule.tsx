/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect } from 'react';
import { Client, Equipment, InventoryItem, Quote, QuoteItem, Staff, WorkOrder, IssuerPartner } from '../types';
import { INITIAL_ISSUER_PARTNERS, loadFromStorage, saveToStorage } from '../mockData';
import { persistQuoteToSupabase } from '../lib/dataSyncService';
import { addNotification } from '../lib/notificationStore';
import { DigitalSignaturePad } from './DigitalSignaturePad';
import { downloadQuoteAsPdf } from '../lib/quotePdfGenerator';
import { 
  FileText, Plus, Send, CheckCircle2, Clock, XCircle, 
  AlertTriangle, Phone, Mail, Building2, Upload, 
  FileCheck, Shield, DollarSign, Wrench, ChevronRight, Eye, Printer, X, Sparkles,
  Copy, Search, Filter, Check, RefreshCw, Cpu, Zap, ShoppingCart,
  Camera, FileDown, Layers, Award, BookmarkPlus, Hash, Edit3, Trash2,
  SlidersHorizontal, Download, Settings, Box, Users
} from 'lucide-react';

interface SalesQuoteIIModuleProps {
  clients: Client[];
  setClients: React.Dispatch<React.SetStateAction<Client[]>>;
  equipment: Equipment[];
  inventory: InventoryItem[];
  staff: Staff[];
  workOrders?: WorkOrder[];
  setWorkOrders?: React.Dispatch<React.SetStateAction<WorkOrder[]>>;
  mode?: 'form_only' | 'list_only' | 'full';
}

export default function SalesQuoteIIModule({
  clients,
  setClients,
  equipment,
  inventory,
  staff,
  workOrders,
  setWorkOrders,
  mode = 'full'
}: SalesQuoteIIModuleProps) {
  const [activeView, setActiveView] = useState<'form' | 'list'>(mode === 'list_only' ? 'list' : 'form');

  // Quotes state
  const [quotes, setQuotes] = useState<Quote[]>(() => 
    loadFromStorage<Quote[]>('mvl_quotes_ii', [
      {
        id: 'q_ii_1',
        folNum: '1325-CKA',
        clientId: clients[0]?.id || 'c1',
        clientName: clients[0]?.name || 'CIKAUTXO DE MEXICO SA DE CV',
        date: '2025-02-13',
        validUntil: '2025-03-13',
        concept: 'Servicio preventivo de 6000 horas compresor GA75 FF API 624537',
        subtotal: 16911.58,
        tax: 2705.85,
        total: 19617.43,
        currency: 'MXN',
        status: 'autorizada',
        quoteCategory: 'standard',
        agentName: 'Ing. Víctor Ramírez',
        plantName: 'Aldama',
        clientRfc: 'CIK010101XXX',
        contactName: 'Ricardo Escalera',
        contactEmail: 'rescaler@cikautxo.com',
        deliveryLeadTime: 'De 3 semanas puestas en León Gto',
        commercialConditions: '30 días de crédito. Vigencia de 30 días.',
        scopeNotes: '• Servicios de 6,000 horas de trabajo para compresor ATLAS COPCO\n• Los servicios incluyen las refacciones en esta cotización\n• Las refacciones se encontrarán disponibles antes de la realización del servicio.',
        itemsTable: [
          { partida: 1, description: 'KIT DE FILTROS OIL/AIR', brand: 'Atlas Copco', quantity: 1, unit: 'KIT', partNumber: '1837028972', catalogPrice: 11815.58, total: 11815.58, deliveryTime: '3 semanas' },
          { partida: 2, description: 'SERVICIO DE MANTENIMIENTO PREVENTIVO 6K', brand: 'MVL', quantity: 1, unit: 'MDO', partNumber: 'MDO_6K', catalogPrice: 5096.00, total: 5096.00, deliveryTime: 'Inmediata' }
        ]
      },
      {
        id: 'q_ii_2',
        folNum: 'N-0226-CIK',
        clientId: clients[0]?.id || 'c1',
        clientName: clients[0]?.name || 'CIKAUTXO ALDAMA',
        date: '2026-11-02',
        validUntil: '2026-12-02',
        concept: 'Mantenimiento preventivo a compresor GA75 API 624537 (4000 Horas)',
        subtotal: 44320.00,
        tax: 7091.20,
        total: 51411.20,
        currency: 'MXN',
        status: 'pendiente_revision',
        quoteCategory: 'standard',
        agentName: 'Ing. Víctor Ramírez',
        plantName: 'Blvd Hermanos Aldama',
        clientRfc: 'CIK010101XXX',
        contactName: 'Ricardo Escalera',
        deliveryLeadTime: '4 a 6 semanas',
        commercialConditions: '50% anticipo para iniciar y 50% al término de la instalación y puesta en marcha.',
        scopeNotes: '• Mantenimiento preventivo 4,000 horas con termostato, filtros y separador.\n• Instalación de ducto cuadrado con suministro de material.',
        itemsTable: [
          { partida: 1, description: 'THERMOSTAT KIT 40 DEGREE', brand: 'Atlas Copco', quantity: 1, unit: 'pza', partNumber: '2901161600', catalogPrice: 2220.00, total: 2220.00, deliveryTime: '4 semanas' },
          { partida: 2, description: 'OIL FILTERS KIT', brand: 'Atlas Copco', quantity: 1, unit: 'pza', partNumber: '1837028972', catalogPrice: 5500.00, total: 5500.00, deliveryTime: '4 semanas' },
          { partida: 3, description: 'AIR FILTERS KIT', brand: 'Atlas Copco', quantity: 1, unit: 'pza', partNumber: '1837028955', catalogPrice: 6620.00, total: 6620.00, deliveryTime: '4 semanas' },
          { partida: 4, description: 'OIL SEPARATOR KIT', brand: 'Atlas Copco', quantity: 1, unit: 'pza', partNumber: '1837028964', catalogPrice: 19780.00, total: 19780.00, deliveryTime: '4 semanas' },
          { partida: 5, description: 'MANO DE OBRA CALIFICADA', brand: 'MVL', quantity: 1, unit: 'servicio', partNumber: 'MDO_8', catalogPrice: 10200.00, total: 10200.00, deliveryTime: '4 semanas' }
        ]
      },
      {
        id: 'q_ii_3',
        folNum: '1009PQA',
        clientId: clients[1]?.id || clients[0]?.id || 'c2',
        clientName: 'PIQUA (Sergio Pacheco)',
        date: '2026-09-10',
        validUntil: '2026-10-10',
        concept: 'COTIZACION DE MANTENIMIENTO DE EMERGENCIA PARA MOTOR GARDNER DENVER DE 50 HP230/460V 60HZ',
        subtotal: 23970.00,
        tax: 3835.20,
        total: 27805.20,
        currency: 'MXN',
        status: 'autorizada',
        quoteCategory: 'personalizado',
        agentName: 'Ing. Víctor Ramírez',
        plantName: 'Silao, Gto (Cto San Roque Pte 265)',
        clientRfc: 'PIQ020202XXX',
        contactName: 'Sergio Pacheco',
        contactEmail: 'sergiop@industryproductsco.com',
        deliveryLeadTime: '1 SEMANA (DDP León, Gto)',
        commercialConditions: '15 días de crédito a partir de la fecha de Orden de compra.',
        scopeNotes: '• Recoger y entregar equipo en planta\n• Desensamble y diagnóstico electromecánico\n• Ajuste a estátor con dieléctrico a alta presión (ss-25), horneado y barnizado\n• Suministro y colocación de 2 rodamientos por medio inductivo\n• Pruebas finales y pintura anticorrosiva',
        itemsTable: [
          { partida: 1, description: 'MANTENIMIENTO DE EMERGENCIA PARA MOTOR GARDNER DENVER DE 50 HP230/460V 60HZ', brand: 'Gardner Denver / MVL', quantity: 1, unit: 'servicio', partNumber: 'GD-50HP', catalogPrice: 23970.00, total: 23970.00, deliveryTime: '1 semana' }
        ]
      },
      {
        id: 'q_ii_4',
        folNum: '2807PQA',
        clientId: clients[1]?.id || clients[0]?.id || 'c2',
        clientName: 'PIQUA (Sergio Pacheco)',
        date: '2026-07-28',
        validUntil: '2026-08-28',
        concept: 'Cotización de Remplazo de pantalla LCD para modulo DELCOS XL-L',
        subtotal: 13500.00,
        tax: 2160.00,
        total: 15660.00,
        currency: 'MXN',
        status: 'autorizada',
        quoteCategory: 'personalizado',
        agentName: 'Ing. Víctor Ramírez',
        plantName: 'Silao, Gto',
        clientRfc: 'PIQ020202XXX',
        contactName: 'Sergio Pacheco',
        deliveryLeadTime: 'De 2-3 semanas contando el dia 1 a partir de la Orden de Compra',
        commercialConditions: '30 días de crédito a partir de la fecha de Orden de compra.',
        scopeNotes: '• Desarme con equipo antiestático\n• Retiro y desconexión de pantalla LCD dañada\n• Limpieza de panel y rearme\n• Pruebas de funcionamiento de pantalla y tablero eléctrico',
        itemsTable: [
          { partida: 1, description: 'Remplazo de pantalla LCD para modulo DELCOS XL-L', brand: 'Atlas Copco / Delcos', quantity: 1, unit: 'pza', partNumber: 'DELCOS-LCD', catalogPrice: 13500.00, total: 13500.00, deliveryTime: '2-3 semanas' }
        ]
      }
    ])
  );

  useEffect(() => {
    saveToStorage('mvl_quotes_ii', quotes);
  }, [quotes]);

  // Form State
  const [selectedClientId, setSelectedClientId] = useState(clients[0]?.id || '');
  const selectedClient = clients.find(c => c.id === selectedClientId);
  
  const [folNumInput, setFolNumInput] = useState(`COT-${new Date().getFullYear()}-0${quotes.length + 101}`);
  const [quoteConcept, setQuoteConcept] = useState('Servicio preventivo de 6000 horas compresor industrial');
  const [quoteCurrency, setQuoteCurrency] = useState<'MXN' | 'USD'>('MXN');
  const [agentName, setAgentName] = useState('Ing. Víctor Ramírez');
  const [plantName, setPlantName] = useState('Planta Principal');
  const [contactName, setContactName] = useState(clients[0]?.contacts?.[0]?.name || 'Gerencia de Mantenimiento');
  const [deliveryTimeInput, setDeliveryTimeInput] = useState('De 2 a 3 semanas puestas en planta');
  const [commercialTermsInput, setCommercialTermsInput] = useState('30 días de crédito a partir de la fecha de Orden de Compra.');
  const [scopeNotesInput, setScopeNotesInput] = useState('• Servicios especializados de mantenimiento preventivo y correctivo.\n• Incluye refacciones originales y mano de obra técnica calificada.\n• Garantía de 3 a 6 meses en refacciones y servicio.');
  const [signatureData, setSignatureData] = useState<string | null>(null);

  // Quote Template Selector
  const [quoteTemplateType, setQuoteTemplateType] = useState<'preventivo_horas' | 'emergencia_motor' | 'electronico_lcd' | 'libre'>('preventivo_horas');

  // Items Table State
  const [items, setItems] = useState<QuoteItem[]>([
    { partida: 1, description: 'KIT DE FILTROS OIL/AIR', brand: 'Atlas Copco', quantity: 1, unit: 'KIT', partNumber: '1837028972', catalogPrice: 11815.58, total: 11815.58, deliveryTime: '3 semanas' },
    { partida: 2, description: 'MANO DE OBRA CALIFICADA MANTENIMIENTO', brand: 'MVL', quantity: 1, unit: 'MDO', partNumber: 'MDO_6K', catalogPrice: 5096.00, total: 5096.00, deliveryTime: 'Inmediata' }
  ]);

  // Handle template switch
  const handleSelectTemplate = (type: 'preventivo_horas' | 'emergencia_motor' | 'electronico_lcd' | 'libre') => {
    setQuoteTemplateType(type);
    if (type === 'preventivo_horas') {
      setQuoteConcept('Servicio preventivo de 6000 horas compresor GA75 FF');
      setDeliveryTimeInput('De 3 semanas puestas en planta');
      setCommercialTermsInput('30 días de crédito a partir de la fecha de Orden de Compra.');
      setScopeNotesInput('• Servicios de 6,000 horas de trabajo para compresor ATLAS COPCO.\n• Los servicios incluyen las refacciones en esta cotización.\n• Las refacciones se encontrarán disponibles antes de la realización del servicio.');
      setItems([
        { partida: 1, description: 'KIT DE FILTROS OIL/AIR (Aire, Aceite, Separador)', brand: 'Atlas Copco', quantity: 1, unit: 'KIT', partNumber: '1837028972', catalogPrice: 11815.58, total: 11815.58, deliveryTime: '3 semanas' },
        { partida: 2, description: 'SERVICIO DE MANTENIMIENTO PREVENTIVO 6K', brand: 'MVL', quantity: 1, unit: 'MDO', partNumber: 'MDO_6K', catalogPrice: 5096.00, total: 5096.00, deliveryTime: 'Inmediata' }
      ]);
    } else if (type === 'emergencia_motor') {
      setQuoteConcept('COTIZACION DE MANTENIMIENTO DE EMERGENCIA PARA MOTOR GARDNER DENVER DE 50 HP');
      setDeliveryTimeInput('1 SEMANA (DDP en planta)');
      setCommercialTermsInput('Se autoriza 15 días de crédito a partir de la fecha de Orden de compra.');
      setScopeNotesInput('• Recoger y entregar equipo en planta\n• Desensamble de equipo y diagnóstico electromecánico\n• Ajuste a estátor, aplicando dieléctrico a alta presión (ss-25) y horneado\n• Suministro y colocación de 2 rodamientos por medio inductivo\n• Pruebas finales y pintura anticorrosiva en exterior');
      setItems([
        { partida: 1, description: 'MANTENIMIENTO DE EMERGENCIA PARA MOTOR GARDNER DENVER DE 50 HP230/460V 60HZ', brand: 'Gardner Denver / MVL', quantity: 1, unit: 'servicio', partNumber: 'GD-50HP', catalogPrice: 23970.00, total: 23970.00, deliveryTime: '1 semana' }
      ]);
    } else if (type === 'electronico_lcd') {
      setQuoteConcept('Cotización de Remplazo de pantalla LCD para modulo DELCOS XL-L');
      setDeliveryTimeInput('De 2 a 3 semanas contando el día 1 a partir de la Orden de Compra');
      setCommercialTermsInput('30 días de crédito a partir de la fecha de Orden de compra.');
      setScopeNotesInput('• Desarme de piezas electrónicas de pantalla con equipo antiestático.\n• Retiro y desconexión de pantalla LCD dañada y mica indicadora.\n• Limpieza de panel y rearme con equipo antiestático.\n• Pruebas de funcionamiento de pantalla y tablero eléctrico.');
      setItems([
        { partida: 1, description: 'Remplazo de pantalla LCD para modulo DELCOS XL-L', brand: 'Atlas Copco / Delcos', quantity: 1, unit: 'pza', partNumber: 'DELCOS-LCD', catalogPrice: 13500.00, total: 13500.00, deliveryTime: '2-3 semanas' }
      ]);
    } else {
      setQuoteConcept('Cotización de Suministro y Servicios Especiales');
      setItems([
        { partida: 1, description: 'Servicio técnico especializado y refacciones', brand: 'MVL', quantity: 1, unit: 'pza', partNumber: 'ESP-01', catalogPrice: 5000.00, total: 5000.00, deliveryTime: 'Inmediata' }
      ]);
    }
  };

  // Calculations
  const calculatedSubtotal = useMemo(() => items.reduce((acc, it) => acc + (it.total || 0), 0), [items]);
  const calculatedTax = useMemo(() => calculatedSubtotal * 0.16, [calculatedSubtotal]);
  const calculatedTotal = useMemo(() => calculatedSubtotal + calculatedTax, [calculatedSubtotal, calculatedTax]);

  // Add Item
  const handleAddItem = () => {
    setItems(prev => [
      ...prev,
      {
        partida: prev.length + 1,
        description: '',
        brand: 'Atlas Copco / MVL',
        quantity: 1,
        unit: 'pza',
        partNumber: 'N/A',
        catalogPrice: 0,
        total: 0,
        deliveryTime: 'Inmediata'
      }
    ]);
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

  // Save & Emit Quote II
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  const handleSaveAndEmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quoteConcept.trim() || items.length === 0) {
      alert('Por favor ingrese el concepto y al menos una partida.');
      return;
    }

    const newQuote: Quote = {
      id: 'q_ii_' + Date.now(),
      folNum: folNumInput,
      clientId: selectedClientId || 'c1',
      clientName: selectedClient?.name || 'Cliente Industrial',
      date: new Date().toISOString().split('T')[0],
      validUntil: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
      concept: quoteConcept,
      subtotal: calculatedSubtotal,
      tax: calculatedTax,
      total: calculatedTotal,
      currency: quoteCurrency,
      status: 'pendiente_revision', // Requires admin review
      quoteCategory: 'personalizado',
      agentName: agentName,
      plantName: plantName,
      clientRfc: selectedClient?.rfc || 'XAXX010101000',
      contactName: contactName,
      deliveryLeadTime: deliveryTimeInput,
      commercialConditions: commercialTermsInput,
      scopeNotes: scopeNotesInput,
      issuerSignatureUrl: signatureData || undefined,
      itemsTable: items
    };

    setQuotes(prev => {
      const updated = [newQuote, ...prev];
      saveToStorage('mvl_quotes_ii', updated);
      return updated;
    });

    // Sync to cloud
    persistQuoteToSupabase(newQuote).catch(err => console.warn('Supabase sync error:', err));

    // Trigger Notification with Beep for Admin review
    addNotification({
      title: 'Nueva Cotización II Creada (Requiere Autorización)',
      message: `${agentName} generó la cotización ${folNumInput} (${selectedClient?.name || 'Cliente'}) por $${calculatedTotal.toLocaleString('es-MX', { minimumFractionDigits: 2 })} ${quoteCurrency}.`,
      type: 'quote_pending',
      targetRole: 'admin'
    });

    setSuccessNotice(`¡Cotización II ${folNumInput} generada y enviada a Dirección para autorización con éxito!`);
    setActiveView('list');
  };

  const [isDownloadingPdf, setIsDownloadingPdf] = useState<string | null>(null);

  const handleDownloadPdf = async (q: Quote) => {
    try {
      setIsDownloadingPdf(q.id);
      await downloadQuoteAsPdf(q);
      setSuccessNotice(`✅ Cotización ${q.folNum} descargada correctamente en PDF.`);
    } catch (e) {
      console.error('Error downloading PDF:', e);
      alert('Error al generar el PDF. Por favor intente de nuevo.');
    } finally {
      setIsDownloadingPdf(null);
    }
  };

  // Search & Filter State in List
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pendiente_revision' | 'autorizada' | 'approved'>('all');

  const filteredQuotes = quotes.filter(q => {
    const matchSearch = q.folNum.toLowerCase().includes(searchQuery.toLowerCase()) ||
                        q.clientName.toLowerCase().includes(searchQuery.toLowerCase()) ||
                        q.concept.toLowerCase().includes(searchQuery.toLowerCase());
    const matchStatus = statusFilter === 'all' || q.status === statusFilter;
    return matchSearch && matchStatus;
  });

  return (
    <div className="space-y-6">
      
      {/* Module Header Bar */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="bg-[#0196C1]/10 text-[#0196C1] text-[10px] font-black px-2.5 py-1 rounded-lg uppercase tracking-wider">
              Módulo Especializado Industrial
            </span>
            <span className="bg-amber-100 text-amber-800 text-[10px] font-black px-2.5 py-1 rounded-lg uppercase tracking-wider">
              Cotizaciones II
            </span>
          </div>
          <h2 className="text-xl font-black text-slate-900 mt-1">Gestión Avanzada de Cotizaciones Industriales (Preventivos, Emergencias & Componentes)</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Formularios especializados inspirados en servicios técnicos de alta precisión con marcas, tiempos de entrega y alcances personalizados.
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setActiveView('form')}
            className={`flex-1 sm:flex-none px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer transition-all flex items-center justify-center gap-1.5 ${
              activeView === 'form' 
                ? 'bg-[#0196C1] text-white shadow-sm' 
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Plus className="w-4 h-4" /> Nueva Cotización II
          </button>
          <button
            type="button"
            onClick={() => setActiveView('list')}
            className={`flex-1 sm:flex-none px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer transition-all flex items-center justify-center gap-1.5 ${
              activeView === 'list' 
                ? 'bg-[#0196C1] text-white shadow-sm' 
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

      {/* VIEW: FORM */}
      {activeView === 'form' && (
        <form onSubmit={handleSaveAndEmit} className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-sm space-y-6">
          
          {/* Template Selector Banner */}
          <div className="p-4 bg-sky-50/70 border border-sky-100 rounded-2xl space-y-2.5">
            <span className="text-xs font-black text-[#0196C1] uppercase flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#0196C1]" /> Seleccionar Plantilla Industrial Especializada:
            </span>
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

          {/* Section 1: Client & Folio */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 bg-slate-50/80 rounded-xl border border-slate-200/70">
            <div>
              <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">Cliente / Empresa:</label>
              <select
                value={selectedClientId}
                onChange={e => {
                  setSelectedClientId(e.target.value);
                  const found = clients.find(c => c.id === e.target.value);
                  if (found) {
                    setContactName(found.contacts?.[0]?.name || found.name);
                  }
                }}
                className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-lg font-bold text-slate-800 outline-none"
              >
                {clients.map(c => (
                  <option key={c.id} value={c.id}>{c.name} ({c.companyName || c.city || 'Industrial'})</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">Folio de Cotización:</label>
              <input
                type="text"
                value={folNumInput}
                onChange={e => setFolNumInput(e.target.value)}
                className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-lg font-mono font-bold text-slate-800 outline-none"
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
          </div>

          {/* Section 2: Details & Advisor */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">Concepto / Oferta Técnica:</label>
              <input
                type="text"
                value={quoteConcept}
                onChange={e => setQuoteConcept(e.target.value)}
                className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-lg font-bold text-slate-800 outline-none"
                placeholder="Ej. Servicio preventivo de 6000 horas compresor GA75..."
              />
            </div>

            <div>
              <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">Asesor Técnico Emisor:</label>
              <input
                type="text"
                value={agentName}
                onChange={e => setAgentName(e.target.value)}
                className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-lg font-bold text-slate-800 outline-none"
              />
            </div>

            <div>
              <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">Atención / Contacto:</label>
              <input
                type="text"
                value={contactName}
                onChange={e => setContactName(e.target.value)}
                className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-lg font-bold text-slate-800 outline-none"
              />
            </div>
          </div>

          {/* Section 3: Itemized Table with Brand & Delivery Time per Part */}
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <label className="text-xs font-black text-slate-800 uppercase flex items-center gap-1.5">
                <Wrench className="w-4 h-4 text-[#0196C1]" /> Partidas, Refacciones, Kits & Mano de Obra:
              </label>
              <button
                type="button"
                onClick={handleAddItem}
                className="px-3 py-1.5 bg-[#0196C1] hover:bg-[#017fa4] text-white text-xs font-bold rounded-lg flex items-center gap-1 cursor-pointer shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" /> Agregar Partida
              </button>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-x-auto bg-white">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-100 text-slate-700 font-extrabold uppercase text-[9px] border-b border-slate-200">
                  <tr>
                    <th className="p-2.5 text-center w-10">#</th>
                    <th className="p-2.5 min-w-[200px]">Descripción del Servicio / Refacción</th>
                    <th className="p-2.5 w-28">Marca</th>
                    <th className="p-2.5 w-28">No. de Parte</th>
                    <th className="p-2.5 text-center w-16">Cant.</th>
                    <th className="p-2.5 text-center w-20">Unidad</th>
                    <th className="p-2.5 w-32 text-right">P. Unitario ({quoteCurrency})</th>
                    <th className="p-2.5 w-32 text-right">Total ({quoteCurrency})</th>
                    <th className="p-2.5 w-32">Tiempo de Entrega</th>
                    <th className="p-2.5 text-center w-12">Quitar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((item, index) => (
                    <tr key={index} className="hover:bg-slate-50">
                      <td className="p-2.5 text-center font-bold text-slate-400">{item.partida || index + 1}</td>
                      <td className="p-2">
                        <input
                          type="text"
                          value={item.description}
                          onChange={e => handleUpdateItem(index, 'description', e.target.value)}
                          className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded text-xs font-bold"
                          placeholder="Descripción..."
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          value={item.brand || ''}
                          onChange={e => handleUpdateItem(index, 'brand', e.target.value)}
                          className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded text-xs"
                          placeholder="Atlas Copco, MVL..."
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          value={item.partNumber || ''}
                          onChange={e => handleUpdateItem(index, 'partNumber', e.target.value)}
                          className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded text-xs font-mono"
                          placeholder="OEM / N/A"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          min="1"
                          value={item.quantity}
                          onChange={e => handleUpdateItem(index, 'quantity', Number(e.target.value))}
                          className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded text-xs text-center font-bold"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          value={item.unit || 'pza'}
                          onChange={e => handleUpdateItem(index, 'unit', e.target.value)}
                          className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded text-xs text-center"
                        />
                      </td>
                      <td className="p-2 text-right">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={item.catalogPrice}
                          onChange={e => handleUpdateItem(index, 'catalogPrice', Number(e.target.value))}
                          className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded text-xs text-right font-bold"
                        />
                      </td>
                      <td className="p-2 text-right font-black text-slate-900">
                        ${(item.total || 0).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          value={item.deliveryTime || 'Inmediata'}
                          onChange={e => handleUpdateItem(index, 'deliveryTime', e.target.value)}
                          className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded text-xs"
                          placeholder="3 semanas"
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
              <label className="block text-[10px] font-black text-slate-700 uppercase">
                Alcances y Observaciones Técnicas (Viñetas del PDF):
              </label>
              <textarea
                rows={5}
                value={scopeNotesInput}
                onChange={e => setScopeNotesInput(e.target.value)}
                className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-lg outline-none font-sans leading-relaxed"
                placeholder="Escribe los alcances técnicos detallados..."
              />
            </div>

            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
              <div>
                <label className="block text-[10px] font-black text-slate-700 uppercase mb-1">Tiempo de Entrega General:</label>
                <input
                  type="text"
                  value={deliveryTimeInput}
                  onChange={e => setDeliveryTimeInput(e.target.value)}
                  className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-lg font-bold text-slate-800 outline-none"
                />
              </div>

              <div>
                <label className="block text-[10px] font-black text-slate-700 uppercase mb-1">Condiciones de Pago & Garantía:</label>
                <textarea
                  rows={2}
                  value={commercialTermsInput}
                  onChange={e => setCommercialTermsInput(e.target.value)}
                  className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-lg outline-none"
                />
              </div>

              {/* Financial Totals */}
              <div className="bg-white p-3 rounded-xl border border-slate-200 space-y-1 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal:</span>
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
            signerName={agentName || 'Ing. Técnico MVL'}
            initialSignature={signatureData || undefined}
            onSignatureChange={setSignatureData}
            title="Firma Digital del Asesor Emisor"
          />

          {/* Submit Action */}
          <div className="pt-2 flex justify-end gap-3">
            <button
              type="submit"
              className="px-6 py-3 bg-[#0196C1] hover:bg-[#017fa4] text-white text-xs font-black uppercase tracking-wider rounded-xl shadow-sm cursor-pointer flex items-center gap-2 transition-all"
            >
              <Send className="w-4 h-4" /> Generar y Enviar Cotización II a Dirección
            </button>
          </div>

        </form>
      )}

      {/* VIEW: LIST */}
      {activeView === 'list' && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-sm space-y-4">
          
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div>
              <h3 className="text-base font-black text-slate-900">Historial de Cotizaciones II & Expedientes Industriales</h3>
              <p className="text-xs text-slate-500">Expediente completo de servicios preventivos, electromecánicos y refacciones especiales.</p>
            </div>
            
            <div className="flex items-center gap-2 w-full sm:w-auto">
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

          <div className="space-y-3">
            {filteredQuotes.map(q => (
              <div key={q.id} className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 hover:border-sky-300 transition-all">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-black text-[#0196C1] uppercase bg-sky-100 px-2 py-0.5 rounded">
                      {q.folNum}
                    </span>
                    <span className="text-xs font-bold text-slate-900">{q.clientName}</span>
                    <span className="text-[10px] text-slate-400">({q.date})</span>
                    
                    {q.status === 'autorizada' && (
                      <span className="text-[9px] font-black uppercase bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded">
                        ✓ Autorizada
                      </span>
                    )}
                    {q.status === 'pendiente_revision' && (
                      <span className="text-[9px] font-black uppercase bg-amber-100 text-amber-800 px-2 py-0.5 rounded">
                        ⏳ Pendiente de Revisión
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-medium text-slate-700">{q.concept}</p>
                  <p className="text-[10px] text-slate-400">Asesor: <strong>{q.agentName}</strong> • Entrega: <strong>{q.deliveryLeadTime}</strong></p>
                </div>

                <div className="flex items-center justify-between md:justify-end gap-4 w-full md:w-auto shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-slate-200">
                  <div className="text-left md:text-right">
                    <span className="text-sm font-black text-slate-900">${(q.total || 0).toLocaleString('es-MX', { minimumFractionDigits: 2 })} {q.currency || 'MXN'}</span>
                    <span className="text-[9px] text-slate-400 block">IVA incluido</span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleDownloadPdf(q)}
                      disabled={isDownloadingPdf === q.id}
                      className="px-3.5 py-1.5 bg-[#0196C1] hover:bg-[#017fa4] text-white rounded-lg text-[11px] font-black flex items-center gap-1.5 cursor-pointer shadow-xs transition-all disabled:opacity-50"
                    >
                      <Download className="w-3.5 h-3.5" /> {isDownloadingPdf === q.id ? 'Generando...' : 'Descargar PDF'}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

        </div>
      )}

    </div>
  );
}
