// T-031 (B5): tablero «Elige 4 de 6», panel «Tu kit» y barra fija de móvil (diseño B5_entrega_v1).
// Solo presentación: no tiene estado de selección propio. Pinta el kit que le pasa la página y llama a sus
// funciones (las mismas sumar/quitar de kit-casa.ts que usa la compra). F-01, F-02, F-03, F-04.
import type { CampanaTarta } from "@/lib/checkout-web";
import { contar } from "@/lib/kit-casa";
import { GALLETA, TRAZAS, partirNombre, recetaVisual } from "@/lib/diciembre-contenido";
import { Aviso, Boton, Chips, Contador, Hueco, Pend, eur, useAviso } from "./piezas";

export type EstadoTablero = "ok" | "cargando" | "error" | "cerrada" | "agotada";

type Props = {
  estado: EstadoTablero;
  tartas: CampanaTarta[];
  kit: number[];
  tartasPorKit: number;
  precio: number | null;
  fechaEnvio: string | null;
  fechaCierre: string | null;
  horaCierre: string | null;
  onSumar: (recetaId: number) => void;
  onQuitar: (recetaId: number) => void;
  onLoQuiero: () => void;
  onInfo: (recetaId: number | null) => void;
  onReintentar: () => void;
  instagram: { usuario: string; url: string };
  /** T-5: aviso de la base mientras falten alérgenos por declarar (campana_publica.alergenos_completos). */
  alergenosCompletos: boolean;
};

/** Textos del botón y del progreso según el kit (textos.md §3 y §4). */
export function estadoKit(kitLen: number, n: number) {
  const faltan = n - kitLen;
  const completo = n > 0 && faltan <= 0;
  const titulo = kitLen === 0 ? `Elige tus ${n}` : completo ? "¡Kit completo!" : faltan === 1 ? "Te falta 1" : `Te faltan ${faltan}`;
  const boton = completo ? "Lo quiero" : kitLen === 0 ? `Elige tus ${n}` : faltan === 1 ? "Te falta 1" : `Te faltan ${faltan}`;
  return { completo, titulo, boton };
}

function Huecos({ tartas, kit, n, onQuitar, pequeno }: { tartas: CampanaTarta[]; kit: number[]; n: number; onQuitar?: ((id: number) => void) | undefined; pequeno?: boolean | undefined }) {
  const porId = new Map(tartas.map((t) => [t.receta_id, t]));
  return <div className={`grid grid-cols-4 ${pequeno ? "gap-1.5" : "gap-2.5"}`}>
    {Array.from({ length: n }, (_, i) => {
      const id = kit[i];
      const t = id !== undefined ? porId.get(id) : undefined;
      if (!t) return <Hueco key={i} etiqueta="Hueco libre" pequeno={pequeno} />;
      const v = recetaVisual(id!);
      return <Hueco key={`${i}-${id}`} foto={v.foto} color={v.solido} alt={t.nombre} repetida={contar(kit, id!)} pequeno={pequeno}
        etiqueta={`Quitar una ${t.nombre}`} onQuitar={onQuitar ? () => onQuitar(id!) : undefined} />;
    })}
  </div>;
}
export { Huecos };

function Tarjeta({ t, n, completo, activo, onSumar, onQuitar, onInfo, onBloqueado }: {
  t: CampanaTarta; n: number; completo: boolean; activo: boolean;
  onSumar: () => void; onQuitar: () => void; onInfo: () => void; onBloqueado: () => void;
}) {
  const v = recetaVisual(t.receta_id);
  const { arriba, abajo } = partirNombre(t.nombre, t.crema);
  return <article className="flex flex-col rounded-[22px] p-1.5 transition-shadow lg:rounded-[26px] lg:p-2"
    style={{ backgroundColor: v.fondo, boxShadow: n > 0 ? `0 0 0 3px ${v.solido}` : undefined }}>
    <img src={v.foto} alt={v.alt} loading="lazy" decoding="async" width={800} height={800} className="aspect-square w-full rounded-[16px] object-cover lg:rounded-[20px]" />
    <div className="flex flex-1 flex-col gap-1.5 px-2 pb-2 pt-3 lg:gap-2 lg:px-2.5">
      <p className="text-xs leading-4 opacity-85 lg:text-sm">{arriba}</p>
      <h3 className="-mt-1 font-cooper text-[19px] leading-[22px] lg:text-2xl lg:leading-7">{abajo}</h3>
      <p className="text-[11px] leading-[15px] opacity-75 lg:text-[13px] lg:leading-[18px]">{t.descripcion}</p>
      {v.sabor.texto && <p className="text-xs leading-4 lg:text-sm lg:leading-5"><Pend t={v.sabor} /></p>}
      <Chips tarta={t} />
      <button type="button" onClick={onInfo} aria-label={`Información alimentaria de ${t.nombre}`} className="self-start text-[11px] underline underline-offset-2 lg:text-[13px]">Información alimentaria →</button>
      <div className="mt-auto flex justify-center pt-2">
        <Contador n={n} onMenos={onQuitar} onMas={onSumar} masBloqueado={completo} deshabilitado={!activo} onBloqueado={onBloqueado}
          etiquetaMenos={`Quitar una ${t.nombre}`} etiquetaMas={`Añadir una ${t.nombre}`} />
      </div>
    </div>
  </article>;
}

