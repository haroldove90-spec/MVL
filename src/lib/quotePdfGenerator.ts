/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Quote } from '../types';
import { getCurrentUser } from './authService';
import { FACEBOOK_LOGO_URL, FACEBOOK_LOGO_FALLBACK_URL } from './supabase';
import { loadLocalUserSignature, getDefaultCorporateSignature, CorporateSignatureRecord } from './dataSyncService';

let cachedLogoBase64: string | null = null;
let cachedFacebookLogoBase64: string | null = null;

async function fetchImageAsDataUrl(urls: string[]): Promise<string | null> {
  for (const url of urls) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3000);
      const res = await fetch(url, { signal: controller.signal, mode: 'cors' });
      clearTimeout(timeoutId);
      if (!res.ok) continue;
      const blob = await res.blob();
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
      if (base64 && base64.startsWith('data:image')) {
        return base64;
      }
    } catch {
      // try next candidate
    }
  }
  return null;
}

// Helper to fetch and convert /mvl.png to base64
async function getLogoBase64(): Promise<string | null> {
  if (cachedLogoBase64) return cachedLogoBase64;
  const result = await fetchImageAsDataUrl(['/mvl.png', 'https://appdesignproyectos.com/mvl.png']);
  if (result) cachedLogoBase64 = result;
  return result;
}

// Helper to fetch Facebook logo from Supabase Storage bucket `face/facebook.png`
async function getFacebookLogoBase64(): Promise<string | null> {
  if (cachedFacebookLogoBase64) return cachedFacebookLogoBase64;
  const result = await fetchImageAsDataUrl([FACEBOOK_LOGO_URL, FACEBOOK_LOGO_FALLBACK_URL]);
  if (result) cachedFacebookLogoBase64 = result;
  return result;
}

function getImageFormat(dataUrl: string): 'PNG' | 'JPEG' {
  if (dataUrl.startsWith('data:image/jpeg') || dataUrl.startsWith('data:image/jpg')) {
    return 'JPEG';
  }
  return 'PNG';
}

function drawFacebookFallbackIcon(doc: jsPDF, x: number, y: number, size: number) {
  doc.setFillColor(24, 119, 242); // Facebook Blue #1877F2
  doc.roundedRect(x, y, size, size, 1.4, 1.4, 'F');
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(size * 2.1);
  doc.setTextColor(255, 255, 255);
  doc.text('f', x + size * 0.54, y + size * 0.84, { align: 'center' });
}

function resolveQuoteSignature(quote: Quote): CorporateSignatureRecord {
  if (quote.corporateSignature && typeof quote.corporateSignature === 'object' && quote.corporateSignature.name) {
    return {
      name: quote.corporateSignature.name,
      department: quote.corporateSignature.department || '',
      branch: quote.corporateSignature.branch || 'Sucursal León, Gto',
      address: quote.corporateSignature.address || 'Calle Jose Perez Marañon 118 col. San Jose del Consuelo II CP 37217',
      mobile: quote.corporateSignature.mobile || '',
      email: quote.corporateSignature.email || '',
      phone: quote.corporateSignature.phone || '',
      web: quote.corporateSignature.web || 'www.mvl.solutions',
      facebook: quote.corporateSignature.facebook || '@MVLCONTROL'
    };
  }

  const loggedUser = getCurrentUser();
  const usernameKey = loggedUser?.username || loggedUser?.email || 'default_user';
  const savedForLogged = loadLocalUserSignature(usernameKey, loggedUser);

  // If the quote has no explicit agentName or belongs to the current logged-in user, use their saved signature
  const quoteAgentLower = (quote.agentName || '').trim().toLowerCase();
  const loggedNameLower = (loggedUser?.name || '').trim().toLowerCase();
  if (!quoteAgentLower || !loggedNameLower || quoteAgentLower === loggedNameLower) {
    return savedForLogged;
  }

  // Otherwise build clean MVL defaults for the quote's advisor (never leaking another user's private info)
  return getDefaultCorporateSignature({ name: quote.agentName });
}

/**
 * Generates an official MVL Sales Quote in PDF format using jsPDF & autoTable.
 * Returns the jsPDF instance and sanitized filename.
 */
