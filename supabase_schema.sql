-- ============================================================================
-- MVL CONTROL Y MANTENIMIENTO INDUSTRIAL - SUPABASE PostgreSQL SCHEMA
-- ============================================================================
-- Este script SQL completo crea las tablas, índices, políticas RLS y triggers
-- necesarios para sincronizar y persistir toda la información de la aplicación.
-- ============================================================================

-- 1. EXTENSIONES REQUERIDAS
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 2. TABLA DE CLIENTES (clients)
CREATE TABLE IF NOT EXISTS public.clients (
    id TEXT PRIMARY KEY DEFAULT ('cli_' || uuid_generate_v4()),
    name TEXT NOT NULL,
    company_name TEXT,
    rfc TEXT,
    email TEXT,
    phone TEXT,
    whatsapp TEXT,
    city TEXT,
    address TEXT,
    industry_giro TEXT,
    is_independent BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 3. TABLA DE EQUIPOS / MAQUINARIA (equipment)
CREATE TABLE IF NOT EXISTS public.equipment (
    id TEXT PRIMARY KEY DEFAULT ('eq_' || uuid_generate_v4()),
    client_id TEXT REFERENCES public.clients(id) ON DELETE CASCADE,
    plant_id TEXT,
    name TEXT NOT NULL,
    brand TEXT NOT NULL, -- Kaeser, Atlas Copco, Gardner Denver, York, etc.
    model TEXT NOT NULL,
    serial_number TEXT,
    capacity TEXT,
    voltage TEXT,
    oil_type TEXT,
    engine_hours NUMERIC DEFAULT 0,
    status TEXT CHECK (status IN ('active', 'warning', 'maintenance')) DEFAULT 'active',
    last_maintenance TEXT,
    next_maintenance TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 4. TABLA DE INVENTARIO Y REFACCIONES (inventory)
CREATE TABLE IF NOT EXISTS public.inventory (
    id TEXT PRIMARY KEY DEFAULT ('inv_' || uuid_generate_v4()),
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    brand TEXT,
    part_number TEXT,
    stock NUMERIC DEFAULT 0,
    min_stock NUMERIC DEFAULT 1,
    price NUMERIC DEFAULT 0,
    currency TEXT CHECK (currency IN ('MXN', 'USD')) DEFAULT 'MXN',
    unit TEXT DEFAULT 'pza',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 5. TABLA DE PERSONAL / STAFF (staff)
CREATE TABLE IF NOT EXISTS public.staff (
    id TEXT PRIMARY KEY DEFAULT ('stf_' || uuid_generate_v4()),
    name TEXT NOT NULL,
    username TEXT UNIQUE,
    email TEXT NOT NULL,
    phone TEXT,
    whatsapp TEXT,
    role TEXT NOT NULL, -- admin, coordinator, accounting, technician, client, sales
    custom_job_title TEXT,
    active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 6. TABLA DE ÓRDENES DE TRABAJO (work_orders)
CREATE TABLE IF NOT EXISTS public.work_orders (
    id TEXT PRIMARY KEY DEFAULT ('wo_' || uuid_generate_v4()),
    code TEXT UNIQUE NOT NULL,
    equipment_id TEXT REFERENCES public.equipment(id) ON DELETE SET NULL,
    client_id TEXT REFERENCES public.clients(id) ON DELETE SET NULL,
    type TEXT CHECK (type IN ('preventive', 'corrective', 'instalacion', 'predictivo')) DEFAULT 'preventive',
    status TEXT CHECK (status IN ('pending', 'in_progress', 'review', 'completed')) DEFAULT 'pending',
    scheduled_date TEXT,
    engine_hours NUMERIC DEFAULT 0,
    assigned_technician_id TEXT,
    assigned_technician_name TEXT,
    checklist JSONB DEFAULT '[]'::jsonb,
    observations TEXT,
    parts_used JSONB DEFAULT '[]'::jsonb,
    approved_by_coordinator BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 7. TABLA DE COTIZACIONES (quotes - Incluyendo Cotizaciones I y Cotizaciones II)
CREATE TABLE IF NOT EXISTS public.quotes (
    id TEXT PRIMARY KEY DEFAULT ('q_' || uuid_generate_v4()),
    fol_num TEXT UNIQUE NOT NULL,
    client_id TEXT REFERENCES public.clients(id) ON DELETE SET NULL,
    client_name TEXT NOT NULL,
    date TEXT NOT NULL,
    valid_until TEXT,
    concept TEXT NOT NULL,
    subtotal NUMERIC NOT NULL,
    tax NUMERIC NOT NULL,
    total NUMERIC NOT NULL,
    currency TEXT CHECK (currency IN ('MXN', 'USD')) DEFAULT 'MXN',
    status TEXT NOT NULL, -- draft, sent, approved, rejected, pendiente_revision, autorizada
    quote_category TEXT DEFAULT 'standard',
    agent_name TEXT,
    plant_name TEXT,
    client_rfc TEXT,
    contact_name TEXT,
    delivery_lead_time TEXT,
    commercial_conditions TEXT,
    scope_notes TEXT,
    items_table JSONB DEFAULT '[]'::jsonb,
    equipment_details JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 8. HABILITAR ROW LEVEL SECURITY (RLS) EN TODAS LAS TABLAS
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.equipment ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.work_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quotes ENABLE ROW LEVEL SECURITY;

-- 9. CREAR POLÍTICAS DE ACCESO PÚBLICO/AUTORIZADO PARA DESARROLLO Y PRODUCCIÓN
CREATE POLICY "Acceso total anonimo clientes" ON public.clients FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Acceso total anonimo equipos" ON public.equipment FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Acceso total anonimo inventario" ON public.inventory FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Acceso total anonimo staff" ON public.staff FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Acceso total anonimo ordenes" ON public.work_orders FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Acceso total anonimo cotizaciones" ON public.quotes FOR ALL USING (true) WITH CHECK (true);

-- ============================================================================
-- FIN DEL SCRIPT SQL PARA SUPABASE
-- ============================================================================
