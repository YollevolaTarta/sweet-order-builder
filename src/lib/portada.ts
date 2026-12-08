// A7 (Dirección, 08/12/2026) · Portada «/», provisional hasta que Comunicación diseñe una portada:
//   · /?canal=qr (entrada antigua del QR de la tablet) → /qr (QR de la tienda);
//   · tienda inaugurada → /recoger; sin inaugurar (o si no se puede saber) → /kit.
// El kiosko vive en /tienda/<tienda>; la pantalla antigua de la tablet ya no se usa.

export type DestinoPortada = "/qr" | "/recoger" | "/kit";

/** Destino de «/». `abierta`: null mientras se comprueba la fecha de apertura. */
export function destinoPortada(search: string, abierta: boolean | null): DestinoPortada | null {
  if (new URLSearchParams(search).get("canal") === "qr") return "/qr";
  if (abierta === null) return null;
  return abierta ? "/recoger" : "/kit";
}
