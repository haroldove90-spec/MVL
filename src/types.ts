/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type UserRole = 'admin' | 'coordinator' | 'accounting' | 'technician' | 'client' | 'socios' | 'ventas';

export interface Supplier {
  id: string;
  name: string;
  rfc: string;
  contactName: string;
  phone: string;
  email: string;
  whatsapp?: string;
  website?: string;
  onlineShop?: string;
  orderLink?: string;
  creditDays: number;
}

export interface SupplierInvoice {
  id: string;
  supplierId: string;
  invoiceNumber: string;
  date: string;
  dueDate: string;
  concept: string;
  subtotal: number;
  tax: number;
  total: number;
  creditDays: number;
  status: 'pending' | 'paid' | 'overdue';
}

export interface PersonalDoc {
  id: string;
  staffId: string;
  staffName: string;
  docType: 'DC-3' | 'IMSS' | 'CSF' | 'Identificación' | 'Examen Médico';
  fileName: string;
  issueDate: string;
  expiryDate: string;
  status: 'valid' | 'warning' | 'expired';
}

export interface CriticalPendingTask {
  id: string;
  title: string;
  category: 'operational' | 'administrative' | 'billing' | 'legal';
  priority: 'high' | 'medium' | 'low';
  dueDate: string;
  status: 'pending' | 'in_progress' | 'completed';
  assignedTo?: string;
}

export interface PlantAccessRequirements {
  imssPayment: boolean;
  imssRightsValidity: boolean;
  medicalCertificates: boolean;
  riskAssessmentForm: boolean;
  others?: string;
  requestedByVendorDate?: string;
  approvedByRH?: boolean;
}

export interface IssuerPartner {
  id: string;
  name: string;
  businessName: string; // Razón Social oficial
  rfc: string;
  taxRegime: string;
  address: string;
  phone: string;
  email: string;
  logoUrl?: string;
  digitalSignatureUrl?: string;
  roleDescription: string;
}

export interface QuoteItem {
  partida: number;
  description: string;
  brand: string;
  quantity: number;
  unit?: string; // pza, lts, kit, servicio, tramo, cubeta, etc.
  partNumber: string;
  catalogPrice: number;
  total: number;
  deliveryTime: string;
  inStock?: boolean;
  stockQty?: number;
  compatibleCodes?: { code: string; brand: string }[];
  isCustomPriceRequest?: boolean;
  priority?: 'alta' | 'baja';
  trRange?: '1_1.5_TR' | '2_3_TR' | '4_5_TR' | '6_10_TR' | '11_20_TR' | 'gt_20_TR' | 'compresor' | 'otro' | string;
}

