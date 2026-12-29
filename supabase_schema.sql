-- ============================================================================
-- MVL CONTROL Y MANTENIMIENTO INDUSTRIAL - ESQUEMA COMPLETO PARA SUPABASE
-- Proyecto: mvl@appdesignproyectos.com's Project (vquibpskgoxtzaiphkac)
-- ============================================================================
-- Ejecuta este script completo en el SQL Editor de Supabase.
-- Es 100% idempotente: puedes ejecutarlo en una base nueva o existente sin errores.
-- ============================================================================

-- 1. EXTENSIONES REQUERIDAS
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 2. TABLA DE USUARIOS Y CUENTAS DE ACCESO (user_accounts)
CREATE TABLE IF NOT EXISTS public.user_accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  username TEXT UNIQUE NOT NULL,
  email TEXT NOT NULL,
  password TEXT NOT NULL DEFAULT 'Chevropar#1970',
  role TEXT NOT NULL DEFAULT 'technician', -- 'admin', 'coordinator', 'accounting', 'technician', 'client', 'sales'
  custom_job_title TEXT,
  phone TEXT,
  whatsapp TEXT,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Semilla de administradores principales
INSERT INTO public.user_accounts (id, name, username, email, password, role, custom_job_title, phone, whatsapp, active)
VALUES
  ('usr_master', 'Administrador Maestro MVL', 'admin_master', 'admin@mvlmaquinaria.com', 'Chevropar#1970', 'admin', 'Administrador Maestro', '5624222449', '5624222449', true),
  ('usr_haroldo', 'Harold Anguiano Morales', 'haroldo90', 'haroldo90@hotmail.com', 'Chevropar#1970', 'admin', 'Administrador General', '5624222449', '5624222449', true),
  ('usr_jordan90', 'Jordan 90', 'jordan 90', 'jordan90@mvlmaquinaria.com', 'Chevropar#1970', 'admin', 'Administrador General', '5624222449', '5624222449', true)
ON CONFLICT (username) DO NOTHING;

-- 3. TABLA DE FIRMAS CORPORATIVAS POR USUARIO (user_signatures)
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

-- 4. TABLA DE PERSONAL / STAFF (staff)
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

-- 5. TABLA DE CLIENTES, PLANTAS Y CONTACTOS (clients)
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

ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS postal_code TEXT;
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS giro TEXT;
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS industry_giro TEXT;
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS is_independent BOOLEAN DEFAULT false;
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS plants JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS contacts JSONB DEFAULT '[]'::jsonb;

-- 6. TABLA DE EQUIPOS Y MAQUINARIA (equipment)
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

ALTER TABLE public.equipment ADD COLUMN IF NOT EXISTS voltage TEXT;
ALTER TABLE public.equipment ADD COLUMN IF NOT EXISTS filters_required TEXT;
ALTER TABLE public.equipment ADD COLUMN IF NOT EXISTS type TEXT DEFAULT 'compresor';
ALTER TABLE public.equipment ADD COLUMN IF NOT EXISTS mode TEXT DEFAULT 'venta';
ALTER TABLE public.equipment ADD COLUMN IF NOT EXISTS data_plate_photo_url TEXT;
ALTER TABLE public.equipment ADD COLUMN IF NOT EXISTS manual_pdf_url TEXT;
ALTER TABLE public.equipment ADD COLUMN IF NOT EXISTS telemetry JSONB DEFAULT '{}'::jsonb;

-- 7. TABLA DE INVENTARIO Y REFACCIONES (inventory)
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

-- 8. TABLA DE ÓRDENES DE TRABAJO (work_orders)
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

