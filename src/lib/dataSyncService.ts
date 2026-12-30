import { supabase } from './supabase';
import { Client, Equipment, Staff, Quote, QuoteItem, InventoryItem, CustomerKitItem, WorkOrder, PurchaseOrder, CompanyTaxDoc, IssuerPartner } from '../types';
import { 
  INITIAL_CLIENTS, 
  INITIAL_EQUIPMENT, 
  INITIAL_STAFF, 
  INITIAL_INVENTORY, 
  INITIAL_QUOTES, 
  INITIAL_CUSTOMER_KITS,
  INITIAL_WORK_ORDERS,
  INITIAL_PURCHASE_ORDERS,
  INITIAL_COMPANY_TAX_DOCS,
  INITIAL_ISSUER_PARTNERS,
  saveToStorage,
  loadFromStorage,
  getDeletedRecordIds,
  markRecordAsDeleted,
  unmarkRecordsAsDeleted
} from '../mockData';
import { deleteUserAccount } from './authService';

export interface SyncStatus {
  clients: 'idle' | 'syncing' | 'synced' | 'error';
  equipment: 'idle' | 'syncing' | 'synced' | 'error';
  staff: 'idle' | 'syncing' | 'synced' | 'error';
  kits: 'idle' | 'syncing' | 'synced' | 'error';
  quotes: 'idle' | 'syncing' | 'synced' | 'error';
  lastSyncTime?: Date;
}

// Cache of confirmed client IDs existing in the Supabase 'clients' table
const KNOWN_SUPABASE_CLIENT_IDS = new Set<string>(['c1', 'c2', 'c_andrea', 'c_metso', 'manual_client', 'publico']);

// ==========================================
// 1. CLIENTES, PLANTAS Y CONTACTOS
// ==========================================
export async function fetchClientsFromSupabase(): Promise<Client[]> {
  try {
    const { data, error } = await supabase
      .from('clients')
      .select('*')
      .order('name', { ascending: true });

    if (error) {
      console.warn('[dataSync] Error fetching clients from Supabase:', error.message);
      return loadFromStorage<Client[]>('mvl_clients', INITIAL_CLIENTS);
    }

    if (data && data.length > 0) {
      data.forEach(row => {
        if (row.id) KNOWN_SUPABASE_CLIENT_IDS.add(String(row.id));
      });
      const mapped: Client[] = data.map(row => ({
        id: row.id,
        name: row.name || row.company_name,
        companyName: row.company_name || row.name,
        rfc: row.rfc || '',
        email: row.email || '',
        phone: row.phone || row.whatsapp || '',
        whatsapp: row.whatsapp || row.phone || '',
        address: row.address || '',
        city: row.city || '',
        giro: row.giro || 'Industrial',
        plants: Array.isArray(row.plants) ? row.plants : [],
        contacts: Array.isArray(row.contacts) ? row.contacts : []
      }));
      saveToStorage('mvl_clients', mapped);
      return mapped;
    }

    // Auto-seed initial clients if Supabase table is empty
    const local = loadFromStorage<Client[]>('mvl_clients', INITIAL_CLIENTS);
    if (local && local.length > 0) {
      for (const c of local) {
        await persistClientToSupabase(c).catch(() => {});
      }
    }
    return local;
  } catch (err) {
    console.warn('[dataSync] Exception syncing clients:', err);
    return loadFromStorage<Client[]>('mvl_clients', INITIAL_CLIENTS);
  }
}

