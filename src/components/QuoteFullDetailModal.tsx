/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Quote, QuoteItem } from '../types';
import { FACEBOOK_LOGO_URL, FACEBOOK_LOGO_FALLBACK_URL } from '../lib/supabase';
import {
  FileText, X, Download, Share2, Mail, Lock, CheckCircle2, Clock,
  XCircle, Edit2, Camera, FileDown, FileCheck, ShieldCheck, Trash2
} from 'lucide-react';

export interface QuoteFullDetailModalProps {
  quote: Quote | null;
  onClose: () => void;
  userRole?: string;
  isDownloadingPdf?: boolean;
  onDownloadPdf?: (quote: Quote) => void;
  onShareWhatsApp?: (quote: Quote) => void;
  onOpenEmail?: (quote: Quote) => void;
  onAdminEdit?: (quote: Quote) => void;
  onAdminAuthorize?: (quote: Quote) => void;
  onDeleteQuote?: (quote: Quote) => void;
  onInspectAttachment?: (info: {
    type: 'plate' | 'manual';
    equipmentName?: string;
    equipmentBrand?: string;
    equipmentModel?: string;
    equipmentSerial?: string;
    imageUrl?: string | null;
    manualUrl?: string | null;
  }) => void;
}

export function isQuoteAuthorizedStatus(status?: Quote['status']): boolean {
  return status === 'autorizada' || status === 'approved';
}

