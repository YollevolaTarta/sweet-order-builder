// T-031 (B5): piezas visuales de la compra (diseño B5_entrega_v1, pantallas 04, 05, 06 y 13).
// Solo presentación: los kits, los importes y las acciones llegan de la página (misma lógica que hoy).
import type { CampanaTarta } from "@/lib/checkout-web";
import { contar } from "@/lib/kit-casa";
import { partirNombre, recetaVisual } from "@/lib/diciembre-contenido";
import { Chips, Contador } from "./piezas";
import { Huecos } from "./tablero";

export function KitCompra({ i, kit, tartas, n, deshabilitado, puedeQuitarKit, onSumar, onQuitar, onQuitarKit, onInfo }: {
  i: number; kit: number[]; tartas: CampanaTarta[]; n: number; deshabilitado: boolean; puedeQuitarKit: boolean;
  onSumar: (id: number) => void; onQuitar: (id: number) => void; onQuitarKit: () => void; onInfo: (id: number) => void;
}) {
  const completo = kit.length >= n;
  return <div className="rounded-[24px] bg-white p-3.5 lg:rounded-[28px] lg:p-5">
    <div className="flex items-center justify-between gap-3 px-1">
      <h3 className="font-cooper text-[26px] lg:text-[30px]">Kit {i + 1}</h3>
      <div className="flex items-center gap-3">
        <div className="hidden w-[150px] lg:block"><Huecos tartas={tartas} kit={kit} n={n} pequeno /></div>
        <span className="rounded-full bg-dic-naranja px-3 py-1 text-[13px] tabular-nums text-dic-rosa-claro">{kit.length}/{n} tartas</span>
      </div>
    </div>
    <div className="mt-3 lg:hidden"><Huecos tartas={tartas} kit={kit} n={n} onQuitar={deshabilitado ? undefined : onQuitar} /></div>
    <ul className="mt-3 grid gap-2 lg:grid-cols-2">
      {tartas.map((t) => {
        const c = contar(kit, t.receta_id);
        const v = recetaVisual(t.receta_id);
        const { arriba, abajo } = partirNombre(t.nombre, t.crema);
        return <li key={t.receta_id} className={`flex items-center gap-2.5 rounded-[14px] p-1.5 pr-2 ${c > 0 ? "" : "border border-dic-marron/10"}`} style={c > 0 ? { backgroundColor: v.fondo } : undefined}>
          <img src={v.foto} alt="" loading="lazy" decoding="async" className="h-12 w-12 shrink-0 rounded-[10px] object-cover" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[11px] leading-3">{arriba}</p>
            <p className="font-cooper text-[16px] leading-5 lg:text-[18px]">{abajo}</p>
            <p className="flex items-center gap-2"><Chips tarta={t} compactos />
              <button type="button" onClick={() => onInfo(t.receta_id)} aria-label={`Información alimentaria de ${t.nombre}`} className="text-[11px] underline lg:text-xs">Info</button></p>
          </div>
          <Contador pequeno n={c} masBloqueado={completo} deshabilitado={deshabilitado}
            onMenos={() => onQuitar(t.receta_id)} onMas={() => onSumar(t.receta_id)}
            etiquetaMenos={`Quitar ${t.nombre} del kit ${i + 1}`} etiquetaMas={`Añadir ${t.nombre} al kit ${i + 1}`} />
        </li>;
      })}
    </ul>
    {puedeQuitarKit && <button type="button" disabled={deshabilitado} onClick={onQuitarKit} className="mt-3 px-1 text-sm underline underline-offset-4">Quitar este kit</button>}
  </div>;
}

export function TituloCompra({ children }: { children: string }) {
  return <h2 className="tit-rosa font-cooper text-[30px] leading-[34px] lg:text-[40px] lg:leading-[46px]">{children}</h2>;
}