export async function persistClientToSupabase(client: Client): Promise<boolean> {
  try {
    const fullPayload = {
      id: client.id,
      name: client.name,
      company_name: client.companyName || client.name,
      rfc: client.rfc || '',
      email: client.email || '',
      phone: client.phone || client.whatsapp || '',
      whatsapp: client.whatsapp || client.phone || '',
      address: client.address || '',
      city: client.city || '',
      giro: client.giro || client.industryGiro || 'Industrial',
      plants: client.plants || [],
      contacts: client.contacts || []
    };

    const { error } = await supabase
      .from('clients')
      .upsert(fullPayload, { onConflict: 'id' });

    if (!error) {
      if (client.id) KNOWN_SUPABASE_CLIENT_IDS.add(String(client.id));
      return true;
    }

    // Schema-safe fallback if extended columns (whatsapp/address/city/plants/contacts) haven't been added yet
    console.warn('[dataSync] Full clients upsert notice, retrying base columns:', error.message);
    const basePayload = {
      id: client.id,
      name: client.name,
      company_name: client.companyName || client.name,
      rfc: client.rfc || '',
      email: client.email || '',
      phone: client.phone || client.whatsapp || ''
    };
    const { error: baseErr } = await supabase
      .from('clients')
      .upsert(basePayload, { onConflict: 'id' });

    if (baseErr) {
      console.warn('[dataSync] Failed to upsert client to Supabase:', baseErr.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[dataSync] Exception saving client to Supabase:', err);
    return false;
  }
}

// ==========================================
// 2. EQUIPOS REGISTRADOS
// ==========================================
export async function fetchEquipmentFromSupabase(): Promise<Equipment[]> {
  try {
    const { data, error } = await supabase
      .from('equipment')
      .select('*')
      .order('name', { ascending: true });

    if (error) {
      console.warn('[dataSync] Error fetching equipment:', error.message);
      return loadFromStorage<Equipment[]>('mvl_equipment', INITIAL_EQUIPMENT);
    }

    if (data && data.length > 0) {
      const mapped: Equipment[] = data.map(row => ({
        id: row.id,
        clientId: row.client_id || '',
        plantId: row.plant_id || '',
        name: row.name,
        brand: row.brand || '',
        model: row.model || '',
        serialNumber: row.serial_number || '',
        oilType: row.oil_type || '',
        capacity: row.capacity || '',
        filtersRequired: row.filters_required || '',
        status: (row.status as any) || 'active',
        lastMaintenance: row.last_maintenance || '',
        nextMaintenance: row.next_maintenance || '',
        engineHours: Number(row.engine_hours) || 0,
        voltage: row.voltage || row.telemetry?.voltage || '',
        type: row.type || row.telemetry?.type || 'compresor',
        mode: row.mode || 'venta',
        dataPlatePhotoUrl: row.data_plate_photo_url || row.photo_url || row.telemetry?.dataPlatePhotoUrl || undefined,
        manualPdfUrl: row.manual_pdf_url || row.telemetry?.manualPdfUrl || undefined,
        telemetry: row.telemetry || {}
      }));
      saveToStorage('mvl_equipment', mapped);
      return mapped;
    }

    return loadFromStorage<Equipment[]>('mvl_equipment', INITIAL_EQUIPMENT);
  } catch (err) {
    console.warn('[dataSync] Exception syncing equipment:', err);
    return loadFromStorage<Equipment[]>('mvl_equipment', INITIAL_EQUIPMENT);
  }
}

export async function persistEquipmentToSupabase(eq: Equipment): Promise<boolean> {
  try {
    const normalizeClientId = (cid?: string | null): string | null => {
      const clean = (cid || '').trim();
      if (!clean || clean === 'general_catalog' || clean === 'manual_client' || clean === 'publico') return null;
      return clean;
    };

    const buildFull = (clientId: string | null) => ({
      id: eq.id,
      client_id: clientId,
      plant_id: eq.plantId || null,
      name: eq.name,
      brand: eq.brand || '',
      model: eq.model || '',
      serial_number: eq.serialNumber || '',
      oil_type: eq.oilType || 'Sintético S-460',
      capacity: eq.capacity || '',
      filters_required: eq.filtersRequired || 'Kit estándar',
      status: eq.status || 'active',
      last_maintenance: eq.lastMaintenance || null,
      next_maintenance: eq.nextMaintenance || null,
      engine_hours: eq.engineHours || 0,
      voltage: eq.voltage || null,
      type: eq.type || null,
      mode: eq.mode || 'venta',
      data_plate_photo_url: eq.dataPlatePhotoUrl || null,
      manual_pdf_url: eq.manualPdfUrl || null,
      telemetry: eq.telemetry || {}
    });

    const buildBase = (clientId: string | null) => ({
      id: eq.id,
      client_id: clientId,
      plant_id: eq.plantId || null,
      name: eq.name,
      brand: eq.brand || '',
      model: eq.model || '',
      serial_number: eq.serialNumber || '',
      oil_type: eq.oilType || 'Sintético S-460',
      capacity: eq.capacity || '',
      filters_required: eq.filtersRequired || 'Kit estándar',
      status: eq.status || 'active',
      last_maintenance: eq.lastMaintenance || null,
      next_maintenance: eq.nextMaintenance || null,
      engine_hours: eq.engineHours || 0,
      telemetry: {
        ...(eq.telemetry || {}),
        voltage: eq.voltage,
        type: eq.type,
        mode: eq.mode,
        dataPlatePhotoUrl: eq.dataPlatePhotoUrl,
        manualPdfUrl: eq.manualPdfUrl
      }
    });

    let currentClientId = normalizeClientId(eq.clientId);
    for (let attempt = 0; attempt < 2; attempt++) {
      const { error } = await supabase.from('equipment').upsert(buildFull(currentClientId), { onConflict: 'id' });
      if (!error) return true;
      const msg = (error.message || '').toLowerCase();
      if ((error.code === '23503' || msg.includes('foreign key') || msg.includes('client_id')) && currentClientId !== null) {
        currentClientId = null;
        continue;
      }
      console.warn('[dataSync] Equipment full upsert notice, trying base fallback:', error.message);
      const { error: baseErr } = await supabase.from('equipment').upsert(buildBase(currentClientId), { onConflict: 'id' });
      if (!baseErr) return true;
      if ((baseErr.code === '23503' || (baseErr.message || '').toLowerCase().includes('foreign key')) && currentClientId !== null) {
        currentClientId = null;
        continue;
      }
      console.warn('[dataSync] Error saving equipment to Supabase:', baseErr.message);
      return false;
    }
    return false;
  } catch (err) {
    console.warn('[dataSync] Exception saving equipment:', err);
    return false;
  }
}

// ==========================================
// 3. PERSONAL Y ASESORES COMERCIALES (STAFF)
// ==========================================
export async function fetchStaffFromSupabase(): Promise<Staff[]> {
  const deletedIds = getDeletedRecordIds();
  try {
    // Attempt staff table first
    const { data, error } = await supabase
      .from('staff')
      .select('*');

    if (!error && data && data.length > 0) {
      const mapped: Staff[] = data
        .filter(row => {
          if (row.id && deletedIds.has(row.id)) return false;
          if (row.username && (deletedIds.has(row.username.toLowerCase()) || deletedIds.has('user_' + row.username.toLowerCase()))) return false;
          if (row.email && deletedIds.has(row.email.toLowerCase())) return false;
          return true;
        })
        .map(row => ({
          id: row.id,
          name: row.name,
          username: row.username || (row.email ? row.email.split('@')[0] : '') || row.name.toLowerCase().replace(/[^a-z0-9]/g, '_'),
          password: row.password || 'Chevropar#1970',
          role: row.role as any,
          customJobTitle: row.custom_job_title || row.role_description || '',
          phone: row.phone || row.whatsapp || '',
          whatsapp: row.whatsapp || row.phone || '',
          email: row.email || '',
          active: row.active !== false,
          createdAt: row.created_at || row.createdAt
        }));
      saveToStorage('mvl_staff', mapped);
      return mapped;
    }

    // Fallback or augment with user_accounts
    const { data: userData, error: userError } = await supabase
      .from('user_accounts')
      .select('*');

    if (!userError && userData && userData.length > 0) {
      const fromUsers: Staff[] = userData
        .filter(u => {
          if (u.id && deletedIds.has(u.id)) return false;
          if (u.username && (deletedIds.has(u.username.toLowerCase()) || deletedIds.has('user_' + u.username.toLowerCase()))) return false;
          if (u.email && deletedIds.has(u.email.toLowerCase())) return false;
          return true;
        })
        .map(u => ({
          id: u.id || `st_${u.username}`,
          name: u.name,
          username: u.username || '',
          password: u.password || 'Chevropar#1970',
          role: u.role as any,
          customJobTitle: u.custom_job_title || '',
          phone: u.phone || u.whatsapp || '',
          whatsapp: u.whatsapp || u.phone || '',
          email: u.email || '',
          active: u.active !== false,
          createdAt: u.created_at || u.createdAt
        }));
      saveToStorage('mvl_staff', fromUsers);
      return fromUsers;
    }

    return loadFromStorage<Staff[]>('mvl_staff', INITIAL_STAFF);
  } catch (err) {
    console.warn('[dataSync] Exception syncing staff:', err);
    return loadFromStorage<Staff[]>('mvl_staff', INITIAL_STAFF);
  }
}

/**
 * Permanently delete a staff member from Cloud (Supabase staff and user_accounts)
 * and from all local persistence caches and memory.
 */
export async function deleteStaffRecord(
  staffMember: Staff | { id: string; username?: string; email?: string; name?: string }
): Promise<boolean> {
  try {
    const id = staffMember.id;
    const username = staffMember.username || (staffMember.name ? staffMember.name.toLowerCase().replace(/[^a-z0-9]/g, '_') : '');
    const email = staffMember.email || '';

    // 1. Mark in tombstone set (by ID, username, and email)
    if (id) markRecordAsDeleted(id);
    if (username) {
      markRecordAsDeleted(username.toLowerCase());
      markRecordAsDeleted('user_' + username.toLowerCase());
    }
    if (email) {
      markRecordAsDeleted(email.toLowerCase());
    }

    // 2. Remove from local storage 'mvl_staff'
    const currentStaff = loadFromStorage<Staff[]>('mvl_staff', []);
    const updatedStaff = currentStaff.filter(s => {
      if (id && s.id === id) return false;
      if (username && s.username?.toLowerCase() === username.toLowerCase()) return false;
      if (email && s.email?.toLowerCase() === email.toLowerCase()) return false;
      return true;
    });
    saveToStorage('mvl_staff', updatedStaff);

    // 3. Delete from user_accounts in authService (removes from local storage and Supabase)
    await deleteUserAccount({ id, username, email });

    // 4. Delete from Supabase 'staff' table by id and username
    try {
      if (id) {
        await supabase.from('staff').delete().eq('id', id);
      }
      if (username) {
        await supabase.from('staff').delete().eq('username', username);
      }
    } catch (e) {
      console.warn('Supabase staff table delete warning:', e);
    }

    // 5. Delete from Supabase 'user_accounts' table explicitly by id, username, and email
    try {
      if (id) {
        await supabase.from('user_accounts').delete().eq('id', id);
      }
      if (username) {
        await supabase.from('user_accounts').delete().eq('username', username);
      }
      if (email) {
        await supabase.from('user_accounts').delete().eq('email', email);
      }
    } catch (e) {
      console.warn('Supabase user_accounts table delete warning:', e);
    }

    return true;
  } catch (err) {
    console.warn('[dataSync] Exception deleting staff record:', err);
    return false;
  }
}

export async function persistStaffToSupabase(s: Staff): Promise<boolean> {
  try {
    const username = (s.username || (s.email ? s.email.split('@')[0] : '') || s.name.toLowerCase().replace(/[^a-z0-9]/g, '_')).slice(0, 30);
    const fullStaffPayload = {
      id: s.id,
      name: s.name,
      username,
      role: s.role,
      custom_job_title: s.customJobTitle || null,
      phone: s.phone || s.whatsapp || '',
      whatsapp: s.whatsapp || s.phone || '',
      email: s.email || '',
      active: s.active !== false,
      status: s.active !== false ? 'active' : 'inactive'
    };

    const { error: staffErr } = await supabase.from('staff').upsert(fullStaffPayload, { onConflict: 'id' });
    if (staffErr) {
      // Schema-safe fallback if staff only has base columns (id, name, role, phone, email, status)
      await supabase.from('staff').upsert(
        {
          id: s.id,
          name: s.name,
          role: s.role,
          phone: s.phone || s.whatsapp || '',
          email: s.email || '',
          status: s.active !== false ? 'active' : 'inactive'
        },
        { onConflict: 'id' }
      );
    }

    // Also keep user_accounts in sync
    const { error: uaErr } = await supabase.from('user_accounts').upsert(
      {
        id: s.id,
        name: s.name,
        username,
        email: s.email || `${username}@mvl.com`,
        password: s.password || 'Chevropar#1970',
        role: s.role,
        custom_job_title: s.customJobTitle || null,
        phone: s.phone || s.whatsapp || '',
        whatsapp: s.whatsapp || s.phone || '',
        active: s.active !== false
      },
      { onConflict: 'id' }
    );

    if (uaErr) {
      console.warn('[dataSync] user_accounts upsert notice:', uaErr.message);
    }
    return true;
  } catch (err) {
    console.warn('[dataSync] Exception persisting staff:', err);
    return false;
  }
}

// ==========================================
// 4. KITS Y CATÁLOGO DE REFACCIONES
// ==========================================
export async function fetchCustomerKitsFromSupabase(): Promise<CustomerKitItem[]> {
  try {
    const { data, error } = await supabase
      .from('customer_kits')
      .select('*')
      .order('client_name', { ascending: true });

    if (error) {
      console.warn('[dataSync] Error fetching customer_kits:', error.message);
      return loadFromStorage<CustomerKitItem[]>('mvl_customer_kits', INITIAL_CUSTOMER_KITS);
    }

    if (data && data.length > 0) {
      const mapped: CustomerKitItem[] = data.map(row => ({
        id: row.id,
        clientId: row.client_id || '',
        clientName: row.client_name || '',
        plantName: row.plant_name || '',
        equipmentModel: row.equipment_model || '',
        serialNumber: row.serial_number || '',
        brand: row.brand || '',
        description: row.description || '',
        partNumber: row.part_number || '',
        price: Number(row.price) || 0,
        currency: (row.currency as any) || 'MXN',
        unit: row.unit || 'pza',
        leadTime: row.lead_time || 'Inmediata',
        inStock: row.in_stock !== false,
        stockQty: Number(row.stock_qty) || 0,
        kitCategory: row.kit_category || 'preventivo_2k',
        isActive: row.is_active !== false
      }));
      saveToStorage('mvl_customer_kits', mapped);
      return mapped;
    }

    return loadFromStorage<CustomerKitItem[]>('mvl_customer_kits', INITIAL_CUSTOMER_KITS);
  } catch (err) {
    console.warn('[dataSync] Exception syncing customer kits:', err);
    return loadFromStorage<CustomerKitItem[]>('mvl_customer_kits', INITIAL_CUSTOMER_KITS);
  }
}

// ==========================================
// 4B. FIRMAS CORPORATIVAS POR USUARIO (LOCAL + SUPABASE)
// ==========================================
export interface CorporateSignatureRecord {
  name: string;
  department: string;
  branch: string;
  address: string;
  mobile: string;
  email: string;
  phone: string;
  web: string;
  facebook: string;
}

export function getUserSignatureStorageKey(usernameKey: string): string {
  const clean = (usernameKey || 'default_user').toLowerCase().trim();
  return `mvl_corporate_signature_${clean}`;
}

export function getDefaultCorporateSignature(
  user?: {
    name?: string;
    email?: string;
    phone?: string;
    whatsapp?: string;
    customJobTitle?: string;
    role?: string;
  } | null
): CorporateSignatureRecord {
  const rawPhone = (user?.whatsapp || user?.phone || '').trim();
  const formattedMobile = rawPhone
    ? (rawPhone.toLowerCase().startsWith('cel') ? rawPhone : `cel. ${rawPhone}`)
    : '';
  const defaultDept =
    user?.customJobTitle?.trim() ||
    (user?.role === 'coordinator'
      ? 'Departamento ventas'
      : user?.role === 'admin'
      ? 'Dirección General'
      : 'Departamento de ingeniería / ventas');

  return {
    name: user?.name?.trim() || 'Asesor Comercial MVL',
    department: defaultDept,
    branch: 'Sucursal León, Gto',
    address: 'Calle Jose Perez Marañon 118 col. San Jose del Consuelo II CP 37217',
    mobile: formattedMobile,
    email: user?.email?.trim() || '',
    phone: '',
    web: 'www.mvl.solutions',
    facebook: '@MVLCONTROL'
  };
}

export function loadLocalUserSignature(
  usernameKey: string,
  user?: {
    name?: string;
    email?: string;
    phone?: string;
    whatsapp?: string;
    customJobTitle?: string;
    role?: string;
  } | null
): CorporateSignatureRecord {
  const fallback = getDefaultCorporateSignature(user);
  const stored = loadFromStorage<CorporateSignatureRecord | null>(
    getUserSignatureStorageKey(usernameKey),
    null
  );

  if (!stored || typeof stored !== 'object' || !stored.name) {
    return fallback;
  }

  // Auto-heal polluted cache where another user inherited the old hardcoded Leonardo Torres default
  const userNameLower = (user?.name || '').toLowerCase();
  const userEmailLower = (user?.email || '').toLowerCase();
  const isActuallyLeonardo =
    userNameLower.includes('leonardo') || userEmailLower.includes('ltorres');

  if (
    !isActuallyLeonardo &&
    (stored.email || '').toLowerCase().trim() === 'ltorres.mvl@gmail.com' &&
    (stored.name || '').toLowerCase().includes('leonardo')
  ) {
    return fallback;
  }

  return {
    name: stored.name || fallback.name,
    department: stored.department ?? fallback.department,
    branch: stored.branch ?? fallback.branch,
    address: stored.address ?? fallback.address,
    mobile: stored.mobile ?? fallback.mobile,
    email: stored.email ?? fallback.email,
    phone: stored.phone ?? fallback.phone,
    web: stored.web || fallback.web,
    facebook: stored.facebook || fallback.facebook
  };
}

export function saveLocalUserSignature(
  usernameKey: string,
  sig: CorporateSignatureRecord
): void {
  saveToStorage(getUserSignatureStorageKey(usernameKey), sig);
}

export async function fetchUserSignatureFromSupabase(
  usernameKey: string
): Promise<CorporateSignatureRecord | null> {
  const cleanKey = (usernameKey || '').toLowerCase().trim();
  if (!cleanKey || cleanKey === 'default_user') return null;

  try {
    const { data, error } = await supabase
      .from('user_signatures')
      .select('*')
      .eq('username', cleanKey)
      .maybeSingle();

    if (error || !data) {
      return null;
    }

    const mapped: CorporateSignatureRecord = {
      name: data.name || '',
      department: data.department || '',
      branch: data.branch || 'Sucursal León, Gto',
      address: data.address || 'Calle Jose Perez Marañon 118 col. San Jose del Consuelo II CP 37217',
      mobile: data.mobile || '',
      email: data.email || '',
      phone: data.phone || '',
      web: data.web || 'www.mvl.solutions',
      facebook: data.facebook || '@MVLCONTROL'
    };

    if (mapped.name) {
      saveLocalUserSignature(cleanKey, mapped);
      return mapped;
    }
    return null;
  } catch (err) {
    console.warn('[dataSync] Exception fetching user signature:', err);
    return null;
  }
}

export async function persistUserSignatureToSupabase(
  usernameKey: string,
  sig: CorporateSignatureRecord
): Promise<boolean> {
  const cleanKey = (usernameKey || 'default_user').toLowerCase().trim();
  saveLocalUserSignature(cleanKey, sig);

  if (cleanKey === 'default_user') return true;

  try {
    const { error } = await supabase
      .from('user_signatures')
      .upsert(
        {
          username: cleanKey,
          name: sig.name || '',
          department: sig.department || '',
          branch: sig.branch || '',
          address: sig.address || '',
          mobile: sig.mobile || '',
          email: sig.email || '',
          phone: sig.phone || '',
          web: sig.web || 'www.mvl.solutions',
          facebook: sig.facebook || '@MVLCONTROL',
          updated_at: new Date().toISOString()
        },
        { onConflict: 'username' }
      );

    if (error) {
      console.warn('[dataSync] Failed to upsert user signature to Supabase:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[dataSync] Exception persisting user signature:', err);
    return false;
  }
}

// ==========================================
// 5. COTIZACIONES Y FORMATOS
// ==========================================
function unpackCorporateSignatureAndMeta(rawSig: any): {
  signature?: any;
  meta?: {
    discountType?: 'percent' | 'amount';
    discountRequested?: number;
    discountAmount?: number;
    clientAddress?: string;
    clientPhone?: string;
    whatsapp?: string;
    authorizedAt?: string;
    authorizedBy?: string;
    createdByUsername?: string;
    createdById?: string;
  };
} {
  if (!rawSig || typeof rawSig !== 'object') return {};
  const { _quoteMeta, ...rest } = rawSig;
  const hasSigFields = Object.keys(rest).length > 0 && Boolean(rest.name || rest.email || rest.department);
  return {
    signature: hasSigFields ? rest : undefined,
    meta: _quoteMeta && typeof _quoteMeta === 'object' ? _quoteMeta : undefined
  };
}

function packCorporateSignatureWithMeta(q: Quote): any {
  const meta: Record<string, any> = {};
  if (q.discountType) meta.discountType = q.discountType;
  if (typeof q.discountRequested === 'number' && q.discountRequested > 0) meta.discountRequested = q.discountRequested;
  if (typeof q.discountAmount === 'number' && q.discountAmount > 0) meta.discountAmount = q.discountAmount;
  if (q.clientAddress || q.plantAddress) meta.clientAddress = q.clientAddress || q.plantAddress;
  if (q.clientPhone) meta.clientPhone = q.clientPhone;
  if (q.whatsapp || q.clientWhatsapp) meta.whatsapp = q.whatsapp || q.clientWhatsapp;
  if (q.authorizedAt) meta.authorizedAt = q.authorizedAt;
  if (q.authorizedBy) meta.authorizedBy = q.authorizedBy;
  if (q.createdByUsername) meta.createdByUsername = q.createdByUsername;
  if (q.createdById) meta.createdById = q.createdById;

  const hasMeta = Object.keys(meta).length > 0;
  if (!q.corporateSignature && !hasMeta) return null;
  return {
    ...(q.corporateSignature || {}),
    ...(hasMeta ? { _quoteMeta: meta } : {})
  };
}

export function extractSafeQuoteItems(rawTable: any, rawItemsFallback?: any): QuoteItem[] {
  let itemsList: any = rawTable;
  if (typeof itemsList === 'string') {
    try {
      itemsList = JSON.parse(itemsList);
    } catch {
      itemsList = null;
    }
  }
  if (!Array.isArray(itemsList) || itemsList.length === 0) {
    if (typeof rawItemsFallback === 'string') {
      try {
        itemsList = JSON.parse(rawItemsFallback);
      } catch {
        itemsList = null;
      }
    } else if (Array.isArray(rawItemsFallback)) {
      itemsList = rawItemsFallback;
    }
  }
  if (!Array.isArray(itemsList)) return [];
  return itemsList.map((it, idx) => {
    const qty = Number(it?.quantity) > 0 ? Number(it.quantity) : 1;
    const price = Number(it?.catalogPrice) || 0;
    const total = Number(it?.total) || Number((qty * price).toFixed(2));
    return {
      partida: Number(it?.partida) || idx + 1,
      description: (it?.description || '').trim() || (it?.partNumber || '').trim() || `Partida ${idx + 1}`,
      brand: (it?.brand || '').trim(),
      quantity: qty,
      unit: (it?.unit || '').trim() || 'pza',
      partNumber: (it?.partNumber || '').trim(),
      catalogPrice: price,
      total,
      deliveryTime: (it?.deliveryTime || '').trim() || 'Inmediata'
    };
  });
}

export async function fetchQuotesFromSupabase(): Promise<Quote[]> {
  try {
    const deletedIds = getDeletedRecordIds();
    const { data, error } = await supabase
      .from('quotes')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('[dataSync] Error fetching quotes:', error.message);
      return loadFromStorage<Quote[]>('mvl_quotes', []).filter(
        q => !deletedIds.has(q.id) && (!q.folNum || (!deletedIds.has(q.folNum) && !deletedIds.has('fol_' + q.folNum)))
      );
    }

    if (data && data.length > 0) {
      const activeRows = data.filter(
        row => !deletedIds.has(row.id) && (!row.fol_num || (!deletedIds.has(row.fol_num) && !deletedIds.has('fol_' + row.fol_num)))
      );
      const mapped: Quote[] = activeRows.map(row => {
        const parsedItems = extractSafeQuoteItems(row.items_table, row.items);
        const { signature, meta } = unpackCorporateSignatureAndMeta(row.corporate_signature);
        const resolvedAddress = row.plant_address || meta?.clientAddress || '';
        const resolvedWhatsapp = row.whatsapp || meta?.whatsapp || '';
        return {
          id: row.id,
          folNum: row.fol_num || row.id,
          clientId: row.client_id || '',
          clientName: row.client_name || '',
          clientRfc: row.client_rfc || '',
          clientAddress: resolvedAddress,
          date: row.quote_date || row.date || new Date().toISOString().split('T')[0],
          validUntil: row.valid_until || '',
          concept: row.concept || 'Cotización de Servicio y Refacciones',
          subtotal: Number(row.subtotal) || 0,
          tax: Number(row.tax ?? row.vat) || 0,
          total: Number(row.total) || 0,
          currency: (row.currency as any) || 'MXN',
          discountType: meta?.discountType,
          discountRequested: meta?.discountRequested ?? (row.discount_requested ? Number(row.discount_requested) : undefined),
          discountAmount: meta?.discountAmount,
          status: (row.status as any) || 'pendiente_revision',
          authorizedAt: row.authorized_at || meta?.authorizedAt || undefined,
          authorizedBy: row.authorized_by || meta?.authorizedBy || undefined,
          itemsTable: parsedItems,
          items: parsedItems,
          agentName: row.agent_name || '',
          createdByUsername: meta?.createdByUsername || undefined,
          createdById: meta?.createdById || undefined,
          plantName: row.plant_name || '',
          plantAddress: resolvedAddress,
          contactName: row.contact_name || '',
          contactRole: row.contact_role || '',
          contactEmail: row.contact_email || '',
          clientEmail: row.contact_email || '',
          clientPhone: meta?.clientPhone || resolvedWhatsapp,
          whatsapp: resolvedWhatsapp,
          issuerPartnerId: row.issuer_partner_id || 'partner_1',
          issuerPartnerBusinessName: row.issuer_partner_business_name || '',
          issuerPartnerName: row.issuer_partner_name || '',
          issuerPartnerRfc: row.issuer_partner_rfc || '',
          issuerPartnerAddress: row.issuer_partner_address || '',
          issuerPartnerPhone: row.issuer_partner_phone || '',
          deliveryLeadTime: row.delivery_lead_time || '',
          commercialConditions: row.commercial_conditions || undefined,
          scopeNotes: row.scope_notes || undefined,
          corporateSignature: signature,
          equipmentDetails: row.equipment_details && typeof row.equipment_details === 'object' && Object.keys(row.equipment_details).length > 0
            ? row.equipment_details
            : undefined,
          quoteCategory: row.quote_category || 'standard'
        } as Quote;
      });
      return mapped;
    }

    return loadFromStorage<Quote[]>('mvl_quotes', []).filter(
      q => !deletedIds.has(q.id) && (!q.folNum || (!deletedIds.has(q.folNum) && !deletedIds.has('fol_' + q.folNum)))
    );
  } catch (err) {
    console.warn('[dataSync] Exception syncing quotes:', err);
    const deletedIds = getDeletedRecordIds();
    return loadFromStorage<Quote[]>('mvl_quotes', []).filter(
      q => !deletedIds.has(q.id) && (!q.folNum || (!deletedIds.has(q.folNum) && !deletedIds.has('fol_' + q.folNum)))
    );
  }
}

export async function fetchQuotesIIFromSupabase(): Promise<Quote[]> {
  try {
    const deletedIds = getDeletedRecordIds();
    const { data, error } = await supabase
      .from('quotes_ii')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('[dataSync] Error fetching quotes_ii:', error.message);
      return loadFromStorage<Quote[]>('mvl_quotes_ii', []).filter(
        q => !deletedIds.has(q.id) && (!q.folNum || (!deletedIds.has(q.folNum) && !deletedIds.has('fol_' + q.folNum)))
      );
    }

    if (data && data.length > 0) {
      const activeRows = data.filter(
        row => !deletedIds.has(row.id) && (!row.fol_num || (!deletedIds.has(row.fol_num) && !deletedIds.has('fol_' + row.fol_num)))
      );
      return activeRows.map(row => {
        const parsedItems = extractSafeQuoteItems(row.items_table, (row as any).items);
        const { signature, meta } = unpackCorporateSignatureAndMeta(row.corporate_signature);
        const resolvedAddress = row.plant_address || meta?.clientAddress || '';
        const resolvedWhatsapp = row.whatsapp || meta?.whatsapp || '';
        return {
          id: row.id,
          folNum: row.fol_num || row.id,
          clientId: row.client_id || '',
          clientName: row.client_name || '',
          clientRfc: row.client_rfc || '',
          clientAddress: resolvedAddress,
          plantAddress: resolvedAddress,
          date: row.date || new Date().toISOString().split('T')[0],
          validUntil: row.valid_until || '',
          concept: row.concept || '',
          subtotal: Number(row.subtotal) || 0,
          tax: Number(row.tax) || 0,
          total: Number(row.total) || 0,
          currency: (row.currency as any) || 'MXN',
          discountType: meta?.discountType,
          discountRequested: meta?.discountRequested,
          discountAmount: meta?.discountAmount,
          status: (row.status as any) || 'pendiente_revision',
          authorizedAt: row.authorized_at || meta?.authorizedAt || undefined,
          authorizedBy: row.authorized_by || meta?.authorizedBy || undefined,
          itemsTable: parsedItems,
          items: parsedItems,
          agentName: row.agent_name || '',
          createdByUsername: meta?.createdByUsername || undefined,
          createdById: meta?.createdById || undefined,
          plantName: row.plant_name || '',
          contactName: row.contact_name || '',
          contactEmail: row.contact_email || '',
          clientEmail: row.contact_email || '',
          clientPhone: meta?.clientPhone || resolvedWhatsapp,
          whatsapp: resolvedWhatsapp,
          issuerPartnerId: row.issuer_partner_id || 'partner_1',
          issuerPartnerBusinessName: row.issuer_partner_business_name || '',
          issuerPartnerName: row.issuer_partner_name || '',
          issuerPartnerRfc: row.issuer_partner_rfc || '',
          issuerPartnerAddress: row.issuer_partner_address || '',
          issuerPartnerPhone: row.issuer_partner_phone || '',
          deliveryLeadTime: row.delivery_lead_time || '',
          commercialConditions: row.commercial_conditions || undefined,
          scopeNotes: row.scope_notes || undefined,
          corporateSignature: signature,
          equipmentDetails: row.equipment_details && typeof row.equipment_details === 'object' && Object.keys(row.equipment_details).length > 0
            ? row.equipment_details
            : undefined,
          quoteCategory: row.quote_category || 'personalizado'
        } as Quote;
      });
    }

    return loadFromStorage<Quote[]>('mvl_quotes_ii', []).filter(
      q => !deletedIds.has(q.id) && (!q.folNum || (!deletedIds.has(q.folNum) && !deletedIds.has('fol_' + q.folNum)))
    );
  } catch (err) {
    console.warn('[dataSync] Exception syncing quotes_ii:', err);
    const deletedIds = getDeletedRecordIds();
    return loadFromStorage<Quote[]>('mvl_quotes_ii', []).filter(
      q => !deletedIds.has(q.id) && (!q.folNum || (!deletedIds.has(q.folNum) && !deletedIds.has('fol_' + q.folNum)))
    );
  }
}

export async function syncQuoteUpdateEverywhere(updatedQuote: Quote): Promise<boolean> {
  const isQuoteII = updatedQuote.id.startsWith('q_ii_');
  const upsertListInStorage = (key: string, insertIfMissing: boolean) => {
    const list = loadFromStorage<Quote[]>(key, []);
    const exists = list.some(item => item.id === updatedQuote.id);
    if (exists) {
      saveToStorage(
        key,
        list.map(item => (item.id === updatedQuote.id ? updatedQuote : item))
      );
    } else if (insertIfMissing) {
      saveToStorage(key, [updatedQuote, ...list]);
    }
  };

  upsertListInStorage('mvl_quotes', !isQuoteII);
  upsertListInStorage('mvl_quotes_ii', isQuoteII);

  if (isQuoteII) {
    const okII = await persistQuoteIIToSupabase(updatedQuote);
    // Only update quotes table if this ID already exists there (avoid creating duplicate rows)
    try {
      const { data: existingInQ1 } = await supabase
        .from('quotes')
        .select('id')
        .eq('id', updatedQuote.id)
        .maybeSingle();
      if (existingInQ1) {
        await persistQuoteToSupabase(updatedQuote);
      }
    } catch {
      // ignore mirror check errors
    }
    return okII;
  }
  return persistQuoteToSupabase(updatedQuote);
}

export async function deleteQuotesFromSupabase(
  quotesToDelete: { id: string; folNum?: string }[]
): Promise<{ success: boolean; deletedCount: number; error?: string }> {
  if (!quotesToDelete || quotesToDelete.length === 0) {
    return { success: true, deletedCount: 0 };
  }

  const ids = Array.from(new Set(quotesToDelete.map(q => q.id).filter(Boolean)));
  const folNums = Array.from(new Set(quotesToDelete.map(q => q.folNum).filter(Boolean) as string[]));

  try {
    // 1. Delete from Supabase quotes_ii table
    if (ids.length > 0) {
      const { error: errIIById } = await supabase.from('quotes_ii').delete().in('id', ids);
      if (errIIById) {
        console.warn('[dataSync] Warning deleting from quotes_ii by id:', errIIById.message);
      }
    }
    if (folNums.length > 0) {
      const { error: errIIByFol } = await supabase.from('quotes_ii').delete().in('fol_num', folNums);
      if (errIIByFol) {
        console.warn('[dataSync] Warning deleting from quotes_ii by fol_num:', errIIByFol.message);
      }
    }

    // 2. Delete from Supabase quotes table
    if (ids.length > 0) {
      const { error: errQById } = await supabase.from('quotes').delete().in('id', ids);
      if (errQById) {
        console.warn('[dataSync] Warning deleting from quotes by id:', errQById.message);
      }
    }
    if (folNums.length > 0) {
      const { error: errQByFol } = await supabase.from('quotes').delete().in('fol_num', folNums);
      if (errQByFol) {
        console.warn('[dataSync] Warning deleting from quotes by fol_num:', errQByFol.message);
      }
    }

    // 2b. Delete associated notifications from Supabase
    if (folNums.length > 0) {
      await supabase.from('notifications').delete().in('quote_fol_num', folNums);
    }

    // 3. Clean up localStorage for both tables
    const filterOutQuotes = (list: Quote[]) =>
      list.filter(q => !ids.includes(q.id) && (!q.folNum || !folNums.includes(q.folNum)));

    const currentQ1 = loadFromStorage<Quote[]>('mvl_quotes', []);
    saveToStorage('mvl_quotes', filterOutQuotes(currentQ1));

    const currentQ2 = loadFromStorage<Quote[]>('mvl_quotes_ii', []);
    saveToStorage('mvl_quotes_ii', filterOutQuotes(currentQ2));

    // Register deleted IDs and folios to prevent reviving from cache or other tabs
    ids.forEach(id => markRecordAsDeleted(id));
    folNums.forEach(f => {
      markRecordAsDeleted(f);
      markRecordAsDeleted('fol_' + f);
    });

    // 4. Notify all listening components and open tabs
    window.dispatchEvent(
      new CustomEvent('mvl:quotes-updated', {
        detail: { deletedQuoteIds: ids, deletedFolios: folNums }
      })
    );

    // 5. Broadcast to real-time sync channel
    try {
      const { broadcastQuoteSyncEvent } = await import('./notificationStore');
      await broadcastQuoteSyncEvent({ deletedQuoteIds: ids, deletedFolios: folNums });
    } catch {
      // ignore
    }

    return { success: true, deletedCount: ids.length };
  } catch (err: any) {
    console.error('[dataSync] Exception deleting quotes from Supabase:', err);
    return {
      success: false,
      deletedCount: 0,
      error: err?.message || 'Error desconocido al eliminar cotizaciones'
    };
  }
}


export function getNextUniqueQuoteFolio(
  existingQuotes: Quote[],
  prefix = `COT-${new Date().getFullYear()}-`,
  minStart = 101,
  padDigits = 4
): string {
  const escapedPrefix = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`^${escapedPrefix}(\\d+)`, 'i');
  let maxNum = minStart - 1;

  // Also scan both local storage lists so we never collide across Quote I and Quote II
  const combined: Quote[] = [
    ...existingQuotes,
    ...loadFromStorage<Quote[]>('mvl_quotes', []),
    ...loadFromStorage<Quote[]>('mvl_quotes_ii', [])
  ];

  combined.forEach(q => {
    const fol = (q?.folNum || '').trim();
    const m = fol.match(regex);
    if (m && m[1]) {
      const n = parseInt(m[1], 10);
      if (!Number.isNaN(n) && n > maxNum) {
        maxNum = n;
      }
    }
  });

  // Also scan deleted folio tombstones so we never regenerate a previously deleted folio
  getDeletedRecordIds().forEach(rawKey => {
    const clean = String(rawKey || '').replace(/^fol_/i, '').trim();
    const m = clean.match(regex);
    if (m && m[1]) {
      const n = parseInt(m[1], 10);
      if (!Number.isNaN(n) && n > maxNum) {
        maxNum = n;
      }
    }
  });

  const next = maxNum + 1;
  return `${prefix}${String(next).padStart(padDigits, '0')}`;
}

