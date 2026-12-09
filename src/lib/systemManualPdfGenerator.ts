/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export interface RoleManualSection {
  roleNumber: string;
  roleTitle: string;
  roleSubtitle: string;
  accentColor: [number, number, number];
  completionPercent: number;
  whoUsesIt: string;
  modules: {
    name: string;
    purpose: string;
    steps: string[];
  }[];
}

export const SYSTEM_PROGRESS_PERCENT = 80;

export const DATABASE_TABLES_SUMMARY = [
  {
    table: 'clients',
    label: 'Clientes, Plantas y Contactos',
    description: 'Almacena razones sociales, RFC, giros industriales, direcciones, plantas y contactos clave.'
  },
  {
    table: 'equipment',
    label: 'Maquinaria y Compresores',
    description: 'Registro de marcas, modelos, números de serie, capacidad, horómetros y fechas de mantenimiento.'
  },
  {
    table: 'inventory',
    label: 'Inventario y Refacciones',
    description: 'Catálogo de piezas, códigos, existencias actuales, stock mínimo, precios y monedas (MXN/USD).'
  },
  {
    table: 'staff',
    label: 'Personal y Accesos por Rol',
    description: 'Usuarios autorizados, puestos, correos, teléfonos y asignación de permisos por rol.'
  },
  {
    table: 'work_orders',
    label: 'Órdenes de Trabajo (OT)',
    description: 'Servicios preventivos y correctivos, técnicos asignados, checklists, refacciones y aprobaciones.'
  },
  {
    table: 'quotes',
    label: 'Cotizaciones I y II',
    description: 'Folios, partidas, alcances técnicos, tiempos de entrega, firmas corporativas y estatus de autorización.'
  }
];

export const PROGRESS_BREAKDOWN = [
  {
    area: 'Base de Datos en la Nube (Supabase PostgreSQL)',
    status: 'Configurada y Operativa',
    percent: '90%',
    note: 'Tablas creadas, políticas de seguridad activas y sincronización multidispositivo en tiempo real.'
  },
  {
    area: 'Autenticación, Cuentas y Seguridad por Rol',
    status: 'Operativa',
    percent: '95%',
    note: 'Inicio de sesión por usuario/correo, 5 perfiles independientes y panel adaptable.'
  },
  {
    area: 'Rol 1: Socios / Dirección (10 módulos)',
    status: 'Operativo (En revisión)',
    percent: '85%',
    note: 'Finanzas, personal, CRM, catálogo, inventario, OC, autorizaciones y control de gastos.'
  },
  {
    area: 'Rol 2: Ventas / Coordinación (Cotizaciones I y II, OT)',
    status: 'Operativo (En revisión)',
    percent: '80%',
    note: 'Cotizadores con PDF y firma, kits, catálogo, órdenes de trabajo y agenda.'
  },
  {
    area: 'Rol 3: Contabilidad & Salud Fiscal (SAT)',
    status: 'Operativo (En revisión)',
    percent: '75%',
    note: 'Expediente fiscal MVL, registro de facturación y seguimiento de crédito.'
  },
  {
    area: 'Rol 4: Técnico en Campo',
    status: 'Operativo (Pruebas campo)',
    percent: '80%',
    note: 'Agenda diaria, checklist técnico, fotos Antes/Después y firma táctil del cliente.'
  },
  {
    area: 'Rol 5: Portal de Cliente Industrial',
    status: 'Operativo (En revisión)',
    percent: '75%',
    note: 'Consulta de equipos, historial de servicios, descarga de PDF y reporte de fallas.'
  },
  {
    area: 'Etapa Final (20% Restante): Ajustes con el Cliente',
    status: 'Pendiente de Retroalimentación',
    percent: '0% de 20%',
    note: 'Validación módulo por módulo, ajustes específicos solicitados por MVL y cierre final.'
  }
];

export const SYSTEM_HIGHLIGHTS = [
  {
    title: 'Plataforma Web y Móvil (PWA)',
    desc: 'Funciona desde computadora, tablet o teléfono celular sin instalaciones complicadas, con diseño responsivo.'
  },
  {
    title: 'Base de Datos Cloud Configurada',
    desc: 'Información respaldada en PostgreSQL (Supabase) con sincronización en vivo entre oficinas y técnicos en campo.'
  },
  {
    title: '5 Roles con Permisos Separados',
    desc: 'Cada área ve únicamente los módulos que necesita: Dirección, Ventas/Coordinación, Contabilidad, Técnicos y Clientes.'
  },
  {
    title: 'Documentos PDF Profesionales',
    desc: 'Generación instantánea de cotizaciones con membrete, alcances, firma corporativa y reportes de servicio firmados.'
  },
  {
    title: 'Control de Autorizaciones y Alertas',
    desc: 'Flujo formal donde Ventas cotiza, Dirección revisa/autoriza y el sistema notifica cambios de estatus.'
  },
  {
    title: 'Trazabilidad Operativa Completa',
    desc: 'Conecta cotizaciones, órdenes de trabajo, evidencia fotográfica, descuento automático de inventario y facturación.'
  }
];

