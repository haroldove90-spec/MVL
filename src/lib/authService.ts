/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { UserAccount, UserRole, Staff } from '../types';
import { supabase } from './supabase';
import { loadFromStorage, saveToStorage, getDeletedRecordIds, markRecordAsDeleted } from '../mockData';

export type CanonicalRole = 'admin' | 'coordinator' | 'accounting' | 'technician' | 'client';

/**
 * Normalize any English/Spanish/alias role string into one of the 5 strict system roles.
 * Never defaults an empty or unknown role to 'admin'.
 */
export function normalizeUserRole(role?: string | null): CanonicalRole {
  if (!role) return 'technician';
  const r = role
    .toString()
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (r === 'admin' || r === 'administrador' || r === 'socios' || r === 'direccion' || r === 'superadmin') {
    return 'admin';
  }
  if (
    r === 'coordinator' ||
    r === 'coordinador' ||
    r === 'ventas' ||
    r === 'sales' ||
    r === 'comercial' ||
    r === 'asesor' ||
    r === 'vendedor'
  ) {
    return 'coordinator';
  }
  if (
    r === 'accounting' ||
    r === 'contabilidad' ||
    r === 'contador' ||
    r === 'facturacion' ||
    r === 'sat'
  ) {
    return 'accounting';
  }
  if (r === 'client' || r === 'cliente') {
    return 'client';
  }
  if (
    r === 'technician' ||
    r === 'tecnico' ||
    r === 'campo' ||
    r === 'warehouse' ||
    r === 'almacen' ||
    r === 'rh'
  ) {
    return 'technician';
  }
  return 'technician';
}

export const INITIAL_USER_ACCOUNTS: UserAccount[] = [
  {
    id: 'usr_master',
    name: 'Administrador Maestro MVL',
    username: 'admin_master',
    email: 'admin@mvlmaquinaria.com',
    password: 'Chevropar#1970',
    role: 'admin',
    customJobTitle: 'Administrador Maestro',
    phone: '5624222449',
    whatsapp: '5624222449',
    active: true,
    createdAt: '2026-01-01T00:00:00.000Z'
  },
  {
    id: 'usr_haroldo',
    name: 'Harold Anguiano Morales',
    username: 'haroldo90',
    email: 'haroldo90@hotmail.com',
    password: 'Chevropar#1970',
    role: 'admin',
    customJobTitle: 'Administrador General',
    phone: '5624222449',
    whatsapp: '5624222449',
    active: true,
    createdAt: '2026-01-01T00:00:00.000Z'
  },
  {
    id: 's1790012981742',
    name: 'Ing. Leonardo Daniel Torres Ojeda',
    username: 'ltorres.mvl',
    email: 'ltorres.mvl@gmail.com',
    password: 'Mvl2026',
    role: 'admin',
    customJobTitle: 'Administrador (Socio)',
    phone: '4774047421',
    whatsapp: '4774047421',
    active: true,
    createdAt: '2026-09-21T17:49:41.742+00:00'
  },
  {
    id: 's1790013419334',
    name: 'Marco Antonio Ramirez Barrios',
    username: 'mramirez.mvl',
    email: 'mramirez.mvl@gmail.com',
    password: 'Mvl2026',
    role: 'admin',
    customJobTitle: 'Administrador (Socio)',
    phone: '4774047421',
    whatsapp: '4774047421',
    active: true,
    createdAt: '2026-09-21T17:49:41.742+00:00'
  },
  {
    id: 's1790013700500',
    name: 'Ricardo Salvador Garcia Duran',
    username: 'rgarciamvl',
    email: 'rgarciamvl@gmail.com',
    password: 'Mvlricardo',
    role: 'coordinator',
    customJobTitle: 'Vendedor / Asesor Comercial',
    phone: '4774047421',
    whatsapp: '4774047421',
    active: true,
    createdAt: '2026-09-21T17:49:41.742+00:00'
  },
  {
    id: 'usr_jordan90',
    name: 'Jordan 90',
    username: 'jordan 90',
    email: 'jordan90@mvlmaquinaria.com',
    password: 'Chevropar#1970',
    role: 'admin',
    customJobTitle: 'Administrador General',
    phone: '5624222449',
    whatsapp: '5624222449',
    active: true,
    createdAt: '2026-01-01T00:00:00.000Z'
  },
  {
    id: 'usr_coord_1',
    name: 'Ing. Carlos Mendoza',
    username: 'carlos_ventas',
    email: 'carlos.mendoza@mvl.com',
    password: 'Chevropar#1970',
    role: 'coordinator',
    customJobTitle: 'Coordinador General de Ventas',
    phone: '81-8181-9922',
    whatsapp: '8181819922',
    active: true,
    createdAt: '2026-01-01T00:00:00.000Z'
  },
  {
    id: 'usr_tech_1',
    name: 'Roberto Sánchez',
    username: 'roberto_tec',
    email: 'roberto.sanchez@mvl.com',
    password: 'Chevropar#1970',
    role: 'technician',
    customJobTitle: 'Técnico Especialista Kaeser',
    phone: '81-2233-4455',
    whatsapp: '8122334455',
    active: true,
    createdAt: '2026-01-01T00:00:00.000Z'
  },
  {
    id: 'usr_acc_1',
    name: 'Lic. Laura Flores',
    username: 'laura_sat',
    email: 'contabilidad@mvl.com',
    password: 'Chevropar#1970',
    role: 'accounting',
    customJobTitle: 'Contabilidad & Facturación SAT',
    phone: '477-710-9900',
    whatsapp: '4777109900',
    active: true,
    createdAt: '2026-01-01T00:00:00.000Z'
  },
  {
    id: 'usr_client_1',
    name: 'Ing. Fernando Garza (Metso)',
    username: 'cliente_metso',
    email: 'fgarza@metso.com',
    password: 'Chevropar#1970',
    role: 'client',
    customJobTitle: 'Gerente de Mantenimiento Metso',
    phone: '81-8200-1100',
    whatsapp: '8182001100',
    active: true,
    createdAt: '2026-01-01T00:00:00.000Z'
  }
];