-- 9. TABLA DE COTIZACIONES PRINCIPALES (quotes)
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

ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS client_rfc TEXT;
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS plant_name TEXT;
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS plant_address TEXT;
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS contact_name TEXT;
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS contact_role TEXT;
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS contact_email TEXT;
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS whatsapp TEXT;
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS quote_date TEXT;
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS date TEXT;
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS valid_until TEXT;
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS concept TEXT;
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS items JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS items_table JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS vat NUMERIC(14,2) DEFAULT 0;
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS tax NUMERIC(14,2) DEFAULT 0;
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS currency TEXT DEFAULT 'MXN';
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS quote_category TEXT DEFAULT 'standard';
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS agent_name TEXT;
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS delivery_lead_time TEXT;
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS commercial_conditions TEXT;
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS scope_notes TEXT;
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS issuer_partner_id TEXT;
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS issuer_partner_name TEXT;
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS issuer_partner_rfc TEXT;
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS issuer_partner_business_name TEXT;
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS issuer_partner_address TEXT;
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS issuer_partner_phone TEXT;
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS agent_signature_url TEXT;
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS issuer_signature_url TEXT;
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS corporate_signature JSONB;
ALTER TABLE public.quotes ADD COLUMN IF NOT EXISTS equipment_details JSONB DEFAULT '{}'::jsonb;

-- 10. TABLA DE COTIZACIONES II / INDUSTRIALES (quotes_ii)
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

ALTER TABLE public.quotes_ii ADD COLUMN IF NOT EXISTS corporate_signature JSONB;
ALTER TABLE public.quotes_ii ADD COLUMN IF NOT EXISTS equipment_details JSONB DEFAULT '{}'::jsonb;

-- 11. TABLA DE KITS DE CLIENTES (customer_kits)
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

-- 12. TABLA DE CONTROL DE GASTOS (expense_control)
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

-- 13. TABLA DE ÓRDENES DE COMPRA / REPARTO DE UTILIDADES (purchase_orders)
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

-- 14. TABLAS DE CATÁLOGO MAESTRO (catalog_categories y catalog_items)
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

-- 14B. TABLA DE OPCIONES PERSONALIZADAS DE CATÁLOGO (custom_catalog_options)
-- Guarda al vuelo marcas, tiempos de entrega, conceptos, capacidades, voltajes y unidades creadas desde Cotizaciones con Enter.
CREATE TABLE IF NOT EXISTS public.custom_catalog_options (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL, -- 'brand', 'delivery_time', 'concept', 'unit', 'capacity', 'voltage', 'plant', 'contact', 'electrical_material'
  label TEXT NOT NULL,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (category, label)
);

