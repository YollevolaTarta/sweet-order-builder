// T-031 (B5, F-06): nivel 3 · información alimentaria. Hoja desde abajo en móvil y panel de 560 px a la
// derecha en escritorio. Se cierra con ✕, Esc, tocando fuera o deslizando hacia abajo (móvil). Al abrir, el foco
// va al título; al cerrar, vuelve a donde estaba. Contenido fijo de T-007b: lo no validado sale como pendiente.
import * as Dialog from "@radix-ui/react-dialog";
import { useEffect, useRef, useState } from "react";
import type { CampanaTarta } from "@/lib/checkout-web";
import { CONSERVACION, CRUMBLE, GALLETA, OPERADOR, TRAZAS, componente, partirNombre, type Componente } from "@/lib/diciembre-contenido";
import { Chips, Pend } from "./piezas";

const corto = (t: CampanaTarta) => partirNombre(t.nombre, t.crema).abajo.split(/\s+y\s+|\s*&\s*|\s+/)[0] ?? t.nombre;

function Bloque({ c, abierto }: { c: Componente; abierto?: boolean }) {
  return <details open={abierto} className="group rounded-[16px] border border-dic-marron/15 bg-white px-4 py-3">
    <summary className="flex cursor-pointer list-none items-center justify-between font-bold [&::-webkit-details-marker]:hidden">
      {c.nombre}<span aria-hidden="true" className="text-dic-naranja group-open:rotate-45">+</span>
    </summary>
    <p className="mt-2 text-sm"><strong>Ingredientes:</strong> <Pend t={c.ingredientes} /></p>
    <p className="mt-1 text-sm"><strong>Peso neto:</strong> <Pend t={c.peso} /></p>
  </details>;
}

export function InfoAlimentaria({ abierta, recetaId, tartas, onCerrar }: {
  abierta: boolean; recetaId: number | null; tartas: CampanaTarta[]; onCerrar: () => void;
}) {
  const [sel, setSel] = useState<number | null>(recetaId);
  const titulo = useRef<HTMLHeadingElement>(null);
  const previo = useRef<HTMLElement | null>(null);
  const toque = useRef<number | null>(null);
  useEffect(() => {
    if (abierta) { previo.current = document.activeElement as HTMLElement | null; setSel(recetaId ?? tartas[0]?.receta_id ?? null); }
  }, [abierta, recetaId, tartas]);
  const t = tartas.find((x) => x.receta_id === sel) ?? tartas[0];

  return <Dialog.Root open={abierta} onOpenChange={(o) => { if (!o) onCerrar(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-[rgba(74,28,18,0.45)] data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
      <Dialog.Content
        onOpenAutoFocus={(e) => { e.preventDefault(); titulo.current?.focus(); }}
        onCloseAutoFocus={(e) => { e.preventDefault(); previo.current?.focus?.(); }}
        aria-describedby={undefined}
        className="dic fixed inset-x-0 bottom-0 z-50 flex max-h-[88vh] flex-col rounded-t-[28px] bg-white text-dic-marron shadow-xl duration-300 data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom lg:inset-y-0 lg:left-auto lg:right-0 lg:max-h-none lg:w-[560px] lg:rounded-none lg:data-[state=open]:slide-in-from-right lg:data-[state=closed]:slide-out-to-right">
        <div className="pt-3 lg:hidden" onTouchStart={(e) => { toque.current = e.touches[0]?.clientY ?? null; }}
          onTouchEnd={(e) => { const y0 = toque.current; const y1 = e.changedTouches[0]?.clientY; if (y0 !== null && y1 !== undefined && y1 - y0 > 80) onCerrar(); }}>
          <div className="mx-auto h-1.5 w-12 rounded-full bg-dic-marron/20" />
        </div>
        <div className="flex items-start justify-between gap-4 px-5 pt-4 lg:px-6 lg:pt-6">
          <Dialog.Title asChild><h2 ref={titulo} tabIndex={-1} className="font-cooper text-[28px] leading-8 outline-none lg:text-[34px] lg:leading-10">Información alimentaria</h2></Dialog.Title>
          <Dialog.Close aria-label="Cerrar" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-dic-rosa-claro text-lg">✕</Dialog.Close>
        </div>
        <p className="px-5 text-sm lg:px-6">Todo lo que lleva cada componente de tu kit.</p>
        <div role="tablist" aria-label="Recetas" className="no-scrollbar mt-3 flex gap-2 overflow-x-auto px-5 lg:px-6">
          {tartas.map((x) => <button key={x.receta_id} role="tab" aria-selected={x.receta_id === t?.receta_id} onClick={() => setSel(x.receta_id)}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm ${x.receta_id === t?.receta_id ? "bg-dic-marron text-dic-rosa-claro" : "bg-dic-rosa-claro"}`}>{corto(x)}</button>)}
        </div>
        {t && <div role="tabpanel" className="flex-1 space-y-3 overflow-y-auto px-5 pb-8 pt-4 lg:px-6">
          <div>
            <p className="text-xs">{partirNombre(t.nombre, t.crema).arriba}</p>
            <p className="font-cooper text-2xl leading-7">{partirNombre(t.nombre, t.crema).abajo}</p>
            <div className="mt-2"><Chips tarta={t} /></div>
          </div>
          <Bloque c={CRUMBLE} abierto />
          <Bloque c={componente(t.crema)} />
          <Bloque c={componente(t.topping)} />
          <div className="space-y-2 rounded-[16px] bg-dic-rosa-claro px-4 py-3 text-sm">
            <p><strong>Trazas:</strong> <Pend t={TRAZAS} /></p>
            <p><Pend t={GALLETA} /></p>
            <p><strong>Conservación:</strong> <Pend t={CONSERVACION} /> · <strong>Operador:</strong> <Pend t={OPERADOR} /></p>
          </div>
        </div>}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