export interface Quote {
  id: string;
  folNum: string; // COT-2026-001
  clientId: string;
  clientName: string;
  currency?: 'MXN' | 'USD';
  date: string;
  validUntil: string;
  concept: string;
  subtotal: number;
  tax: number;
  total: number;
  status: 'draft' | 'sent' | 'approved' | 'rejected' | 'discount_requested' | 'denied' | 'pending_inventory' | 'pendiente_revision' | 'autorizada';
  authorizedAt?: string; // ISO timestamp de autorización por Dirección
  authorizedBy?: string; // Nombre de quien autorizó la cotización
  quoteType?: 'vendedor' | 'cliente' | 'publico';
  quoteOrigin?: 'nuevo' | 'registrado' | 'publico_general';
  quoteCategory?: 'standard' | 'poliza' | 'suministro_instalacion' | 'personalizado';
  policyType?: 'poliza_a' | 'poliza_b';
  serviceTypeCategory?: 'preventivo' | 'correctivo' | 'predictivo' | 'suministro_refacciones' | 'personalizado';
  serviceHours?: '2k' | '4k' | '6k' | '8k' | '16k' | '24k' | 'otro';
  customServicePriceRequested?: boolean;
  publicClientName?: string; // Para Venta Público
  discountType?: 'percent' | 'amount';
  discountRequested?: number;
  discountApproved?: boolean;
  discountAmount?: number;
  equipmentPlatePhotoUrl?: string;
  equipmentManualPdfUrl?: string;
  mvlDocsRequested?: boolean; // Solicitar a Contabilidad documentos fiscales de MVL
  commercialConditions?: string;
  scopeNotes?: string;
  deliveryLeadTime?: string;
  reasonDenied?: 'cambio_admin' | 'no_contesto' | 'cambio_maquina' | 'otros';
  deniedReasonDetails?: string;
  missingPricesList?: { description: string; partNumber?: string; requestedPrice?: number; approved?: boolean }[];
  plantAccessReqs?: PlantAccessRequirements;
  poPdfUrl?: string;
  clientPoNumber?: string;
  poApprovalDate?: string;
  poApprovalStatus?: 'approved' | 'rejected' | 'pending';
  agentName?: string;
  createdByUsername?: string;
  createdById?: string;
  plantName?: string;
  plantAddress?: string;
  clientAddress?: string;
  clientRfc?: string;
  contactName?: string;
  contactRole?: string;
  contactEmail?: string;
  crmGiro?: string;
  whatsapp?: string;
  clientWhatsapp?: string;
  clientPhone?: string;
  clientEmail?: string;
  itemsTable?: QuoteItem[];
  items?: QuoteItem[];
  supplyInstallationDetails?: {
    supplyType?: 'suministro_instalacion' | 'solo_suministro' | 'solo_instalacion';
    materialDescription?: string;
    equipmentItems: QuoteItem[];
    electricalItems: QuoteItem[];
    scopeList: string[];
  };
  materialDescription?: string;
  supplyType?: 'suministro_instalacion' | 'solo_suministro' | 'solo_instalacion';
  rejectionReason?: string;
  policyDetails?: {
    policyType: 'poliza_a' | 'poliza_b';
    visitsPerYear: number;
    priorityHighHours: number;
    priorityMidHours: number;
    priorityLowDays: number;
    scopeList?: string[];
  };
  equipmentDetails?: {
    equipmentType?: 'Compresor' | 'Secador' | 'Aire Acondicionado' | 'Otros';
    brand: string;
    model: string;
    serialNumber?: string;
    capacity?: string;
    voltage?: string; // 220V, 440V, 110V
    serviceType?: string;
    mode?: 'venta' | 'renta' | 'servicio';
    dataPlatePhotoUrl?: string;
    manualPdfUrl?: string;
  };
  issuerPartnerId?: string;
  issuerPartnerName?: string;
  issuerPartnerRfc?: string;
  issuerPartnerBusinessName?: string;
  issuerPartnerAddress?: string;
  issuerPartnerPhone?: string;
  issuerSignatureName?: string;
  issuerSignatureUrl?: string;
  agentSignatureUrl?: string;
  signedByAgent?: boolean;
  signedDate?: string;
  preBillingRequest?: {
    requestedAt: string;
    status: 'pending' | 'invoiced';
    invoiceNumber?: string;
    invoiceDate?: string;
    creditDays: number;
  };
  monthClosed?: boolean;
  monthClosedPeriod?: string;
  projectExpenses?: { id: string; concept: string; amount: number; category: string; date: string }[];
  corporateSignature?: {
    name: string;
    department: string;
    branch: string;
    address: string;
    mobile: string;
    email: string;
    phone: string;
    web: string;
    facebook: string;
  };
}

export interface CompanyTaxDoc {
  id: string;
  title: string;
  category: 'CSF' | 'Opinión SAT' | 'Acta Constitutiva' | 'Comprobante Domicilio' | 'Póliza Seguro';
  period: string; // e.g. "Julio 2026 - Semana 1"
  uploadDate: string;
  status: 'valid' | 'renewal_needed' | 'missing';
  fileUrl?: string;
}

export interface Plant {
  id: string;
  name: string;
  address: string;
  city: string;
  active?: boolean;
}

export interface Contact {
  name: string;
  role: string;
  phone: string;
  email: string;
  isMainContact?: boolean;
}

export interface Client {
  id: string;
  name: string;
  companyName: string;
  company?: string;
  rfc: string;
  email: string;
  phone: string;
  whatsapp?: string;
  plants: Plant[];
  contacts: Contact[];
  isIndependent?: boolean; // Particular Independiente
  taxDocUrl?: string; // Constancia Fiscal PDF
  industryGiro?: string;
  giro?: string;
  city?: string;
  address?: string;
  postalCode?: string;
}

export interface Equipment {
  id: string;
  clientId: string;
  plantId: string;
  name: string;
  brand: string; // Atlas Copco, Kaeser, Ingersoll Rand, Sullair
  model: string;
  serialNumber: string;
  oilType: string;
  capacity: string; // e.g. 50 HP / 37 kW
  filtersRequired: string;
  status: 'active' | 'warning' | 'maintenance';
  lastMaintenance: string;
  nextMaintenance: string;
  engineHours: number;
  voltage?: string;
  type?: 'compresor' | 'secador' | 'aire_acondicionado' | 'otros';
  mode?: 'venta' | 'renta';
  dataPlatePhotoUrl?: string;
  manualPdfUrl?: string;
  compatibleParts?: string[];
  telemetry?: {
    psi: number;
    temp: number;
    vibration: 'normal' | 'moderate' | 'high';
    rpm: number;
    lastUpdate: string;
  };
}