export const ROLE_MANUALS: RoleManualSection[] = [
  {
    roleNumber: 'ROL 1',
    roleTitle: 'Socios / Dirección (Administrador)',
    roleSubtitle: 'Control total de finanzas, autorizaciones, personal, inventarios y operación global',
    accentColor: [1, 150, 193], // #0196C1
    completionPercent: 85,
    whoUsesIt: 'Directores, socios y administradores generales de MVL. Además cuenta con selector para supervisar los demás roles.',
    modules: [
      {
        name: '1. Finanzas & Métricas',
        purpose: 'Consultar ingresos, costos, utilidad neta y desempeño mensual de servicios.',
        steps: [
          'Abre el menú lateral (icono de tres líneas) y selecciona "Finanzas & Métricas".',
          'Revisa las tarjetas superiores con ingresos acumulados, costos de refacciones y utilidad neta.',
          'Analiza las gráficas mensuales y el rendimiento de los técnicos en campo.'
        ]
      },
      {
        name: '2. Gestión de Personal',
        purpose: 'Dar de alta empleados, asignar roles y controlar quién tiene acceso activo.',
        steps: [
          'Ingresa a "Gestión de Personal" y haz clic en agregar nuevo integrante.',
          'Captura nombre, usuario, correo, teléfono y selecciona su rol (Admin, Ventas, Contabilidad, Técnico o Cliente).',
          'Usa el botón de estado para activar o suspender un acceso sin perder su historial.'
        ]
      },
      {
        name: '3. CRM Clientes & Plantas',
        purpose: 'Administrar empresas clientes, datos fiscales, plantas físicas y contactos.',
        steps: [
          'Entra a "CRM Clientes & Plantas" para ver o buscar cualquier cliente registrado.',
          'Registra nuevas empresas con su Razón Social, RFC, dirección y giro industrial.',
          'Agrega sus plantas o sucursales y guarda los teléfonos y correos de sus encargados.'
        ]
      },
      {
        name: '4. Marcas & Precios',
        purpose: 'Estandarizar fabricantes de compresores y mantener precios de referencia.',
        steps: [
          'Accede a "Marcas & Precios" para consultar marcas como Kaeser, Atlas Copco o Gardner Denver.',
          'Agrega nuevas marcas o actualiza precios sugeridos para agilizar las cotizaciones.'
        ]
      },
      {
        name: '5. Inventario & Refacciones',
        purpose: 'Controlar existencias de filtros, aceites y refacciones con alertas automáticas.',
        steps: [
          'Revisa el listado general y detecta alertas en amarillo o rojo cuando una pieza baja del stock mínimo.',
          'Registra nuevas refacciones indicando código, categoría, existencia inicial, mínimo y precio.',
          'Al aprobarse una Orden de Trabajo, las piezas usadas por el técnico se descuentan automáticamente.'
        ]
      },
      {
        name: '6. Órdenes de Compra (OC) y Reparto',
        purpose: 'Registrar compras de proyectos, reserva de empresa (20%) y distribución de socios.',
        steps: [
          'Haz clic en "+ Nueva Orden de Compra" y asigna folio, cliente y utilidad bruta del proyecto.',
          'Verifica el cálculo automático del 20% de ahorro MVL y ajusta porcentajes de reparto.',
          'Consulta el libro contable en pantalla con el desglose exacto por socio.'
        ]
      },
      {
        name: '7. Autorización de Cotizaciones',
        purpose: 'Revisar cotizaciones creadas por Ventas antes de su envío definitivo al cliente.',
        steps: [
          'Entra a "Autorización Cotizaciones" para ver las cotizaciones pendientes de revisión.',
          'Abre la vista previa o descarga el PDF para verificar precios, partidas y alcances.',
          'Presiona "Autorizar" para liberarla o "Rechazar" indicando el motivo para que Ventas la corrija.'
        ]
      },
      {
        name: '8. Control de Gastos (Sincronizado en Nube)',
        purpose: 'Llevar el control detallado de gastos por proyecto, facturas e IVA.',
        steps: [
          'Registra el proyecto, cliente, agente responsable, folio de factura y fecha de pago.',
          'Captura subtotal y gastos: el sistema calcula automáticamente el IVA (16%), utilidad y ahorro.',
          'Todo registro queda guardado y sincronizado automáticamente en la base de datos en la nube.'
        ]
      },
      {
        name: '9. Notificaciones y Guía / Manual',
        purpose: 'Revisar alertas recientes del sistema y consultar guías de apoyo.',
        steps: [
          'Consulta "Notificaciones" para ver avisos de nuevas cotizaciones o solicitudes pendientes.',
          'Abre "Guía / Manual" cuando necesites repasar instrucciones o descargar este manual en PDF.'
        ]
      }
    ]
  },
  {
    roleNumber: 'ROL 2',
    roleTitle: 'Ventas / Coordinador Operativo',
    roleSubtitle: 'Cotizaciones comerciales e industriales, kits de clientes, catálogo, agenda y Órdenes de Trabajo',
    accentColor: [217, 119, 6], // Amber-600
    completionPercent: 80,
    whoUsesIt: 'Asesores comerciales, ejecutivos de ventas y coordinadores de servicio técnico.',
    modules: [
      {
        name: '1. Panel Comercial & Prioridades',
        purpose: 'Tener un resumen inmediato de cotizaciones abiertas, ventas cerradas y solicitudes.',
        steps: [
          'Al entrar al panel revisa los indicadores principales de cotizaciones activas y autorizadas.',
          'Usa los accesos rápidos para solicitar validaciones fiscales o seguimiento comercial.'
        ]
      },
      {
        name: '2. Cotizaciones & Ventas (Módulo Estándar)',
        purpose: 'Crear cotizaciones formales en MXN o USD con envío rápido por PDF, correo o WhatsApp.',
        steps: [
          'Selecciona al cliente (o regístralo al momento), el socio emisor de factura y confirma tu nombre como asesor.',
          'Agrega partidas manualmente o desde el catálogo, redacta alcances y firma digitalmente.',
          'Guarda para enviar a autorización de Dirección; una vez lista, descarga el PDF o envíalo por correo/WhatsApp.'
        ]
      },
      {
        name: '3. Cotizaciones II (Industrial con Plantillas)',
        purpose: 'Generar cotizaciones técnicas especializadas (preventivos, motores, LCD o formato libre).',
        steps: [
          'Elige una plantilla base y personaliza concepto, partidas, tiempos de entrega y alcances.',
          'Verifica el socio emisor (quien factura) y el asesor responsable (quien cotiza), que funcionan de forma independiente.',
          'Verifica tu firma corporativa, guarda la cotización y descarga el PDF oficial desde el historial.'
        ]
      },
      {
        name: '4. Kit de Clientes',
        purpose: 'Agrupar las refacciones habituales de cada cliente o compresor para cotizar más rápido.',
        steps: [
          'Selecciona el cliente y consulta o crea sus kits preventivos (filtros, aceites, separadores).',
          'Importa o edita partidas del kit para tener precios y códigos siempre listos.'
        ]
      },
      {
        name: '5. Catálogo de Equipos y Refacciones',
        purpose: 'Consultar precios maestros, gestionar categorías e importar listas desde Excel.',
        steps: [
          'Usa el buscador para encontrar rápidamente cualquier equipo o número de parte.',
          'Agrega productos individuales o utiliza la carga masiva desde archivo Excel cuando actualices listas.'
        ]
      },
      {
        name: '6. Historial de Cotizaciones y Autorizaciones',
        purpose: 'Dar seguimiento al estatus de cada folio (pendiente, autorizada, rechazada) y editarlas.',
        steps: [
          'Filtra por cliente, folio o estatus para localizar una cotización previa.',
          'Si Dirección solicitó cambios, haz clic en "Editar", ajusta los datos y vuelve a enviarla.'
        ]
      },
      {
        name: '7. Órdenes de Trabajo (OT)',
        purpose: 'Programar servicios a técnicos en campo, revisar reportes terminados y cerrar órdenes.',
        steps: [
          'Crea una nueva OT seleccionando cliente, equipo, tipo de servicio, fecha y técnico asignado.',
          'Monitorea las pestañas: Pendientes, En Progreso, Por Aprobar y Finalizadas.',
          'Cuando el técnico concluya, revisa sus fotos y firma del cliente y presiona "Aprobar y Cerrar OT".'
        ]
      },
      {
        name: '8. Agenda de Visitas y Notificaciones',
        purpose: 'Organizar visitas comerciales o técnicas y revisar alertas de autorizaciones.',
        steps: [
          'Registra nuevas citas indicando cliente, fecha y motivo de la visita.',
          'Revisa la sección de Notificaciones para enterarte al instante cuando Dirección autorice una cotización.'
        ]
      }
    ]
  },
  {
    roleNumber: 'ROL 3',
    roleTitle: 'Contabilidad & Salud Fiscal (SAT)',
    roleSubtitle: 'Control documental ante el SAT, emisión de facturas y vigencia de créditos',
    accentColor: [16, 185, 129], // Emerald-500
    completionPercent: 75,
    whoUsesIt: 'Área contable, administración fiscal y responsables de facturación y cobranza.',
    modules: [
      {
        name: '1. Expediente Fiscal MVL',
        purpose: 'Mantener al día los documentos fiscales obligatorios de la empresa.',
        steps: [
          'Ingresa a "Expediente Fiscal MVL" y revisa si existe alguna alerta de documento vencido o faltante.',
          'Registra documentos como Constancia de Situación Fiscal (CSF), Opinión SAT, Acta Constitutiva o Pólizas.',
          'Confirma que el semáforo superior cambie a verde ("Expediente Fiscal al Día").'
        ]
      },
      {
        name: '2. Facturación & Cotizaciones',
        purpose: 'Registrar facturas emitidas a partir de cotizaciones u órdenes autorizadas.',
        steps: [
          'Consulta el listado de cotizaciones listas para facturación.',
          'Captura el folio de factura (por ejemplo FAC-2026-090) y haz clic en emitir/registrar.',
          'El sistema calcula automáticamente la fecha de vencimiento según los días de crédito.'
        ]
      },
      {
        name: '3. Clientes SAT & Crédito',
        purpose: 'Consultar rápidamente el RFC, razón social y condiciones de crédito de cada cliente.',
        steps: [
          'Abre la pestaña "Clientes SAT & Crédito" para verificar datos fiscales antes de timbrar.',
          'Revisa plazos de pago y vigencias de crédito para dar seguimiento oportuno a cobranza.'
        ]
      }
    ]
  },
  {
    roleNumber: 'ROL 4',
    roleTitle: 'Técnico en Campo',
    roleSubtitle: 'Ejecución de servicios en planta con checklist, evidencia fotográfica y firma digital',
    accentColor: [79, 70, 229], // Indigo-600
    completionPercent: 80,
    whoUsesIt: 'Ingenieros y técnicos de servicio que atienden compresores en instalaciones del cliente.',
    modules: [
      {
        name: '1. Mi Agenda de Trabajo',
        purpose: 'Consultar las órdenes asignadas del día, dirección de planta y datos del equipo.',
        steps: [
          'Abre "Mi Agenda de Trabajo" desde tu celular o tablet al iniciar tu jornada.',
          'Verifica el cliente, modelo del compresor, número de serie y tipo de servicio asignado.',
          'Al llegar a la planta, presiona el botón "Iniciar Servicio" para activar el reporte.'
        ]
      },
      {
        name: '2. Captura de Reporte (OT)',
        purpose: 'Documentar el servicio completo con horómetro, checklist, fotos y firma del cliente.',
        steps: [
          'Captura las horas de motor actuales (horómetro) y marca cada punto del checklist de inspección.',
          'Agrega las refacciones utilizadas en el servicio y sube fotos del "Antes" y del "Después".',
          'Solicita al encargado de planta firmar en pantalla con el dedo o mouse, escribe su nombre y presiona "Completar y Enviar OT".'
        ]
      }
    ]
  },
  {
    roleNumber: 'ROL 5',
    roleTitle: 'Cliente Industrial',
    roleSubtitle: 'Transparencia total para el cliente: estado de equipos, historial de servicios y reportes de falla',
    accentColor: [15, 118, 110], // Teal-700
    completionPercent: 75,
    whoUsesIt: 'Jefes de mantenimiento, gerentes de planta y contactos autorizados de empresas clientes.',
    modules: [
      {
        name: '1. Mis Equipos & Monitoreo IoT',
        purpose: 'Visualizar el parque de compresores instalados y sus indicadores de operación.',
        steps: [
          'Entra a "Mis Equipos & IoT" para ver cada compresor registrado en tu planta.',
          'Revisa presión, temperatura, RPM y nivel de vibración; las alertas preventivas cambian de color.',
          'Haz clic en un equipo para abrir su Hoja de Vida técnica y fecha del próximo servicio.'
        ]
      },
      {
        name: '2. Historial & Reportes PDF',
        purpose: 'Consultar mantenimientos concluidos, descargar hojas firmadas y calificar la atención.',
        steps: [
          'Dirígete a "Historial & PDF" para ver todos los servicios realizados en tu planta.',
          'Presiona "Ver Reporte PDF" para descargar o imprimir el documento con fotos y firmas.',
          'Asigna una calificación de 1 a 5 estrellas al técnico para retroalimentar la calidad del servicio.'
        ]
      },
      {
        name: '3. Reportar Incidencia / Falla',
        purpose: 'Solicitar atención correctiva urgente en caso de paro o anomalía de un equipo.',
        steps: [
          'Abre la sección "Reportar Incidencia" y selecciona el compresor que presenta la falla.',
          'Describe brevemente el síntoma (ruido, alta temperatura, fuga o paro) y presiona "Enviar Reporte".',
          'La Coordinación recibirá el aviso de inmediato para programar asistencia técnica.'
        ]
      }
    ]
  }
];

