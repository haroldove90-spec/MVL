/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { UserCheck, ShieldCheck } from 'lucide-react';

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
  initialSignature?: CorporateSignatureData;
  onSignatureChange: (signatureData: CorporateSignatureData) => void;
  title?: string;
}

export const DigitalSignaturePad: React.FC<DigitalSignaturePadProps> = ({
  signerName,
  initialSignature,
  onSignatureChange,
  title = 'Configuración de Firma Corporativa (Estilo Correo)'
}) => {
  const [formData, setFormData] = useState<CorporateSignatureData>(initialSignature || {
    name: signerName || 'Ing. Leonardo Daniel Torres Ojeda',
    department: 'Departamento de ingeniería / soporte técnico',
    branch: 'Sucursal León, Gto',
    address: 'Calle: Chiapas #400 col. Arbide CP. 37360 León, Gto México',
    mobile: 'cel. 477 404 7421',
    email: 'ltorres.mvl@gmail.com',
    phone: '52 (477) 565 13 19',
    web: 'www.mvl.solutions',
    facebook: '@MVLCONTROL'
  });

  useEffect(() => {
    onSignatureChange(formData);
  }, [formData]);

  const handleChange = (field: keyof CorporateSignatureData, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-xs">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-sky-50 text-[#0196C1] rounded-xl">
            <UserCheck className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-xs font-black text-slate-800 uppercase tracking-tight">
              {title}
            </h4>
            <p className="text-[11px] text-slate-500 font-medium">
              Los datos configurados aquí aparecerán automáticamente en las cotizaciones y PDFs.
            </p>
          </div>
        </div>
        <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2.5 py-1 rounded-full flex items-center gap-1">
          ✓ Activo por Default
        </span>
      </div>

      {/* Preview Card */}
      <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-1 font-sans">
        <p className="text-sm font-black text-[#0196C1]">{formData.name || 'Nombre del Ingeniero / Asesor'}</p>
        <p className="text-xs font-medium italic text-slate-600">{formData.department}</p>
        <p className="text-[11px] text-slate-600">{formData.branch} • Dirección: {formData.address}</p>
        <p className="text-[11px] text-slate-700 font-medium">
          Móvil: {formData.mobile} | email: <span className="text-[#0196C1]">{formData.email}</span> | Teléfono: {formData.phone}
        </p>
        <p className="text-[11px] text-slate-600">
          Página Web: <span className="text-[#0196C1] font-bold">{formData.web}</span> | Síguenos en Facebook: <span className="text-[#0196C1] font-bold">{formData.facebook}</span>
        </p>
      </div>

      {/* Form Fields Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-[10px] font-black uppercase text-slate-600 mb-1">Nombre Completo (Resaltado Azul):</label>
          <input
            type="text"
            value={formData.name}
            onChange={e => handleChange('name', e.target.value)}
            className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-xl font-bold text-slate-800 outline-none focus:border-[#0196C1]"
          />
        </div>

        <div>
          <label className="block text-[10px] font-black uppercase text-slate-600 mb-1">Departamento / Puesto:</label>
          <input
            type="text"
            value={formData.department}
            onChange={e => handleChange('department', e.target.value)}
            className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-xl font-medium text-slate-800 outline-none focus:border-[#0196C1]"
          />
        </div>

        <div>
          <label className="block text-[10px] font-black uppercase text-slate-600 mb-1">Sucursal:</label>
          <input
            type="text"
            value={formData.branch}
            onChange={e => handleChange('branch', e.target.value)}
            className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-xl font-medium text-slate-800 outline-none focus:border-[#0196C1]"
          />
        </div>

        <div>
          <label className="block text-[10px] font-black uppercase text-slate-600 mb-1">Dirección:</label>
          <input
            type="text"
            value={formData.address}
            onChange={e => handleChange('address', e.target.value)}
            className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-xl font-medium text-slate-800 outline-none focus:border-[#0196C1]"
          />
        </div>

        <div>
          <label className="block text-[10px] font-black uppercase text-slate-600 mb-1">Móvil / Celular:</label>
          <input
            type="text"
            value={formData.mobile}
            onChange={e => handleChange('mobile', e.target.value)}
            className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-xl font-medium text-slate-800 outline-none focus:border-[#0196C1]"
          />
        </div>

        <div>
          <label className="block text-[10px] font-black uppercase text-slate-600 mb-1">Correo Electrónico (Email):</label>
          <input
            type="text"
            value={formData.email}
            onChange={e => handleChange('email', e.target.value)}
            className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-xl font-medium text-slate-800 outline-none focus:border-[#0196C1]"
          />
        </div>

        <div>
          <label className="block text-[10px] font-black uppercase text-slate-600 mb-1">Teléfono Fijo:</label>
          <input
            type="text"
            value={formData.phone}
            onChange={e => handleChange('phone', e.target.value)}
            className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-xl font-medium text-slate-800 outline-none focus:border-[#0196C1]"
          />
        </div>

        <div>
          <label className="block text-[10px] font-black uppercase text-slate-600 mb-1">Página Web:</label>
          <input
            type="text"
            value={formData.web}
            onChange={e => handleChange('web', e.target.value)}
            className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-xl font-medium text-slate-800 outline-none focus:border-[#0196C1]"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="block text-[10px] font-black uppercase text-slate-600 mb-1">Red Social / Facebook (ej. @MVLCONTROL):</label>
          <input
            type="text"
            value={formData.facebook}
            onChange={e => handleChange('facebook', e.target.value)}
            className="w-full text-xs p-2.5 bg-white border border-slate-200 rounded-xl font-bold text-[#0196C1] outline-none focus:border-[#0196C1]"
          />
        </div>
      </div>

      <div className="flex items-center gap-1.5 text-[10px] text-slate-500 pt-1">
        <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
        <span>Estos datos corporativos se guardan en tu sesión y se imprimen profesionalmente en las cotizaciones y PDFs.</span>
      </div>
    </div>
  );
};
