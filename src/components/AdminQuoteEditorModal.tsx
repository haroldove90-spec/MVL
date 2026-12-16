/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { Quote, QuoteItem, IssuerPartner } from '../types';
import { INITIAL_ISSUER_PARTNERS, loadFromStorage } from '../mockData';
import { X, Plus, Trash2, Save, ShieldCheck, XCircle, Building2, Wrench, FileText } from 'lucide-react';

interface AdminQuoteEditorModalProps {
  quote: Quote | null;
  onClose: () => void;
  onSave: (updatedQuote: Quote, authorizeNow: boolean) => Promise<void> | void;
  onReject?: (quote: Quote, reason: string) => Promise<void> | void;
}

export const AdminQuoteEditorModal: React.FC<AdminQuoteEditorModalProps> = ({
  quote,
  onClose,
  onSave,
  onReject
}) => {
  if (!quote) return null;
  return (
    <AdminQuoteEditorModalContent
      key={quote.id}
      quote={quote}
      onClose={onClose}
      onSave={onSave}
      onReject={onReject}
    />
  );
};

interface AdminQuoteEditorModalContentProps extends Omit<AdminQuoteEditorModalProps, 'quote'> {
  quote: Quote;
}

const AdminQuoteEditorModalContent: React.FC<AdminQuoteEditorModalContentProps> = ({
  quote,
  onClose,
  onSave,
  onReject
}) => {
  const issuerPartners = useMemo(
    () => loadFromStorage<IssuerPartner[]>('mvl_issuer_partners', INITIAL_ISSUER_PARTNERS),
    []
  );

  const initialItems: QuoteItem[] = useMemo(() => {
    const raw =
      (quote.itemsTable && quote.itemsTable.length > 0)
        ? quote.itemsTable
        : (quote.items && quote.items.length > 0)
        ? quote.items
        : [
            ...(quote.supplyInstallationDetails?.equipmentItems || []),
            ...(quote.supplyInstallationDetails?.electricalItems || [])
          ];
    return raw.map((it, idx) => ({
      ...it,
      partida: idx + 1,
      quantity: Number(it.quantity) || 1,
      catalogPrice: Number(it.catalogPrice) || 0,
      total: Number(it.total) || Number(((Number(it.quantity) || 1) * (Number(it.catalogPrice) || 0)).toFixed(2))
    }));
  }, [quote]);

  const [clientName, setClientName] = useState(quote.clientName || '');
  const [clientRfc, setClientRfc] = useState(quote.clientRfc || '');
  const [plantName, setPlantName] = useState(quote.plantName || '');
  const [clientAddress, setClientAddress] = useState(quote.clientAddress || quote.plantAddress || '');
  const [contactName, setContactName] = useState(quote.contactName || '');
  const [contactRole, setContactRole] = useState(quote.contactRole || '');
  const [contactEmail, setContactEmail] = useState(quote.contactEmail || quote.clientEmail || '');
  const [clientPhone, setClientPhone] = useState(quote.clientPhone || quote.whatsapp || quote.clientWhatsapp || '');
  const [whatsapp, setWhatsapp] = useState(quote.whatsapp || quote.clientWhatsapp || quote.clientPhone || '');

  const [agentName, setAgentName] = useState(quote.agentName || '');
  const [concept, setConcept] = useState(quote.concept || '');
  const [deliveryLeadTime, setDeliveryLeadTime] = useState(quote.deliveryLeadTime || '');
  const [currency, setCurrency] = useState<'MXN' | 'USD'>(quote.currency || 'MXN');
  const [discountType, setDiscountType] = useState<'percent' | 'amount'>(
    quote.discountType || (quote.discountAmount && !quote.discountRequested ? 'amount' : 'percent')
  );
  const [discountValue, setDiscountValue] = useState<number>(() => {
    if (quote.discountType === 'amount' || (quote.discountAmount && !quote.discountRequested)) {
      return Number(quote.discountAmount) || 0;
    }
    return Number(quote.discountRequested) || 0;
  });
  const [selectedPartnerId, setSelectedPartnerId] = useState<string>(quote.issuerPartnerId || issuerPartners[0]?.id || '');

  const [eqType, setEqType] = useState<'Compresor' | 'Secador' | 'Aire Acondicionado' | 'Otros'>(
    quote.equipmentDetails?.equipmentType || 'Compresor'
  );
  const [eqBrand, setEqBrand] = useState(quote.equipmentDetails?.brand || '');
  const [eqModel, setEqModel] = useState(quote.equipmentDetails?.model || '');
  const [eqSerial, setEqSerial] = useState(quote.equipmentDetails?.serialNumber || '');
  const [eqCapacity, setEqCapacity] = useState(quote.equipmentDetails?.capacity || '');
  const [eqVoltage, setEqVoltage] = useState(quote.equipmentDetails?.voltage || '');

  const [items, setItems] = useState<QuoteItem[]>(initialItems);
  const [scopeNotes, setScopeNotes] = useState(quote.scopeNotes || '');
  const [commercialConditions, setCommercialConditions] = useState(quote.commercialConditions || '');

  const [showRejectBox, setShowRejectBox] = useState(false);
  const [rejectReason, setRejectReason] = useState(quote.rejectionReason || '');
  const [isSaving, setIsSaving] = useState(false);

  const rawSubtotal = useMemo(
    () => items.reduce((sum, it) => sum + (Number(it.total) || 0), 0),
    [items]
  );
  const discountAmount = useMemo(() => {
    const val = Math.max(0, Number(discountValue) || 0);
    if (discountType === 'amount') {
      return Number(Math.min(rawSubtotal, val).toFixed(2));
    }
    const clampedPct = Math.min(100, val);
    return Number(((rawSubtotal * clampedPct) / 100).toFixed(2));
  }, [rawSubtotal, discountType, discountValue]);
  const subtotal = useMemo(
    () => Number(Math.max(0, rawSubtotal - discountAmount).toFixed(2)),
    [rawSubtotal, discountAmount]
  );
  const tax = useMemo(() => Number((subtotal * 0.16).toFixed(2)), [subtotal]);
  const total = useMemo(() => Number((subtotal + tax).toFixed(2)), [subtotal, tax]);

  const updateItem = (idx: number, field: keyof QuoteItem, value: string | number) => {
    setItems(prev =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        const next: QuoteItem = { ...it, [field]: value };
        if (field === 'quantity' || field === 'catalogPrice') {
          const qty = Number(field === 'quantity' ? value : next.quantity) || 0;
          const price = Number(field === 'catalogPrice' ? value : next.catalogPrice) || 0;
          next.total = Number((qty * price).toFixed(2));
        }
        return next;
      })
    );
  };

  const addEmptyItem = () => {
    setItems(prev => [
      ...prev,
      {
        partida: prev.length + 1,
        description: '',
        brand: '',
        quantity: 1,
        unit: 'pza',
        partNumber: '',
        catalogPrice: 0,
        total: 0,
        deliveryTime: deliveryLeadTime || ''
      }
    ]);
  };

  const removeItem = (idx: number) => {
    setItems(prev =>
      prev.filter((_, i) => i !== idx).map((it, i) => ({ ...it, partida: i + 1 }))
    );
  };

  const buildUpdatedQuote = (authorizeNow: boolean): Quote => {
    const partner = issuerPartners.find(p => p.id === selectedPartnerId);
    const hasEquipment = Boolean(eqBrand.trim() || eqModel.trim() || eqSerial.trim() || eqCapacity.trim() || eqVoltage.trim());

    return {
      ...quote,
      clientName: clientName.trim() || quote.clientName,
      clientRfc: clientRfc.trim() || undefined,
      plantName: plantName.trim() || undefined,
      plantAddress: clientAddress.trim() || undefined,
      clientAddress: clientAddress.trim() || undefined,
      contactName: contactName.trim() || undefined,
      contactRole: contactRole.trim() || undefined,
      contactEmail: contactEmail.trim() || undefined,
      clientEmail: contactEmail.trim() || undefined,
      clientPhone: clientPhone.trim() || whatsapp.trim() || undefined,
      whatsapp: whatsapp.trim() || clientPhone.trim() || undefined,
      clientWhatsapp: whatsapp.trim() || clientPhone.trim() || undefined,
      agentName: agentName.trim() || quote.agentName,
      concept: concept.trim() || quote.concept,
      deliveryLeadTime: deliveryLeadTime.trim() || undefined,
      currency,
      discountType: discountAmount > 0 ? discountType : undefined,
      discountRequested: discountType === 'percent' && discountValue > 0 ? Math.min(100, discountValue) : undefined,
      discountAmount: discountAmount > 0 ? discountAmount : undefined,
      subtotal,
      tax,
      total,
      issuerPartnerId: partner?.id || quote.issuerPartnerId,
      issuerPartnerName: partner?.name || quote.issuerPartnerName,
      issuerPartnerRfc: partner?.rfc || quote.issuerPartnerRfc,
      issuerPartnerBusinessName: partner?.businessName || quote.issuerPartnerBusinessName,
      issuerPartnerAddress: partner?.address || quote.issuerPartnerAddress,
      issuerPartnerPhone: partner?.phone || quote.issuerPartnerPhone,
      equipmentDetails: hasEquipment
        ? {
            ...(quote.equipmentDetails || {}),
            equipmentType: eqType,
            brand: eqBrand.trim(),
            model: eqModel.trim(),
            serialNumber: eqSerial.trim() || undefined,
            capacity: eqCapacity.trim() || undefined,
            voltage: eqVoltage.trim() || undefined
          }
        : undefined,
      itemsTable: items.map((it, i) => ({ ...it, partida: i + 1 })),
      items: items.map((it, i) => ({ ...it, partida: i + 1 })),
      scopeNotes: scopeNotes.trim() || undefined,
      commercialConditions: commercialConditions.trim() || undefined,
      status: authorizeNow ? 'autorizada' : quote.status
    };
  };

  const handleSubmit = async (authorizeNow: boolean) => {
    setIsSaving(true);
    try {
      const updated = buildUpdatedQuote(authorizeNow);
      await onSave(updated, authorizeNow);
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmReject = async () => {
    if (!onReject) return;
    setIsSaving(true);
    try {
      await onReject(quote, rejectReason.trim() || 'Devuelta por Dirección para ajustes.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-5xl w-full max-h-[94vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden text-left">
        {/* Sticky Header */}
        <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between gap-3 shrink-0">
          <div>
            <span className="text-[10px] font-black uppercase tracking-wider text-cyan-300">
              Revisión y Edición Completa de Dirección
            </span>
            <h3 className="text-base font-black">
              Cotización {quote.folNum} — {clientName || quote.clientName}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {/* 1. Datos Generales & Emisor */}
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3">
            <h4 className="text-xs font-black text-slate-800 uppercase flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-[#0196C1]" /> Datos Generales y Emisor
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">Concepto / Propuesta:</label>
                <input
                  type="text"
                  value={concept}
                  onChange={e => setConcept(e.target.value)}
                  className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-xl font-bold text-slate-800 outline-none focus:border-[#0196C1]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">Moneda:</label>
                <select
                  value={currency}
                  onChange={e => setCurrency(e.target.value as 'MXN' | 'USD')}
                  className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-xl font-bold text-slate-800 outline-none focus:border-[#0196C1]"
                >
                  <option value="MXN">MXN (Pesos Mexicanos)</option>
                  <option value="USD">USD (Dólares Americanos)</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">Socio Emisor (Facturación):</label>
                <select
                  value={selectedPartnerId}
                  onChange={e => setSelectedPartnerId(e.target.value)}
                  className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-xl font-semibold text-slate-800 outline-none focus:border-[#0196C1]"
                >
                  {issuerPartners.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.businessName || p.name} ({p.rfc})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">Tiempo de Entrega:</label>
                <input
                  type="text"
                  value={deliveryLeadTime}
                  onChange={e => setDeliveryLeadTime(e.target.value)}
                  className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-xl font-semibold text-slate-800 outline-none focus:border-[#0196C1]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">Asesor Responsable:</label>
                <input
                  type="text"
                  value={agentName}
                  onChange={e => setAgentName(e.target.value)}
                  className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-xl font-semibold text-slate-800 outline-none focus:border-[#0196C1]"
                />
              </div>
            </div>
          </div>

          {/* 2. Cliente, Planta y Contacto */}
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3">
            <h4 className="text-xs font-black text-slate-800 uppercase flex items-center gap-1.5">
              <Building2 className="w-4 h-4 text-[#0196C1]" /> Datos del Cliente, Planta y Contacto
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">Cliente / Razón Social:</label>
                <input
                  type="text"
                  value={clientName}
                  onChange={e => setClientName(e.target.value)}
                  className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-xl font-bold text-slate-800 outline-none focus:border-[#0196C1]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">RFC:</label>
                <input
                  type="text"
                  value={clientRfc}
                  onChange={e => setClientRfc(e.target.value)}
                  className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-xl font-mono text-slate-800 outline-none focus:border-[#0196C1]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">Planta / Sucursal:</label>
                <input
                  type="text"
                  value={plantName}
                  onChange={e => setPlantName(e.target.value)}
                  className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-xl text-slate-800 outline-none focus:border-[#0196C1]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">Dirección:</label>
                <input
                  type="text"
                  value={clientAddress}
                  onChange={e => setClientAddress(e.target.value)}
                  className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-xl text-slate-800 outline-none focus:border-[#0196C1]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">Contacto:</label>
                <input
                  type="text"
                  value={contactName}
                  onChange={e => setContactName(e.target.value)}
                  className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-xl text-slate-800 outline-none focus:border-[#0196C1]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">Puesto:</label>
                <input
                  type="text"
                  value={contactRole}
                  onChange={e => setContactRole(e.target.value)}
                  className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-xl text-slate-800 outline-none focus:border-[#0196C1]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">Correo del Cliente:</label>
                <input
                  type="text"
                  value={contactEmail}
                  onChange={e => setContactEmail(e.target.value)}
                  className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-xl text-slate-800 outline-none focus:border-[#0196C1]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">Teléfono(s):</label>
                <input
                  type="text"
                  value={clientPhone}
                  onChange={e => setClientPhone(e.target.value)}
                  className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-xl text-slate-800 outline-none focus:border-[#0196C1]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">WhatsApp:</label>
                <input
                  type="text"
                  value={whatsapp}
                  onChange={e => setWhatsapp(e.target.value)}
                  className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-xl text-slate-800 outline-none focus:border-[#0196C1]"
                />
              </div>
            </div>
          </div>

          {/* 3. Equipo Técnico */}
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3">
            <h4 className="text-xs font-black text-slate-800 uppercase flex items-center gap-1.5">
              <Wrench className="w-4 h-4 text-[#0196C1]" /> Equipo Técnico (Opcional)
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
              <div>
                <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">Tipo:</label>
                <select
                  value={eqType}
                  onChange={e => setEqType(e.target.value as any)}
                  className="w-full text-xs p-2 bg-white border border-slate-200 rounded-xl text-slate-800 outline-none"
                >
                  <option value="Compresor">Compresor</option>
                  <option value="Secador">Secador</option>
                  <option value="Aire Acondicionado">Aire Acondicionado</option>
                  <option value="Otros">Otros</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">Marca:</label>
                <input
                  type="text"
                  value={eqBrand}
                  onChange={e => setEqBrand(e.target.value)}
                  className="w-full text-xs p-2 bg-white border border-slate-200 rounded-xl text-slate-800 outline-none"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">Modelo:</label>
                <input
                  type="text"
                  value={eqModel}
                  onChange={e => setEqModel(e.target.value)}
                  className="w-full text-xs p-2 bg-white border border-slate-200 rounded-xl text-slate-800 outline-none"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">No. Serie:</label>
                <input
                  type="text"
                  value={eqSerial}
                  onChange={e => setEqSerial(e.target.value)}
                  className="w-full text-xs p-2 bg-white border border-slate-200 rounded-xl font-mono text-slate-800 outline-none"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">Capacidad:</label>
                <input
                  type="text"
                  value={eqCapacity}
                  onChange={e => setEqCapacity(e.target.value)}
                  className="w-full text-xs p-2 bg-white border border-slate-200 rounded-xl text-slate-800 outline-none"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">Voltaje:</label>
                <input
                  type="text"
                  value={eqVoltage}
                  onChange={e => setEqVoltage(e.target.value)}
                  className="w-full text-xs p-2 bg-white border border-slate-200 rounded-xl text-slate-800 outline-none"
                />
              </div>
            </div>
          </div>

          {/* 4. Partidas Editables */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-black text-slate-800 uppercase">
                Partidas, Cantidades y Precios ({items.length})
              </h4>
              <button
                type="button"
                onClick={addEmptyItem}
                className="px-3 py-1.5 bg-[#0196C1] hover:bg-[#017fa4] text-white text-[11px] font-black rounded-lg flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Agregar Partida
              </button>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-2xl">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 font-extrabold uppercase text-[9px] border-b border-slate-200">
                    <th className="py-2 px-2 w-8 text-center">#</th>
                    <th className="py-2 px-2 min-w-[210px]">Descripción</th>
                    <th className="py-2 px-2 w-24">Marca</th>
                    <th className="py-2 px-2 w-24">No. Parte</th>
                    <th className="py-2 px-2 w-16">Cant.</th>
                    <th className="py-2 px-2 w-20">Unidad</th>
                    <th className="py-2 px-2 w-28">P. Unitario</th>
                    <th className="py-2 px-2 w-28 text-right">Total</th>
                    <th className="py-2 px-2 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="p-6 text-center text-slate-400 text-xs">
                        No hay partidas. Haz clic en "+ Agregar Partida" para añadir conceptos.
                      </td>
                    </tr>
                  ) : (
                    items.map((it, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/70">
                        <td className="p-1.5 text-center font-bold text-slate-500">{idx + 1}</td>
                        <td className="p-1.5">
                          <input
                            type="text"
                            value={it.description}
                            onChange={e => updateItem(idx, 'description', e.target.value)}
                            className="w-full text-xs p-1.5 bg-white border border-slate-200 rounded-lg outline-none focus:border-[#0196C1]"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="text"
                            value={it.brand || ''}
                            onChange={e => updateItem(idx, 'brand', e.target.value)}
                            className="w-full text-xs p-1.5 bg-white border border-slate-200 rounded-lg outline-none focus:border-[#0196C1]"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="text"
                            value={it.partNumber || ''}
                            onChange={e => updateItem(idx, 'partNumber', e.target.value)}
                            className="w-full text-xs p-1.5 bg-white border border-slate-200 rounded-lg font-mono outline-none focus:border-[#0196C1]"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={it.quantity}
                            onChange={e => updateItem(idx, 'quantity', Number(e.target.value))}
                            className="w-full text-xs p-1.5 bg-white border border-slate-200 rounded-lg text-center font-bold outline-none focus:border-[#0196C1]"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="text"
                            value={it.unit || 'pza'}
                            onChange={e => updateItem(idx, 'unit', e.target.value)}
                            className="w-full text-xs p-1.5 bg-white border border-slate-200 rounded-lg outline-none focus:border-[#0196C1]"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={it.catalogPrice}
                            onChange={e => updateItem(idx, 'catalogPrice', Number(e.target.value))}
                            className="w-full text-xs p-1.5 bg-white border border-slate-200 rounded-lg text-right font-bold outline-none focus:border-[#0196C1]"
                          />
                        </td>
                        <td className="p-1.5 text-right font-black text-slate-900">
                          ${(it.total || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className="p-1.5 text-center">
                          <button
                            type="button"
                            onClick={() => removeItem(idx)}
                            className="p-1 text-red-500 hover:bg-red-50 rounded cursor-pointer"
                            title="Eliminar partida"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Live Totals & Discount */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 pt-1">
              <div className="w-full sm:w-64 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-[10px] font-black text-slate-600 uppercase">Descuento Manual:</label>
                  <div className="inline-flex rounded-lg border border-slate-200 overflow-hidden bg-slate-100 p-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setDiscountType('percent');
                        setDiscountValue(0);
                      }}
                      className={`px-2 py-0.5 text-[10px] font-black rounded-md cursor-pointer transition-colors ${
                        discountType === 'percent' ? 'bg-[#0196C1] text-white' : 'text-slate-600 hover:text-slate-900'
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
                        discountType === 'amount' ? 'bg-[#0196C1] text-white' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      $ Monto Fijo
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 focus-within:border-[#0196C1]">
                  {discountType === 'amount' && <span className="text-xs font-black text-slate-500">$</span>}
                  <input
                    type="number"
                    min={0}
                    max={discountType === 'percent' ? 100 : rawSubtotal || undefined}
                    step="any"
                    value={discountValue || ''}
                    placeholder="0"
                    onChange={e => setDiscountValue(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full text-xs py-1 bg-transparent font-bold text-slate-800 outline-none"
                  />
                  <span className="text-xs font-black text-slate-500">
                    {discountType === 'percent' ? '%' : currency}
                  </span>
                </div>
              </div>

              <div className="w-full sm:w-80 bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-1 text-xs">
                {discountAmount > 0 && (
                  <>
                    <div className="flex justify-between text-slate-600">
                      <span>Subtotal Partidas:</span>
                      <span className="font-bold">${rawSubtotal.toLocaleString('es-MX', { minimumFractionDigits: 2 })} {currency}</span>
                    </div>
                    <div className="flex justify-between text-emerald-700 font-bold">
                      <span>
                        {discountType === 'percent' && discountValue > 0
                          ? `Descuento (${Math.min(100, discountValue)}%):`
                          : 'Descuento Aplicado:'}
                      </span>
                      <span>-${discountAmount.toLocaleString('es-MX', { minimumFractionDigits: 2 })} {currency}</span>
                    </div>
                  </>
                )}
                <div className="flex justify-between text-slate-600">
                  <span>{discountAmount > 0 ? 'Subtotal Neto:' : 'Subtotal:'}</span>
                  <span className="font-bold">${subtotal.toLocaleString('es-MX', { minimumFractionDigits: 2 })} {currency}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>IVA (16%):</span>
                  <span className="font-bold">${tax.toLocaleString('es-MX', { minimumFractionDigits: 2 })} {currency}</span>
                </div>
                <div className="flex justify-between text-slate-900 font-black text-sm pt-1.5 border-t border-slate-200">
                  <span>TOTAL:</span>
                  <span className="text-[#0196C1]">${total.toLocaleString('es-MX', { minimumFractionDigits: 2 })} {currency}</span>
                </div>
              </div>
            </div>
          </div>

          {/* 5. Alcances y Condiciones */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">Alcances y Observaciones:</label>
              <textarea
                rows={4}
                value={scopeNotes}
                onChange={e => setScopeNotes(e.target.value)}
                className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-800 outline-none focus:border-[#0196C1]"
              />
            </div>
            <div>
              <label className="block text-[10px] font-black text-slate-600 uppercase mb-1">Condiciones Comerciales:</label>
              <textarea
                rows={4}
                value={commercialConditions}
                onChange={e => setCommercialConditions(e.target.value)}
                className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-800 outline-none focus:border-[#0196C1]"
              />
            </div>
          </div>

          {/* Optional Reject Box */}
          {showRejectBox && onReject && (
            <div className="p-4 bg-red-50 border border-red-200 rounded-2xl space-y-2.5">
              <label className="block text-[11px] font-black text-red-800 uppercase">
                Motivo de Rechazo / Devolución al Coordinador:
              </label>
              <textarea
                rows={2}
                value={rejectReason}
                onChange={e => setRejectReason(e.target.value)}
                placeholder="Ej. Ajustar precios de refacciones o corregir datos fiscales del cliente..."
                className="w-full text-xs p-2.5 bg-white border border-red-200 rounded-xl outline-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowRejectBox(false)}
                  className="px-3 py-1.5 bg-white border border-slate-200 text-slate-700 text-xs font-bold rounded-lg cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={handleConfirmReject}
                  className="px-4 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-black rounded-lg cursor-pointer disabled:opacity-50"
                >
                  Confirmar Rechazo
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer Actions */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap justify-between items-center gap-3 shrink-0">
          <div>
            {onReject && !showRejectBox && (
              <button
                type="button"
                onClick={() => setShowRejectBox(true)}
                className="px-3.5 py-2 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold rounded-xl cursor-pointer flex items-center gap-1.5"
              >
                <XCircle className="w-4 h-4" /> Rechazar / Devolver
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold rounded-xl cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={() => handleSubmit(false)}
              className="px-4 py-2 bg-[#0196C1] hover:bg-[#017fa4] text-white text-xs font-black uppercase rounded-xl cursor-pointer flex items-center gap-1.5 shadow-xs disabled:opacity-50"
            >
              <Save className="w-4 h-4" /> Guardar Cambios
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={() => handleSubmit(true)}
              className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase rounded-xl cursor-pointer flex items-center gap-1.5 shadow-md disabled:opacity-50"
            >
              <ShieldCheck className="w-4 h-4" /> Guardar y Autorizar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
