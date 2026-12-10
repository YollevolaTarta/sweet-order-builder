// A10 · Recipiente con montaje fotográfico por capas (Comunicación, T-006 §3; ficha A10 §4).
//
// Orden: fondo del recipiente → capas del contenido recortadas por la máscara → frente del recipiente.
// Las capas se pintan de arriba abajo: cada una va de su borde superior al fondo y la de abajo tapa el pie
// de la de arriba, dejando ver su borde ondulado. Altos de cada hueco: `recipientes-datos.ts`.
//
// Solo dibuja lo que ya está elegido: no toca el estado de la selección. Si falta una pieza en el almacén,
// se ve lo provisional (colores planos de A3), nunca un hueco roto.

import { useId, useRef, useState } from "react";
import { useVisible } from "@/lib/visible";
import type { FormatoId } from "@/lib/catalogo";
import { colorFor } from "@/lib/ingredientes";
import { medios } from "@/lib/medios";
import { RECIPIENTES } from "@/lib/recipientes-datos";
import { montaje } from "@/lib/montaje";

const CRUMBLE = "oklch(0.78 0.07 70)";
const LIQUIDO: Record<string, string> = {
  leche: "#F4EFE6",
  vegetal: "#EADFC8",
  "matcha-leche": "#C9D9A5",
  "matcha-vegetal": "#BFD08F",
};

export function Recipiente({
  formato,
  cremaId = null,
  toppingIds = [],
  liquido = null,
  conCrumble = true,
  className = "",
  titulo,
  decorativo = false,
}: {
  formato: FormatoId | null;
  /** Crema elegida (null = aún sin elegir). */
  cremaId?: number | null | undefined;
  /** Toppings elegidos, en orden. */
  toppingIds?: number[] | undefined;
  /** Líquido del shake (leche, vegetal, matcha-leche, matcha-vegetal). */
  liquido?: string | null | undefined;
  /** El crumble se ve desde que hay formato (todas las tartas empiezan igual); false = recipiente vacío. */
  conCrumble?: boolean | undefined;
  className?: string | undefined;
  titulo?: string | undefined;
  /** Dentro de un botón que ya se nombra solo: oculto a lectores de pantalla. */
  decorativo?: boolean | undefined;
}) {
  const f = formato ?? "lata";
  const d = RECIPIENTES[f];
  const id = useId().replace(/:/g, "");
  const ref = useRef<SVGSVGElement>(null);
  const visible = useVisible(ref);
  const [fallos, setFallos] = useState<Record<string, true>>({});
  const falla = (k: string) => setFallos((x) => (x[k] ? x : { ...x, [k]: true }));
  const etiqueta = titulo ?? `Recipiente ${f}`;

  const { capas: m, ancho, borde } = montaje(f, { cremaId, toppingIds, liquido, conCrumble });
  const pos = m.map((c) => ({
    ...c,
    src:
      c.tipo === "crumble"
        ? medios.crumble()
        : c.tipo === "liquido"
          ? medios.liquido(c.liquido)
          : medios.capa(c.id),
    color:
      c.tipo === "crumble"
        ? CRUMBLE
        : c.tipo === "liquido"
          ? (LIQUIDO[c.liquido] ?? "#F4EFE6")
          : colorFor(String(c.id)),
  }));
  const capas = pos;

  return (
    <svg
      ref={ref}
      viewBox="0 0 1024 1024"
      {...(decorativo ? { "aria-hidden": true } : { role: "img", "aria-label": etiqueta })}
      className={className}
      data-recipiente={f}
      data-capas={capas.map((c) => c.clave).join(",")}
    >
      {!decorativo && <title>{etiqueta}</title>}
      <defs>
        <clipPath id={`m-${id}`}>
          <polygon points={d.mascara} />
        </clipPath>
      </defs>
      {!visible || fallos["fondo"] ? (
        <polygon
          points={d.mascara}
          fill="#FFFFFF"
          stroke="#4A1C12"
          strokeOpacity={0.25}
          strokeWidth={6}
        />
      ) : (
        <image
          href={medios.recipiente(f, "fondo")}
          width={1024}
          height={1024}
          onError={() => falla("fondo")}
        />
      )}
      {visible && (
        <g clipPath={`url(#m-${id})`}>
          {/* De arriba abajo: la capa inferior se pinta después y tapa el pie de la superior. */}
          {[...pos]
            .reverse()
            .map((c) =>
              fallos[c.clave] ? (
                <rect
                  key={c.clave}
                  x={d.caja.x0}
                  y={c.y + borde}
                  width={ancho}
                  height={c.alto - borde}
                  fill={c.color}
                  data-capa={c.clave}
                />
              ) : (
                <image
                  key={c.clave}
                  href={c.src}
                  x={d.caja.x0}
                  y={c.y}
                  width={ancho}
                  height={c.alto}
                  preserveAspectRatio="xMidYMin slice"
                  onError={() => falla(c.clave)}
                  data-capa={c.clave}
                />
              ),
            )}
        </g>
      )}
      {visible && !fallos["frente"] && (
        <image
          href={medios.recipiente(f, "frente")}
          width={1024}
          height={1024}
          onError={() => falla("frente")}
        />
      )}
    </svg>
  );
}
