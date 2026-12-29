/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { Client, Equipment, InventoryItem, Quote, QuoteItem, Staff, WorkOrder, IssuerPartner, CustomerKitItem, UserAccount } from '../types';
import { INITIAL_ISSUER_PARTNERS, INITIAL_CUSTOMER_KITS, loadFromStorage, saveToStorage, getDeletedRecordIds } from '../mockData';
import {
  persistClientToSupabase,
  persistEquipmentToSupabase,
  persistInventoryItemToSupabase,
  persistQuoteToSupabase,
  persistQuoteIIToSupabase,
  fetchQuotesFromSupabase,
  getNextUniqueQuoteFolio,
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
  fetchIssuerPartnersFromSupabase,
  persistIssuerPartnerToSupabase,
  deleteIssuerPartnerFromSupabase
} from '../lib/dataSyncService';
import { FACEBOOK_LOGO_URL, FACEBOOK_LOGO_FALLBACK_URL } from '../lib/supabase';
import { getCurrentUser, normalizeUserRole } from './../lib/authService';
import { addNotification } from '../lib/notificationStore';
import { playBeepSound } from '../lib/notificationService';
import jsPDF from 'jspdf';
import { downloadQuoteAsPdf } from '../lib/quotePdfGenerator';
import { buildQuoteWhatsAppUrl } from '../lib/whatsappShare';
import { TechnicalDocViewerModal, TechnicalDocViewerModalProps } from './TechnicalDocViewerModal';
import { SendQuoteEmailModal } from './SendQuoteEmailModal';
import { DigitalSignaturePad, CorporateSignatureData } from './DigitalSignaturePad';
import { SmartCombobox, SmartComboboxOption } from './SmartCombobox';
import { QuoteFullDetailModal, isQuoteAuthorizedStatus, formatQuoteAuthorizationDateTime } from './QuoteFullDetailModal';
import { 
  FileText, Plus, UserPlus, Send, CheckCircle2, Clock, XCircle, 
  AlertTriangle, Phone, Mail, MessageSquare, Building2, Upload, 
  FileCheck, Shield, DollarSign, Wrench, ChevronRight, Eye, EyeOff, Printer, X, Sparkles,
  Copy, Search, Filter, ArrowUpRight, Check, RefreshCw, Cpu, Zap, ShoppingCart,
  Camera, FileDown, Layers, Award, BookmarkPlus, FolderCheck, Hash, Edit3, Trash2,
  SlidersHorizontal, AlertCircle, HelpCircle, PackageCheck, CheckCheck, Edit, ShieldCheck, Activity,
  Share2, Download, Settings, Box, Users, Lock
} from 'lucide-react';

interface SalesQuoteModuleProps {
  clients: Client[];
  setClients: React.Dispatch<React.SetStateAction<Client[]>>;
  equipment: Equipment[];
  setEquipment?: React.Dispatch<React.SetStateAction<Equipment[]>>;
  inventory: InventoryItem[];
  setInventory?: React.Dispatch<React.SetStateAction<InventoryItem[]>>;
  staff: Staff[];
  workOrders?: WorkOrder[];
  setWorkOrders?: React.Dispatch<React.SetStateAction<WorkOrder[]>>;
  mode?: 'form_only' | 'list_only' | 'full';
  currentUser?: UserAccount | null;
  activeRole?: string;
}

interface QuickTemplate {
  id: string;
  name: string;
  category: 'standard' | 'poliza' | 'suministro_instalacion' | 'personalizado';
  concept: string;
  brand?: string;
  model?: string;
  items: QuoteItem[];
}

export const getCompressorKitItems = (hours: '2k' | '4k' | '6k' | '8k' | '16k' | '24k', brand: string = 'Kaeser', model: string = 'BSD 50'): QuoteItem[] => {
  const b = brand.trim() || 'Kaeser';
  switch (hours) {
    case '2k':
      return [
        { partida: 1, description: `Filtro de Aire OEM ${b}`, brand: b, quantity: 1, unit: 'pza', partNumber: '6.2012.0', catalogPrice: 1250, total: 1250, deliveryTime: 'Inmediata (Stock)', inStock: true, stockQty: 8 },
        { partida: 2, description: `Filtro de Aceite OEM ${b}`, brand: b, quantity: 1, unit: 'pza', partNumber: '6.1985.0', catalogPrice: 420, total: 420, deliveryTime: 'Inmediata (Stock)', inStock: true, stockQty: 10 },
        { partida: 3, description: `Aceite Sintético Grado Compresor Sigma Fluid (Cubeta 19L)`, brand: b, quantity: 1, unit: 'cubeta 19L', partNumber: 'S-460', catalogPrice: 5400, total: 5400, deliveryTime: 'Inmediata (Stock)', inStock: true, stockQty: 12 },
        { partida: 4, description: `Mano de Obra Mantenimiento Preventivo Menor 2,000 hrs (Inspección general, reapriete eléctrico y limpieza)`, brand: 'MVL Servicio', quantity: 1, unit: 'servicio', partNumber: 'MO-2K', catalogPrice: 2800, total: 2800, deliveryTime: 'Programada', inStock: true }
      ];
    case '4k':
      return [
        { partida: 1, description: `Filtro de Aire Alta Eficiencia OEM ${b}`, brand: b, quantity: 1, unit: 'pza', partNumber: '6.2012.0', catalogPrice: 1250, total: 1250, deliveryTime: 'Inmediata (Stock)', inStock: true, stockQty: 8 },
        { partida: 2, description: `Filtro de Aceite OEM ${b}`, brand: b, quantity: 1, unit: 'pza', partNumber: '6.1985.0', catalogPrice: 420, total: 420, deliveryTime: 'Inmediata (Stock)', inStock: true, stockQty: 10 },
        { partida: 3, description: `Filtro Separador Aire/Aceite Spin-On OEM ${b}`, brand: b, quantity: 1, unit: 'pza', partNumber: '6.1963.0', catalogPrice: 2650, total: 2650, deliveryTime: 'Inmediata (Stock)', inStock: true, stockQty: 4 },
        { partida: 4, description: `Aceite Sintético Grado Compresor Sigma Fluid (2 Cubetas x 19L = 38L)`, brand: b, quantity: 2, unit: 'cubeta 19L', partNumber: 'S-460', catalogPrice: 5400, total: 10800, deliveryTime: 'Inmediata (Stock)', inStock: true, stockQty: 12 },
        { partida: 5, description: `Limpieza química y desengrase de serpentín enfriador aire/aceite`, brand: 'MVL Insumo', quantity: 1, unit: 'servicio', partNumber: 'MO-RAD', catalogPrice: 1500, total: 1500, deliveryTime: 'Programada', inStock: true },
        { partida: 6, description: `Mano de Obra Mantenimiento Preventivo 4,000 hrs (Calibración de presión, tensión y engrase de motor)`, brand: 'MVL Servicio', quantity: 1, unit: 'servicio', partNumber: 'MO-4K', catalogPrice: 3500, total: 3500, deliveryTime: 'Programada', inStock: true }
      ];
    case '6k':
      return [
        { partida: 1, description: `Filtro de Aire Alta Eficiencia OEM ${b}`, brand: b, quantity: 1, unit: 'pza', partNumber: '6.2012.0', catalogPrice: 1250, total: 1250, deliveryTime: 'Inmediata (Stock)', inStock: true, stockQty: 8 },
        { partida: 2, description: `Filtro de Aceite OEM ${b}`, brand: b, quantity: 1, unit: 'pza', partNumber: '6.1985.0', catalogPrice: 420, total: 420, deliveryTime: 'Inmediata (Stock)', inStock: true, stockQty: 10 },
        { partida: 3, description: `Filtro Separador Aire/Aceite OEM ${b}`, brand: b, quantity: 1, unit: 'pza', partNumber: '6.1963.0', catalogPrice: 2650, total: 2650, deliveryTime: 'Inmediata (Stock)', inStock: true, stockQty: 4 },
        { partida: 4, description: `Aceite Sintético Grado Compresor Sigma Fluid (2 Cubetas x 19L = 38L)`, brand: b, quantity: 2, unit: 'cubeta 19L', partNumber: 'S-460', catalogPrice: 5400, total: 10800, deliveryTime: 'Inmediata (Stock)', inStock: true, stockQty: 12 },
        { partida: 5, description: `Kit de Válvula Termostática / Elemento Regulador Térmico OEM ${b}`, brand: b, quantity: 1, unit: 'juego', partNumber: '7.0399.0', catalogPrice: 2100, total: 2100, deliveryTime: 'Inmediata (Stock)', inStock: true, stockQty: 3 },
        { partida: 6, description: `Mano de Obra Mantenimiento Preventivo 6,000 hrs con reemplazo termostático`, brand: 'MVL Servicio', quantity: 1, unit: 'servicio', partNumber: 'MO-6K', catalogPrice: 4200, total: 4200, deliveryTime: 'Programada', inStock: true }
      ];
    case '8k':
      return [
        { partida: 1, description: `Filtro de Aire Industrial OEM ${b}`, brand: b, quantity: 1, unit: 'pza', partNumber: '6.2012.0', catalogPrice: 1250, total: 1250, deliveryTime: 'Inmediata (Stock)', inStock: true, stockQty: 8 },
        { partida: 2, description: `Filtro de Aceite Alta Presión OEM ${b}`, brand: b, quantity: 1, unit: 'pza', partNumber: '6.1985.0', catalogPrice: 420, total: 420, deliveryTime: 'Inmediata (Stock)', inStock: true, stockQty: 10 },
        { partida: 3, description: `Cartucho Separador Aire/Aceite Sumergido con aterrizaje OEM ${b}`, brand: b, quantity: 1, unit: 'pza', partNumber: '6.2132.0', catalogPrice: 3850, total: 3850, deliveryTime: 'Inmediata (Stock)', inStock: true, stockQty: 4 },
        { partida: 4, description: `Aceite Sintético Grado Compresor Sigma Fluid (2 Cubetas x 19L = 38L)`, brand: b, quantity: 2, unit: 'cubeta 19L', partNumber: 'S-460', catalogPrice: 5400, total: 10800, deliveryTime: 'Inmediata (Stock)', inStock: true, stockQty: 12 },
        { partida: 5, description: `Kit de Mantenimiento de Válvula de Presión Mínima (MPV) OEM ${b}`, brand: b, quantity: 1, unit: 'juego', partNumber: '4.7333.0', catalogPrice: 2850, total: 2850, deliveryTime: 'Inmediata (Stock)', inStock: true, stockQty: 3 },
        { partida: 6, description: `Kit de Válvula Termostática OEM ${b}`, brand: b, quantity: 1, unit: 'juego', partNumber: '7.0399.0', catalogPrice: 2450, total: 2450, deliveryTime: 'Inmediata (Stock)', inStock: true, stockQty: 3 },
        { partida: 7, description: `Kit de Válvula Anti-retorno y Filtro Línea de Barrido`, brand: b, quantity: 1, unit: 'juego', partNumber: '2.0701.0', catalogPrice: 1650, total: 1650, deliveryTime: 'Inmediata (Stock)', inStock: true, stockQty: 2 },
        { partida: 8, description: `Mano de Obra Preventivo Mayor 8,000 hrs con Termografía de Tablero y Rodamientos`, brand: 'MVL Servicio', quantity: 1, unit: 'servicio', partNumber: 'MO-8K', catalogPrice: 5800, total: 5800, deliveryTime: 'Programada', inStock: true }
      ];
    case '16k':
    case '24k':
      return [
        { partida: 1, description: `Reconstrucción y Overhaul Mayor de Unidad Compresora de Tornillo (Rodamientos SKF Explorer + Sellos Labiales Vitón)`, brand: 'SKF / OEM', quantity: 1, unit: 'kit overhaul', partNumber: 'OH-16K', catalogPrice: 28500, total: 28500, deliveryTime: '1 a 2 semanas', inStock: true, stockQty: 1 },
        { partida: 2, description: `Kit Completo Válvula de Admisión y Cilindro de Control Proporcional OEM ${b}`, brand: b, quantity: 1, unit: 'juego', partNumber: '4.2150.0', catalogPrice: 4600, total: 4600, deliveryTime: 'Inmediata (Stock)', inStock: true, stockQty: 2 },
        { partida: 3, description: `Kit Completo Válvula de Presión Mínima (MPV) OEM ${b}`, brand: b, quantity: 1, unit: 'juego', partNumber: '4.7333.0', catalogPrice: 2850, total: 2850, deliveryTime: 'Inmediata (Stock)', inStock: true, stockQty: 3 },
        { partida: 4, description: `Juego de Mangueras Hidráulicas / PTFE de Alta Temperatura para Aceite y Descarga`, brand: 'Aeroquip / Parker', quantity: 1, unit: 'juego', partNumber: 'HOSE-KIT-16K', catalogPrice: 4200, total: 4200, deliveryTime: 'Inmediata (Stock)', inStock: true, stockQty: 4 },
        { partida: 5, description: `Juego Completo de Filtros (Aire, Aceite y Separador Spin-On/Sumergido) OEM ${b}`, brand: b, quantity: 1, unit: 'juego', partNumber: 'KIT-FILT-16K', catalogPrice: 5100, total: 5100, deliveryTime: 'Inmediata (Stock)', inStock: true, stockQty: 5 },
        { partida: 6, description: `Aceite Sintético Grado Compresor Especializado (38L)`, brand: b, quantity: 2, unit: 'cubeta 19L', partNumber: 'S-460', catalogPrice: 5400, total: 10800, deliveryTime: 'Inmediata (Stock)', inStock: true, stockQty: 12 },
        { partida: 7, description: `Alineación Láser de Acoplamiento Flexible / Poleas y Balanceo Dinámico`, brand: 'MVL Especialidad', quantity: 1, unit: 'servicio', partNumber: 'ALIGN-LASER', catalogPrice: 2800, total: 2800, deliveryTime: 'Programada', inStock: true },
        { partida: 8, description: `Mano de Obra Especializada de Overhaul en Sitio, Reemplazo de Rodamientos y Puesta a Punto`, brand: 'MVL Servicio', quantity: 1, unit: 'servicio', partNumber: 'MO-OVERHAUL', catalogPrice: 9500, total: 9500, deliveryTime: 'Programada', inStock: true }
      ];
    default:
      return [];
  }
};

export const getCorrectivePresetItems = (
  type: 'diagnostico' | 'sobrecalentamiento' | 'presion' | 'fuga_aceite' | 'electrico', 
  brand: string = 'Kaeser', 
  model: string = 'BSD 50',
  customerKits?: CustomerKitItem[]
): QuoteItem[] => {
  const b = brand.trim() || 'Kaeser';
  const sepKit = customerKits?.find(k => k.description.toLowerCase().includes('separador') || k.description.toLowerCase().includes('separator'));
  const valveKit = customerKits?.find(k => k.description.toLowerCase().includes('valvula') || k.description.toLowerCase().includes('valve'));
  const airFilterKit = customerKits?.find(k => k.description.toLowerCase().includes('aire') || k.description.toLowerCase().includes('air'));

  switch (type) {
    case 'diagnostico':
      return [
        { partida: 1, description: `Servicio de Diagnóstico Técnico Especializado en Sitio para ${b} ${model} (Revisión electromecánica, mediciones de aislamiento, presiones, temperaturas y código de falla)`, brand: 'MVL Servicio', quantity: 1, unit: 'servicio', partNumber: 'DIAG-SITIO', catalogPrice: 2800, total: 2800, deliveryTime: 'Inmediata (Atención Emergencia)', inStock: true }
      ];
    case 'sobrecalentamiento':
      return [
        { 
          partida: 1, 
          description: airFilterKit ? `Filtro de Aire OEM ${b} (${airFilterKit.description})` : `Kit Termostático / Elemento Regulador Térmico OEM ${b}`, 
          brand: b, 
          quantity: 1, 
          unit: 'pza', 
          partNumber: airFilterKit ? airFilterKit.partNumber : '7.0399.0', 
          catalogPrice: airFilterKit ? (airFilterKit.currency === 'USD' ? Math.round(airFilterKit.price * 20) : airFilterKit.price) : 2450, 
          total: airFilterKit ? (airFilterKit.currency === 'USD' ? Math.round(airFilterKit.price * 20) : airFilterKit.price) : 2450, 
          deliveryTime: 'Inmediata (Stock)', 
          inStock: true, 
          stockQty: 3 
        },
        { partida: 2, description: `Limpieza química y desincrustante de serpentín enfriador aire/aceite`, brand: 'MVL Insumo', quantity: 1, unit: 'servicio', partNumber: 'MO-RAD', catalogPrice: 1500, total: 1500, deliveryTime: 'Inmediata', inStock: true },
        { partida: 3, description: `Aceite Sintético Grado Compresor para relleno / purga (Cubeta 19L)`, brand: b, quantity: 1, unit: 'cubeta 19L', partNumber: 'S-460', catalogPrice: 5400, total: 5400, deliveryTime: 'Inmediata (Stock)', inStock: true, stockQty: 12 },
        { partida: 4, description: `Mano de Obra Correctiva: Corrección de Falla por Alta Temperatura y Calibración`, brand: 'MVL Servicio', quantity: 1, unit: 'servicio', partNumber: 'MO-CORR-TEMP', catalogPrice: 3200, total: 3200, deliveryTime: 'Inmediata', inStock: true }
      ];
    case 'presion':
      return [
        { 
          partida: 1, 
          description: valveKit ? `Válvula de Regulación / Admisión OEM ${b} (${valveKit.description})` : `Kit de Mantenimiento de Válvula de Admisión y Pistón de Control OEM ${b}`, 
          brand: b, 
          quantity: 1, 
          unit: valveKit?.unit || 'juego', 
          partNumber: valveKit ? valveKit.partNumber : '4.2150.0', 
          catalogPrice: valveKit ? (valveKit.currency === 'USD' ? Math.round(valveKit.price * 20) : valveKit.price) : 3600, 
          total: valveKit ? (valveKit.currency === 'USD' ? Math.round(valveKit.price * 20) : valveKit.price) : 3600, 
          deliveryTime: 'Inmediata (Stock)', 
          inStock: true, 
          stockQty: 2 
        },
        { partida: 2, description: `Electroválvula Solenoide de Carga/Alivio 24V/110V OEM ${b}`, brand: b, quantity: 1, unit: 'pza', partNumber: 'SOL-24V', catalogPrice: 1850, total: 1850, deliveryTime: 'Inmediata (Stock)', inStock: true, stockQty: 4 },
        { partida: 3, description: `Mano de Obra Correctiva: Reparación de Falla de Presión / Válvula de Admisión`, brand: 'MVL Servicio', quantity: 1, unit: 'servicio', partNumber: 'MO-CORR-PRES', catalogPrice: 2800, total: 2800, deliveryTime: 'Inmediata', inStock: true }
      ];
    case 'fuga_aceite':
      return [
        { 
          partida: 1, 
          description: sepKit ? `Filtro Separador Aire/Aceite OEM ${b} (${sepKit.description})` : `Filtro Separador Aire/Aceite OEM ${b}`, 
          brand: b, 
          quantity: 1, 
          unit: sepKit?.unit || 'pza', 
          partNumber: sepKit ? sepKit.partNumber : '6.1963.0', 
          catalogPrice: sepKit ? (sepKit.currency === 'USD' ? Math.round(sepKit.price * 20) : sepKit.price) : 2650, 
          total: sepKit ? (sepKit.currency === 'USD' ? Math.round(sepKit.price * 20) : sepKit.price) : 2650, 
          deliveryTime: 'Inmediata (Stock)', 
          inStock: true, 
          stockQty: 4 
        },
        { partida: 2, description: `Línea de Barrido / Válvula Check y Orificio Calibrado`, brand: b, quantity: 1, unit: 'pza', partNumber: 'SCAV-LINE', catalogPrice: 850, total: 850, deliveryTime: 'Inmediata (Stock)', inStock: true, stockQty: 6 },
        { partida: 3, description: `Mano de Obra Correctiva: Sustitución de Separador, Limpieza de Línea de Barrido y Recuperación`, brand: 'MVL Servicio', quantity: 1, unit: 'servicio', partNumber: 'MO-CORR-OIL', catalogPrice: 2500, total: 2500, deliveryTime: 'Inmediata', inStock: true }
      ];
    case 'electrico':
      return [
        { partida: 1, description: `Contactor de Potencia Tripolar y Relevador de Sobrecarga Térmico`, brand: 'Schneider / Siemens', quantity: 1, unit: 'pza', partNumber: 'LC1D-40A', catalogPrice: 2900, total: 2900, deliveryTime: 'Inmediata (Stock)', inStock: true, stockQty: 3 },
        { partida: 2, description: `Mano de Obra Correctiva: Reemplazo de Contactores, Reajuste de Bornes y Medición de Megger`, brand: 'MVL Servicio', quantity: 1, unit: 'servicio', partNumber: 'MO-CORR-ELEC', catalogPrice: 2800, total: 2800, deliveryTime: 'Inmediata', inStock: true }
      ];
  }
};

const DEFAULT_TEMPLATES: QuickTemplate[] = [
  {
    id: 'tmpl_andrea',
    name: 'Andrea - Kaeser AS 30 T (9 Refacciones OEM)',
    category: 'standard',
    concept: 'Cotización de Refacciones y Consumibles para Compresor KAISER AS 30 T (Serie 1030) - Cliente ANDREA',
    brand: 'Kaeser',
    model: 'AS 30 T',
    items: [
      { partida: 1, description: 'F.AIRE (Filtro de aire)', brand: 'KC160-017 (OEM KAISER)', quantity: 1, unit: 'pza', partNumber: '6.2000.0', catalogPrice: 1645.00, total: 1645.00, deliveryTime: 'Inmediata', inStock: true, stockQty: 5 },
      { partida: 2, description: 'F ACEITE (Filtro de aceite)', brand: 'KL320-014 (OEM KAISER)', quantity: 1, unit: 'pza', partNumber: '6.1985.0', catalogPrice: 395.00, total: 395.00, deliveryTime: 'Inmediata', inStock: true, stockQty: 10 },
      { partida: 3, description: 'F. SEPARADOR (Filtro separador)', brand: 'MV110-003 (OEM KAISER)', quantity: 1, unit: 'pza', partNumber: '6.1963.0', catalogPrice: 2668.00, total: 2668.00, deliveryTime: 'Inmediata', inStock: true, stockQty: 4 },
      { partida: 4, description: 'V. PRES MIN (Válvula de presión mínima)', brand: 'KAISER / KAESER', quantity: 1, unit: 'pza', partNumber: '4.7333.0', catalogPrice: 1850.00, total: 1850.00, deliveryTime: 'Inmediata', inStock: true, stockQty: 3 },
      { partida: 5, description: 'V. ANTI RETORNO (Válvula anti retorno)', brand: 'KAISER / KAESER', quantity: 1, unit: 'pza', partNumber: '2.0701.0', catalogPrice: 1250.00, total: 1250.00, deliveryTime: 'Inmediata', inStock: true, stockQty: 2 },
      { partida: 6, description: 'V. TERMOSTATICA (Válvula termostática)', brand: 'KAISER / KAESER', quantity: 1, unit: 'pza', partNumber: '7.0399.0', catalogPrice: 2100.00, total: 2100.00, deliveryTime: 'Inmediata', inStock: true, stockQty: 2 },
      { partida: 7, description: 'V. LINEA BARRIDO', brand: 'KAISER / KAESER', quantity: 1, unit: 'pza', partNumber: 'S/N', catalogPrice: 650.00, total: 650.00, deliveryTime: 'Inmediata', inStock: true, stockQty: 6 },
      { partida: 8, description: 'V. ADMISION', brand: 'KAISER / KAESER', quantity: 1, unit: 'pza', partNumber: 'S/N', catalogPrice: 3200.00, total: 3200.00, deliveryTime: 'Inmediata', inStock: true, stockQty: 2 },
      { partida: 9, description: 'LUBRICANTE SINTÉTICO (40 Litros)', brand: 'KAOA467C-05 (OEM KAISER)', quantity: 1, unit: 'cubeta 40L', partNumber: 'KAOA467C-05', catalogPrice: 10353.50, total: 10353.50, deliveryTime: 'Inmediata', inStock: true, stockQty: 15 }
    ]
  },
  {
    id: 'tmpl_kaeser_2k',
    name: 'Kaeser SM 12 / SK 20 - Kit 2,000 hrs',
    category: 'standard',
    concept: 'Mantenimiento Preventivo Menor 2,000 Horas - Kaeser SM 12',
    brand: 'Kaeser',
    model: 'SM 12',
    items: getCompressorKitItems('2k', 'Kaeser', 'SM 12')
  },
  {
    id: 'tmpl_kaeser_4k',
    name: 'Kaeser BSD 50 - Kit 4,000 hrs Intermedio',
    category: 'standard',
    concept: 'Mantenimiento Preventivo 4,000 Horas Kaeser BSD 50',
    brand: 'Kaeser',
    model: 'BSD 50',
    items: getCompressorKitItems('4k', 'Kaeser', 'BSD 50')
  },
  {
    id: 'tmpl_kaeser_8k',
    name: 'Kaeser CSD 75 / DSD 200 - Kit 8,000 hrs Mayor',
    category: 'standard',
    concept: 'Mantenimiento Preventivo Mayor 8,000 Horas con Válvulas y Separador - Kaeser CSD 75',
    brand: 'Kaeser',
    model: 'CSD 75',
    items: getCompressorKitItems('8k', 'Kaeser', 'CSD 75')
  },
  {
    id: 'tmpl_kaeser_16k',
    name: 'Overhaul Completo 16,000 hrs (Unidad Compresora)',
    category: 'standard',
    concept: 'Reconstrucción y Overhaul Mayor 16,000 Horas Unidad Compresora de Tornillo',
    brand: 'Kaeser',
    model: 'BSD 50',
    items: getCompressorKitItems('16k', 'Kaeser', 'BSD 50')
  },
  {
    id: 'tmpl_correctivo_diagnostico',
    name: 'Diagnóstico Correctivo en Sitio (Atención Falla)',
    category: 'standard',
    concept: 'Servicio Correctivo: Diagnóstico de Falla Mecánica/Eléctrica en Sitio',
    brand: 'Kaeser',
    model: 'BSD 50',
    items: getCorrectivePresetItems('diagnostico', 'Kaeser', 'BSD 50')
  },
  {
    id: 'tmpl_poliza_clima',
    name: 'Póliza Anual Climas (3 Minisplits + 1 UPA 5 TR - 4 Visitas)',
    category: 'poliza',
    concept: 'Cotización de Póliza Anual de Mantenimiento Preventivo a Sistemas de Climatización (4 Visitas Trimestrales)',
    brand: 'York / Carrier',
    model: 'Minisplit & UPA',
    items: [
      { partida: 1, description: 'Mantenimiento Preventivo Minisplit 1 a 1.5 TR Alta Prioridad', brand: 'YORK', quantity: 3, unit: 'servicio', partNumber: 'POL-01', catalogPrice: 1550, total: 18600, deliveryTime: 'Programada', inStock: true, priority: 'alta', trRange: '1_1.5_TR' },
      { partida: 2, description: 'Mantenimiento Preventivo Minisplit 2 a 3 TR Alta Prioridad', brand: 'CARRIER', quantity: 2, unit: 'servicio', partNumber: 'POL-02', catalogPrice: 1900, total: 15200, deliveryTime: 'Programada', inStock: true, priority: 'alta', trRange: '2_3_TR' },
      { partida: 3, description: 'Mantenimiento Preventivo UPA Paquete 4 a 10 TR Alta Prioridad', brand: 'TRANE', quantity: 1, unit: 'servicio', partNumber: 'POL-03', catalogPrice: 3260, total: 13040, deliveryTime: 'Programada', inStock: true, priority: 'alta', trRange: '4_5_TR' }
    ]
  },
  {
    id: 'tmpl_poliza_compresores',
    name: 'Póliza Compresores Industrial (2 Tornillos 50HP - 6 Visitas)',
    category: 'poliza',
    concept: 'Póliza Anual de Mantenimiento Preventivo Bimestral para 2 Compresores de Tornillo 50 HP y Secador',
    brand: 'Kaeser',
    model: 'BSD 50',
    items: [
      { partida: 1, description: 'Revisión y Mantenimiento Bimestral Compresor Tornillo 50 HP (Inspección, lubricación y ajustes)', brand: 'Kaeser', quantity: 2, unit: 'servicio', partNumber: 'POL-COMP-50', catalogPrice: 3800, total: 45600, deliveryTime: 'Programada', inStock: true, priority: 'alta', trRange: 'compresor' },
      { partida: 2, description: 'Revisión Bimestral Secador Refrigerativo y Purga Automática', brand: 'Kaeser', quantity: 1, unit: 'servicio', partNumber: 'POL-SEC-100', catalogPrice: 1600, total: 9600, deliveryTime: 'Programada', inStock: true, priority: 'alta', trRange: 'compresor' }
    ]
  }
];