export function formatSafeIsoDate(val: any, defaultDaysOffset = 30, baseDateStr?: string): string {
  const getBaseDate = (): Date => {
    if (baseDateStr) {
      const d = new Date(baseDateStr);
      if (!Number.isNaN(d.getTime())) return d;
    }
    return new Date();
  };

  if (!val) {
    const base = getBaseDate();
    base.setDate(base.getDate() + defaultDaysOffset);
    return base.toISOString().split('T')[0];
  }

  const str = String(val).trim();
  if (!str) {
    const base = getBaseDate();
    base.setDate(base.getDate() + defaultDaysOffset);
    return base.toISOString().split('T')[0];
  }

  // Check if already YYYY-MM-DD
  const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  // Check DD/MM/YYYY or DD-MM-YYYY
  const ddmmyyyy = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (ddmmyyyy) {
    const day = ddmmyyyy[1].padStart(2, '0');
    const month = ddmmyyyy[2].padStart(2, '0');
    const year = ddmmyyyy[3];
    return `${year}-${month}-${day}`;
  }

  // Check phrases like "30 días", "15 días", "30 dias", "30", "15"
  const daysMatch = str.match(/(\d+)\s*(?:d[ií]as?)?/i);
  if (daysMatch && daysMatch[1]) {
    const parsedDays = parseInt(daysMatch[1], 10);
    if (!Number.isNaN(parsedDays) && parsedDays > 0 && parsedDays < 3650) {
      const base = getBaseDate();
      base.setDate(base.getDate() + parsedDays);
      return base.toISOString().split('T')[0];
    }
  }

  // Try standard JS Date parsing
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().split('T')[0];
  }

  // Fallback: base + defaultDaysOffset
  const base = getBaseDate();
  base.setDate(base.getDate() + defaultDaysOffset);
  return base.toISOString().split('T')[0];
}

