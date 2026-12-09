/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  X, Download, FileText, Database, CheckCircle2, ShieldCheck,
  Layers, Users, Sparkles, BookOpen, ChevronDown, ChevronUp, Clock
} from 'lucide-react';
import {
  DATABASE_TABLES_SUMMARY,
  PROGRESS_BREAKDOWN,
  ROLE_MANUALS,
  SYSTEM_HIGHLIGHTS,
  SYSTEM_PROGRESS_PERCENT,
  downloadSystemManualPdf
} from '../lib/systemManualPdfGenerator';

interface SystemPresentationModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function SystemPresentationModal({ isOpen, onClose }: SystemPresentationModalProps) {
  const [downloadingType, setDownloadingType] = useState<'full' | 'exec' | null>(null);
  const [activePreviewTab, setActivePreviewTab] = useState<'resumen' | 'manual' | 'basedatos'>('resumen');
  const [expandedRole, setExpandedRole] = useState<string>('ROL 1');
  const [progressPercent, setProgressPercent] = useState<number>(SYSTEM_PROGRESS_PERCENT);

  if (!isOpen) return null;

  const handleDownload = async (includeFullManual: boolean) => {
    try {
      setDownloadingType(includeFullManual ? 'full' : 'exec');
      await downloadSystemManualPdf({ includeFullManual, progressPercent });
    } catch (err) {
      console.error('Error generating presentation PDF:', err);
    } finally {
      setDownloadingType(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white w-full max-w-4xl rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Top Corporate Hero Header */}
        <div className="bg-[#282829] text-white p-5 sm:p-6 border-b-[3px] border-[#0196C1] relative">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer transition-colors"
            title="Cerrar presentación"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex flex-col md:flex-row md:items-center gap-4 pr-10">
            <div className="bg-white p-2 rounded-2xl w-fit shrink-0 shadow-sm">
              <img
                src="https://appdesignproyectos.com/mvl.png"
                alt="MVL Logo"
                className="h-10 sm:h-12 object-contain"
              />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded bg-[#0196C1]/20 text-sky-300 border border-[#0196C1]/40">
                  Presentación Ejecutiva & Manual PDF
                </span>
                <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 flex items-center gap-1">
                  <Database className="w-3 h-3" /> Base de Datos Configurada
                </span>
              </div>
              <h2 className="text-lg sm:text-xl font-black tracking-tight text-white">
                MVL Control y Mantenimiento Industrial — Avance {progressPercent}%
              </h2>
              <p className="text-xs text-slate-300 leading-relaxed max-w-2xl">
                Documento profesional listo para enviar a tu cliente con las características del sistema, estado de la base de datos en la nube y manual paso a paso por cada rol y módulo.
              </p>
            </div>
          </div>

          {/* Progress Bar Strip */}
          <div className="mt-4 bg-white/5 border border-white/10 rounded-2xl p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-black text-white uppercase tracking-wide">
                  Avance Concluido:
                </span>
                <span className="text-sm font-black text-sky-400">{progressPercent}%</span>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-slate-300">
                <span>Ajustar porcentaje para PDF:</span>
                <select
                  value={progressPercent}
                  onChange={e => setProgressPercent(Number(e.target.value))}
                  className="bg-[#1e1e1f] border border-slate-600 text-sky-300 font-bold rounded-lg px-2 py-0.5 text-xs outline-none cursor-pointer"
                >
                  <option value={75}>75%</option>
                  <option value={80}>80% (Recomendado)</option>
                  <option value={85}>85%</option>
                  <option value={90}>90%</option>
                </select>
              </div>
            </div>
            <div className="w-full h-2.5 bg-slate-700 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#0196C1] to-emerald-400 rounded-full transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <div className="flex flex-wrap justify-between gap-2 mt-1.5 text-[10px]">
              <span className="text-emerald-300 font-semibold">
                {progressPercent}% Completado: Base de datos Cloud + 5 Roles + Módulos operativos
              </span>
              <span className="text-amber-300 font-semibold">
                {100 - progressPercent}% Restante: Revisión del cliente y ajustes finos
              </span>
            </div>
          </div>
        </div>

        {/* Preview Navigation Tabs */}
        <div className="px-5 pt-3 pb-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActivePreviewTab('resumen')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all flex items-center gap-1.5 ${
                activePreviewTab === 'resumen'
                  ? 'bg-[#0196C1] text-white shadow-xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Resumen y Avance ({progressPercent}%)</span>
            </button>
            <button
              type="button"
              onClick={() => setActivePreviewTab('manual')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all flex items-center gap-1.5 ${
                activePreviewTab === 'manual'
                  ? 'bg-[#0196C1] text-white shadow-xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Manual Rol por Rol (5 Roles)</span>
            </button>
            <button
              type="button"
              onClick={() => setActivePreviewTab('basedatos')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all flex items-center gap-1.5 ${
                activePreviewTab === 'basedatos'
                  ? 'bg-[#0196C1] text-white shadow-xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Database className="w-3.5 h-3.5" />
              <span>Base de Datos (6 Tablas)</span>
            </button>
          </div>
        </div>

        {/* Scrollable Content Preview */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-5 bg-[#F8FAFB]">
          {activePreviewTab === 'resumen' && (
            <>
              {/* Executive Note for Client */}
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-3">
                <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-900 leading-relaxed">
                  <strong className="block font-black uppercase text-[11px] mb-0.5">
                    ¿Por qué presentamos un {progressPercent}% de avance?
                  </strong>
                  Todos los módulos, los 5 roles de usuario y la base de datos en la nube ya están creados y operando. Reservamos el{' '}
                  <strong>{100 - progressPercent}% final</strong> para que el cliente revise cada sección, indique si falta alguna función o ajuste específico y se realice la validación final al 100%.
                </div>
              </div>

              {/* System Features Grid */}
              <div>
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-[#0196C1]" />
                  Características Principales Incluidas en el PDF
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {SYSTEM_HIGHLIGHTS.map((item, idx) => (
                    <div key={idx} className="bg-white p-3.5 rounded-2xl border border-slate-200/80 shadow-xs space-y-1">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#0196C1] shrink-0" />
                        <h4 className="text-xs font-extrabold text-slate-900">{item.title}</h4>
                      </div>
                      <p className="text-[11px] text-slate-600 leading-relaxed">{item.desc}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Breakdown Table */}
              <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
                <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
                  <span className="text-xs font-black uppercase tracking-wider">Desglose de Avance por Área</span>
                  <span className="text-[11px] font-bold text-sky-400">Global: {progressPercent}%</span>
                </div>
                <div className="divide-y divide-slate-100">
                  {PROGRESS_BREAKDOWN.map((row, idx) => (
                    <div key={idx} className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-slate-800">{row.area}</p>
                        <p className="text-[11px] text-slate-500">{row.note}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                          {row.status}
                        </span>
                        <span className="text-xs font-black text-[#0196C1] w-16 text-right">{row.percent}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {activePreviewTab === 'manual' && (
            <div className="space-y-3">
              <p className="text-xs text-slate-600">
                Vista previa del manual sencillo incluido en el PDF. Cada rol explica sus módulos con <strong>¿Para qué sirve?</strong> y <strong>pasos claros de uso</strong>:
              </p>
              {ROLE_MANUALS.map(role => {
                const isExpanded = expandedRole === role.roleNumber;
                return (
                  <div key={role.roleNumber} className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                    <button
                      type="button"
                      onClick={() => setExpandedRole(isExpanded ? '' : role.roleNumber)}
                      className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-[10px] font-black uppercase px-2.5 py-1 rounded-lg bg-[#0196C1]/10 text-[#0196C1] shrink-0">
                          {role.roleNumber}
                        </span>
                        <div className="min-w-0">
                          <h4 className="text-sm font-black text-slate-900 truncate">{role.roleTitle}</h4>
                          <p className="text-[11px] text-slate-500 truncate">
                            {role.modules.length} módulos documentados • Avance estimado: {role.completionPercent}%
                          </p>
                        </div>
                      </div>
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                    </button>

                    {isExpanded && (
                      <div className="px-4 pb-4 pt-2 border-t border-slate-100 space-y-2.5 bg-slate-50/50">
                        <p className="text-[11px] text-slate-600 bg-white p-2.5 rounded-xl border border-slate-200/70">
                          <strong className="text-slate-800">¿Quién usa este rol?:</strong> {role.whoUsesIt}
                        </p>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                          {role.modules.map((mod, mIdx) => (
                            <div key={mIdx} className="bg-white p-3 rounded-xl border border-slate-200/80 space-y-1.5">
                              <h5 className="text-xs font-extrabold text-[#0196C1]">{mod.name}</h5>
                              <p className="text-[11px] font-medium text-slate-700">{mod.purpose}</p>
                              <ol className="text-[11px] text-slate-600 space-y-1 list-decimal pl-4">
                                {mod.steps.map((s, sIdx) => (
                                  <li key={sIdx}>{s}</li>
                                ))}
                              </ol>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {activePreviewTab === 'basedatos' && (
            <div className="space-y-4">
              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div className="text-xs text-emerald-900 leading-relaxed">
                  <strong className="block font-black uppercase text-[11px] mb-0.5">
                    Base de Datos en la Nube Configurada (Supabase PostgreSQL)
                  </strong>
                  Las 6 tablas operativas ya están creadas con reglas de seguridad (RLS) y sincronización en vivo entre dispositivos, más respaldo local en navegador para respuesta rápida.
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {DATABASE_TABLES_SUMMARY.map((t, idx) => (
                  <div key={idx} className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-slate-900">{t.label}</span>
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-sky-50 text-[#0196C1] border border-sky-200">
                        {t.table}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-relaxed">{t.description}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Sticky Download Footer */}
        <div className="p-4 sm:px-6 bg-white border-t border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[11px] text-slate-500">
            <Users className="w-4 h-4 text-[#0196C1] shrink-0" />
            <span>Listo para enviar por WhatsApp o correo a tu cliente.</span>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <button
              type="button"
              disabled={downloadingType !== null}
              onClick={() => handleDownload(false)}
              className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold cursor-pointer flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              <FileText className="w-4 h-4 text-slate-600" />
              <span>{downloadingType === 'exec' ? 'Generando...' : 'Solo Presentación (3 págs)'}</span>
            </button>

            <button
              type="button"
              disabled={downloadingType !== null}
              onClick={() => handleDownload(true)}
              className="px-5 py-2.5 bg-[#0196C1] hover:bg-[#017fa4] text-white rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer flex items-center justify-center gap-2 shadow-md shadow-[#0196C1]/25 transition-all disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              <span>
                {downloadingType === 'full'
                  ? 'Generando PDF Completo...'
                  : 'Descargar Presentación + Manual PDF'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