export function formatQuoteAuthorizationTime(authorizedAt?: string): string | null {
  if (!authorizedAt) return null;
  const parsed = new Date(authorizedAt);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleTimeString('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
}

export function formatQuoteAuthorizationDateTime(authorizedAt?: string): string | null {
  if (!authorizedAt) return null;
  const parsed = new Date(authorizedAt);
  if (Number.isNaN(parsed.getTime())) return null;
  const datePart = parsed.toLocaleDateString('es-MX', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
  const timePart = parsed.toLocaleTimeString('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });
  return `${datePart} • ${timePart}`;
}

export const QuoteFullDetailModal: React.FC<QuoteFullDetailModalProps> = ({
  quote,
  onClose,
  userRole = 'coordinator',
  isDownloadingPdf = false,
  onDownloadPdf,
  onShareWhatsApp,
  onOpenEmail,
  onAdminEdit,
  onAdminAuthorize,
  onDeleteQuote,
  onInspectAttachment
}) => {
  const [fbFailed, setFbFailed] = useState(false);

  if (!quote) return null;

  const isAdmin = userRole === 'admin';
  const isAuthorized = isQuoteAuthorizedStatus(quote.status);
  const canDownloadOrShare = isAdmin || isAuthorized;
  const currency = quote.currency || 'MXN';

  const primaryItems: QuoteItem[] =
    (quote.itemsTable && quote.itemsTable.length > 0)
      ? quote.itemsTable
      : (quote.items && quote.items.length > 0)
      ? quote.items
      : [];

  const supplyEqItems = quote.supplyInstallationDetails?.equipmentItems || [];
  const supplyElecItems = quote.supplyInstallationDetails?.electricalItems || [];
  const hasSeparateSupplyTables =
    primaryItems.length === 0 && (supplyEqItems.length > 0 || supplyElecItems.length > 0);

  const hasEquipmentDetails = Boolean(
    quote.equipmentDetails &&
    (quote.equipmentDetails.brand ||
      quote.equipmentDetails.model ||
      quote.equipmentDetails.serialNumber ||
      quote.equipmentDetails.capacity ||
      quote.equipmentDetails.voltage)
  );

  const sig = quote.corporateSignature;

  const renderItemsTable = (itemsList: QuoteItem[], tableTitle: string) => (
    <div className="space-y-2">
      <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider">
        {tableTitle} ({itemsList.length})
      </h3>
      {itemsList.length === 0 ? (
        <div className="p-4 bg-slate-50 border border-dashed border-slate-200 rounded-xl text-center text-slate-400 text-xs">
          No se registraron partidas en esta cotización.
        </div>
      ) : (
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-100 text-slate-700 font-extrabold uppercase text-[9px] border-b border-slate-200">
                <th className="py-2 px-2.5 text-center">#</th>
                <th className="py-2 px-2.5">Descripción</th>
                <th className="py-2 px-2.5">Marca</th>
                <th className="py-2 px-2.5 text-center">Cant.</th>
                <th className="py-2 px-2.5">No. Parte</th>
                <th className="py-2 px-2.5 text-right">P. Unitario</th>
                <th className="py-2 px-2.5 text-right">Total {currency}</th>
                <th className="py-2 px-2.5">Entrega</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {itemsList.map((item, i) => (
                <tr key={i} className="hover:bg-slate-50/80">
                  <td className="py-2 px-2.5 font-extrabold text-slate-500 text-center">
                    {item.partida || i + 1}
                  </td>
                  <td className="py-2 px-2.5 font-medium text-slate-800">
                    {item.description || '—'}
                  </td>
                  <td className="py-2 px-2.5 text-slate-600">{item.brand || '—'}</td>
                  <td className="py-2 px-2.5 text-center font-bold text-slate-700">
                    {item.quantity} {item.unit || 'pza'}
                  </td>
                  <td className="py-2 px-2.5 font-mono text-[11px] text-slate-600">
                    {item.partNumber || '—'}
                  </td>
                  <td className="py-2 px-2.5 text-right text-slate-700">
                    ${(item.catalogPrice || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="py-2 px-2.5 text-right font-black text-slate-900">
                    ${(item.total || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="py-2 px-2.5 text-[10px] text-slate-600">
                    {item.deliveryTime || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );

  return (
    <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 z-50 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-200 text-left">
        {/* Top Sticky Header */}
        <div className="sticky top-0 bg-slate-900 text-white p-4 rounded-t-2xl flex flex-wrap justify-between items-center gap-3 z-10">
          <div className="flex items-center gap-2.5 flex-wrap">
            <FileText className="w-5 h-5 text-[#0196C1]" />
            <span className="text-xs font-extrabold uppercase tracking-wider">
              Detalle Completo de Cotización ({quote.folNum})
            </span>
            {isAuthorized ? (
              <span className="text-[10px] font-black uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 px-2 py-0.5 rounded-full flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" />
                Autorizada{formatQuoteAuthorizationTime(quote.authorizedAt) ? ` • ${formatQuoteAuthorizationTime(quote.authorizedAt)}` : ''}
              </span>
            ) : quote.status === 'rejected' ? (
              <span className="text-[10px] font-black uppercase bg-red-500/20 text-red-300 border border-red-500/40 px-2 py-0.5 rounded-full flex items-center gap-1">
                <XCircle className="w-3 h-3" /> Rechazada
              </span>
            ) : (
              <span className="text-[10px] font-black uppercase bg-amber-500/20 text-amber-300 border border-amber-500/40 px-2 py-0.5 rounded-full flex items-center gap-1">
                <Clock className="w-3 h-3" /> Pendiente de Autorización
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {isAdmin && onAdminEdit && (
              <button
                type="button"
                onClick={() => onAdminEdit(quote)}
                className="px-3 py-1.5 bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Edit2 className="w-3.5 h-3.5" /> Editar Cotización
              </button>
            )}

            {isAdmin && !isAuthorized && onAdminAuthorize && (
              <button
                type="button"
                onClick={() => onAdminAuthorize(quote)}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black rounded-lg flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <ShieldCheck className="w-3.5 h-3.5" /> Autorizar Ahora
              </button>
            )}

            {canDownloadOrShare ? (
              <>
                {onShareWhatsApp && (
                  <button
                    type="button"
                    onClick={() => onShareWhatsApp(quote)}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Share2 className="w-3.5 h-3.5" /> WhatsApp
                  </button>
                )}
                {onOpenEmail && (
                  <button
                    type="button"
                    onClick={() => onOpenEmail(quote)}
                    className="px-3 py-1.5 bg-[#0196C1] hover:bg-[#017fa4] text-white text-xs font-bold rounded-lg flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Mail className="w-3.5 h-3.5" /> Correo PDF
                  </button>
                )}
                {onDownloadPdf && (
                  <button
                    type="button"
                    onClick={() => onDownloadPdf(quote)}
                    disabled={isDownloadingPdf}
                    className="px-3 py-1.5 bg-[#0196C1] hover:bg-[#017fa4] text-white text-xs font-black rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {isDownloadingPdf ? 'Generando...' : 'Descargar PDF'}
                  </button>
                )}
              </>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled
                  title="WhatsApp desactivado: Requiere que la cotización sea autorizada por el Administrador"
                  className="px-3 py-1.5 bg-slate-700/60 text-slate-400 text-xs font-bold rounded-lg flex items-center gap-1.5 cursor-not-allowed border border-slate-600/50 opacity-60"
                >
                  <Lock className="w-3.5 h-3.5 text-amber-400" />
                  <Share2 className="w-3.5 h-3.5" />
                  WhatsApp
                </button>
                <button
                  type="button"
                  disabled
                  title="Descargar PDF desactivado: Requiere que la cotización sea autorizada por el Administrador"
                  className="px-3 py-1.5 bg-slate-700/60 text-slate-400 text-xs font-black rounded-lg flex items-center gap-1.5 cursor-not-allowed border border-slate-600/50 opacity-60"
                >
                  <Lock className="w-3.5 h-3.5 text-amber-400" />
                  <Download className="w-3.5 h-3.5" />
                  Descargar PDF
                </button>
              </div>
            )}

            {onDeleteQuote && (
              <button
                type="button"
                onClick={() => onDeleteQuote(quote)}
                className="px-3 py-1.5 bg-rose-600/20 hover:bg-rose-600/35 text-rose-300 hover:text-white border border-rose-500/30 text-xs font-bold rounded-lg flex items-center gap-1.5 cursor-pointer transition-colors"
                title="Eliminar esta cotización"
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                Eliminar
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              title="Cerrar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Document Body */}
        <div className="p-6 sm:p-8 space-y-6 text-slate-800 text-xs font-sans bg-white">
          {/* Lock banner for Coordinator when pending */}
          {!canDownloadOrShare && (
            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl flex items-center gap-2.5 text-amber-900">
              <Lock className="w-4 h-4 text-amber-600 shrink-0" />
              <p className="text-xs font-semibold">
                Esta cotización se encuentra en revisión. Los botones de <strong>Descargar PDF</strong>, <strong>WhatsApp</strong> y <strong>Correo</strong> se habilitarán automáticamente en cuanto Dirección / Administrador la autorice.
              </p>
            </div>
          )}

          {quote.status === 'rejected' && quote.rejectionReason && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl text-red-900 text-xs">
              <strong className="uppercase text-[10px] block text-red-700 mb-0.5">Motivo de Rechazo / Devolución:</strong>
              {quote.rejectionReason}
            </div>
          )}

          {/* Institutional Header */}
          <div className="border-b border-slate-200 pb-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div className="flex items-center gap-3.5 flex-1 min-w-0">
              <img
                src="/mvl.png"
                alt="Logo MVL"
                className="h-14 w-auto max-w-[125px] object-contain shrink-0"
                onError={e => {
                  const img = e.currentTarget;
                  if (!img.src.includes('appdesignproyectos.com')) {
                    img.src = 'https://appdesignproyectos.com/mvl.png';
                  } else {
                    img.style.display = 'none';
                  }
                }}
              />
              <div className="min-w-0">
                <h1 className="text-sm sm:text-base font-black text-slate-900 tracking-tight">
                  {quote.issuerPartnerBusinessName || quote.issuerPartnerName || 'MVL Control y Mantenimiento'}
                </h1>
                {(quote.issuerPartnerName || quote.issuerPartnerRfc) && (
                  <p className="text-[10px] text-slate-700 font-bold">
                    {quote.issuerPartnerName ? `Emisor: ${quote.issuerPartnerName}` : ''}
                    {quote.issuerPartnerRfc ? ` | RFC: ${quote.issuerPartnerRfc}` : ''}
                  </p>
                )}
                {quote.issuerPartnerAddress && (
                  <p className="text-[10px] text-slate-500">{quote.issuerPartnerAddress}</p>
                )}
                {quote.issuerPartnerPhone && (
                  <p className="text-[10px] text-slate-500">Tel: {quote.issuerPartnerPhone}</p>
                )}
              </div>
            </div>

            <div className="text-left sm:text-right bg-sky-50 p-3 rounded-xl border border-sky-100 shrink-0 min-w-[185px]">
              <span className="text-[10px] font-extrabold text-[#0196C1] uppercase block">COTIZACIÓN OFICIAL</span>
              <span className="text-sm font-black text-slate-900">{quote.folNum}</span>
              <p className="text-[10px] text-slate-500 font-bold mt-1">Fecha: {quote.date || '—'}</p>
              {quote.validUntil && (
                <p className="text-[10px] text-slate-500">Vigencia: {quote.validUntil}</p>
              )}
              {isAuthorized && formatQuoteAuthorizationDateTime(quote.authorizedAt) && (
                <p className="text-[10px] text-emerald-700 font-extrabold mt-1 flex items-center sm:justify-end gap-1">
                  <Clock className="w-3 h-3 shrink-0" />
                  <span>Autorizada: {formatQuoteAuthorizationDateTime(quote.authorizedAt)}</span>
                </p>
              )}
              {isAuthorized && quote.authorizedBy && (
                <p className="text-[9px] text-emerald-600 font-bold">
                  Por: {quote.authorizedBy}
                </p>
              )}
            </div>
          </div>

          {/* Client, Plant, Contact & Delivery Details */}
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <span className="text-[9px] font-extrabold text-slate-400 uppercase block">Cliente / Razón Social</span>
                <span className="text-xs font-bold text-slate-900 block">{quote.clientName || '—'}</span>
                {quote.clientRfc && (
                  <span className="text-[10px] font-mono text-slate-500 font-bold block">RFC: {quote.clientRfc}</span>
                )}
              </div>
              <div>
                <span className="text-[9px] font-extrabold text-slate-400 uppercase block">Planta / Sucursal</span>
                <span className="text-xs font-bold text-slate-800 block">{quote.plantName || '—'}</span>
              </div>
              <div>
                <span className="text-[9px] font-extrabold text-slate-400 uppercase block">Moneda / Servicio</span>
                <span className="text-xs font-bold text-[#0196C1] block">
                  {currency}
                  {quote.serviceHours ? ` • ${quote.serviceHours} hrs` : quote.serviceTypeCategory ? ` • ${quote.serviceTypeCategory}` : ''}
                </span>
              </div>
              <div>
                <span className="text-[9px] font-extrabold text-slate-400 uppercase block">Tiempo de Entrega</span>
                <span className="text-xs font-bold text-emerald-700 block">{quote.deliveryLeadTime || '—'}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-200/80 text-[11px]">
              <div>
                <span className="text-[9px] font-extrabold text-slate-400 uppercase block">Dirección Fiscal / Planta</span>
                <span className="font-medium text-slate-700 block">
                  {quote.clientAddress || quote.plantAddress || '—'}
                </span>
              </div>
              <div>
                <span className="text-[9px] font-extrabold text-slate-400 uppercase block">Contacto / Comunicación</span>
                <span className="font-medium text-slate-700 block">
                  {quote.contactName
                    ? `${quote.contactName}${quote.contactRole ? ` (${quote.contactRole})` : ''}`
                    : '—'}
                </span>
                {(quote.contactEmail || quote.clientEmail) && (
                  <span className="text-[10px] text-[#0196C1] block">{quote.contactEmail || quote.clientEmail}</span>
                )}
                {quote.whatsapp && (
                  <span className="text-[10px] text-slate-500 block">Tel/WhatsApp: {quote.whatsapp}</span>
                )}
              </div>
              <div>
                <span className="text-[9px] font-extrabold text-slate-400 uppercase block">Asesor Responsable</span>
                <span className="font-bold text-slate-800 block">{quote.agentName || '—'}</span>
                {quote.crmGiro && (
                  <span className="text-[10px] text-slate-500 block">Giro: {quote.crmGiro}</span>
                )}
              </div>
            </div>
          </div>

          {/* Technical Equipment Details (only if user filled any) */}
          {hasEquipmentDetails && quote.equipmentDetails && (() => {
            const stripEmbeddedSerial = (raw: string): { clean: string; extracted: string } => {
              let text = (raw || '').trim();
              let extracted = '';
              const patterns = [
                /\(\s*(?:serie|no\.?\s*de\s*serie|s\/n|sn)\s*[:#-]?\s*([^)]+)\)/i,
                /\|\s*(?:serie|no\.?\s*de\s*serie|s\/n|sn)\s*[:#-]?\s*([^|]+)$/i,
                /(?:^|\s)(?:serie|s\/n|sn)\s*[:#-]?\s*([a-z0-9\-_/]+)$/i
              ];
              for (const regex of patterns) {
                const match = text.match(regex);
                if (match) {
                  if (!extracted && match[1]) extracted = match[1].trim();
                  text = text.replace(regex, ' ').replace(/\s+/g, ' ').trim();
                }
              }
              return { clean: text, extracted };
            };
            const dedupeHalf = (str: string): string => {
              const words = str.trim().split(/\s+/).filter(Boolean);
              if (words.length >= 2 && words.length % 2 === 0) {
                const half = words.length / 2;
                const first = words.slice(0, half).join(' ');
                const second = words.slice(half).join(' ');
                if (first.toLowerCase() === second.toLowerCase()) return first;
              }
              return str.trim();
            };

            const bParsed = stripEmbeddedSerial(quote.equipmentDetails.brand || '');
            const mParsed = stripEmbeddedSerial(quote.equipmentDetails.model || '');
            const cleanSerial = (quote.equipmentDetails.serialNumber || bParsed.extracted || mParsed.extracted || '').trim();
            const b = dedupeHalf(bParsed.clean);
            const m = dedupeHalf(mParsed.clean);
            let cleanName = '';
            if (!b) cleanName = m;
            else if (!m) cleanName = b;
            else if (b.toLowerCase() === m.toLowerCase() || m.toLowerCase().startsWith(b.toLowerCase())) cleanName = m;
            else if (b.toLowerCase().startsWith(m.toLowerCase())) cleanName = b;
            else cleanName = `${b} ${m}`;

            return (
              <div className="p-3.5 bg-slate-50/70 rounded-xl border border-slate-200 text-xs grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <span className="text-[9px] font-extrabold text-slate-400 uppercase block">Equipo / Marca y Modelo</span>
                  <span className="font-bold text-slate-800">
                    {cleanName || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-[9px] font-extrabold text-slate-400 uppercase block">No. de Serie</span>
                  <span className="font-mono font-black text-[#0196C1]">
                    {cleanSerial || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-[9px] font-extrabold text-slate-400 uppercase block">Capacidad / Voltaje</span>
                  <span className="font-bold text-slate-800">
                    {[quote.equipmentDetails.capacity, quote.equipmentDetails.voltage].filter(Boolean).join(' • ') || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-[9px] font-extrabold text-slate-400 uppercase block">Tipo de Equipo</span>
                  <span className="font-bold text-slate-800">{quote.equipmentDetails.equipmentType || '—'}</span>
                </div>
              </div>
            );
          })()}

          {/* Attachments if present */}
          {(quote.equipmentPlatePhotoUrl || quote.equipmentManualPdfUrl) && onInspectAttachment && (
            <div className="flex flex-wrap items-center gap-2 p-2.5 bg-sky-50/50 rounded-xl border border-sky-100 text-xs">
              <span className="text-[10px] font-black text-slate-600 uppercase flex items-center gap-1">
                <FileCheck className="w-3.5 h-3.5 text-[#0196C1]" /> Anexos Técnicos:
              </span>
              {quote.equipmentPlatePhotoUrl && (
                <button
                  type="button"
                  onClick={() =>
                    onInspectAttachment({
                      type: 'plate',
                      equipmentName: quote.concept,
                      equipmentBrand: quote.equipmentDetails?.brand,
                      equipmentModel: quote.equipmentDetails?.model,
                      equipmentSerial: quote.equipmentDetails?.serialNumber,
                      imageUrl: quote.equipmentPlatePhotoUrl
                    })
                  }
                  className="px-2.5 py-1 bg-white hover:bg-sky-50 border border-slate-200 text-slate-800 rounded-md text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Camera className="w-3 h-3 text-[#0196C1]" /> Ver Placa de Datos
                </button>
              )}
              {quote.equipmentManualPdfUrl && (
                <button
                  type="button"
                  onClick={() =>
                    onInspectAttachment({
                      type: 'manual',
                      equipmentName: quote.concept,
                      equipmentBrand: quote.equipmentDetails?.brand,
                      equipmentModel: quote.equipmentDetails?.model,
                      equipmentSerial: quote.equipmentDetails?.serialNumber,
                      manualUrl: quote.equipmentManualPdfUrl
                    })
                  }
                  className="px-2.5 py-1 bg-white hover:bg-purple-50 border border-slate-200 text-slate-800 rounded-md text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <FileDown className="w-3 h-3 text-purple-600" /> Consultar Manual PDF
                </button>
              )}
            </div>
          )}

          {/* Offer Concept */}
          <div className="bg-[#0196C1]/10 p-4 rounded-xl border border-[#0196C1]/30 text-center space-y-1">
            <span className="text-[10px] font-extrabold text-slate-500 uppercase block">
              Propuesta Técnica y Económica
            </span>
            <h2 className="text-sm font-black text-[#0196C1] uppercase">
              {quote.concept || 'Sin concepto capturado'}
            </h2>
            {quote.materialDescription && (
              <p className="text-[11px] text-slate-600 pt-1">{quote.materialDescription}</p>
            )}
          </div>

          {/* Complete Items Table(s) */}
          {hasSeparateSupplyTables ? (
            <div className="space-y-4">
              {supplyEqItems.length > 0 && renderItemsTable(supplyEqItems, 'Partidas de Equipos y Suministro')}
              {supplyElecItems.length > 0 && renderItemsTable(supplyElecItems, 'Partidas Eléctricas e Instalación')}
            </div>
          ) : (
            renderItemsTable(primaryItems, 'Desglose Completo de Partidas, Refacciones y Servicios')
          )}

          {/* Totals Box */}
          {(() => {
            const discAmt =
              Number(quote.discountAmount) ||
              (quote.discountRequested && quote.discountRequested > 0
                ? Number((((quote.subtotal || 0) / Math.max(0.01, 1 - quote.discountRequested / 100)) * (quote.discountRequested / 100)).toFixed(2))
                : 0);
            const hasDiscount = discAmt > 0;
            const grossSubtotal = hasDiscount ? Number(((quote.subtotal || 0) + discAmt).toFixed(2)) : (quote.subtotal || 0);
            const discountLabel =
              quote.discountType === 'amount' || !quote.discountRequested
                ? 'Descuento Aplicado:'
                : `Descuento Comercial (${quote.discountRequested}%):`;

            return (
              <div className="flex justify-end">
                <div className="w-full sm:w-80 bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-1.5 text-xs">
                  {hasDiscount && (
                    <>
                      <div className="flex justify-between text-slate-600">
                        <span>Subtotal Partidas:</span>
                        <span className="font-bold">
                          ${grossSubtotal.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currency}
                        </span>
                      </div>
                      <div className="flex justify-between text-emerald-700 font-bold">
                        <span>{discountLabel}</span>
                        <span>
                          -${discAmt.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currency}
                        </span>
                      </div>
                    </>
                  )}
                  <div className="flex justify-between text-slate-600">
                    <span>{hasDiscount ? 'Subtotal Neto:' : 'Subtotal:'}</span>
                    <span className="font-bold">
                      ${(quote.subtotal || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currency}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>IVA (16%):</span>
                    <span className="font-bold">
                      ${(quote.tax || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currency}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-900 font-black text-sm pt-2 border-t border-slate-200">
                    <span>TOTAL:</span>
                    <span className="text-[#0196C1]">
                      ${(quote.total || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {currency}
                    </span>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Scope Notes */}
          {quote.scopeNotes && quote.scopeNotes.trim() !== '' && (
            <div className="space-y-1.5 bg-sky-50/70 p-4 rounded-xl border border-sky-200 text-[11px] text-slate-700 leading-relaxed">
              <h4 className="font-black text-[#0196C1] uppercase text-[10px] border-b border-sky-200 pb-1">
                Alcances y Observaciones del Proyecto
              </h4>
              <div className="whitespace-pre-line font-medium">{quote.scopeNotes}</div>
            </div>
          )}

          {/* Commercial Conditions */}
          {quote.commercialConditions && quote.commercialConditions.trim() !== '' && (
            <div className="space-y-1.5 bg-slate-50/80 p-4 rounded-xl border border-slate-200 text-[11px] text-slate-600 leading-relaxed">
              <h4 className="font-black text-slate-800 uppercase text-[10px] border-b border-slate-200 pb-1">
                Condiciones Comerciales de Venta y Pago
              </h4>
              <div className="whitespace-pre-line font-medium text-slate-700">{quote.commercialConditions}</div>
            </div>
          )}

          {/* Corporate Signature Block */}
          <div className="pt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-6 items-start">
            <div className="text-left space-y-1 text-[11px] text-slate-700 bg-slate-50/70 p-4 rounded-xl border border-slate-200">
              <img
                src="/mvl.png"
                alt="Logo MVL"
                onError={e => {
                  const img = e.currentTarget;
                  if (!img.src.includes('appdesignproyectos.com')) {
                    img.src = 'https://appdesignproyectos.com/mvl.png';
                  } else {
                    img.style.display = 'none';
                  }
                }}
                className="h-10 w-auto object-contain mb-1.5"
              />
              <p className="text-xs font-bold text-slate-900 leading-tight">
                {sig?.name || quote.agentName || 'Asesor Comercial MVL'}
              </p>
              {sig?.department && (
                <p className="text-[11px] font-bold italic text-slate-800 leading-tight">{sig.department}</p>
              )}
              {sig?.branch && <p className="text-[10px] text-slate-700 leading-tight">{sig.branch}</p>}
              {sig?.address && (
                <p className="text-[10px] text-slate-700 leading-snug">
                  <span className="font-bold italic">Dirección: </span>
                  {sig.address}
                </p>
              )}
              {(sig?.mobile || sig?.email) && (
                <p className="text-[10px] text-slate-700 leading-snug">
                  {sig?.mobile && (
                    <>
                      <span className="font-bold italic">Móvil: </span>
                      {sig.mobile}{' '}
                    </>
                  )}
                  {sig?.email && (
                    <>
                      <span className="font-bold italic">email: </span>
                      <span className="text-[#0196C1]">{sig.email}</span>
                    </>
                  )}
                </p>
              )}
              {sig?.web && (
                <p className="text-[10px] text-slate-700">
                  <span className="font-bold italic">Página Web: </span>
                  <span className="text-[#0196C1]">{sig.web}</span>
                </p>
              )}
              <div className="pt-1 space-y-1">
                <p className="text-[10px] text-slate-700">Síguenos en Facebook</p>
                {!fbFailed ? (
                  <img
                    src={FACEBOOK_LOGO_URL}
                    alt="Facebook MVL"
                    onError={e => {
                      const img = e.currentTarget;
                      if (img.src !== FACEBOOK_LOGO_FALLBACK_URL) {
                        img.src = FACEBOOK_LOGO_FALLBACK_URL;
                      } else {
                        setFbFailed(true);
                      }
                    }}
                    className="w-7 h-7 object-contain rounded-xs"
                  />
                ) : (
                  <div className="w-7 h-7 rounded-sm bg-[#1877F2] text-white flex items-center justify-center font-black text-base leading-none">
                    f
                  </div>
                )}
                <p className="text-[10px] font-medium text-[#0196C1]">
                  {sig?.facebook || '@MVLCONTROL'}
                </p>
              </div>
            </div>

            <div className="flex flex-col items-center justify-center space-y-1 pt-6">
              <div className="h-16 flex items-end justify-center border-b border-slate-300 pb-1 px-8 min-w-[200px]">
                <span className="text-slate-300 text-xs italic">Sello y Firma del Cliente</span>
              </div>
              <p className="text-xs font-bold text-slate-800 mt-1">
                {quote.contactName || quote.clientName || 'Cliente'}
              </p>
              <p className="text-[10px] text-slate-500 font-medium">
                {quote.contactRole || 'Aceptación y Visto Bueno del Cliente'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
