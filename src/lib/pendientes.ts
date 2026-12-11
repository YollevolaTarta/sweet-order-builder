// A10 · Texto del botón de pago con datos pendientes (T-006: kit_08, recoger_12).
// A10.2 · Con un solo dato pendiente dice cuál falta (textos-configurador: «Falta: {campo}»).
export const textoFaltan = (n: number, campo?: string) =>
  n === 1 ? (campo ? `Falta: ${campo}` : "Falta 1 dato") : `Faltan ${n} datos`;

/** A10.2: aviso de un dato pendiente. Vacío → «Nos falta este dato»; escrito pero mal → qué revisar. */
export function avisoCampo(clave: string, valor: string): string {
  if (!valor.trim()) return "Nos falta este dato";
  if (clave === "email") return "Revisa el email: parece que le falta algo";
  if (clave === "telefono") return "Revisa el teléfono";
  return "Nos falta este dato";
}