const STORAGE_USERS_KEY = 'mvl_user_accounts';
const STORAGE_CURRENT_USER_KEY = 'mvl_current_user';

export function getLocalUserAccounts(): UserAccount[] {
  return loadFromStorage<UserAccount[]>(STORAGE_USERS_KEY, INITIAL_USER_ACCOUNTS);
}

export function saveLocalUserAccounts(accounts: UserAccount[]) {
  saveToStorage(STORAGE_USERS_KEY, accounts);
}

export function getCurrentUser(): UserAccount | null {
  return loadFromStorage<UserAccount | null>(STORAGE_CURRENT_USER_KEY, null);
}

export function saveCurrentUser(user: UserAccount | null) {
  saveToStorage(STORAGE_CURRENT_USER_KEY, user);
}

/**
 * Sync user accounts from Supabase table 'user_accounts' or fallback to local
 */
export async function syncUserAccountsFromSupabase(): Promise<UserAccount[]> {
  const localAccounts = getLocalUserAccounts();
  try {
    const { data, error } = await supabase
      .from('user_accounts')
      .select('*');

    if (error) {
      console.warn('Could not query user_accounts from Supabase:', error.message);
      return localAccounts;
    }

    if (data && Array.isArray(data) && data.length > 0) {
      const deletedIds = getDeletedRecordIds();
      const mergedMap = new Map<string, UserAccount>();
      // seed local accounts first
      localAccounts
        .filter(u => !deletedIds.has(u.id) && !deletedIds.has(u.username.toLowerCase()) && !deletedIds.has('user_' + u.username.toLowerCase()))
        .forEach(u => mergedMap.set(u.username.toLowerCase(), u));

      // overlay Supabase accounts (allowing role changes from Supabase!)
      data.forEach((row: any) => {
        const uName = (row.username || '').toLowerCase();
        const uId = row.id || '';
        const uEmail = (row.email || '').toLowerCase();

        // Skip if previously marked as deleted
        if (deletedIds.has(uId) || (uName && (deletedIds.has(uName) || deletedIds.has('user_' + uName))) || (uEmail && deletedIds.has(uEmail))) {
          return;
        }

        const account: UserAccount = {
          id: row.id || `usr_${Date.now()}`,
          name: row.name || row.full_name || 'Usuario',
          username: row.username || '',
          email: row.email || '',
          password: row.password || 'Chevropar#1970',
          role: normalizeUserRole(row.role),
          customJobTitle: row.custom_job_title || row.customJobTitle || '',
          phone: row.phone || row.whatsapp || '',
          whatsapp: row.whatsapp || row.phone || '',
          active: row.active !== false,
          createdAt: row.created_at || row.createdAt || new Date().toISOString()
        };
        if (uName) {
          mergedMap.set(uName, account);
        }
      });

      const updated = Array.from(mergedMap.values());
      saveLocalUserAccounts(updated);
      return updated;
    }
  } catch (err: any) {
    console.warn('Supabase sync error for user_accounts:', err?.message || err);
  }

  return localAccounts;
}

/**
 * Permanently delete a user account from Supabase user_accounts and local storage
 */