function Esqueleto() {
  return <div aria-busy="true" className="space-y-3">
    <p role="status" className="sr-only">Preparando las tartas…</p>
    <div className="anim-esqueleto h-36 rounded-[22px] bg-dic-rosa-claro/70 lg:hidden" />
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 lg:gap-5">
      {Array.from({ length: 6 }, (_, i) => <div key={i} className="anim-esqueleto aspect-[3/5] rounded-[22px] bg-dic-rosa-claro/70" />)}
    </div>
    <p className="text-center text-sm">Preparando las tartas…</p>
  </div>;
}

function Mensaje({ titulo, texto, enlace, icono, boton }: { titulo: string; texto: string; enlace?: { usuario: string; url: string }; icono?: boolean; boton?: { texto: string; onClick: () => void } }) {
  return <div role={icono ? "alert" : "status"} className="rounded-[24px] bg-white px-6 py-9 text-center lg:rounded-[28px] lg:px-10">
    {icono && <span aria-hidden="true" className="mx-auto mb-4 grid h-11 w-11 place-items-center rounded-full border-2 border-dic-naranja font-cooper text-xl text-dic-naranja">!</span>}
    <h3 className="font-cooper text-[30px] leading-9 lg:text-[40px] lg:leading-[46px]">{titulo}</h3>
    <p className="mt-4 text-[15px] leading-6 lg:text-lg">{texto}</p>
    {enlace && <a href={enlace.url} target="_blank" rel="noopener" className="mt-4 inline-block underline underline-offset-4">Síguenos en {enlace.usuario}</a>}
    {boton && <Boton variante="secundario" className="mt-5 h-12 px-8 text-xl" onClick={boton.onClick}>{boton.texto}</Boton>}
  </div>;
}

export function Tablero(p: Props) {
  const [aviso, avisar] = useAviso();
  const n = p.tartasPorKit;
  const { completo, titulo, boton } = estadoKit(p.kit.length, n);
  const activo = p.estado === "ok";
  const sumar = (id: number) => {
    const antes = contar(p.kit, id);
    p.onSumar(id);
    if (antes === n - 1 && p.kit.length === n - 1 && p.kit.every((x) => x === id)) avisar("Las 4 iguales. Esto es amor.");
    else if (antes === 1) avisar("Repetida. Buena elección.");
  };
  const bloqueado = () => avisar(`Ya tienes tus ${n}. Quita una para cambiarla.`);
  const cerrado = p.estado === "cerrada" || p.estado === "agotada";

  let cuerpo;
  if (p.estado === "cargando") cuerpo = <Esqueleto />;
  else if (p.estado === "error") cuerpo = <Mensaje icono titulo="No hemos podido cargar el plan." texto="Comprueba tu conexión y vuelve a intentarlo." boton={{ texto: "Reintentar", onClick: p.onReintentar }} />;
  else if (cerrado) cuerpo = <div className="space-y-3 lg:space-y-5">
    {p.estado === "agotada"
      ? <Mensaje titulo="Se han acabado los kits." texto="Gracias por jugar. El próximo plan lo contamos en Instagram." enlace={p.instagram} />
      : <Mensaje titulo="Pedidos de Navidad cerrados." texto={`Los kits salen el ${p.fechaEnvio ?? ""}. El próximo plan lo contamos en Instagram.`} enlace={p.instagram} />}
    <div className="grid grid-cols-3 gap-2.5 lg:gap-5" aria-hidden="true">
      {p.tartas.map((t) => <img key={t.receta_id} src={recetaVisual(t.receta_id).foto} alt="" loading="lazy" className="aspect-square w-full rounded-[16px] object-cover opacity-60 grayscale-[35%]" />)}
    </div>
  </div>;
  else cuerpo = <div className="lg:grid lg:grid-cols-[1fr_360px] lg:items-start lg:gap-8">
    <div>
      {/* Móvil: huecos encima de las tarjetas */}
      <div className="mb-3 rounded-[24px] bg-white px-4 py-4 text-center lg:hidden">
        <p className="font-cooper text-[26px] leading-8" aria-live="polite">{titulo}</p>
        <div className="mt-3"><Huecos tartas={p.tartas} kit={p.kit} n={n} onQuitar={p.onQuitar} /></div>
        <p className="mt-3 text-[13px]">{completo ? "Para cambiar una, quítala con − o tocando su hueco." : "Toca + en las que quieras. Puedes repetir."}</p>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 lg:gap-5">
        {p.tartas.map((t) => <Tarjeta key={t.receta_id} t={t} n={contar(p.kit, t.receta_id)} completo={completo} activo={activo}
          onSumar={() => sumar(t.receta_id)} onQuitar={() => p.onQuitar(t.receta_id)} onInfo={() => p.onInfo(t.receta_id)} onBloqueado={bloqueado} />)}
      </div>
      <div className="mt-3 rounded-[20px] bg-white px-4 py-4 text-[13px] leading-5 lg:mt-5 lg:text-[15px] lg:leading-6">
        {!p.alergenosCompletos && <p role="status" className="mb-2 rounded-[12px] border-2 border-dic-error px-3 py-2 font-bold text-dic-error">Información de alérgenos pendiente de confirmar</p>}
        <p className="font-bold"><Pend t={TRAZAS} /></p>
        <p className="mt-2"><Pend t={GALLETA} /></p>
        <button type="button" onClick={() => p.onInfo(null)} className="mt-2 font-cooper text-base underline underline-offset-4 lg:text-lg">Ver información alimentaria completa →</button>
      </div>
    </div>
    {/* Escritorio: panel «Tu kit» fijo al lado */}
    <PanelKit {...p} titulo={titulo} boton={boton} completo={completo} />
  </div>;

  return <>{cuerpo}<Aviso msg={aviso} /></>;
}

