// A6 · Contenido del QR de tienda. Se reutilizan los textos de la tablet («Tu pedido es el», «Te avisamos cuando esté
// listo») y de la web (datos, condiciones y pago). Lo nuevo queda PENDIENTE (DEC-020): lo dan Comunicación y Legal.
// Lo pendiente no se publica (B8).
import type { Texto } from "@/lib/diciembre-contenido";

const ok = (texto: string): Texto => ({ texto, validado: true });
const pendiente = (texto: string): Texto => ({ texto, validado: false });

/** Pantalla de pedido confirmado del QR (Dirección, A8, 08/12/2026; el mismo texto que el email). */
export const AVISO_LISTO = ok(
  "Mira la pantalla de tienda para saber cuándo tu pedido está listo 🍰",
);

/** QR apagado, fuera de horario o tienda sin inaugurar (Comunicación). */
export const QR_NO_DISPONIBLE = pendiente("Ahora mismo no se pueden hacer pedidos por QR.");

/** Condiciones de compra del QR (Legal, E5). */
export const CONDICIONES_QR = pendiente("Condiciones de compra del QR pendientes de Legal.");

/** Lista de contenido sin validar del QR. Para publicar tiene que estar vacía (B8). */
export function pendientesQr(): string[] {
  const p: string[] = [];
  for (const [nombre, t] of [
    ["Aviso «QR no disponible»", QR_NO_DISPONIBLE],
    ["Condiciones de compra del QR", CONDICIONES_QR],
  ] as const)
    if (!t.validado) p.push(nombre);
  return p;
}
