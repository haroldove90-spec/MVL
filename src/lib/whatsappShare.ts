/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Client, Quote } from '../types';
import { loadFromStorage } from '../mockData';

function normalizeName(v?: string): string {
  return (v || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatWhatsAppDigits(raw?: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `52${digits}`;
  return digits;
}

export function resolveClientWhatsApp(
  quote: Pick<Quote, 'clientId' | 'clientName' | 'contactName' | 'whatsapp' | 'clientWhatsapp'>,
  clientsList?: Client[]
): { raw: string; cleanDigits: string; display: string } {
  const candidates: Array<string | undefined> = [
    quote.whatsapp,
    quote.clientWhatsapp
  ];

  const directory =
    clientsList && clientsList.length > 0
      ? clientsList
      : loadFromStorage<Client[]>('mvl_clients', []);

  const targetName = normalizeName(quote.clientName);
  const matchedClient =
    (quote.clientId
      ? directory.find(c => c.id === quote.clientId)
      : undefined) ||
    (targetName
      ? directory.find(
          c =>
            normalizeName(c.name) === targetName ||
            normalizeName(c.companyName) === targetName ||
            (normalizeName(c.name) && targetName.includes(normalizeName(c.name))) ||
            (normalizeName(c.name) && normalizeName(c.name).includes(targetName))
        )
      : undefined);

  if (matchedClient) {
    // 1. Direct client WhatsApp
    candidates.push(matchedClient.whatsapp);
    // 2. Contact matching quote.contactName
    if (quote.contactName && Array.isArray(matchedClient.contacts)) {
      const cTarget = normalizeName(quote.contactName);
      const matchedContact = matchedClient.contacts.find(ct => normalizeName(ct.name) === cTarget);
      if (matchedContact?.phone) candidates.push(matchedContact.phone);
    }
    // 3. Main contact or first contact phone
    if (Array.isArray(matchedClient.contacts)) {
      const mainContact = matchedClient.contacts.find(ct => ct.isMainContact) || matchedClient.contacts[0];
      if (mainContact?.phone) candidates.push(mainContact.phone);
    }
    // 4. General client phone
    candidates.push(matchedClient.phone);
  }

  for (const cand of candidates) {
    const cleanDigits = formatWhatsAppDigits(cand);
    if (cleanDigits.length >= 10) {
      return {
        raw: (cand || '').trim(),
        cleanDigits,
        display: (cand || cleanDigits).trim()
      };
    }
  }

  return { raw: '', cleanDigits: '', display: '' };
}

export function buildQuoteWhatsAppUrl(
  quote: Quote,
  clientsList?: Client[],
  fallbackAgentName?: string
): { url: string; phoneDisplay: string; hasClientPhone: boolean } {
  const resolved = resolveClientWhatsApp(quote, clientsList);
  const msg =
    `*MVL CONTROL INDUSTRIAL - COTIZACIÓN OFICIAL*\n\n` +
    `Estimado cliente: *${quote.clientName}*\n` +
    `Folio: *${quote.folNum}*\n` +
    (quote.concept ? `Concepto: *${quote.concept}*\n` : '') +
    `Total: *$${(quote.total || 0).toLocaleString('es-MX', { minimumFractionDigits: 2 })} ${quote.currency || 'MXN'}* (IVA Incluido)\n` +
    (quote.deliveryLeadTime ? `Tiempo de Entrega: *${quote.deliveryLeadTime}*\n` : '') +
    `Asesor Responsable: *${quote.agentName || fallbackAgentName || 'Asesor Comercial MVL'}*\n` +
    (quote.issuerPartnerBusinessName ? `Socio Emisor: *${quote.issuerPartnerBusinessName}*\n` : '') +
    `\n📎 *Se adjunta documento oficial en PDF con desglose técnico y condiciones comerciales.*\n\n` +
    `_MVL Maquinaria & Control Industrial - Calidad y Servicio Garantizado_`;

  const url = resolved.cleanDigits
    ? `https://wa.me/${resolved.cleanDigits}?text=${encodeURIComponent(msg)}`
    : `https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`;

  return {
    url,
    phoneDisplay: resolved.display,
    hasClientPhone: Boolean(resolved.cleanDigits)
  };
}