export interface HistoryItem {
  id: string;
  equipmentId: string;
  date: string;
  type: 'preventive' | 'corrective';
  description: string;
  technicianName: string;
  partsReplaced: { name: string; quantity: number }[];
}

export interface ChecklistItem {
  id: string;
  task: string;
  checked: boolean;
  notes?: string;
}

export interface WorkOrder {
  id: string;
  code: string; // OT-1001
  equipmentId: string;
  clientId: string;
  plantId: string;
  type: 'preventive' | 'corrective' | 'instalacion' | 'predictivo';
  status: 'pending' | 'in_progress' | 'review' | 'completed';
  scheduledDate: string;
  engineHours: number;
  assignedTechnicianId: string;
  assignedTechnicianName: string;
  checklist: ChecklistItem[];
  observations: string;
  partsUsed: { itemId: string; name: string; quantity: number; price: number }[];
  beforePhoto?: string;
  afterPhoto?: string;
  signature?: string;
  signatureName?: string;
  dateCompleted?: string;
  approvedByCoordinator?: boolean;
  partsAvailable?: boolean;
  plantAccessDocsValid?: boolean;
  toolsReady?: boolean;
  technicianAvailable?: boolean;
  clientPoNumber?: string;
  quoteFolNum?: string;
  clientFeedback?: {
    rating: number; // 1 to 5
    nps: number; // 0 to 10
    comments: string;
  };
  laborHours?: number;
  laborCost?: number;
}

export interface InventoryItem {
  id: string;
  code: string;
  name: string;
  category: 'electronic' | 'pneumatic' | 'refrigeration' | 'consumable' | 'filtros' | 'aceites' | 'otros';
  brand?: string;
  partNumber?: string;
  stock: number;
  minStock: number;
  price: number;
  isConsumable?: boolean;
  cubiculo?: string;
  createdById?: string;
  createdByName?: string;
  specText?: string;
  compatiblePartNumbers?: string[];
  compatibleCodes?: { code: string; brand: string; notes?: string }[];
  unit?: string;
}

export interface LaborRate {
  id: string;
  serviceCategory: 'instalacion' | 'preventivo' | 'correctivo' | 'predictivo' | 'revision';
  capacityRange: '5_15kW' | '37_50kW' | '75_120kW' | 'otros';
  maintenanceHours?: '2000' | '4000' | '6000' | '8000' | '16000' | '24000';
  hourlyPrice: number;
  distanceKmPrice: number;
}

export interface UserAccount {
  id: string;
  name: string;
  username: string;
  email: string;
  password?: string;
  role: UserRole;
  customJobTitle?: string;
  phone?: string;
  whatsapp?: string;
  active: boolean;
  createdAt?: string;
}

export interface Staff {
  id: string;
  name: string;
  username?: string;
  password?: string;
  role: 'admin' | 'coordinator' | 'accounting' | 'technician' | 'client' | 'sales' | 'rh' | 'warehouse';
  customJobTitle?: string; // Vendedor, RH, Almacenista, etc. (libre)
  email: string;
  phone: string;
  whatsapp?: string;
  personalPhone?: string;
  age?: number;
  active: boolean;
  avatar?: string;
  monthlyMedicalCertMonth?: string;
  medicalCertFileName?: string;
  quotesGenerated?: number;
  salesClosed?: number;
  createdAt?: string;
}

export interface FailureIndicator {
  id: string;
  equipmentName: string;
  brand: string;
  clientId?: string;
  clientName?: string;
  plantName?: string;
  failureType: 'temperatura' | 'presión' | 'electrica' | 'fuga' | 'mecanica';
  frequency: number;
  lastOccurrence: string;
  recommendation: string;
}

export interface MonthlyClosing {
  id: string;
  period: string; // e.g. "Agosto 2026"
  year: number;
  month: number;
  closedAt: string;
  closedBy: string;
  totalIncome: number;
  totalExpenses: number;
  netProfit: number;
  savingsAmount: number;
  closedProjectsCount: number;
  pendingProjectsCount: number;
  projects: {
    quoteFolNum: string;
    clientName: string;
    concept: string;
    income: number;
    expenses: number;
    utility: number;
    status: 'closed' | 'in_progress';
  }[];
}

export interface FinancialMetric {
  totalRevenue: number;
  totalCosts: number;
  netProfit: number;
  servicesCompleted: number;
}

