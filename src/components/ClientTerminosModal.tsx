import React, { useState } from 'react';
import { X, ShieldCheck, ChevronRight, Smartphone } from 'lucide-react';
import { DatosColmado } from '../types';

interface ClientTerminosModalProps {
  isOpen: boolean;
  onClose: () => void;
  datosColmado?: DatosColmado;
}

export const ClientTerminosModal: React.FC<ClientTerminosModalProps> = ({
  isOpen,
  onClose
}) => {
  const [seccionActiva, setSeccionActiva] = useState<number | null>(null);

  if (!isOpen) return null;

  const secciones = [
    {
      id: 1,
      titulo: '1. Objeto y Naturaleza de la Plataforma Colmapp',
      resumen: 'Herramienta de software para digitalización de fiados y consulta de saldos.',
      contenido: 'Colmapp es una plataforma de software diseñada para la modernización contable, consulta de balances, comprobantes digitales y gestión de cobros en colmados y comercios minoristas. Colmapp es un proveedor de tecnología independiente; no constituye una entidad bancaria, crediticia ni financiera, no capta fondos del público ni otorga créditos directos.'
    },
    {
      id: 2,
      titulo: '2. Cuentas de Usuario y Seguridad del PIN',
      resumen: 'Tu número de teléfono y PIN de 4 dígitos son personales y confidenciales.',
      contenido: 'El acceso a Colmapp se realiza mediante validación telefónica y un código PIN de seguridad de 4 dígitos. El usuario es responsable de custodiar sus credenciales de acceso y de no compartirlas con terceros. Puedes cambiar tu PIN en cualquier momento desde tu Perfil.'
    },
    {
      id: 3,
      titulo: '3. Registro de Operaciones y Validación de Recibos',
      resumen: 'Comprobantes auditables con número de ticket, hora y detalle de productos.',
      contenido: 'Cada transacción registrada en Colmapp (fiado, abono o compra) genera un recibo digital auditable con marca de tiempo, número correlativo de ticket y desglose de artículos. Las operaciones reflejan con transparencia los consumos acordados entre el usuario y el establecimiento comercial.'
    },
    {
      id: 4,
      titulo: '4. Personas Autorizadas y Credenciales Digitales (QR / NFC)',
      resumen: 'Control de familiares autorizados y tarjetas de cliente.',
      contenido: 'Colmapp permite al titular autorizar a personas de confianza para retirar productos a su nombre, así como consultar su Tarjeta Digital de Cliente con código QR y soporte para chips NFC. El titular mantiene el control de activar, bloquear o remover autorizados en cualquier momento.'
    },
    {
      id: 5,
      titulo: '5. Privacidad, Almacenamiento Seguro y Protección de Datos',
      resumen: 'Tus datos se procesan con cifrado y nunca se venden a terceros.',
      contenido: 'Colmapp opera bajo una arquitectura offline-first con almacenamiento seguro en el dispositivo y sincronización en la nube con estándares de seguridad modernos. Los datos del usuario se emplean estrictamente para el funcionamiento contable y de consulta, y nunca son vendidos, comercializados ni cedidos a terceros con fines publicitarios.'
    },
    {
      id: 6,
      titulo: '6. Propiedad Intelectual y Licencia de Uso',
      resumen: 'Derechos reservados de la aplicación móvil y servicios Colmapp.',
      contenido: 'La marca Colmapp, sus logotipos, diseño de interfaz, código fuente, motor de escaneo y tecnologías asociadas son propiedad exclusiva de sus creadores y desarrolladores. Se concede al usuario una licencia limitada, personal, revocable y no transferible para el uso de la aplicación conforme a estos Términos.'
    }
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/40 backdrop-blur-md animate-in fade-in duration-200">
      {/* Tap fuera para cerrar */}
      <div className="absolute inset-0" onClick={onClose} />

      {/* Sheet Modal estilo Apple iOS */}
      <div className="relative w-full sm:max-w-xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl rounded-t-[32px] sm:rounded-3xl shadow-2xl border border-black/[0.06] dark:border-white/[0.1] max-h-[90vh] flex flex-col overflow-hidden animate-in slide-in-from-bottom-6 sm:zoom-in-95 duration-300">
        
        {/* Indicador de arrastre táctil (Grab Handle) */}
        <div className="pt-3 pb-1 flex justify-center sm:hidden">
          <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        {/* Barra superior con estilo iOS */}
        <div className="px-5 py-3.5 flex items-center justify-between border-b border-black/[0.05] dark:border-white/[0.05]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white leading-tight">
                Términos y Condiciones de Uso
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Plataforma Colmapp · Versión Oficial
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 active:scale-90 text-slate-600 dark:text-slate-300 flex items-center justify-center transition touch-manipulation cursor-pointer"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Contenido desplazable con jerarquía visual Apple */}
        <div className="p-5 overflow-y-auto space-y-4 text-slate-700 dark:text-slate-200 text-xs leading-relaxed">
          
          {/* Banner Institucional de Colmapp */}
          <div className="p-4 rounded-2xl bg-gradient-to-r from-blue-500/10 via-indigo-500/10 to-transparent border border-blue-500/15 flex items-start gap-3">
            <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-sm">
              <Smartphone className="w-4 h-4" />
            </div>
            <div>
              <p className="font-bold text-slate-900 dark:text-white text-xs">
                Acuerdo de Servicio y Licencia Colmapp
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-normal">
                Estos términos regulan el acceso, derechos, deberes y uso de la aplicación móvil y plataforma web <strong>Colmapp</strong>.
              </p>
            </div>
          </div>

          {/* Lista agrupada estilo iOS */}
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-700/60 divide-y divide-slate-200/60 dark:divide-slate-700/60 overflow-hidden">
            {secciones.map((sec) => {
              const estaAbierta = seccionActiva === sec.id;
              return (
                <div key={sec.id} className="transition-colors">
                  <button
                    type="button"
                    onClick={() => setSeccionActiva(estaAbierta ? null : sec.id)}
                    className="w-full p-4 flex items-center justify-between text-left hover:bg-slate-100/50 dark:hover:bg-slate-750 active:bg-slate-100 transition touch-manipulation cursor-pointer"
                  >
                    <div className="pr-3">
                      <span className="font-bold text-slate-900 dark:text-white block text-xs">
                        {sec.titulo}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 block">
                        {sec.resumen}
                      </span>
                    </div>
                    <ChevronRight
                      className={`w-4 h-4 text-slate-400 transition-transform duration-200 shrink-0 ${
                        estaAbierta ? 'rotate-90 text-blue-600' : ''
                      }`}
                    />
                  </button>

                  {estaAbierta && (
                    <div className="px-4 pb-4 pt-1 text-[11px] text-slate-600 dark:text-slate-300 leading-normal animate-in fade-in duration-200 bg-white/60 dark:bg-slate-900/40">
                      {sec.contenido}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="p-3 text-[11px] text-slate-400 text-center font-medium">
            Colmapp © {new Date().getFullYear()} · Todos los derechos reservados
          </div>
        </div>

        {/* Barra de acción inferior estilo iOS */}
        <div className="p-4 border-t border-black/[0.05] dark:border-white/[0.05] bg-white/80 dark:bg-slate-900/80 backdrop-blur-md">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-3.5 px-4 rounded-2xl bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white font-bold text-xs shadow-md shadow-blue-500/20 transition touch-manipulation cursor-pointer"
          >
            Entendido y Aceptado
          </button>
        </div>
      </div>
    </div>
  );
};
