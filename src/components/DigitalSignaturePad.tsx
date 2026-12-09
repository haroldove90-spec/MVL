/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { UserCheck, ShieldCheck, Save, CheckCircle2, Cloud } from 'lucide-react';
import { FACEBOOK_LOGO_URL, FACEBOOK_LOGO_FALLBACK_URL } from '../lib/supabase';

export interface CorporateSignatureData {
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

interface DigitalSignaturePadProps {
  signerName: string;
  usernameKey?: string;
  initialSignature?: CorporateSignatureData;
  onSignatureChange: (signatureData: CorporateSignatureData) => void;
  onSaveSignature?: (signatureData: CorporateSignatureData) => Promise<boolean | void> | void;
  title?: string;
}

const buildFallbackSignature = (signerName: string): CorporateSignatureData => ({
  name: signerName || 'Asesor Comercial MVL',
  department: 'Departamento ventas',
  branch: 'Sucursal León, Gto',
  address: 'Calle Jose Perez Marañon 118 col. San Jose del Consuelo II CP 37217',
  mobile: '',
  email: '',
  phone: '',
  web: 'www.mvl.solutions',
  facebook: '@MVLCONTROL'
});

export const DigitalSignaturePad: React.FC<DigitalSignaturePadProps> = ({
  signerName,
  usernameKey,
  initialSignature,
  onSignatureChange,
  onSaveSignature,
  title = 'Configuración de Firma Corporativa del Usuario'
}) => {
  const [formData, setFormData] = useState<CorporateSignatureData>(() =>
    initialSignature && typeof initialSignature === 'object'
      ? { ...buildFallbackSignature(signerName), ...initialSignature }
      : buildFallbackSignature(signerName)
  );
  const [mvlLogoFailed, setMvlLogoFailed] = useState(false);
  const [fbLogoFailed, setFbLogoFailed] = useState(false);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');

  const lastSerializedRef = useRef<string>(JSON.stringify(formData));
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Sync internal form whenever initialSignature prop changes externally (e.g. user switch, cloud load, edit quote)
  useEffect(() => {
    if (!initialSignature || typeof initialSignature !== 'object') return;
    const merged: CorporateSignatureData = {
      ...buildFallbackSignature(signerName),
      ...initialSignature
    };
    const serialized = JSON.stringify(merged);
    if (serialized !== lastSerializedRef.current) {
      lastSerializedRef.current = serialized;
      setFormData(merged);
    }
  }, [initialSignature, signerName]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const handleChange = (field: keyof CorporateSignatureData, value: string) => {
    setFormData(prev => {
      const next = { ...prev, [field]: value };
      lastSerializedRef.current = JSON.stringify(next);
      onSignatureChange(next);

      if (onSaveSignature) {
        setSaveState('saving');
        if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = setTimeout(async () => {
          try {
            await onSaveSignature(next);
            setSaveState('saved');
            setTimeout(() => setSaveState('idle'), 2500);
          } catch {
            setSaveState('idle');
          }
        }, 900);
      }

      return next;
    });
  };

  const handleManualSave = async () => {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    onSignatureChange(formData);
    if (!onSaveSignature) {
      setSaveState('saved');
      setTimeout(() => setSaveState('idle'), 2500);
      return;
    }
    setSaveState('saving');
    try {
      await onSaveSignature(formData);
      setSaveState('saved');
      setTimeout(() => setSaveState('idle'), 3000);
    } catch {
      setSaveState('idle');
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-sky-50 text-[#0196C1] rounded-xl">
            <UserCheck className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-xs font-black text-slate-800 uppercase tracking-tight">
              {title}
            </h4>
            <p className="text-[11px] text-slate-500 font-medium">
              Personaliza y guarda tu firma corporativa{usernameKey ? ` (${usernameKey})` : ''}. Se imprimirá con el diseño oficial en tus cotizaciones PDF.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {saveState === 'saving' && (
            <span className="text-[10px] bg-sky-50 text-[#0196C1] font-bold px-2.5 py-1 rounded-full flex items-center gap-1 border border-sky-200">
              <Cloud className="w-3 h-3 animate-pulse" /> Guardando...
            </span>
          )}
          {saveState === 'saved' && (
            <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2.5 py-1 rounded-full flex items-center gap-1 border border-emerald-200">
              <CheckCircle2 className="w-3 h-3" /> Firma Guardada
            </span>
          )}
          <button
            type="button"
            onClick={handleManualSave}
            className="text-[11px] bg-[#0196C1] hover:bg-[#017fa4] text-white font-bold px-3 py-1.5 rounded-lg flex items-center gap-1.5 shadow-xs cursor-pointer transition-all"
          >
            <Save className="w-3.5 h-3.5" /> Guardar mi Firma
          </button>
        </div>
      </div>

      {/* Live Preview Card matching official MVL Corporate Signature design */}
      <div className="p-5 bg-slate-50/90 border border-slate-200 rounded-2xl font-sans text-left space-y-1.5">
        <div className="mb-2">
          {!mvlLogoFailed ? (
            <img
              src="/mvl.png"
              alt="Logo MVL"
              onError={e => {
                const img = e.currentTarget;
                if (!img.src.includes('appdesignproyectos.com')) {
                  img.src = 'https://appdesignproyectos.com/mvl.png';
                } else {
                  setMvlLogoFailed(true);
                }
              }}
              className="h-12 w-auto object-contain"
            />
          ) : (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#0196C1] text-white font-black text-xs rounded-lg">
              MVL Control y Mantenimiento
            </div>
          )}
        </div>

        <p className="text-[13px] font-bold text-slate-900 leading-tight">
          {formData.name || 'Nombre Completo del Asesor'}
        </p>
        {formData.department && (
          <p className="text-xs font-bold italic text-slate-800 leading-tight">
            {formData.department}
          </p>
        )}
        {formData.branch && (
          <p className="text-xs text-slate-700 leading-tight">
            {formData.branch}
          </p>
        )}
        {formData.address && (
          <p className="text-xs text-slate-700 leading-snug">
            <span className="font-bold italic text-slate-800">Dirección: </span>
            {formData.address}
          </p>
        )}
        {(formData.mobile || formData.email || formData.phone) && (
          <p className="text-xs text-slate-700 leading-snug flex flex-wrap items-center gap-x-2">
            {formData.mobile && (
              <span>
                <span className="font-bold italic text-slate-800">Móvil: </span>
                {formData.mobile}
              </span>
            )}
            {formData.email && (
              <span>
                <span className="font-bold italic text-slate-800">email: </span>
                <span className="text-[#0196C1] underline decoration-sky-300">{formData.email}</span>
              </span>
            )}
            {formData.phone && (
              <span>
                <span className="font-bold italic text-slate-800">Tel: </span>
                {formData.phone}
              </span>
            )}
          </p>
        )}
        {formData.web && (
          <p className="text-xs text-slate-700 leading-tight">
            <span className="font-bold italic text-slate-800">Página Web: </span>
            <span className="text-[#0196C1]">{formData.web}</span>
          </p>
        )}

        <div className="pt-1 space-y-1">
          <p className="text-xs text-slate-700">Síguenos en Facebook</p>
          <div className="flex flex-col items-start gap-1">
            {!fbLogoFailed ? (
              <img
                src={FACEBOOK_LOGO_URL}
                alt="Facebook MVL"
                onError={e => {
                  const img = e.currentTarget;
                  if (img.src !== FACEBOOK_LOGO_FALLBACK_URL) {
                    img.src = FACEBOOK_LOGO_FALLBACK_URL;
                  } else {
                    setFbLogoFailed(true);
                  }
                }}
                className="w-8 h-8 object-contain rounded-sm"
              />
            ) : (
              <div className="w-8 h-8 rounded-md bg-[#1877F2] text-white flex items-center justify-center font-black text-xl leading-none select-none shadow-xs">
                f
              </div>
            )}
            <span className="text-xs font-medium text-[#0196C1]">
              {formData.facebook || '@MVLCONTROL'}
            </span>
          </div>
        </div>
      </div>

      {/* Form Fields Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-[10px] font-black uppercase text-slate-600 mb-1">
            Nombre Completo:
          </label>
          <input
            type="text"
            value={formData.name}
            onChange={e => handleChange('name', e.target.value)}
            placeholder="Ej. Ricardo Salvador García Durán"
            className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-xl font-bold text-slate-800 outline-none focus:border-[#0196C1]"
          />
        </div>

        <div>
          <label className="block text-[10px] font-black uppercase text-slate-600 mb-1">
            Departamento / Puesto:
          </label>
          <input
            type="text"
            value={formData.department}
            onChange={e => handleChange('department', e.target.value)}
            placeholder="Ej. Departamento ventas"
            className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-xl font-medium text-slate-800 outline-none focus:border-[#0196C1]"
          />
        </div>

        <div>
          <label className="block text-[10px] font-black uppercase text-slate-600 mb-1">
            Sucursal:
          </label>
          <input
            type="text"
            value={formData.branch}
            onChange={e => handleChange('branch', e.target.value)}
            placeholder="Ej. Sucursal León, Gto"
            className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-xl font-medium text-slate-800 outline-none focus:border-[#0196C1]"
          />
        </div>

        <div>
          <label className="block text-[10px] font-black uppercase text-slate-600 mb-1">
            Dirección:
          </label>
          <input
            type="text"
            value={formData.address}
            onChange={e => handleChange('address', e.target.value)}
            placeholder="Ej. Calle Jose Perez Marañon 118 col. San Jose del Consuelo II CP 37217"
            className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-xl font-medium text-slate-800 outline-none focus:border-[#0196C1]"
          />
        </div>

        <div>
          <label className="block text-[10px] font-black uppercase text-slate-600 mb-1">
            Móvil / Celular:
          </label>
          <input
            type="text"
            value={formData.mobile}
            onChange={e => handleChange('mobile', e.target.value)}
            placeholder="Ej. cel. 477 320 51 86"
            className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-xl font-medium text-slate-800 outline-none focus:border-[#0196C1]"
          />
        </div>

        <div>
          <label className="block text-[10px] font-black uppercase text-slate-600 mb-1">
            Correo Electrónico (Email):
          </label>
          <input
            type="text"
            value={formData.email}
            onChange={e => handleChange('email', e.target.value)}
            placeholder="Ej. rgarciamvl@gmail.com"
            className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-xl font-medium text-slate-800 outline-none focus:border-[#0196C1]"
          />
        </div>

        <div>
          <label className="block text-[10px] font-black uppercase text-slate-600 mb-1">
            Teléfono Fijo (Opcional):
          </label>
          <input
            type="text"
            value={formData.phone}
            onChange={e => handleChange('phone', e.target.value)}
            placeholder="Opcional"
            className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-xl font-medium text-slate-800 outline-none focus:border-[#0196C1]"
          />
        </div>

        <div>
          <label className="block text-[10px] font-black uppercase text-slate-600 mb-1">
            Página Web:
          </label>
          <input
            type="text"
            value={formData.web}
            onChange={e => handleChange('web', e.target.value)}
            placeholder="www.mvl.solutions"
            className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-xl font-medium text-slate-800 outline-none focus:border-[#0196C1]"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="block text-[10px] font-black uppercase text-slate-600 mb-1">
            Red Social / Facebook (ej. @MVLCONTROL):
          </label>
          <input
            type="text"
            value={formData.facebook}
            onChange={e => handleChange('facebook', e.target.value)}
            placeholder="@MVLCONTROL"
            className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-xl font-bold text-[#0196C1] outline-none focus:border-[#0196C1]"
          />
        </div>
      </div>

      <div className="flex items-center gap-1.5 text-[10px] text-slate-500 pt-1">
        <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
        <span>Tu firma se guarda de forma independiente para tu cuenta y se sincroniza automáticamente con Supabase y tus cotizaciones en PDF.</span>
      </div>
    </div>
  );
};