let cachedLogoBase64: string | null = null;

async function getLogoBase64(): Promise<string | null> {
  if (cachedLogoBase64) return cachedLogoBase64;
  const candidates = ['/mvl.png', 'https://appdesignproyectos.com/mvl.png'];
  for (const url of candidates) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2500);
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeoutId);
      if (!res.ok) continue;
      const blob = await res.blob();
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
      if (base64) {
        cachedLogoBase64 = base64;
        return base64;
      }
    } catch {
      // Try next candidate
    }
  }
  return null;
}

const DARK_BG: [number, number, number] = [40, 40, 41]; // #282829
const MVL_BLUE: [number, number, number] = [1, 150, 193]; // #0196C1
const MVL_BLUE_LIGHT: [number, number, number] = [240, 249, 255];
const SLATE_900: [number, number, number] = [15, 23, 42];
const SLATE_700: [number, number, number] = [51, 65, 85];
const SLATE_500: [number, number, number] = [100, 116, 139];
const BORDER_GRAY: [number, number, number] = [226, 232, 240];
const EMERALD: [number, number, number] = [16, 185, 129];
const AMBER: [number, number, number] = [217, 119, 6];

function drawPageHeader(doc: jsPDF, sectionTitle: string, pageWidth: number, margin: number, logoData: string | null) {
  // Top thin cyan bar
  doc.setFillColor(...MVL_BLUE);
  doc.rect(0, 0, pageWidth, 3, 'F');

  // Subtle header area
  if (logoData) {
    try {
      doc.addImage(logoData, 'PNG', margin, 6, 20, 8.5);
    } catch {
      // ignore image errors
    }
  }

  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...SLATE_500);
  doc.text('MVL CONTROL Y MANTENIMIENTO INDUSTRIAL', logoData ? margin + 23 : margin, 10.5);

  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...MVL_BLUE);
  doc.text(sectionTitle.toUpperCase(), pageWidth - margin, 10.5, { align: 'right' });

  doc.setDrawColor(...BORDER_GRAY);
  doc.setLineWidth(0.3);
  doc.line(margin, 16.5, pageWidth - margin, 16.5);
}