export default function SalesQuoteModule({
  clients,
  setClients,
  equipment,
  setEquipment,
  inventory,
  setInventory,
  staff,
  workOrders = [],
  setWorkOrders,
  mode = 'full',
  currentUser,
  activeRole: propActiveRole
}: SalesQuoteModuleProps) {
  const activeLoggedUser = currentUser || getCurrentUser();
  const loggedUserName = activeLoggedUser?.name || '';
  const isLoggedAccountAdmin = normalizeUserRole(activeLoggedUser?.role) === 'admin';
  const effectivePanelRole = isLoggedAccountAdmin
    ? normalizeUserRole(propActiveRole || loadFromStorage<string>('mvl_active_role', 'admin'))
    : normalizeUserRole(activeLoggedUser?.role);
  const isAdminUser = isLoggedAccountAdmin && effectivePanelRole === 'admin';
  const [quotes, setQuotes] = useState<Quote[]>(() => {
    const deletedIds = getDeletedRecordIds();
    return loadFromStorage<Quote[]>('mvl_quotes', []).filter(
      q => q && q.id && !deletedIds.has(q.id) && (!q.folNum || (!deletedIds.has(q.folNum) && !deletedIds.has('fol_' + q.folNum)))
    );
  });
  const [isRefreshingQuotes, setIsRefreshingQuotes] = useState(false);
  const [inlineSaveToast, setInlineSaveToast] = useState<string | null>(null);
  const [customCatalogOptions, setCustomCatalogOptions] = useState<CustomCatalogOption[]>(() =>
    loadLocalCustomCatalogOptions()
  );

  const showInlineSaveToast = (message: string) => {
    setInlineSaveToast(message);
    window.setTimeout(() => {
      setInlineSaveToast(prev => (prev === message ? null : prev));
    }, 3500);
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

  // Sync quotes to localStorage on every change
  useEffect(() => {
    saveToStorage('mvl_quotes', quotes);
  }, [quotes]);

  // Merge cloud quotes (preserving local newly-created ones while applying Admin status/edit updates from Supabase)
  const mergeCloudQuotesIntoLocal = (prev: Quote[], cloudQuotes: Quote[]): Quote[] => {
    const map = new Map<string, Quote>();
    prev.forEach(q => map.set(q.id, q));
    for (const cq of cloudQuotes) {
      const existing = map.get(cq.id);
      if (!existing) {
        map.set(cq.id, cq);
      } else {
        // Apply authoritative updates from Supabase (status, totals, items, notes, etc.)
        map.set(cq.id, {
          ...existing,
          ...cq,
          itemsTable: cq.itemsTable && cq.itemsTable.length > 0 ? cq.itemsTable : existing.itemsTable,
          equipmentDetails: cq.equipmentDetails || existing.equipmentDetails,
          corporateSignature: cq.corporateSignature || existing.corporateSignature,
          supplyInstallationDetails: cq.supplyInstallationDetails || existing.supplyInstallationDetails,
          policyDetails: cq.policyDetails || existing.policyDetails
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  };

  const handleRefreshQuotesFromCloud = async () => {
    setIsRefreshingQuotes(true);
    try {
      const cloudQuotes = await fetchQuotesFromSupabase();
      if (cloudQuotes && cloudQuotes.length > 0) {
        setQuotes(prev => {
          const merged = mergeCloudQuotesIntoLocal(prev, cloudQuotes);
          saveToStorage('mvl_quotes', merged);
          return merged;
        });
      }
    } catch (err) {
      console.warn('Could not sync quotes from Supabase:', err);
    } finally {
      setIsRefreshingQuotes(false);
    }
  };

  // Sync quotes from Supabase on mount and on live Admin authorization updates
  useEffect(() => {
    handleRefreshQuotesFromCloud();
    const onLiveQuotesUpdate = () => {
      handleRefreshQuotesFromCloud();
    };
    window.addEventListener('mvl:quotes-updated', onLiveQuotesUpdate);
    return () => window.removeEventListener('mvl:quotes-updated', onLiveQuotesUpdate);
  }, []);

  const [isDownloadingPdf, setIsDownloadingPdf] = useState<string | null>(null);
  const [downloadSuccessNotice, setDownloadSuccessNotice] = useState<string | null>(null);
  const [authLockNotice, setAuthLockNotice] = useState<string | null>(null);

  const [quickTemplates, setQuickTemplates] = useState<QuickTemplate[]>(() =>
    loadFromStorage<QuickTemplate[]>('mvl_quick_templates', DEFAULT_TEMPLATES)
  );

  // Quick templates toggle
  const [showQuickTemplates, setShowQuickTemplates] = useState<boolean>(() =>
    loadFromStorage<boolean>('mvl_show_quick_templates', true)
  );

  const [activeView, setActiveView] = useState<'list' | 'new_quote' | 'new_client'>(
    mode === 'form_only' ? 'new_quote' : mode === 'list_only' ? 'list' : 'list'
  );
  const [selectedQuoteForPreview, setSelectedQuoteForPreview] = useState<Quote | null>(null);

  // Email with Attached PDF Modal State
  const [emailModalQuote, setEmailModalQuote] = useState<Quote | null>(null);
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  const [emailModalInitialTab, setEmailModalInitialTab] = useState<'compose' | 'settings'>('compose');
  const [postCreationPromptQuote, setPostCreationPromptQuote] = useState<Quote | null>(null);

  const canCoordinatorUseQuoteActions = (q: Quote) => isAdminUser || isQuoteAuthorizedStatus(q.status);

  const showAuthorizationRequiredNotice = (folNum?: string) => {
    setAuthLockNotice(
      `La cotización ${folNum ? `${folNum} ` : ''}está pendiente de autorización por Dirección. Los botones de PDF, WhatsApp y Correo se habilitarán en cuanto sea autorizada.`
    );
    setTimeout(() => setAuthLockNotice(null), 6000);
  };

  const handleOpenEmailModal = (q: Quote, tab: 'compose' | 'settings' = 'compose') => {
    if (tab === 'compose' && !canCoordinatorUseQuoteActions(q)) {
      showAuthorizationRequiredNotice(q.folNum);
      return;
    }
    setEmailModalQuote(q);
    setEmailModalInitialTab(tab);
    setIsEmailModalOpen(true);
  };

  const handleOpenEmailSettings = () => {
    setEmailModalQuote(quotes[0] || null);
    setEmailModalInitialTab('settings');
    setIsEmailModalOpen(true);
  };

  // Quote editing mode
  const [editingQuoteId, setEditingQuoteId] = useState<string | null>(null);
  const [draftSavedNotice, setDraftSavedNotice] = useState<string | null>(null);

  // Customer kits loaded from storage or mock data for intelligent refaction recommendations
  const [customerKits] = useState<CustomerKitItem[]>(() =>
    loadFromStorage<CustomerKitItem[]>('mvl_customer_kits', INITIAL_CUSTOMER_KITS)
  );

  // Edit corrective service package modal
  const [showEditCorrectiveModal, setShowEditCorrectiveModal] = useState(false);
  const [correctiveTypeForEdit, setCorrectiveTypeForEdit] = useState<'diagnostico' | 'sobrecalentamiento' | 'presion' | 'fuga_aceite' | 'electrico'>('diagnostico');
  const [editingCorrectiveItems, setEditingCorrectiveItems] = useState<QuoteItem[]>([]);

  // Quote Category: standard | poliza | suministro_instalacion | personalizado
  const [quoteCategory, setQuoteCategory] = useState<'standard' | 'poliza' | 'suministro_instalacion' | 'personalizado'>('standard');

  // Supply & Installation Sub-type
  const [supplyType, setSupplyType] = useState<'suministro_instalacion' | 'solo_suministro' | 'solo_instalacion'>('suministro_instalacion');

  // Filter & Search states for Quotes List
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'draft' | 'sent' | 'approved' | 'discount_requested' | 'rejected' | 'pending_inventory'>('all');
  const [clientFilter, setClientFilter] = useState<string>('all');

  // Socios Fiscales de MVL (Emisor Fiscal Seleccionable y Gestionable)
  const [issuerPartners, setIssuerPartners] = useState<IssuerPartner[]>(() =>
    loadFromStorage<IssuerPartner[]>('mvl_issuer_partners', INITIAL_ISSUER_PARTNERS)
  );

  useEffect(() => {
    saveToStorage('mvl_issuer_partners', issuerPartners);
  }, [issuerPartners]);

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

  // Modals for Partner fiscal management, plant addition, contact addition and technical doc viewer
  const [showManagePartnersModal, setShowManagePartnersModal] = useState(false);
  const [editingPartner, setEditingPartner] = useState<IssuerPartner | null>(null);
  const [partnerFormData, setPartnerFormData] = useState<Partial<IssuerPartner>>({});

  const [showAddPlantModal, setShowAddPlantModal] = useState(false);
  const [newPlantNameInput, setNewPlantNameInput] = useState('');
  const [newPlantAddressInput, setNewPlantAddressInput] = useState('');
  const [newPlantCityInput, setNewPlantCityInput] = useState('León, Gto.');

  const [showAddContactModal, setShowAddContactModal] = useState(false);
  const [newContactNameInput, setNewContactNameInput] = useState('');
  const [newContactRoleInput, setNewContactRoleInput] = useState('Gerente de Planta / Mantenimiento');
  const [newContactPhoneInput, setNewContactPhoneInput] = useState('');
  const [newContactEmailInput, setNewContactEmailInput] = useState('');

  const [technicalDocModal, setTechnicalDocModal] = useState<{
    type: 'plate' | 'manual';
    title?: string;
    equipmentName?: string;
    equipmentBrand?: string;
    equipmentModel?: string;
    equipmentSerial?: string;
    imageUrl?: string | null;
    manualUrl?: string | null;
  } | null>(null);

  // Origin & Client Selection State (100% clean by default — no sample data)
  const [constanciaFileName, setConstanciaFileName] = useState<string | null>(null);
  const [quoteOrigin, setQuoteOrigin] = useState<'registrado' | 'nuevo' | 'publico_general'>('registrado');
  const [quoteType, setQuoteType] = useState<'vendedor' | 'cliente' | 'publico'>('vendedor');
  const [publicClientName, setPublicClientName] = useState('');
  const [selectedClientId, setSelectedClientId] = useState('');
  const [equipmentCatalogQuery, setEquipmentCatalogQuery] = useState('');
  const [selectedPlantId, setSelectedPlantId] = useState('');
  const [selectedPlantName, setSelectedPlantName] = useState('');
  const [selectedPlantAddress, setSelectedPlantAddress] = useState('');
  const [selectedContactName, setSelectedContactName] = useState('');
  const [selectedContactRole, setSelectedContactRole] = useState('');
  const [selectedContactEmail, setSelectedContactEmail] = useState('');
  const [crmGiro, setCrmGiro] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [clientWhatsapp, setClientWhatsapp] = useState('');
  const [concept, setConcept] = useState('');
  const [agentName, setAgentName] = useState(() => {
    const logged = currentUser || getCurrentUser();
    return logged?.name || 'Asesor MVL';
  });
  useEffect(() => {
    if (!editingQuoteId && loggedUserName) {
      setAgentName(loggedUserName);
    }
  }, [editingQuoteId, loggedUserName]);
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

  const [discountType, setDiscountType] = useState<'percent' | 'amount'>('percent');
  const [discountPercent, setDiscountPercent] = useState(0);
  const [discountFixedAmount, setDiscountFixedAmount] = useState(0);

  // Service Type Definition & Horometers (2k, 4k, 6k, 8k, 16k, 24k)
  const [serviceTypeCategory, setServiceTypeCategory] = useState<'preventivo' | 'correctivo' | 'predictivo' | 'suministro_refacciones' | 'personalizado'>('preventivo');
  const [serviceHours, setServiceHours] = useState<'2k' | '4k' | '6k' | '8k' | '16k' | '24k' | 'otro'>('4k');
  const [customServicePriceRequested, setCustomServicePriceRequested] = useState(false);
  const [customServiceNotes, setCustomServiceNotes] = useState('');

  // Equipment Technical Data, Material Description & Attachments (100% clean by default)
  const [selectedEquipmentId, setSelectedEquipmentId] = useState<string>('');
  const [eqType, setEqType] = useState<'Compresor' | 'Secador' | 'Aire Acondicionado' | 'Otros'>('Compresor');
  const [eqBrand, setEqBrand] = useState('');
  const [eqModel, setEqModel] = useState('');
  const [eqSerial, setEqSerial] = useState('');
  const [eqCapacity, setEqCapacity] = useState('');
  const [eqVoltage, setEqVoltage] = useState('');
  const [eqMode, setEqMode] = useState<'venta' | 'renta' | 'servicio'>('servicio');
  const [materialDescription, setMaterialDescription] = useState('');
  const [isNewEquipmentOnTheFly, setIsNewEquipmentOnTheFly] = useState(false);
  const [dataPlatePhotoUrl, setDataPlatePhotoUrl] = useState<string | null>(null);
  const [manualPdfUrl, setManualPdfUrl] = useState<string | null>(null);

  // New Equipment Modal State
  const [showNewEquipmentModal, setShowNewEquipmentModal] = useState(false);
  const [newEqType, setNewEqType] = useState<'Compresor' | 'Secador' | 'Aire Acondicionado' | 'Otros'>('Compresor');
  const [newEqCustomType, setNewEqCustomType] = useState('');
  const [newEqBrand, setNewEqBrand] = useState('');
  const [newEqModel, setNewEqModel] = useState('');
  const [newEqSerial, setNewEqSerial] = useState('');
  const [newEqCapacity, setNewEqCapacity] = useState('');
  const [newEqVoltage, setNewEqVoltage] = useState('220V 3F');
  const [newEqHours, setNewEqHours] = useState<number>(1000);
  const [newEqOil, setNewEqOil] = useState('Sintético S-460');
  const [newEqFilters, setNewEqFilters] = useState('Filtro de Aire, Aceite y Separador');
  const [newEqPhotoUrl, setNewEqPhotoUrl] = useState<string | null>(null);
  const [newEqManualPdfUrl, setNewEqManualPdfUrl] = useState<string | null>(null);
  const [newEqTarget, setNewEqTarget] = useState<'general' | 'client'>('general');

  // Modal Alta Rápida CRM sin perder cotización
  const [showNewClientCrmModal, setShowNewClientCrmModal] = useState(false);
  const [crmNewClientName, setCrmNewClientName] = useState('');
  const [crmNewClientCompany, setCrmNewClientCompany] = useState('');
  const [crmNewClientRfc, setCrmNewClientRfc] = useState('');
  const [crmNewClientGiro, setCrmNewClientGiro] = useState('Manufactura / Industrial');
  const [crmNewClientAddress, setCrmNewClientAddress] = useState('');
  const [crmNewClientCity, setCrmNewClientCity] = useState('León, Gto.');
  const [crmNewClientPhone, setCrmNewClientPhone] = useState('');
  const [crmNewClientEmail, setCrmNewClientEmail] = useState('');
  const [crmNewPlantName, setCrmNewPlantName] = useState('Planta Principal');
  const [crmNewContactName, setCrmNewContactName] = useState('');
  const [crmNewContactRole, setCrmNewContactRole] = useState('Gerente de Mantenimiento');

  // Rejection Modal State
  const [showRejectModalQuote, setShowRejectModalQuote] = useState<Quote | null>(null);
  const [rejectionReasonInput, setRejectionReasonInput] = useState('');

  // Policy Form State (100% clean by default — no sample rows)
  const [policyType, setPolicyType] = useState<'poliza_a' | 'poliza_b'>('poliza_a');
  const [policyVisitsPerYear, setPolicyVisitsPerYear] = useState<number>(3);
  const [policyItems, setPolicyItems] = useState<QuoteItem[]>([]);

  // Policy Item Creation Inputs
  const [newPolicyDesc, setNewPolicyDesc] = useState('');
  const [newPolicyRange, setNewPolicyRange] = useState('');
  const [newPolicyPriority, setNewPolicyPriority] = useState<'alta' | 'baja'>('alta');
  const [newPolicyQty, setNewPolicyQty] = useState<number>(1);
  const [newPolicyPricePerVisit, setNewPolicyPricePerVisit] = useState<number>(0);
  const [newPolicyBrand, setNewPolicyBrand] = useState('');

  // Supply & Installation State (100% clean by default — no sample rows)
  const [supplyEquipmentItems, setSupplyEquipmentItems] = useState<QuoteItem[]>([]);
  const [supplyElectricalItems, setSupplyElectricalItems] = useState<QuoteItem[]>([]);

  const [supplyScopeList] = useState<string[]>([
    '1. Suministro de equipo.',
    '2. Instalación de unidad evaporadora y condensadora.',
    '3. Pruebas de hermeticidad y puesta en marcha.'
  ]);

  // Currency Selection State
  const [quoteCurrency, setQuoteCurrency] = useState<'MXN' | 'USD'>('MXN');

  // Standard Quote Items Linked to Inventory (100% clean by default — no sample rows)
  const [standardItems, setStandardItems] = useState<QuoteItem[]>([]);

  // Dynamic Add Item to Standard Quote
  const [selectedInventoryId, setSelectedInventoryId] = useState<string>('');
  const [customItemDesc, setCustomItemDesc] = useState('');
  const [customItemBrand, setCustomItemBrand] = useState('');
  const [customItemPartNo, setCustomItemPartNo] = useState('');
  const [customItemQty, setCustomItemQty] = useState(1);
  const [customItemUnit, setCustomItemUnit] = useState('pza');
  const [customItemPrice, setCustomItemPrice] = useState(0);

  // Commercial Conditions & Delivery Times (default editable legends always visible)
  const DEFAULT_COMMERCIAL_CONDITIONS = '30 días de crédito a partir de la fecha de Orden de Compra.';
  const DEFAULT_SCOPE_NOTES =
    '• Servicios especializados de mantenimiento preventivo y correctivo.\n' +
    '• Incluye refacciones originales y mano de obra técnica calificada.\n' +
    '• Garantía de 3 a 6 meses en refacciones y servicio.';
  const [commercialConditions, setCommercialConditions] = useState<string>(DEFAULT_COMMERCIAL_CONDITIONS);
  const [scopeNotes, setScopeNotes] = useState<string>(DEFAULT_SCOPE_NOTES);
  const [quoteStatus, setQuoteStatus] = useState<Quote['status']>('pendiente_revision');
  const [deliveryLeadTimeOption, setDeliveryLeadTimeOption] = useState<'auto' | 'inmediato' | 'sobre_pedido' | 'manual'>('manual');
  const [manualDeliveryTime, setManualDeliveryTime] = useState('');
  const [clientRfcInput, setClientRfcInput] = useState('');

  // Form states for adding items to Supply & Installation tables
  const [newEqItemDesc, setNewEqItemDesc] = useState('');
  const [newEqItemBrand, setNewEqItemBrand] = useState('');
  const [newEqItemCap, setNewEqItemCap] = useState('');
  const [newEqItemPrice, setNewEqItemPrice] = useState<number>(0);

  const [newElecItemDesc, setNewElecItemDesc] = useState('');
  const [newElecItemPrice, setNewElecItemPrice] = useState<number>(0);

  // Missing prices list & triggers
  const [missingPrices, setMissingPrices] = useState<{ description: string; partNumber: string; requestedPrice: number }[]>([]);

  // Plant Access Reqs
  const [imssPayment] = useState(true);
  const [imssValidity] = useState(true);
  const [medicalCerts] = useState(true);
  const [riskAssessment] = useState(true);

  // New Client Modal Form
  const [newClientName, setNewClientName] = useState('');
  const [newClientRfc, setNewClientRfc] = useState('');
  const [newClientEmail, setNewClientEmail] = useState('');
  const [newClientPhone, setNewClientPhone] = useState('');
  const [isParticular, setIsParticular] = useState(false);

  // PO Approval Modal State
  const [poApprovalModalQuote, setPoApprovalModalQuote] = useState<Quote | null>(null);
  const [enteredPoNumber, setEnteredPoNumber] = useState('');
  const [poPdfFileName, setPoPdfFileName] = useState('');
  const [autoGenerateOt, setAutoGenerateOt] = useState(true);

  // Save Template Modal State
  const [showSaveTemplateModal, setShowSaveTemplateModal] = useState(false);
  const [newTemplateName, setNewTemplateName] = useState('');

  const selectedClient = selectedClientId ? clients.find(c => c.id === selectedClientId) : undefined;

  // Customer Kit Items linked to selected equipment (by serial, model, brand, or client)
  const linkedCustomerKitItems = useMemo(() => {
    if (!customerKits || customerKits.length === 0) return [];
    const serialNorm = (eqSerial || '').replace(/[\s-_]/g, '').toLowerCase();
    const modelNorm = (eqModel || '').replace(/[\s-_]/g, '').toLowerCase();
    const clientNorm = (selectedClient?.name || '').toLowerCase();

    if (!serialNorm && !modelNorm && !clientNorm) return [];

    return customerKits.filter(item => {
      const itemSerialNorm = (item.serialNumber || '').replace(/[\s-_]/g, '').toLowerCase();
      const itemModelNorm = (item.equipmentModel || '').replace(/[\s-_]/g, '').toLowerCase();
      const itemClientNorm = (item.clientName || '').toLowerCase();

      // Serial match
      if (serialNorm && itemSerialNorm && (serialNorm.includes(itemSerialNorm) || itemSerialNorm.includes(serialNorm))) return true;
      // Client + Model match
      if (modelNorm && itemModelNorm && (modelNorm.includes(itemModelNorm) || itemModelNorm.includes(modelNorm))) {
        if (clientNorm && itemClientNorm && (clientNorm.includes(itemClientNorm) || itemClientNorm.includes(clientNorm))) return true;
        return true;
      }
      // Client match
      if (clientNorm && itemClientNorm && (clientNorm.includes(itemClientNorm) || itemClientNorm.includes(clientNorm))) return true;
      return false;
    });
  }, [customerKits, eqSerial, eqModel, selectedClient]);

  // Populate client plants/contacts ONLY when user explicitly selects a client (not on blank form)
  useEffect(() => {
    if (selectedClient) {
      if (selectedClient.plants && selectedClient.plants.length > 0) {
        setSelectedPlantId(selectedClient.plants[0].id);
        setSelectedPlantName(selectedClient.plants[0].name);
        setSelectedPlantAddress(selectedClient.plants[0].address ? `${selectedClient.plants[0].address}, ${selectedClient.plants[0].city || ''}` : selectedClient.plants[0].city || '');
      } else {
        setSelectedPlantId('');
        setSelectedPlantName('');
        setSelectedPlantAddress(selectedClient.address || selectedClient.city || '');
      }

      if (selectedClient.contacts && selectedClient.contacts.length > 0) {
        const c0 = selectedClient.contacts[0];
        setSelectedContactName(c0.name);
        setSelectedContactRole(c0.role);
        setSelectedContactEmail(c0.email);
        setClientWhatsapp(c0.phone || selectedClient.phone || '');
        setClientEmail(c0.email || selectedClient.email || '');
      } else {
        setSelectedContactName('');
        setSelectedContactRole('');
        setSelectedContactEmail('');
        setClientWhatsapp(selectedClient.phone || '');
        setClientEmail(selectedClient.email || '');
      }
    }
  }, [selectedClientId]);

  // Reset all fields to 100% clean state when starting a new quote
  const resetNewQuoteForm = (category: 'standard' | 'poliza' | 'suministro_instalacion' | 'personalizado' = 'standard') => {
    setEditingQuoteId(null);
    setDraftSavedNotice(null);
    setQuoteCategory(category);
    setQuoteOrigin('registrado');
    setQuoteType('vendedor');
    setConstanciaFileName(null);
    setSelectedClientId('');
    setPublicClientName('');
    setClientRfcInput('');
    setSelectedPlantId('');
    setSelectedPlantName('');
    setSelectedPlantAddress('');
    setSelectedContactName('');
    setSelectedContactRole('');
    setSelectedContactEmail('');
    setCrmGiro('');
    setClientEmail('');
    setClientWhatsapp('');
    setConcept('');
    setDiscountType('percent');
    setDiscountPercent(0);
    setDiscountFixedAmount(0);
    setSelectedEquipmentId('');
    setEquipmentCatalogQuery('');
    setEqType('Compresor');
    setEqBrand('');
    setEqModel('');
    setEqSerial('');
    setEqCapacity('');
    setEqVoltage('');
    setMaterialDescription('');
    setIsNewEquipmentOnTheFly(false);
    setDataPlatePhotoUrl(null);
    setManualPdfUrl(null);
    setStandardItems([]);
    setPolicyItems([]);
    setSupplyEquipmentItems([]);
    setSupplyElectricalItems([]);
    setCommercialConditions(DEFAULT_COMMERCIAL_CONDITIONS);
    setScopeNotes(DEFAULT_SCOPE_NOTES);
    setManualDeliveryTime('');
    setDeliveryLeadTimeOption('manual');
    setQuoteStatus('pendiente_revision');
    setQuoteCurrency('MXN');
    setMissingPrices([]);
    setCustomServiceNotes('');
    setCustomServicePriceRequested(false);
    setAgentName(loggedUserName || 'Asesor MVL');
    setCorporateSignature(loadLocalUserSignature(usernameKey, activeLoggedUser));
  };

  // Deep-link for WhatsApp shared quote PDF preview (?quote=COT-2026-...)
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const quoteParam = params.get('quote');
      if (quoteParam && quotes.length > 0) {
        const found = quotes.find(q =>
          q.folNum?.toLowerCase() === quoteParam.toLowerCase() ||
          q.id?.toLowerCase() === quoteParam.toLowerCase()
        );
        if (found) {
          setSelectedQuoteForPreview(found);
        }
      }
    } catch {
      // Ignore URL parsing errors
    }
  }, [quotes]);

  // Equipment registered specifically for the selected client
  const clientEquipments = useMemo(() => {
    if (!selectedClientId) return [];
    return equipment.filter(eq => eq.clientId === selectedClientId);
  }, [equipment, selectedClientId]);

  // General equipment catalog (all equipment or non-client specific)
  const generalEquipmentCatalog = useMemo(() => {
    if (!selectedClientId) return equipment;
    return equipment.filter(eq => eq.clientId !== selectedClientId);
  }, [equipment, selectedClientId]);

  // Distinct known brands in the system
  const knownBrandsList = useMemo(() => {
    const brandsSet = new Set<string>([
      'Kaeser', 'Atlas Copco', 'Ingersoll Rand', 'Sullair', 'York',
      'Carrier', 'Trane', 'Daikin', 'Midea', 'Lennox', 'CompAir',
      'Quincy', 'Boge', 'Chicago Pneumatic', 'Gardner Denver', 'Hitachi',
      'Aeroquip', 'Parker', 'SKF', 'Donaldson', 'Hankison', 'Danfoss', 'MVL'
    ]);
    customCatalogOptions.filter(o => o.category === 'brand').forEach(o => brandsSet.add(o.label));
    equipment.forEach(e => { if (e.brand) brandsSet.add(e.brand.trim()); });
    inventory.forEach(i => { if (i.brand) brandsSet.add(i.brand.trim()); });
    return Array.from(brandsSet).filter(Boolean).sort((a, b) => a.localeCompare(b));
  }, [equipment, inventory, customCatalogOptions]);

  // Distinct known models / product lines
  const knownModelsList = useMemo(() => {
    const modelsSet = new Set<string>();
    equipment.forEach(e => { if (e.model) modelsSet.add(e.model.trim()); });
    inventory.forEach(i => { if (i.name) modelsSet.add(i.name.trim()); });
    return Array.from(modelsSet).filter(Boolean).sort((a, b) => a.localeCompare(b));
  }, [equipment, inventory]);

  // Inventory items that are equipment, machinery, or units
  const inventoryEquipmentProducts = useMemo(() => {
    return inventory.filter(i => 
      i.name.toLowerCase().includes('compresor') ||
      i.name.toLowerCase().includes('secador') ||
      i.name.toLowerCase().includes('aire') ||
      i.name.toLowerCase().includes('minisplit') ||
      i.name.toLowerCase().includes('chiller') ||
      i.name.toLowerCase().includes('bomba') ||
      i.name.toLowerCase().includes('generador') ||
      i.name.toLowerCase().includes('tanque')
    );
  }, [inventory]);

  // --- SMART COMBOBOX OPTIONS (AUTO-PULL FROM RECORDS + MANUAL INPUT) ---
  const smartClientOptions = useMemo<SmartComboboxOption<Client>[]>(() => {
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

  const smartPlantOptions = useMemo<SmartComboboxOption<{ name: string; address?: string; id?: string }>[]>(() => {
    const seen = new Set<string>();
    const opts: SmartComboboxOption<{ name: string; address?: string; id?: string }>[] = [];
    if (selectedClient?.plants && selectedClient.plants.length > 0) {
      selectedClient.plants.forEach(p => {
        const key = p.name.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          const fullAddr = p.address ? `${p.address}${p.city ? `, ${p.city}` : ''}` : (p.city || '');
          opts.push({
            id: `pl_${p.id}`,
            label: p.name,
            sublabel: fullAddr,
            badge: 'Planta Cliente',
            badgeTone: 'emerald',
            group: `Plantas de ${selectedClient.name}`,
            data: { name: p.name, address: fullAddr, id: p.id }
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
          sublabel: q.plantAddress,
          group: 'Plantas Recientes',
          data: { name: q.plantName, address: q.plantAddress }
        });
      }
    });
    customCatalogOptions
      .filter(o => o.category === 'plant')
      .forEach(o => {
        if (!seen.has(o.label.toLowerCase())) {
          seen.add(o.label.toLowerCase());
          opts.push({ id: o.id, label: o.label, badge: 'Catálogo BD', badgeTone: 'sky', group: 'Guardadas en Base de Datos', data: { name: o.label } });
        }
      });
    ['Planta Principal', 'Planta León', 'Planta Silao', 'Planta Irapuato', 'Planta Celaya'].forEach((p, i) => {
      if (!seen.has(p.toLowerCase())) {
        seen.add(p.toLowerCase());
        opts.push({ id: `def_pl_${i}`, label: p, group: 'Sugerencias', data: { name: p } });
      }
    });
    return opts;
  }, [selectedClient, quotes, customCatalogOptions]);

  const smartContactOptions = useMemo<SmartComboboxOption<{ name: string; role?: string; email?: string; phone?: string }>[]>(() => {
    const seen = new Set<string>();
    const opts: SmartComboboxOption<{ name: string; role?: string; email?: string; phone?: string }>[] = [];
    if (selectedClient?.contacts && selectedClient.contacts.length > 0) {
      selectedClient.contacts.forEach((ct, i) => {
        const key = ct.name.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          opts.push({
            id: `ct_${i}_${ct.name}`,
            label: ct.name,
            sublabel: [ct.role, ct.email, ct.phone].filter(Boolean).join(' • '),
            badge: ct.isMainContact ? 'Principal' : 'Contacto',
            badgeTone: ct.isMainContact ? 'emerald' : 'sky',
            group: `Contactos de ${selectedClient.name}`,
            keywords: `${ct.role || ''} ${ct.email || ''} ${ct.phone || ''}`,
            data: { name: ct.name, role: ct.role, email: ct.email, phone: ct.phone }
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
          sublabel: [q.contactRole, q.contactEmail || q.clientEmail].filter(Boolean).join(' • '),
          group: 'Contactos Recientes',
          data: { name: q.contactName, role: q.contactRole, email: q.contactEmail || q.clientEmail, phone: q.whatsapp }
        });
      }
    });
    return opts;
  }, [selectedClient, quotes, customCatalogOptions]);

  const smartDeliveryOptions = useMemo<SmartComboboxOption<string>[]>(() => {
    const set = new Set<string>([
      'Inmediata (Existencia en Almacén)',
      'Inmediata',
      '1 a 2 días hábiles',
      '3 a 5 días hábiles (Sobre Pedido)',
      '1 semana',
      '2 semanas',
      '2 a 3 semanas puestas en planta',
      '3 a 4 semanas (Importación)',
      '4 a 6 semanas',
      'Programada según póliza'
    ]);
    customCatalogOptions.filter(o => o.category === 'delivery_time').forEach(o => set.add(o.label));
    return Array.from(set).map((d, i) => ({ id: `del_${i}`, label: d, data: d }));
  }, [customCatalogOptions]);

  const smartConceptOptions = useMemo<SmartComboboxOption<string>[]>(() => {
    const eqDesc = `${eqType} ${eqBrand} ${eqModel}`.trim();
    const presets = [
      `Mantenimiento Preventivo (${serviceHours.toUpperCase()} Horas) - ${eqDesc}`,
      `Servicio Correctivo / Diagnóstico y Reparación de Falla - ${eqDesc}`,
      `Servicio Predictivo: Termografía, Ultrasonido y Análisis de Aceite - ${eqDesc}`,
      `Suministro de Refacciones Originales y Kit de Filtros - ${eqDesc}`,
      `Suministro e Instalación Integral de ${eqDesc}`,
      `Póliza Anual de Mantenimiento Preventivo y Soporte Prioritario`
    ];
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
      if (!seen.has(label.toLowerCase())) {
        seen.add(label.toLowerCase());
        opts.push({ id: `cpt_${i}`, label, badge: 'Sugerido', badgeTone: 'sky', group: 'Conceptos Sugeridos', data: label });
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
  }, [eqType, eqBrand, eqModel, serviceHours, quotes, customCatalogOptions]);

  const smartEquipmentCatalogOptions = useMemo<SmartComboboxOption<{ catalogKey: string }>[]>(() => {
    const opts: SmartComboboxOption<{ catalogKey: string }>[] = [];
    clientEquipments.forEach(eq => {
      opts.push({
        id: `client_eq_${eq.id}`,
        label: `${eq.brand} ${eq.model}${eq.serialNumber ? ` | Serie: ${eq.serialNumber}` : ''}`,
        sublabel: [eq.name, eq.capacity, eq.voltage].filter(Boolean).join(' • '),
        badge: 'Del Cliente',
        badgeTone: 'emerald',
        group: `⭐ Equipos Registrados de ${selectedClient?.name || 'Cliente'}`,
        keywords: `${eq.brand} ${eq.model} ${eq.serialNumber} ${eq.capacity} ${eq.name} ${eq.type || ''}`,
        data: { catalogKey: `client_eq_${eq.id}` }
      });
    });
    generalEquipmentCatalog.forEach(eq => {
      opts.push({
        id: `gen_eq_${eq.id}`,
        label: `${eq.brand} ${eq.model}${eq.serialNumber ? ` | Serie: ${eq.serialNumber}` : ''}`,
        sublabel: [eq.type || 'Equipo', eq.capacity, eq.voltage].filter(Boolean).join(' • '),
        badge: eq.type || 'Catálogo',
        badgeTone: 'slate',
        group: '🏢 Catálogo General de Equipos MVL',
        keywords: `${eq.brand} ${eq.model} ${eq.serialNumber} ${eq.capacity} ${eq.name} ${eq.type || ''}`,
        data: { catalogKey: `gen_eq_${eq.id}` }
      });
    });
    inventoryEquipmentProducts.forEach(inv => {
      opts.push({
        id: `inv_${inv.id}`,
        label: `${inv.brand ? `${inv.brand} - ` : ''}${inv.name}`,
        sublabel: `Código: ${inv.code} • Stock: ${inv.stock}`,
        badge: inv.stock > 0 ? `Stock: ${inv.stock}` : 'Almacén',
        badgeTone: inv.stock > 0 ? 'sky' : 'amber',
        rightText: inv.price ? `$${inv.price.toLocaleString('es-MX')}` : undefined,
        group: '📦 Productos & Unidades en Almacén',
        keywords: `${inv.brand || ''} ${inv.name} ${inv.code}`,
        data: { catalogKey: `inv_${inv.id}` }
      });
    });
    return opts;
  }, [clientEquipments, generalEquipmentCatalog, inventoryEquipmentProducts, selectedClient]);

  const smartBrandOptions = useMemo<SmartComboboxOption<string>[]>(() => {
    return knownBrandsList.map((b, i) => ({
      id: `br_${i}`,
      label: b,
      data: b
    }));
  }, [knownBrandsList]);

  const smartModelOptions = useMemo<SmartComboboxOption<{ model: string; eq?: Equipment }>[]>(() => {
    const opts: SmartComboboxOption<{ model: string; eq?: Equipment }>[] = [];
    const seen = new Set<string>();
    const brandLower = (eqBrand || '').trim().toLowerCase();

    // Prioritize equipment matching currently typed brand
    const sortedEq = [...equipment].sort((a, b) => {
      const aMatch = brandLower && a.brand.toLowerCase().includes(brandLower) ? 0 : 1;
      const bMatch = brandLower && b.brand.toLowerCase().includes(brandLower) ? 0 : 1;
      return aMatch - bMatch;
    });

    sortedEq.forEach(eq => {
      if (!eq.model) return;
      const key = `${eq.brand.toLowerCase()}_${eq.model.toLowerCase()}_${eq.serialNumber || ''}`;
      if (seen.has(key)) return;
      seen.add(key);
      const isSameBrand = Boolean(brandLower && eq.brand.toLowerCase().includes(brandLower));
      opts.push({
        id: `eqm_${eq.id}`,
        label: eq.model,
        sublabel: `${eq.brand}${eq.serialNumber ? ` • Serie: ${eq.serialNumber}` : ''}${eq.capacity ? ` • ${eq.capacity}` : ''}`,
        badge: isSameBrand ? eq.brand : undefined,
        badgeTone: 'sky',
        group: isSameBrand ? `Modelos ${eqBrand}` : 'Modelos Registrados',
        keywords: `${eq.brand} ${eq.model} ${eq.serialNumber} ${eq.capacity}`,
        data: { model: eq.model, eq }
      });
    });

    knownModelsList.forEach((m, i) => {
      if (!opts.some(o => o.label.toLowerCase() === m.toLowerCase())) {
        opts.push({ id: `km_${i}`, label: m, group: 'Catálogo / Productos', data: { model: m } });
      }
    });

    return opts;
  }, [equipment, eqBrand, knownModelsList]);

  const smartCapacityOptions = useMemo<SmartComboboxOption<string>[]>(() => {
    const set = new Set<string>([
      '10 HP', '15 HP', '20 HP', '25 HP', '30 HP', '40 HP', '50 HP', '60 HP', '75 HP', '100 HP', '125 HP', '150 HP',
      '1 TR', '1.5 TR', '2 TR', '3 TR', '5 TR', '7.5 TR', '10 TR', '15 TR', '20 TR', '100 CFM', '250 CFM', '500 CFM'
    ]);
    customCatalogOptions.filter(o => o.category === 'capacity').forEach(o => set.add(o.label));
    equipment.forEach(e => { if (e.capacity) set.add(e.capacity.trim()); });
    return Array.from(set).map((c, i) => ({ id: `cap_${i}`, label: c, data: c }));
  }, [equipment, customCatalogOptions]);

  const smartVoltageOptions = useMemo<SmartComboboxOption<string>[]>(() => {
    const set = new Set<string>([
      '110V 1F', '220V 1F', '220V 3F', '230/460V 3F', '440V 3F', '460V 3F', '480V 3F'
    ]);
    customCatalogOptions.filter(o => o.category === 'voltage').forEach(o => set.add(o.label));
    equipment.forEach(e => { if (e.voltage) set.add(e.voltage.trim()); });
    return Array.from(set).map((v, i) => ({ id: `vol_${i}`, label: v, data: v }));
  }, [equipment, customCatalogOptions]);

  interface SmartPartPayload {
    inventoryId?: string;
    description: string;
    brand: string;
    partNumber: string;
    price: number;
    unit: string;
    inStock: boolean;
    stockQty: number;
    deliveryTime: string;
  }

  const smartPartAndServiceOptions = useMemo<SmartComboboxOption<SmartPartPayload>[]>(() => {
    const opts: SmartComboboxOption<SmartPartPayload>[] = [];

    inventory.forEach(inv => {
      opts.push({
        id: `inv_${inv.id}`,
        label: inv.name,
        sublabel: `Código: ${inv.code}${inv.brand ? ` • Marca: ${inv.brand}` : ''}${inv.category ? ` • ${inv.category}` : ''}`,
        badge: inv.stock > 0 ? `Stock: ${inv.stock}` : 'Sobre Pedido',
        badgeTone: inv.stock > 0 ? 'emerald' : 'amber',
        rightText: `$${(inv.price || 0).toLocaleString('es-MX', { minimumFractionDigits: 2 })}`,
        group: '📦 Almacén / Inventario',
        keywords: `${inv.code} ${inv.brand || ''} ${inv.category || ''}`,
        data: {
          inventoryId: inv.id,
          description: inv.name,
          brand: inv.brand || '',
          partNumber: inv.code,
          price: inv.price || 0,
          unit: inv.unit || 'pza',
          inStock: inv.stock > 0,
          stockQty: inv.stock,
          deliveryTime: inv.stock > 0 ? 'Inmediata (Stock)' : '3 a 5 días (Sobre Pedido)'
        }
      });
    });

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
        keywords: `${kit.partNumber} ${kit.referenceCode || ''} ${kit.equipmentModel || ''}`,
        data: {
          description: kit.description,
          brand: eqBrand || kit.referenceCode || 'OEM',
          partNumber: kit.partNumber,
          price: priceVal,
          unit: kit.unit || 'KIT',
          inStock: (kit.stock || 0) > 0,
          stockQty: kit.stock || 0,
          deliveryTime: (kit.stock || 0) > 0 ? 'Inmediata (Stock)' : '2 a 3 semanas'
        }
      });
    });

    const serviceItems: SmartPartPayload[] = [
      { description: 'Mano de Obra Calificada - Mantenimiento Preventivo 2K', brand: 'MVL', partNumber: 'MDO-2K', price: 3200, unit: 'servicio', inStock: true, stockQty: 99, deliveryTime: 'Inmediata' },
      { description: 'Mano de Obra Calificada - Mantenimiento Preventivo 4K', brand: 'MVL', partNumber: 'MDO-4K', price: 4200, unit: 'servicio', inStock: true, stockQty: 99, deliveryTime: 'Inmediata' },
      { description: 'Mano de Obra Calificada - Mantenimiento Preventivo 6K', brand: 'MVL', partNumber: 'MDO-6K', price: 5096, unit: 'servicio', inStock: true, stockQty: 99, deliveryTime: 'Inmediata' },
      { description: 'Mano de Obra Calificada - Mantenimiento Mayor 8K', brand: 'MVL', partNumber: 'MDO-8K', price: 8500, unit: 'servicio', inStock: true, stockQty: 99, deliveryTime: 'Inmediata' },
      { description: 'Diagnóstico Técnico Electromecánico en Sitio', brand: 'MVL', partNumber: 'SERV-DIAG', price: 2800, unit: 'servicio', inStock: true, stockQty: 99, deliveryTime: 'Inmediata' },
      { description: 'Estudio de Termografía Infrarroja y Ultrasonido', brand: 'MVL', partNumber: 'SERV-PRED', price: 2600, unit: 'servicio', inStock: true, stockQty: 99, deliveryTime: 'Inmediata' },
      { description: 'Análisis Físico-Químico de Aceite en Laboratorio', brand: 'MVL', partNumber: 'SERV-ACEITE', price: 1850, unit: 'servicio', inStock: true, stockQty: 99, deliveryTime: '3 a 5 días' }
    ];
    serviceItems.forEach((srv, i) => {
      opts.push({
        id: `srv_${i}`,
        label: srv.description,
        sublabel: `Código: ${srv.partNumber} • ${srv.brand}`,
        badge: 'Servicio',
        badgeTone: 'sky',
        rightText: `$${srv.price.toLocaleString('es-MX', { minimumFractionDigits: 2 })}`,
        group: '⚡ Servicios & Mano de Obra MVL',
        keywords: `${srv.partNumber} servicio mano de obra`,
        data: srv
      });
    });

    return opts;
  }, [inventory, customerKits, quoteCurrency, eqBrand]);

  const smartPartNumberOptions = useMemo<SmartComboboxOption<SmartPartPayload>[]>(() => {
    return smartPartAndServiceOptions
      .filter(o => o.data?.partNumber)
      .map(o => ({
        ...o,
        id: `pn_${o.id}`,
        label: o.data!.partNumber,
        sublabel: `${o.data!.description}${o.data!.brand ? ` • ${o.data!.brand}` : ''}`,
        keywords: `${o.data!.partNumber} ${o.data!.description} ${o.data!.brand}`
      }));
  }, [smartPartAndServiceOptions]);

  const smartSupplyElectricalOptions = useMemo<SmartComboboxOption<{ description: string; price: number }>[]>(() => {
    const presets = [
      { description: 'Canalización con tubería conduit pared gruesa de 3/4" y soportería', price: 4800 },
      { description: 'Cableado eléctrico calibre 10 AWG THW-LS cobre antiflama', price: 3200 },
      { description: 'Interruptor termomagnético 3x40A en gabinete NEMA 1', price: 2650 },
      { description: 'Tubería de cobre rígido tipo L con aislamiento Armaflex elastomérico', price: 5400 },
      { description: 'Base metálica galvanizada con tacones antivibratorios', price: 1950 },
      { description: 'Mano de obra especializada de instalación, vacío y puesta en marcha', price: 6500 }
    ];
    const opts: SmartComboboxOption<{ description: string; price: number }>[] = presets.map((p, i) => ({
      id: `el_${i}`,
      label: p.description,
      badge: 'Instalación',
      badgeTone: 'sky',
      rightText: `$${p.price.toLocaleString('es-MX')}`,
      group: 'Partidas Frecuentes de Instalación',
      data: p
    }));
    customCatalogOptions
      .filter(o => o.category === 'electrical_material')
      .forEach(o => {
        opts.push({
          id: o.id,
          label: o.label,
          badge: 'Guardado BD',
          badgeTone: 'emerald',
          rightText: o.metadata?.price ? `$${Number(o.metadata.price).toLocaleString('es-MX')}` : undefined,
          group: 'Materiales Personalizados',
          data: { description: o.label, price: Number(o.metadata?.price) || 0 }
        });
      });
    inventory.forEach(inv => {
      opts.push({
        id: `el_inv_${inv.id}`,
        label: inv.name,
        sublabel: `Código: ${inv.code}${inv.brand ? ` • ${inv.brand}` : ''}`,
        badge: inv.stock > 0 ? `Stock: ${inv.stock}` : 'Almacén',
        badgeTone: inv.stock > 0 ? 'emerald' : 'slate',
        rightText: `$${(inv.price || 0).toLocaleString('es-MX')}`,
        group: 'Inventario / Materiales',
        data: { description: inv.name, price: inv.price || 0 }
      });
    });
    return opts;
  }, [inventory, customCatalogOptions]);

  // --- INLINE CREATE & AUTO-SAVE TO SUPABASE ON ENTER (ALL FIELDS) ---
  const handleQuickCreateClient = async (rawName: string): Promise<boolean> => {
    const name = rawName.trim();
    if (!name) return false;
    const existing = clients.find(c => c.name.trim().toLowerCase() === name.toLowerCase());
    if (existing) {
      setQuoteOrigin('registrado');
      handleClientChange(existing.id);
      return true;
    }

    const newClient: Client = {
      id: `c_${Date.now()}`,
      name,
      companyName: name,
      rfc: clientRfcInput.trim().toUpperCase() || '',
      email: clientEmail.trim() || selectedContactEmail.trim() || '',
      phone: clientWhatsapp.trim() || '',
      whatsapp: clientWhatsapp.trim() || '',
      address: selectedPlantAddress.trim() || '',
      city: 'León, Gto.',
      giro: crmGiro.trim() || 'Industrial',
      industryGiro: crmGiro.trim() || 'Industrial',
      plants: selectedPlantName.trim()
        ? [{ id: `p_${Date.now()}`, name: selectedPlantName.trim(), address: selectedPlantAddress.trim(), city: 'León, Gto.' }]
        : [],
      contacts: selectedContactName.trim()
        ? [{
            name: selectedContactName.trim(),
            role: selectedContactRole.trim() || 'Contacto',
            phone: clientWhatsapp.trim(),
            email: selectedContactEmail.trim() || clientEmail.trim(),
            isMainContact: true
          }]
        : []
    };

    setClients(prev => {
      const next = [newClient, ...prev];
      saveToStorage('mvl_clients', next);
      return next;
    });
    setSelectedClientId(newClient.id);
    setPublicClientName(newClient.name);
    setQuoteOrigin('registrado');

    await persistClientToSupabase(newClient);
    showInlineSaveToast(`Cliente "${newClient.name}" registrado y guardado automáticamente en Supabase.`);
    return true;
  };

  const handleQuickCreatePlant = async (rawPlant: string): Promise<boolean> => {
    const label = rawPlant.trim();
    if (!label) return false;
    setSelectedPlantName(label);

    if (selectedClient) {
      const exists = (selectedClient.plants || []).some(p => p.name.trim().toLowerCase() === label.toLowerCase());
      if (!exists) {
        const newPlantId = `p_${Date.now()}`;
        const updatedClient: Client = {
          ...selectedClient,
          plants: [
            ...(selectedClient.plants || []),
            { id: newPlantId, name: label, address: selectedPlantAddress.trim() || selectedClient.address || '', city: selectedClient.city || 'León, Gto.' }
          ]
        };
        setClients(prev => {
          const next = prev.map(c => (c.id === updatedClient.id ? updatedClient : c));
          saveToStorage('mvl_clients', next);
          return next;
        });
        setSelectedPlantId(newPlantId);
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
    setSelectedContactName(label);

    if (selectedClient) {
      const exists = (selectedClient.contacts || []).some(ct => ct.name.trim().toLowerCase() === label.toLowerCase());
      if (!exists) {
        const updatedClient: Client = {
          ...selectedClient,
          contacts: [
            ...(selectedClient.contacts || []),
            {
              name: label,
              role: selectedContactRole.trim() || 'Contacto',
              phone: clientWhatsapp.trim() || selectedClient.phone || '',
              email: selectedContactEmail.trim() || clientEmail.trim() || selectedClient.email || '',
              isMainContact: (selectedClient.contacts || []).length === 0
            }
          ]
        };
        setClients(prev => {
          const next = prev.map(c => (c.id === updatedClient.id ? updatedClient : c));
          saveToStorage('mvl_clients', next);
          return next;
        });
        await persistClientToSupabase(updatedClient);
        showInlineSaveToast(`Contacto "${label}" guardado en "${selectedClient.name}" (Supabase).`);
        return true;
      }
    }

    await persistCustomCatalogOptionToSupabase('contact', label, {
      email: selectedContactEmail.trim() || clientEmail.trim(),
      phone: clientWhatsapp.trim()
    });
    showInlineSaveToast(`Contacto "${label}" guardado en el catálogo de Supabase.`);
    return true;
  };

  const handleQuickCreateEquipment = async (rawLabel: string, explicitModelOnly = false): Promise<boolean> => {
    const label = rawLabel.trim();
    if (!label) return false;

    const parts = label.split(/\s+/);
    const brand = explicitModelOnly
      ? (eqBrand.trim() || 'Multimarca')
      : (eqBrand.trim() || parts[0] || 'Multimarca');
    const model = explicitModelOnly
      ? label
      : (parts.length > 1 ? parts.slice(1).join(' ') : label);

    const newEq: Equipment = {
      id: `eq_${Date.now()}`,
      clientId: selectedClientId || 'general_catalog',
      plantId: selectedPlantId || selectedClient?.plants?.[0]?.id || '',
      name: `${brand} ${model}`.trim(),
      brand,
      model,
      serialNumber: eqSerial.trim() || '',
      capacity: eqCapacity.trim() || '',
      voltage: eqVoltage.trim() || '',
      oilType: 'Sintético S-460',
      filtersRequired: 'Kit estándar',
      status: 'active',
      lastMaintenance: new Date().toISOString().split('T')[0],
      nextMaintenance: new Date(Date.now() + 90 * 86400000).toISOString().split('T')[0],
      engineHours: 0,
      type:
        eqType === 'Compresor'
          ? 'compresor'
          : eqType === 'Secador'
          ? 'secador'
          : eqType === 'Aire Acondicionado'
          ? 'aire_acondicionado'
          : 'otros',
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

    setSelectedEquipmentId(`client_eq_${newEq.id}`);
    setEqBrand(brand);
    setEqModel(model);
    if (!explicitModelOnly) {
      setEquipmentCatalogQuery(newEq.name);
    }

    await persistEquipmentToSupabase(newEq);
    showInlineSaveToast(`Equipo "${newEq.name}" registrado y guardado en Supabase (equipment).`);
    return true;
  };

  const handleQuickCreateInventoryRecord = async (params: {
    description: string;
    brand?: string;
    partNumber?: string;
    price?: number;
    unit?: string;
    onCreated?: (item: InventoryItem) => void;
  }): Promise<boolean> => {
    const desc = params.description.trim();
    if (!desc) return false;
    const partCode = (params.partNumber?.trim() || `REF-${Date.now().toString().slice(-5)}`).toUpperCase();

    const existing = inventory.find(
      i => i.name.trim().toLowerCase() === desc.toLowerCase() || i.code.trim().toUpperCase() === partCode
    );
    if (existing) {
      params.onCreated?.(existing);
      return true;
    }

    const newItem: InventoryItem = {
      id: `inv_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      code: partCode,
      name: desc,
      category: 'otros',
      brand: params.brand?.trim() || 'MVL',
      partNumber: partCode,
      stock: 0,
      minStock: 1,
      price: Number(params.price) || 0,
      unit: params.unit || 'pza'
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

    params.onCreated?.(newItem);
    await persistInventoryItemToSupabase(newItem);
    showInlineSaveToast(`Producto "${desc}" (${partCode}) guardado en Inventario de Supabase.`);
    return true;
  };

  const handleQuickCreateCatalogOption = async (
    category: CustomCatalogCategory,
    label: string,
    friendlyName: string,
    metadata?: Record<string, any>
  ): Promise<boolean> => {
    const clean = label.trim();
    if (!clean) return false;
    await persistCustomCatalogOptionToSupabase(category, clean, metadata);
    showInlineSaveToast(`${friendlyName} "${clean}" guardado en Supabase.`);
    return true;
  };

  const handleSaveClientRfcOnEnter = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const cleanRfc = clientRfcInput.trim().toUpperCase();
    if (!cleanRfc || !selectedClient) return;
    const updatedClient: Client = { ...selectedClient, rfc: cleanRfc };
    setClients(prev => {
      const next = prev.map(c => (c.id === updatedClient.id ? updatedClient : c));
      saveToStorage('mvl_clients', next);
      return next;
    });
    await persistClientToSupabase(updatedClient);
    showInlineSaveToast(`RFC "${cleanRfc}" guardado en "${selectedClient.name}" (Supabase).`);
  };

  const handleSaveClientFieldOnEnter = async (
    e: React.KeyboardEvent<HTMLInputElement>,
    field: 'address' | 'email' | 'phone',
    rawValue: string
  ) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const cleanVal = rawValue.trim();
    if (!cleanVal || !selectedClient) return;
    const updatedClient: Client = {
      ...selectedClient,
      ...(field === 'address' ? { address: cleanVal } : {}),
      ...(field === 'email' ? { email: cleanVal } : {}),
      ...(field === 'phone' ? { phone: cleanVal, whatsapp: cleanVal } : {})
    };
    setClients(prev => {
      const next = prev.map(c => (c.id === updatedClient.id ? updatedClient : c));
      saveToStorage('mvl_clients', next);
      return next;
    });
    await persistClientToSupabase(updatedClient);
    const labelMap = { address: 'Domicilio', email: 'Correo electrónico', phone: 'Teléfono / WhatsApp' };
    showInlineSaveToast(`${labelMap[field]} actualizado en "${selectedClient.name}" (Supabase).`);
  };

  const handleSaveEqSerialOnEnter = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const cleanSn = eqSerial.trim();
    if (!cleanSn) return;
    const cleanEqId = selectedEquipmentId.replace(/^(client_eq_|gen_eq_)/, '');
    const targetEq = equipment.find(eq => eq.id === cleanEqId);
    if (!targetEq) return;
    const updatedEq: Equipment = { ...targetEq, serialNumber: cleanSn };
    if (setEquipment) {
      setEquipment(prev => {
        const next = prev.map(eq => (eq.id === updatedEq.id ? updatedEq : eq));
        saveToStorage('mvl_equipment', next);
        return next;
      });
    }
    await persistEquipmentToSupabase(updatedEq);
    showInlineSaveToast(`No. de Serie "${cleanSn}" actualizado en "${updatedEq.name}" (Supabase).`);
  };

  // Handler for selecting an equipment or product from the catalog
  const handleEquipmentCatalogSelect = (val: string) => {
    if (val === '__NEW_EQUIPMENT_BRAND__') {
      setNewEqBrand(eqBrand || '');
      setNewEqModel(eqModel || '');
      setShowNewEquipmentModal(true);
      return;
    }
    if (val === '__CUSTOM_MANUAL__') {
      setSelectedEquipmentId('__CUSTOM_MANUAL__');
      return;
    }
    setSelectedEquipmentId(val);

    if (val.startsWith('client_eq_') || val.startsWith('gen_eq_')) {
      const rawId = val.replace('client_eq_', '').replace('gen_eq_', '');
      const found = equipment.find(e => e.id === rawId);
      if (found) {
        setEqBrand(found.brand || '');
        setEqModel(found.model || '');
        setEqSerial(found.serialNumber || '');
        setEqCapacity(found.capacity || '');
        setEqVoltage(found.voltage || '220V 3F');
        if (found.type === 'compresor' || found.name?.toLowerCase().includes('compresor')) setEqType('Compresor');
        else if (found.type === 'secador' || found.name?.toLowerCase().includes('secador')) setEqType('Secador');
        else if (found.type === 'aire_acondicionado' || found.name?.toLowerCase().includes('aire')) setEqType('Aire Acondicionado');
        else setEqType('Otros');
        if (found.dataPlatePhotoUrl) setDataPlatePhotoUrl(found.dataPlatePhotoUrl);
        if (found.manualPdfUrl) setManualPdfUrl(found.manualPdfUrl);
        setEquipmentCatalogQuery(`${found.brand} ${found.model}${found.serialNumber ? ` | Serie: ${found.serialNumber}` : ''}`);
      }
    } else if (val.startsWith('inv_')) {
      const rawId = val.replace('inv_', '');
      const foundInv = inventory.find(i => i.id === rawId);
      if (foundInv) {
        if (foundInv.brand) setEqBrand(foundInv.brand);
        setEqModel(foundInv.name);
        setEqSerial(foundInv.code || '');
        if (foundInv.name.toLowerCase().includes('secador')) setEqType('Secador');
        else if (foundInv.name.toLowerCase().includes('aire')) setEqType('Aire Acondicionado');
        else if (foundInv.name.toLowerCase().includes('compresor')) setEqType('Compresor');
        else setEqType('Otros');
        setEquipmentCatalogQuery(`${foundInv.brand ? `${foundInv.brand} - ` : ''}${foundInv.name}`);
      }
    }
  };

  // Handle client selection change: update selected equipment, plant and contact (no hardcoded sample fallbacks)
  const handleClientChange = (clientId: string) => {
    setSelectedClientId(clientId);
    setSelectedEquipmentId('');
    const foundClient = clients.find(c => c.id === clientId);
    if (foundClient) {
      setPublicClientName(foundClient.name || '');
      setClientRfcInput(foundClient.rfc || '');
      const buildAddr = (addr?: string, city?: string) =>
        [addr?.trim(), city?.trim()].filter(Boolean).join(', ');
      if (foundClient.plants && foundClient.plants.length > 0) {
        setSelectedPlantId(foundClient.plants[0].id);
        setSelectedPlantName(foundClient.plants[0].name);
        setSelectedPlantAddress(
          buildAddr(foundClient.plants[0].address, foundClient.plants[0].city) ||
            buildAddr(foundClient.address, foundClient.city)
        );
      } else {
        setSelectedPlantId('');
        setSelectedPlantName('');
        setSelectedPlantAddress(buildAddr(foundClient.address, foundClient.city));
      }

      if (foundClient.contacts && foundClient.contacts.length > 0) {
        const firstContact = foundClient.contacts.find(c => c.isMainContact) || foundClient.contacts[0];
        setSelectedContactName(firstContact.name || '');
        setSelectedContactRole(firstContact.role || '');
        setSelectedContactEmail(firstContact.email || foundClient.email || '');
        setClientWhatsapp(foundClient.whatsapp || firstContact.phone || foundClient.phone || '');
        setClientEmail(firstContact.email || foundClient.email || '');
      } else {
        setSelectedContactName('');
        setSelectedContactRole('');
        setSelectedContactEmail(foundClient.email || '');
        setClientWhatsapp(foundClient.whatsapp || foundClient.phone || '');
        setClientEmail(foundClient.email || '');
      }
    }

    const clientEqs = equipment.filter(eq => eq.clientId === clientId);
    if (clientEqs.length > 0) {
      const firstEq = clientEqs[0];
      setSelectedEquipmentId(`client_eq_${firstEq.id}`);
      setEquipmentCatalogQuery(`${firstEq.brand} ${firstEq.model}${firstEq.serialNumber ? ` | Serie: ${firstEq.serialNumber}` : ''}`);
      setEqBrand(firstEq.brand || '');
      setEqModel(firstEq.model || '');
      setEqSerial(firstEq.serialNumber || '');
      setEqCapacity(firstEq.capacity || '');
      setEqVoltage(firstEq.voltage || '');
      if (firstEq.type === 'compresor') setEqType('Compresor');
      else if (firstEq.type === 'secador') setEqType('Secador');
      else if (firstEq.type === 'aire_acondicionado') setEqType('Aire Acondicionado');
    } else {
      setEquipmentCatalogQuery('');
      setEqBrand('');
      setEqModel('');
      setEqSerial('');
      setEqCapacity('');
      setEqVoltage('');
    }
  };

  // Handle equipment dropdown selection for client
  const handleSelectClientEquipment = (eqId: string) => {
    if (eqId === '__new__') {
      setShowNewEquipmentModal(true);
      return;
    }
    setSelectedEquipmentId(eqId);
    const found = equipment.find(e => e.id === eqId);
    if (found) {
      setEqBrand(found.brand);
      setEqModel(found.model);
      setEqSerial(found.serialNumber || '');
      setEqCapacity(found.capacity || '');
      setEqVoltage(found.voltage || '220V 3F');
      if (found.type === 'compresor') setEqType('Compresor');
      else if (found.type === 'secador') setEqType('Secador');
      else if (found.type === 'aire_acondicionado') setEqType('Aire Acondicionado');
      if (found.dataPlatePhotoUrl) setDataPlatePhotoUrl(found.dataPlatePhotoUrl);
    }
  };

  // Save new equipment or brand from modal into unified DB (General Catalog or Client Specific)
  const handleSaveNewEquipmentModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEqBrand.trim()) {
      alert('Por favor especifica al menos la Marca del producto o equipo.');
      return;
    }

    const finalTypeDisplay = newEqType === 'Otros' && newEqCustomType.trim() ? newEqCustomType.trim() : newEqType;
    const finalModel = newEqModel.trim() || 'Modelo Estándar';

    const isClientTarget = newEqTarget === 'client' && Boolean(selectedClientId);
    const targetClientId = isClientTarget ? selectedClientId : (selectedClientId || 'general_catalog');

    const newEquipmentItem: Equipment = {
      id: 'eq_' + Date.now(),
      clientId: targetClientId,
      plantId: selectedClient?.plants?.[0]?.id || 'p_1',
      name: `${newEqBrand.trim()} ${finalModel} (${finalTypeDisplay})`,
      brand: newEqBrand.trim(),
      model: finalModel,
      serialNumber: newEqSerial.trim() || `SN-${Date.now().toString().slice(-4)}`,
      capacity: newEqCapacity.trim() || 'N/A',
      voltage: newEqVoltage || '220V 3F',
      filtersRequired: newEqFilters.trim() || 'Kit estándar',
      engineHours: newEqHours || 1000,
      oilType: newEqOil.trim() || 'Sintético S-460',
      lastMaintenance: new Date().toISOString().split('T')[0],
      nextMaintenance: new Date(Date.now() + 90 * 86400000).toISOString().split('T')[0],
      status: 'active',
      type: newEqType === 'Compresor' ? 'compresor' : newEqType === 'Secador' ? 'secador' : newEqType === 'Aire Acondicionado' ? 'aire_acondicionado' : 'otros',
      dataPlatePhotoUrl: newEqPhotoUrl || undefined,
      manualPdfUrl: newEqManualPdfUrl || undefined
    };

    if (setEquipment) {
      setEquipment(prev => {
        const updated = [newEquipmentItem, ...prev];
        saveToStorage('mvl_equipment', updated);
        return updated;
      });
    }

    // Persist new equipment to Supabase cloud
    persistEquipmentToSupabase(newEquipmentItem).catch(err => console.warn('Error syncing equipment:', err));

    // Auto-select for current quote and populate all fields
    const selectKey = isClientTarget ? `client_eq_${newEquipmentItem.id}` : `gen_eq_${newEquipmentItem.id}`;
    setSelectedEquipmentId(selectKey);
    setEqBrand(newEquipmentItem.brand);
    setEqModel(newEquipmentItem.model);
    setEqSerial(newEquipmentItem.serialNumber);
    setEqCapacity(newEquipmentItem.capacity);
    setEqVoltage(newEquipmentItem.voltage);
    setEqType(newEqType);
    if (newEqPhotoUrl) setDataPlatePhotoUrl(newEqPhotoUrl);
    if (newEqManualPdfUrl) setManualPdfUrl(newEqManualPdfUrl);

    // Reset modal
    setNewEqBrand('');
    setNewEqModel('');
    setNewEqSerial('');
    setNewEqCapacity('');
    setNewEqCustomType('');
    setNewEqPhotoUrl(null);
    setNewEqManualPdfUrl(null);
    setShowNewEquipmentModal(false);
  };

  // Cargar automáticamente todas las refacciones y kits sugeridos para la máquina
  const handleLoadAllRecommendedParts = () => {
    if (linkedCustomerKitItems.length === 0) return;
    const newItems: QuoteItem[] = linkedCustomerKitItems.map((kitItem, i) => {
      const priceMxn = kitItem.currency === 'USD' ? Math.round(kitItem.price * 20) : kitItem.price;
      return {
        partida: standardItems.length + i + 1,
        description: kitItem.description,
        brand: eqBrand || kitItem.clientName || 'OEM',
        quantity: 1,
        unit: kitItem.unit || 'pza',
        partNumber: kitItem.partNumber,
        catalogPrice: priceMxn,
        total: priceMxn,
        deliveryTime: (kitItem.stock || 0) > 0 ? 'Inmediata (Stock)' : '3 a 5 días (Sobre Pedido)',
        inStock: (kitItem.stock || 0) > 0,
        stockQty: kitItem.stock || 5
      };
    });
    setStandardItems(prev => [...prev, ...newItems]);
  };

  // Guardar nuevo cliente desde modal CRM dentro de la cotización sin perder el borrador
  const handleSaveQuickClientCrm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!crmNewClientName.trim()) return;

    const newPlantId = 'p_' + Date.now();
    const newClientId = 'cl_' + Date.now();
    const newPlantAddressFull = crmNewClientAddress.trim() 
      ? `${crmNewClientAddress.trim()}, ${crmNewClientCity.trim()}`
      : crmNewClientCity.trim() || 'León, Guanajuato';

    const newC: Client = {
      id: newClientId,
      name: crmNewClientName.trim(),
      companyName: crmNewClientCompany.trim() || crmNewClientName.trim(),
      company: crmNewClientCompany.trim() || crmNewClientName.trim(),
      rfc: (crmNewClientRfc.trim() || 'XAXX010101000').toUpperCase(),
      email: crmNewClientEmail.trim() || 'contacto@empresa.com',
      phone: crmNewClientPhone.trim() || '477-000-0000',
      address: newPlantAddressFull,
      city: crmNewClientCity.trim() || 'León, Gto.',
      industryGiro: crmNewClientGiro.trim() || 'Industrial / Manufactura',
      giro: crmNewClientGiro.trim() || 'Industrial / Manufactura',
      plants: [
        {
          id: newPlantId,
          name: crmNewPlantName.trim() || 'Planta Principal',
          address: newPlantAddressFull,
          city: crmNewClientCity.trim() || 'León, Gto.',
          active: true
        }
      ],
      contacts: [
        {
          name: crmNewContactName.trim() || crmNewClientName.trim(),
          role: crmNewContactRole.trim() || 'Gerente de Mantenimiento',
          phone: crmNewClientPhone.trim(),
          email: crmNewClientEmail.trim(),
          isMainContact: true
        }
      ]
    };

    setClients(prev => {
      const updated = [newC, ...prev];
      saveToStorage('mvl_clients', updated);
      return updated;
    });

    // Sincronizar inmediatamente con Supabase en la nube
    persistClientToSupabase(newC).catch(err => console.warn('Sync client error:', err));

    // Seleccionar de inmediato en la cotización activa
    setSelectedClientId(newC.id);
    setQuoteOrigin('registrado');
    setSelectedPlantId(newPlantId);
    setSelectedPlantName(crmNewPlantName.trim() || 'Planta Principal');
    setSelectedPlantAddress(newPlantAddressFull);
    setSelectedContactName(crmNewContactName.trim() || crmNewClientName.trim());
    setSelectedContactRole(crmNewContactRole.trim() || 'Gerente de Mantenimiento');
    setSelectedContactEmail(crmNewClientEmail.trim());
    setClientWhatsapp(crmNewClientPhone.trim());
    setClientEmail(crmNewClientEmail.trim());
    setCrmGiro(crmNewClientGiro.trim());

    // Limpiar y cerrar modal
    setCrmNewClientName('');
    setCrmNewClientCompany('');
    setCrmNewClientRfc('');
    setCrmNewClientAddress('');
    setCrmNewClientPhone('');
    setCrmNewClientEmail('');
    setCrmNewContactName('');
    setShowNewClientCrmModal(false);
  };

  // Inline Row Updating Helpers (editable direct/indirect costs)
  const handleUpdateStandardItem = (index: number, field: keyof QuoteItem, value: any) => {
    setStandardItems(prev => {
      const copy = [...prev];
      const target = { ...copy[index], [field]: value };
      if (field === 'quantity' || field === 'catalogPrice') {
        const qty = field === 'quantity' ? Number(value) : target.quantity;
        const price = field === 'catalogPrice' ? Number(value) : target.catalogPrice;
        target.total = Number((qty * price).toFixed(2));
      }
      copy[index] = target;
      return copy;
    });
  };

  const handleUpdateSupplyEquipmentItem = (index: number, field: keyof QuoteItem, value: any) => {
    setSupplyEquipmentItems(prev => {
      const copy = [...prev];
      const target = { ...copy[index], [field]: value };
      if (field === 'quantity' || field === 'catalogPrice') {
        const qty = field === 'quantity' ? Number(value) : target.quantity;
        const price = field === 'catalogPrice' ? Number(value) : target.catalogPrice;
        target.total = Number((qty * price).toFixed(2));
      }
      copy[index] = target;
      return copy;
    });
  };

  const handleUpdateSupplyElectricalItem = (index: number, field: keyof QuoteItem, value: any) => {
    setSupplyElectricalItems(prev => {
      const copy = [...prev];
      const target = { ...copy[index], [field]: value };
      if (field === 'quantity' || field === 'catalogPrice') {
        const qty = field === 'quantity' ? Number(value) : target.quantity;
        const price = field === 'catalogPrice' ? Number(value) : target.catalogPrice;
        target.total = Number((qty * price).toFixed(2));
      }
      copy[index] = target;
      return copy;
    });
  };

  const handleUpdatePolicyItem = (index: number, field: keyof QuoteItem, value: any) => {
    setPolicyItems(prev => {
      const copy = [...prev];
      const target = { ...copy[index], [field]: value };
      if (field === 'quantity' || field === 'catalogPrice') {
        const qty = field === 'quantity' ? Number(value) : target.quantity;
        const price = field === 'catalogPrice' ? Number(value) : target.catalogPrice;
        target.total = Number((qty * price * policyVisitsPerYear).toFixed(2));
      }
      copy[index] = target;
      return copy;
    });
  };

  const handlePolicyVisitsChange = (newVisits: number) => {
    setPolicyVisitsPerYear(newVisits);
    setPolicyItems(prev => prev.map(item => ({
      ...item,
      total: Number((item.quantity * item.catalogPrice * newVisits).toFixed(2))
    })));
  };

  const handleAddPolicyItem = () => {
    if (!newPolicyDesc.trim()) return;
    const qty = newPolicyQty || 1;
    const price = newPolicyPricePerVisit || 0;
    const total = qty * price * policyVisitsPerYear;
    const newItem: QuoteItem = {
      partida: policyItems.length + 1,
      description: `${newPolicyDesc.trim()} (${newPolicyRange} - Prioridad ${newPolicyPriority.toUpperCase()})`,
      brand: newPolicyBrand.trim() || 'MVL / Clima',
      quantity: qty,
      unit: 'servicio',
      priority: newPolicyPriority,
      trRange: newPolicyRange,
      partNumber: `POL-0${policyItems.length + 1}`,
      catalogPrice: price,
      total,
      deliveryTime: 'A programar',
      inStock: true
    };
    setPolicyItems(prev => [...prev, newItem]);
    setNewPolicyDesc('');
  };

  const handleQuickAddPolicyPreset = (preset: { desc: string; tr: string; priority: 'alta' | 'baja'; price: number; brand?: string }) => {
    const qty = 1;
    const total = qty * preset.price * policyVisitsPerYear;
    const newItem: QuoteItem = {
      partida: policyItems.length + 1,
      description: `${preset.desc} (${preset.tr} - Prioridad ${preset.priority.toUpperCase()})`,
      brand: preset.brand || 'MVL / Clima',
      quantity: qty,
      unit: 'servicio',
      priority: preset.priority,
      trRange: preset.tr,
      partNumber: `POL-0${policyItems.length + 1}`,
      catalogPrice: preset.price,
      total,
      deliveryTime: 'A programar',
      inStock: true
    };
    setPolicyItems(prev => [...prev, newItem]);
  };

  // Add custom row on the fly
  const handleAddCustomRow = (tableType: 'standard' | 'supply_eq' | 'supply_elec' | 'policy') => {
    const newItem: QuoteItem = {
      partida: 1,
      description: 'Partida / Servicio Personalizado',
      brand: 'MVL',
      quantity: 1,
      unit: 'pza',
      partNumber: 'S/N',
      catalogPrice: 0,
      total: 0,
      deliveryTime: 'Inmediata',
      inStock: true
    };

    if (tableType === 'standard') {
      setStandardItems(prev => [...prev, { ...newItem, partida: prev.length + 1 }]);
    } else if (tableType === 'supply_eq') {
      setSupplyEquipmentItems(prev => [...prev, { ...newItem, partida: prev.length + 1 }]);
    } else if (tableType === 'supply_elec') {
      setSupplyElectricalItems(prev => [...prev, { ...newItem, partida: prev.length + 1 }]);
    } else if (tableType === 'policy') {
      setPolicyItems(prev => [...prev, { ...newItem, partida: prev.length + 1, unit: 'servicio' }]);
    }
  };

  // Edit existing quote: populate all state faithfully without inventing sample data
  const handleEditQuote = (q: Quote) => {
    setEditingQuoteId(q.id);
    setDraftSavedNotice(null);
    setQuoteCategory(q.quoteCategory || 'standard');
    setSupplyType(q.supplyType || q.supplyInstallationDetails?.supplyType || 'suministro_instalacion');
    setMaterialDescription(q.materialDescription || q.supplyInstallationDetails?.materialDescription || '');
    setQuoteOrigin(q.quoteOrigin || 'registrado');
    setQuoteType(q.quoteType || 'vendedor');
    setSelectedClientId(q.clientId && clients.some(c => c.id === q.clientId) ? q.clientId : '');
    setPublicClientName(q.publicClientName || q.clientName || '');
    setClientRfcInput(q.clientRfc || '');
    setConcept(q.concept || '');
    setAgentName(q.agentName || loggedUserName || 'Asesor MVL');
    setSelectedPlantName(q.plantName || '');
    setSelectedPlantAddress(q.plantAddress || q.clientAddress || '');
    setSelectedContactName(q.contactName || '');
    setSelectedContactRole(q.contactRole || '');
    setSelectedContactEmail(q.contactEmail || '');
    setCrmGiro(q.crmGiro || '');
    setClientWhatsapp(q.whatsapp || '');
    setClientEmail(q.clientEmail || q.contactEmail || '');
    setManualDeliveryTime(q.deliveryLeadTime || '');
    if (q.discountType === 'amount' || (q.discountAmount && !q.discountRequested)) {
      setDiscountType('amount');
      setDiscountFixedAmount(Number(q.discountAmount) || 0);
      setDiscountPercent(0);
    } else {
      setDiscountType('percent');
      setDiscountPercent(Number(q.discountRequested) || 0);
      setDiscountFixedAmount(0);
    }
    setCommercialConditions(q.commercialConditions || DEFAULT_COMMERCIAL_CONDITIONS);
    setScopeNotes(q.scopeNotes || DEFAULT_SCOPE_NOTES);
    setQuoteStatus(q.status || 'pendiente_revision');
    setQuoteCurrency(q.currency || 'MXN');
    
    if (q.issuerPartnerId) {
      setSelectedPartnerId(q.issuerPartnerId);
    }
    if (q.serviceTypeCategory) {
      setServiceTypeCategory(q.serviceTypeCategory);
    }
    if (q.serviceHours) {
      setServiceHours(q.serviceHours as any);
    }
    if (q.equipmentDetails) {
      setEqBrand(q.equipmentDetails.brand || '');
      setEqModel(q.equipmentDetails.model || '');
      setEqSerial(q.equipmentDetails.serialNumber || '');
      setEqCapacity(q.equipmentDetails.capacity || '');
      setEqVoltage(q.equipmentDetails.voltage || '');
      if (q.equipmentDetails.equipmentType) {
        setEqType(q.equipmentDetails.equipmentType);
      }
    } else {
      setEqBrand('');
      setEqModel('');
      setEqSerial('');
      setEqCapacity('');
      setEqVoltage('');
    }
    if (q.itemsTable && q.itemsTable.length > 0) {
      if (q.quoteCategory === 'poliza') {
        setPolicyItems(q.itemsTable);
        setStandardItems([]);
      } else {
        setStandardItems(q.itemsTable);
        setPolicyItems([]);
      }
    } else if (q.items && q.items.length > 0) {
      setStandardItems(q.items);
    } else {
      setStandardItems([]);
      setPolicyItems([]);
    }
    if (q.supplyInstallationDetails) {
      setSupplyEquipmentItems(q.supplyInstallationDetails.equipmentItems || []);
      setSupplyElectricalItems(q.supplyInstallationDetails.electricalItems || []);
    } else {
      setSupplyEquipmentItems([]);
      setSupplyElectricalItems([]);
    }
    if (q.policyDetails) {
      setPolicyType(q.policyDetails.policyType || 'poliza_a');
      setPolicyVisitsPerYear(q.policyDetails.visitsPerYear || 3);
    }
    setDataPlatePhotoUrl(q.equipmentPlatePhotoUrl || null);
    setManualPdfUrl(q.equipmentManualPdfUrl || null);
    if (q.corporateSignature && typeof q.corporateSignature === 'object') {
      setCorporateSignature(q.corporateSignature);
    } else {
      setCorporateSignature(loadLocalUserSignature(usernameKey, activeLoggedUser));
    }

    setActiveView('new_quote');
  };

  const handleCancelEdit = () => {
    setEditingQuoteId(null);
    setDraftSavedNotice(null);
    if (loggedUserName) {
      setAgentName(loggedUserName);
    }
    setActiveView('list');
  };

  // Rejection confirmation
  const handleConfirmReject = () => {
    if (!showRejectModalQuote) return;
    const reason = rejectionReasonInput.trim() || 'Rechazada por el cliente (fuera de presupuesto / cancelado)';
    const updated = quotes.map(q => {
      if (q.id === showRejectModalQuote.id) {
        return {
          ...q,
          status: 'rejected' as const,
          rejectionReason: reason
        };
      }
      return q;
    });
    setQuotes(updated);
    saveToStorage('mvl_quotes', updated);
    setShowRejectModalQuote(null);
    setRejectionReasonInput('');
  };

  // Live Inventory Matching suggestions when typing description or part number
  const inventoryMatches = useMemo(() => {
    if (!customItemDesc && !customItemPartNo) return [];
    const query = (customItemDesc || customItemPartNo).toLowerCase().trim();
    if (query.length < 2) return [];
    return inventory.filter(i => 
      i.name.toLowerCase().includes(query) || 
      i.code.toLowerCase().includes(query) ||
      (i.compatibleCodes && i.compatibleCodes.some(c => c.code.toLowerCase().includes(query)))
    ).slice(0, 5);
  }, [customItemDesc, customItemPartNo, inventory]);

  // Auto-linked inventory items specifically matching current equipment brand, model or type
  const autoLinkedInventory = useMemo(() => {
    if (!inventory || inventory.length === 0) return [];
    const brandLower = (eqBrand || '').toLowerCase().trim();
    const modelLower = (eqModel || '').toLowerCase().trim();
    const typeLower = (eqType || '').toLowerCase().trim();

    const matches = inventory.filter(item => {
      const itemBrand = (item.brand || '').toLowerCase();
      const itemName = item.name.toLowerCase();
      const itemCategory = (item.category || '').toLowerCase();

      if (brandLower && (itemBrand.includes(brandLower) || itemName.includes(brandLower))) return true;
      if (modelLower && modelLower.length > 2 && itemName.includes(modelLower)) return true;
      if (typeLower.includes('compresor') && (itemCategory.includes('filtro') || itemCategory.includes('aceite') || itemCategory.includes('valvula') || itemName.includes('compresor') || itemName.includes('aceite'))) {
        return true;
      }
      if (typeLower.includes('secador') && (itemName.includes('secador') || itemName.includes('filtro linea') || itemName.includes('purga') || itemCategory.includes('filtro'))) {
        return true;
      }
      if (typeLower.includes('aire') && (itemName.includes('gas') || itemName.includes('refrigerante') || itemName.includes('filtro') || itemName.includes('contactor'))) {
        return true;
      }
      return false;
    });

    if (matches.length > 0) return matches.slice(0, 8);
    return inventory.slice(0, 6);
  }, [inventory, eqBrand, eqModel, eqType]);

  const handleQuickAddInventoryItem = (inv: InventoryItem) => {
    const newItem: QuoteItem = {
      partida: standardItems.length + 1,
      description: inv.name,
      brand: inv.brand || (inv.code.startsWith('K') ? 'Kaeser' : eqBrand || 'MVL'),
      quantity: 1,
      unit: inv.unit || 'pza',
      partNumber: inv.code,
      catalogPrice: inv.price || 0,
      total: inv.price || 0,
      deliveryTime: inv.stock > 0 ? 'Inmediata (Stock)' : '3 a 5 días (Sobre Pedido)',
      inStock: inv.stock > 0,
      stockQty: inv.stock
    };
    setStandardItems(prev => [...prev, newItem]);
  };

  // Auto-calculated Delivery Time based on item stock status
  const calculatedDeliveryTime = useMemo(() => {
    if (deliveryLeadTimeOption === 'inmediato') return 'Inmediata (En Stock Almacén)';
    if (deliveryLeadTimeOption === 'sobre_pedido') return '3 a 5 días hábiles (Sobre Pedido)';
    if (deliveryLeadTimeOption === 'manual') return manualDeliveryTime || 'A convenir';

    const currentItems = quoteCategory === 'standard' || quoteCategory === 'personalizado' ? standardItems :
                         quoteCategory === 'poliza' ? policyItems :
                         [...supplyEquipmentItems, ...supplyElectricalItems];
    
    const hasOutOfStock = currentItems.some(i => i.inStock === false || (i.stockQty !== undefined && i.stockQty < i.quantity));
    return hasOutOfStock ? '3 a 5 días hábiles (Piezas sobre pedido)' : 'Entrega Inmediata (Stock en Almacén)';
  }, [deliveryLeadTimeOption, manualDeliveryTime, quoteCategory, standardItems, policyItems, supplyEquipmentItems, supplyElectricalItems]);

  // Select Item from Inventory Match
  const handleSelectInventoryMatch = (invItem: InventoryItem) => {
    setCustomItemDesc(invItem.name);
    setCustomItemPartNo(invItem.code);
    setCustomItemPrice(invItem.price || 0);
    setCustomItemBrand(invItem.brand || '');
    setCustomItemUnit(invItem.unit || 'pza');
    setSelectedInventoryId(invItem.id);
  };

  // Handle Add Item from Catalog/Inventory
  const handleAddPartFromInventory = () => {
    if (selectedInventoryId) {
      const invItem = inventory.find(i => i.id === selectedInventoryId);
      if (!invItem) return;
      const unitPrice = Number(customItemPrice) > 0 ? Number(customItemPrice) : (invItem.price || 0);
      const qty = customItemQty || 1;
      const newItem: QuoteItem = {
        partida: standardItems.length + 1,
        description: customItemDesc.trim() || invItem.name,
        brand: customItemBrand.trim() || invItem.brand || '',
        quantity: qty,
        unit: customItemUnit || invItem.unit || 'pza',
        partNumber: customItemPartNo.trim() || invItem.code,
        catalogPrice: unitPrice,
        total: Number((unitPrice * qty).toFixed(2)),
        deliveryTime: invItem.stock >= qty ? 'Inmediata (Stock)' : '3 a 5 días (Sobre Pedido)',
        inStock: invItem.stock >= qty,
        stockQty: invItem.stock
      };
      setStandardItems([...standardItems, newItem]);
      setSelectedInventoryId('');
      setCustomItemDesc('');
      setCustomItemBrand('');
      setCustomItemPartNo('');
      setCustomItemPrice(0);
      setCustomItemQty(1);
    } else if (customItemDesc.trim()) {
      const matched = inventory.find(i => i.name.toLowerCase() === customItemDesc.toLowerCase() || (customItemPartNo && i.code.toLowerCase() === customItemPartNo.toLowerCase()));
      const hasStock = matched ? matched.stock >= (customItemQty || 1) : false;
      const unitPrice = Number(customItemPrice) || (matched?.price || 0);
      const qty = customItemQty || 1;
      const newItem: QuoteItem = {
        partida: standardItems.length + 1,
        description: customItemDesc.trim(),
        brand: customItemBrand.trim() || matched?.brand || '',
        quantity: qty,
        unit: customItemUnit || matched?.unit || 'pza',
        partNumber: customItemPartNo.trim() || (matched?.code || 'S/N'),
        catalogPrice: unitPrice,
        total: Number((unitPrice * qty).toFixed(2)),
        deliveryTime: hasStock ? 'Inmediata (Stock)' : 'A cotizar / Sobre pedido',
        inStock: hasStock,
        stockQty: matched?.stock || 0,
        isCustomPriceRequest: unitPrice === 0 && (!matched || matched.price === 0)
      };
      setStandardItems([...standardItems, newItem]);
      if (unitPrice === 0 && (!matched || matched.price === 0)) {
        setMissingPrices([...missingPrices, { description: customItemDesc, partNumber: customItemPartNo, requestedPrice: 0 }]);
      }
      setCustomItemDesc('');
      setCustomItemBrand('');
      setCustomItemPartNo('');
      setCustomItemPrice(0);
      setCustomItemQty(1);
    }
  };

  const handleRemoveStandardItem = (idx: number) => {
    const updated = standardItems.filter((_, i) => i !== idx).map((item, i) => ({ ...item, partida: i + 1 }));
    setStandardItems(updated);
  };

  const handleRemoveSupplyEquipmentItem = (idx: number) => {
    const updated = supplyEquipmentItems.filter((_, i) => i !== idx).map((item, i) => ({ ...item, partida: i + 1 }));
    setSupplyEquipmentItems(updated);
  };

  const handleRemoveSupplyElectricalItem = (idx: number) => {
    const updated = supplyElectricalItems.filter((_, i) => i !== idx).map((item, i) => ({ ...item, partida: i + 1 }));
    setSupplyElectricalItems(updated);
  };

  const handleRemovePolicyItem = (idx: number) => {
    const updated = policyItems.filter((_, i) => i !== idx).map((item, i) => ({ ...item, partida: i + 1 }));
    setPolicyItems(updated);
  };

  const handleAddSupplyEquipmentItem = () => {
    if (!newEqItemDesc.trim()) return;
    const newItem: QuoteItem = {
      partida: supplyEquipmentItems.length + 1,
      description: newEqItemDesc.trim(),
      brand: newEqItemBrand.trim() || 'MVL / OEM',
      quantity: 1,
      unit: 'pza',
      partNumber: newEqItemCap.trim() || 'S/N',
      catalogPrice: Number(newEqItemPrice) || 0,
      total: Number(newEqItemPrice) || 0,
      deliveryTime: '1 a 4 semanas',
      inStock: false
    };
    setSupplyEquipmentItems([...supplyEquipmentItems, newItem]);
    setNewEqItemDesc('');
    setNewEqItemBrand('');
    setNewEqItemCap('');
    setNewEqItemPrice(0);
  };

  const handleAddSupplyElectricalItem = () => {
    if (!newElecItemDesc.trim()) return;
    const newItem: QuoteItem = {
      partida: supplyElectricalItems.length + 1,
      description: newElecItemDesc.trim(),
      brand: 'Genérico Certificado NOM',
      quantity: 1,
      unit: 'lote / mto',
      partNumber: 'ELEC-INSTALACION',
      catalogPrice: Number(newElecItemPrice) || 0,
      total: Number(newElecItemPrice) || 0,
      deliveryTime: 'Inmediata',
      inStock: true
    };
    setSupplyElectricalItems([...supplyElectricalItems, newItem]);
    setNewElecItemDesc('');
    setNewElecItemPrice(0);
  };

  // Real-time financial calculations for live form and PDF preview
  const { calculatedSubtotal, calculatedDiscountAmount, calculatedNetSubtotal, calculatedTax, calculatedTotal } = useMemo(() => {
    let sub = 0;
    if (quoteCategory === 'standard' || quoteCategory === 'personalizado') {
      sub = standardItems.reduce((acc, it) => acc + (it.total || 0), 0);
    } else if (quoteCategory === 'poliza') {
      sub = policyItems.reduce((acc, it) => acc + (it.total || 0), 0);
    } else if (quoteCategory === 'suministro_instalacion') {
      if (supplyType === 'solo_suministro') {
        sub = supplyEquipmentItems.reduce((acc, it) => acc + (it.total || 0), 0);
      } else if (supplyType === 'solo_instalacion') {
        sub = supplyElectricalItems.reduce((acc, it) => acc + (it.total || 0), 0);
      } else {
        sub = [...supplyEquipmentItems, ...supplyElectricalItems].reduce((acc, it) => acc + (it.total || 0), 0);
      }
    }
    const disc =
      discountType === 'amount'
        ? Math.min(sub, Math.max(0, Number(discountFixedAmount) || 0))
        : sub * (Math.min(100, Math.max(0, Number(discountPercent) || 0)) / 100);
    const net = Math.max(0, sub - disc);
    const tax = net * 0.16;
    const tot = net + tax;
    return {
      calculatedSubtotal: sub,
      calculatedDiscountAmount: Number(disc.toFixed(2)),
      calculatedNetSubtotal: Number(net.toFixed(2)),
      calculatedTax: Number(tax.toFixed(2)),
      calculatedTotal: Number(tot.toFixed(2))
    };
  }, [quoteCategory, supplyType, standardItems, policyItems, supplyEquipmentItems, supplyElectricalItems, discountType, discountPercent, discountFixedAmount]);

  // Load a Quick Template
  const handleLoadTemplate = (tmpl: QuickTemplate) => {
    setQuoteCategory(tmpl.category);
    if (tmpl.category === 'poliza') {
      setPolicyItems(tmpl.items.map((it, idx) => ({ ...it, partida: idx + 1 })));
    } else {
      setStandardItems(tmpl.items.map((it, idx) => ({ ...it, partida: idx + 1 })));
    }
    setConcept(tmpl.concept);
    if (tmpl.brand) setEqBrand(tmpl.brand);
    if (tmpl.model) setEqModel(tmpl.model);
  };

  // Save current quote as a new Quick Template
  const handleSaveAsTemplate = () => {
    if (!newTemplateName.trim()) return;
    const newTmpl: QuickTemplate = {
      id: 'tmpl_' + Date.now(),
      name: newTemplateName.trim(),
      category: quoteCategory,
      concept: concept || `Plantilla ${newTemplateName}`,
      brand: eqBrand,
      model: eqModel,
      items: quoteCategory === 'standard' || quoteCategory === 'personalizado' ? standardItems :
             quoteCategory === 'poliza' ? policyItems :
             [...supplyEquipmentItems, ...supplyElectricalItems]
    };
    const updated = [newTmpl, ...quickTemplates];
    setQuickTemplates(updated);
    saveToStorage('mvl_quick_templates', updated);
    setShowSaveTemplateModal(false);
    setNewTemplateName('');
  };

  const handleDuplicateQuote = (q: Quote) => {
    setEditingQuoteId(null);
    setDraftSavedNotice(null);
    setQuoteCategory(q.quoteCategory || 'standard');
    setSupplyType(q.supplyType || q.supplyInstallationDetails?.supplyType || 'suministro_instalacion');
    setMaterialDescription(q.materialDescription || q.supplyInstallationDetails?.materialDescription || '');
    setQuoteOrigin(q.quoteOrigin || 'registrado');
    setQuoteType(q.quoteType || 'vendedor');
    setSelectedClientId(q.clientId || clients[0]?.id || '');
    setPublicClientName(q.publicClientName || '');
    setConcept(`${q.concept} (Copia / Renovación)`);
    setAgentName(loggedUserName || q.agentName || 'Asesor MVL');
    setSelectedPlantName(q.plantName || 'Planta Principal');
    setCrmGiro(q.crmGiro || 'Manufactura');
    setCommercialConditions(q.commercialConditions || commercialConditions);
    setScopeNotes(q.scopeNotes || '');
    setQuoteStatus('pendiente_revision');
    
    if (q.equipmentDetails) {
      setEqBrand(q.equipmentDetails.brand || '');
      setEqModel(q.equipmentDetails.model || '');
      setEqSerial(q.equipmentDetails.serialNumber || '');
      setEqCapacity(q.equipmentDetails.capacity || '');
      setEqVoltage(q.equipmentDetails.voltage || '');
    } else {
      setEqBrand('');
      setEqModel('');
      setEqSerial('');
      setEqCapacity('');
      setEqVoltage('');
    }

    if (q.itemsTable && q.itemsTable.length > 0) {
      if (q.quoteCategory === 'poliza') {
        setPolicyItems(q.itemsTable);
      } else {
        setStandardItems(q.itemsTable);
      }
    }
    if (q.supplyInstallationDetails) {
      setSupplyEquipmentItems(q.supplyInstallationDetails.equipmentItems || []);
      setSupplyElectricalItems(q.supplyInstallationDetails.electricalItems || []);
    }
    if (q.policyDetails) {
      setPolicyType(q.policyDetails.policyType || 'poliza_a');
      setPolicyVisitsPerYear(q.policyDetails.visitsPerYear || 3);
    }

    if (q.serviceTypeCategory) {
      setServiceTypeCategory(q.serviceTypeCategory);
    }
    if (q.issuerPartnerId) {
      setSelectedPartnerId(q.issuerPartnerId);
    }
    if (q.serviceHours) {
      setServiceHours(q.serviceHours as any);
    }
    if (q.equipmentPlatePhotoUrl) {
      setDataPlatePhotoUrl(q.equipmentPlatePhotoUrl);
    }
    if (q.equipmentManualPdfUrl) {
      setManualPdfUrl(q.equipmentManualPdfUrl);
    }
    setCorporateSignature(loadLocalUserSignature(usernameKey, activeLoggedUser));

    setActiveView('new_quote');
  };

  const handleSaveQuote = (e: React.FormEvent, isDraftOrPendingInventory = false) => {
    e.preventDefault();

    let resolvedClientName = (publicClientName || selectedClient?.name || '').trim();
    if (!resolvedClientName) {
      if (selectedContactName.trim()) {
        resolvedClientName = `Cliente ${selectedContactName.trim()}`;
      } else if (selectedPlantName.trim()) {
        resolvedClientName = `Cliente ${selectedPlantName.trim()}`;
      } else {
        resolvedClientName = 'Cliente General / Mostrador';
      }
      setPublicClientName(resolvedClientName);
    }

    let rawSubtotal = 0;
    let itemsToSave: QuoteItem[] = [];

    if (quoteCategory === 'standard' || quoteCategory === 'personalizado') {
      itemsToSave = standardItems;
      rawSubtotal = standardItems.reduce((sum, item) => sum + item.total, 0);
    } else if (quoteCategory === 'poliza') {
      itemsToSave = policyItems;
      rawSubtotal = policyItems.reduce((sum, item) => sum + item.total, 0);
    } else if (quoteCategory === 'suministro_instalacion') {
      if (supplyType === 'solo_suministro') {
        itemsToSave = supplyEquipmentItems;
      } else if (supplyType === 'solo_instalacion') {
        itemsToSave = supplyElectricalItems;
      } else {
        itemsToSave = [...supplyEquipmentItems, ...supplyElectricalItems];
      }
      rawSubtotal = itemsToSave.reduce((sum, item) => sum + item.total, 0);
    }

    if (!isDraftOrPendingInventory && itemsToSave.length === 0) {
      const defaultItem: QuoteItem = {
        partida: 1,
        description: 'Servicio Técnico Industrial y Mantenimiento',
        brand: eqBrand.trim() || 'MVL',
        partNumber: 'SRV-01',
        quantity: 1,
        unit: 'servicio',
        catalogPrice: 2500,
        total: 2500,
        deliveryTime: 'Inmediata'
      };
      itemsToSave = [defaultItem];
      rawSubtotal = 2500;
    }

    const discountAmount = Number(
      (discountType === 'amount'
        ? Math.min(rawSubtotal, Math.max(0, Number(discountFixedAmount) || 0))
        : rawSubtotal * (Math.min(100, Math.max(0, Number(discountPercent) || 0)) / 100)
      ).toFixed(2)
    );
    const subtotalWithDiscount = Number(Math.max(0, rawSubtotal - discountAmount).toFixed(2));
    const tax = Number((subtotalWithDiscount * 0.16).toFixed(2));
    const total = Number((subtotalWithDiscount + tax).toFixed(2));

    const eqLabel = [eqBrand, eqModel].filter(Boolean).join(' ').trim();
    const hasEquipmentInput = Boolean(eqBrand.trim() || eqModel.trim() || eqSerial.trim() || eqCapacity.trim() || eqVoltage.trim());

    // Dynamic default concept according to selected options (without fake brands)
    let defaultConcept = '';
    if (quoteCategory === 'poliza') {
      defaultConcept = `Cotización de Póliza de Mantenimiento Anual (${policyType === 'poliza_a' ? 'Póliza Tipo A' : 'Póliza Tipo B'})`;
    } else if (quoteCategory === 'suministro_instalacion') {
      if (supplyType === 'solo_suministro') {
        defaultConcept = `Cotización de Suministro de Equipos y Materiales${eqLabel ? ` - ${eqLabel}` : ''}`;
      } else if (supplyType === 'solo_instalacion') {
        defaultConcept = `Cotización de Mano de Obra e Instalación Especializada${eqLabel ? ` - ${eqLabel}` : ''}`;
      } else {
        defaultConcept = `Cotización de Suministro e Instalación${eqLabel ? ` - ${eqType} ${eqLabel}` : ''}`;
      }
    } else if (quoteCategory === 'standard') {
      if (serviceTypeCategory === 'preventivo') {
        defaultConcept = `Mantenimiento Preventivo (${serviceHours.toUpperCase()} Horas)${eqLabel ? ` - ${eqType} ${eqLabel}` : ''}`;
      } else if (serviceTypeCategory === 'correctivo') {
        defaultConcept = `Servicio Correctivo / Reparación${eqLabel ? ` - ${eqType} ${eqLabel}` : ''}`;
      } else if (serviceTypeCategory === 'predictivo') {
        defaultConcept = `Servicio Predictivo${eqLabel ? ` - ${eqType} ${eqLabel}` : ''}`;
      } else if (serviceTypeCategory === 'suministro_refacciones') {
        defaultConcept = `Suministro de Refacciones${eqLabel ? ` - ${eqType} ${eqLabel}` : ''}`;
      } else {
        defaultConcept = `Propuesta Especial de Servicio${eqLabel ? ` - ${eqType} ${eqLabel}` : ''}`;
      }
    } else {
      defaultConcept = `Propuesta Económica Personalizada${eqLabel ? ` - ${eqLabel}` : ''}`;
    }

    // Every newly created non-draft quote ALWAYS requires Admin authorization ('pendiente_revision')
    const resolvedStatus: Quote['status'] = isDraftOrPendingInventory
      ? 'draft'
      : editingQuoteId && isAdminUser
      ? quoteStatus
      : 'pendiente_revision';

    const resolvedDeliveryTime = manualDeliveryTime.trim() || (deliveryLeadTimeOption === 'auto' ? calculatedDeliveryTime : '');

    if (editingQuoteId) {
      // Update existing quote in place
      const updatedList = quotes.map(existing => {
        if (existing.id === editingQuoteId) {
          const updatedQ: Quote = {
            ...existing,
            concept: concept.trim() || defaultConcept,
            clientId: quoteOrigin === 'publico_general' ? 'publico' : selectedClientId || 'manual_client',
            clientName: resolvedClientName,
            subtotal: subtotalWithDiscount,
            tax,
            total,
            status: resolvedStatus,
            scopeNotes: scopeNotes.trim() || undefined,
            quoteType,
            quoteOrigin,
            quoteCategory,
            supplyType: quoteCategory === 'suministro_instalacion' ? supplyType : undefined,
            materialDescription: materialDescription.trim() || undefined,
            issuerPartnerId: selectedPartner.id,
            issuerPartnerName: selectedPartner.name,
            issuerPartnerRfc: selectedPartner.rfc,
            issuerPartnerBusinessName: selectedPartner.businessName,
            issuerPartnerAddress: selectedPartner.address,
            issuerPartnerPhone: selectedPartner.phone,
            issuerSignatureName: selectedPartner.roleDescription,
            corporateSignature: { ...corporateSignature },
            signedByAgent: true,
            signedDate: existing.signedDate || new Date().toISOString(),
            serviceHours: serviceTypeCategory === 'preventivo' ? serviceHours : undefined,
            currency: quoteCurrency,
            equipmentPlatePhotoUrl: dataPlatePhotoUrl || undefined,
            equipmentManualPdfUrl: manualPdfUrl || undefined,
            policyType: quoteCategory === 'poliza' ? policyType : undefined,
            serviceTypeCategory,
            customServicePriceRequested,
            publicClientName: resolvedClientName,
            discountType: discountAmount > 0 ? discountType : undefined,
            discountRequested: discountType === 'percent' && discountPercent > 0 ? Math.min(100, discountPercent) : undefined,
            discountAmount: discountAmount > 0 ? discountAmount : undefined,
            commercialConditions: commercialConditions.trim() || undefined,
            deliveryLeadTime: resolvedDeliveryTime || undefined,
            agentName: agentName || loggedUserName || 'Asesor MVL',
            createdByUsername: existing.createdByUsername || activeLoggedUser?.username || undefined,
            createdById: existing.createdById || activeLoggedUser?.id || undefined,
            clientAddress: selectedPlantAddress.trim() || selectedClient?.address || '',
            clientRfc: clientRfcInput.trim() || selectedClient?.rfc || '',
            plantName: selectedPlantName.trim() || undefined,
            plantAddress: selectedPlantAddress.trim() || undefined,
            contactName: selectedContactName.trim() || undefined,
            contactRole: selectedContactRole.trim() || undefined,
            contactEmail: (clientEmail.trim() || selectedContactEmail.trim()) || undefined,
            clientEmail: (clientEmail.trim() || selectedContactEmail.trim()) || undefined,
            whatsapp: clientWhatsapp.trim() || undefined,
            crmGiro: crmGiro.trim() || undefined,
            itemsTable: itemsToSave,
            policyDetails: quoteCategory === 'poliza' ? {
              policyType,
              visitsPerYear: policyVisitsPerYear,
              priorityHighHours: 12,
              priorityMidHours: 72,
              priorityLowDays: 20
            } : undefined,
            supplyInstallationDetails: quoteCategory === 'suministro_instalacion' ? {
              supplyType,
              materialDescription: materialDescription.trim() || undefined,
              equipmentItems: supplyEquipmentItems,
              electricalItems: supplyElectricalItems,
              scopeList: supplyScopeList
            } : undefined,
            equipmentDetails: hasEquipmentInput ? {
              equipmentType: eqType,
              brand: eqBrand.trim(),
              model: eqModel.trim(),
              serialNumber: eqSerial.trim(),
              capacity: eqCapacity.trim(),
              voltage: eqVoltage.trim(),
              serviceType: serviceTypeCategory,
              mode: eqMode
            } : undefined,
            missingPricesList: missingPrices.length > 0 ? missingPrices : undefined
          };
          return updatedQ;
        }
        return existing;
      });

      setQuotes(updatedList);
      saveToStorage('mvl_quotes', updatedList);

      const targetQ = updatedList.find(q => q.id === editingQuoteId);
      if (targetQ) {
        persistQuoteIIToSupabase(targetQ).catch(err => console.warn('Error syncing updated quote to cloud:', err));
        window.dispatchEvent(new CustomEvent('mvl:quotes-updated', { detail: { updatedQuote: targetQ } }));
        if (!isDraftOrPendingInventory && !canCoordinatorUseQuoteActions(targetQ)) {
          addNotification(
            {
              title: 'Cotización Actualizada Pendiente de Autorización',
              message: `El asesor ${targetQ.agentName || loggedUserName || 'Asesor MVL'} actualizó la cotización ${targetQ.folNum} (${targetQ.clientName}) por $${targetQ.total.toLocaleString('es-MX', { minimumFractionDigits: 2 })} ${targetQ.currency || 'MXN'}. Requiere tu autorización.`,
              type: 'quote_pending',
              quoteFolNum: targetQ.folNum,
              quoteId: targetQ.id,
              clientName: targetQ.clientName,
              total: targetQ.total,
              currency: targetQ.currency || 'MXN',
              createdByUsername: activeLoggedUser?.username,
              createdByName: targetQ.agentName || loggedUserName || 'Asesor MVL',
              targetRole: 'admin'
            },
            { playSound: false, showLocalPopup: false }
          );
        }
      }
      persistUserSignatureToSupabase(usernameKey, corporateSignature).catch(() => {});

      if (isDraftOrPendingInventory) {
        setDraftSavedNotice(`Borrador de la cotización ${targetQ?.folNum || ''} guardado con éxito. Puedes seguir editando.`);
      } else {
        setEditingQuoteId(null);
        setDraftSavedNotice(null);
        setActiveView('list');
        if (targetQ) {
          if (canCoordinatorUseQuoteActions(targetQ)) {
            handleDownloadPdf(targetQ);
            setDownloadSuccessNotice(`✅ Cotización ${targetQ.folNum} actualizada en el expediente y descargada en PDF.`);
          } else {
            setDownloadSuccessNotice(`✅ Cotización ${targetQ.folNum} actualizada y enviada a Dirección para autorización. El PDF y WhatsApp se habilitarán al ser autorizada.`);
          }
          setPostCreationPromptQuote(targetQ);
        }
      }
      return;
    }

    // Creating a brand new quote (guaranteed unique folio across Quote I and Quote II)
    const folNum = quoteCategory === 'poliza'
      ? `${Date.now().toString().slice(-6)}GNG`
      : quoteCategory === 'suministro_instalacion'
      ? getNextUniqueQuoteFolio(quotes, 'M2-', 1001, 4) + '-GNG'
      : getNextUniqueQuoteFolio(quotes, `COT-${new Date().getFullYear()}-`, 101, 4);

    const newQ: Quote = {
      id: 'q_' + Date.now(),
      folNum,
      clientId: quoteOrigin === 'publico_general' ? 'publico' : selectedClientId || 'manual_client',
      clientName: resolvedClientName,
      date: new Date().toISOString().split('T')[0],
      validUntil: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
      concept: concept.trim() || defaultConcept,
      subtotal: subtotalWithDiscount,
      tax,
      total,
      currency: quoteCurrency,
      status: resolvedStatus,
      scopeNotes: scopeNotes.trim() || undefined,
      quoteType,
      quoteOrigin,
      quoteCategory,
      supplyType: quoteCategory === 'suministro_instalacion' ? supplyType : undefined,
      materialDescription: materialDescription.trim() || undefined,
      issuerPartnerId: selectedPartner.id,
      issuerPartnerName: selectedPartner.name,
      issuerPartnerRfc: selectedPartner.rfc,
      issuerPartnerBusinessName: selectedPartner.businessName,
      issuerPartnerAddress: selectedPartner.address,
      issuerPartnerPhone: selectedPartner.phone,
      issuerSignatureName: selectedPartner.roleDescription,
      corporateSignature: { ...corporateSignature },
      signedByAgent: true,
      signedDate: new Date().toISOString(),
      serviceHours: serviceTypeCategory === 'preventivo' ? serviceHours : undefined,
      equipmentPlatePhotoUrl: dataPlatePhotoUrl || undefined,
      equipmentManualPdfUrl: manualPdfUrl || undefined,
      policyType: quoteCategory === 'poliza' ? policyType : undefined,
      serviceTypeCategory,
      customServicePriceRequested,
      publicClientName: resolvedClientName,
      discountType: discountAmount > 0 ? discountType : undefined,
      discountRequested: discountType === 'percent' && discountPercent > 0 ? Math.min(100, discountPercent) : undefined,
      discountAmount: discountAmount > 0 ? discountAmount : undefined,
      commercialConditions: commercialConditions.trim() || undefined,
      deliveryLeadTime: resolvedDeliveryTime || undefined,
      agentName: loggedUserName || agentName || 'Asesor MVL',
      createdByUsername: activeLoggedUser?.username || undefined,
      createdById: activeLoggedUser?.id || undefined,
      clientAddress: selectedPlantAddress.trim() || selectedClient?.address || '',
      clientRfc: clientRfcInput.trim() || selectedClient?.rfc || '',
      plantName: selectedPlantName.trim() || undefined,
      plantAddress: selectedPlantAddress.trim() || undefined,
      contactName: selectedContactName.trim() || undefined,
      contactRole: selectedContactRole.trim() || undefined,
      contactEmail: (clientEmail.trim() || selectedContactEmail.trim()) || undefined,
      crmGiro: crmGiro.trim() || undefined,
      whatsapp: clientWhatsapp.trim() || undefined,
      clientEmail: (clientEmail.trim() || selectedContactEmail.trim()) || undefined,
      itemsTable: itemsToSave,
      policyDetails: quoteCategory === 'poliza' ? {
        policyType,
        visitsPerYear: policyVisitsPerYear,
        priorityHighHours: 12,
        priorityMidHours: 72,
        priorityLowDays: 20
      } : undefined,
      supplyInstallationDetails: quoteCategory === 'suministro_instalacion' ? {
        supplyType,
        materialDescription: materialDescription.trim() || undefined,
        equipmentItems: supplyEquipmentItems,
        electricalItems: supplyElectricalItems,
        scopeList: supplyScopeList
      } : undefined,
      plantAccessReqs: {
        imssPayment,
        imssRightsValidity: imssValidity,
        medicalCertificates: medicalCerts,
        riskAssessmentForm: riskAssessment
      },
      equipmentDetails: hasEquipmentInput ? {
        equipmentType: eqType,
        brand: eqBrand.trim(),
        model: eqModel.trim(),
        serialNumber: eqSerial.trim(),
        capacity: eqCapacity.trim(),
        voltage: eqVoltage.trim(),
        serviceType: serviceTypeCategory,
        mode: eqMode
      } : undefined,
      missingPricesList: missingPrices.length > 0 ? missingPrices : undefined
    };

    // If new equipment on the fly, add to equipment database once
    if (isNewEquipmentOnTheFly && setEquipment && eqBrand.trim() && !clientEquipments.some(e => e.serialNumber === eqSerial && e.brand === eqBrand)) {
      const newEq: Equipment = {
        id: 'eq_' + Date.now(),
        clientId: selectedClientId,
        plantId: selectedClient?.plants?.[0]?.id || 'p_1',
        name: `${eqBrand} ${eqModel}`.trim(),
        brand: eqBrand,
        model: eqModel,
        serialNumber: eqSerial || `SN-${Date.now().toString().slice(-4)}`,
        capacity: eqCapacity,
        voltage: eqVoltage,
        filtersRequired: 'Kit estándar',
        engineHours: serviceHours === '2k' ? 2000 : serviceHours === '4k' ? 4000 : serviceHours === '6k' ? 6000 : serviceHours === '8k' ? 8000 : serviceHours === '16k' ? 16000 : serviceHours === '24k' ? 24000 : 1000,
        oilType: 'Sintético S-460',
        lastMaintenance: new Date().toISOString().split('T')[0],
        nextMaintenance: new Date(Date.now() + 90 * 86400000).toISOString().split('T')[0],
        status: 'active',
        dataPlatePhotoUrl: dataPlatePhotoUrl || undefined
      };
      setEquipment(prev => {
        const updatedEq = [newEq, ...prev];
        saveToStorage('mvl_equipment', updatedEq);
        return updatedEq;
      });
      persistEquipmentToSupabase(newEq).catch(err => console.warn('Error syncing equipment:', err));
    }

    const updated = [newQ, ...quotes];
    setQuotes(updated);
    saveToStorage('mvl_quotes', updated);
    persistQuoteIIToSupabase(newQ).catch(err => console.warn('Error syncing new quote to cloud:', err));
    persistUserSignatureToSupabase(usernameKey, corporateSignature).catch(() => {});
    window.dispatchEvent(new CustomEvent('mvl:quotes-updated', { detail: { updatedQuote: newQ } }));

    if (!isDraftOrPendingInventory) {
      addNotification(
        {
          title: 'Nueva Cotización Pendiente de Autorización',
          message: `El asesor ${newQ.agentName || loggedUserName || 'Asesor MVL'} generó la cotización ${newQ.folNum} (${newQ.clientName}) por $${newQ.total.toLocaleString('es-MX', { minimumFractionDigits: 2 })} ${newQ.currency || 'MXN'}. Requiere tu autorización.`,
          type: 'quote_pending',
          quoteFolNum: newQ.folNum,
          quoteId: newQ.id,
          clientName: newQ.clientName,
          total: newQ.total,
          currency: newQ.currency || 'MXN',
          createdByUsername: activeLoggedUser?.username,
          createdByName: newQ.agentName || loggedUserName || 'Asesor MVL',
          targetRole: 'admin'
        },
        { playSound: false, showLocalPopup: false }
      );
      playBeepSound('saved');
      saveToStorage('mvl_recent_quote_authorization_modal', newQ);
      window.dispatchEvent(
        new CustomEvent('mvl:quote-sent-for-authorization', {
          detail: { quote: newQ }
        })
      );
    }

    if (isDraftOrPendingInventory) {
      setEditingQuoteId(newQ.id);
      setDraftSavedNotice(`Borrador guardado correctamente con folio ${newQ.folNum}. Puedes continuar editando o ir al historial.`);
    } else {
      resetNewQuoteForm(quoteCategory);
      if (mode !== 'form_only') {
        setActiveView('list');
      } else {
        setDraftSavedNotice(`✅ Cotización ${newQ.folNum} registrada y enviada a revisión de Dirección. El PDF y WhatsApp se habilitarán al ser autorizada.`);
      }
      setDownloadSuccessNotice(`✅ Cotización ${newQ.folNum} registrada y enviada a Dirección para autorización. Podrás descargarla o compartirla por WhatsApp en cuanto sea autorizada.`);
      setPostCreationPromptQuote(newQ);
    }
  };

  // Change quote status & trigger pre-billing request if approved
  const handleConfirmPoApproval = () => {
    if (!poApprovalModalQuote) return;

    const quoteId = poApprovalModalQuote.id;
    const poNum = enteredPoNumber.trim() || `OC-${Date.now().toString().slice(-5)}`;
    const poUrl = poPdfFileName ? `ordenes_compra/${poPdfFileName}` : 'ordenes_compra/OC_FIRMADA_CLIENTE.pdf';

    const updated = quotes.map(q => {
      if (q.id === quoteId) {
        return {
          ...q,
          status: 'approved' as const,
          authorizedAt: q.authorizedAt || new Date().toISOString(),
          clientPoNumber: poNum,
          poPdfUrl: poUrl,
          poApprovalDate: new Date().toISOString().split('T')[0],
          poApprovalStatus: 'approved' as const,
          preBillingRequest: {
            requestedAt: new Date().toISOString().split('T')[0],
            status: 'pending' as const,
            creditDays: 30
          }
        };
      }
      return q;
    });

    setQuotes(updated);
    saveToStorage('mvl_quotes', updated);

    // Auto-generate Work Order (OT)
    if (autoGenerateOt && setWorkOrders) {
      const q = poApprovalModalQuote;
      const targetEq = equipment.find(eq => eq.clientId === q.clientId) || equipment[0];
      const newOTCode = `OT-${1000 + (workOrders?.length || 0) + 1}`;

      const newOT: WorkOrder = {
        id: `ot_${Date.now()}`,
        code: newOTCode,
        equipmentId: targetEq?.id || 'eq1',
        clientId: q.clientId,
        plantId: targetEq?.plantId || 'p_1',
        type: q.serviceTypeCategory === 'correctivo' ? 'corrective' : 'preventive',
        status: 'pending',
        scheduledDate: new Date(Date.now() + 2 * 86400000).toISOString().split('T')[0],
        engineHours: q.serviceHours === '2k' ? 2000 : q.serviceHours === '4k' ? 4000 : q.serviceHours === '6k' ? 6000 : q.serviceHours === '8k' ? 8000 : q.serviceHours === '16k' ? 16000 : q.serviceHours === '24k' ? 24000 : 3500,
        assignedTechnicianId: staff[1]?.id || 's2',
        assignedTechnicianName: staff[1]?.name || 'Ing. Roberto Sánchez',
        checklist: [
          { id: 'c1', task: `Inspección física y validación de No. Serie (${q.equipmentDetails?.serialNumber || '1030'})`, checked: false },
          { id: 'c2', task: `Sustitución de refacciones autorizadas bajo ${q.folNum} (OC: ${poNum})`, checked: false },
          { id: 'c3', task: 'Lectura de controladores, presiones y temperatura de descarga', checked: false },
          { id: 'c4', task: 'Prueba de arranque y toma de firmas con cliente', checked: false }
        ],
        observations: `OT generada automáticamente desde Cotización ${q.folNum} (Orden de Compra: ${poNum}). Concepto: ${q.concept}`,
        partsUsed: q.itemsTable?.map(item => ({
          itemId: 'inv1',
          name: item.description,
          quantity: item.quantity,
          price: item.catalogPrice
        })) || []
      };

      setWorkOrders(prev => {
        const nextOTs = [newOT, ...prev];
        saveToStorage('mvl_work_orders', nextOTs);
        return nextOTs;
      });
    }

    setPoApprovalModalQuote(null);
    setEnteredPoNumber('');
    setPoPdfFileName('');
  };

  const handleCreateClient = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClientName) return;
    const newC: Client = {
      id: 'c_' + Date.now(),
      name: newClientName,
      companyName: newClientName + (isParticular ? '' : ' S.A. de C.V.'),
      rfc: newClientRfc || 'XAXX010101000',
      email: newClientEmail,
      phone: newClientPhone,
      isIndependent: isParticular,
      plants: [{ id: 'p_1', name: 'Planta Principal', address: 'Dirección Registrada', city: 'Monterrey, NL' }],
      contacts: [{ name: newClientName, role: isParticular ? 'Cliente Particular' : 'Contacto Comercial', phone: newClientPhone, email: newClientEmail }]
    };
    const updated = [newC, ...clients];
    setClients(updated);
    saveToStorage('mvl_clients', updated);
    setSelectedClientId(newC.id);
    setQuoteOrigin('registrado');
    setActiveView('new_quote');
    setNewClientName('');
  };

  // Helper to generate public direct link to quote PDF
  const getDirectQuotePublicUrl = (q: Quote) => {
    const baseUrl = window.location.origin + window.location.pathname;
    return `${baseUrl}?quote=${encodeURIComponent(q.folNum || q.id)}`;
  };

  // WhatsApp Message Generator (Auto-detects client WhatsApp from quote or clients directory)
  const generateWhatsAppUrl = (q: Quote) => {
    return buildQuoteWhatsAppUrl(q, clients, loggedUserName).url;
  };

  // Direct 1-click PDF download with authorization gate for Coordinators
  const handleDownloadPdf = async (q: Quote) => {
    if (!canCoordinatorUseQuoteActions(q)) {
      showAuthorizationRequiredNotice(q.folNum);
      return;
    }
    try {
      setIsDownloadingPdf(q.id);
      await downloadQuoteAsPdf(q);
      setDownloadSuccessNotice(`✅ Cotización ${q.folNum} descargada correctamente en PDF.`);
      setTimeout(() => setDownloadSuccessNotice(null), 4000);
    } catch (err) {
      console.error('Error generating quote PDF:', err);
      setAuthLockNotice('Ocurrió un inconveniente al generar el archivo PDF. Intente nuevamente.');
    } finally {
      setIsDownloadingPdf(null);
    }
  };

  // Native PDF / Quote Sharing via Web Share API or WhatsApp Fallback (gated by authorization)
  const handleShareQuoteWhatsApp = async (q: Quote) => {
    if (!canCoordinatorUseQuoteActions(q)) {
      showAuthorizationRequiredNotice(q.folNum);
      return;
    }
    // 1. Download official PDF with 1-click
    handleDownloadPdf(q);

    const phone = (q.whatsapp || '').replace(/\D/g, '');
    const cleanPhone = phone.length === 10 ? `52${phone}` : phone;
    const msg = `*MVL CONTROL INDUSTRIAL - COTIZACIÓN OFICIAL*\n\n` +
      `Estimado cliente: *${q.clientName}*\n` +
      `Folio: *${q.folNum}*\n` +
      `Concepto: *${q.concept}*\n` +
      `Total: *$${q.total.toLocaleString('es-MX', { minimumFractionDigits: 2 })} ${q.currency || 'MXN'}* (IVA Incluido)\n` +
      (q.deliveryLeadTime ? `Tiempo de Entrega: *${q.deliveryLeadTime}*\n` : '') +
      `Asesor Responsable: *${q.agentName || loggedUserName || 'Asesor Comercial MVL'}*\n` +
      `Socio Emisor: *${q.issuerPartnerBusinessName || 'MVL Control y Mantenimiento'}*\n\n` +
      `📎 *Se adjunta documento oficial en PDF con desglose técnico y condiciones comerciales.*\n\n` +
      `_MVL Maquinaria & Control Industrial - Calidad y Servicio Garantizado_`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: `Cotización ${q.folNum} - ${q.clientName}`,
          text: msg
        });
        return;
      } catch {
        // Fallback to direct WhatsApp web/app link if native share modal closed or rejected
      }
    }

    const url = cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`
      : `https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank');
  };

  // Automated Gmail integration with authorization gate
  const handleSendQuoteGmail = (q: Quote) => {
    if (!canCoordinatorUseQuoteActions(q)) {
      showAuthorizationRequiredNotice(q.folNum);
      return;
    }
    const recipient = (q.contactEmail || q.clientEmail || '').trim();
    const subject = `Cotización Oficial MVL ${q.folNum} - ${q.concept} - ${q.clientName}`;
    const body = 
`Estimado(a) ${q.contactName || q.clientName}:

Esperando se encuentre excelente, le hacemos llegar formalmente la cotización solicitada por parte de MVL Maquinaria.

RESUMEN DE LA PROPUESTA:
• Folio Oficial: ${q.folNum}
• Concepto / Servicio: ${q.concept}
• Inversión Total: $${q.total.toLocaleString('es-MX', { minimumFractionDigits: 2 })} ${q.currency || 'MXN'} (IVA Incluido)
• Tiempo de Entrega: ${q.deliveryLeadTime || 'Por confirmar'}
• Asesor Comercial: ${q.agentName || loggedUserName || 'Asesor Comercial MVL'}
• Razón Social Emisora: ${q.issuerPartnerBusinessName || 'MVL Maquinaria y Servicios Industriales S.A. de C.V.'}

📎 Se adjunta el archivo oficial en PDF con el desglose pormenorizado de refacciones, mano de obra y términos de garantía comercial.

Quedamos atentos a la emisión de su Orden de Compra o a cualquier requerimiento técnico adicional.

Atentamente,
${q.agentName || loggedUserName || 'Asesor Comercial MVL'}
MVL Maquinaria y Servicios Industriales S.A. de C.V.
Blvd. José Pérez Marañón #118 B, San José del Consuelo II, C.P. 37217, León, Guanajuato.
Tel. 477-710-9900 / WhatsApp: 477-390-8812`;

    // 1. Immediately trigger 1-click PDF download so the user can easily attach the file
    handleDownloadPdf(q);

    // 2. Open Gmail Web Compose with pre-filled recipient, subject and message body
    const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(recipient)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    window.open(gmailUrl, '_blank');
  };

  // Dynamic Plant / Sucursal addition and client persistence
  const handleAddPlantToClient = () => {
    if (!newPlantNameInput.trim()) return;
    const targetClient = clients.find(c => c.id === selectedClientId);
    if (!targetClient) return;

    const newPlant = {
      id: 'plant_' + Date.now(),
      name: newPlantNameInput.trim(),
      address: newPlantAddressInput.trim() || undefined,
      city: newPlantCityInput.trim() || targetClient.city || 'León, Gto.'
    };

    const updatedClient: Client = {
      ...targetClient,
      plants: [...(targetClient.plants || []), newPlant]
    };

    setClients(prev => prev.map(c => c.id === targetClient.id ? updatedClient : c));
    saveToStorage('mvl_clients', clients.map(c => c.id === targetClient.id ? updatedClient : c));
    persistClientToSupabase(updatedClient).catch(err => console.warn('Error saving plant to Supabase:', err));

    setSelectedPlantId(newPlant.id);
    setSelectedPlantName(newPlant.name);
    setSelectedPlantAddress(newPlant.address ? `${newPlant.address}, ${newPlant.city}` : newPlant.city);
    setNewPlantNameInput('');
    setNewPlantAddressInput('');
    setShowAddPlantModal(false);
  };

  // Dynamic Contact addition and client persistence
  const handleAddContactToClient = () => {
    if (!newContactNameInput.trim()) return;
    const targetClient = clients.find(c => c.id === selectedClientId);
    if (!targetClient) return;

    const newContact = {
      name: newContactNameInput.trim(),
      role: newContactRoleInput.trim() || 'Contacto Comercial',
      phone: newContactPhoneInput.trim() || undefined,
      email: newContactEmailInput.trim() || undefined
    };

    const updatedClient: Client = {
      ...targetClient,
      contacts: [...(targetClient.contacts || []), newContact]
    };

    setClients(prev => prev.map(c => c.id === targetClient.id ? updatedClient : c));
    saveToStorage('mvl_clients', clients.map(c => c.id === targetClient.id ? updatedClient : c));
    persistClientToSupabase(updatedClient).catch(err => console.warn('Error saving contact to Supabase:', err));

    setSelectedContactName(newContact.name);
    setSelectedContactRole(newContact.role);
    setSelectedContactEmail(newContact.email || '');
    if (newContact.phone) setClientWhatsapp(newContact.phone);
    if (newContact.email) setClientEmail(newContact.email);

    setNewContactNameInput('');
    setNewContactPhoneInput('');
    setNewContactEmailInput('');
    setShowAddContactModal(false);
  };

  // Dynamic Issuer Partner (Socio Emisor) Management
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

  const doesQuoteBelongToUser = useCallback((q: Quote): boolean => {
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
  }, [isAdminUser, activeLoggedUser]);

  // Filtered quotes list
  const filteredQuotes = useMemo(() => {
    return quotes.filter(q => {
      if (!doesQuoteBelongToUser(q)) return false;
      const matchSearch = q.folNum.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          q.clientName.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          q.concept.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          (q.agentName && q.agentName.toLowerCase().includes(searchQuery.toLowerCase()));
      const matchStatus = statusFilter === 'all' || q.status === statusFilter;
      const matchClient = clientFilter === 'all' || q.clientId === clientFilter;
      return matchSearch && matchStatus && matchClient;
    });
  }, [quotes, searchQuery, statusFilter, clientFilter, doesQuoteBelongToUser]);

  return (
    <div className="space-y-6 text-left">
      {/* Top Action Header Bar */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <span className="text-[10px] font-black text-[#0196C1] uppercase tracking-wider bg-sky-50 px-2.5 py-1 rounded mb-1 inline-block">
            Módulo Oficial de Ventas, Cotizaciones Dinámicas & Enlace a Inventario
          </span>
          <h2 className="text-lg font-black text-slate-800 flex items-center gap-2">
            <FileText className="w-5 h-5 text-[#0196C1]" />
            Generador Comercial & Expediente de Cotizaciones MVL
          </h2>
        </div>

        <div className="flex flex-wrap gap-2 w-full lg:w-auto">
          <button
            onClick={() => {
              resetNewQuoteForm('standard');
              setActiveView('new_quote');
            }}
            className="flex-1 sm:flex-none px-3.5 py-2.5 bg-[#0196C1] hover:bg-[#017fa4] text-white text-xs font-black rounded-xl shadow-xs cursor-pointer flex items-center justify-center gap-1.5 transition-all"
          >
            <Plus className="w-4 h-4" /> [+ Cotización Estándar]
          </button>
          <button
            onClick={() => {
              resetNewQuoteForm('poliza');
              setActiveView('new_quote');
            }}
            className="flex-1 sm:flex-none px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black rounded-xl shadow-xs cursor-pointer flex items-center justify-center gap-1.5 transition-all"
          >
            <Sparkles className="w-4 h-4" /> [+ Cotización Póliza Anual]
          </button>
          <button
            onClick={() => {
              resetNewQuoteForm('suministro_instalacion');
              setActiveView('new_quote');
            }}
            className="flex-1 sm:flex-none px-3.5 py-2.5 bg-purple-600 hover:bg-purple-700 text-white text-xs font-black rounded-xl shadow-xs cursor-pointer flex items-center justify-center gap-1.5 transition-all"
          >
            <Wrench className="w-4 h-4" /> [+ Suministro e Instalación]
          </button>
          <button
            onClick={() => setActiveView('new_client')}
            className="flex-1 sm:flex-none px-3.5 py-2.5 bg-slate-800 hover:bg-slate-900 text-white text-xs font-black rounded-xl shadow-xs cursor-pointer flex items-center justify-center gap-1.5 transition-all"
          >
            <UserPlus className="w-4 h-4" /> [+ Nuevo Cliente]
          </button>
          <button
            type="button"
            onClick={handleOpenEmailSettings}
            className="flex-1 sm:flex-none px-3.5 py-2.5 bg-slate-700 hover:bg-slate-800 text-white text-xs font-black rounded-xl shadow-xs cursor-pointer flex items-center justify-center gap-1.5 transition-all"
            title="Configura tu cuenta de correo (Outlook, Gmail, MVL) para enviar con el PDF adjunto"
          >
            <Settings className="w-4 h-4 text-cyan-300" /> [⚙️ Configurar Correo]
          </button>
        </div>
      </div>

      {/* VIEW: New Client Quick Form */}
      {activeView === 'new_client' && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-md space-y-4 max-w-xl mx-auto">
          <div className="flex justify-between items-center border-b border-slate-100 pb-3">
            <h3 className="text-sm font-black text-slate-800 flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-[#0196C1]" />
              Alta Rápida de Cliente Comercial / Industrial
            </h3>
            <button
              onClick={() => setActiveView('list')}
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleCreateClient} className="space-y-3">
            <div>
              <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1">Razón Social / Nombre Comercial</label>
              <input
                type="text"
                required
                placeholder="Ej. GUALA DISPENSING MEXICO SA DE CV"
                value={newClientName}
                onChange={e => setNewClientName(e.target.value)}
                className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-1 focus:ring-[#0196C1] outline-none font-bold"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1">RFC</label>
                <input
                  type="text"
                  placeholder="GDM980101XXX"
                  value={newClientRfc}
                  onChange={e => setNewClientRfc(e.target.value)}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-1 focus:ring-[#0196C1] outline-none font-mono"
                />
              </div>

              <div>
                <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1">Teléfono / WhatsApp</label>
                <input
                  type="text"
                  placeholder="477-123-4567"
                  value={newClientPhone}
                  onChange={e => setNewClientPhone(e.target.value)}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-1 focus:ring-[#0196C1] outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1">Correo Electrónico de Facturación / Contacto</label>
              <input
                type="email"
                placeholder="compras@cliente.com"
                value={newClientEmail}
                onChange={e => setNewClientEmail(e.target.value)}
                className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-1 focus:ring-[#0196C1] outline-none"
              />
            </div>

            <div className="flex items-center gap-2 pt-1">
              <input
                type="checkbox"
                id="isPart"
                checked={isParticular}
                onChange={e => setIsParticular(e.target.checked)}
                className="rounded text-[#0196C1]"
              />
              <label htmlFor="isPart" className="text-xs text-slate-600 font-medium">Cliente particular / No requiere factura comercial</label>
            </div>

            <div className="flex gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setActiveView('list')}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 bg-[#0196C1] hover:bg-[#017fa4] text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
              >
                Guardar Cliente y Cotizar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* VIEW: Create New Dynamic Quote */}
      {activeView === 'new_quote' && (
        <form onSubmit={e => handleSaveQuote(e, false)} className="bg-white p-6 rounded-2xl border border-slate-200 shadow-md space-y-6">
          {/* BANNER DE MODO EDICIÓN SI ESTAMOS EDITANDO UNA COTIZACIÓN EXISTENTE */}
          {editingQuoteId && (
            <div className="bg-amber-500/10 border-2 border-amber-500/30 p-4 rounded-2xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center font-black shadow-xs shrink-0">
                  <Edit className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase text-amber-600 bg-amber-100 px-2 py-0.5 rounded">
                    Modo Edición Activo
                  </span>
                  <h4 className="text-sm font-black text-slate-800">
                    Modificando Cotización: {quotes.find(q => q.id === editingQuoteId)?.folNum || editingQuoteId}
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Puedes modificar costos, partidas, cliente o equipo y guardar como borrador o emitir la versión actualizada.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCancelEdit}
                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer shrink-0"
              >
                ✕ Cancelar Edición
              </button>
            </div>
          )}

          {/* MENSAJE DE BORRADOR GUARDADO */}
          {draftSavedNotice && (
            <div className="bg-emerald-50 border border-emerald-200 p-3.5 rounded-xl flex items-center justify-between gap-3 text-emerald-800 text-xs font-bold">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{draftSavedNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setDraftSavedNotice(null)}
                className="text-emerald-600 hover:text-emerald-900 cursor-pointer font-black"
              >
                ✕
              </button>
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

          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-slate-100 pb-4">
            <div>
              <span className="text-[10px] font-black uppercase text-[#0196C1] tracking-wider">
                {quoteCategory === 'standard' ? 'Cotización Estándar de Refacciones & Servicio' :
                 quoteCategory === 'poliza' ? 'Cotización de Póliza Anual HVAC' :
                 quoteCategory === 'suministro_instalacion' ? 'Cotización Suministro e Instalación YORK' : 'Cotización Personalizada'}
              </span>
              <h3 className="text-base font-black text-slate-800">
                {editingQuoteId ? 'Editar Propuesta Económica' : 'Nueva Propuesta Económica & Cotización Formal MVL'}
              </h3>
            </div>
            
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowSaveTemplateModal(true)}
                className="px-3 py-1.5 bg-sky-50 text-[#0196C1] border border-sky-200 rounded-xl text-xs font-bold flex items-center gap-1 hover:bg-sky-100 cursor-pointer"
              >
                <BookmarkPlus className="w-3.5 h-3.5" /> Guardar como Plantilla
              </button>
              <button
                type="button"
                onClick={() => {
                  if (editingQuoteId) handleCancelEdit();
                  else setActiveView('list');
                }}
                className="text-xs font-bold text-slate-500 hover:text-slate-800 px-3 py-1.5 rounded-lg bg-slate-100 cursor-pointer"
              >
                {editingQuoteId ? 'Salir de Edición' : 'Cerrar Formulario'}
              </button>
            </div>
          </div>

          {/* FLUJO DE COTIZACIÓN: 1. ¿QUÉ SOCIO EMITIRÁ FACTURA? */}
          <div className="bg-sky-50/80 p-4 rounded-2xl border border-sky-200 space-y-2">
            <label className="text-[11px] font-black text-sky-900 uppercase flex items-center justify-between">
              <span className="flex items-center gap-1.5"><Shield className="w-4 h-4 text-[#0196C1]" /> ¿Qué Socio Emitirá Factura? (Emisor de la Cotización)</span>
              <button
                type="button"
                onClick={() => setShowManagePartnersModal(true)}
                className="text-[10px] text-[#0196C1] hover:underline font-bold cursor-pointer"
              >
                Gestionar Socios Emisores ⚙️
              </button>
            </label>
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

          {/* FLUJO DE COTIZACIÓN: 2. SELECCIÓN DE TIPO DE CLIENTE */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3">
            <label className="text-[11px] font-black text-slate-700 uppercase flex items-center gap-1.5">
              <Users className="w-4 h-4 text-[#0196C1]" /> 2. Selección de Cliente (Flujo Comercial)
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  setQuoteOrigin('publico_general');
                  setQuoteType('publico');
                  setPublicClientName('Público General');
                }}
                className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                  quoteOrigin === 'publico_general' ? 'bg-[#0196C1] text-white border-[#0196C1] shadow-xs' : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                Venta al Público
              </button>
              <button
                type="button"
                onClick={() => {
                  setQuoteOrigin('registrado');
                  setQuoteType('vendedor');
                }}
                className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                  quoteOrigin === 'registrado' ? 'bg-[#0196C1] text-white border-[#0196C1] shadow-xs' : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                Cliente Registrado
              </button>
              <button
                type="button"
                onClick={() => {
                  setQuoteOrigin('nuevo');
                  setQuoteType('vendedor');
                  setPublicClientName('');
                }}
                className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                  quoteOrigin === 'nuevo' ? 'bg-amber-600 text-white border-amber-600 shadow-xs' : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                + Cliente Nuevo (Validación)
              </button>
            </div>

            {quoteOrigin === 'nuevo' && (
              <div className="p-3.5 bg-amber-50/80 rounded-xl border border-amber-200 space-y-2 text-xs text-amber-900 animate-in fade-in">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <strong className="block font-bold">Validación Obligatoria de Cliente Nuevo:</strong>
                    <span>Llena los datos fiscales y adjunta el documento PDF de Constancia de Situación Fiscal. La cotización se enviará a revisión con el área de Socios y Coordinador de Ventas.</span>
                  </div>
                </div>
                <div className="pt-2 border-t border-amber-200/60 flex items-center gap-2">
                  <input
                    type="file"
                    accept=".pdf"
                    onChange={e => {
                      if (e.target.files?.[0]) {
                        setConstanciaFileName(e.target.files[0].name);
                        setQuoteStatus('pendiente_revision');
                      }
                    }}
                    className="text-xs text-slate-600 file:mr-4 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-amber-600 file:text-white hover:file:bg-amber-700 cursor-pointer"
                  />
                  {constanciaFileName && (
                    <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-1 rounded-lg border border-emerald-200">
                      📄 {constanciaFileName} adjuntada (Pendiente de validación)
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 1. DATOS DEL CLIENTE, PLANTA, CONTACTO Y TIEMPO DE ENTREGA (CON CAMPOS INTELIGENTES) */}
          <div className="bg-slate-50/90 p-4 rounded-2xl border border-slate-200 space-y-3">
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1.5">
              <label className="text-[11px] font-black text-slate-700 uppercase flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-[#0196C1]" /> 1. Datos del Cliente, Planta & Entrega
              </label>
              <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-lg self-start sm:self-auto">
                ✨ Busca en catálogo o escribe nuevo + Enter para guardar en Supabase
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {/* Row 1, Col 1: Cliente / Razón Social (Buscador Inteligente + Manual) */}
              <div className="bg-white p-3 rounded-xl border border-slate-200 space-y-1.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-black text-slate-500 uppercase block">Cliente / Razón Social</span>
                  <span className="text-[9px] font-bold text-[#0196C1]">
                    {selectedClient && publicClientName.trim().toLowerCase() === selectedClient.name.trim().toLowerCase() ? '✓ Registrado' : 'Enter = Guardar BD'}
                  </span>
                </div>
                <SmartCombobox
                  value={publicClientName}
                  onChange={val => {
                    setPublicClientName(val);
                    const exact = clients.find(c => c.name.toLowerCase() === val.trim().toLowerCase());
                    if (exact) {
                      handleClientChange(exact.id);
                    } else {
                      setSelectedClientId('');
                    }
                  }}
                  onSelectOption={opt => {
                    if (opt.data) {
                      setQuoteOrigin('registrado');
                      handleClientChange(opt.data.id);
                    }
                  }}
                  onCreateCustom={handleQuickCreateClient}
                  createEntityLabel="cliente"
                  options={smartClientOptions}
                  placeholder="Buscar cliente o escribir nombre nuevo y Enter..."
                  showSearchIcon
                  dropdownMinWidth={300}
                  inputClassName="bg-slate-50 font-bold text-slate-800"
                />
              </div>

              {/* Row 1, Col 2: Planta / Sucursal (Buscador Inteligente + Manual) */}
              <div className="bg-white p-3 rounded-xl border border-slate-200 space-y-1.5">
                <span className="text-[10px] font-black text-slate-500 uppercase block">Planta / Sucursal</span>
                <SmartCombobox
                  value={selectedPlantName}
                  onChange={setSelectedPlantName}
                  onSelectOption={opt => {
                    if (opt.data) {
                      setSelectedPlantName(opt.data.name);
                      if (opt.data.id) setSelectedPlantId(opt.data.id);
                      if (opt.data.address) setSelectedPlantAddress(opt.data.address);
                    }
                  }}
                  onCreateCustom={handleQuickCreatePlant}
                  createEntityLabel="planta"
                  options={smartPlantOptions}
                  placeholder="Seleccionar o escribir planta y Enter..."
                  dropdownMinWidth={260}
                  inputClassName="bg-slate-50 font-bold text-slate-800"
                />
              </div>

              {/* Row 1, Col 3: Tiempo de Entrega (Desplegable Inteligente + Manual) */}
              <div className="bg-white p-3 rounded-xl border border-slate-200 space-y-1.5">
                <span className="text-[10px] font-black text-slate-500 uppercase block">Tiempo de Entrega</span>
                <SmartCombobox
                  value={manualDeliveryTime}
                  onChange={setManualDeliveryTime}
                  onCreateCustom={val => handleQuickCreateCatalogOption('delivery_time', val, 'Tiempo de entrega')}
                  createEntityLabel="tiempo de entrega"
                  options={smartDeliveryOptions}
                  placeholder="Ej. Inmediata / 2 a 3 semanas (Enter guarda)..."
                  dropdownMinWidth={260}
                  inputClassName="bg-slate-50 font-bold text-slate-800"
                />
              </div>

              {/* Row 2, Col 1: RFC del Cliente */}
              <div className="bg-white p-3 rounded-xl border border-slate-200 space-y-1.5">
                <span className="text-[10px] font-black text-slate-500 uppercase block">RFC del Cliente</span>
                <input
                  type="text"
                  placeholder="XAXX010101000 (Enter guarda)"
                  value={clientRfcInput}
                  onChange={e => setClientRfcInput(e.target.value.toUpperCase())}
                  onKeyDown={handleSaveClientRfcOnEnter}
                  className="w-full text-xs p-2 bg-slate-50 border border-slate-200 rounded-lg outline-none font-bold font-mono text-slate-800 focus:border-[#0196C1]"
                />
              </div>

              {/* Row 2, Col 2: Atención / Contacto (Desplegable Inteligente + Manual) */}
              <div className="bg-white p-3 rounded-xl border border-slate-200 space-y-1.5">
                <span className="text-[10px] font-black text-slate-500 uppercase block">Atención / Contacto</span>
                <SmartCombobox
                  value={selectedContactName}
                  onChange={setSelectedContactName}
                  onSelectOption={opt => {
                    if (opt.data) {
                      setSelectedContactName(opt.data.name);
                      if (opt.data.role) setSelectedContactRole(opt.data.role);
                      if (opt.data.email) {
                        setSelectedContactEmail(opt.data.email);
                        setClientEmail(opt.data.email);
                      }
                      if (opt.data.phone) setClientWhatsapp(opt.data.phone);
                    }
                  }}
                  onCreateCustom={handleQuickCreateContact}
                  createEntityLabel="contacto"
                  options={smartContactOptions}
                  placeholder="Buscar contacto o escribir y Enter..."
                  dropdownMinWidth={260}
                  inputClassName="bg-slate-50 font-bold text-slate-800"
                />
              </div>

              {/* Row 2, Col 3: Asesor Responsable (Automático del usuario en sesión) */}
              <div className="bg-white p-3 rounded-xl border border-slate-200 space-y-1.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-black text-slate-500 uppercase block">Asesor / Usuario Emisor</span>
                  <span className="text-[9px] font-extrabold uppercase bg-sky-50 text-[#0196C1] border border-sky-200 px-1.5 py-0.5 rounded">
                    Automático
                  </span>
                </div>
                <input
                  type="text"
                  value={agentName || loggedUserName || 'Asesor MVL'}
                  readOnly
                  className="w-full text-xs p-2 bg-slate-100 border border-slate-200 rounded-lg outline-none font-bold text-[#0196C1] cursor-not-allowed"
                />
                {activeLoggedUser && (
                  <span className="text-[10px] text-slate-500 font-medium block truncate">
                    {activeLoggedUser.customJobTitle || activeLoggedUser.role}
                  </span>
                )}
              </div>

              {/* Row 3, Col 1: Domicilio del Cliente (Sincronizado con BD Clientes) */}
              <div className="bg-white p-3 rounded-xl border border-slate-200 space-y-1.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-black text-slate-500 uppercase flex items-center gap-1">
                    <Building2 className="w-3 h-3 text-[#0196C1]" /> Domicilio del Cliente
                  </span>
                  {selectedClient && (
                    <span className="text-[9px] font-bold text-emerald-700">Enter = Guardar BD</span>
                  )}
                </div>
                <input
                  type="text"
                  placeholder="Calle, número, colonia, ciudad..."
                  value={selectedPlantAddress}
                  onChange={e => setSelectedPlantAddress(e.target.value)}
                  onKeyDown={e => handleSaveClientFieldOnEnter(e, 'address', selectedPlantAddress)}
                  className="w-full text-xs p-2 bg-slate-50 border border-slate-200 rounded-lg outline-none font-bold text-slate-800 focus:border-[#0196C1]"
                />
              </div>

              {/* Row 3, Col 2: Correo Electrónico del Cliente (Sincronizado con BD Clientes) */}
              <div className="bg-white p-3 rounded-xl border border-slate-200 space-y-1.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-black text-slate-500 uppercase flex items-center gap-1">
                    <Mail className="w-3 h-3 text-[#0196C1]" /> Correo Electrónico
                  </span>
                  {selectedClient && (
                    <span className="text-[9px] font-bold text-emerald-700">Enter = Guardar BD</span>
                  )}
                </div>
                <input
                  type="email"
                  placeholder="correo@empresa.com"
                  value={clientEmail || selectedContactEmail}
                  onChange={e => {
                    setClientEmail(e.target.value);
                    setSelectedContactEmail(e.target.value);
                  }}
                  onKeyDown={e => handleSaveClientFieldOnEnter(e, 'email', clientEmail || selectedContactEmail)}
                  className="w-full text-xs p-2 bg-slate-50 border border-slate-200 rounded-lg outline-none font-bold text-slate-800 focus:border-[#0196C1]"
                />
              </div>

              {/* Row 3, Col 3: Teléfono / WhatsApp del Cliente (Sincronizado con BD Clientes) */}
              <div className="bg-white p-3 rounded-xl border border-slate-200 space-y-1.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-black text-slate-500 uppercase flex items-center gap-1">
                    <Phone className="w-3 h-3 text-emerald-600" /> Teléfono / WhatsApp
                  </span>
                  {selectedClient && (
                    <span className="text-[9px] font-bold text-emerald-700">Enter = Guardar BD</span>
                  )}
                </div>
                <input
                  type="tel"
                  placeholder="Ej. 477 123 4567"
                  value={clientWhatsapp}
                  onChange={e => setClientWhatsapp(e.target.value)}
                  onKeyDown={e => handleSaveClientFieldOnEnter(e, 'phone', clientWhatsapp)}
                  className="w-full text-xs p-2 bg-slate-50 border border-slate-200 rounded-lg outline-none font-bold text-slate-800 focus:border-[#0196C1]"
                />
              </div>
            </div>
          </div>

          {/* 2. DEFINICIÓN DEL SERVICIO, CONCEPTO & HORAS DE SERVICIO */}
          <div className="bg-slate-50/90 p-4 rounded-2xl border border-slate-200 space-y-3">
            <label className="text-[11px] font-black text-slate-700 uppercase flex items-center gap-1.5">
              <Zap className="w-4 h-4 text-[#0196C1]" /> 2. Tipo de Servicio, Concepto & Horómetro de Operación
            </label>

            {/* Concepto / Título Inteligente */}
            <div className="bg-white p-3 rounded-xl border border-slate-200 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black text-slate-500 uppercase">Concepto / Título de la Propuesta</span>
                <span className="text-[9px] font-bold text-emerald-700">Escribe + Enter para guardar en catálogo</span>
              </div>
              <SmartCombobox
                value={concept}
                onChange={setConcept}
                onCreateCustom={val => handleQuickCreateCatalogOption('concept', val, 'Concepto')}
                createEntityLabel="concepto"
                options={smartConceptOptions}
                placeholder="Selecciona un servicio sugerido o escribe el concepto y Enter..."
                showSearchIcon
                dropdownMinWidth={380}
                inputClassName="bg-slate-50 font-bold text-slate-800"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {[
                { id: 'preventivo', label: 'Preventivo', desc: 'Horómetros programados' },
                { id: 'correctivo', label: 'Correctivo', desc: 'Reparación / Falla' },
                { id: 'predictivo', label: 'Predictivo', desc: 'Termografía / Aceite' },
                { id: 'suministro_refacciones', label: 'Suministro', desc: 'Venta de refacciones' },
                { id: 'personalizado', label: 'Personalizado', desc: 'Tarifa especial libre' }
              ].map(st => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setServiceTypeCategory(st.id as any)}
                  className={`p-2.5 rounded-xl border text-left cursor-pointer transition-all ${
                    serviceTypeCategory === st.id ? 'bg-[#0196C1] text-white border-[#0196C1] shadow-xs' : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  <span className="block text-xs font-black">{st.label}</span>
                  <span className={`text-[9px] ${serviceTypeCategory === st.id ? 'text-sky-100' : 'text-slate-400'}`}>{st.desc}</span>
                </button>
              ))}
            </div>

            {/* Selector de Horómetros para Servicio Preventivo (2k, 4k, 6k, 8k, 16k, 24k hrs) */}
            {serviceTypeCategory === 'preventivo' && (
              <div className="p-3.5 bg-white rounded-xl border border-slate-200 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span className="text-[10px] font-black text-slate-600 uppercase flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-[#0196C1]" /> Horas de Servicio del Equipo (Horómetro):
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const kitItems = getCompressorKitItems(serviceHours as any, eqBrand, eqModel);
                      setStandardItems(kitItems);
                      const hoursFormatted = serviceHours === '2k' ? '2,000' : serviceHours === '4k' ? '4,000' : serviceHours === '6k' ? '6,000' : serviceHours === '8k' ? '8,000' : serviceHours === '16k' ? '16,000' : '24,000';
                      setConcept(`Mantenimiento Preventivo Kit ${serviceHours.toUpperCase()} (${hoursFormatted} hrs) - ${eqType} ${eqBrand} ${eqModel}`);
                    }}
                    className="px-3 py-1.5 bg-[#0196C1] hover:bg-[#017fa4] text-white text-xs font-black rounded-lg cursor-pointer flex items-center gap-1.5 shadow-2xs transition-all self-start sm:self-auto"
                  >
                    <Zap className="w-3.5 h-3.5 text-amber-300" /> Cargar Kit de {serviceHours.toUpperCase()} ({eqBrand})
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                  {[
                    { id: '2k', label: '2,000 hrs', desc: 'Filtros y Aceite Básico' },
                    { id: '4k', label: '4,000 hrs', desc: 'Mantenimiento Preventivo Menor' },
                    { id: '6k', label: '6,000 hrs', desc: 'Preventivo + Válvula Termostática' },
                    { id: '8k', label: '8,000 hrs', desc: 'Mantenimiento Mayor / Kit Válvulas' },
                    { id: '16k', label: '16,000 hrs', desc: 'Overhaul Integral y Rodamientos' },
                    { id: '24k', label: '24,000 hrs', desc: 'Overhaul Mayor y Rodamientos (24k)' }
                  ].map(h => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => setServiceHours(h.id as any)}
                      className={`p-2 rounded-xl border text-xs font-bold transition-all cursor-pointer flex flex-col items-start ${
                        serviceHours === h.id
                          ? 'bg-sky-50 border-[#0196C1] text-[#0196C1] ring-1 ring-[#0196C1]'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <span className="font-black">{h.label}</span>
                      <span className="text-[9px] font-normal text-slate-400 leading-tight">{h.desc}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Presets para Servicio Correctivo (Diagnóstico y Reparación de Falla) */}
            {serviceTypeCategory === 'correctivo' && (
              <div className="p-3.5 bg-amber-50/90 rounded-xl border border-amber-300 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span className="text-[11px] font-black text-amber-950 uppercase flex items-center gap-1.5">
                    <Wrench className="w-4 h-4 text-amber-600" /> Diagnóstico y Reparación de Falla (Servicio Correctivo):
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-amber-800 font-bold bg-amber-200/70 px-2 py-0.5 rounded">
                      Atención Urgente / En Sitio
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setCorrectiveTypeForEdit('diagnostico');
                        setEditingCorrectiveItems(getCorrectivePresetItems('diagnostico', eqBrand, eqModel, linkedCustomerKitItems));
                        setShowEditCorrectiveModal(true);
                      }}
                      className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs transition-all"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> ✏️ Editar / Personalizar Paquete
                    </button>
                  </div>
                </div>
                <p className="text-xs text-amber-900 leading-snug">
                  Haz clic en un diagnóstico o tipo de falla técnica para cargar automáticamente la mano de obra especializada y refacciones usuales:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setStandardItems(getCorrectivePresetItems('diagnostico', eqBrand, eqModel, linkedCustomerKitItems));
                      setConcept(`Servicio Correctivo: Diagnóstico Técnico Especializado en Sitio - ${eqBrand} ${eqModel}`);
                    }}
                    className="p-2.5 bg-white hover:bg-amber-100 border border-amber-300 rounded-xl text-left cursor-pointer transition-all shadow-2xs flex flex-col justify-between"
                  >
                    <span className="text-xs font-black text-amber-950 flex items-center gap-1">🔍 Diagnóstico en Sitio</span>
                    <span className="text-[9px] text-amber-700 font-medium mt-1">Revisión electromecánica & código de falla ($2,800)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStandardItems(getCorrectivePresetItems('sobrecalentamiento', eqBrand, eqModel, linkedCustomerKitItems));
                      setConcept(`Servicio Correctivo: Alta Temperatura y Falla Térmica - ${eqBrand} ${eqModel}`);
                    }}
                    className="p-2.5 bg-white hover:bg-amber-100 border border-amber-300 rounded-xl text-left cursor-pointer transition-all shadow-2xs flex flex-col justify-between"
                  >
                    <span className="text-xs font-black text-amber-950 flex items-center gap-1">🔥 Alta Temperatura</span>
                    <span className="text-[9px] text-amber-700 font-medium mt-1">Kit termostático, radiador & refrigerante</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStandardItems(getCorrectivePresetItems('presion', eqBrand, eqModel, linkedCustomerKitItems));
                      setConcept(`Servicio Correctivo: Falla de Presión y Válvula Admisión - ${eqBrand} ${eqModel}`);
                    }}
                    className="p-2.5 bg-white hover:bg-amber-100 border border-amber-300 rounded-xl text-left cursor-pointer transition-all shadow-2xs flex flex-col justify-between"
                  >
                    <span className="text-xs font-black text-amber-950 flex items-center gap-1">📉 Falla de Presión</span>
                    <span className="text-[9px] text-amber-700 font-medium mt-1">Kit válvula admisión, solenoide & calibración</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStandardItems(getCorrectivePresetItems('fuga_aceite', eqBrand, eqModel, linkedCustomerKitItems));
                      setConcept(`Servicio Correctivo: Fuga de Aceite y Paso a Red - ${eqBrand} ${eqModel}`);
                    }}
                    className="p-2.5 bg-white hover:bg-amber-100 border border-amber-300 rounded-xl text-left cursor-pointer transition-all shadow-2xs flex flex-col justify-between"
                  >
                    <span className="text-xs font-black text-amber-950 flex items-center gap-1">💧 Fuga / Arrastre Aceite</span>
                    <span className="text-[9px] text-amber-700 font-medium mt-1">Separador de aceite & línea de recuperación</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStandardItems(getCorrectivePresetItems('electrico', eqBrand, eqModel, linkedCustomerKitItems));
                      setConcept(`Servicio Correctivo: Falla en Circuito Eléctrico y Control - ${eqBrand} ${eqModel}`);
                    }}
                    className="p-2.5 bg-white hover:bg-amber-100 border border-amber-300 rounded-xl text-left cursor-pointer transition-all shadow-2xs flex flex-col justify-between"
                  >
                    <span className="text-xs font-black text-amber-950 flex items-center gap-1">⚡ Falla Eléctrica / Control</span>
                    <span className="text-[9px] text-amber-700 font-medium mt-1">Contactores, relevador térmico & meggeo</span>
                  </button>
                </div>
              </div>
            )}

            {/* Presets para Servicio Predictivo */}
            {serviceTypeCategory === 'predictivo' && (
              <div className="p-3.5 bg-indigo-50/90 rounded-xl border border-indigo-200 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <span className="text-[11px] font-black text-indigo-950 uppercase flex items-center gap-1.5">
                    <Activity className="w-4 h-4 text-indigo-600" /> Mantenimiento Predictivo & Monitoreo de Condición:
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setStandardItems([
                        { partida: 1, description: 'Estudio de Termografía Infrarroja en Tableros Eléctricos y Unidad Compresora', brand: 'Fluke / MVL', quantity: 1, unit: 'servicio', catalogPrice: 2400, total: 2400, deliveryTime: 'Inmediata' },
                        { partida: 2, description: 'Análisis Físico-Químico y Espectrométrico de Aceite Lubricante Sintético en Laboratorio', brand: 'Spectro / MVL', quantity: 1, unit: 'servicio', catalogPrice: 1850, total: 1850, deliveryTime: '3 a 5 días' },
                        { partida: 3, description: 'Medición de Vibraciones Mecánicas y Detección de Fugas por Ultrasonido Acústico', brand: 'SDT / MVL', quantity: 1, unit: 'servicio', catalogPrice: 2600, total: 2600, deliveryTime: 'Inmediata' }
                      ]);
                      setConcept(`Servicio Predictivo Integral: Termografía, Ultrasonido y Análisis de Aceite - ${eqBrand} ${eqModel}`);
                    }}
                    className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg cursor-pointer flex items-center gap-1 self-start sm:self-auto"
                  >
                    <Zap className="w-3.5 h-3.5 text-amber-300" /> Cargar Paquete Predictivo
                  </button>
                </div>
                <p className="text-xs text-indigo-800">
                  Incluye termografía con cámara calibrada, análisis de degradación de aceite en laboratorio certificado y reporte de anomalías para prevenir paros no programados.
                </p>
              </div>
            )}
          </div>

          {/* 3. ASIGNACIÓN, DATOS DE EQUIPOS Y ADJUNTOS (FOTO DE PLACA, SERIE & MANUAL PDF) */}
          <div className="bg-slate-50/90 p-4 rounded-2xl border border-slate-200 space-y-3">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
              <label className="text-[11px] font-black text-slate-700 uppercase flex items-center gap-1.5">
                <Cpu className="w-4 h-4 text-[#0196C1]" /> 3. Datos Técnicos del Equipo, No. de Serie & Adjuntos
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewEquipmentModal(true)}
                  className="text-[10px] font-black px-2.5 py-1 rounded-lg bg-purple-100 text-purple-800 hover:bg-purple-200 flex items-center gap-1 cursor-pointer transition-all shadow-2xs"
                >
                  <Plus className="w-3 h-3" /> + Registrar Nuevo Equipo (Otros)
                </button>
                <button
                  type="button"
                  onClick={() => setIsNewEquipmentOnTheFly(!isNewEquipmentOnTheFly)}
                  className={`text-[10px] font-black px-2.5 py-1 rounded-lg flex items-center gap-1 cursor-pointer transition-all ${
                    isNewEquipmentOnTheFly ? 'bg-emerald-100 text-emerald-800' : 'bg-sky-50 text-[#0196C1] hover:bg-sky-100'
                  }`}
                >
                  <Plus className="w-3 h-3" /> {isNewEquipmentOnTheFly ? '✓ Guardar en Catálogo' : 'Dar de alta al vuelo'}
                </button>
              </div>
            </div>

            {/* Campo Desplegable Inteligente: Equipo / Marca desde el Catálogo */}
            <div className="p-3.5 bg-white rounded-xl border border-slate-200 shadow-2xs space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                <div>
                  <label className="text-[11px] font-black text-slate-800 uppercase flex items-center gap-1.5">
                    <Box className="w-4 h-4 text-[#0196C1]" /> Buscador Inteligente de Equipo / Producto del Catálogo
                  </label>
                  <span className="text-[10px] text-slate-500 block">
                    Busca por marca, modelo, número de serie o código de almacén para auto-llenar los datos, o escríbelos libremente abajo
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[9px] font-extrabold text-[#0196C1] bg-sky-50 px-2 py-0.5 rounded-full border border-sky-200">
                    {smartEquipmentCatalogOptions.length} en catálogo
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setNewEqBrand(eqBrand || '');
                      setNewEqModel(eqModel || '');
                      setShowNewEquipmentModal(true);
                    }}
                    className="px-2.5 py-1 bg-purple-600 hover:bg-purple-700 text-white text-[10px] font-black rounded-lg flex items-center gap-1 cursor-pointer transition-colors shadow-2xs shrink-0"
                    title="Registrar una nueva marca o producto en el catálogo permanente"
                  >
                    <Plus className="w-3.5 h-3.5" /> + Nueva Marca / Producto
                  </button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <div className="flex-1">
                  <SmartCombobox
                    value={equipmentCatalogQuery}
                    onChange={val => {
                      setEquipmentCatalogQuery(val);
                      if (!val.trim()) setSelectedEquipmentId('');
                    }}
                    onSelectOption={opt => {
                      if (opt.data?.catalogKey) {
                        handleEquipmentCatalogSelect(opt.data.catalogKey);
                      }
                    }}
                    onCreateCustom={val => handleQuickCreateEquipment(val, false)}
                    createEntityLabel="equipo"
                    options={smartEquipmentCatalogOptions}
                    placeholder={`Buscar equipo o escribir nuevo y Enter (${smartEquipmentCatalogOptions.length} disponibles)...`}
                    showSearchIcon
                    dropdownMinWidth={360}
                    inputClassName="bg-slate-50 font-bold text-slate-800 py-2.5 rounded-xl"
                    footerAction={{
                      label: 'Crear Registro: Nueva Marca o Producto en el Catálogo...',
                      onClick: () => {
                        setNewEqBrand(eqBrand || '');
                        setNewEqModel(eqModel || '');
                        setShowNewEquipmentModal(true);
                      }
                    }}
                  />
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setNewEqBrand(eqBrand || '');
                    setNewEqModel(eqModel || '');
                    setShowNewEquipmentModal(true);
                  }}
                  className="px-3 py-2 bg-slate-100 hover:bg-purple-50 text-slate-700 hover:text-purple-700 border border-slate-200 hover:border-purple-300 text-xs font-bold rounded-xl flex items-center justify-center gap-1 cursor-pointer shrink-0 transition-colors"
                  title="Abrir formulario para dar de alta una nueva marca o equipo en el catálogo"
                >
                  <Plus className="w-3.5 h-3.5 text-purple-600" />
                  <span>Nuevo Registro</span>
                </button>
              </div>
            </div>

            {/* Casillas Inteligentes de Marca, Modelo, Tipo, Serie, Capacidad y Voltaje */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div>
                <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1">Tipo de Equipo</label>
                <select
                  value={eqType}
                  onChange={e => setEqType(e.target.value as any)}
                  className="w-full text-xs p-2 bg-white border border-slate-200 rounded-lg outline-none font-bold text-slate-800 focus:border-[#0196C1]"
                >
                  <option value="Compresor">Compresor Tornillo</option>
                  <option value="Secador">Secador Refrigerativo</option>
                  <option value="Aire Acondicionado">Aire Acondicionado</option>
                  <option value="Otros">Bomba Vacío / Chiller / Otros</option>
                </select>
              </div>

              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="block text-[10px] font-extrabold text-slate-500 uppercase">Marca (Editable)</label>
                  <span className="text-[9px] text-emerald-700 font-bold">Enter = BD</span>
                </div>
                <SmartCombobox
                  value={eqBrand}
                  onChange={setEqBrand}
                  onCreateCustom={val => handleQuickCreateCatalogOption('brand', val, 'Marca')}
                  createEntityLabel="marca"
                  options={smartBrandOptions}
                  placeholder="Kaeser, York, Atlas..."
                  dropdownMinWidth={210}
                  clearable={false}
                  inputClassName="font-bold text-slate-800"
                />
              </div>

              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="block text-[10px] font-extrabold text-slate-500 uppercase">Modelo / Producto</label>
                  <span className="text-[9px] text-emerald-700 font-bold">Enter = BD</span>
                </div>
                <SmartCombobox
                  value={eqModel}
                  onChange={setEqModel}
                  onSelectOption={opt => {
                    if (opt.data?.eq) {
                      const eq = opt.data.eq;
                      setEqBrand(eq.brand || eqBrand);
                      setEqModel(eq.model || opt.label);
                      if (eq.serialNumber) setEqSerial(eq.serialNumber);
                      if (eq.capacity) setEqCapacity(eq.capacity);
                      if (eq.voltage) setEqVoltage(eq.voltage);
                      if (eq.type === 'compresor') setEqType('Compresor');
                      else if (eq.type === 'secador') setEqType('Secador');
                      else if (eq.type === 'aire_acondicionado') setEqType('Aire Acondicionado');
                    }
                  }}
                  onCreateCustom={val => handleQuickCreateEquipment(val, true)}
                  createEntityLabel="modelo/equipo"
                  options={smartModelOptions}
                  placeholder="BSD 50, GA75, YHKE..."
                  dropdownMinWidth={240}
                  clearable={false}
                  inputClassName="font-bold text-slate-800"
                />
              </div>

              <div>
                <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1 flex items-center gap-1">
                  <Hash className="w-3 h-3 text-[#0196C1]" /> No. de Serie / Placa
                </label>
                <input
                  type="text"
                  value={eqSerial}
                  onChange={e => setEqSerial(e.target.value)}
                  onKeyDown={handleSaveEqSerialOnEnter}
                  placeholder="Ej. 1030, SN-88921 (Enter)"
                  className="w-full text-xs p-2 bg-white border border-slate-200 focus:border-[#0196C1] rounded-lg outline-none font-mono font-bold text-slate-800"
                />
              </div>

              <div>
                <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1">Capacidad</label>
                <SmartCombobox
                  value={eqCapacity}
                  onChange={setEqCapacity}
                  onCreateCustom={val => handleQuickCreateCatalogOption('capacity', val, 'Capacidad')}
                  createEntityLabel="capacidad"
                  options={smartCapacityOptions}
                  placeholder="50 HP / 1.5 TR"
                  dropdownMinWidth={160}
                  clearable={false}
                  inputClassName="font-bold text-slate-800"
                />
              </div>

              <div>
                <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1">Voltaje</label>
                <SmartCombobox
                  value={eqVoltage}
                  onChange={setEqVoltage}
                  onCreateCustom={val => handleQuickCreateCatalogOption('voltage', val, 'Voltaje')}
                  createEntityLabel="voltaje"
                  options={smartVoltageOptions}
                  placeholder="220V 3F, 440V"
                  dropdownMinWidth={160}
                  clearable={false}
                  inputClassName="text-slate-800"
                />
              </div>
            </div>

            {/* Banner de Ayuda y Guardado Rápido */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 bg-sky-50/70 rounded-xl border border-sky-200/80 text-[11px]">
              <div className="flex items-center gap-2 text-slate-700">
                <CheckCircle2 className="w-4 h-4 text-[#0196C1] shrink-0" />
                <span>
                  <strong>Equipo / Marca 100% editable:</strong> Puedes seleccionarlo desde el desplegable del catálogo o escribir directamente la marca y modelo en las casillas.
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!eqBrand.trim()) {
                    alert('Por favor escribe al menos una marca para guardar en el catálogo.');
                    return;
                  }
                  if (setEquipment) {
                    const alreadyExists = equipment.some(e => e.brand.toLowerCase() === eqBrand.trim().toLowerCase() && e.model.toLowerCase() === eqModel.trim().toLowerCase());
                    if (alreadyExists) {
                      alert(`El registro "${eqBrand} ${eqModel}" ya está dado de alta en el catálogo.`);
                      return;
                    }
                    const newEq: Equipment = {
                      id: 'eq_' + Date.now(),
                      clientId: selectedClientId || 'general_catalog',
                      plantId: selectedClient?.plants?.[0]?.id || 'p_1',
                      name: `${eqBrand.trim()} ${eqModel.trim() || 'Equipo'}`,
                      brand: eqBrand.trim(),
                      model: eqModel.trim() || 'Estándar',
                      serialNumber: eqSerial.trim() || `SN-${Date.now().toString().slice(-4)}`,
                      capacity: eqCapacity.trim() || 'N/A',
                      voltage: eqVoltage || '220V 3F',
                      filtersRequired: 'Kit estándar',
                      engineHours: 1000,
                      oilType: 'Sintético S-460',
                      lastMaintenance: new Date().toISOString().split('T')[0],
                      nextMaintenance: new Date(Date.now() + 90 * 86400000).toISOString().split('T')[0],
                      status: 'active',
                      type: eqType === 'Compresor' ? 'compresor' : eqType === 'Secador' ? 'secador' : eqType === 'Aire Acondicionado' ? 'aire_acondicionado' : 'otros',
                      dataPlatePhotoUrl: dataPlatePhotoUrl || undefined
                    };
                    setEquipment(prev => [newEq, ...prev]);
                    saveToStorage('mvl_equipment', [newEq, ...equipment]);
                    persistEquipmentToSupabase(newEq).catch(err => console.warn(err));
                    alert(`✓ "${eqBrand} ${eqModel}" guardado con éxito en el catálogo de productos y marcas.`);
                  }
                }}
                className="px-2.5 py-1 bg-white hover:bg-sky-100 text-[#0196C1] border border-sky-300 rounded-lg font-bold text-[10px] cursor-pointer flex items-center gap-1 shrink-0 self-start sm:self-auto transition-all shadow-2xs"
                title="Guardar la marca y modelo actuales en el catálogo permanente de MVL"
              >
                <Plus className="w-3 h-3" /> Guardar marca/producto actual en catálogo
              </button>
            </div>

            {/* ADJUNTOS TÉCNICOS */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
              <div className="bg-white p-3 rounded-xl border border-slate-200 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-[10px] font-black text-slate-700 uppercase flex items-center gap-1.5">
                    <Camera className="w-3.5 h-3.5 text-[#0196C1]" /> Foto de Placa de Datos
                  </span>
                  {dataPlatePhotoUrl && (
                    <span className="text-[9px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full flex items-center gap-1">
                      <Check className="w-2.5 h-2.5" /> Placa Adjunta
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <label className="flex-1 px-3 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 border-dashed rounded-xl cursor-pointer text-center text-[10px] font-bold text-slate-600 flex items-center justify-center gap-1.5 transition-all">
                    <Upload className="w-3.5 h-3.5 text-slate-400" />
                    <span>{dataPlatePhotoUrl ? 'Cambiar Foto de Placa' : 'Subir Foto de Placa (JPG/PNG)'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={e => {
                        const file = e.target.files?.[0];
                        if (file) {
                          setDataPlatePhotoUrl(URL.createObjectURL(file));
                        }
                      }}
                    />
                  </label>
                  {dataPlatePhotoUrl && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setTechnicalDocModal({
                          type: 'plate',
                          equipmentName: concept || `${eqBrand} ${eqModel}`,
                          equipmentBrand: eqBrand,
                          equipmentModel: eqModel,
                          equipmentSerial: eqSerial,
                          imageUrl: dataPlatePhotoUrl
                        })}
                        className="px-2 py-2 bg-sky-50 hover:bg-sky-100 text-[#0196C1] rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                        title="Ver foto de placa"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Ver</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDataPlatePhotoUrl(null)}
                        className="p-2 text-red-500 hover:bg-red-50 rounded-lg cursor-pointer"
                        title="Eliminar foto"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="bg-white p-3 rounded-xl border border-slate-200 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-[10px] font-black text-slate-700 uppercase flex items-center gap-1.5">
                    <FileDown className="w-3.5 h-3.5 text-[#0196C1]" /> Manual Técnico / Guía PDF
                  </span>
                  {manualPdfUrl && (
                    <span className="text-[9px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full flex items-center gap-1">
                      <Check className="w-2.5 h-2.5" /> PDF Vinculado
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <label className="flex-1 px-3 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 border-dashed rounded-xl cursor-pointer text-center text-[10px] font-bold text-slate-600 flex items-center justify-center gap-1.5 transition-all">
                    <Upload className="w-3.5 h-3.5 text-slate-400" />
                    <span>{manualPdfUrl ? 'Cambiar Manual Técnico PDF' : 'Adjuntar Manual / Despiece (PDF)'}</span>
                    <input
                      type="file"
                      accept=".pdf"
                      className="hidden"
                      onChange={e => {
                        const file = e.target.files?.[0];
                        if (file) {
                          setManualPdfUrl(`manuales/${file.name}`);
                        }
                      }}
                    />
                  </label>
                  {manualPdfUrl && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setTechnicalDocModal({
                          type: 'manual',
                          equipmentName: concept || `${eqBrand} ${eqModel}`,
                          equipmentBrand: eqBrand,
                          equipmentModel: eqModel,
                          equipmentSerial: eqSerial,
                          manualUrl: manualPdfUrl
                        })}
                        className="px-2 py-2 bg-purple-50 hover:bg-purple-100 text-purple-700 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                        title="Ver manual técnico"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Ver</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setManualPdfUrl(null)}
                        className="p-2 text-red-500 hover:bg-red-50 rounded-lg cursor-pointer"
                        title="Eliminar manual"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* 4. PARTIDAS Y ALCANCE SEGÚN CATEGORÍA DE COTIZACIÓN */}
          {(quoteCategory === 'standard' || quoteCategory === 'personalizado') && (
            <div className="bg-slate-50/90 p-4 rounded-2xl border border-slate-200 space-y-4">
              <div className="flex justify-between items-center">
                <label className="text-[11px] font-black text-slate-700 uppercase flex items-center gap-1.5">
                  <ShoppingCart className="w-4 h-4 text-[#0196C1]" /> 4. Partidas de Refacciones (Búsqueda Automática en Stock & Costos Editables)
                </label>
                <span className="text-[10px] font-extrabold text-[#0196C1] bg-sky-50 px-2 py-0.5 rounded">
                  {standardItems.length} Partidas agregadas
                </span>
              </div>

              {/* Refacciones del Catálogo Oficial de Kits del Cliente (CustomerKitsModule) */}
              {linkedCustomerKitItems.length > 0 && (
                <div className="bg-emerald-50/90 p-3.5 rounded-xl border border-emerald-300 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span className="text-[10px] font-black text-emerald-950 uppercase flex items-center gap-1.5">
                      <PackageCheck className="w-4 h-4 text-emerald-600" />
                      Refacciones & Kits Vinculados del Cliente ({selectedClient?.name || 'Cliente'} - {eqBrand} {eqModel} {eqSerial ? `SN: ${eqSerial}` : ''}) [{linkedCustomerKitItems.length} Encontradas]:
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleLoadAllRecommendedParts}
                        className="px-3 py-1 bg-emerald-700 hover:bg-emerald-800 text-white text-[10px] font-black rounded-lg cursor-pointer flex items-center gap-1 shadow-xs transition-all"
                      >
                        <Plus className="w-3 h-3" /> + Cargar Todos los Kits ({linkedCustomerKitItems.length})
                      </button>
                      <span className="text-[9px] text-emerald-800 font-bold bg-emerald-200/80 px-2 py-0.5 rounded">
                        Kits OEM Sugeridos
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    {linkedCustomerKitItems.map(kitItem => (
                      <div
                        key={kitItem.id}
                        className="p-2.5 bg-white rounded-xl border border-emerald-200 shadow-2xs flex flex-col justify-between hover:border-emerald-400 transition-all text-xs"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1 mb-1">
                            <span className="text-[9px] font-bold text-emerald-800 bg-emerald-50 px-1.5 py-0.5 rounded font-mono">
                              {kitItem.partNumber}
                            </span>
                            <span className="text-[8px] font-black px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
                              {kitItem.periodHours ? `${kitItem.periodHours} Hrs` : 'Kit OEM'}
                            </span>
                          </div>
                          <p className="font-bold text-slate-800 text-[11px] line-clamp-2 leading-tight">
                            {kitItem.description}
                          </p>
                          <span className="text-[9px] text-slate-400 font-semibold block mt-0.5">
                            Ref: {kitItem.referenceCode || 'OEM'} | {kitItem.equipmentModel}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-1 pt-2 mt-2 border-t border-slate-100">
                          <div>
                            <span className="font-black text-slate-900 text-xs">
                              ${(kitItem.currency === 'USD' ? kitItem.price * 20 : kitItem.price).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                            </span>
                            {kitItem.currency === 'USD' && (
                              <span className="text-[9px] text-slate-400 block">${kitItem.price} USD</span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const priceMxn = kitItem.currency === 'USD' ? Math.round(kitItem.price * 20) : kitItem.price;
                              const newItem: QuoteItem = {
                                partida: standardItems.length + 1,
                                description: kitItem.description,
                                brand: eqBrand || kitItem.clientName || 'OEM',
                                quantity: 1,
                                unit: kitItem.unit || 'pza',
                                partNumber: kitItem.partNumber,
                                catalogPrice: priceMxn,
                                total: priceMxn,
                                deliveryTime: (kitItem.stock || 0) > 0 ? 'Inmediata (Stock)' : '3 a 5 días (Sobre Pedido)',
                                inStock: (kitItem.stock || 0) > 0,
                                stockQty: kitItem.stock || 5
                              };
                              setStandardItems(prev => [...prev, newItem]);
                            }}
                            className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-black rounded-lg cursor-pointer flex items-center gap-1 transition-all shadow-2xs"
                          >
                            <Plus className="w-3 h-3" /> Agregar
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Auto-Linked Refacciones Vinculadas Automáticamente al Equipo */}
              {autoLinkedInventory.length > 0 && (
                <div className="bg-sky-50/70 p-3.5 rounded-xl border border-sky-200/80 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <span className="text-[10px] font-black text-sky-950 uppercase flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 text-amber-500" />
                      Refacciones Vinculadas en Almacén para {eqBrand} {eqModel || eqType} ({autoLinkedInventory.length}):
                    </span>
                    <span className="text-[9px] text-sky-700 font-bold bg-sky-100/80 px-2 py-0.5 rounded self-start sm:self-auto">
                      Vinculación Inteligente por Marca / Modelo
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                    {autoLinkedInventory.map(inv => (
                      <div
                        key={inv.id}
                        className="p-2.5 bg-white rounded-xl border border-sky-100 shadow-2xs flex flex-col justify-between hover:border-sky-300 transition-all text-xs"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1 mb-1">
                            <span className="text-[9px] font-bold text-sky-800 bg-sky-50 px-1.5 py-0.5 rounded font-mono">
                              {inv.code}
                            </span>
                            <span className={`text-[8px] font-black px-1.5 py-0.5 rounded ${
                              inv.stock > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
                            }`}>
                              {inv.stock > 0 ? `Stock: ${inv.stock}` : 'Sobre Pedido'}
                            </span>
                          </div>
                          <p className="font-bold text-slate-800 text-[11px] line-clamp-2 leading-tight">
                            {inv.name}
                          </p>
                          {inv.brand && (
                            <span className="text-[9px] text-slate-400 font-semibold block mt-0.5">
                              Marca: {inv.brand}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-1 pt-2 mt-2 border-t border-slate-100">
                          <span className="font-black text-slate-900 text-xs">
                            ${inv.price?.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleQuickAddInventoryItem(inv)}
                            className="px-2 py-1 bg-[#0196C1] hover:bg-[#017fa4] text-white text-[10px] font-black rounded-lg cursor-pointer flex items-center gap-1 transition-all shadow-2xs"
                          >
                            <Plus className="w-3 h-3" /> Agregar
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Captura con Buscador Inteligente en Inventario, Kits & Servicios + Entrada Libre */}
              <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <span className="text-[10px] font-bold text-slate-600 uppercase block">
                    Buscar Refacción, Producto, Kit o Servicio (o escribir manualmente):
                  </span>
                  <span className="text-[9px] font-bold text-[#0196C1]">
                    Al seleccionar del desplegable se auto-llenan Marca, No. de Parte y Precio
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <div className="sm:col-span-4">
                    <SmartCombobox
                      value={customItemDesc}
                      onChange={val => {
                        setCustomItemDesc(val);
                        setSelectedInventoryId('');
                      }}
                      onSelectOption={opt => {
                        if (opt.data) {
                          setCustomItemDesc(opt.data.description);
                          setCustomItemBrand(opt.data.brand);
                          setCustomItemPartNo(opt.data.partNumber);
                          setCustomItemPrice(opt.data.price);
                          setCustomItemUnit(opt.data.unit);
                          setSelectedInventoryId(opt.data.inventoryId || '');
                        }
                      }}
                      onCreateCustom={val =>
                        handleQuickCreateInventoryRecord({
                          description: val,
                          brand: customItemBrand,
                          partNumber: customItemPartNo,
                          price: customItemPrice,
                          unit: customItemUnit,
                          onCreated: item => {
                            setCustomItemDesc(item.name);
                            if (!customItemPartNo) setCustomItemPartNo(item.code);
                            setSelectedInventoryId(item.id);
                          }
                        })
                      }
                      createEntityLabel="producto"
                      options={smartPartAndServiceOptions}
                      placeholder="Buscar producto o escribir nuevo y Enter..."
                      showSearchIcon
                      dropdownMinWidth={360}
                      inputClassName="bg-slate-50 font-bold text-slate-800"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <SmartCombobox
                      value={customItemBrand}
                      onChange={setCustomItemBrand}
                      onCreateCustom={val => handleQuickCreateCatalogOption('brand', val, 'Marca')}
                      createEntityLabel="marca"
                      options={smartBrandOptions}
                      placeholder="Marca..."
                      dropdownMinWidth={200}
                      clearable={false}
                      inputClassName="bg-slate-50 font-semibold text-slate-800"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <SmartCombobox
                      value={customItemPartNo}
                      onChange={setCustomItemPartNo}
                      onSelectOption={opt => {
                        if (opt.data) {
                          setCustomItemDesc(opt.data.description);
                          setCustomItemBrand(opt.data.brand);
                          setCustomItemPartNo(opt.data.partNumber);
                          setCustomItemPrice(opt.data.price);
                          setCustomItemUnit(opt.data.unit);
                          setSelectedInventoryId(opt.data.inventoryId || '');
                        }
                      }}
                      onCreateCustom={val =>
                        handleQuickCreateInventoryRecord({
                          description: customItemDesc.trim() || val,
                          brand: customItemBrand,
                          partNumber: val,
                          price: customItemPrice,
                          unit: customItemUnit,
                          onCreated: item => {
                            setCustomItemPartNo(item.code);
                            setSelectedInventoryId(item.id);
                          }
                        })
                      }
                      createEntityLabel="no. de parte"
                      options={smartPartNumberOptions}
                      placeholder="No. Parte / Código"
                      dropdownMinWidth={280}
                      clearable={false}
                      inputClassName="bg-slate-50 font-mono text-slate-700"
                    />
                  </div>

                  <div className="sm:col-span-2 flex gap-1">
                    <input
                      type="number"
                      min="1"
                      placeholder="Cant."
                      value={customItemQty}
                      onChange={e => setCustomItemQty(Number(e.target.value))}
                      className="w-14 text-xs p-2 bg-slate-50 border border-slate-200 rounded-lg text-center font-bold outline-none focus:border-[#0196C1]"
                    />
                    <input
                      type="number"
                      step="0.01"
                      placeholder="Precio Unit."
                      value={customItemPrice || ''}
                      onChange={e => setCustomItemPrice(Number(e.target.value))}
                      className="flex-1 min-w-0 text-xs p-2 bg-slate-50 border border-slate-200 rounded-lg text-right font-bold outline-none focus:border-[#0196C1]"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleAddPartFromInventory}
                    className="sm:col-span-2 py-2 bg-[#0196C1] hover:bg-[#017fa4] text-white text-xs font-bold rounded-lg cursor-pointer flex items-center justify-center gap-1 shadow-2xs"
                  >
                    <Plus className="w-3.5 h-3.5" /> Agregar
                  </button>
                </div>
              </div>

              {/* Items Table con edición inteligente en línea de Descripción, Marca, Costos y Cantidades */}
              <div className="overflow-x-auto border border-slate-200 rounded-xl bg-white">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 font-extrabold uppercase text-[9px] border-b border-slate-200">
                      <th className="py-2 px-2.5">#</th>
                      <th className="py-2 px-2.5 min-w-[220px]">Descripción de la Partida</th>
                      <th className="py-2 px-2.5 min-w-[130px]">Marca</th>
                      <th className="py-2 px-2.5 min-w-[115px]">No. Parte</th>
                      <th className="py-2 px-2.5">Stock Almacén</th>
                      <th className="py-2 px-2.5 text-center w-20">Cant.</th>
                      <th className="py-2 px-2.5 text-right w-32">P. Unitario ({quoteCurrency})</th>
                      <th className="py-2 px-2.5 text-right">Total</th>
                      <th className="py-2 px-2.5 text-center">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {standardItems.map((item, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="py-2 px-2.5 font-bold text-slate-500">{item.partida}</td>
                        <td className="py-2 px-2">
                          <SmartCombobox
                            value={item.description}
                            onChange={val => handleUpdateStandardItem(idx, 'description', val)}
                            onSelectOption={opt => {
                              if (opt.data) {
                                setStandardItems(prev => {
                                  const copy = [...prev];
                                  const qty = copy[idx]?.quantity || 1;
                                  copy[idx] = {
                                    ...copy[idx],
                                    description: opt.data!.description,
                                    brand: opt.data!.brand || copy[idx]?.brand || '',
                                    partNumber: opt.data!.partNumber || copy[idx]?.partNumber || '',
                                    unit: opt.data!.unit || copy[idx]?.unit || 'pza',
                                    catalogPrice: opt.data!.price,
                                    total: Number((qty * opt.data!.price).toFixed(2)),
                                    inStock: opt.data!.inStock,
                                    stockQty: opt.data!.stockQty,
                                    deliveryTime: opt.data!.deliveryTime
                                  };
                                  return copy;
                                });
                              }
                            }}
                            onCreateCustom={val =>
                              handleQuickCreateInventoryRecord({
                                description: val,
                                brand: item.brand,
                                partNumber: item.partNumber,
                                price: item.catalogPrice,
                                unit: item.unit,
                                onCreated: created => {
                                  handleUpdateStandardItem(idx, 'description', created.name);
                                  if (!item.partNumber) handleUpdateStandardItem(idx, 'partNumber', created.code);
                                }
                              })
                            }
                            createEntityLabel="producto"
                            options={smartPartAndServiceOptions}
                            placeholder="Buscar o escribir partida y Enter..."
                            dropdownMinWidth={340}
                            clearable={false}
                            inputClassName="px-2 py-1 bg-slate-50 font-bold text-slate-800"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <SmartCombobox
                            value={item.brand || ''}
                            onChange={val => handleUpdateStandardItem(idx, 'brand', val)}
                            onCreateCustom={val => handleQuickCreateCatalogOption('brand', val, 'Marca')}
                            createEntityLabel="marca"
                            options={smartBrandOptions}
                            placeholder="Marca..."
                            dropdownMinWidth={190}
                            clearable={false}
                            inputClassName="px-2 py-1 bg-slate-50 font-bold text-xs"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <SmartCombobox
                            value={item.partNumber || ''}
                            onChange={val => handleUpdateStandardItem(idx, 'partNumber', val)}
                            onSelectOption={opt => {
                              if (opt.data) {
                                setStandardItems(prev => {
                                  const copy = [...prev];
                                  const qty = copy[idx]?.quantity || 1;
                                  copy[idx] = {
                                    ...copy[idx],
                                    description: opt.data!.description,
                                    brand: opt.data!.brand || copy[idx]?.brand || '',
                                    partNumber: opt.data!.partNumber,
                                    catalogPrice: opt.data!.price,
                                    total: Number((qty * opt.data!.price).toFixed(2)),
                                    inStock: opt.data!.inStock,
                                    stockQty: opt.data!.stockQty,
                                    deliveryTime: opt.data!.deliveryTime
                                  };
                                  return copy;
                                });
                              }
                            }}
                            onCreateCustom={val =>
                              handleQuickCreateInventoryRecord({
                                description: item.description?.trim() || val,
                                brand: item.brand,
                                partNumber: val,
                                price: item.catalogPrice,
                                unit: item.unit,
                                onCreated: created => handleUpdateStandardItem(idx, 'partNumber', created.code)
                              })
                            }
                            createEntityLabel="no. de parte"
                            options={smartPartNumberOptions}
                            placeholder="No. Parte"
                            dropdownMinWidth={260}
                            clearable={false}
                            inputClassName="px-2 py-1 bg-slate-50 font-mono text-slate-600"
                          />
                        </td>
                        <td className="py-2 px-2.5">
                          <span className={`text-[9px] font-black px-1.5 py-0.5 rounded whitespace-nowrap ${item.inStock ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                            {item.inStock ? `✓ En Stock (${item.stockQty || 1})` : '⏳ Sobre Pedido'}
                          </span>
                        </td>
                        <td className="py-2 px-2.5 text-center">
                          <input
                            type="number"
                            min="1"
                            value={item.quantity}
                            onChange={e => handleUpdateStandardItem(idx, 'quantity', Math.max(1, Number(e.target.value) || 1))}
                            className="w-14 p-1 text-center bg-slate-50 border border-slate-200 rounded font-bold text-xs"
                          />
                        </td>
                        <td className="py-2 px-2.5 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <span className="text-slate-400 font-bold">$</span>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={item.catalogPrice}
                              onChange={e => handleUpdateStandardItem(idx, 'catalogPrice', Math.max(0, Number(e.target.value) || 0))}
                              className="w-24 p-1 text-right bg-slate-50 border border-slate-200 rounded font-bold text-xs"
                            />
                          </div>
                        </td>
                        <td className="py-2 px-2.5 text-right font-black text-slate-900">${item.total.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</td>
                        <td className="py-2 px-2.5 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemoveStandardItem(idx)}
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
          )}

          {/* 4. SUMINISTRO E INSTALACIÓN */}
          {quoteCategory === 'suministro_instalacion' && (
            <div className="bg-slate-50/90 p-4 rounded-2xl border border-slate-200 space-y-4">
              <div className="flex justify-between items-center">
                <label className="text-[11px] font-black text-slate-700 uppercase flex items-center gap-1.5">
                  <Wrench className="w-4 h-4 text-[#0196C1]" /> 4. Suministro e Instalación HVAC (Equipos, Materiales & Canalizaciones)
                </label>
              </div>

              {/* Selector de Tipo de Suministro */}
              <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-2">
                <label className="block text-[10px] font-black text-slate-600 uppercase">Modalidad de Suministro / Servicio:</label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setSupplyType('suministro_e_instalacion')}
                    className={`p-2.5 rounded-xl border text-xs font-bold text-left cursor-pointer transition-all ${
                      supplyType === 'suministro_e_instalacion' ? 'bg-sky-50 border-[#0196C1] text-[#0196C1] ring-1 ring-[#0196C1]' : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    <span className="block font-black">Suministro e Instalación Integral</span>
                    <span className="text-[10px] font-normal text-slate-500 block">Equipos, tubería, materiales y mano de obra</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSupplyType('solo_suministro')}
                    className={`p-2.5 rounded-xl border text-xs font-bold text-left cursor-pointer transition-all ${
                      supplyType === 'solo_suministro' ? 'bg-sky-50 border-[#0196C1] text-[#0196C1] ring-1 ring-[#0196C1]' : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    <span className="block font-black">Solo Suministro de Equipos</span>
                    <span className="text-[10px] font-normal text-slate-500 block">Venta de equipos y materiales sin montaje</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSupplyType('solo_instalacion')}
                    className={`p-2.5 rounded-xl border text-xs font-bold text-left cursor-pointer transition-all ${
                      supplyType === 'solo_instalacion' ? 'bg-sky-50 border-[#0196C1] text-[#0196C1] ring-1 ring-[#0196C1]' : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    <span className="block font-black">Solo Mano de Obra / Instalación</span>
                    <span className="text-[10px] font-normal text-slate-500 block">Montaje especializado, cliente pone equipo</span>
                  </button>
                </div>
              </div>

              {/* Descripción de Materiales */}
              <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-1.5">
                <label className="block text-[10px] font-black text-slate-600 uppercase">
                  Descripción y Especificación de Materiales & Tuberías:
                </label>
                <textarea
                  rows={2}
                  value={materialDescription}
                  onChange={e => setMaterialDescription(e.target.value)}
                  placeholder="Ej. Tubería de cobre rígido tipo L de 1/2 y 3/8 pulg, aislamiento térmico Armaflex elastomérico, soportería tipo unicanal con varilla roscada, soldadura de plata al 5%..."
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-medium text-slate-800"
                />
              </div>

              {/* Equipos Suministrados */}
              <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-[10px] font-black text-slate-700 uppercase">Equipos HVAC & Unidades a Suministrar:</span>
                  <span className="text-[10px] font-bold text-[#0196C1]">{supplyEquipmentItems.length} Equipos</span>
                </div>

                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 font-extrabold uppercase text-[9px] border-b border-slate-200">
                        <th className="py-2 px-2.5">Descripción</th>
                        <th className="py-2 px-2.5">Marca / Modelo</th>
                        <th className="py-2 px-2.5">Capacidad</th>
                        <th className="py-2 px-2.5 text-center w-20">Cant.</th>
                        <th className="py-2 px-2.5 text-right w-32">P. Unitario</th>
                        <th className="py-2 px-2.5 text-right">Total</th>
                        <th className="py-2 px-2.5 text-center">Acción</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {supplyEquipmentItems.map((item, idx) => (
                        <tr key={`supply-eq-${item.partida || idx}-${item.description}`} className="hover:bg-slate-50">
                          <td className="py-2 px-2.5 font-bold text-slate-800">{item.description}</td>
                          <td className="py-2 px-2.5 text-slate-600">{item.brand} {item.model}</td>
                          <td className="py-2 px-2.5 text-slate-600">{item.capacity}</td>
                          <td className="py-2 px-2.5 text-center">
                            <input
                              type="number"
                              min="1"
                              value={item.quantity}
                              onChange={e => {
                                const newQty = Math.max(1, Number(e.target.value) || 1);
                                setSupplyEquipmentItems(prev => prev.map((eq, i) => i === idx ? { ...eq, quantity: newQty, total: newQty * eq.unitPrice } : eq));
                              }}
                              className="w-14 p-1 text-center bg-slate-50 border border-slate-200 rounded font-bold text-xs"
                            />
                          </td>
                          <td className="py-2 px-2.5 text-right">
                            <input
                              type="number"
                              min="0"
                              value={item.unitPrice}
                              onChange={e => {
                                const newPrice = Math.max(0, Number(e.target.value) || 0);
                                setSupplyEquipmentItems(prev => prev.map((eq, i) => i === idx ? { ...eq, unitPrice: newPrice, total: eq.quantity * newPrice } : eq));
                              }}
                              className="w-24 p-1 text-right bg-slate-50 border border-slate-200 rounded font-bold text-xs"
                            />
                          </td>
                          <td className="py-2 px-2.5 text-right font-black text-slate-900">${item.total.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</td>
                          <td className="py-2 px-2.5 text-center">
                            <button
                              type="button"
                              onClick={() => setSupplyEquipmentItems(prev => prev.filter((_, i) => i !== idx))}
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

                {/* Form to add equipment item (Smart Search + Manual) */}
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 pt-2 border-t border-slate-100">
                  <div className="sm:col-span-2">
                    <SmartCombobox
                      value={newEqItemDesc}
                      onChange={setNewEqItemDesc}
                      onSelectOption={opt => {
                        if (opt.data) {
                          setNewEqItemDesc(opt.data.description);
                          if (opt.data.brand) setNewEqItemBrand(opt.data.brand);
                          if (opt.data.price) setNewEqItemPrice(opt.data.price);
                        }
                      }}
                      onCreateCustom={val =>
                        handleQuickCreateInventoryRecord({
                          description: val,
                          brand: newEqItemBrand,
                          price: newEqItemPrice,
                          unit: 'eq'
                        })
                      }
                      createEntityLabel="equipo/producto"
                      options={smartPartAndServiceOptions}
                      placeholder="Buscar equipo/producto o escribir y Enter..."
                      dropdownMinWidth={320}
                      inputClassName="bg-slate-50 font-bold text-slate-800"
                    />
                  </div>
                  <SmartCombobox
                    value={newEqItemBrand}
                    onChange={setNewEqItemBrand}
                    onCreateCustom={val => handleQuickCreateCatalogOption('brand', val, 'Marca')}
                    createEntityLabel="marca"
                    options={smartBrandOptions}
                    placeholder="Marca/Modelo"
                    dropdownMinWidth={190}
                    clearable={false}
                    inputClassName="bg-slate-50"
                  />
                  <SmartCombobox
                    value={newEqItemCap}
                    onChange={setNewEqItemCap}
                    onCreateCustom={val => handleQuickCreateCatalogOption('capacity', val, 'Capacidad')}
                    createEntityLabel="capacidad"
                    options={smartCapacityOptions}
                    placeholder="Capacidad (1.5 TR)"
                    dropdownMinWidth={150}
                    clearable={false}
                    inputClassName="bg-slate-50"
                  />
                  <input
                    type="number"
                    placeholder="Precio Unit."
                    value={newEqItemPrice || ''}
                    onChange={e => setNewEqItemPrice(Number(e.target.value))}
                    className="text-xs p-2 bg-slate-50 border border-slate-200 rounded-lg outline-none text-right font-bold"
                  />
                  <button
                    type="button"
                    onClick={handleAddSupplyEquipmentItem}
                    className="py-2 bg-[#0196C1] hover:bg-[#017fa4] text-white text-xs font-bold rounded-lg cursor-pointer flex items-center justify-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Agregar
                  </button>
                </div>
              </div>

              {/* Materiales Eléctricos & Canalización */}
              <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-[10px] font-black text-slate-700 uppercase">Partidas Eléctricas, Tuberías & Canalización:</span>
                  <span className="text-[10px] font-bold text-[#0196C1]">{supplyElectricalItems.length} Partidas</span>
                </div>

                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 font-extrabold uppercase text-[9px] border-b border-slate-200">
                        <th className="py-2 px-2.5">Descripción de Canalización / Eléctrico</th>
                        <th className="py-2 px-2.5 text-center w-20">Cant.</th>
                        <th className="py-2 px-2.5 text-right w-32">P. Unitario</th>
                        <th className="py-2 px-2.5 text-right">Total</th>
                        <th className="py-2 px-2.5 text-center">Acción</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {supplyElectricalItems.map((item, idx) => (
                        <tr key={`supply-el-${item.partida || idx}-${item.description}`} className="hover:bg-slate-50">
                          <td className="py-2 px-2.5 font-bold text-slate-800">{item.description}</td>
                          <td className="py-2 px-2.5 text-center">
                            <input
                              type="number"
                              min="1"
                              value={item.quantity}
                              onChange={e => {
                                const newQty = Math.max(1, Number(e.target.value) || 1);
                                setSupplyElectricalItems(prev => prev.map((el, i) => i === idx ? { ...el, quantity: newQty, total: newQty * el.unitPrice } : el));
                              }}
                              className="w-14 p-1 text-center bg-slate-50 border border-slate-200 rounded font-bold text-xs"
                            />
                          </td>
                          <td className="py-2 px-2.5 text-right">
                            <input
                              type="number"
                              min="0"
                              value={item.unitPrice}
                              onChange={e => {
                                const newPrice = Math.max(0, Number(e.target.value) || 0);
                                setSupplyElectricalItems(prev => prev.map((el, i) => i === idx ? { ...el, unitPrice: newPrice, total: el.quantity * newPrice } : el));
                              }}
                              className="w-24 p-1 text-right bg-slate-50 border border-slate-200 rounded font-bold text-xs"
                            />
                          </td>
                          <td className="py-2 px-2.5 text-right font-black text-slate-900">${item.total.toLocaleString('es-MX', { minimumFractionDigits: 2 })}</td>
                          <td className="py-2 px-2.5 text-center">
                            <button
                              type="button"
                              onClick={() => setSupplyElectricalItems(prev => prev.filter((_, i) => i !== idx))}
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

                {/* Form to add electrical item (Smart Search + Manual) */}
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 pt-2 border-t border-slate-100">
                  <div className="sm:col-span-3">
                    <SmartCombobox
                      value={newElecItemDesc}
                      onChange={setNewElecItemDesc}
                      onSelectOption={opt => {
                        if (opt.data) {
                          setNewElecItemDesc(opt.data.description);
                          if (opt.data.price) setNewElecItemPrice(opt.data.price);
                        }
                      }}
                      onCreateCustom={async val => {
                        await handleQuickCreateInventoryRecord({
                          description: val,
                          brand: 'MVL Material',
                          price: newElecItemPrice,
                          unit: 'pza'
                        });
                        await handleQuickCreateCatalogOption('electrical_material', val, 'Material', {
                          price: newElecItemPrice || 0
                        });
                        return true;
                      }}
                      createEntityLabel="material"
                      options={smartSupplyElectricalOptions}
                      placeholder="Buscar material/canalización o escribir y Enter..."
                      dropdownMinWidth={340}
                      inputClassName="bg-slate-50 font-bold text-slate-800"
                    />
                  </div>
                  <input
                    type="number"
                    placeholder="Precio Unit."
                    value={newElecItemPrice || ''}
                    onChange={e => setNewElecItemPrice(Number(e.target.value))}
                    className="text-xs p-2 bg-slate-50 border border-slate-200 rounded-lg outline-none text-right font-bold"
                  />
                  <button
                    type="button"
                    onClick={handleAddSupplyElectricalItem}
                    className="py-2 bg-[#0196C1] hover:bg-[#017fa4] text-white text-xs font-bold rounded-lg cursor-pointer flex items-center justify-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Agregar
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 4. PÓLIZA DE MANTENIMIENTO ANUAL */}
          {quoteCategory === 'poliza' && (
            <div className="bg-slate-50/90 p-4 rounded-2xl border border-slate-200 space-y-4">
              <div className="flex justify-between items-center">
                <label className="text-[11px] font-black text-slate-700 uppercase flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#0196C1]" /> 4. Configuración de Póliza Integral Anual & Alcance de Equipos
                </label>
                <span className="text-[10px] font-extrabold text-[#0196C1] bg-sky-50 px-2.5 py-0.5 rounded">
                  {policyItems.length} Equipos / Partidas en Póliza
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 bg-white rounded-xl border border-slate-200 space-y-2">
                  <label className="block text-[10px] font-black text-slate-600 uppercase">Modalidad de Póliza:</label>
                  <div className="space-y-1.5">
                    <label className="flex items-center gap-2 p-2 bg-slate-50 hover:bg-slate-100 rounded-lg border border-slate-200 cursor-pointer text-xs font-bold transition-all">
                      <input
                        type="radio"
                        name="policyType"
                        checked={policyType === 'poliza_a'}
                        onChange={() => setPolicyType('poliza_a')}
                      />
                      <span>Póliza Tipo A (Mantenimiento Preventivo Periódico Básico)</span>
                    </label>
                    <label className="flex items-center gap-2 p-2 bg-slate-50 hover:bg-slate-100 rounded-lg border border-slate-200 cursor-pointer text-xs font-bold transition-all">
                      <input
                        type="radio"
                        name="policyType"
                        checked={policyType === 'poliza_b'}
                        onChange={() => setPolicyType('poliza_b')}
                      />
                      <span>Póliza Tipo B (Preventivo + Correctivo & Refacciones Incluidas)</span>
                    </label>
                  </div>
                </div>

                <div className="p-3.5 bg-white rounded-xl border border-slate-200 space-y-2">
                  <label className="block text-[10px] font-black text-slate-600 uppercase">
                    Frecuencia / Visitas Programadas al Año:
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {[
                      { num: 12, label: '12 Visitas', desc: 'Mensual' },
                      { num: 6, label: '6 Visitas', desc: 'Bimestral' },
                      { num: 4, label: '4 Visitas', desc: 'Trimestral' },
                      { num: 3, label: '3 Visitas', desc: 'Cuatrimestral' },
                      { num: 2, label: '2 Visitas', desc: 'Semestral' },
                      { num: 1, label: '1 Visita', desc: 'Anual' }
                    ].map(v => (
                      <button
                        key={v.num}
                        type="button"
                        onClick={() => handlePolicyVisitsChange(v.num)}
                        className={`p-2 rounded-xl border text-center cursor-pointer transition-all ${
                          policyVisitsPerYear === v.num
                            ? 'bg-sky-50 border-[#0196C1] text-[#0196C1] font-black ring-1 ring-[#0196C1]'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <span className="block text-xs font-bold">{v.label}</span>
                        <span className="text-[9px] text-slate-400 font-normal">{v.desc}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Botones de Carga Rápida de Equipos HVAC / Compresores para Póliza */}
              <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-2">
                <span className="text-[10px] font-black text-slate-600 uppercase block">
                  ⚡ Agregar Equipos por Rango de Capacidad (T.R. / HP) y Nivel de Prioridad:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { desc: 'Mantenimiento Minisplit 1 a 1.5 TR Alta prioridad', tr: '1 a 1.5 TR', priority: 'alta' as const, price: 1550 },
                    { desc: 'Mantenimiento Minisplit 1 a 1.5 TR Baja prioridad', tr: '1 a 1.5 TR', priority: 'baja' as const, price: 1200 },
                    { desc: 'Mantenimiento Minisplit 2 a 3 TR Alta prioridad', tr: '2 a 3 TR', priority: 'alta' as const, price: 1900 },
                    { desc: 'Mantenimiento Minisplit 2 a 3 TR Baja prioridad', tr: '2 a 3 TR', priority: 'baja' as const, price: 1680 },
                    { desc: 'Mantenimiento UPA 4 a 10 TR Alta prioridad', tr: '4 a 10 TR', priority: 'alta' as const, price: 3262 },
                    { desc: 'Mantenimiento UPA 4 a 10 TR Baja prioridad', tr: '4 a 10 TR', priority: 'baja' as const, price: 2250 },
                    { desc: 'Mantenimiento Paquete / Central 11 a 20 TR', tr: '11 a 20 TR', priority: 'alta' as const, price: 4500 },
                    { desc: 'Mantenimiento Sistema Industrial > 20 TR', tr: '> 20 TR', priority: 'alta' as const, price: 6800 },
                    { desc: 'Mantenimiento Compresor Tornillo 25-50 HP', tr: '25-50 HP', priority: 'alta' as const, price: 3800, brand: 'Kaeser' },
                    { desc: 'Mantenimiento Compresor Tornillo 75-125 HP', tr: '75-125 HP', priority: 'alta' as const, price: 5400, brand: 'Kaeser' },
                    { desc: 'Mantenimiento Secador Refrigerativo', tr: 'Secador', priority: 'baja' as const, price: 1600, brand: 'Kaeser' }
                  ].map((preset, pIdx) => (
                    <button
                      key={pIdx}
                      type="button"
                      onClick={() => handleQuickAddPolicyPreset(preset)}
                      className="px-2.5 py-1.5 bg-slate-50 hover:bg-sky-50 border border-slate-200 hover:border-sky-300 rounded-lg text-[10px] font-bold text-slate-700 hover:text-[#0196C1] cursor-pointer transition-all flex items-center gap-1 shadow-2xs"
                    >
                      <Plus className="w-3 h-3 text-[#0196C1]" />
                      <span>{preset.tr}</span>
                      <span className={`px-1 py-0.2 rounded text-[8px] uppercase font-black ${preset.priority === 'alta' ? 'bg-red-100 text-red-700' : 'bg-slate-200 text-slate-600'}`}>
                        {preset.priority}
                      </span>
                      <span className="text-slate-400 font-mono">${preset.price}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Tabla de Equipos y Partidas de la Póliza */}
              <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-3">
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 font-extrabold uppercase text-[9px] border-b border-slate-200">
                        <th className="py-2 px-2.5 w-10 text-center">Part.</th>
                        <th className="py-2 px-2.5">Equipo / Rango de Capacidad (T.R. o HP)</th>
                        <th className="py-2 px-2.5 w-24">Prioridad</th>
                        <th className="py-2 px-2.5 text-center w-20">Cant. Equipos</th>
                        <th className="py-2 px-2.5 text-right w-28">Costo x Visita</th>
                        <th className="py-2 px-2.5 text-right w-32">Total Anual ({policyVisitsPerYear} vis.)</th>
                        <th className="py-2 px-2.5 text-center w-12">Acción</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {policyItems.map((item, idx) => (
                        <tr key={idx} className="hover:bg-slate-50 transition-colors">
                          <td className="py-2 px-2.5 text-center font-bold text-slate-500">{item.partida || idx + 1}</td>
                          <td className="py-2 px-2.5 font-bold text-slate-800">
                            <div>
                              <span>{item.description}</span>
                              <span className="text-[10px] text-slate-400 block font-normal">Marca: {item.brand || 'MVL / Clima'}</span>
                            </div>
                          </td>
                          <td className="py-2 px-2.5">
                            <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase inline-block ${
                              (item.priority || item.description.toLowerCase().includes('alta')) ? 'bg-red-100 text-red-800' : 'bg-slate-100 text-slate-700'
                            }`}>
                              {(item.priority || (item.description.toLowerCase().includes('alta') ? 'alta' : 'baja')).toUpperCase()}
                            </span>
                          </td>
                          <td className="py-2 px-2.5 text-center">
                            <input
                              type="number"
                              min="1"
                              value={item.quantity}
                              onChange={e => handleUpdatePolicyItem(idx, 'quantity', e.target.value)}
                              className="w-14 p-1 text-center bg-slate-50 border border-slate-200 rounded font-bold text-xs"
                            />
                          </td>
                          <td className="py-2 px-2.5 text-right">
                            <input
                              type="number"
                              min="0"
                              value={item.catalogPrice}
                              onChange={e => handleUpdatePolicyItem(idx, 'catalogPrice', e.target.value)}
                              className="w-24 p-1 text-right bg-slate-50 border border-slate-200 rounded font-bold text-xs"
                            />
                          </td>
                          <td className="py-2 px-2.5 text-right font-black text-slate-900">
                            ${item.total.toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-2 px-2.5 text-center">
                            <button
                              type="button"
                              onClick={() => setPolicyItems(prev => prev.filter((_, i) => i !== idx).map((it, i) => ({ ...it, partida: i + 1 })))}
                              className="text-red-500 hover:text-red-700 p-1 cursor-pointer"
                              title="Eliminar partida"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Form to add custom policy equipment item (Smart Search + Manual) */}
                <div className="grid grid-cols-2 sm:grid-cols-7 gap-2 pt-2 border-t border-slate-100">
                  <div className="sm:col-span-2">
                    <SmartCombobox
                      value={newPolicyDesc}
                      onChange={setNewPolicyDesc}
                      onCreateCustom={val => handleQuickCreateEquipment(val, false)}
                      createEntityLabel="equipo"
                      options={smartEquipmentCatalogOptions}
                      placeholder="Buscar equipo o escribir nuevo y Enter..."
                      dropdownMinWidth={300}
                      inputClassName="bg-slate-50 font-bold text-slate-800"
                    />
                  </div>
                  <select
                    value={newPolicyRange}
                    onChange={e => setNewPolicyRange(e.target.value)}
                    className="text-xs p-2 bg-slate-50 border border-slate-200 rounded-lg outline-none font-bold"
                  >
                    <option value="1 a 1.5 TR">1 a 1.5 TR</option>
                    <option value="2 a 3 TR">2 a 3 TR</option>
                    <option value="4 a 10 TR">4 a 10 TR (UPA)</option>
                    <option value="11 a 20 TR">11 a 20 TR (Paquete)</option>
                    <option value="> 20 TR">&gt; 20 TR (Industrial)</option>
                    <option value="25-50 HP">Compresor 25-50 HP</option>
                    <option value="75-125 HP">Compresor 75-125 HP</option>
                    <option value="Secador">Secador Refrigerativo</option>
                  </select>
                  <select
                    value={newPolicyPriority}
                    onChange={e => setNewPolicyPriority(e.target.value as any)}
                    className="text-xs p-2 bg-slate-50 border border-slate-200 rounded-lg outline-none font-bold"
                  >
                    <option value="alta">Prioridad Alta</option>
                    <option value="baja">Prioridad Baja</option>
                  </select>
                  <input
                    type="number"
                    min="1"
                    placeholder="Cant."
                    value={newPolicyQty}
                    onChange={e => setNewPolicyQty(Number(e.target.value))}
                    className="text-xs p-2 bg-slate-50 border border-slate-200 rounded-lg outline-none text-center font-bold"
                  />
                  <input
                    type="number"
                    min="0"
                    placeholder="Costo x Visita"
                    value={newPolicyPricePerVisit || ''}
                    onChange={e => setNewPolicyPricePerVisit(Number(e.target.value))}
                    className="text-xs p-2 bg-slate-50 border border-slate-200 rounded-lg outline-none text-right font-bold"
                  />
                  <button
                    type="button"
                    onClick={handleAddPolicyItem}
                    className="py-2 bg-[#0196C1] hover:bg-[#017fa4] text-white text-xs font-bold rounded-lg cursor-pointer flex items-center justify-center gap-1 shadow-2xs"
                  >
                    <Plus className="w-3.5 h-3.5" /> Agregar
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 5. CONDICIONES COMERCIALES, TIEMPO DE ENTREGA, DESCUENTO & TOTALES */}
          <div className="bg-slate-50/90 p-4 rounded-2xl border border-slate-200 space-y-4">
            <label className="text-[11px] font-black text-slate-700 uppercase flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-[#0196C1]" /> 5. Tiempo de Entrega, Descuento Comercial & Resumen de Cotización
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {/* Currency Selection */}
              <div className="p-3.5 bg-white rounded-xl border border-slate-200 space-y-2">
                <span className="text-[10px] font-black text-slate-600 uppercase block">Moneda / Divisa:</span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setQuoteCurrency('MXN')}
                    className={`p-2 rounded-lg border text-center text-xs font-bold cursor-pointer ${
                      quoteCurrency === 'MXN' ? 'bg-sky-50 border-[#0196C1] text-[#0196C1] ring-1 ring-[#0196C1]' : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    <span>Pesos (MXN)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuoteCurrency('USD')}
                    className={`p-2 rounded-lg border text-center text-xs font-bold cursor-pointer ${
                      quoteCurrency === 'USD' ? 'bg-sky-50 border-[#0196C1] text-[#0196C1] ring-1 ring-[#0196C1]' : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    <span>Dólares (USD)</span>
                  </button>
                </div>
              </div>

              {/* Delivery Time Selection */}
              <div className="p-3.5 bg-white rounded-xl border border-slate-200 space-y-2">
                <span className="text-[10px] font-black text-slate-600 uppercase block">Tiempo de Entrega:</span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDeliveryLeadTimeOption('auto')}
                    className={`p-2 rounded-lg border text-left text-xs font-bold cursor-pointer ${
                      deliveryLeadTimeOption === 'auto' ? 'bg-sky-50 border-[#0196C1] text-[#0196C1] ring-1 ring-[#0196C1]' : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    <span>Auto (Por Stock)</span>
                    <span className="text-[9px] font-normal text-slate-400 block">{calculatedDeliveryTime}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeliveryLeadTimeOption('manual')}
                    className={`p-2 rounded-lg border text-left text-xs font-bold cursor-pointer ${
                      deliveryLeadTimeOption === 'manual' ? 'bg-sky-50 border-[#0196C1] text-[#0196C1] ring-1 ring-[#0196C1]' : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    <span>Manual / Personalizado</span>
                    <span className="text-[9px] font-normal text-slate-400 block">Editar a mano</span>
                  </button>
                </div>

                {deliveryLeadTimeOption === 'manual' && (
                  <div className="pt-2">
                    <label className="block text-[9px] font-bold text-slate-500 uppercase mb-1">Tiempo de Entrega (Desplegable o Libre):</label>
                    <SmartCombobox
                      value={manualDeliveryTime}
                      onChange={setManualDeliveryTime}
                      onCreateCustom={val => handleQuickCreateCatalogOption('delivery_time', val, 'Tiempo de entrega')}
                      createEntityLabel="tiempo de entrega"
                      options={smartDeliveryOptions}
                      placeholder="Ej. Inmediata / 2 a 3 semanas (Enter guarda)..."
                      inputClassName="bg-slate-50 font-bold text-slate-800"
                    />
                  </div>
                )}
              </div>

              {/* Discount selection (% or fixed amount $) and live breakdown */}
              <div className="p-3.5 bg-white rounded-xl border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[10px] font-black text-slate-600 uppercase block">Descuento Manual:</span>
                  <div className="inline-flex rounded-lg border border-slate-200 overflow-hidden bg-slate-100 p-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setDiscountType('percent');
                        setDiscountFixedAmount(0);
                      }}
                      className={`px-2.5 py-1 text-[10px] font-black rounded-md cursor-pointer transition-colors ${
                        discountType === 'percent' ? 'bg-[#0196C1] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      % Porcentaje
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDiscountType('amount');
                        setDiscountPercent(0);
                      }}
                      className={`px-2.5 py-1 text-[10px] font-black rounded-md cursor-pointer transition-colors ${
                        discountType === 'amount' ? 'bg-[#0196C1] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      $ Monto Fijo
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-3 flex-wrap">
                  <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 focus-within:border-[#0196C1]">
                    {discountType === 'amount' && <span className="text-xs font-black text-slate-500">$</span>}
                    <input
                      type="number"
                      min="0"
                      max={discountType === 'percent' ? 100 : calculatedSubtotal || undefined}
                      step="any"
                      placeholder="0"
                      value={discountType === 'percent' ? (discountPercent || '') : (discountFixedAmount || '')}
                      onChange={e => {
                        const v = Math.max(0, Number(e.target.value) || 0);
                        if (discountType === 'percent') {
                          setDiscountPercent(Math.min(100, v));
                        } else {
                          setDiscountFixedAmount(v);
                        }
                      }}
                      className="w-24 text-sm text-center font-black text-slate-800 outline-none bg-transparent"
                    />
                    <span className="text-xs font-black text-slate-500">
                      {discountType === 'percent' ? '%' : quoteCurrency}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-500">
                    {calculatedDiscountAmount > 0
                      ? `Se descuentan $${calculatedDiscountAmount.toLocaleString('es-MX', { minimumFractionDigits: 2 })} ${quoteCurrency} del subtotal.`
                      : 'Opcional: captura % o monto fijo para ajustar el costo final.'}
                  </span>
                </div>

                {/* Resumen Financiero Calculado en tiempo real */}
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/80 space-y-1.5 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Subtotal Partidas:</span>
                    <span className="font-bold">${calculatedSubtotal.toLocaleString('es-MX', { minimumFractionDigits: 2 })} {quoteCurrency}</span>
                  </div>
                  {calculatedDiscountAmount > 0 && (
                    <div className="flex justify-between text-emerald-700 font-bold">
                      <span>
                        {discountType === 'percent' && discountPercent > 0
                          ? `Descuento (${discountPercent}%):`
                          : 'Descuento Aplicado:'}
                      </span>
                      <span>-${calculatedDiscountAmount.toLocaleString('es-MX', { minimumFractionDigits: 2 })} {quoteCurrency}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-slate-600">
                    <span>Subtotal Neto:</span>
                    <span className="font-bold">${calculatedNetSubtotal.toLocaleString('es-MX', { minimumFractionDigits: 2 })} {quoteCurrency}</span>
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

            {/* Términos y Condiciones Comerciales Editables */}
            <div className="p-3.5 bg-white rounded-xl border border-slate-200 space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                <span className="text-[10px] font-black text-slate-600 uppercase flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-[#0196C1]" /> Términos y Condiciones Comerciales (Persistente en Cotización & PDF):
                </span>
                <div className="flex flex-wrap items-center gap-1 text-[9px]">
                  <span className="text-slate-400 font-bold">Plantillas Rápidas:</span>
                  <button
                    type="button"
                    onClick={() => setCommercialConditions(
                      '1. Precios en Moneda Nacional (MXN) más 16% de IVA.\n2. Tiempo de entrega: DDP en planta cliente (según disponibilidad de inventario).\n3. Condiciones de pago: Crédito 30 días con Orden de Compra autorizada.\n4. Vigencia de la cotización: 30 días naturales a partir de su emisión.\n5. Garantía: 12 meses en refacciones originales instaladas por MVL y 90 días en mano de obra.'
                    )}
                    className="px-2 py-0.5 bg-slate-100 hover:bg-sky-50 text-slate-700 hover:text-[#0196C1] rounded border border-slate-200 cursor-pointer font-bold transition-colors"
                  >
                    Crédito 30D
                  </button>
                  <button
                    type="button"
                    onClick={() => setCommercialConditions(
                      '1. Precios en Moneda Nacional (MXN) más 16% de IVA.\n2. Condiciones de pago: 50% de anticipo para liberar pedido y 50% contra entrega e instalación.\n3. Tiempo de entrega: Inmediato sujeto a confirmación de inventario.\n4. Vigencia de la cotización: 15 días naturales.\n5. Garantía: 12 meses en refacciones originales y 90 días en servicio técnico.'
                    )}
                    className="px-2 py-0.5 bg-slate-100 hover:bg-sky-50 text-slate-700 hover:text-[#0196C1] rounded border border-slate-200 cursor-pointer font-bold transition-colors"
                  >
                    50% Anticipo
                  </button>
                  <button
                    type="button"
                    onClick={() => setCommercialConditions(
                      '1. Precios en Moneda Nacional (MXN) más 16% de IVA.\n2. Modalidad: Facturación mensual programada por visitas preventivas.\n3. Condiciones de pago: Crédito 30 días con OC anual.\n4. Incluye: Informes técnicos certificados, soporte prioritario 24/7 y diagnóstico en sitio sin costo adicional.\n5. Vigencia del contrato: 12 meses renovables.'
                    )}
                    className="px-2 py-0.5 bg-slate-100 hover:bg-sky-50 text-slate-700 hover:text-[#0196C1] rounded border border-slate-200 cursor-pointer font-bold transition-colors"
                  >
                    Póliza Anual
                  </button>
                </div>
              </div>
              <textarea
                rows={4}
                value={commercialConditions}
                onChange={e => setCommercialConditions(e.target.value)}
                placeholder="Escribe o personaliza los términos de pago, entrega, vigencia y garantías..."
                className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-lg outline-none font-sans text-slate-800 leading-relaxed resize-y focus:border-[#0196C1] focus:bg-white transition-all"
              />
            </div>

            {/* Estatus Operativo de la Cotización */}
            <div className="p-3.5 bg-white rounded-xl border border-slate-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-[#0196C1]" />
                <span className="text-xs font-black text-slate-700 uppercase">Estatus Operativo de la Cotización:</span>
              </div>
              {isAdminUser ? (
                <select
                  value={quoteStatus}
                  onChange={e => setQuoteStatus(e.target.value as any)}
                  className="text-xs py-2 px-3 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-800 outline-none w-full sm:w-auto"
                >
                  <option value="pendiente_revision">⏳ Pendiente de revisión</option>
                  <option value="autorizada">✅ Autorizada</option>
                  <option value="sent">📨 Emitida / Vigente</option>
                  <option value="approved">🏆 Aprobada con Orden de Compra</option>
                  <option value="draft">📝 Borrador</option>
                  <option value="rejected">❌ Rechazada</option>
                </select>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-black text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-xl">
                  <Lock className="w-3.5 h-3.5 text-amber-600" />
                  Pendiente de autorización por Dirección (PDF y WhatsApp se habilitan al aprobarse)
                </span>
              )}
            </div>

            {/* Alcances y Observaciones del Proyecto */}
            <div className="p-3.5 bg-white rounded-xl border border-slate-200 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black text-slate-600 uppercase flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#0196C1]" /> Alcances y Observaciones del Proyecto (Persistente en Cotización & PDF):
                </span>
              </div>
              <textarea
                rows={3}
                value={scopeNotes}
                onChange={e => setScopeNotes(e.target.value)}
                placeholder="Escribe los alcances específicos del proyecto, entregables, condiciones especiales u observaciones técnicas..."
                className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-lg outline-none font-sans text-slate-800 leading-relaxed resize-y focus:border-[#0196C1] focus:bg-white transition-all"
              />
            </div>
          </div>

          {/* FIRMA DIGITAL DEL ASESOR / USUARIO EMISOR */}
          <DigitalSignaturePad
            signerName={agentName || loggedUserName || 'Asesor Comercial MVL'}
            usernameKey={usernameKey}
            initialSignature={corporateSignature}
            onSignatureChange={handleCorporateSignatureChange}
            onSaveSignature={handleSaveCorporateSignature}
            title="Firma Corporativa del Asesor / Usuario Emisor"
          />

          {/* BOTONES DE ACCIÓN: GUARDAR COTIZACIÓN & GUARDAR COMO BORRADOR/PENDIENTE DE INVENTARIO */}
          <div className="pt-4 flex flex-col sm:flex-row gap-3 border-t border-slate-100">
            <button
              type="button"
              onClick={e => handleSaveQuote(e, true)}
              className="px-5 py-3 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-black uppercase rounded-xl shadow-xs cursor-pointer flex items-center justify-center gap-2 transition-all"
            >
              <Clock className="w-4 h-4 text-amber-600" /> Guardar como Borrador / Pendiente de Inventario
            </button>

            <button
              type="submit"
              className="flex-1 py-3 bg-[#0196C1] hover:bg-[#017fa4] text-white text-xs font-black uppercase tracking-wider rounded-xl shadow-xs cursor-pointer flex items-center justify-center gap-2 transition-all"
            >
              <Send className="w-4 h-4" /> {editingQuoteId ? 'Guardar Cambios y Emitir Cotización' : 'Generar, Firmar y Emitir Cotización Oficial MVL'}
            </button>

            {editingQuoteId && (
              <button
                type="button"
                onClick={handleCancelEdit}
                className="px-5 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer"
              >
                Cancelar Edición
              </button>
            )}
          </div>
        </form>
      )}

      {/* VIEW: List of Quotes */}
      {activeView === 'list' && (
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
          {/* Download & Save Feedback Banner */}
          {downloadSuccessNotice && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between gap-2 text-emerald-800 text-xs font-bold animate-in fade-in slide-in-from-top-1">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                {downloadSuccessNotice}
              </span>
              <button
                type="button"
                onClick={() => setDownloadSuccessNotice(null)}
                className="text-emerald-600 hover:text-emerald-900 cursor-pointer text-xs"
              >
                ✕
              </button>
            </div>
          )}

          {/* Authorization Lock Warning Banner */}
          {authLockNotice && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-center justify-between gap-2 text-amber-900 text-xs font-bold">
              <span className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                {authLockNotice}
              </span>
              <button
                type="button"
                onClick={() => setAuthLockNotice(null)}
                className="text-amber-600 hover:text-amber-900 cursor-pointer text-xs"
              >
                ✕
              </button>
            </div>
          )}

          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-extrabold text-slate-800">Historial & Expediente de Cotizaciones Guardadas</h3>
              <p className="text-[11px] text-slate-400">Consulta todos los datos y partidas registradas. Descarga PDF y comparte por WhatsApp al ser autorizada por Dirección.</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleRefreshQuotesFromCloud}
                disabled={isRefreshingQuotes}
                className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                title="Consultar estatus actualizado de autorizaciones desde la nube"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[#0196C1] ${isRefreshingQuotes ? 'animate-spin' : ''}`} />
                {isRefreshingQuotes ? 'Actualizando...' : 'Actualizar Estatus'}
              </button>
              <span className="text-xs font-bold text-[#0196C1] bg-sky-50 px-2.5 py-1 rounded-lg">
                {filteredQuotes.length} de {quotes.length} Cotizaciones
              </span>
            </div>
          </div>

          {/* Quick Metrics Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 bg-slate-50 border border-slate-200/70 rounded-xl text-left">
              <span className="text-[10px] font-bold text-slate-400 uppercase block">Total Registradas</span>
              <span className="text-base font-black text-slate-800">{quotes.length}</span>
            </div>
            <div className="p-3 bg-sky-50/70 border border-sky-100 rounded-xl text-left">
              <span className="text-[10px] font-bold text-sky-600 uppercase block">Monto Total Cotizado</span>
              <span className="text-base font-black text-[#0196C1]">
                ${quotes.reduce((acc, q) => acc + (q.total || 0), 0).toLocaleString('es-MX', { minimumFractionDigits: 0, maximumFractionDigits: 0 })} MXN
              </span>
            </div>
            <div className="p-3 bg-emerald-50/70 border border-emerald-100 rounded-xl text-left">
              <span className="text-[10px] font-bold text-emerald-600 uppercase block">Aprobadas con OC</span>
              <span className="text-base font-black text-emerald-700">
                {quotes.filter(q => q.status === 'approved').length}
              </span>
            </div>
            <div className="p-3 bg-amber-50/70 border border-amber-100 rounded-xl text-left">
              <span className="text-[10px] font-bold text-amber-700 uppercase block">Emitidas / Vigentes</span>
              <span className="text-base font-black text-amber-800">
                {quotes.filter(q => q.status === 'sent' || q.status === 'draft' || q.status === 'pending_inventory').length}
              </span>
            </div>
          </div>

          {/* Search and Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200/70">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Buscar por folio, cliente, concepto o vendedor..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full text-xs pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-lg outline-none"
              />
            </div>

            <div>
              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value as any)}
                className="w-full text-xs py-2 px-3 bg-white border border-slate-200 rounded-lg outline-none font-bold text-slate-700"
              >
                <option value="all">-- Todos los Estatus --</option>
                <option value="sent">Emitida / Vigente</option>
                <option value="approved">Aprobada con OC</option>
                <option value="pending_inventory">⏳ Borrador / Pendiente de Inventario</option>
                <option value="discount_requested">Solicitud de Descuento</option>
                <option value="rejected">Rechazada / Vencida</option>
              </select>
            </div>

            <div>
              <select
                value={clientFilter}
                onChange={e => setClientFilter(e.target.value)}
                className="w-full text-xs py-2 px-3 bg-white border border-slate-200 rounded-lg outline-none font-bold text-slate-700"
              >
                <option value="all">-- Todos los Clientes --</option>
                {clients.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Quotes Cards List */}
          <div className="space-y-3">
            {filteredQuotes.length === 0 ? (
              <div className="p-8 text-center bg-slate-50 border border-dashed border-slate-200 rounded-2xl text-slate-400">
                <FileText className="w-8 h-8 mx-auto mb-2 opacity-50" />
                <p className="text-xs font-bold">No se encontraron cotizaciones con los filtros actuales.</p>
              </div>
            ) : (
              filteredQuotes.map(q => (
                <div key={q.id} className="p-4 bg-slate-50/90 rounded-2xl border border-slate-200/80 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 hover:border-sky-300 transition-all">
                  <div className="space-y-1.5 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-black text-[#0196C1] uppercase bg-sky-100/80 px-2 py-0.5 rounded">
                        {q.folNum}
                      </span>
                      <span className="text-xs font-bold text-slate-800">{q.clientName}</span>
                      <span className="text-[10px] text-slate-400">({q.date})</span>

                      {q.status === 'pending_inventory' && (
                        <span className="text-[9px] font-black uppercase bg-amber-100 text-amber-800 px-2 py-0.5 rounded flex items-center gap-1">
                          <Clock className="w-3 h-3 text-amber-600" /> Borrador / Pendiente de Inventario
                        </span>
                      )}

                      {q.status === 'approved' && (
                        <>
                          <span className="text-[9px] font-black uppercase bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded flex items-center gap-1">
                            <Check className="w-3 h-3 text-emerald-600" /> Aprobada {q.clientPoNumber ? `(OC: ${q.clientPoNumber})` : ''}
                          </span>
                          {formatQuoteAuthorizationDateTime(q.authorizedAt) && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                              <Clock className="w-3 h-3 shrink-0" />
                              {formatQuoteAuthorizationDateTime(q.authorizedAt)}
                            </span>
                          )}
                        </>
                      )}

                      {q.status === 'rejected' && (
                        <span className="text-[9px] font-black uppercase bg-red-100 text-red-800 px-2 py-0.5 rounded flex items-center gap-1">
                          <X className="w-3 h-3 text-red-600" /> Rechazada {q.rejectionReason ? `• ${q.rejectionReason}` : ''}
                        </span>
                      )}

                      {q.status === 'sent' && (
                        <span className="text-[9px] font-black uppercase bg-sky-100 text-[#0196C1] px-2 py-0.5 rounded flex items-center gap-1">
                          <Send className="w-3 h-3 text-[#0196C1]" /> Emitida / Vigente
                        </span>
                      )}

                      {q.status === 'pendiente_revision' && (
                        <span className="text-[9px] font-black uppercase bg-amber-100 text-amber-800 px-2 py-0.5 rounded flex items-center gap-1">
                          <Clock className="w-3 h-3 text-amber-600" /> ⏳ Pendiente de revisión
                        </span>
                      )}

                      {q.status === 'autorizada' && (
                        <>
                          <span className="text-[9px] font-black uppercase bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" /> ✅ Autorizada
                          </span>
                          {formatQuoteAuthorizationDateTime(q.authorizedAt) && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                              <Clock className="w-3 h-3 shrink-0" />
                              {formatQuoteAuthorizationDateTime(q.authorizedAt)}
                            </span>
                          )}
                        </>
                      )}
                    </div>
                    <p className="text-xs font-medium text-slate-700">{q.concept}</p>
                    <div className="flex items-center gap-3 text-[10px] text-slate-500 flex-wrap">
                      <span>Creada por: <strong className="text-[#0196C1]">{q.agentName || 'Asesor MVL'}</strong></span>
                      <span>•</span>
                      <span>Emisor: <strong>{q.issuerPartnerName || 'MVL Control'}</strong></span>
                      <span>•</span>
                      <span>Entrega: <strong>{q.deliveryLeadTime || 'Inmediata'}</strong></span>
                      {q.plantName && (
                        <>
                          <span>•</span>
                          <span>Planta: <strong>{q.plantName}</strong></span>
                        </>
                      )}
                      {q.materialDescription && (
                        <>
                          <span>•</span>
                          <span className="truncate max-w-xs">Mat: <em>{q.materialDescription}</em></span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row lg:flex-col lg:items-end justify-between items-start sm:items-center gap-2 w-full lg:w-auto shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-200/60">
                    <div className="text-left lg:text-right">
                      <span className="text-sm font-black text-slate-900">${q.total.toLocaleString('es-MX', { minimumFractionDigits: 2 })} {q.currency || 'MXN'}</span>
                      <span className="text-[9px] text-slate-400 block">IVA incluido</span>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      {canCoordinatorUseQuoteActions(q) ? (
                        <>
                          {/* BOTÓN PRINCIPAL: DESCARGA DIRECTA DE PDF (ACTIVO AL ESTAR AUTORIZADA) */}
                          <button
                            type="button"
                            onClick={() => handleDownloadPdf(q)}
                            disabled={isDownloadingPdf === q.id}
                            className="px-3 py-1.5 bg-[#0196C1] hover:bg-[#017fa4] text-white rounded-lg text-[11px] font-black flex items-center gap-1.5 cursor-pointer shadow-xs transition-all active:scale-95 disabled:opacity-50"
                            title="Descargar cotización oficial en PDF con un solo clic"
                          >
                            <Download className="w-3.5 h-3.5 text-white" />
                            {isDownloadingPdf === q.id ? 'Descargando...' : 'Descargar PDF'}
                          </button>
                        </>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled
                            title="Desactivado: La cotización debe ser autorizada por el Administrador antes de poder descargar el PDF"
                            className="px-3 py-1.5 bg-slate-200 text-slate-400 rounded-lg text-[11px] font-black flex items-center gap-1.5 cursor-not-allowed opacity-60 border border-slate-300"
                          >
                            <Lock className="w-3.5 h-3.5 text-amber-600" /> Descargar PDF
                          </button>
                          <button
                            type="button"
                            disabled
                            title="Desactivado: No se puede enviar por WhatsApp hasta que sea autorizada por el Administrador"
                            className="px-2.5 py-1.5 bg-slate-200 text-slate-400 rounded-lg text-[11px] font-black flex items-center gap-1 cursor-not-allowed opacity-60 border border-slate-300"
                          >
                            <Lock className="w-3.5 h-3.5 text-amber-600" /> WhatsApp
                          </button>
                        </div>
                      )}

                      {/* Botón Ver Detalle Completo (todos los datos y partidas capturadas) */}
                      <button
                        type="button"
                        onClick={() => setSelectedQuoteForPreview(q)}
                        className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                        title="Consultar todos los datos y partidas de la cotización"
                      >
                        <Eye className="w-3.5 h-3.5 text-slate-500" /> Detalle
                      </button>

                      {/* Botón Editar Cotización */}
                      <button
                        type="button"
                        onClick={() => handleEditQuote(q)}
                        title="Editar partidas, costos, cliente o condiciones"
                        className="px-2 py-1.5 bg-sky-50 hover:bg-sky-100 text-[#0196C1] border border-sky-200 rounded-lg text-[10px] font-black flex items-center gap-1 cursor-pointer transition-all shadow-2xs"
                      >
                        <Edit className="w-3.5 h-3.5" /> Editar
                      </button>

                      {/* Botón Aprobar con OC (solo si ya está autorizada o es Admin) */}
                      {q.status !== 'approved' && canCoordinatorUseQuoteActions(q) && (
                        <button
                          type="button"
                          onClick={() => setPoApprovalModalQuote(q)}
                          className="px-2 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-black flex items-center gap-1 cursor-pointer shadow-2xs"
                        >
                          <Check className="w-3.5 h-3.5" /> Aprobar OC
                        </button>
                      )}

                      {/* Botón Rechazar Cotización */}
                      {q.status !== 'rejected' && q.status !== 'approved' && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowRejectModalQuote(q);
                            setRejectionReasonInput('');
                          }}
                          title="Marcar cotización como rechazada"
                          className="px-2 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5 text-red-600" /> Rechazar
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleDuplicateQuote(q)}
                        title="Duplicar cotización para nuevo folio"
                        className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5 text-slate-600" /> Duplicar
                      </button>

                      {canCoordinatorUseQuoteActions(q) && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleOpenEmailModal(q)}
                            className="p-1.5 bg-[#0196C1] hover:bg-[#017fa4] text-white rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors shadow-xs"
                            title="Enviar cotización por correo electrónico con PDF adjunto al cliente"
                          >
                            <Mail className="w-3 h-3" /> Enviar Correo
                          </button>

                          <button
                            type="button"
                            onClick={() => handleShareQuoteWhatsApp(q)}
                            className="p-1.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                            title="Descargar cotización en PDF y abrir WhatsApp"
                          >
                            <MessageSquare className="w-3 h-3" /> WhatsApp
                          </button>
                        </>
                      )}

                      {isAdminUser && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (window.confirm(`¿Estás seguro de eliminar permanentemente la cotización ${q.folNum} de Supabase? Esta acción no se puede deshacer.`)) {
                              await deleteQuotesFromSupabase([{ id: q.id, folNum: q.folNum }]);
                              setQuotes(prev => prev.filter(item => item.id !== q.id));
                            }
                          }}
                          className="px-2 py-1.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors border border-red-200/60"
                          title="Eliminar permanentemente de Supabase"
                        >
                          <Trash2 className="w-3 h-3" /> Eliminar
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* PO APPROVAL MODAL (Upload PDF & Generate OT) */}
      {poApprovalModalQuote && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <h3 className="text-sm font-black text-slate-800 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                Aprobación de Cotización & Registro de OC
              </h3>
              <button onClick={() => setPoApprovalModalQuote(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 bg-sky-50 rounded-xl border border-sky-100 text-xs">
              <span className="font-bold text-[#0196C1] block">Folio: {poApprovalModalQuote.folNum}</span>
              <span className="text-slate-700 block">{poApprovalModalQuote.clientName}</span>
              <span className="font-black text-slate-900 block mt-1">${poApprovalModalQuote.total.toLocaleString('es-MX', { minimumFractionDigits: 2 })} MXN</span>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1">Número de Orden de Compra del Cliente (OC)</label>
                <input
                  type="text"
                  placeholder="Ej. OC-2026-8819, PO-9941"
                  value={enteredPoNumber}
                  onChange={e => setEnteredPoNumber(e.target.value)}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold"
                />
              </div>

              <div>
                <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1">Subir Orden de Compra (PDF / Foto)</label>
                <label className="w-full px-3 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 border-dashed rounded-xl cursor-pointer text-center text-xs font-bold text-slate-600 flex items-center justify-center gap-1.5">
                  <Upload className="w-4 h-4 text-slate-400" />
                  <span>{poPdfFileName || 'Seleccionar archivo PDF de OC'}</span>
                  <input
                    type="file"
                    accept=".pdf,image/*"
                    className="hidden"
                    onChange={e => {
                      const file = e.target.files?.[0];
                      if (file) setPoPdfFileName(file.name);
                    }}
                  />
                </label>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="autoOt"
                  checked={autoGenerateOt}
                  onChange={e => setAutoGenerateOt(e.target.checked)}
                  className="rounded text-[#0196C1]"
                />
                <label htmlFor="autoOt" className="text-xs text-slate-700 font-bold">Generar Orden de Trabajo (OT) automática para Coordinación</label>
              </div>
            </div>

            <div className="flex gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setPoApprovalModalQuote(null)}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmPoApproval}
                className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black rounded-xl shadow-xs cursor-pointer"
              >
                Confirmar y Generar OT
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SAVE TEMPLATE MODAL */}
      {showSaveTemplateModal && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-3 shadow-2xl border border-slate-200">
            <h3 className="text-sm font-black text-slate-800 flex items-center gap-1.5">
              <BookmarkPlus className="w-4 h-4 text-[#0196C1]" />
              Guardar Plantilla Rápida
            </h3>
            <p className="text-xs text-slate-500">Asigna un nombre a este paquete de refacciones para reutilizarlo en futuras cotizaciones.</p>
            <input
              type="text"
              placeholder="Ej. Preventivo Kaeser CSD 75, Minisplit YORK..."
              value={newTemplateName}
              onChange={e => setNewTemplateName(e.target.value)}
              className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold"
            />
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowSaveTemplateModal(false)}
                className="flex-1 py-2 bg-slate-100 text-slate-700 text-xs font-bold rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveAsTemplate}
                className="flex-1 py-2 bg-[#0196C1] hover:bg-[#017fa4] text-white text-xs font-black rounded-xl cursor-pointer"
              >
                Guardar Plantilla
              </button>
            </div>
          </div>
        </div>
      )}

      {/* REGISTRAR NUEVO EQUIPO / PRODUCTO O MARCA MODAL */}
      {showNewEquipmentModal && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl border border-slate-200">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <h3 className="text-sm font-black text-slate-800 flex items-center gap-2">
                <Box className="w-5 h-5 text-purple-600" />
                Registrar Nuevo Producto, Equipo o Marca en Catálogo
              </h3>
              <button onClick={() => setShowNewEquipmentModal(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-500">
              Registra una nueva marca o producto. Se guardará permanentemente en el catálogo y se vinculará de inmediato a esta cotización.
            </p>

            {/* Ámbito de Registro: Catálogo General o Cliente Específico */}
            <div className="p-2.5 bg-purple-50/70 rounded-xl border border-purple-200 space-y-1.5">
              <label className="block text-[10px] font-black text-purple-900 uppercase">
                Destino del Registro en Catálogo:
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setNewEqTarget('general')}
                  className={`p-2 rounded-lg text-xs font-bold text-left cursor-pointer transition-all border ${
                    newEqTarget === 'general'
                      ? 'bg-purple-600 text-white border-purple-600 shadow-2xs'
                      : 'bg-white text-purple-900 border-purple-200 hover:bg-purple-100'
                  }`}
                >
                  <span className="block font-black">🏢 Catálogo General MVL</span>
                  <span className={`text-[9px] block ${newEqTarget === 'general' ? 'text-purple-200' : 'text-purple-600'}`}>Disponible para todos los clientes</span>
                </button>
                <button
                  type="button"
                  onClick={() => setNewEqTarget('client')}
                  className={`p-2 rounded-lg text-xs font-bold text-left cursor-pointer transition-all border ${
                    newEqTarget === 'client'
                      ? 'bg-purple-600 text-white border-purple-600 shadow-2xs'
                      : 'bg-white text-purple-900 border-purple-200 hover:bg-purple-100'
                  }`}
                >
                  <span className="block font-black truncate">⭐ {selectedClient?.name || 'Cliente Actual'}</span>
                  <span className={`text-[9px] block ${newEqTarget === 'client' ? 'text-purple-200' : 'text-purple-600'}`}>Asignado solo a este cliente</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Marca con Pills de Marcas Populares */}
              <div className="sm:col-span-2 space-y-1">
                <div className="flex justify-between items-center">
                  <label className="block text-[10px] font-extrabold text-slate-500 uppercase">Marca del Equipo / Producto *</label>
                  <span className="text-[9px] text-purple-600 font-bold">Selecciona o escribe una nueva</span>
                </div>
                <input
                  type="text"
                  required
                  placeholder="Ej. Kaeser, York, Carrier, Trane, Atlas Copco..."
                  value={newEqBrand}
                  onChange={e => setNewEqBrand(e.target.value)}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 focus:border-purple-600 rounded-xl outline-none font-bold text-slate-800"
                />
                {/* Pills sugeridas */}
                <div className="flex flex-wrap gap-1 pt-1">
                  {['Kaeser', 'Atlas Copco', 'Ingersoll Rand', 'Sullair', 'York', 'Carrier', 'Trane', 'Daikin', 'Midea', 'CompAir'].map(brandPreset => (
                    <button
                      key={brandPreset}
                      type="button"
                      onClick={() => setNewEqBrand(brandPreset)}
                      className={`text-[9px] font-bold px-2 py-0.5 rounded-md border transition-all cursor-pointer ${
                        newEqBrand.toLowerCase() === brandPreset.toLowerCase()
                          ? 'bg-purple-600 text-white border-purple-600'
                          : 'bg-slate-100 hover:bg-purple-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      {brandPreset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1">Tipo de Equipo / Categoría</label>
                <select
                  value={newEqType}
                  onChange={e => setNewEqType(e.target.value as any)}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold text-slate-800"
                >
                  <option value="Compresor">Compresor de Tornillo / Pistón</option>
                  <option value="Secador">Secador Refrigerativo / Desecante</option>
                  <option value="Aire Acondicionado">Aire Acondicionado (Minisplit / Paquete / UPA)</option>
                  <option value="Otros">Otros (Personalizado / Chiller / Bomba de Vacío / Generador...)</option>
                </select>
                {newEqType === 'Otros' && (
                  <div className="mt-2">
                    <label className="block text-[9px] font-bold text-purple-700 uppercase mb-0.5">Especificar Tipo de Equipo Libre</label>
                    <input
                      type="text"
                      placeholder="Ej. Chiller Centrífugo, Bomba de Vacío, Torre de Enfriamiento..."
                      value={newEqCustomType}
                      onChange={e => setNewEqCustomType(e.target.value)}
                      className="w-full text-xs p-2 bg-purple-50 border border-purple-200 rounded-lg outline-none font-bold text-purple-900 placeholder:text-purple-300"
                    />
                  </div>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1">Modelo / Nombre del Producto *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej. BSD 50, CSD 75, YHKE 1.5 TR, Compresor 25 HP..."
                  value={newEqModel}
                  onChange={e => setNewEqModel(e.target.value)}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 focus:border-purple-600 rounded-xl outline-none font-bold text-slate-800"
                />
              </div>

              <div>
                <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1 flex items-center gap-1">
                  <Hash className="w-3 h-3 text-[#0196C1]" /> No. de Serie / Placa
                </label>
                <input
                  type="text"
                  placeholder="Ej. SN-994821, 1030 (Opcional)"
                  value={newEqSerial}
                  onChange={e => setNewEqSerial(e.target.value)}
                  className="w-full text-xs p-2 bg-slate-50 border border-slate-200 rounded-lg outline-none font-mono font-bold text-slate-800"
                />
              </div>

              <div>
                <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1">Capacidad</label>
                <input
                  type="text"
                  placeholder="Ej. 50 HP, 1.5 TR, 200 CFM"
                  value={newEqCapacity}
                  onChange={e => setNewEqCapacity(e.target.value)}
                  className="w-full text-xs p-2 bg-slate-50 border border-slate-200 rounded-lg outline-none font-bold"
                />
              </div>

              <div>
                <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1">Voltaje / Alimentación</label>
                <input
                  type="text"
                  placeholder="Ej. 220V 3F, 440V, 110V"
                  value={newEqVoltage}
                  onChange={e => setNewEqVoltage(e.target.value)}
                  className="w-full text-xs p-2 bg-slate-50 border border-slate-200 rounded-lg outline-none font-bold"
                />
              </div>

              <div>
                <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1">Horómetro Inicial</label>
                <input
                  type="number"
                  min="0"
                  placeholder="Horas de operación"
                  value={newEqHours}
                  onChange={e => setNewEqHours(Number(e.target.value) || 0)}
                  className="w-full text-xs p-2 bg-slate-50 border border-slate-200 rounded-lg outline-none"
                />
              </div>
            </div>

            {/* Foto de Placa y Manual */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
              <div>
                <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">Foto de Placa / Datos:</label>
                <label className="w-full px-3 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 border-dashed rounded-xl cursor-pointer text-center text-[10px] font-bold text-slate-600 flex items-center justify-center gap-1.5">
                  <Camera className="w-3.5 h-3.5 text-slate-400" />
                  <span>{newEqPhotoUrl ? '✓ Foto Adjunta' : 'Subir Foto Placa'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={e => {
                      const file = e.target.files?.[0];
                      if (file) setNewEqPhotoUrl(URL.createObjectURL(file));
                    }}
                  />
                </label>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">Manual Técnico PDF:</label>
                <label className="w-full px-3 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 border-dashed rounded-xl cursor-pointer text-center text-[10px] font-bold text-slate-600 flex items-center justify-center gap-1.5">
                  <Upload className="w-3.5 h-3.5 text-slate-400" />
                  <span>{newEqManualPdfUrl ? '✓ Manual Adjunto' : 'Subir Manual PDF'}</span>
                  <input
                    type="file"
                    accept=".pdf"
                    className="hidden"
                    onChange={e => {
                      const file = e.target.files?.[0];
                      if (file) setNewEqManualPdfUrl(`manuales/${file.name}`);
                    }}
                  />
                </label>
              </div>
            </div>

            <div className="flex gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowNewEquipmentModal(false)}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveNewEquipmentModal}
                className="flex-1 py-2.5 bg-purple-600 hover:bg-purple-700 text-white text-xs font-black rounded-xl cursor-pointer shadow-xs"
              >
                ✓ Guardar en Catálogo y Seleccionar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* REJECT QUOTE MODAL */}
      {showRejectModalQuote && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <h3 className="text-sm font-black text-slate-800 flex items-center gap-2">
                <X className="w-4 h-4 text-red-600" />
                Marcar Cotización como Rechazada
              </h3>
              <button onClick={() => setShowRejectModalQuote(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 bg-red-50 rounded-xl border border-red-100 text-xs">
              <span className="font-bold text-red-800 block">Folio: {showRejectModalQuote.folNum}</span>
              <span className="text-slate-700 block">{showRejectModalQuote.clientName}</span>
              <span className="font-black text-slate-900 block mt-1">${showRejectModalQuote.total.toLocaleString('es-MX', { minimumFractionDigits: 2 })} MXN</span>
            </div>

            <div className="space-y-2">
              <label className="block text-[10px] font-extrabold text-slate-600 uppercase">
                Motivo de Rechazo / Cancelación:
              </label>
              <textarea
                rows={3}
                placeholder="Ej. Precio fuera de presupuesto del cliente, proyecto postergado al siguiente trimestre, cliente eligió otra opción..."
                value={rejectionReasonInput}
                onChange={e => setRejectionReasonInput(e.target.value)}
                className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-medium"
              />
            </div>

            <div className="flex gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowRejectModalQuote(null)}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmReject}
                className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white text-xs font-black rounded-xl shadow-xs cursor-pointer"
              >
                Confirmar Rechazo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FULL QUOTE DETAIL & PREVIEW MODAL (All captured fields, items & authorization gate) */}
      <QuoteFullDetailModal
        quote={selectedQuoteForPreview}
        onClose={() => setSelectedQuoteForPreview(null)}
        userRole={effectivePanelRole}
        isDownloadingPdf={Boolean(selectedQuoteForPreview && isDownloadingPdf === selectedQuoteForPreview.id)}
        onDownloadPdf={handleDownloadPdf}
        onShareWhatsApp={handleShareQuoteWhatsApp}
        onOpenEmail={q => handleOpenEmailModal(q, 'compose')}
        onInspectAttachment={info => setTechnicalDocModal(info)}
      />

      {/* MODAL DE EDICIÓN / PERSONALIZACIÓN DE PAQUETE CORRECTIVO */}
      {showEditCorrectiveModal && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 z-50 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden text-left">
            {/* Modal Header */}
            <div className="bg-amber-600 text-white p-4 flex justify-between items-center shrink-0">
              <div className="flex items-center gap-2">
                <Wrench className="w-5 h-5 text-amber-200" />
                <div>
                  <h3 className="text-sm font-black uppercase tracking-wider">
                    Personalizar Paquete de Servicio Correctivo
                  </h3>
                  <p className="text-[11px] text-amber-100 font-medium">
                    {eqBrand} {eqModel} (Serie: {eqSerial}) • {selectedClient?.name || 'Cliente'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowEditCorrectiveModal(false)}
                className="p-1.5 text-amber-200 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Presets Quick Selector */}
            <div className="p-3 bg-amber-50/80 border-b border-amber-200 flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-black text-amber-900 uppercase">Plantillas Rápidas:</span>
              {[
                { id: 'diagnostico', label: '🔍 Diagnóstico en Sitio' },
                { id: 'sobrecalentamiento', label: '🔥 Alta Temperatura' },
                { id: 'presion', label: '📉 Falla de Presión' },
                { id: 'fuga_aceite', label: '💧 Fuga Aceite / Separador' },
                { id: 'electrico', label: '⚡ Falla Eléctrica' }
              ].map(preset => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    const t = preset.id as 'diagnostico' | 'sobrecalentamiento' | 'presion' | 'fuga_aceite' | 'electrico';
                    setCorrectiveTypeForEdit(t);
                    setEditingCorrectiveItems(getCorrectivePresetItems(t, eqBrand, eqModel, linkedCustomerKitItems));
                  }}
                  className={`text-xs font-bold px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                    correctiveTypeForEdit === preset.id
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'bg-white text-amber-900 border border-amber-300 hover:bg-amber-100'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {/* Items Table Container */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              <div className="flex justify-between items-center">
                <p className="text-xs text-slate-600">
                  Edita la descripción, cantidades o precios de cada partida, o agrega nuevos conceptos antes de volcarlos a la cotización.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    const newPartida: QuoteItem = {
                      partida: editingCorrectiveItems.length + 1,
                      description: '',
                      brand: '',
                      quantity: 0,
                      unit: '',
                      partNumber: '',
                      catalogPrice: 0,
                      total: 0,
                      deliveryTime: '',
                      inStock: true
                    };
                    setEditingCorrectiveItems([...editingCorrectiveItems, newPartida]);
                  }}
                  className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-amber-400" /> + Agregar Partida
                </button>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-100 text-slate-700 font-extrabold uppercase text-[10px] border-b border-slate-200">
                      <tr>
                        <th className="p-2.5 text-center w-10">#</th>
                        <th className="p-2.5 min-w-[220px]">Descripción / Concepto</th>
                        <th className="p-2.5 min-w-[100px]">Marca</th>
                        <th className="p-2.5 min-w-[100px]">No. de Parte</th>
                        <th className="p-2.5 text-center w-16">Cant.</th>
                        <th className="p-2.5 text-center w-20">Unidad</th>
                        <th className="p-2.5 text-right w-24">P. Unit (MXN)</th>
                        <th className="p-2.5 text-right w-24">Total (MXN)</th>
                        <th className="p-2.5 text-center w-12">Quitar</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {editingCorrectiveItems.map((item, index) => (
                        <tr key={index} className="hover:bg-amber-50/30">
                          <td className="p-2.5 text-center font-bold text-slate-400">{index + 1}</td>
                          <td className="p-2">
                            <input
                              type="text"
                              value={item.description}
                              onChange={e => {
                                const copy = [...editingCorrectiveItems];
                                copy[index] = { ...copy[index], description: e.target.value };
                                setEditingCorrectiveItems(copy);
                              }}
                              placeholder="Descripción del servicio o refacción..."
                              className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded text-xs focus:ring-1 focus:ring-amber-500 focus:bg-white"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="text"
                              value={item.brand || ''}
                              onChange={e => {
                                const copy = [...editingCorrectiveItems];
                                copy[index] = { ...copy[index], brand: e.target.value };
                                setEditingCorrectiveItems(copy);
                              }}
                              className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded text-xs focus:ring-1 focus:ring-amber-500 focus:bg-white"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="text"
                              value={item.partNumber || ''}
                              onChange={e => {
                                const copy = [...editingCorrectiveItems];
                                copy[index] = { ...copy[index], partNumber: e.target.value };
                                setEditingCorrectiveItems(copy);
                              }}
                              placeholder="OEM o S/N"
                              className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded text-xs font-mono focus:ring-1 focus:ring-amber-500 focus:bg-white"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              min="0"
                              value={item.quantity ? item.quantity : ''}
                              onChange={e => {
                                const qty = e.target.value === '' ? 0 : Math.max(0, parseInt(e.target.value) || 0);
                                const copy = [...editingCorrectiveItems];
                                copy[index] = {
                                  ...copy[index],
                                  quantity: qty,
                                  total: qty * copy[index].catalogPrice
                                };
                                setEditingCorrectiveItems(copy);
                              }}
                              className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded text-xs text-center font-bold focus:ring-1 focus:ring-amber-500 focus:bg-white"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="text"
                              value={item.unit || ''}
                              onChange={e => {
                                const copy = [...editingCorrectiveItems];
                                copy[index] = { ...copy[index], unit: e.target.value };
                                setEditingCorrectiveItems(copy);
                              }}
                              placeholder="Unidad..."
                              className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded text-xs text-center focus:ring-1 focus:ring-amber-500 focus:bg-white"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              step="0.01"
                              value={item.catalogPrice ? item.catalogPrice : ''}
                              onChange={e => {
                                const price = e.target.value === '' ? 0 : Math.max(0, parseFloat(e.target.value) || 0);
                                const copy = [...editingCorrectiveItems];
                                copy[index] = {
                                  ...copy[index],
                                  catalogPrice: price,
                                  total: copy[index].quantity * price
                                };
                                setEditingCorrectiveItems(copy);
                              }}
                              className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded text-xs text-right font-bold focus:ring-1 focus:ring-amber-500 focus:bg-white"
                            />
                          </td>
                          <td className="p-2.5 text-right font-black text-slate-800">
                            ${(item.quantity * item.catalogPrice).toLocaleString('es-MX', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="p-2 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCorrectiveItems(editingCorrectiveItems.filter((_, idx) => idx !== index));
                              }}
                              className="p-1 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                              title="Eliminar partida"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                      {editingCorrectiveItems.length === 0 && (
                        <tr>
                          <td colSpan={9} className="p-6 text-center text-slate-400 italic">
                            No hay partidas en el paquete. Haz clic en una plantilla o en "+ Agregar Partida".
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Totals Summary */}
              {editingCorrectiveItems.length > 0 && (
                <div className="flex justify-end pt-2">
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 w-64 space-y-1 text-xs">
                    <div className="flex justify-between text-slate-600">
                      <span>Partidas:</span>
                      <span className="font-bold">{editingCorrectiveItems.length}</span>
                    </div>
                    <div className="flex justify-between text-slate-700">
                      <span>Subtotal Paquete:</span>
                      <span className="font-black text-slate-900">
                        ${editingCorrectiveItems.reduce((acc, i) => acc + (i.quantity * i.catalogPrice), 0).toLocaleString('es-MX', { minimumFractionDigits: 2 })} MXN
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-500 text-[11px]">
                      <span>IVA Estimado (16%):</span>
                      <span>
                        ${(editingCorrectiveItems.reduce((acc, i) => acc + (i.quantity * i.catalogPrice), 0) * 0.16).toLocaleString('es-MX', { minimumFractionDigits: 2 })} MXN
                      </span>
                    </div>
                    <div className="flex justify-between text-amber-900 font-black text-sm pt-1 border-t border-amber-200">
                      <span>Total Estimado:</span>
                      <span>
                        ${(editingCorrectiveItems.reduce((acc, i) => acc + (i.quantity * i.catalogPrice), 0) * 1.16).toLocaleString('es-MX', { minimumFractionDigits: 2 })} MXN
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-between items-center shrink-0">
              <button
                type="button"
                onClick={() => setShowEditCorrectiveModal(false)}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold rounded-lg cursor-pointer transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const sanitized = editingCorrectiveItems.map((item, idx) => ({
                    ...item,
                    partida: idx + 1,
                    total: item.quantity * item.catalogPrice
                  }));
                  setStandardItems(sanitized);
                  const presetLabels: Record<string, string> = {
                    diagnostico: 'Diagnóstico en Sitio',
                    sobrecalentamiento: 'Alta Temperatura',
                    presion: 'Falla de Presión',
                    fuga_aceite: 'Fuga de Aceite',
                    electrico: 'Falla Eléctrica'
                  };
                  const label = presetLabels[correctiveTypeForEdit] || 'Servicio Correctivo';
                  setConcept(`Servicio Correctivo: ${label} - ${eqBrand} ${eqModel}`);
                  setShowEditCorrectiveModal(false);
                }}
                className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
              >
                <Check className="w-4 h-4" /> Aplicar Paquete a la Cotización
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL ALTA RÁPIDA DE CLIENTE (CRM & SUCURSAL) SIN PERDER BORRADOR */}
      {showNewClientCrmModal && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 space-y-4 shadow-2xl border border-slate-200">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <h3 className="text-sm font-black text-slate-800 flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[#0196C1]" />
                Registrar Nuevo Cliente en CRM & Sincronizar con Ventas
              </h3>
              <button 
                type="button" 
                onClick={() => setShowNewClientCrmModal(false)} 
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-500">
              Registra la empresa con sus datos fiscales, primera planta y contacto. Se guardará de inmediato en el CRM en la nube y se seleccionará automáticamente en esta cotización sin perder los datos que ya capturaste.
            </p>

            <form onSubmit={handleSaveQuickClientCrm} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1">
                    Nombre Oficial / Razón Social *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Industrias Metalmecánicas del Bajío S.A. de C.V."
                    value={crmNewClientName}
                    onChange={e => setCrmNewClientName(e.target.value)}
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold text-slate-800"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1">
                    RFC Fiscal *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="IMB190204XY9"
                    value={crmNewClientRfc}
                    onChange={e => setCrmNewClientRfc(e.target.value.toUpperCase())}
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-mono font-bold text-slate-800 uppercase"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1">
                    Giro Industrial
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. Automotriz, Plásticos, Alimentos..."
                    value={crmNewClientGiro}
                    onChange={e => setCrmNewClientGiro(e.target.value)}
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold text-slate-800"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1 flex items-center gap-1">
                    <Building2 className="w-3.5 h-3.5 text-[#0196C1]" />
                    Dirección Fiscal / Ubicación de Planta *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Parque Industrial Santa Fe, Calle Innovación #410, Silao, Gto."
                    value={crmNewClientAddress}
                    onChange={e => setCrmNewClientAddress(e.target.value)}
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold text-slate-800"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1">
                    Nombre Planta / Sucursal
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. Planta Principal / Silao"
                    value={crmNewPlantName}
                    onChange={e => setCrmNewPlantName(e.target.value)}
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold text-slate-800"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1">
                    Ciudad / Estado
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. León / Silao, Gto."
                    value={crmNewClientCity}
                    onChange={e => setCrmNewClientCity(e.target.value)}
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold text-slate-800"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1">
                    Contacto en Planta
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. Ing. Roberto Mendoza"
                    value={crmNewContactName}
                    onChange={e => setCrmNewContactName(e.target.value)}
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold text-slate-800"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1">
                    Cargo del Contacto
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. Gerente de Mantenimiento"
                    value={crmNewContactRole}
                    onChange={e => setCrmNewContactRole(e.target.value)}
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold text-slate-800"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1">
                    Teléfono / WhatsApp *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="477-123-4567"
                    value={crmNewClientPhone}
                    onChange={e => setCrmNewClientPhone(e.target.value)}
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold text-slate-800"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1">
                    Correo Electrónico
                  </label>
                  <input
                    type="email"
                    placeholder="mantenimiento@empresa.com"
                    value={crmNewClientEmail}
                    onChange={e => setCrmNewClientEmail(e.target.value)}
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold text-slate-800"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowNewClientCrmModal(false)}
                  className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-[#0196C1] hover:bg-[#017fa4] text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
                >
                  Guardar en CRM y Usar en Cotización
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: GESTIÓN DE SOCIOS EMISORES Y DATOS FISCALES */}
      {showManagePartnersModal && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <h3 className="text-sm font-black text-slate-800 flex items-center gap-2">
                <Award className="w-4 h-4 text-[#0196C1]" />
                Catálogo de Socios Emisores MVL & Consistencia Fiscal
              </h3>
              <button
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
        </div>
      )}

      {/* MODAL: REGISTRAR NUEVA SUCURSAL / PLANTA PARA EL CLIENTE */}
      {showAddPlantModal && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <h3 className="text-sm font-black text-slate-800 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#0196C1]" />
                Registrar Nueva Sucursal / Planta
              </h3>
              <button onClick={() => setShowAddPlantModal(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 bg-sky-50 rounded-xl border border-sky-100 text-xs">
              <span className="font-bold text-slate-700">Cliente Asociado:</span>
              <span className="text-slate-900 font-black block mt-0.5">{selectedClient?.name || 'Cliente Actual'}</span>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1">Nombre de la Planta / Sucursal *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Planta Silao, Nave 2, Almacén Central"
                  value={newPlantNameInput}
                  onChange={e => setNewPlantNameInput(e.target.value)}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold text-slate-800"
                />
              </div>

              <div>
                <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1">Dirección de la Planta</label>
                <input
                  type="text"
                  placeholder="Calle, Parque Industrial, No. Interior"
                  value={newPlantAddressInput}
                  onChange={e => setNewPlantAddressInput(e.target.value)}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none text-slate-800"
                />
              </div>

              <div>
                <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1">Ciudad / Estado</label>
                <input
                  type="text"
                  placeholder="León, Gto. / Silao, Gto."
                  value={newPlantCityInput}
                  onChange={e => setNewPlantCityInput(e.target.value)}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none text-slate-800"
                />
              </div>
            </div>

            <div className="flex gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowAddPlantModal(false)}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleAddPlantToClient}
                className="flex-1 py-2.5 bg-[#0196C1] hover:bg-[#017fa4] text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
              >
                Guardar Sucursal
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: REGISTRAR NUEVO CONTACTO PARA EL CLIENTE */}
      {showAddContactModal && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <h3 className="text-sm font-black text-slate-800 flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-emerald-600" />
                Registrar Nuevo Contacto del Cliente
              </h3>
              <button onClick={() => setShowAddContactModal(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-100 text-xs">
              <span className="font-bold text-slate-700">Cliente Asociado:</span>
              <span className="text-slate-900 font-black block mt-0.5">{selectedClient?.name || 'Cliente Actual'}</span>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1">Nombre Completo del Contacto *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Ing. Carlos Mendoza"
                  value={newContactNameInput}
                  onChange={e => setNewContactNameInput(e.target.value)}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-bold text-slate-800"
                />
              </div>

              <div>
                <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1">Cargo / Puesto</label>
                <input
                  type="text"
                  placeholder="Ej. Gerente de Mantenimiento / Jefe de Compras"
                  value={newContactRoleInput}
                  onChange={e => setNewContactRoleInput(e.target.value)}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none text-slate-800"
                />
              </div>

              <div>
                <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1">Teléfono / WhatsApp</label>
                <input
                  type="text"
                  placeholder="477-123-4567"
                  value={newContactPhoneInput}
                  onChange={e => setNewContactPhoneInput(e.target.value)}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none text-slate-800 font-mono"
                />
              </div>

              <div>
                <label className="block text-[10px] font-extrabold text-slate-500 uppercase mb-1">Correo Electrónico</label>
                <input
                  type="email"
                  placeholder="carlos.mendoza@empresa.com"
                  value={newContactEmailInput}
                  onChange={e => setNewContactEmailInput(e.target.value)}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none text-slate-800"
                />
              </div>
            </div>

            <div className="flex gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowAddContactModal(false)}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleAddContactToClient}
                className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
              >
                Guardar Contacto
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: VISOR DE DOCUMENTACIÓN TÉCNICA (Foto de Placa / Manual Técnico) */}
      {technicalDocModal && (
        <TechnicalDocViewerModal
          isOpen={true}
          onClose={() => setTechnicalDocModal(null)}
          type={technicalDocModal.type}
          title={technicalDocModal.type === 'plate' ? 'Foto de Placa de Identificación de Equipo' : 'Manual Técnico & Guía de Despiece'}
          equipmentName={technicalDocModal.equipmentName || concept || `${eqBrand} ${eqModel}`}
          equipmentBrand={technicalDocModal.equipmentBrand || eqBrand}
          equipmentModel={technicalDocModal.equipmentModel || eqModel}
          equipmentSerial={technicalDocModal.equipmentSerial || eqSerial}
          imageUrl={technicalDocModal.imageUrl}
          manualUrl={technicalDocModal.manualUrl}
        />
      )}

      {/* MODAL: POST-CREACIÓN DE COTIZACIÓN (RESPETANDO BLOQUEO HASTA AUTORIZACIÓN) */}
      {postCreationPromptQuote && (() => {
        const canSharePost = canCoordinatorUseQuoteActions(postCreationPromptQuote);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden flex flex-col">
              <div className="p-5 bg-gradient-to-r from-[#0196C1] to-[#017fa4] text-white flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-white/20 rounded-xl">
                    <CheckCircle2 className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <h3 className="font-bold text-base leading-tight">¡Cotización Registrada con Éxito!</h3>
                    <p className="text-xs text-cyan-100">
                      Folio: <span className="font-black text-white">{postCreationPromptQuote.folNum}</span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPostCreationPromptQuote(null)}
                  className="p-1 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                {canSharePost ? (
                  <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl space-y-1 text-xs">
                    <div className="flex items-center gap-2 text-emerald-900 font-bold">
                      <Check className="w-4 h-4 text-emerald-600" />
                      Cotización autorizada y lista para compartir
                    </div>
                    <p className="text-emerald-700 text-[11px]">
                      El archivo oficial en PDF ya fue generado y puedes compartirlo con tu cliente.
                    </p>
                  </div>
                ) : (
                  <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl space-y-1 text-xs">
                    <div className="flex items-center gap-2 text-amber-900 font-bold">
                      <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                      Enviada a revisión de Dirección (Pendiente de Autorización)
                    </div>
                    <p className="text-amber-800 text-[11px]">
                      La cotización quedó registrada correctamente en el historial. Los botones de <strong>Descargar PDF</strong>, <strong>WhatsApp</strong> y <strong>Correo</strong> se habilitarán automáticamente en cuanto el Administrador la autorice.
                    </p>
                  </div>
                )}

                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Cliente:</span>
                    <span className="font-bold text-slate-800">{postCreationPromptQuote.clientName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Partidas registradas:</span>
                    <span className="font-bold text-slate-800">{postCreationPromptQuote.itemsTable?.length || 0}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Total Cotizado:</span>
                    <span className="font-bold text-[#0196C1]">
                      ${postCreationPromptQuote.total.toLocaleString('es-MX', { minimumFractionDigits: 2 })} {postCreationPromptQuote.currency || 'MXN'}
                    </span>
                  </div>
                </div>

                {canSharePost && (
                  <div className="space-y-2 pt-1">
                    <p className="text-xs font-bold text-slate-700">¿Deseas enviar la cotización ahora mismo?</p>

                    <button
                      type="button"
                      onClick={() => {
                        const q = postCreationPromptQuote;
                        setPostCreationPromptQuote(null);
                        handleOpenEmailModal(q);
                      }}
                      className="w-full py-2.5 px-4 bg-[#0196C1] hover:bg-[#017fa4] text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer"
                    >
                      <Mail className="w-4 h-4" />
                      <span>Enviar por Correo Electrónico con PDF Adjunto</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        handleShareQuoteWhatsApp(postCreationPromptQuote);
                      }}
                      className="w-full py-2 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <Share2 className="w-4 h-4" />
                      <span>Compartir por WhatsApp (con mensaje y PDF)</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
                {canSharePost ? (
                  <button
                    type="button"
                    onClick={() => handleDownloadPdf(postCreationPromptQuote)}
                    className="text-xs font-semibold text-[#0196C1] hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Descargar PDF
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const q = postCreationPromptQuote;
                      setPostCreationPromptQuote(null);
                      setSelectedQuoteForPreview(q);
                    }}
                    className="text-xs font-bold text-[#0196C1] hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" /> Ver Detalle Completo
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setPostCreationPromptQuote(null)}
                  className="px-4 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs rounded-lg transition-colors cursor-pointer"
                >
                  Ver en Historial
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL: ENVIAR COTIZACIÓN POR CORREO ELECTRÓNICO (CON PDF ADJUNTO) */}
      <SendQuoteEmailModal
        quote={emailModalQuote}
        isOpen={isEmailModalOpen}
        initialTab={emailModalInitialTab}
        onClose={() => setIsEmailModalOpen(false)}
      />
    </div>
  );
}