export interface PurchaseOrder {
  id: string;
  orderNumber: string;
  code: string;
  date: string;
  concept: string;
  utility: number;
  savings: number;
  utilityAfterSavings: number;
  marcoPercent: number;
  victorPercent: number;
  leoPercent: number;
  rikyPercent: number;
  marcoAmount: number;
  victorAmount: number;
  leoAmount: number;
  rikyAmount: number;
  marcoFinal: number;
  victorFinal: number;
  leoFinal: number;
}

export interface ExpenseControl {
  id: string;
  projectDescription: string; // Cliente // proyecto
  clientName: string; // cliente
  agentName: string; // agente
  invoiceDate: string; // fecha fac
  invoiceNumber: string; // factura
  paymentDate: string; // Fecha de pago
  tax: number; // IVA
  subtotal: number; // Subtotal
  clientPayment: number; // Pago de cliente
  expenses: number; // Gastos
  utility: number; // Utilidad
  savings: number; // ahorro 20%
  quoteFolNum?: string;
  clientPoNumber?: string;
}

export interface OemCatalogItem {
  id: string;
  clientName: string; // e.g. ANDREA
  equipmentName: string; // e.g. COMPRESOR
  brand: string; // KAISER
  model: string; // AS 30 T
  serialNumber: string; // 1030
  partDescription: string; // F.AIRE, F ACEITE, F. SEPARADOR, etc.
  partNumberOriginal: string; // 6.2000.0, 6.1985.0, 6.1963.0, 4.7333.0
  quantity: string | number; // 1, 40 LTS
  oemGenericBrandPart: string; // KC160-017, KL320-014, MV110-003, KAOA467C-05
  price: number; // 84.35
  suggestedPrice?: number; // 533.00
  incrementPercent?: number; // 5%
  publicPrice?: number; // 559.65
  currency: 'USD' | 'MXN';
  date: string; // 25/06/2026
}

export interface CustomerKitItem {
  id: string;
  partNumber: string;      // No. De de parte (ej. 2903 7526 00)
  description: string;     // descripción (ej. filtro de aceite)
  price: number;           // precio (ej. 77.16)
  clientName: string;      // cliente (ej. Isocindu)
  equipmentModel: string;  // modelo (ej. GA 18 Pack)
  serialNumber: string;    // serie (ej. CAI 847490)
  currency?: 'USD' | 'MXN';
  stock?: number;          // Cantidad en inventario / stock disponible
  minStock?: number;       // Stock mínimo recomendado
  unit?: string;           // pza, juego, cubeta 19L, etc.
  isActive?: boolean;      // Estado: activo (true) o desactivado (false)
  createdAt?: string;
  notes?: string;
}

export interface CatalogItem {
  id: string;
  type: 'equipment' | 'part'; // 'equipment' = Compresor/Secador/etc, 'part' = Refacción
  itemCode: string;           // No. de parte o código interno de equipo
  nameOrModel: string;        // Modelo de equipo (ej. AS 30 T) o Nombre de refacción (ej. Filtro de Aire)
  description: string;        // Descripción detallada
  brand: string;              // Kaeser, Atlas Copco, Sullair, etc.
  category: string;           // Compresores, Secadores, Filtros, Válvulas, Aceites, etc.
  price: number;              // Precio unitario base
  currency: 'USD' | 'MXN';    // Moneda
  stock: number;              // Cantidad física actual en stock
  minStock: number;           // Stock de seguridad mínimo
  unit: string;               // pza, juego, kit, cubeta 19L, servicio, etc.
  clientName?: string;        // Cliente específico asignado o 'General / Todos'
  equipmentModel?: string;    // Equipo compatible para refacciones
  serialNumber?: string;      // Número de serie físico para equipos
  capacity?: string;          // Ej: 50 HP / 37 kW / 215 CFM
  voltage?: string;           // Ej: 440V 3F / 220V 3F
  location?: string;          // Ubicación en almacén (ej. Almacén Central - Rack B3)
  deliveryTime?: string;      // Tiempo de entrega (ej. 'Inmediata (Stock)', '2-3 días')
  isActive: boolean;          // Activo / Desactivado
  notes?: string;             // Notas adicionales u observaciones
  subcategory?: string;       // Subclase o subcategoría (ej. Filtros de aire, COMPRESORES)
  bulletItems?: string[];     // Desglose de servicios o componentes
  createdAt?: string;
  updatedAt?: string;
}

export interface CatalogCategory {
  id: string;
  code: string;
  name: string;
  scope: 'hvac' | 'screw_compressor' | 'general' | 'custom';
  subcategories: string[];
  description?: string;
}