function PanelKit(p: Props & { titulo: string; boton: string; completo: boolean }) {
  const n = p.tartasPorKit;
  const porId = new Map(p.tartas.map((t) => [t.receta_id, t]));
  const grupos = [...new Set(p.kit)].map((id) => ({ id, t: porId.get(id), veces: contar(p.kit, id) }));
  return <aside aria-label="Tu kit" className="sticky top-28 hidden rounded-[28px] bg-white p-6 shadow-[0_10px_30px_rgba(74,28,18,0.12)] lg:block">
    <div className="flex items-baseline justify-between"><h3 className="font-cooper text-[30px]">Tu kit</h3><span className="text-sm tabular-nums">{p.kit.length}/{n}</span></div>
    <div className="mt-4"><Huecos tartas={p.tartas} kit={p.kit} n={n} onQuitar={p.onQuitar} /></div>
    <ul className="mt-4 space-y-2 text-[15px]">
      {grupos.map((g) => <li key={g.id} className="flex items-center gap-2.5">
        <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: recetaVisual(g.id).solido }} />
        <span className="flex-1">{g.t ? partirNombre(g.t.nombre, g.t.crema).abajo : ""}</span>
        {g.veces > 1 && <span className="text-sm">×{g.veces}</span>}
      </li>)}
      {Array.from({ length: Math.max(0, n - p.kit.length) }, (_, i) => <li key={`l${i}`} className="flex items-center gap-2.5 opacity-60">
        <span className="h-3 w-3 shrink-0 rounded-full border border-dic-marron/50" /><span>Hueco libre</span>
      </li>)}
    </ul>
    <p className="mt-4 font-cooper text-xl" aria-live="polite">{p.titulo}</p>
    <div className="mt-4 flex items-baseline justify-between gap-3 border-t border-dic-marron/12 pt-4">
      <span className="font-cooper text-[42px] leading-none">{p.precio !== null ? eur(p.precio) : "—"}</span>
      <span className="text-right text-xs">IVA y envío en frío incluidos</span>
    </div>
    <Boton key={p.completo ? "c" : "i"} disabled={!p.completo} onClick={p.onLoQuiero}
      className={`mt-5 h-[58px] w-full text-2xl ${p.completo ? "anim-pulso" : ""}`}>
      {p.completo && p.precio !== null ? `Lo quiero · ${eur(p.precio)}` : p.boton}
    </Boton>
    {p.fechaEnvio && <p className="mt-3 text-center text-xs">Se envía el {p.fechaEnvio} · España peninsular</p>}
  </aside>;
}

/** Barra fija de móvil (y por debajo de 1024 px). */
export function BarraMovil({ estado, kitLen, n, precio, onLoQuiero }: {
  estado: EstadoTablero; kitLen: number; n: number; precio: number | null; onLoQuiero: () => void;
}) {
  const { completo, boton } = estadoKit(kitLen, n);
  const texto = estado === "agotada" ? "Agotado" : estado === "cerrada" ? "Pedidos cerrados" : boton;
  const puede = estado === "ok" && completo;
  return <div className="fixed inset-x-0 bottom-0 z-40 flex h-[73px] items-center gap-3 border-t border-dic-marron/12 bg-white px-4 shadow-[0_-4px_14px_rgba(74,28,18,0.12)] lg:hidden">
    <div className="shrink-0">
      <p className="font-cooper text-2xl leading-7">{precio !== null ? eur(precio) : "—"}</p>
      <p className="flex items-center gap-1 text-[11px]" aria-label={`${kitLen} de ${n} tartas`}>
        {Array.from({ length: n }, (_, i) => <span key={i} className={`h-2.5 w-2.5 rounded-full border border-dic-naranja ${i < kitLen ? "bg-dic-naranja" : ""}`} />)}
        <span className="ml-1 tabular-nums">{kitLen}/{n}</span>
      </p>
    </div>
    <Boton key={puede ? "c" : "i"} disabled={!puede} onClick={onLoQuiero}
      className={`h-[52px] flex-1 text-xl ${puede ? "anim-pulso" : ""}`}>{texto}</Boton>
  </div>;
}
