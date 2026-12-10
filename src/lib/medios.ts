// A10 · Recursos de Comunicación (T-006) en el almacén público `configurador` de Supabase.
//
// Cada archivo se localiza por su nombre (ficha B1 §3.4), a partir del identificador de la base: no se usan
// los campos media_url. Sustituir una pieza = subir otra con el mismo nombre (sin código ni publicación).
// Si una pieza no está, quien la usa enseña lo provisional (colores planos), nunca un hueco roto.

import type { FormatoId } from "@/lib/catalogo";

export const ALMACEN =
  "https://yseuxchiumkwbcovkowu.supabase.co/storage/v1/object/public/configurador";

const url = (carpeta: string, archivo: string) => `${ALMACEN}/${carpeta}/${archivo}`;

export const medios = {
  /** Capa del ingrediente para el montaje (WebP 1024 × 512 con transparencia). */
  capa: (id: number) => url("ingredientes", `cfg_ing_${id}_capa.webp`),
  /** Animación del ingrediente (MP4 512 × 512, en bucle y sin sonido). */
  animacion: (id: number) => url("ingredientes", `cfg_ing_${id}_anim.mp4`),
  /** Póster de la animación (WebP 512 × 512). */
  poster: (id: number) => url("ingredientes", `cfg_ing_${id}_poster.webp`),
  receta: (id: number) => url("recetas", `cfg_rec_${id}_foto.webp`),
  pack: (id: number) => url("packs", `cfg_pack_${id}_foto.webp`),
  /** Fondo y frente del recipiente. Las máscaras (interior) van en el código: recipientes-datos.ts. */
  recipiente: (f: FormatoId, parte: "fondo" | "frente") =>
    url("recipientes", `cfg_recipiente_${f}_${parte}.webp`),
  crumble: () => url("recipientes", "cfg_crumble_capa.webp"),
  /** Líquido del shake: leche, vegetal, matcha-leche o matcha-vegetal. */
  liquido: (id: string) => url("recipientes", `cfg_liquido_${id}.webp`),
};

/** Foto de referencia del kit (la del kit 13, decisión de Dirección del 10/12): solo imagen, no un kit prediseñado. */
export const FOTO_KIT_REFERENCIA = medios.pack(13);