function computeDefaultValidUntil(dateStr?: string): string {
  return formatSafeIsoDate(undefined, 30, dateStr);
}

function sanitizeQuoteClientId(clientId?: string | null): string | null {
  const clean = (clientId || '').trim();
  if (!clean) return null;
  const lower = clean.toLowerCase();
  if (
    lower === 'manual_client' ||
    lower === 'publico' ||
    lower === 'public' ||
    lower === 'general' ||
    lower === 'general_catalog' ||
    lower === 'client_mostrador' ||
    lower.startsWith('client_manual') ||
    lower.startsWith('manual_')
  ) {
    return null;
  }
  return clean;
}

async function resolveSafeQuoteClientId(clientId?: string | null): Promise<string | null> {
  const sanitized = sanitizeQuoteClientId(clientId);
  if (!sanitized) return null;

  if (KNOWN_SUPABASE_CLIENT_IDS.has(sanitized)) {
    return sanitized;
  }

  // Check local clients list and persist if missing in Supabase
  try {
    const localClients = loadFromStorage<Client[]>('mvl_clients', []);
    const matchingClient = localClients.find(c => c.id === sanitized);
    if (matchingClient) {
      const persisted = await persistClientToSupabase(matchingClient).catch(() => false);
      if (persisted) {
        KNOWN_SUPABASE_CLIENT_IDS.add(sanitized);
        return sanitized;
      }
    }

    // Verify existence directly in Supabase clients table
    const { data } = await supabase.from('clients').select('id').eq('id', sanitized).maybeSingle();
    if (data?.id) {
      KNOWN_SUPABASE_CLIENT_IDS.add(data.id);
      return data.id;
    }
  } catch {
    // On any error checking, safely default to null to avoid FK error
  }

  // Not confirmed in Supabase clients table -> use null for quotes table
  return null;
}