function drawSectionHeading(doc: jsPDF, title: string, subtitle: string, y: number, margin: number): number {
  doc.setFillColor(...MVL_BLUE);
  doc.roundedRect(margin, y, 2.5, 10.5, 1, 1, 'F');

  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...SLATE_900);
  doc.text(title, margin + 5.5, y + 4.8);

  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...SLATE_500);
  doc.text(subtitle, margin + 5.5, y + 9.5);

  return y + 15;
}

export interface GenerateManualOptions {
  includeFullManual?: boolean;
  progressPercent?: number;
}

/**
 * Generates an executive PDF presentation + role-by-role user manual for the client.
 */
export async function buildSystemManualPdf(options: GenerateManualOptions = {}): Promise<{ doc: jsPDF; fileName: string }> {
  const includeFullManual = options.includeFullManual !== false;
  const progressPercent = options.progressPercent ?? SYSTEM_PROGRESS_PERCENT;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'letter'
  });

  const pageWidth = 215.9;
  const pageHeight = 279.4;
  const margin = 15;
  const contentWidth = pageWidth - margin * 2;
  const logoData = await getLogoBase64();

  const todayFormatted = new Date().toLocaleDateString('es-MX', {
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  });

  // ============================================================================
  // PAGE 1: EXECUTIVE COVER PAGE (PRESENTACIÓN ATRACTIVA PARA EL CLIENTE)
  // ============================================================================
  // Full dark top hero block
  doc.setFillColor(...DARK_BG);
  doc.rect(0, 0, pageWidth, 106, 'F');

  // Cyan accent strip
  doc.setFillColor(...MVL_BLUE);
  doc.rect(0, 106, pageWidth, 3.5, 'F');

  // Logo card on top-left
  if (logoData) {
    try {
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(margin, 15, 48, 22, 3, 3, 'F');
      doc.addImage(logoData, 'PNG', margin + 4, 17.5, 40, 17);
    } catch {
      // fallback text only
    }
  }

  // Right badge: Version & Date
  doc.setFillColor(55, 55, 58);
  doc.roundedRect(pageWidth - margin - 58, 16, 58, 19, 2.5, 2.5, 'F');
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(56, 189, 248);
  doc.text('REPORTE DE AVANCE Y MANUAL', pageWidth - margin - 29, 22.5, { align: 'center' });
  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(226, 232, 240);
  doc.text(`Versión v2.5 PRO`, pageWidth - margin - 29, 27.5, { align: 'center' });
  doc.setFontSize(7);
  doc.setTextColor(148, 163, 184);
  doc.text(todayFormatted, pageWidth - margin - 29, 32, { align: 'center' });

  // Main Cover Title
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(255, 255, 255);
  doc.text('MVL CONTROL Y MANTENIMIENTO', margin, 57);
  doc.setTextColor(56, 189, 248);
  doc.text('INDUSTRIAL', margin, 67);

  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(226, 232, 240);
  const coverSubtitle = includeFullManual
    ? 'Presentación Ejecutiva, Estado de Avance del Proyecto, Base de Datos y Manual de Usuario Sencillo (Rol por Rol y Módulo por Módulo).'
    : 'Presentación Ejecutiva del Sistema, Características Principales, Base de Datos Configurada y Reporte de Avance del Proyecto.';
  doc.text(doc.splitTextToSize(coverSubtitle, contentWidth), margin, 77);

  // Executive Status Card (80% Progress Gauge)
  let y = 120;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(...BORDER_GRAY);
  doc.setLineWidth(0.4);
  doc.roundedRect(margin, y, contentWidth, 48, 4, 4, 'FD');

  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...MVL_BLUE);
  doc.text('ESTADO ACTUAL DEL DESARROLLO', margin + 7, y + 9);

  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(26);
  doc.setTextColor(...SLATE_900);
  doc.text(`${progressPercent}% CONCLUIDO`, margin + 7, y + 22);

  // Badge: Base de datos configurada
  doc.setFillColor(209, 250, 229);
  doc.setDrawColor(16, 185, 129);
  doc.roundedRect(pageWidth - margin - 69, y + 8, 62, 11, 2.5, 2.5, 'FD');
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(6, 95, 70);
  doc.text('BASE DE DATOS CONFIGURADA', pageWidth - margin - 38, y + 14.8, { align: 'center' });

  // Progress bar track
  const barX = margin + 7;
  const barY = y + 28;
  const barW = contentWidth - 14;
  const barH = 6.5;
  doc.setFillColor(226, 232, 240);
  doc.roundedRect(barX, barY, barW, barH, 3, 3, 'F');
  // Progress bar fill (80%)
  const fillW = (barW * progressPercent) / 100;
  doc.setFillColor(...MVL_BLUE);
  doc.roundedRect(barX, barY, fillW, barH, 3, 3, 'F');

  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...SLATE_700);
  doc.text(`${progressPercent}% Construido y Funcional (Base de Datos + 5 Roles + Módulos Operativos)`, barX, barY + 12);
  doc.setFont('Helvetica', 'normal');
  doc.setTextColor(...AMBER);
  doc.text(`${100 - progressPercent}% Etapa de Revisión y Ajustes del Cliente`, barX + barW, barY + 12, { align: 'right' });

  // 3 Key Metric Pillars
  y += 56;
  const cardGap = 5;
  const cardW = (contentWidth - cardGap * 2) / 3;
  const pillars = [
    {
      kpi: '5 ROLES',
      title: 'Perfiles Independientes',
      desc: 'Socios/Dirección, Ventas/Coordinación, Contabilidad, Técnicos y Clientes.'
    },
    {
      kpi: 'CLOUD DB',
      title: 'Supabase PostgreSQL',
      desc: '6 tablas principales creadas, seguras y listas con sincronización en vivo.'
    },
    {
      kpi: 'PDF + PWA',
      title: 'Web, Tablet y Móvil',
      desc: 'Cotizaciones con firma, reportes de servicio en PDF y acceso multidispositivo.'
    }
  ];

  pillars.forEach((p, idx) => {
    const cx = margin + idx * (cardW + cardGap);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...BORDER_GRAY);
    doc.roundedRect(cx, y, cardW, 38, 3, 3, 'FD');

    doc.setFillColor(...MVL_BLUE_LIGHT);
    doc.roundedRect(cx + 4, y + 4, cardW - 8, 9, 2, 2, 'F');

    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...MVL_BLUE);
    doc.text(p.kpi, cx + cardW / 2, y + 10, { align: 'center' });

    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...SLATE_900);
    doc.text(p.title, cx + 5, y + 19);

    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...SLATE_500);
    doc.text(doc.splitTextToSize(p.desc, cardW - 10), cx + 5, y + 24.5);
  });

  // Polite Executive Note explaining the 80% milestone
  y += 46;
  doc.setFillColor(255, 251, 235); // amber-50
  doc.setDrawColor(252, 211, 77); // amber-300
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, y, contentWidth, 34, 3, 3, 'FD');

  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(146, 64, 14);
  doc.text('NOTA EJECUTIVA SOBRE EL AVANCE DEL 80%', margin + 6, y + 8);

  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(120, 53, 15);
  const noteText =
    'Todos los roles, módulos principales y la base de datos en la nube ya se encuentran construidos y operando. ' +
    'Se presenta un avance real del 80% porque el 20% restante está reservado para su revisión directa: validar cada módulo ' +
    'con su operación diaria, confirmar si algún apartado requiere campos o funciones adicionales y aplicar los ajustes finales ' +
    'antes de la entrega definitiva al 100%.';
  doc.text(doc.splitTextToSize(noteText, contentWidth - 12), margin + 6, y + 14.5);

  // ============================================================================
  // PAGE 2: CARACTERÍSTICAS DEL PROGRAMA Y BASE DE DATOS CONFIGURADA
  // ============================================================================
  doc.addPage();
  drawPageHeader(doc, 'Características y Base de Datos', pageWidth, margin, logoData);

  y = drawSectionHeading(
    doc,
    '1. Características Principales del Programa',
    'Resumen claro de lo que el sistema permite hacer hoy en la operación diaria de MVL',
    22,
    margin
  );

  // 2-column feature grid
  const featGap = 5;
  const featW = (contentWidth - featGap) / 2;
  const featH = 22;

  SYSTEM_HIGHLIGHTS.forEach((feat, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const fx = margin + col * (featW + featGap);
    const fy = y + row * (featH + 4);

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(...BORDER_GRAY);
    doc.setLineWidth(0.25);
    doc.roundedRect(fx, fy, featW, featH, 2.5, 2.5, 'FD');

    doc.setFillColor(...MVL_BLUE);
    doc.circle(fx + 5.5, fy + 6.5, 2, 'F');

    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(...SLATE_900);
    doc.text(feat.title, fx + 10, fy + 7.5);

    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(...SLATE_700);
    doc.text(doc.splitTextToSize(feat.desc, featW - 14), fx + 10, fy + 12.5);
  });

  y += Math.ceil(SYSTEM_HIGHLIGHTS.length / 2) * (featH + 4) + 6;

  // Section 2: Database Configured
  y = drawSectionHeading(
    doc,
    '2. Base de Datos Configurada (Supabase Cloud / PostgreSQL)',
    'Estructura persistente en la nube lista para operar y sincronizar información en tiempo real',
    y,
    margin
  );

  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(110, 231, 183);
  doc.roundedRect(margin, y, contentWidth, 16, 2.5, 2.5, 'FD');
  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(6, 95, 70);
  doc.text('ESTADO DE BASE DE DATOS: CONFIGURADA, CONECTADA Y SINCRONIZADA', margin + 5, y + 6);
  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(4, 120, 87);
  doc.text(
    'Incluye políticas de seguridad (RLS), sincronización automática entre dispositivos y respaldo local en navegador.',
    margin + 5,
    y + 11.5
  );

  y += 20;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Tabla en Nube', 'Módulo / Información Guardada', 'Descripción Funcional']],
    body: DATABASE_TABLES_SUMMARY.map(t => [t.table, t.label, t.description]),
    theme: 'grid',
    headStyles: {
      fillColor: DARK_BG,
      textColor: [255, 255, 255],
      fontSize: 8,
      fontStyle: 'bold',
      cellPadding: 3
    },
    bodyStyles: {
      fontSize: 7.8,
      textColor: SLATE_700,
      cellPadding: 3
    },
    columnStyles: {
      0: { cellWidth: 30, fontStyle: 'bold', textColor: MVL_BLUE },
      1: { cellWidth: 48, fontStyle: 'bold', textColor: SLATE_900 },
      2: { cellWidth: 'auto' }
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252]
    }
  });

  // ============================================================================
  // PAGE 3: DESGLOSE DEL 80% DE AVANCE Y RUTA AL 100%
  // ============================================================================
  doc.addPage();
  drawPageHeader(doc, 'Desglose de Avance (80%)', pageWidth, margin, logoData);

  y = drawSectionHeading(
    doc,
    `3. Desglose del Avance Actual (${progressPercent}% Global)`,
    'Detalle transparente de cada componente concluido y lo que comprende la etapa final de ajustes',
    22,
    margin
  );

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Componente / Área del Sistema', 'Estatus Actual', 'Avance', 'Observaciones']],
    body: PROGRESS_BREAKDOWN.map(item => [item.area, item.status, item.percent, item.note]),
    theme: 'grid',
    headStyles: {
      fillColor: MVL_BLUE,
      textColor: [255, 255, 255],
      fontSize: 8,
      fontStyle: 'bold',
      cellPadding: 3.2
    },
    bodyStyles: {
      fontSize: 7.7,
      textColor: SLATE_700,
      cellPadding: 3
    },
    columnStyles: {
      0: { cellWidth: 54, fontStyle: 'bold', textColor: SLATE_900 },
      1: { cellWidth: 34, halign: 'center' },
      2: { cellWidth: 20, halign: 'center', fontStyle: 'bold', textColor: MVL_BLUE },
      3: { cellWidth: 'auto' }
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252]
    }
  });

  const afterTableY = (doc as any).lastAutoTable.finalY + 10;

  // Roadmap to 100% box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(...MVL_BLUE);
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, afterTableY, contentWidth, 56, 3, 3, 'FD');

  doc.setFont('Helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...SLATE_900);
  doc.text('¿Qué falta para llegar del 80% al 100% definitivo?', margin + 6, afterTableY + 9);

  const nextSteps = [
    '1. Validación por parte del cliente: Recorrer cada rol y módulo usando este manual para confirmar que cubre sus necesidades.',
    '2. Lista de ajustes finos: Indicar si falta algún campo, botón, reporte, formato de cotización o regla operativa.',
    '3. Carga de datos finales: Verificar usuarios reales, catálogos definitivos de clientes, equipos y refacciones en la nube.',
    '4. Pruebas finales y entrega: Confirmar operación estable en escritorio y celular para cerrar oficialmente el proyecto al 100%.'
  ];

  let stepY = afterTableY + 17;
  doc.setFont('Helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...SLATE_700);
  nextSteps.forEach(st => {
    const lines = doc.splitTextToSize(st, contentWidth - 12);
    doc.text(lines, margin + 6, stepY);
    stepY += lines.length * 4.5 + 2.5;
  });

  // ============================================================================
  // FULL USER MANUAL (ROLE BY ROLE & MODULE BY MODULE)
  // ============================================================================
  if (includeFullManual) {
    // Quick Access & Navigation Guide Page
    doc.addPage();
    drawPageHeader(doc, 'Manual de Usuario — Acceso General', pageWidth, margin, logoData);

    y = drawSectionHeading(
      doc,
      '4. Manual de Usuario Sencillo: Inicio Rápido',
      'Guía paso a paso para ingresar y moverse dentro del sistema MVL Control',
      22,
      margin
    );

    const basicSteps = [
      {
        num: 'PASO 1',
        title: 'Iniciar Sesión de Forma Segura',
        body: 'Ingresa a la liga del sistema, escribe tu Usuario o Correo Electrónico y tu Contraseña (sensible a mayúsculas), y presiona "Ingresar al Sistema".'
      },
      {
        num: 'PASO 2',
        title: 'Abrir el Menú de Módulos (Icono Hamburguesa)',
        body: 'En la esquina superior izquierda verás el botón de menú (tres líneas horizontales). Al pulsarlo se despliega el menú lateral con todos los módulos de tu rol.'
      },
      {
        num: 'PASO 3',
        title: 'Navegación de Administrador (Solo Dirección)',
        body: 'Si cuentas con cuenta de Administrador / Socios, puedes cambiar temporalmente de rol desde el selector superior para revisar cómo operan Ventas, Contabilidad, Técnicos o Clientes.'
      },
      {
        num: 'PASO 4',
        title: 'Cerrar Sesión al Terminar',
        body: 'En la esquina superior derecha (o al final del menú lateral) encontrarás el botón "Salir" para cerrar tu sesión de manera segura en cualquier equipo.'
      }
    ];

    basicSteps.forEach((bs, idx) => {
      const by = y + idx * 24;
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(...BORDER_GRAY);
      doc.roundedRect(margin, by, contentWidth, 20.5, 2.5, 2.5, 'FD');

      doc.setFillColor(...MVL_BLUE);
      doc.roundedRect(margin + 4, by + 4.5, 19, 11.5, 2, 2, 'F');
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(255, 255, 255);
      doc.text(bs.num, margin + 13.5, by + 11.5, { align: 'center' });

      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(...SLATE_900);
      doc.text(bs.title, margin + 27, by + 8);

      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...SLATE_700);
      doc.text(doc.splitTextToSize(bs.body, contentWidth - 32), margin + 27, by + 13);
    });

    // Overview table of all 5 roles
    const rolesSummaryY = y + basicSteps.length * 24 + 6;
    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...SLATE_900);
    doc.text('Mapa Rápido de los 5 Roles del Sistema', margin, rolesSummaryY);

    autoTable(doc, {
      startY: rolesSummaryY + 4,
      margin: { left: margin, right: margin },
      head: [['Rol', 'Perfil de Usuario', 'Módulos Incluidos', 'Avance']],
      body: ROLE_MANUALS.map(r => [
        r.roleNumber,
        r.roleTitle,
        `${r.modules.length} módulos operativos`,
        `${r.completionPercent}%`
      ]),
      theme: 'grid',
      headStyles: {
        fillColor: DARK_BG,
        textColor: [255, 255, 255],
        fontSize: 8,
        fontStyle: 'bold'
      },
      bodyStyles: {
        fontSize: 8,
        textColor: SLATE_700
      },
      columnStyles: {
        0: { cellWidth: 20, fontStyle: 'bold', textColor: MVL_BLUE },
        1: { cellWidth: 68, fontStyle: 'bold', textColor: SLATE_900 },
        2: { cellWidth: 'auto' },
        3: { cellWidth: 22, halign: 'center', fontStyle: 'bold', textColor: EMERALD }
      },
      alternateRowStyles: { fillColor: [248, 250, 252] }
    });

    // Role-by-role detailed manual pages
    ROLE_MANUALS.forEach(role => {
      doc.addPage();
      drawPageHeader(doc, `Manual de Usuario — ${role.roleNumber}`, pageWidth, margin, logoData);

      // Role Hero Banner
      let ry = 22;
      doc.setFillColor(...DARK_BG);
      doc.roundedRect(margin, ry, contentWidth, 27, 3, 3, 'F');

      // Left accent bar in role color
      doc.setFillColor(...role.accentColor);
      doc.roundedRect(margin, ry, 4, 27, 1.5, 1.5, 'F');

      // Role pill text
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(56, 189, 248);
      doc.text(`${role.roleNumber}  •  AVANCE ESTIMADO: ${role.completionPercent}%`, margin + 9, ry + 7.5);

      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(13.5);
      doc.setTextColor(255, 255, 255);
      doc.text(role.roleTitle, margin + 9, ry + 15);

      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(203, 213, 225);
      doc.text(doc.splitTextToSize(role.roleSubtitle, contentWidth - 16), margin + 9, ry + 21);

      ry += 32;

      // Who uses this role
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(...BORDER_GRAY);
      doc.roundedRect(margin, ry, contentWidth, 12, 2, 2, 'FD');
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(...SLATE_900);
      doc.text('¿Quién usa este rol?:', margin + 4, ry + 7.2);
      doc.setFont('Helvetica', 'normal');
      doc.setTextColor(...SLATE_700);
      doc.text(doc.splitTextToSize(role.whoUsesIt, contentWidth - 42), margin + 37, ry + 7.2);

      ry += 16;

      // Module-by-module table (clean, paginated automatically across pages if needed!)
      autoTable(doc, {
        startY: ry,
        margin: { left: margin, right: margin, top: 22, bottom: 18 },
        head: [['Módulo', '¿Para qué sirve?', 'Cómo usarlo (Paso a Paso Sencillo)']],
        body: role.modules.map(mod => [
          mod.name,
          mod.purpose,
          mod.steps.map((s, i) => `${i + 1}. ${s}`).join('\n')
        ]),
        theme: 'grid',
        headStyles: {
          fillColor: role.accentColor,
          textColor: [255, 255, 255],
          fontSize: 8,
          fontStyle: 'bold',
          cellPadding: 3
        },
        bodyStyles: {
          fontSize: 7.7,
          textColor: SLATE_700,
          cellPadding: 3.2,
          valign: 'top'
        },
        columnStyles: {
          0: { cellWidth: 42, fontStyle: 'bold', textColor: SLATE_900 },
          1: { cellWidth: 46 },
          2: { cellWidth: 'auto' }
        },
        alternateRowStyles: {
          fillColor: [248, 250, 252]
        },
        didDrawPage: (data) => {
          if (data.pageNumber > 1) {
            drawPageHeader(doc, `Manual de Usuario — ${role.roleNumber} (cont.)`, pageWidth, margin, logoData);
          }
        }
      });
    });

    // Final Page: Client Review & Feedback Checklist
    doc.addPage();
    drawPageHeader(doc, 'Validación del Cliente para el 100%', pageWidth, margin, logoData);

    y = drawSectionHeading(
      doc,
      '5. Lista de Validación para Completar el 20% Restante',
      'Guía práctica para que usted nos indique ajustes, cambios o funciones adicionales',
      22,
      margin
    );

    const reviewPoints = [
      [
        '1. Revisión de Roles y Accesos',
        '¿Cada usuario ve los módulos correctos o desea mover alguna función de un rol a otro?'
      ],
      [
        '2. Formatos PDF y Cotizaciones',
        '¿Los membretes, alcances, plantillas, firmas y datos fiscales cumplen al 100% con su operación?'
      ],
      [
        '3. Flujos de Trabajo y Reportes',
        '¿Hace falta agregar algún campo adicional en Clientes, Equipos, Inventario, OT o Contabilidad?'
      ],
      [
        '4. Pruebas Reales y Cierre',
        'Una vez aplicados sus comentarios, validamos juntos el sistema con casos reales para entregarlo al 100%.'
      ]
    ];

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['Punto de Revisión', 'Pregunta Clave para el Cliente']],
      body: reviewPoints,
      theme: 'grid',
      headStyles: {
        fillColor: DARK_BG,
        textColor: [255, 255, 255],
        fontSize: 8.5,
        fontStyle: 'bold',
        cellPadding: 3.5
      },
      bodyStyles: {
        fontSize: 8.2,
        textColor: SLATE_700,
        cellPadding: 4
      },
      columnStyles: {
        0: { cellWidth: 56, fontStyle: 'bold', textColor: MVL_BLUE },
        1: { cellWidth: 'auto' }
      },
      alternateRowStyles: { fillColor: [248, 250, 252] }
    });

    const closingY = (doc as any).lastAutoTable.finalY + 14;
    doc.setFillColor(...MVL_BLUE_LIGHT);
    doc.setDrawColor(...MVL_BLUE);
    doc.setLineWidth(0.4);
    doc.roundedRect(margin, closingY, contentWidth, 38, 3.5, 3.5, 'FD');

    doc.setFont('Helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...SLATE_900);
    doc.text('Compromiso de Entrega y Acompañamiento', margin + 7, closingY + 10);

    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...SLATE_700);
    const closingMsg =
      'El sistema MVL Control y Mantenimiento Industrial cuenta actualmente con un 80% de avance funcional, ' +
      'incluyendo su base de datos configurada en la nube y todos los roles operativos listos para revisión. ' +
      'Quedamos atentos a sus observaciones módulo por módulo para ejecutar la fase final de ajustes y ' +
      'llevar la plataforma al 100% a la medida exacta de su empresa.';
    doc.text(doc.splitTextToSize(closingMsg, contentWidth - 14), margin + 7, closingY + 18);
  }

  // Add consistent page numbers and corporate footer to ALL pages
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(...BORDER_GRAY);
    doc.setLineWidth(0.2);
    doc.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12);

    doc.setFont('Helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...SLATE_500);
    doc.text(
      `MVL Control y Mantenimiento Industrial  •  Presentación Ejecutiva y Manual de Usuario (${progressPercent}% Avance)`,
      margin,
      pageHeight - 7
    );
    doc.setFont('Helvetica', 'bold');
    doc.text(`Página ${i} de ${totalPages}`, pageWidth - margin, pageHeight - 7, { align: 'right' });
  }

  const fileName = includeFullManual
    ? `Presentacion_y_Manual_Usuario_MVL_Avance_${progressPercent}pct.pdf`
    : `Presentacion_Ejecutiva_MVL_Avance_${progressPercent}pct.pdf`;

  return { doc, fileName };
}

export async function downloadSystemManualPdf(options: GenerateManualOptions = {}): Promise<void> {
  const { doc, fileName } = await buildSystemManualPdf(options);
  doc.save(fileName);
}