export async function buildQuotePdf(quote: Quote): Promise<{ doc: jsPDF; fileName: string }> {
  // Letter size in mm: width 215.9, height 279.4
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'letter'
  });

  const pageWidth = 215.9;
  const pageHeight = 279.4;
  const margin = 13;
  const contentWidth = pageWidth - margin * 2; // 189.9 mm

  // Corporate Top Bar (#0196C1)
  doc.setFillColor(1, 150, 193);
  doc.rect(0, 0, pageWidth, 4, 'F');

  // Load MVL logo and Facebook logo in parallel
  const [logoData, fbLogoData] = await Promise.all([
    getLogoBase64(),
    getFacebookLogoBase64()
  ]);

  let headerTextX = margin;
  if (logoData) {
    try {
      doc.addImage(logoData, getImageFormat(logoData), margin, 7.5, 31, 13.5);
      headerTextX = margin + 33;
    } catch {
      headerTextX = margin;
    }
  }

  // Right Box: Folio & Date Badge (Defined early to calculate clear separation)
  const badgeW = 52;
  const badgeX = pageWidth - margin - badgeW;
  const badgeY = 7.5;
  const badgeH = 21.5;

  // Maximum width for issuer text to guarantee at least 10 mm of clear spacing before the badge
  const maxIssuerWidth = badgeX - headerTextX - 10;

  // Issuer Info Clean (Dynamic or Default MVL, preventing overlap)
  const issuerCompName = quote.issuerPartnerBusinessName || quote.issuerPartnerName || 'MVL MAQUINARIA Y SERVICIOS INDUSTRIALES S.A. DE C.V.';
  const issuerRfc = quote.issuerPartnerRfc ? `RFC: ${quote.issuerPartnerRfc}` : '';
  const issuerAddr = quote.issuerPartnerAddress || 'José Pérez Marañón #118 B, San José del Consuelo II, León, Gto.';
  const issuerPhone = quote.issuerPartnerPhone ? `Tel: ${quote.issuerPartnerPhone}` : 'Tel: (477) 710-9900  |  Correo: contacto@mvlmaquinaria.com';

  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42); // slate-900
  const titleLines = doc.splitTextToSize(issuerCompName, maxIssuerWidth);
  doc.text(titleLines, headerTextX, 11);

  const nextY = 11 + (titleLines.length * 3.8) + 1.5;
  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(71, 85, 105); // slate-700
  if (issuerRfc) {
    doc.text(issuerRfc, headerTextX, nextY);
    doc.text(issuerAddr, headerTextX, nextY + 4);
    doc.text(issuerPhone, headerTextX, nextY + 8);
  } else {
    doc.text(issuerAddr, headerTextX, nextY);
    doc.text(issuerPhone, headerTextX, nextY + 4);
  }

  // Draw Right Box: Folio & Date Badge
  doc.setFillColor(240, 249, 255); // sky-50
  doc.setDrawColor(1, 150, 193); // #0196C1
  doc.setLineWidth(0.3);
  doc.roundedRect(badgeX, badgeY, badgeW, badgeH, 2, 2, 'FD');

  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(1, 150, 193);
  doc.text('COTIZACIÓN INSTITUCIONAL', badgeX + badgeW / 2, badgeY + 4.5, { align: 'center' });

  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(quote.folNum, badgeX + badgeW / 2, badgeY + 10.5, { align: 'center' });

  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(71, 85, 105);
  doc.text(`León, Gto. a ${quote.date || new Date().toISOString().split('T')[0]}`, badgeX + badgeW / 2, badgeY + 15, { align: 'center' });

  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(16, 185, 129); // emerald-600
  doc.text('Vigencia: 30 Días Naturales', badgeX + badgeW / 2, badgeY + 19, { align: 'center' });

  // Divider Line
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.2);
  doc.line(margin, 31, pageWidth - margin, 31);

  // Client & Service Details Box (dynamically expands if address/email/phone are present)
  const resolvedClientAddr = (quote.clientAddress || quote.plantAddress || '').trim();
  const resolvedClientEmail = (quote.contactEmail || quote.clientEmail || '').trim();
  const resolvedClientPhone = (quote.clientPhone || '').trim();
  const resolvedClientWa = (quote.whatsapp || quote.clientWhatsapp || '').trim();
  const combinedPhoneWa =
    resolvedClientPhone && resolvedClientWa && resolvedClientPhone !== resolvedClientWa
      ? `Tel: ${resolvedClientPhone} / WA: ${resolvedClientWa}`
      : resolvedClientPhone || resolvedClientWa;
  const hasExtraClientContactRow = Boolean(resolvedClientAddr || resolvedClientEmail || combinedPhoneWa);

  const clientBoxY = 33;
  const clientBoxH = hasExtraClientContactRow ? 33 : 25;
  doc.setFillColor(248, 250, 252); // slate-50
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.2);
  doc.roundedRect(margin, clientBoxY, contentWidth, clientBoxH, 1.5, 1.5, 'FD');

  // Column 1: Client details
  const col1X = margin + 3;
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(148, 163, 184); // slate-400
  doc.text('CLIENTE / RAZÓN SOCIAL:', col1X, clientBoxY + 4.5);

  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  const clientNameText = doc.splitTextToSize(quote.clientName, 62);
  doc.text(clientNameText, col1X, clientBoxY + 8.5);

  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(148, 163, 184);
  doc.text('RFC DEL CLIENTE:', col1X, clientBoxY + 16);

  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(51, 65, 85);
  doc.text(quote.clientRfc || 'XAXX010101000', col1X, clientBoxY + 20);

  // Column 2: Plant & Contact
  const col2X = margin + 68;
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(148, 163, 184);
  doc.text('PLANTA / SUCURSAL:', col2X, clientBoxY + 4.5);

  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(15, 23, 42);
  const plantText = doc.splitTextToSize(quote.plantName || 'Planta Principal', 58);
  doc.text(plantText, col2X, clientBoxY + 8.5);

  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(148, 163, 184);
  doc.text('ATENCIÓN / CONTACTO:', col2X, clientBoxY + 16);

  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(51, 65, 85);
  const contactText = quote.contactName
    ? `${quote.contactName} ${quote.contactRole ? `(${quote.contactRole})` : ''}`
    : (resolvedClientPhone ? `Tel: ${resolvedClientPhone}` : 'Gerencia de Mantenimiento / Planta');
  doc.text(doc.splitTextToSize(contactText, 58), col2X, clientBoxY + 20);

  // Column 3: Lead time & Agent
  const col3X = margin + 130;
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(148, 163, 184);
  doc.text('TIEMPO DE ENTREGA:', col3X, clientBoxY + 4.5);

  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(4, 120, 87); // emerald-700
  doc.text(quote.deliveryLeadTime || 'Inmediata', col3X, clientBoxY + 8.5);

  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(148, 163, 184);
  doc.text('ASESOR RESPONSABLE:', col3X, clientBoxY + 16);

  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(15, 23, 42);
  doc.text(quote.agentName || getCurrentUser()?.name || 'Asesor Comercial MVL', col3X, clientBoxY + 20);

  if (hasExtraClientContactRow) {
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.15);
    doc.line(margin + 3, clientBoxY + 23, pageWidth - margin - 3, clientBoxY + 23);

    const row3LabelY = clientBoxY + 26.8;
    const row3ValY = clientBoxY + 30.5;
    if (resolvedClientAddr) {
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(6);
      doc.setTextColor(148, 163, 184);
      doc.text('DOMICILIO:', col1X, row3LabelY);
      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(51, 65, 85);
      const addrShort = resolvedClientAddr.length > 46 ? `${resolvedClientAddr.slice(0, 44)}...` : resolvedClientAddr;
      doc.text(addrShort, col1X, row3ValY);
    }
    if (resolvedClientEmail) {
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(6);
      doc.setTextColor(148, 163, 184);
      doc.text('CORREO ELECTRÓNICO:', col2X, row3LabelY);
      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(51, 65, 85);
      doc.text(resolvedClientEmail.slice(0, 38), col2X, row3ValY);
    }
    if (combinedPhoneWa) {
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(6);
      doc.setTextColor(148, 163, 184);
      doc.text('TELÉFONO / WHATSAPP:', col3X, row3LabelY);
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(51, 65, 85);
      doc.text(combinedPhoneWa.slice(0, 38), col3X, row3ValY);
    }
  }

  let currentY = clientBoxY + clientBoxH + 2.5;

  // Equipment Box (only display fields actually captured in the quote form — no hardcoded defaults or SERVICIO: Estándar)
  if (quote.equipmentDetails) {
    const stripSerial = (raw: string): { clean: string; extracted: string } => {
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

    let serial = (quote.equipmentDetails.serialNumber || '').trim();
    const bParsed = stripSerial(quote.equipmentDetails.brand || '');
    const mParsed = stripSerial(quote.equipmentDetails.model || '');
    if (!serial) serial = bParsed.extracted || mParsed.extracted || '';

    const b = dedupeHalf(bParsed.clean);
    const m = dedupeHalf(mParsed.clean);
    let combined = '';
    if (!b) combined = m;
    else if (!m) combined = b;
    else if (b.toLowerCase() === m.toLowerCase() || m.toLowerCase().startsWith(b.toLowerCase())) combined = m;
    else if (b.toLowerCase().startsWith(m.toLowerCase())) combined = b;
    else combined = `${b} ${m}`;

    if (serial) {
      const escapedSerial = serial.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      combined = combined.replace(new RegExp(`\\s*${escapedSerial}\\s*$`, 'i'), '').trim();
    }

    const brandModel = combined.trim();
    const capacity = (quote.equipmentDetails.capacity || '').trim();
    const voltage = (quote.equipmentDetails.voltage || '').trim();

    const segments: string[] = [];
    if (brandModel) segments.push(`EQUIPO: ${brandModel}`);
    if (serial) segments.push(`SERIE: ${serial}`);
    if (capacity) segments.push(`CAPACIDAD: ${capacity}`);
    if (voltage) segments.push(`VOLTAJE: ${voltage}`);

    if (segments.length > 0) {
      const eqH = 9;
      doc.setFillColor(241, 245, 249); // slate-100
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.2);
      doc.roundedRect(margin, currentY, contentWidth, eqH, 1, 1, 'FD');

      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(30, 41, 59);
      doc.text(segments.join('    |    '), margin + 3, currentY + 5.8);

      currentY += eqH + 2.5;
    }
  }

  // Offer Concept Banner
  const bannerH = 9;
  doc.setFillColor(224, 242, 254); // sky-100
  doc.setDrawColor(1, 150, 193);
  doc.setLineWidth(0.2);
  doc.roundedRect(margin, currentY, contentWidth, bannerH, 1, 1, 'FD');

  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(1, 150, 193);
  const conceptText = `PROPUESTA TÉCNICA Y ECONÓMICA: ${quote.concept.toUpperCase()}`;
  doc.text(doc.splitTextToSize(conceptText, contentWidth - 6), margin + 3, currentY + 5.8);

  currentY += bannerH + 3;

  // Items Table
  const currencyCode = quote.currency || 'MXN';
  const currencyName = quote.currency === 'USD' ? 'Dólares Americanos (USD)' : 'Pesos Mexicanos (MXN)';

  const items = quote.itemsTable && quote.itemsTable.length > 0
    ? quote.itemsTable
    : (quote.items || []);

  const tableRows = items.map((it, idx) => [
    it.partida || idx + 1,
    it.description || 'Servicio especializado',
    it.brand || quote.equipmentDetails?.brand || 'MVL',
    `${it.quantity || 1} ${it.unit || 'pza'}`,
    it.partNumber || '-',
    `$${(it.catalogPrice || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
    `$${(it.total || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  ]);

  autoTable(doc, {
    startY: currentY,
    head: [['#', 'Descripción Técnica del Servicio / Suministro', 'Marca', 'Cant.', 'No. Parte', 'P. Unitario', `Total ${currencyCode}`]],
    body: tableRows,
    theme: 'grid',
    headStyles: {
      fillColor: [1, 150, 193], // #0196C1 corporate cyan
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.5,
      halign: 'left',
      valign: 'middle',
      cellPadding: 2
    },
    styles: {
      font: 'Helvetica',
      fontSize: 7.2,
      cellPadding: 1.8,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.15,
      valign: 'middle'
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252] // slate-50
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center', fontStyle: 'bold' },
      1: { cellWidth: 84 },
      2: { cellWidth: 20 },
      3: { cellWidth: 16, halign: 'center' },
      4: { cellWidth: 22, fontStyle: 'bold', textColor: [71, 85, 105] },
      5: { cellWidth: 20, halign: 'right' },
      6: { cellWidth: 18, halign: 'right', fontStyle: 'bold', textColor: [15, 23, 42] }
    },
    margin: { left: margin, right: margin }
  });

  const addContinuedPage = () => {
    doc.addPage();
    doc.setFillColor(1, 150, 193);
    doc.rect(0, 0, pageWidth, 3, 'F');
    return 14;
  };

  const finalY = (doc as any).lastAutoTable.finalY || currentY + 30;
  let sectionY = finalY + 4;

  // If running out of room for totals box, move to next page
  if (sectionY > 230) {
    sectionY = addContinuedPage();
  }

  // Totals Box (Right aligned)
  const totalsW = 78;
  const totalsX = pageWidth - margin - totalsW;
  const discAmount =
    Number(quote.discountAmount) ||
    (quote.discountRequested && quote.discountRequested > 0
      ? Number(((quote.subtotal / Math.max(0.01, 1 - quote.discountRequested / 100)) * (quote.discountRequested / 100)).toFixed(2))
      : 0);
  const hasDiscount = discAmount > 0;
  const grossSubtotal = hasDiscount ? Number((quote.subtotal + discAmount).toFixed(2)) : quote.subtotal;
  const totalsH = hasDiscount ? 31 : 21;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.2);
  doc.roundedRect(totalsX, sectionY, totalsW, totalsH, 1.5, 1.5, 'FD');

  let curTotalOffset = 5;
  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);

  if (hasDiscount) {
    doc.text('Subtotal Partidas:', totalsX + 4, sectionY + curTotalOffset);
    doc.setFont('Helvetica', 'bold');
    doc.text(`$${grossSubtotal.toLocaleString('es-MX', { minimumFractionDigits: 2 })} ${currencyCode}`, totalsX + totalsW - 4, sectionY + curTotalOffset, { align: 'right' });

    curTotalOffset += 5;
    doc.setFont('Helvetica', 'normal');
    doc.setTextColor(4, 120, 87);
    const discLabel =
      quote.discountType === 'amount' || !quote.discountRequested
        ? 'Descuento Aplicado:'
        : `Descuento (${quote.discountRequested}%):`;
    doc.text(discLabel, totalsX + 4, sectionY + curTotalOffset);
    doc.setFont('Helvetica', 'bold');
    doc.text(`-$${discAmount.toLocaleString('es-MX', { minimumFractionDigits: 2 })} ${currencyCode}`, totalsX + totalsW - 4, sectionY + curTotalOffset, { align: 'right' });

    curTotalOffset += 5;
    doc.setFont('Helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text('Subtotal Neto:', totalsX + 4, sectionY + curTotalOffset);
    doc.setFont('Helvetica', 'bold');
    doc.text(`$${quote.subtotal.toLocaleString('es-MX', { minimumFractionDigits: 2 })} ${currencyCode}`, totalsX + totalsW - 4, sectionY + curTotalOffset, { align: 'right' });
  } else {
    doc.text('Subtotal:', totalsX + 4, sectionY + curTotalOffset);
    doc.setFont('Helvetica', 'bold');
    doc.text(`$${quote.subtotal.toLocaleString('es-MX', { minimumFractionDigits: 2 })} ${currencyCode}`, totalsX + totalsW - 4, sectionY + curTotalOffset, { align: 'right' });
  }

  curTotalOffset += 5;
  doc.setFont('Helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text('IVA (16%):', totalsX + 4, sectionY + curTotalOffset);
  doc.setFont('Helvetica', 'bold');
  doc.text(`$${quote.tax.toLocaleString('es-MX', { minimumFractionDigits: 2 })} ${currencyCode}`, totalsX + totalsW - 4, sectionY + curTotalOffset, { align: 'right' });

  curTotalOffset += 5;
  doc.setDrawColor(226, 232, 240);
  doc.line(totalsX + 3, sectionY + curTotalOffset - 1.5, totalsX + totalsW - 3, sectionY + curTotalOffset - 1.5);

  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(1, 150, 193);
  doc.text('TOTAL:', totalsX + 4, sectionY + curTotalOffset + 1);
  doc.setFontSize(9.5);
  doc.text(`$${quote.total.toLocaleString('es-MX', { minimumFractionDigits: 2 })} ${currencyCode}`, totalsX + totalsW - 4, sectionY + curTotalOffset + 1, { align: 'right' });

  // Commercial Terms & Scope Box
  let termsY = sectionY + totalsH + 4;

  if (quote.scopeNotes && quote.scopeNotes.trim() !== '') {
    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(6.8);
    const scopeLines = doc.splitTextToSize(quote.scopeNotes.trim(), contentWidth - 6);
    const scopeH = Math.max(15, 7 + scopeLines.length * 3.4);

    if (termsY + scopeH > pageHeight - 16) {
      termsY = addContinuedPage();
    }

    doc.setFillColor(240, 249, 255); // sky-50
    doc.setDrawColor(1, 150, 193);
    doc.setLineWidth(0.2);
    doc.roundedRect(margin, termsY, contentWidth, scopeH, 1, 1, 'FD');

    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(1, 150, 193);
    doc.text('ALCANCES Y OBSERVACIONES DEL PROYECTO:', margin + 3, termsY + 4);

    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(51, 65, 85);
    doc.text(scopeLines, margin + 3, termsY + 8);

    termsY += scopeH + 3;
  }

  // Commercial Conditions Box (Always rendered, auto-paginates if needed)
  const conditionsText = quote.commercialConditions ||
    `- Tiempo de Entrega: ${quote.deliveryLeadTime || 'Inmediata'}\n` +
    `- Moneda: ${currencyName} con IVA del 16% incluido.\n` +
    `- Garantía: 3 a 6 meses en refacciones originales y mano de obra técnica certificada.\n` +
    `- Transferencias a: BBVA Bancomer | Beneficiario: Víctor Pedro Ramírez Barrios / MVL | CLABE: 012 225 01548962314 8`;

  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(6.5);
  const rawCondLines = conditionsText.split('\n').filter(l => l.trim() !== '');
  const wrappedCondLines: string[] = [];
  rawCondLines.forEach(line => {
    const cleanLine = line.replace(/•/g, '-');
    wrappedCondLines.push(...doc.splitTextToSize(cleanLine, contentWidth - 6));
  });
  const termsH = Math.max(18, 8 + wrappedCondLines.length * 3.4);

  if (termsY + termsH > pageHeight - 16) {
    termsY = addContinuedPage();
  }

  doc.setFillColor(250, 250, 250);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.2);
  doc.roundedRect(margin, termsY, contentWidth, termsH, 1, 1, 'FD');

  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(15, 23, 42);
  doc.text('CONDICIONES COMERCIALES DE VENTA Y PAGO:', margin + 3, termsY + 4);

  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(71, 85, 105);
  let lineY = termsY + 8;
  wrappedCondLines.forEach(line => {
    doc.text(line, margin + 3, lineY);
    lineY += 3.4;
  });

  // =========================================================================
  // CORPORATE SIGNATURE BLOCK (Official MVL Layout with MVL & Facebook Logos)
  // =========================================================================
  const sigData = resolveQuoteSignature(quote);
  const sigBlockHeight = 62; // Safe height for logo + details + Facebook icon + handle
  let sigY = termsY + termsH + 6;

  // Never drop the signature: if remaining page space is insufficient, move cleanly to next page
  if (sigY + sigBlockHeight > pageHeight - 12) {
    sigY = addContinuedPage() + 2;
  }

  const sigX = margin + 2;
  const sigMaxW = 112; // Clean compact corporate signature column width
  let cursorY = sigY;

  // 1. MVL System Logo at the top of the signature block
  if (logoData) {
    try {
      doc.addImage(logoData, getImageFormat(logoData), sigX + 6, cursorY, 27, 11.8);
      cursorY += 15.5;
    } catch {
      cursorY += 2;
    }
  } else {
    cursorY += 2;
  }

  // 2. Full Name (Bold, dark charcoal)
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(sigData.name || 'Asesor Comercial MVL', sigX, cursorY);
  cursorY += 4.2;

  // 3. Department (Bold Italic, dark slate)
  if (sigData.department) {
    doc.setFont('Helvetica', 'bolditalic');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    doc.text(sigData.department, sigX, cursorY);
    cursorY += 3.8;
  }

  // 4. Branch (Regular)
  if (sigData.branch) {
    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    doc.text(sigData.branch, sigX, cursorY);
    cursorY += 3.8;
  }

  // 5. Dirección: (Bold Italic label + Regular wrapped address)
  if (sigData.address) {
    const dirLabel = 'Dirección: ';
    doc.setFont('Helvetica', 'bolditalic');
    doc.setFontSize(8);
    doc.setTextColor(30, 41, 59);
    const dirLabelW = doc.getTextWidth(dirLabel);
    doc.text(dirLabel, sigX, cursorY);

    doc.setFont('Helvetica', 'normal');
    doc.setTextColor(51, 65, 85);
    const firstLineMaxW = Math.max(40, sigMaxW - dirLabelW);
    const addrWords = sigData.address.split(' ');
    let firstLine = '';
    let restStartIndex = addrWords.length;
    for (let i = 0; i < addrWords.length; i++) {
      const candidate = firstLine ? `${firstLine} ${addrWords[i]}` : addrWords[i];
      if (doc.getTextWidth(candidate) <= firstLineMaxW) {
        firstLine = candidate;
      } else {
        restStartIndex = i;
        break;
      }
    }
    doc.text(firstLine, sigX + dirLabelW, cursorY);
    cursorY += 3.7;

    if (restStartIndex < addrWords.length) {
      const remainingAddr = addrWords.slice(restStartIndex).join(' ');
      const restLines = doc.splitTextToSize(remainingAddr, sigMaxW);
      doc.text(restLines, sigX, cursorY);
      cursorY += restLines.length * 3.7;
    }
  }

  // 6. Móvil: + value + email: + blue email (+ optional Tel:)
  if (sigData.mobile || sigData.email || sigData.phone) {
    let inlineX = sigX;
    doc.setFontSize(8);

    if (sigData.mobile) {
      const movLabel = 'Móvil: ';
      doc.setFont('Helvetica', 'bolditalic');
      doc.setTextColor(30, 41, 59);
      doc.text(movLabel, inlineX, cursorY);
      inlineX += doc.getTextWidth(movLabel);

      doc.setFont('Helvetica', 'normal');
      doc.setTextColor(51, 65, 85);
      doc.text(sigData.mobile, inlineX, cursorY);
      inlineX += doc.getTextWidth(sigData.mobile) + 3.5;
    }

    if (sigData.email) {
      const emailLabel = 'email: ';
      doc.setFont('Helvetica', 'bolditalic');
      doc.setTextColor(30, 41, 59);
      const emailLabelW = doc.getTextWidth(emailLabel);
      doc.setFont('Helvetica', 'normal');
      const emailValW = doc.getTextWidth(sigData.email);

      // Wrap cleanly if label+email would overflow compact column
      if (inlineX > sigX && inlineX + emailLabelW + emailValW > sigX + sigMaxW) {
        doc.setFont('Helvetica', 'bolditalic');
        doc.setTextColor(30, 41, 59);
        doc.text(emailLabel, inlineX, cursorY);
        cursorY += 3.7;
        inlineX = sigX + 1.5;
        doc.setFont('Helvetica', 'normal');
        doc.setTextColor(1, 150, 193);
        doc.text(sigData.email, inlineX, cursorY);
        inlineX += emailValW + 3.5;
      } else {
        doc.setFont('Helvetica', 'bolditalic');
        doc.setTextColor(30, 41, 59);
        doc.text(emailLabel, inlineX, cursorY);
        inlineX += emailLabelW;
        doc.setFont('Helvetica', 'normal');
        doc.setTextColor(1, 150, 193);
        doc.text(sigData.email, inlineX, cursorY);
        inlineX += emailValW + 3.5;
      }
    }

    cursorY += 3.8;

    if (sigData.phone && sigData.phone.trim() !== '') {
      const telLabel = 'Teléfono: ';
      doc.setFont('Helvetica', 'bolditalic');
      doc.setTextColor(30, 41, 59);
      doc.text(telLabel, sigX, cursorY);
      const telW = doc.getTextWidth(telLabel);
      doc.setFont('Helvetica', 'normal');
      doc.setTextColor(51, 65, 85);
      doc.text(sigData.phone, sigX + telW, cursorY);
      cursorY += 3.7;
    }
  }

  // 7. Página Web: (Bold Italic label + MVL blue URL)
  if (sigData.web) {
    const webLabel = 'Página Web: ';
    doc.setFont('Helvetica', 'bolditalic');
    doc.setFontSize(8);
    doc.setTextColor(30, 41, 59);
    doc.text(webLabel, sigX, cursorY);
    const webLabelW = doc.getTextWidth(webLabel);

    doc.setFont('Helvetica', 'normal');
    doc.setTextColor(1, 150, 193);
    doc.text(sigData.web, sigX + webLabelW, cursorY);
    cursorY += 3.9;
  }

  // 8. Síguenos en Facebook
  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text('Síguenos en Facebook', sigX, cursorY);
  cursorY += 1.6;

  // 9. Facebook Square Logo (from Supabase bucket `face/facebook.png` with clean vector fallback)
  const fbSize = 9;
  if (fbLogoData) {
    try {
      doc.addImage(fbLogoData, getImageFormat(fbLogoData), sigX + 4, cursorY, fbSize, fbSize);
    } catch {
      drawFacebookFallbackIcon(doc, sigX + 4, cursorY, fbSize);
    }
  } else {
    drawFacebookFallbackIcon(doc, sigX + 4, cursorY, fbSize);
  }
  cursorY += fbSize + 3.6;

  // 10. Facebook Handle (@MVLCONTROL)
  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(1, 150, 193);
  doc.text(sigData.facebook || '@MVLCONTROL', sigX + 1, cursorY);

  // Page Numbers and Corporate Footer on all pages
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      'MVL Control y Mantenimiento Industrial  •  Calidad y Servicio Garantizado  •  www.mvlmaquinaria.com  •  www.mvl.solutions',
      margin,
      pageHeight - 6
    );
    doc.text(`Página ${i} de ${totalPages}`, pageWidth - margin, pageHeight - 6, { align: 'right' });
  }

  // Sanitize filename
  const sanitizedConcept = (quote.concept || 'Cotizacion')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 40);
  const fileName = `${quote.folNum}_${sanitizedConcept}.pdf`;

  return { doc, fileName };
}

/**
 * Downloads the official MVL Quote PDF directly to disk with 1-click.
 */
export async function downloadQuoteAsPdf(quote: Quote): Promise<void> {
  const { doc, fileName } = await buildQuotePdf(quote);
  doc.save(fileName);
}

/**
 * Generates an in-memory PDF Blob and File instance, ideal for Web Share API file attachments.
 */
export async function generateQuotePdfBlob(quote: Quote): Promise<{ blob: Blob; fileName: string; file: File }> {
  const { doc, fileName } = await buildQuotePdf(quote);
  const blob = doc.output('blob');
  const file = new File([blob], fileName, { type: 'application/pdf' });
  return { blob, fileName, file };
}

/**
 * Generates base64 string for direct server-side email dispatch with attachments.
 */
export async function generateQuotePdfBase64(quote: Quote): Promise<{ base64: string; fileName: string }> {
  const { doc, fileName } = await buildQuotePdf(quote);
  const dataUri = doc.output('datauristring');
  const base64 = dataUri.split(',')[1] || '';
  return { base64, fileName };
}