export async function deleteUserAccount(idOrUsername: { id?: string; username?: string; email?: string }): Promise<boolean> {
  try {
    const list = getLocalUserAccounts();
    const cleanUsername = (idOrUsername.username || '').toLowerCase();
    const cleanId = idOrUsername.id || '';
    const cleanEmail = (idOrUsername.email || '').toLowerCase();

    // 1. Mark in deleted records (tombstones)
    if (cleanId) markRecordAsDeleted(cleanId);
    if (cleanUsername) {
      markRecordAsDeleted(cleanUsername);
      markRecordAsDeleted('user_' + cleanUsername);
    }
    if (cleanEmail) markRecordAsDeleted(cleanEmail);

    // 2. Remove from local storage
    const updated = list.filter(u => {
      if (cleanId && u.id === cleanId) return false;
      if (cleanUsername && u.username?.toLowerCase() === cleanUsername) return false;
      if (cleanEmail && u.email?.toLowerCase() === cleanEmail) return false;
      return true;
    });
    saveLocalUserAccounts(updated);

    // 3. Delete from Supabase user_accounts
    if (cleanId) {
      await supabase.from('user_accounts').delete().eq('id', cleanId);
    }
    if (cleanUsername) {
      await supabase.from('user_accounts').delete().eq('username', cleanUsername);
    }

    return true;
  } catch (err) {
    console.warn('Error deleting user account:', err);
    return false;
  }
}

/**
 * Authenticate using either Username OR Email + Password
 */