-- 14C. TABLA DE NOTIFICACIONES EN TIEMPO REAL (notifications)
CREATE TABLE IF NOT EXISTS public.notifications (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'general',
  target_role TEXT DEFAULT 'all',
  target_username TEXT,
  created_by_username TEXT,
  created_by_name TEXT,
  quote_fol_num TEXT,
  read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS target_username TEXT;
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS created_by_username TEXT;
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS created_by_name TEXT;

CREATE TABLE IF NOT EXISTS public.app_notifications (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'general',
  read BOOLEAN NOT NULL DEFAULT false,
  quote_fol_num TEXT,
  quote_id TEXT,
  client_name TEXT,
  total NUMERIC(14,2),
  currency TEXT DEFAULT 'MXN',
  created_by_username TEXT,
  created_by_name TEXT,
  target_role TEXT DEFAULT 'all',
  target_username TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14D. TABLA DE SOCIOS EMISORES DE COTIZACIONES (issuer_partners)
CREATE TABLE IF NOT EXISTS public.issuer_partners (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  business_name TEXT NOT NULL,
  rfc TEXT NOT NULL,
  tax_regime TEXT DEFAULT '612 - Personas Físicas con Actividades Empresariales y Profesionales',
  address TEXT DEFAULT 'José Pérez Marañón #118 B, San José del Consuelo II, León, Gto.',
  phone TEXT DEFAULT '477-710-9900',
  email TEXT DEFAULT 'administracion@mvlmaquinaria.com',
  logo_url TEXT,
  digital_signature_url TEXT,
  role_description TEXT DEFAULT 'Socio Emisor MVL',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Asegurar que existan todas las columnas si la tabla ya existía previamente
ALTER TABLE public.issuer_partners ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE public.issuer_partners ADD COLUMN IF NOT EXISTS business_name TEXT;
ALTER TABLE public.issuer_partners ADD COLUMN IF NOT EXISTS rfc TEXT;
ALTER TABLE public.issuer_partners ADD COLUMN IF NOT EXISTS tax_regime TEXT DEFAULT '612 - Personas Físicas con Actividades Empresariales y Profesionales';
ALTER TABLE public.issuer_partners ADD COLUMN IF NOT EXISTS address TEXT DEFAULT 'José Pérez Marañón #118 B, San José del Consuelo II, León, Gto.';
ALTER TABLE public.issuer_partners ADD COLUMN IF NOT EXISTS phone TEXT DEFAULT '477-710-9900';
ALTER TABLE public.issuer_partners ADD COLUMN IF NOT EXISTS email TEXT DEFAULT 'administracion@mvlmaquinaria.com';
ALTER TABLE public.issuer_partners ADD COLUMN IF NOT EXISTS logo_url TEXT;
ALTER TABLE public.issuer_partners ADD COLUMN IF NOT EXISTS digital_signature_url TEXT;
ALTER TABLE public.issuer_partners ADD COLUMN IF NOT EXISTS role_description TEXT DEFAULT 'Socio Emisor MVL';
ALTER TABLE public.issuer_partners ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();
ALTER TABLE public.issuer_partners ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- Semilla inicial de socios emisores
INSERT INTO public.issuer_partners (id, name, business_name, rfc, tax_regime, address, phone, email, role_description)
VALUES
  (
    'partner_mvl',
    'MVL Maquinaria y Servicios Industriales S.A. de C.V.',
    'MVL MAQUINARIA Y SERVICIOS INDUSTRIALES S.A. DE C.V.',
    'MMS190320TK4',
    '601 - General de Ley Personas Morales',
    'José Pérez Marañón #118 B, San José del Consuelo II, C.P. 37217, León, Guanajuato',
    '477-710-9900',
    'administracion@mvlmaquinaria.com',
    'Razón Social Corporativa / Dirección General'
  ),
  (
    'partner_victor',
    'Ing. Víctor Pedro Ramírez Barrios',
    'VÍCTOR PEDRO RAMÍREZ BARRIOS',
    'RABV891002TF6',
    '612 - Personas Físicas con Actividades Empresariales y Profesionales',
    'José Pérez Marañón #118 B, San José del Consuelo II, C.P. 37217, León, Guanajuato',
    '477-710-9900',
    'victor.ramirez@mvlmaquinaria.com',
    'Socio Fundador / Director de Operaciones'
  )
ON CONFLICT (id) DO NOTHING;

-- 15. HABILITAR ROW LEVEL SECURITY (RLS) Y POLÍTICAS LIMPIAS EN TODAS LAS TABLAS
ALTER TABLE public.user_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_signatures ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.equipment ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.work_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quotes_ii ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issuer_partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_kits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_control ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.catalog_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.catalog_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.custom_catalog_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_notifications ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  t TEXT;
  tables TEXT[] := ARRAY[
    'user_accounts', 'user_signatures', 'staff', 'clients', 'equipment',
    'inventory', 'work_orders', 'quotes', 'quotes_ii', 'issuer_partners', 'customer_kits',
    'expense_control', 'purchase_orders', 'catalog_categories', 'catalog_items',
    'custom_catalog_options', 'notifications', 'app_notifications'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Permitir todo en %I" ON public.%I;', t, t);
    EXECUTE format('CREATE POLICY "Permitir todo en %I" ON public.%I FOR ALL USING (true) WITH CHECK (true);', t, t);
  END LOOP;
END $$;

-- 16. STORAGE BUCKET PÚBLICO PARA LOGO DE FACEBOOK (bucket: face -> logoface.png)
-- Nota: Al ser bucket público, los archivos se sirven por URL directa sin necesitar política SELECT de listado.
INSERT INTO storage.buckets (id, name, public)
VALUES ('face', 'face', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "Lectura publica bucket face" ON storage.objects;

-- 17. HABILITAR REALTIME EN TABLAS CLAVE (SEGURO / IDEMPOTENTE)
DO $$
DECLARE
  t TEXT;
  rt_tables TEXT[] := ARRAY['clients', 'equipment', 'inventory', 'staff', 'user_accounts', 'user_signatures', 'quotes', 'quotes_ii', 'issuer_partners', 'custom_catalog_options', 'notifications', 'app_notifications'];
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

-- ============================================================================
-- FIN DEL SCRIPT SQL COMPLETO PARA SUPABASE - MVL CONTROL INDUSTRIAL
-- ============================================================================

