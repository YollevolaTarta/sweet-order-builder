// A4 · Contenido de /kit. Reutiliza el contenido aprobado de la landing B5 (diciembre-contenido.ts).
// Lo que solo valía para la campaña de diciembre (elegir 4 de 6, fechas y condiciones de diciembre) queda
// PENDIENTE (DEC-020): los textos definitivos los dan Comunicación y Legal. Lo pendiente no se publica (B8).

import { PREGUNTAS, pendientesDePublicar, type Texto } from "@/lib/diciembre-contenido";

const pendiente = (texto: string): Texto => ({ texto, validado: false });

export const META_KIT = {
  titulo: "Yo Llevo la Tarta en Casa · Kits para montar tus tartas",
  descripcion: pendiente(
    "Kits para montar 4 tartas en vaso en casa, sin horno. Envío en frío a la península.",
  ),
};

// A10.2 · Textos de Comunicación (textos-configurador §1.1, kit.portada.recetas). «Seis» va escrito:
// si cambia el número de recetas del kit, hay que cambiar también este titular.
export const TITULO_ELIGE: Texto = { texto: "Seis tartas para combinar", validado: true };
export const SUBTITULO_ELIGE: Texto = {
  texto: "Elige un kit listo para jugar o monta el tuyo, tarta a tarta. Puedes repetir.",
  validado: true,
};

/** Preguntas de la landing con las dos que solo valían para el tablero de diciembre, pendientes. */
export const PREGUNTAS_KIT: { p: string; r: Texto }[] = PREGUNTAS.map((q) =>
  q.p === "¿Cómo lo compro?"
    ? {
        p: q.p,
        r: pendiente(
          "Elige un kit diseñado o crea el tuyo, rellena tus datos y paga. Solo se vende aquí, online.",
        ),
      }
    : q.p === "¿Cuántas elijo? ¿Puedo repetir?"
      ? {
          p: q.p,
          r: pendiente(
            "En «Crea tu kit» eliges las {n_tartas} tartas: crema y topping de cada una. Puedes repetir.",
          ),
        }
      : q.p === "¿Puedo pedir más de un kit?"
        ? {
            p: q.p,
            r: pendiente(
              "Sí. Con «Añadir otro kit» sumas al mismo pedido kits diseñados o creados por ti.",
            ),
          }
        : q,
);

/** Condiciones del kit por ciclos: las de diciembre ya no valen (fechas y producto). Legal (E5). */
export const CONDICIONES_KIT = pendiente("Condiciones del kit pendientes de Legal.");

/** Entrega prevista tras la expedición (SEUR y Legal). */
/** Lista de contenido sin validar de /kit. Para publicar tiene que estar vacía (B8). */
export function pendientesKit(): string[] {
  const p = pendientesDePublicar().filter((x) => !/^Pregunta \d+$/.test(x));
  PREGUNTAS_KIT.forEach((q, i) => {
    if (!q.r.validado) p.push(`Pregunta ${i + 1}`);
  });
  for (const [nombre, t] of [
    ["Descripción para compartir", META_KIT.descripcion],
    ["Título de «Elige»", TITULO_ELIGE],
    ["Subtítulo de «Elige»", SUBTITULO_ELIGE],
    ["Condiciones del kit", CONDICIONES_KIT],
  ] as const)
    if (!t.validado) p.push(nombre);
  return p;
}