function makeUniqueFolioFallback(folNum: string): string {
  const suffix = Date.now().toString().slice(-3);
  return `${(folNum || 'COT').trim()}-${suffix}`;
}

export async function persistQuoteToSupabase(q: Quote): Promise<boolean> {
  try {
    const itemsList = extractSafeQuoteItems(q.itemsTable, (q as any).items);
    const safeDate = formatSafeIsoDate(q.date, 0);
    const safeValidUntil = formatSafeIsoDate(q.validUntil, 30, safeDate);
    const safeClientId = await resolveSafeQuoteClientId(q.clientId);

    let currentClientId = safeClientId;
    let currentIssuerPartnerId: string | null = q.issuerPartnerId || 'partner_mvl';
    let currentFolNum = q.folNum || `COT-${Date.now().toString().slice(-6)}`;
    let useDateCol = false;
    unmarkRecordsAsDeleted([q.id, currentFolNum, 'fol_' + currentFolNum]);

    const buildFullPayload = (opts: { clientId: string | null; folNum: string; issuerPartnerId: string | null; useDateCol?: boolean }) => {
      const payload: Record<string, any> = {
        id: q.id,
        fol_num: opts.folNum,
        client_id: opts.clientId,
        client_name: q.clientName || 'Cliente Industrial',
        client_rfc: q.clientRfc || null,
        plant_name: q.plantName || null,
        plant_address: q.plantAddress || q.clientAddress || null,
        contact_name: q.contactName || null,
        contact_role: q.contactRole || null,
        contact_email: q.contactEmail || q.clientEmail || null,
        whatsapp: q.whatsapp || null,
        valid_until: safeValidUntil,
        concept: (q.concept || '').trim() || 'Cotización de Servicio y Refacciones',
        items: itemsList,
        items_table: itemsList,
        subtotal: Number(q.subtotal) || 0,
        vat: Number(q.tax) || 0,
        tax: Number(q.tax) || 0,
        total: Number(q.total) || 0,
        currency: q.currency || 'MXN',
        discount_requested: typeof q.discountRequested === 'number' && q.discountRequested > 0 ? q.discountRequested : null,
        status: q.status || 'pendiente_revision',
        quote_category: q.quoteCategory || 'standard',
        agent_name: q.agentName || null,
        delivery_lead_time: q.deliveryLeadTime || null,
        commercial_conditions: q.commercialConditions || null,
        scope_notes: q.scopeNotes || null,
        issuer_partner_id: opts.issuerPartnerId,
        issuer_partner_name: q.issuerPartnerName || null,
        issuer_partner_rfc: q.issuerPartnerRfc || null,
        issuer_partner_business_name: q.issuerPartnerBusinessName || null,
        issuer_partner_address: q.issuerPartnerAddress || null,
        issuer_partner_phone: q.issuerPartnerPhone || null,
        corporate_signature: packCorporateSignatureWithMeta(q),
        equipment_details: q.equipmentDetails || null
      };
      if (opts.useDateCol) {
        payload.date = safeDate;
      } else {
        payload.quote_date = safeDate;
      }
      return payload;
    };

    for (let attempt = 0; attempt < 5; attempt++) {
      const payload = buildFullPayload({
        clientId: currentClientId,
        folNum: currentFolNum,
        issuerPartnerId: currentIssuerPartnerId,
        useDateCol
      });
      const { error } = await supabase.from('quotes').upsert(payload, { onConflict: 'id' });
      if (!error) return true;

      const msg = (error.message || '').toLowerCase();

      if ((error.code === '23503' || msg.includes('foreign key')) && (msg.includes('client') || currentClientId !== null)) {
        currentClientId = null;
        continue;
      }
      if ((error.code === '23503' || msg.includes('foreign key')) && (msg.includes('issuer') || currentIssuerPartnerId !== null)) {
        currentIssuerPartnerId = null;
        continue;
      }
      if (error.code === '23505' || msg.includes('fol_num') || msg.includes('unique')) {
        currentFolNum = makeUniqueFolioFallback(q.folNum || currentFolNum);
        continue;
      }
      if (msg.includes('quote_date') && !useDateCol) {
        useDateCol = true;
        continue;
      }
      if (msg.includes('date') && useDateCol) {
        useDateCol = false;
        continue;
      }
      break;
    }

    // Minimal core fallback (safe against schema differences)
    const basePayload: Record<string, any> = {
      id: q.id,
      fol_num: currentFolNum,
      client_id: null,
      client_name: q.clientName || 'Cliente Industrial',
      valid_until: safeValidUntil,
      concept: (q.concept || '').trim() || 'Cotización de Servicio y Refacciones',
      items: itemsList,
      items_table: itemsList,
      subtotal: Number(q.subtotal) || 0,
      tax: Number(q.tax) || 0,
      vat: Number(q.tax) || 0,
      total: Number(q.total) || 0,
      currency: q.currency || 'MXN',
      agent_name: q.agentName || null,
      status: q.status || 'pendiente_revision'
    };
    if (useDateCol) {
      basePayload.date = safeDate;
    } else {
      basePayload.quote_date = safeDate;
    }

    const { error: fallbackError } = await supabase.from('quotes').upsert(basePayload, { onConflict: 'id' });
    if (fallbackError) {
      console.warn('[dataSync] Final fallback saving quote to Supabase:', fallbackError.code, fallbackError.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[dataSync] Exception saving quote:', err);
    return false;
  }
}

export async function persistQuoteIIToSupabase(q: Quote): Promise<boolean> {
  try {
    const safeDate = formatSafeIsoDate(q.date, 0);
    const safeValidUntil = formatSafeIsoDate(q.validUntil, 30, safeDate);
    const safeNum = (v: any) => {
      const n = Number(v);
      return Number.isFinite(n) ? Number(n.toFixed(2)) : 0;
    };
    const itemsList = extractSafeQuoteItems(q.itemsTable, q.items);

    const safeClientId = await resolveSafeQuoteClientId(q.clientId);
    let currentClientId: string | null = safeClientId;
    let currentIssuerPartnerId: string | null = q.issuerPartnerId || 'partner_mvl';
    let currentFolNum = (q.folNum || '').trim() || `COT-${Date.now().toString().slice(-6)}`;
    unmarkRecordsAsDeleted([q.id, currentFolNum, 'fol_' + currentFolNum]);

    const buildPayload = (opts: { clientId: string | null; folNum: string; issuerPartnerId: string | null }) => ({
      id: q.id,
      fol_num: opts.folNum,
      client_id: opts.clientId,
      client_name: q.clientName || 'Cliente Industrial',
      client_rfc: q.clientRfc || null,
      plant_name: q.plantName || null,
      contact_name: q.contactName || null,
      contact_email: q.contactEmail || q.clientEmail || null,
      date: safeDate,
      valid_until: safeValidUntil,
      concept: (q.concept || '').trim() || 'Cotización Industrial',
      subtotal: safeNum(q.subtotal),
      tax: safeNum(q.tax),
      total: safeNum(q.total),
      currency: q.currency || 'MXN',
      status: q.status || 'pendiente_revision',
      quote_category: q.quoteCategory || 'personalizado',
      agent_name: q.agentName || null,
      delivery_lead_time: q.deliveryLeadTime || null,
      commercial_conditions: q.commercialConditions || null,
      scope_notes: q.scopeNotes || null,
      issuer_partner_id: opts.issuerPartnerId,
      issuer_partner_name: q.issuerPartnerName || null,
      issuer_partner_rfc: q.issuerPartnerRfc || null,
      issuer_partner_business_name: q.issuerPartnerBusinessName || null,
      issuer_partner_address: q.issuerPartnerAddress || null,
      issuer_partner_phone: q.issuerPartnerPhone || null,
      agent_signature_url: q.agentSignatureUrl || null,
      issuer_signature_url: q.issuerSignatureUrl || null,
      corporate_signature: packCorporateSignatureWithMeta(q),
      equipment_details: q.equipmentDetails || null,
      items_table: itemsList
    });

    const saveQuotesII = async (): Promise<boolean> => {
      let saved = false;
      for (let attempt = 0; attempt < 5; attempt++) {
        const { error } = await supabase
          .from('quotes_ii')
          .upsert(
            buildPayload({ clientId: currentClientId, folNum: currentFolNum, issuerPartnerId: currentIssuerPartnerId }),
            { onConflict: 'id' }
          );

        if (!error) {
          saved = true;
          break;
        }

        const msg = (error.message || '').toLowerCase();

        if ((error.code === '23503' || msg.includes('foreign key')) && (msg.includes('client') || currentClientId !== null)) {
          currentClientId = null;
          continue;
        }
        if ((error.code === '23503' || msg.includes('foreign key')) && (msg.includes('issuer') || currentIssuerPartnerId !== null)) {
          currentIssuerPartnerId = currentIssuerPartnerId !== 'partner_mvl' ? 'partner_mvl' : null;
          continue;
        }
        if (error.code === '23505' || msg.includes('fol_num') || msg.includes('unique')) {
          currentFolNum = makeUniqueFolioFallback(q.folNum || currentFolNum);
          continue;
        }
        break;
      }

      if (!saved) {
        const { error: coreErr } = await supabase.from('quotes_ii').upsert(
          {
            id: q.id,
            fol_num: currentFolNum,
            client_id: null,
            client_name: q.clientName || 'Cliente Industrial',
            date: safeDate,
            valid_until: safeValidUntil,
            concept: (q.concept || '').trim() || 'Cotización Industrial',
            subtotal: safeNum(q.subtotal),
            tax: safeNum(q.tax),
            total: safeNum(q.total),
            currency: q.currency || 'MXN',
            status: q.status || 'pendiente_revision',
            agent_name: q.agentName || null,
            corporate_signature: packCorporateSignatureWithMeta(q),
            equipment_details: q.equipmentDetails || null,
            items_table: itemsList
          },
          { onConflict: 'id' }
        );
        if (!coreErr) {
          saved = true;
        } else {
          console.warn('[dataSync] quotes_ii core fallback failed:', coreErr.code, coreErr.message);
        }
      }
      return saved;
    };

    // Persist to BOTH public.quotes_ii and public.quotes in parallel so both Supabase tables stay synchronized immediately
    const [savedToQuotesII, mirroredToQuotes] = await Promise.all([
      saveQuotesII().catch(() => false),
      persistQuoteToSupabase({
        ...q,
        clientId: currentClientId,
        folNum: currentFolNum,
        date: safeDate,
        validUntil: safeValidUntil
      }).catch(() => false)
    ]);

    return savedToQuotesII || mirroredToQuotes;
  } catch (err) {
    console.warn('[dataSync] Exception saving Quote II:', err);
    return false;
  }
}

/**
 * Real-time check of how many quotes are stored in Supabase
 */
export async function fetchSupabaseQuotesCount(): Promise<{ quotesCount: number; quotesIICount: number; total: number }> {
  try {
    const [{ count: c1 }, { count: c2 }] = await Promise.all([
      supabase.from('quotes').select('*', { count: 'exact', head: true }),
      supabase.from('quotes_ii').select('*', { count: 'exact', head: true })
    ]);
    const quotesCount = c1 ?? 0;
    const quotesIICount = c2 ?? 0;
    return { quotesCount, quotesIICount, total: Math.max(quotesCount, quotesIICount) };
  } catch {
    return { quotesCount: 0, quotesIICount: 0, total: 0 };
  }
}

/**
 * Sync all local quotes to Supabase (idempotent, safe upsert)
 */
export async function syncAllQuotesToSupabase(): Promise<{ totalLocal: number; synced: number; errorCount: number }> {
  try {
    const deletedIds = getDeletedRecordIds();
    const q1 = loadFromStorage<Quote[]>('mvl_quotes', []);
    const q2 = loadFromStorage<Quote[]>('mvl_quotes_ii', []);
    const map = new Map<string, Quote>();

    q1.forEach(q => {
      if (q?.id && !deletedIds.has(q.id) && (!q.folNum || (!deletedIds.has(q.folNum) && !deletedIds.has('fol_' + q.folNum)))) {
        map.set(q.id, q);
      }
    });
    q2.forEach(q => {
      if (q?.id && !deletedIds.has(q.id) && (!q.folNum || (!deletedIds.has(q.folNum) && !deletedIds.has('fol_' + q.folNum)))) {
        map.set(q.id, q);
      }
    });

    const allQuotes = Array.from(map.values());
    if (allQuotes.length === 0) {
      return { totalLocal: 0, synced: 0, errorCount: 0 };
    }

    let synced = 0;
    let errorCount = 0;

    for (const q of allQuotes) {
      try {
        const ok = await persistQuoteIIToSupabase(q);
        if (ok) synced++;
        else errorCount++;
      } catch {
        errorCount++;
      }
    }

    return { totalLocal: allQuotes.length, synced, errorCount };
  } catch (e) {
    console.warn('Error in syncAllQuotesToSupabase:', e);
    return { totalLocal: 0, synced: 0, errorCount: 1 };
  }
}

// ==========================================
// 6. INVENTARIO / REFACCIONES (inventory)
// ==========================================
export async function fetchInventoryFromSupabase(): Promise<InventoryItem[]> {
  try {
    const { data, error } = await supabase
      .from('inventory')
      .select('*')
      .order('name', { ascending: true });

    if (error) {
      console.warn('[dataSync] Error fetching inventory:', error.message);
      return loadFromStorage<InventoryItem[]>('mvl_inventory', INITIAL_INVENTORY);
    }

    const local = loadFromStorage<InventoryItem[]>('mvl_inventory', INITIAL_INVENTORY);
    if (data && data.length > 0) {
      const mapped: InventoryItem[] = data.map(row => ({
        id: row.id,
        code: row.code || row.part_number || row.id,
        name: row.name || '',
        category: (row.category as any) || 'otros',
        brand: row.brand || '',
        partNumber: row.part_number || row.code || '',
        stock: Number(row.stock) || 0,
        minStock: Number(row.min_stock) || 1,
        price: Number(row.price) || 0,
        unit: row.unit || 'pza',
        compatibleCodes: Array.isArray(row.compatible_codes) ? row.compatible_codes : []
      }));

      // Merge local items not yet in Supabase so no unsynced local item disappears
      const map = new Map<string, InventoryItem>();
      local.forEach(item => map.set(item.id, item));
      mapped.forEach(item => map.set(item.id, item));
      const merged = Array.from(map.values());
      saveToStorage('mvl_inventory', merged);
      return merged;
    }

    return local;
  } catch (err) {
    console.warn('[dataSync] Exception syncing inventory:', err);
    return loadFromStorage<InventoryItem[]>('mvl_inventory', INITIAL_INVENTORY);
  }
}

export async function persistInventoryItemToSupabase(item: InventoryItem): Promise<boolean> {
  try {
    const cleanCode = (item.code || item.partNumber || `SKU-${Date.now().toString().slice(-6)}`).trim().toUpperCase();
    const fullPayload = {
      id: item.id,
      code: cleanCode,
      name: item.name.trim(),
      category: item.category || 'otros',
      brand: item.brand || '',
      part_number: item.partNumber || cleanCode,
      stock: Number(item.stock) || 0,
      min_stock: Number(item.minStock) || 1,
      price: Number(item.price) || 0,
      currency: 'MXN',
      unit: item.unit || 'pza',
      compatible_codes: item.compatibleCodes || []
    };

    const { error } = await supabase.from('inventory').upsert(fullPayload, { onConflict: 'id' });
    if (!error) return true;

    // Schema-safe fallback if part_number / currency columns haven't been added yet
    const basePayload = {
      id: item.id,
      code: cleanCode,
      name: item.name.trim(),
      category: item.category || 'otros',
      brand: item.brand || '',
      stock: Number(item.stock) || 0,
      min_stock: Number(item.minStock) || 1,
      price: Number(item.price) || 0,
      unit: item.unit || 'pza',
      compatible_codes: item.compatibleCodes || []
    };
    const { error: baseErr } = await supabase.from('inventory').upsert(basePayload, { onConflict: 'id' });
    if (!baseErr) return true;

    if (baseErr.message.toLowerCase().includes('code') || baseErr.code === '23505') {
      const retryPayload = {
        ...basePayload,
        code: `${cleanCode}-${Date.now().toString().slice(-4)}`
      };
      const { error: retryErr } = await supabase.from('inventory').upsert(retryPayload, { onConflict: 'id' });
      if (!retryErr) return true;
    }
    console.warn('[dataSync] Error saving inventory item to Supabase:', baseErr.message);
    return false;
  } catch (err) {
    console.warn('[dataSync] Exception saving inventory item:', err);
    return false;
  }
}

// ==========================================
// 7. OPCIONES PERSONALIZADAS DE CATÁLOGO (custom_catalog_options)
// ==========================================
export type CustomCatalogCategory =
  | 'brand'
  | 'delivery_time'
  | 'concept'
  | 'unit'
  | 'capacity'
  | 'voltage'
  | 'plant'
  | 'contact'
  | 'electrical_material';

export interface CustomCatalogOption {
  id: string;
  category: CustomCatalogCategory;
  label: string;
  metadata?: Record<string, any>;
}

const CUSTOM_CATALOG_STORAGE_KEY = 'mvl_custom_catalog_options';

function normalizeCatalogKey(value: string): string {
  return (value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function loadLocalCustomCatalogOptions(): CustomCatalogOption[] {
  return loadFromStorage<CustomCatalogOption[]>(CUSTOM_CATALOG_STORAGE_KEY, []);
}

export async function fetchCustomCatalogOptionsFromSupabase(): Promise<CustomCatalogOption[]> {
  const local = loadLocalCustomCatalogOptions();
  try {
    const { data, error } = await supabase
      .from('custom_catalog_options')
      .select('*')
      .order('created_at', { ascending: false });

    if (error || !data) {
      return local;
    }

    const mergedMap = new Map<string, CustomCatalogOption>();
    local.forEach(opt => {
      mergedMap.set(`${opt.category}::${normalizeCatalogKey(opt.label)}`, opt);
    });
    data.forEach(row => {
      if (row.category && row.label) {
        const mapped: CustomCatalogOption = {
          id: row.id,
          category: row.category as CustomCatalogCategory,
          label: String(row.label).trim(),
          metadata: row.metadata && typeof row.metadata === 'object' ? row.metadata : {}
        };
        mergedMap.set(`${mapped.category}::${normalizeCatalogKey(mapped.label)}`, mapped);
      }
    });

    const merged = Array.from(mergedMap.values());
    saveToStorage(CUSTOM_CATALOG_STORAGE_KEY, merged);
    return merged;
  } catch (err) {
    console.warn('[dataSync] Exception fetching custom catalog options:', err);
    return local;
  }
}

export async function persistCustomCatalogOptionToSupabase(
  category: CustomCatalogCategory,
  label: string,
  metadata?: Record<string, any>
): Promise<{ option: CustomCatalogOption; syncedToCloud: boolean }> {
  const cleanLabel = label.trim();
  const norm = normalizeCatalogKey(cleanLabel);
  const current = loadLocalCustomCatalogOptions();
  const existing = current.find(
    o => o.category === category && normalizeCatalogKey(o.label) === norm
  );

  const option: CustomCatalogOption = existing
    ? { ...existing, label: cleanLabel, metadata: { ...(existing.metadata || {}), ...(metadata || {}) } }
    : {
        id: `cco_${category}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        category,
        label: cleanLabel,
        metadata: metadata || {}
      };

  const nextList = existing
    ? current.map(o => (o.id === existing.id ? option : o))
    : [option, ...current];

  saveToStorage(CUSTOM_CATALOG_STORAGE_KEY, nextList);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('mvl:custom-catalog-updated', { detail: nextList }));
  }

  let syncedToCloud = false;
  try {
    const { error } = await supabase
      .from('custom_catalog_options')
      .upsert(
        {
          id: option.id,
          category: option.category,
          label: option.label,
          metadata: option.metadata || {}
        },
        { onConflict: 'category,label' }
      );

    if (!error) {
      syncedToCloud = true;
    } else {
      console.warn('[dataSync] Custom catalog option cloud sync notice:', error.message);
    }
  } catch (err) {
    console.warn('[dataSync] Exception saving custom catalog option:', err);
  }

  return { option, syncedToCloud };
}

// ==========================================
// 8. ÓRDENES DE TRABAJO (work_orders)
// ==========================================
export async function fetchWorkOrdersFromSupabase(): Promise<WorkOrder[]> {
  const local = loadFromStorage<WorkOrder[]>('mvl_work_orders', INITIAL_WORK_ORDERS);
  try {
    const { data, error } = await supabase
      .from('work_orders')
      .select('*')
      .order('created_at', { ascending: false });

    if (error || !data || data.length === 0) return local;

    const mapped: WorkOrder[] = data.map(row => {
      const meta = row.metadata && typeof row.metadata === 'object' ? row.metadata : {};
      return {
        id: row.id,
        code: row.code || row.fol_num || meta.code || `OT-${row.id.slice(-4)}`,
        equipmentId: row.equipment_id || meta.equipmentId || '',
        clientId: row.client_id || meta.clientId || '',
        plantId: row.plant_id || meta.plantId || '',
        type: (row.type as any) || 'preventive',
        status: (row.status as any) || 'pending',
        scheduledDate: row.scheduled_date || new Date().toISOString().split('T')[0],
        engineHours: Number(row.engine_hours ?? meta.engineHours) || 0,
        assignedTechnicianId: row.technician_id || meta.assignedTechnicianId || '',
        assignedTechnicianName: row.technician_name || meta.assignedTechnicianName || 'Por Asignar',
        checklist: Array.isArray(row.checklist) ? row.checklist : Array.isArray(meta.checklist) ? meta.checklist : [],
        observations: row.observations || row.description || meta.observations || '',
        partsUsed: Array.isArray(row.parts_used) ? row.parts_used : Array.isArray(meta.partsUsed) ? meta.partsUsed : [],
        beforePhoto: row.before_photo || meta.beforePhoto || undefined,
        afterPhoto: row.after_photo || meta.afterPhoto || undefined,
        signature: row.signature_url || meta.signature || undefined,
        signatureName: row.signature_name || meta.signatureName || undefined,
        dateCompleted: row.completed_date || meta.dateCompleted || undefined,
        approvedByCoordinator: Boolean(row.approved_by_coordinator ?? meta.approvedByCoordinator),
        partsAvailable: row.parts_available ?? meta.partsAvailable,
        plantAccessDocsValid: row.plant_access_docs_valid ?? meta.plantAccessDocsValid,
        toolsReady: row.tools_ready ?? meta.toolsReady,
        technicianAvailable: row.technician_available ?? meta.technicianAvailable,
        clientPoNumber: row.client_po_number || meta.clientPoNumber || undefined,
        quoteFolNum: row.quote_fol_num || meta.quoteFolNum || undefined,
        clientFeedback: row.client_feedback || meta.clientFeedback || undefined,
        laborHours: row.labor_hours ?? meta.laborHours
      };
    });

    const map = new Map<string, WorkOrder>();
    local.forEach(item => map.set(item.id, item));
    mapped.forEach(item => map.set(item.id, item));
    const merged = Array.from(map.values());
    saveToStorage('mvl_work_orders', merged);
    return merged;
  } catch (err) {
    console.warn('[dataSync] Exception syncing work_orders:', err);
    return local;
  }
}

export async function persistWorkOrderToSupabase(ot: WorkOrder, extra?: { clientName?: string; equipmentName?: string }): Promise<boolean> {
  try {
    const safeFk = (val?: string | null) => {
      const c = (val || '').trim();
      return !c || c === 'manual_client' || c === 'general_catalog' ? null : c;
    };

    const fullPayload: Record<string, any> = {
      id: ot.id,
      code: ot.code,
      fol_num: ot.code,
      client_id: safeFk(ot.clientId),
      client_name: extra?.clientName || null,
      plant_id: ot.plantId || null,
      equipment_id: safeFk(ot.equipmentId),
      equipment_name: extra?.equipmentName || null,
      technician_id: safeFk(ot.assignedTechnicianId),
      technician_name: ot.assignedTechnicianName || null,
      type: ot.type || 'preventive',
      priority: 'normal',
      status: ot.status || 'pending',
      description: ot.observations || '',
      observations: ot.observations || '',
      scheduled_date: ot.scheduledDate || new Date().toISOString().split('T')[0],
      completed_date: ot.dateCompleted || null,
      engine_hours: Number(ot.engineHours) || 0,
      checklist: ot.checklist || [],
      parts_used: ot.partsUsed || [],
      before_photo: ot.beforePhoto || null,
      after_photo: ot.afterPhoto || null,
      signature_url: ot.signature || null,
      signature_name: ot.signatureName || null,
      approved_by_coordinator: Boolean(ot.approvedByCoordinator),
      client_po_number: ot.clientPoNumber || null,
      quote_fol_num: ot.quoteFolNum || null,
      client_feedback: ot.clientFeedback || null,
      metadata: {
        code: ot.code,
        clientId: ot.clientId,
        equipmentId: ot.equipmentId,
        plantId: ot.plantId,
        engineHours: ot.engineHours,
        checklist: ot.checklist,
        partsUsed: ot.partsUsed,
        beforePhoto: ot.beforePhoto,
        afterPhoto: ot.afterPhoto,
        signature: ot.signature,
        signatureName: ot.signatureName,
        dateCompleted: ot.dateCompleted,
        approvedByCoordinator: ot.approvedByCoordinator,
        partsAvailable: ot.partsAvailable,
        plantAccessDocsValid: ot.plantAccessDocsValid,
        toolsReady: ot.toolsReady,
        technicianAvailable: ot.technicianAvailable,
        clientPoNumber: ot.clientPoNumber,
        quoteFolNum: ot.quoteFolNum,
        clientFeedback: ot.clientFeedback,
        laborHours: ot.laborHours
      }
    };

    const { error } = await supabase.from('work_orders').upsert(fullPayload, { onConflict: 'id' });
    if (!error) return true;

    // Base fallback matching existing minimal live columns
    const basePayload = {
      id: ot.id,
      client_id: null,
      client_name: extra?.clientName || ot.code,
      equipment_id: null,
      equipment_name: extra?.equipmentName || '',
      technician_id: null,
      technician_name: ot.assignedTechnicianName || '',
      type: ot.type || 'preventive',
      priority: 'normal',
      status: ot.status || 'pending',
      description: ot.observations || '',
      scheduled_date: ot.scheduledDate || new Date().toISOString().split('T')[0]
    };
    const { error: baseErr } = await supabase.from('work_orders').upsert(basePayload, { onConflict: 'id' });
    if (baseErr) {
      console.warn('[dataSync] Error saving work_order:', baseErr.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[dataSync] Exception saving work_order:', err);
    return false;
  }
}

export async function deleteWorkOrderFromSupabase(id: string): Promise<boolean> {
  try {
    const { error } = await supabase.from('work_orders').delete().eq('id', id);
    return !error;
  } catch {
    return false;
  }
}

// ==========================================
// 9. ÓRDENES DE COMPRA (purchase_orders)
// ==========================================
export async function fetchPurchaseOrdersFromSupabase(): Promise<PurchaseOrder[]> {
  const local = loadFromStorage<PurchaseOrder[]>('mvl_purchase_orders', INITIAL_PURCHASE_ORDERS);
  try {
    const { data, error } = await supabase
      .from('purchase_orders')
      .select('*')
      .order('created_at', { ascending: false });

    if (error || !data || data.length === 0) return local;

    const mapped: PurchaseOrder[] = data.map(row => ({
      id: String(row.id),
      orderNumber: row.order_number || row.po_number || '',
      code: row.code || '',
      date: row.date || (row.created_at ? String(row.created_at).split('T')[0] : ''),
      concept: row.concept || '',
      utility: Number(row.utility) || 0,
      savings: Number(row.savings) || 0,
      utilityAfterSavings: Number(row.utility_after_savings) || 0,
      marcoPercent: Number(row.marco_percent) || 0,
      victorPercent: Number(row.victor_percent) || 0,
      leoPercent: Number(row.leo_percent) || 0,
      rikyPercent: Number(row.riky_percent) || 0,
      marcoAmount: Number(row.marco_amount) || 0,
      victorAmount: Number(row.victor_amount) || 0,
      leoAmount: Number(row.leo_amount) || 0,
      rikyAmount: Number(row.riky_amount) || 0,
      marcoFinal: Number(row.marco_final) || 0,
      victorFinal: Number(row.victor_final) || 0,
      leoFinal: Number(row.leo_final) || 0
    }));

    const map = new Map<string, PurchaseOrder>();
    local.forEach(item => map.set(item.id, item));
    mapped.forEach(item => map.set(item.id, item));
    const merged = Array.from(map.values());
    saveToStorage('mvl_purchase_orders', merged);
    return merged;
  } catch (err) {
    console.warn('[dataSync] Exception syncing purchase_orders:', err);
    return local;
  }
}

export async function persistPurchaseOrderToSupabase(po: PurchaseOrder): Promise<boolean> {
  try {
    const fullPayload = {
      id: po.id,
      po_number: po.orderNumber || po.code || po.id,
      order_number: po.orderNumber || '',
      code: po.code || '',
      date: po.date || new Date().toISOString().split('T')[0],
      concept: po.concept || '',
      utility: Number(po.utility) || 0,
      savings: Number(po.savings) || 0,
      utility_after_savings: Number(po.utilityAfterSavings) || 0,
      marco_percent: Number(po.marcoPercent) || 0,
      victor_percent: Number(po.victorPercent) || 0,
      leo_percent: Number(po.leoPercent) || 0,
      riky_percent: Number(po.rikyPercent) || 0,
      marco_amount: Number(po.marcoAmount) || 0,
      victor_amount: Number(po.victorAmount) || 0,
      leo_amount: Number(po.leoAmount) || 0,
      riky_amount: Number(po.rikyAmount) || 0,
      marco_final: Number(po.marcoFinal) || 0,
      victor_final: Number(po.victorFinal) || 0,
      leo_final: Number(po.leoFinal) || 0,
      status: 'active'
    };

    const { error } = await supabase.from('purchase_orders').upsert(fullPayload, { onConflict: 'id' });
    if (!error) return true;

    // Minimal fallback if extended columns aren't deployed yet
    const { error: baseErr } = await supabase.from('purchase_orders').upsert(
      {
        id: po.id,
        po_number: po.orderNumber || po.code || po.id,
        concept: po.concept || '',
        status: 'active'
      },
      { onConflict: 'id' }
    );
    if (baseErr) {
      console.warn('[dataSync] Error saving purchase_order:', baseErr.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[dataSync] Exception saving purchase_order:', err);
    return false;
  }
}

export async function deletePurchaseOrderFromSupabase(id: string): Promise<boolean> {
  try {
    const { error } = await supabase.from('purchase_orders').delete().eq('id', id);
    return !error;
  } catch {
    return false;
  }
}

// ==========================================
// 10. AGENDA DE VISITAS (sales_agenda)
// ==========================================
export interface SalesAgendaRecord {
  id: string;
  clientName: string;
  plantName: string;
  contactName: string;
  phone: string;
  date: string;
  time: string;
  purpose: string;
  agentName: string;
  status: 'programada' | 'completada' | 'cancelada';
}

export async function fetchSalesAgendaFromSupabase(): Promise<SalesAgendaRecord[] | null> {
  try {
    const { data, error } = await supabase
      .from('sales_agenda')
      .select('*')
      .order('visit_date', { ascending: false });

    if (error || !data) return null;

    const mapped: SalesAgendaRecord[] = data.map(row => ({
      id: row.id,
      clientName: row.client_name || '',
      plantName: row.plant_name || 'Planta Principal',
      contactName: row.contact_name || '',
      phone: row.phone || '',
      date: row.visit_date || new Date().toISOString().split('T')[0],
      time: row.visit_time || '09:00',
      purpose: row.purpose || '',
      agentName: row.agent_name || 'Asesor MVL',
      status: (row.status as any) || 'programada'
    }));
    if (mapped.length > 0) {
      saveToStorage('mvl_sales_agenda_visits', mapped);
    }
    return mapped;
  } catch {
    return null;
  }
}

export async function persistSalesAgendaVisitToSupabase(visit: SalesAgendaRecord): Promise<boolean> {
  try {
    const { error } = await supabase.from('sales_agenda').upsert(
      {
        id: visit.id,
        client_name: visit.clientName,
        plant_name: visit.plantName,
        contact_name: visit.contactName,
        phone: visit.phone,
        visit_date: visit.date,
        visit_time: visit.time,
        purpose: visit.purpose,
        agent_name: visit.agentName,
        status: visit.status
      },
      { onConflict: 'id' }
    );
    return !error;
  } catch {
    return false;
  }
}

export async function deleteSalesAgendaVisitFromSupabase(id: string): Promise<boolean> {
  try {
    const { error } = await supabase.from('sales_agenda').delete().eq('id', id);
    return !error;
  } catch {
    return false;
  }
}

// ==========================================
// 11. CONTABILIDAD: DOCUMENTOS FISCALES & FACTURAS (tax_documents / sent_invoices)
// ==========================================
export interface SentInvoiceRecord {
  id: string;
  quoteId: string;
  invoiceNum: string;
  sentDate: string;
  dueDate: string;
}

export async function fetchTaxDocsFromSupabase(): Promise<CompanyTaxDoc[]> {
  const local = loadFromStorage<CompanyTaxDoc[]>('mvl_tax_docs', INITIAL_COMPANY_TAX_DOCS);
  try {
    const { data, error } = await supabase
      .from('tax_documents')
      .select('*')
      .order('created_at', { ascending: false });

    if (error || !data || data.length === 0) return local;
    const mapped: CompanyTaxDoc[] = data.map(row => ({
      id: row.id,
      title: row.title || '',
      category: (row.category as any) || 'Opinión SAT',
      period: row.period || '',
      uploadDate: row.upload_date || new Date().toISOString().split('T')[0],
      status: (row.status as any) || 'valid',
      fileUrl: row.file_url || undefined
    }));
    saveToStorage('mvl_tax_docs', mapped);
    return mapped;
  } catch {
    return local;
  }
}

export async function persistTaxDocToSupabase(doc: CompanyTaxDoc): Promise<boolean> {
  try {
    const { error } = await supabase.from('tax_documents').upsert(
      {
        id: doc.id,
        title: doc.title,
        category: doc.category,
        period: doc.period,
        upload_date: doc.uploadDate,
        status: doc.status,
        file_url: doc.fileUrl || null
      },
      { onConflict: 'id' }
    );
    return !error;
  } catch {
    return false;
  }
}

export async function fetchSentInvoicesFromSupabase(): Promise<SentInvoiceRecord[]> {
  const local = loadFromStorage<SentInvoiceRecord[]>('mvl_sent_invoices', []);
  try {
    const { data, error } = await supabase
      .from('sent_invoices')
      .select('*')
      .order('created_at', { ascending: false });

    if (error || !data || data.length === 0) return local;
    const mapped: SentInvoiceRecord[] = data.map(row => ({
      id: row.id,
      quoteId: row.quote_id || '',
      invoiceNum: row.invoice_num || '',
      sentDate: row.sent_date || '',
      dueDate: row.due_date || ''
    }));
    saveToStorage('mvl_sent_invoices', mapped);
    return mapped;
  } catch {
    return local;
  }
}

export async function persistSentInvoiceToSupabase(inv: SentInvoiceRecord): Promise<boolean> {
  try {
    const { error } = await supabase.from('sent_invoices').upsert(
      {
        id: inv.id,
        quote_id: inv.quoteId,
        invoice_num: inv.invoiceNum,
        sent_date: inv.sentDate,
        due_date: inv.dueDate
      },
      { onConflict: 'id' }
    );
    return !error;
  } catch {
    return false;
  }
}

export function subscribeToAllChanges(
  callback: (entity: 'clients' | 'equipment' | 'inventory' | 'staff' | 'quotes' | 'custom_catalog' | 'work_orders' | 'purchase_orders' | 'sales_agenda', payload: any) => void
): () => void {
  try {
    const channel = supabase
      .channel('mvl_public_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'clients' }, (payload) => {
        callback('clients', payload);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'equipment' }, (payload) => {
        callback('equipment', payload);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'inventory' }, (payload) => {
        callback('inventory', payload);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'staff' }, (payload) => {
        callback('staff', payload);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'user_accounts' }, (payload) => {
        callback('staff', payload);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'quotes' }, (payload) => {
        callback('quotes', payload);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'quotes_ii' }, (payload) => {
        callback('quotes', payload);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'custom_catalog_options' }, (payload) => {
        callback('custom_catalog', payload);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'work_orders' }, (payload) => {
        callback('work_orders', payload);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'purchase_orders' }, (payload) => {
        callback('purchase_orders', payload);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sales_agenda' }, (payload) => {
        callback('sales_agenda', payload);
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  } catch (err) {
    console.warn('[dataSync] Error establishing realtime subscription:', err);
    return () => {};
  }
}

// ==========================================
// 12. SOCIOS EMISORES DE COTIZACIONES (issuer_partners)
// ==========================================
export async function fetchIssuerPartnersFromSupabase(): Promise<IssuerPartner[]> {
  const local = loadFromStorage<IssuerPartner[]>('mvl_issuer_partners', INITIAL_ISSUER_PARTNERS);
  try {
    const { data, error } = await supabase
      .from('issuer_partners')
      .select('*')
      .order('created_at', { ascending: true });

    if (error || !data || data.length === 0) {
      return local;
    }

    const cloudPartners: IssuerPartner[] = data.map((row: any) => ({
      id: row.id,
      name: row.name,
      businessName: row.business_name || row.businessName || row.name,
      rfc: row.rfc,
      taxRegime: row.tax_regime || row.taxRegime || '',
      address: row.address || '',
      phone: row.phone || '',
      email: row.email || '',
      logoUrl: row.logo_url || row.logoUrl,
      digitalSignatureUrl: row.digital_signature_url || row.digitalSignatureUrl,
      roleDescription: row.role_description || row.roleDescription
    }));

    const map = new Map<string, IssuerPartner>();
    local.forEach(p => map.set(p.id, p));
    cloudPartners.forEach(p => map.set(p.id, p));
    const merged = Array.from(map.values());
    saveToStorage('mvl_issuer_partners', merged);
    return merged;
  } catch (err) {
    return local;
  }
}

export async function persistIssuerPartnerToSupabase(partner: IssuerPartner): Promise<boolean> {
  try {
    const payload: Record<string, any> = {
      id: partner.id,
      name: partner.name,
      business_name: partner.businessName,
      rfc: partner.rfc,
      tax_regime: partner.taxRegime,
      address: partner.address,
      phone: partner.phone,
      email: partner.email,
      logo_url: partner.logoUrl || null,
      digital_signature_url: partner.digitalSignatureUrl || null,
      role_description: partner.roleDescription || null,
      updated_at: new Date().toISOString()
    };

    const { error } = await supabase
      .from('issuer_partners')
      .upsert(payload, { onConflict: 'id' });

    if (error) {
      if (error.message && error.message.includes('updated_at')) {
        delete payload.updated_at;
        const retry = await supabase.from('issuer_partners').upsert(payload, { onConflict: 'id' });
        return !retry.error;
      }
      console.warn('[dataSync] Error saving issuer partner to Supabase (using local):', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('[dataSync] Exception saving issuer partner:', err);
    return false;
  }
}

export async function deleteIssuerPartnerFromSupabase(id: string): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('issuer_partners')
      .delete()
      .eq('id', id);

    if (error) {
      console.warn('[dataSync] Error deleting issuer partner from Supabase:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    return false;
  }
}



