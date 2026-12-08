// A3 · Recipiente PROVISIONAL por capas (crumble, crema y toppings) en colores planos.
// Sin decisiones creativas: lo sustituyen los recursos de Comunicación en A10 (ficha B1). Solo dibuja lo
// que se ha elegido, en el orden en que se monta, para que el cliente vea su tarta formarse.

import type { FormatoId } from "@/lib/catalogo";

const CRUMBLE = "oklch(0.78 0.07 70)";
const VACIO = "oklch(0.96 0.01 80)";
const BORDE = "oklch(0.35 0.03 40)";

export function Recipiente({
  formato,
  crema,
  toppings = [],
  className = "",
  titulo,
}: {
  formato: FormatoId | null;
  /** Color de la crema (null = aún sin elegir). */
  crema: string | null;
  /** Colores de los toppings, en orden. */
  toppings?: string[];
  className?: string;
  titulo?: string;
}) {
  const f = formato ?? "lata";
  const capas = [
    { color: CRUMBLE, alto: f === "abierta" ? 14 : 18 },
    { color: crema ?? VACIO, alto: f === "abierta" ? 22 : 34 },
    ...(toppings.length ? toppings : [null]).map((c) => ({
      color: c ?? VACIO,
      alto: f === "abierta" ? 8 : 14,
    })),
  ];
  // Caja de dibujo común; cada formato define su silueta y el hueco donde van las capas.
  const forma = {
    abierta: { x: 20, y: 70, w: 120, h: 50, rx: 24 },
    lata: { x: 40, y: 30, w: 80, h: 100, rx: 10 },
    shake: { x: 48, y: 20, w: 64, h: 120, rx: 8 },
    vaso: { x: 50, y: 50, w: 60, h: 80, rx: 6 },
  }[f];
  let base = forma.y + forma.h;
  const etiqueta = titulo ?? `Recipiente ${f}`;
  return (
    <svg viewBox="0 0 160 150" role="img" aria-label={etiqueta} className={className}>
      <title>{etiqueta}</title>
      <defs>
        <clipPath id={`clip-${f}`}>
          <rect x={forma.x} y={forma.y} width={forma.w} height={forma.h} rx={forma.rx} />
        </clipPath>
      </defs>
      <rect x={forma.x} y={forma.y} width={forma.w} height={forma.h} rx={forma.rx} fill={VACIO} />
      <g clipPath={`url(#clip-${f})`}>
        {capas.map((c, i) => {
          base -= c.alto;
          return (
            <rect
              key={i}
              x={forma.x}
              y={base}
              width={forma.w}
              height={c.alto}
              fill={c.color}
              data-capa={i}
            />
          );
        })}
      </g>
      <rect
        x={forma.x}
        y={forma.y}
        width={forma.w}
        height={forma.h}
        rx={forma.rx}
        fill="none"
        stroke={BORDE}
        strokeWidth={2}
      />
      {f === "shake" && (
        <line x1={95} y1={6} x2={86} y2={60} stroke={BORDE} strokeWidth={4} strokeLinecap="round" />
      )}
      {f === "lata" && (
        <rect
          x={forma.x - 4}
          y={forma.y - 6}
          width={forma.w + 8}
          height={8}
          rx={3}
          fill="none"
          stroke={BORDE}
          strokeWidth={2}
        />
      )}
    </svg>
  );
}