export async function authenticateUser(
  identifier: string,
  passwordAttempt: string
): Promise<{ success: boolean; user?: UserAccount; error?: string }> {
  const cleanId = (identifier || '').trim().toLowerCase();
  const cleanPass = (passwordAttempt || '').trim();

  if (!cleanId) {
    return { success: false, error: 'Por favor ingrese su usuario o correo electrónico.' };
  }
  if (!cleanPass) {
    return { success: false, error: 'Por favor ingrese su contraseña.' };
  }

  // 1. Try checking in Supabase first for real-time validation & role change
  const safeId = cleanId.replace(/[,()"'\\]/g, '').trim();
  const compactId = safeId.replace(/\s+/g, '');
  try {
    const orFilters = [
      `username.ilike.${safeId}`,
      `email.ilike.${safeId}`
    ];
    if (compactId && compactId !== safeId) {
      orFilters.push(`username.ilike.${compactId}`, `email.ilike.${compactId}`);
    }
    if (compactId === 'jordan90' && safeId !== 'jordan 90') {
      orFilters.push(`username.ilike.jordan 90`);
    }

    const { data, error } = await supabase
      .from('user_accounts')
      .select('*')
      .or(orFilters.join(','))
      .limit(1);

    if (!error && data && data.length > 0) {
      const dbUser = data[0];
      const matchPass = dbUser.password === cleanPass;
      if (matchPass) {
        const userObj: UserAccount = {
          id: dbUser.id || `usr_${Date.now()}`,
          name: dbUser.name || dbUser.full_name || 'Usuario',
          username: dbUser.username || '',
          email: dbUser.email || '',
          password: dbUser.password,
          role: normalizeUserRole(dbUser.role),
          customJobTitle: dbUser.custom_job_title || dbUser.customJobTitle || '',
          phone: dbUser.phone || dbUser.whatsapp || '',
          whatsapp: dbUser.whatsapp || dbUser.phone || '',
          active: dbUser.active !== false,
          createdAt: dbUser.created_at || new Date().toISOString()
        };

        if (!userObj.active) {
          return { success: false, error: 'Esta cuenta de usuario se encuentra desactivada. Contacte al Administrador.' };
        }

        // Update local cache
        const localList = getLocalUserAccounts();
        const existingIdx = localList.findIndex(u => u.username.toLowerCase() === userObj.username.toLowerCase());
        if (existingIdx >= 0) {
          localList[existingIdx] = userObj;
        } else {
          localList.push(userObj);
        }
        saveLocalUserAccounts(localList);
        saveCurrentUser(userObj);

        return { success: true, user: userObj };
      }
    }
  } catch (err) {
    console.warn('Supabase auth attempt offline, checking local registry:', err);
  }

  // 2. Fallback to local accounts
  const accounts = getLocalUserAccounts();
  const user = accounts.find(u => 
    u.username.toLowerCase() === cleanId ||
    u.username.toLowerCase().replace(/\s+/g, '') === compactId ||
    u.email.toLowerCase() === cleanId
  );

  if (!user) {
    // Check if it's the requested default credentials
    if (cleanId === 'admin_master' || cleanId === 'admin@mvlmaquinaria.com') {
      if (cleanPass === 'Chevropar#1970') {
        const master = INITIAL_USER_ACCOUNTS[0];
        saveCurrentUser(master);
        return { success: true, user: master };
      }
    }
    if (cleanId === 'haroldo90' || cleanId === 'haroldo90@hotmail.com') {
      if (cleanPass === 'Chevropar#1970') {
        const haroldo = INITIAL_USER_ACCOUNTS[1];
        saveCurrentUser(haroldo);
        return { success: true, user: haroldo };
      }
    }
    if (cleanId === 'jordan 90' || compactId === 'jordan90' || cleanId === 'jordan90@mvlmaquinaria.com') {
      if (cleanPass === 'Chevropar#1970') {
        const jordan = INITIAL_USER_ACCOUNTS.find(u => u.username === 'jordan 90') || INITIAL_USER_ACCOUNTS[4];
        saveCurrentUser(jordan);
        return { success: true, user: jordan };
      }
    }
    if (cleanId === 'ltorres.mvl' || cleanId === 'ltorres.mvl@gmail.com') {
      if (cleanPass === 'Mvl2026') {
        const leo = INITIAL_USER_ACCOUNTS.find(u => u.username === 'ltorres.mvl')!;
        saveCurrentUser(leo);
        return { success: true, user: leo };
      }
    }
    if (cleanId === 'mramirez.mvl' || cleanId === 'mramirez.mvl@gmail.com') {
      if (cleanPass === 'Mvl2026') {
        const marco = INITIAL_USER_ACCOUNTS.find(u => u.username === 'mramirez.mvl')!;
        saveCurrentUser(marco);
        return { success: true, user: marco };
      }
    }
    if (cleanId === 'rgarciamvl' || cleanId === 'rgarciamvl@gmail.com') {
      if (cleanPass === 'Mvlricardo') {
        const ricardo = INITIAL_USER_ACCOUNTS.find(u => u.username === 'rgarciamvl')!;
        saveCurrentUser(ricardo);
        return { success: true, user: ricardo };
      }
    }
    return { success: false, error: 'No se encontró ninguna cuenta con ese usuario o correo.' };
  }

  // Auto-heal verified partner active status if previously deactivated in stale local cache
  if (
    !user.active &&
    (user.username === 'ltorres.mvl' ||
      user.email?.toLowerCase() === 'ltorres.mvl@gmail.com' ||
      user.username === 'mramirez.mvl' ||
      user.username === 'rgarciamvl')
  ) {
    user.active = true;
    const localList = getLocalUserAccounts();
    const idx = localList.findIndex(
      u => u.username === user.username || (user.email && u.email?.toLowerCase() === user.email.toLowerCase())
    );
    if (idx >= 0) {
      localList[idx].active = true;
      saveLocalUserAccounts(localList);
    }
  }

  if (user.password !== cleanPass) {
    return { success: false, error: 'Contraseña incorrecta. Verifique sus credenciales.' };
  }

  if (!user.active) {
    return { success: false, error: 'Esta cuenta está dada de baja o inactiva.' };
  }

  const normalizedLocalUser: UserAccount = {
    ...user,
    role: normalizeUserRole(user.role)
  };
  saveCurrentUser(normalizedLocalUser);
  return { success: true, user: normalizedLocalUser };
}

/**
 * Re-verify the currently logged-in user's role and active status directly against Supabase
 * so any role change (e.g. admin -> coordinador) or deactivation takes effect immediately.
 */
export async function refreshCurrentUserFromSupabase(
  current: UserAccount
): Promise<{ user: UserAccount | null; revoked?: boolean; changed?: boolean }> {
  try {
    const safeUsername = (current.username || '').replace(/[,()"'\\]/g, '').trim();
    const safeId = (current.id || '').replace(/[,()"'\\]/g, '').trim();
    const filters: string[] = [];
    if (safeId) filters.push(`id.eq.${safeId}`);
    if (safeUsername) filters.push(`username.ilike.${safeUsername}`);
    if (filters.length === 0) return { user: current, changed: false };

    const { data, error } = await supabase
      .from('user_accounts')
      .select('*')
      .or(filters.join(','))
      .limit(1);

    if (error || !data || data.length === 0) {
      return { user: current, changed: false };
    }

    const row = data[0];
    if (row.active === false) {
      return { user: null, revoked: true, changed: true };
    }

    const freshRole = normalizeUserRole(row.role);
    const freshUser: UserAccount = {
      ...current,
      id: row.id || current.id,
      name: row.name || row.full_name || current.name,
      username: row.username || current.username,
      email: row.email || current.email,
      role: freshRole,
      customJobTitle: row.custom_job_title || row.customJobTitle || current.customJobTitle || '',
      phone: row.phone || current.phone || '',
      whatsapp: row.whatsapp || current.whatsapp || '',
      active: row.active !== false,
      createdAt: row.created_at || current.createdAt
    };

    const changed =
      normalizeUserRole(current.role) !== freshRole ||
      current.name !== freshUser.name ||
      current.active !== freshUser.active;

    if (changed) {
      saveCurrentUser(freshUser);
      const localList = getLocalUserAccounts();
      const idx = localList.findIndex(
        u => u.id === freshUser.id || u.username.toLowerCase() === freshUser.username.toLowerCase()
      );
      if (idx >= 0) {
        localList[idx] = freshUser;
        saveLocalUserAccounts(localList);
      }
    }

    return { user: freshUser, changed };
  } catch (err) {
    console.warn('Could not refresh current user role from Supabase:', err);
    return { user: current, changed: false };
  }
}

/**
 * Register or update an employee user account in local storage and Supabase
 */
export async function saveUserAccount(account: UserAccount): Promise<{ success: boolean; error?: string }> {
  try {
    const list = getLocalUserAccounts();
    const idx = list.findIndex(u => u.id === account.id || u.username.toLowerCase() === account.username.toLowerCase());
    if (idx >= 0) {
      list[idx] = account;
    } else {
      list.push(account);
    }
    saveLocalUserAccounts(list);

    // Sync to Supabase
    const dbPayload = {
      id: account.id,
      name: account.name,
      username: account.username,
      email: account.email,
      password: account.password || 'Chevropar#1970',
      role: account.role,
      custom_job_title: account.customJobTitle || '',
      phone: account.phone || '',
      whatsapp: account.whatsapp || account.phone || '',
      active: account.active,
      created_at: account.createdAt || new Date().toISOString()
    };

    const { error } = await supabase
      .from('user_accounts')
      .upsert([dbPayload], { onConflict: 'username' });

    if (error) {
      console.warn('Warning syncing user_accounts to Supabase:', error.message);
    }

    return { success: true };
  } catch (err: any) {
    console.error('Error saving user account:', err);
    return { success: false, error: err.message };
  }
}

/**
 * Generate formatted WhatsApp credential sharing link
 */
export function generateWhatsAppCredentialLink(account: UserAccount, systemUrl?: string): string {
  const url = systemUrl || 'https://mvl-nine.vercel.app/';
  const roleName = 
    account.role === 'admin' ? '👑 Administrador (Socio)' :
    account.role === 'coordinator' ? '💼 Coordinador / Ventas' :
    account.role === 'accounting' ? '📊 Contabilidad & SAT' :
    account.role === 'technician' ? '🛠️ Técnico de Campo' : '🏢 Cliente Industrial';

  const cleanPhone = (account.whatsapp || account.phone || '').replace(/[^0-9]/g, '');

  const message = 
`*MVL CONTROL INDUSTRIAL - CREDENCIALES DE ACCESO*
Hola *${account.name}*, se han activado tus credenciales para la plataforma de gestión MVL:

🌐 *Enlace directo al sistema:*
${url}

👤 *Usuario:* ${account.username}
📧 *Correo:* ${account.email}
🔑 *Contraseña:* ${account.password || 'Chevropar#1970'}
💼 *Rol Asignado:* ${roleName} ${account.customJobTitle ? `(${account.customJobTitle})` : ''}

_Haz clic en el enlace ${url} para ingresar con tu usuario o correo electrónico._`;

  const encoded = encodeURIComponent(message);
  return cleanPhone 
    ? `https://wa.me/${cleanPhone.length <= 10 ? '52' + cleanPhone : cleanPhone}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}

/**
 * Complete Supabase SQL Script to create all tables, RLS policies, and seed users
 */
export const SUPABASE_SETUP_SQL = `-- ============================================================================
-- MVL CONTROL Y MANTENIMIENTO INDUSTRIAL - ESQUEMA COMPLETO PARA SUPABASE
-- Proyecto: mvl@appdesignproyectos.com's Project (vquibpskgoxtzaiphkac)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. USUARIOS Y CUENTAS DE ACCESO
CREATE TABLE IF NOT EXISTS public.user_accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  username TEXT UNIQUE NOT NULL,
  email TEXT NOT NULL,
  password TEXT NOT NULL DEFAULT 'Chevropar#1970',
  role TEXT NOT NULL DEFAULT 'technician',
  custom_job_title TEXT,
  phone TEXT,
  whatsapp TEXT,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.user_accounts (id, name, username, email, password, role, custom_job_title, phone, whatsapp, active)
VALUES
  ('usr_master', 'Administrador Maestro MVL', 'admin_master', 'admin@mvlmaquinaria.com', 'Chevropar#1970', 'admin', 'Administrador Maestro', '5624222449', '5624222449', true),
  ('usr_haroldo', 'Harold Anguiano Morales', 'haroldo90', 'haroldo90@hotmail.com', 'Chevropar#1970', 'admin', 'Administrador General', '5624222449', '5624222449', true),
  ('usr_jordan90', 'Jordan 90', 'jordan 90', 'jordan90@mvlmaquinaria.com', 'Chevropar#1970', 'admin', 'Administrador General', '5624222449', '5624222449', true)
ON CONFLICT (username) DO NOTHING;

-- 2. FIRMAS CORPORATIVAS POR USUARIO
CREATE TABLE IF NOT EXISTS public.user_signatures (
  username TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  department TEXT DEFAULT 'Departamento ventas',
  branch TEXT DEFAULT 'Sucursal León, Gto',
  address TEXT DEFAULT 'Calle Jose Perez Marañon 118 col. San Jose del Consuelo II CP 37217',
  mobile TEXT DEFAULT '',
  email TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  web TEXT DEFAULT 'www.mvl.solutions',
  facebook TEXT DEFAULT '@MVLCONTROL',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. PERSONAL / STAFF
CREATE TABLE IF NOT EXISTS public.staff (
  id TEXT PRIMARY KEY DEFAULT ('stf_' || uuid_generate_v4()),
  name TEXT NOT NULL,
  username TEXT UNIQUE,
  password TEXT DEFAULT 'Chevropar#1970',
  email TEXT NOT NULL DEFAULT '',
  phone TEXT,
  whatsapp TEXT,
  role TEXT NOT NULL DEFAULT 'technician',
  custom_job_title TEXT,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. CLIENTES, PLANTAS Y CONTACTOS
CREATE TABLE IF NOT EXISTS public.clients (
  id TEXT PRIMARY KEY DEFAULT ('cli_' || uuid_generate_v4()),
  name TEXT NOT NULL,
  company_name TEXT,
  rfc TEXT,
  email TEXT,
  phone TEXT,
  whatsapp TEXT,
  address TEXT,
  postal_code TEXT,
  city TEXT,
  giro TEXT,
  industry_giro TEXT,
  is_independent BOOLEAN DEFAULT false,
  plants JSONB DEFAULT '[]'::jsonb,
  contacts JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. EQUIPOS Y MAQUINARIA
CREATE TABLE IF NOT EXISTS public.equipment (
  id TEXT PRIMARY KEY DEFAULT ('eq_' || uuid_generate_v4()),
  client_id TEXT,
  plant_id TEXT,
  name TEXT NOT NULL,
  brand TEXT NOT NULL DEFAULT '',
  model TEXT DEFAULT '',
  serial_number TEXT,
  capacity TEXT,
  voltage TEXT,
  oil_type TEXT,
  filters_required TEXT,
  type TEXT DEFAULT 'compresor',
  mode TEXT DEFAULT 'venta',
  status TEXT DEFAULT 'active',
  last_maintenance TEXT,
  next_maintenance TEXT,
  engine_hours NUMERIC DEFAULT 0,
  data_plate_photo_url TEXT,
  manual_pdf_url TEXT,
  telemetry JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. INVENTARIO Y REFACCIONES
CREATE TABLE IF NOT EXISTS public.inventory (
  id TEXT PRIMARY KEY DEFAULT ('inv_' || uuid_generate_v4()),
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  category TEXT DEFAULT 'General',
  brand TEXT,
  part_number TEXT,
  stock NUMERIC DEFAULT 0,
  min_stock NUMERIC DEFAULT 1,
  price NUMERIC(14,2) DEFAULT 0,
  currency TEXT DEFAULT 'MXN',
  unit TEXT DEFAULT 'pza',
  compatible_codes JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. ÓRDENES DE TRABAJO (OT)
CREATE TABLE IF NOT EXISTS public.work_orders (
  id TEXT PRIMARY KEY DEFAULT ('wo_' || uuid_generate_v4()),
  code TEXT UNIQUE NOT NULL,
  equipment_id TEXT,
  client_id TEXT,
  plant_id TEXT,
  type TEXT DEFAULT 'preventive',
  status TEXT DEFAULT 'pending',
  scheduled_date TEXT,
  engine_hours NUMERIC DEFAULT 0,
  assigned_technician_id TEXT,
  assigned_technician_name TEXT,
  checklist JSONB DEFAULT '[]'::jsonb,
  observations TEXT,
  parts_used JSONB DEFAULT '[]'::jsonb,
  signature TEXT,
  signature_name TEXT,
  date_completed TIMESTAMPTZ,
  labor_hours NUMERIC DEFAULT 0,
  labor_cost NUMERIC(14,2) DEFAULT 0,
  approved_by_coordinator BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. COTIZACIONES PRINCIPALES
CREATE TABLE IF NOT EXISTS public.quotes (
  id TEXT PRIMARY KEY DEFAULT ('q_' || uuid_generate_v4()),
  fol_num TEXT UNIQUE NOT NULL,
  client_id TEXT,
  client_name TEXT NOT NULL DEFAULT '',
  client_rfc TEXT,
  plant_name TEXT,
  plant_address TEXT,
  contact_name TEXT,
  contact_role TEXT,
  contact_email TEXT,
  whatsapp TEXT,
  date TEXT,
  valid_until TEXT,
  concept TEXT DEFAULT 'Cotización de Servicio y Refacciones',
  items JSONB DEFAULT '[]'::jsonb,
  items_table JSONB DEFAULT '[]'::jsonb,
  subtotal NUMERIC(14,2) DEFAULT 0,
  vat NUMERIC(14,2) DEFAULT 0,
  tax NUMERIC(14,2) DEFAULT 0,
  total NUMERIC(14,2) DEFAULT 0,
  currency TEXT DEFAULT 'MXN',
  status TEXT DEFAULT 'draft',
  quote_category TEXT DEFAULT 'standard',
  agent_name TEXT,
  delivery_lead_time TEXT,
  commercial_conditions TEXT,
  scope_notes TEXT,
  issuer_partner_id TEXT,
  issuer_partner_name TEXT,
  issuer_partner_rfc TEXT,
  issuer_partner_business_name TEXT,
  issuer_partner_address TEXT,
  issuer_partner_phone TEXT,
  agent_signature_url TEXT,
  issuer_signature_url TEXT,
  corporate_signature JSONB,
  equipment_details JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. COTIZACIONES II / INDUSTRIALES
CREATE TABLE IF NOT EXISTS public.quotes_ii (
  id TEXT PRIMARY KEY DEFAULT ('q_ii_' || uuid_generate_v4()),
  fol_num TEXT UNIQUE NOT NULL,
  client_id TEXT,
  client_name TEXT NOT NULL DEFAULT '',
  client_rfc TEXT,
  plant_name TEXT,
  contact_name TEXT,
  contact_email TEXT,
  date TEXT,
  valid_until TEXT,
  concept TEXT NOT NULL DEFAULT '',
  subtotal NUMERIC(14,2) DEFAULT 0,
  tax NUMERIC(14,2) DEFAULT 0,
  total NUMERIC(14,2) DEFAULT 0,
  currency TEXT DEFAULT 'MXN',
  status TEXT DEFAULT 'pendiente_revision',
  quote_category TEXT DEFAULT 'personalizado',
  agent_name TEXT,
  delivery_lead_time TEXT,
  commercial_conditions TEXT,
  scope_notes TEXT,
  issuer_partner_id TEXT,
  issuer_partner_name TEXT,
  issuer_partner_rfc TEXT,
  issuer_partner_business_name TEXT,
  issuer_partner_address TEXT,
  issuer_partner_phone TEXT,
  agent_signature_url TEXT,
  issuer_signature_url TEXT,
  corporate_signature JSONB,
  equipment_details JSONB DEFAULT '{}'::jsonb,
  items_table JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. KITS DE CLIENTES
CREATE TABLE IF NOT EXISTS public.customer_kits (
  id TEXT PRIMARY KEY DEFAULT ('kit_' || uuid_generate_v4()),
  client_id TEXT,
  client_name TEXT NOT NULL DEFAULT '',
  plant_name TEXT DEFAULT '',
  equipment_model TEXT DEFAULT '',
  serial_number TEXT DEFAULT '',
  brand TEXT DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  part_number TEXT DEFAULT '',
  price NUMERIC(14,2) DEFAULT 0,
  currency TEXT DEFAULT 'MXN',
  unit TEXT DEFAULT 'pza',
  lead_time TEXT DEFAULT 'Inmediata',
  in_stock BOOLEAN DEFAULT true,
  stock_qty NUMERIC DEFAULT 0,
  kit_category TEXT DEFAULT 'preventivo_2k',
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. CONTROL DE GASTOS
CREATE TABLE IF NOT EXISTS public.expense_control (
  id TEXT PRIMARY KEY,
  project_description TEXT NOT NULL,
  client_name TEXT NOT NULL,
  agent_name TEXT NOT NULL,
  invoice_date TEXT,
  invoice_number TEXT,
  payment_date TEXT,
  tax NUMERIC(14,2) DEFAULT 0,
  subtotal NUMERIC(14,2) DEFAULT 0,
  client_payment NUMERIC(14,2) DEFAULT 0,
  expenses NUMERIC(14,2) DEFAULT 0,
  utility NUMERIC(14,2) DEFAULT 0,
  savings NUMERIC(14,2) DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. ÓRDENES DE COMPRA
CREATE TABLE IF NOT EXISTS public.purchase_orders (
  id TEXT PRIMARY KEY,
  order_number TEXT,
  code TEXT NOT NULL,
  date TEXT NOT NULL,
  concept TEXT NOT NULL,
  utility NUMERIC(14,2) DEFAULT 0,
  savings NUMERIC(14,2) DEFAULT 0,
  utility_after_savings NUMERIC(14,2) DEFAULT 0,
  marco_percent NUMERIC(5,2) DEFAULT 60,
  victor_percent NUMERIC(5,2) DEFAULT 20,
  leo_percent NUMERIC(5,2) DEFAULT 20,
  riky_percent NUMERIC(5,2) DEFAULT 0,
  marco_amount NUMERIC(14,2) DEFAULT 0,
  victor_amount NUMERIC(14,2) DEFAULT 0,
  leo_amount NUMERIC(14,2) DEFAULT 0,
  riky_amount NUMERIC(14,2) DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. CATÁLOGO MAESTRO
CREATE TABLE IF NOT EXISTS public.catalog_categories (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  scope VARCHAR(50) NOT NULL,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  display_order INTEGER DEFAULT 0 NOT NULL,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.catalog_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  type VARCHAR(50) DEFAULT 'part' NOT NULL,
  item_code VARCHAR(100) NOT NULL,
  name_or_model VARCHAR(255) NOT NULL,
  description TEXT,
  brand VARCHAR(100) DEFAULT 'Multimarca',
  category VARCHAR(255) DEFAULT 'General',
  subcategory VARCHAR(255),
  price NUMERIC(14,2) DEFAULT 0.00 NOT NULL,
  currency VARCHAR(10) DEFAULT 'MXN' NOT NULL,
  stock INTEGER DEFAULT 0 NOT NULL,
  min_stock INTEGER DEFAULT 1 NOT NULL,
  unit VARCHAR(50) DEFAULT 'pza' NOT NULL,
  client_name VARCHAR(255) DEFAULT 'General / Todos',
  equipment_model VARCHAR(255),
  serial_number VARCHAR(100),
  capacity VARCHAR(100),
  voltage VARCHAR(100),
  location VARCHAR(255) DEFAULT 'Almacén Central',
  delivery_time VARCHAR(100) DEFAULT 'Inmediata (Stock)',
  is_active BOOLEAN DEFAULT true NOT NULL,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'general',
  target_role TEXT DEFAULT 'all',
  quote_fol_num TEXT,
  read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. RLS Y POLÍTICAS EN TODAS LAS TABLAS
DO $$
DECLARE
  t TEXT;
  tables TEXT[] := ARRAY[
    'user_accounts', 'user_signatures', 'staff', 'clients', 'equipment',
    'inventory', 'work_orders', 'quotes', 'quotes_ii', 'customer_kits',
    'expense_control', 'purchase_orders', 'catalog_categories', 'catalog_items',
    'notifications'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);
    EXECUTE format('DROP POLICY IF EXISTS "Permitir todo en %I" ON public.%I;', t, t);
    EXECUTE format('CREATE POLICY "Permitir todo en %I" ON public.%I FOR ALL USING (true) WITH CHECK (true);', t, t);
  END LOOP;
END $$;

-- 15. BUCKET PÚBLICO PARA LOGO DE FACEBOOK (face/logoface.png)
-- Al ser bucket público, no requiere política SELECT de listado.
INSERT INTO storage.buckets (id, name, public)
VALUES ('face', 'face', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "Lectura publica bucket face" ON storage.objects;

-- 16. REALTIME EN TABLAS CLAVE
DO $$
DECLARE
  t TEXT;
  rt_tables TEXT[] := ARRAY['clients', 'equipment', 'staff', 'user_accounts', 'user_signatures', 'quotes', 'quotes_ii', 'notifications'];
BEGIN
  FOREACH t IN ARRAY rt_tables LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I;', t);
    EXCEPTION
      WHEN duplicate_object THEN NULL;
      WHEN undefined_object THEN NULL;
    END;
  END LOOP;
END $$;
`;

