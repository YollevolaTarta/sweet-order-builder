// T-031 (B5): piezas comunes de /web/diciembre (diseño B5_entrega_v1). Solo presentación.
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { euro } from "@/lib/menu";
import type { CampanaTarta } from "@/lib/checkout-web";
import type { Texto } from "@/lib/diciembre-contenido";

export const eur = (n: number) => euro(n).replace("€", " €");

/** «16 de diciembre» (Madrid). */
export function fechaCorta(iso: string): string {
  const fecha = iso.length === 10 ? new Date(`${iso}T12:00:00Z`) : new Date(iso);
  return fecha.toLocaleDateString("es-ES", { day: "numeric", month: "long", timeZone: "Europe/Madrid" });
}
/** «16:00» (Madrid). */
export function horaCorta(iso: string): string {
  return new Date(iso).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" });
}

export const sinMovimiento = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
export function irA(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: sinMovimiento() ? "auto" : "smooth", block: "start" });
}

/** Contenido sin validar: se ve con su marca y no se puede publicar (B8). */
export function Pend({ t, children }: { t: Texto; children?: ReactNode }) {
  const contenido = children ?? t.texto;
  if (t.validado) return <>{contenido}</>;
  return <>{contenido}<sup title="Pendiente de validar: no se puede publicar" className="ml-0.5 whitespace-nowrap rounded bg-dic-naranja/15 px-1 text-[9px] font-normal uppercase tracking-wide text-dic-naranja">pendiente</sup></>;
}

type BotonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variante?: "principal" | "secundario" | "claro" };
export function Boton({ variante = "principal", className = "", ...p }: BotonProps) {
  const base = "inline-flex items-center justify-center rounded-full font-cooper transition-transform active:scale-[0.97] disabled:cursor-not-allowed";
  const v = variante === "principal"
    ? "bg-dic-naranja text-dic-rosa-claro hover:bg-dic-naranja-pulsado active:bg-dic-naranja-pulsado disabled:bg-dic-desactivado disabled:text-dic-marron/55"
    : variante === "claro"
      ? "bg-dic-rosa-claro text-dic-marron hover:bg-white"
      : "border-2 border-dic-marron bg-transparent text-dic-marron hover:bg-dic-marron hover:text-dic-rosa-claro disabled:opacity-30";
  return <button type="button" {...p} className={`${base} ${v} ${className}`} />;
}

/** Chips de alérgenos: «SIGLA · Nombre», de la base, sin color por alérgeno. */
export function Chips({ tarta, compactos = false }: { tarta: CampanaTarta; compactos?: boolean }) {
  if (!tarta.alergenos.length) return null;
  if (compactos) {
    return <span className="text-[11px] font-bold lg:text-xs" aria-label={`Alérgenos: ${tarta.alergenos.map((a) => a.nombre).join(", ")}`}>
      {tarta.alergenos.map((a) => a.sigla).join(" · ")}
    </span>;
  }
  return <ul aria-label={`Alérgenos de ${tarta.nombre}`} className="flex flex-wrap gap-1.5">
    {tarta.alergenos.map((a) => <li key={a.codigo} title={a.nombre} className="rounded-full border border-dic-marron/25 bg-white px-2 py-0.5 text-[11px] leading-[15px] lg:text-[13px]">
      <span className="font-bold">{a.sigla}</span> · {a.nombre}
    </li>)}
  </ul>;
}

/** Hueco del kit: vacío (contorno del vaso) o con la foto y el color de la receta. */
export function Hueco({ foto, color, alt, etiqueta, onQuitar, repetida, pequeno = false }: {
  foto?: string | undefined; color?: string | undefined; alt?: string | undefined; etiqueta: string; onQuitar?: (() => void) | undefined; repetida?: number | undefined; pequeno?: boolean | undefined;
}) {
  const r = pequeno ? "rounded-[10px]" : "rounded-[14px] lg:rounded-[18px]";
  if (!foto) {
    return <div className={`aspect-[3/4] w-full ${r} border-2 border-dashed border-dic-marron/30 bg-dic-rosa-claro`} role="img" aria-label="Hueco libre" />;
  }
  const contenido = <>
    <span className="anim-vuela absolute inset-[18%] overflow-hidden rounded-full border-[3px] border-dic-rosa-claro bg-white">
      <img src={foto} alt="" className="h-full w-full object-cover" loading="lazy" decoding="async" />
    </span>
    {repetida && repetida > 1 ? <span className="anim-salto absolute -right-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full bg-dic-marron text-[10px] font-bold text-dic-rosa-claro">×{repetida}</span> : null}
  </>;
  if (!onQuitar) return <div className={`relative aspect-[3/4] w-full ${r}`} style={{ backgroundColor: color }} role="img" aria-label={alt}>{contenido}</div>;
  return <button type="button" onClick={onQuitar} aria-label={etiqueta} className={`relative aspect-[3/4] w-full ${r} transition-transform active:scale-95`} style={{ backgroundColor: color }}>{contenido}</button>;
}

/** Botones − / + (44 × 44; 40 en la compra). El «+» bloqueado no se desactiva para poder avisar al tocarlo. */
export function Contador({ n, onMenos, onMas, masBloqueado, etiquetaMenos, etiquetaMas, deshabilitado, pequeno, onBloqueado }: {
  n: number; onMenos: () => void; onMas: () => void; masBloqueado: boolean; etiquetaMenos: string; etiquetaMas: string;
  deshabilitado?: boolean | undefined; pequeno?: boolean | undefined; onBloqueado?: (() => void) | undefined;
}) {
  const [temblor, setTemblor] = useState(0);
  const t = pequeno ? "h-10 w-10" : "h-11 w-11";
  const btn = `grid ${t} place-items-center rounded-full border-2 border-dic-marron bg-white text-xl leading-none text-dic-marron transition-transform active:scale-[0.92] active:bg-dic-marron active:text-dic-rosa-claro`;
  const off = "border-dic-marron/25 text-dic-marron/35";
  return <span className="flex items-center gap-2">
    <button type="button" aria-label={etiquetaMenos} disabled={deshabilitado || n === 0} onClick={onMenos} className={`${btn} disabled:border-dic-marron/25 disabled:text-dic-marron/35 disabled:active:scale-100 disabled:active:bg-white`}>−</button>
    <span key={n} className="anim-salto w-6 text-center font-cooper text-xl tabular-nums" aria-label={`${n}`}>{n}</span>
    <button type="button" aria-label={etiquetaMas} aria-disabled={masBloqueado || deshabilitado} disabled={deshabilitado}
      onClick={() => { if (masBloqueado) { setTemblor((x) => x + 1); onBloqueado?.(); } else onMas(); }}
      className={`${btn} ${masBloqueado || deshabilitado ? off : ""}`}>
      <span key={temblor} className={temblor ? "anim-temblor" : ""}>+</span>
    </button>
  </span>;
}

/** Aviso breve (F-04): 2 s. */
export function useAviso(): [string | null, (m: string) => void] {
  const [msg, setMsg] = useState<string | null>(null);
  const t = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(t.current), []);
  return [msg, (m: string) => { clearTimeout(t.current); setMsg(m); t.current = setTimeout(() => setMsg(null), 2400); }];
}
export function Aviso({ msg }: { msg: string | null }) {
  return <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-50 lg:bottom-10">
    {msg && <p className="anim-toast absolute left-1/2 max-w-[90vw] -translate-x-1/2 rounded-full bg-dic-marron px-5 py-2.5 text-center text-sm text-dic-rosa-claro shadow-lg">{msg}</p>}
  </div>;
}
