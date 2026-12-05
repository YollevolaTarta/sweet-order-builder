// T-031 (B5): contenido fijo de /web/diciembre según el paquete aprobado B5_entrega_v1 (Comunicación,
// aprobado por Dirección el 04/12/2026). Lo que viene del servidor (precio, fechas, tartas por kit,
// nombres, descripciones, chips, disponibilidad…) NO está aquí: lo trae campana_publica.
//
// Contenido pendiente de validar (T-007b, Legal T-032, SEUR): `validado: false`. La página lo marca como
// pendiente y NO se puede publicar mientras quede alguno (lista de comprobación B8: `pendientesDePublicar()`).

export type Texto = { texto: string; validado: boolean };
const ok = (texto: string): Texto => ({ texto, validado: true });
const pendiente = (texto: string): Texto => ({ texto, validado: false });

const R = "/diciembre/";

/** Foto, colores y línea de sabor por receta (especificaciones §2, F-07; cambios_datos §3). */
export const RECETAS: Record<number, { foto: string; alt: string; fondo: string; solido: string; sabor: Texto }> = {
  17: { foto: `${R}ld26_s03_receta-17-calabaza-vainilla_1x1_800.webp`, alt: "Tarta en vaso de basque cheesecake con calabaza y vainilla", fondo: "#FFE6CC", solido: "#F2A05A",
    sabor: pendiente("Queso azul de Bizkaia, calabaza y vainilla. El dulce-salado que engancha a la primera cucharada.") },
  18: { foto: `${R}ld26_s03_receta-18-pistacho-limon_1x1_800.webp`, alt: "Tarta en vaso de basque cheesecake con pistacho y limón", fondo: "#E6F0CF", solido: "#93B04E",
    sabor: pendiente("Queso azul de Bizkaia, pistacho y un golpe de limón. Intensa, fresca e imposible de compartir.") },
  19: { foto: `${R}ld26_s03_receta-19-pera-vainilla_1x1_800.webp`, alt: "Tarta en vaso de basque cheesecake con pera y vainilla", fondo: "#F4EFC8", solido: "#C9B24E",
    sabor: pendiente("Queso azul de Bizkaia con la mermelada de pera y vainilla que eligió la comunidad. Ganó por algo.") },
  20: { foto: `${R}ld26_s03_receta-20-sesamo-cardamomo_1x1_800.webp`, alt: "Tarta en vaso de lemon pie con sésamo negro y cardamomo", fondo: "#E8E4DE", solido: "#3F3A38",
    sabor: pendiente("Limón, sésamo negro tostado y cardamomo. La que deja a todos preguntando qué lleva.") },
  21: { foto: `${R}ld26_s03_receta-21-arandanos-cafe_1x1_800.webp`, alt: "Tarta en vaso de vainilla con arándanos y café", fondo: "#E7E0F3", solido: "#5A4A8C",
    sabor: pendiente("Vainilla de verdad, arándanos y un punto de café. Pide sobremesa larga.") },
  22: { foto: `${R}ld26_s03_receta-22-pecan-mango_1x1_800.webp`, alt: "Tarta en vaso de vainilla con pecán y mango", fondo: "#F7E3CB", solido: "#A86A3B",
    sabor: pendiente("La crema que ganó la votación: pecán y mango sobre vainilla. La favorita de la comunidad.") },
};
export const RECETA_POR_DEFECTO = { foto: "", alt: "", fondo: "#FFFFFF", solido: "#4A1C12", sabor: ok("") };
export const recetaVisual = (id: number) => RECETAS[id] ?? RECETA_POR_DEFECTO;

/** Nombre partido en dos (T-4): «Basque Cheesecake · Calabaza y vainilla» → crema + sabor. Sin « · », entero. */
export function partirNombre(nombre: string, crema: string): { arriba: string; abajo: string } {
  const i = nombre.indexOf(" · ");
  if (i < 0) return { arriba: crema, abajo: nombre };
  return { arriba: nombre.slice(0, i), abajo: nombre.slice(i + 3) };
}

/** Datos sin campo en la base (F-08, T-2). Unidades = cupo de la campaña; plazo, pendiente de SEUR y Legal. */
export const UNIDADES_KITS = 30;
export const PLAZO_ENTREGA = pendiente("24 h");

export const RECURSOS = {
  logo: `${R}ld26_s00_logo-sello_600.webp`,
  compartir: `${R}ld26_compartir_1200x630.jpg`,
  kitAbierto: `${R}ld26_s05_kit-abierto_1x1_1024.webp`,
  laminaVertical: `${R}ld26_s06_instrucciones_vertical_1080.webp`,
  laminaHorizontal: `${R}ld26_s06_instrucciones_horizontal_1920.webp`,
  iconos: { frio: `${R}ld26_s02_icono-frio_48.svg`, horno: `${R}ld26_s02_icono-sin-horno_48.svg`, dosificado: `${R}ld26_s02_icono-dosificado_48.svg`, pago: `${R}ld26_s02_icono-pago-seguro_48.svg` },
  videos: {
    hero: { movil: `${R}ld26_s01_hero-video_9x16_720.mp4`, escritorio: `${R}ld26_s01_hero-video_16x9_1920.mp4`, posterMovil: `${R}ld26_s01_hero-poster_9x16_1080.webp`, posterEscritorio: `${R}ld26_s01_hero-poster_16x9_1920.webp`, alt: "Las seis tartas en vaso de Yo Llevo la Tarta, apareciendo una a una" },
    montaje: { movil: `${R}ld26_s06_montaje-video_9x16_720.mp4`, escritorio: `${R}ld26_s06_montaje-video_16x9_1920.mp4`, posterMovil: `${R}ld26_s06_montaje-poster_9x16_1080.webp`, posterEscritorio: `${R}ld26_s06_montaje-poster_16x9_1920.webp`, alt: "Montaje de una tarta en vaso: base de crumble y crema con manga pastelera" },
    asier: { movil: `${R}ld26_s07_asier-video_9x16_720.mp4`, escritorio: `${R}ld26_s07_asier-video_16x9_1920.mp4`, posterMovil: `${R}ld26_s07_asier-poster_9x16_1080.webp`, posterEscritorio: `${R}ld26_s07_asier-poster_16x9_1920.webp`, alt: "El fundador de Yo Llevo la Tarta montando una tarta en vaso y probándola" },
  },
} as const;

export const INSTAGRAM = { usuario: "@yollevolatarta", url: "https://www.instagram.com/yollevolatarta/" };

/** Viñetas de «Cómo se juega» (textos.md §6). `{fecha_envio}` y `{plazo}` los pone la página. */
export const VINETAS: { titulo: string; texto: string }[] = [
  { titulo: "Te llega en frío.", texto: "Tu kit sale el {fecha_envio} y llega en {plazo}." },
  { titulo: "Organiza los envases.", texto: "Cremas, toppings y crumble, cada uno con su etiqueta." },
  { titulo: "Rellena cada manga.", texto: "Una para cada crema y para cada topping." },
  { titulo: "Monta las tartas que has pedido…", texto: "Capa a capa, como en las instrucciones." },
  { titulo: "…o juega con tus combinaciones.", texto: "Cambia el topping, mezcla cremas: aquí mandas tú." },
  { titulo: "¡A disfrutar!", texto: "Un plan fácil y divertido, con tartas diferentes y riquísimas." },
];

/** Sección 7 (⚖️ pendiente de Legal: afirmación de elaboración propia; la campaña se elabora en Artxanda). */
export const HECHO_POR_NOSOTROS = {
  titulo: pendiente("Hecho en nuestro obrador"),
  linea: pendiente("Cremas, mermeladas y crumble los hacemos nosotros, uno a uno. Nada de bote."),
};

/** Galleta sin gluten (⚖️ pendiente de Legal) y trazas (T-007b, pendiente de validación de Artxanda). */
export const TRAZAS = pendiente("Todas pueden contener trazas de frutos de cáscara, cacahuetes y gluten.");
export const GALLETA = pendiente("El crumble lleva galleta sin gluten, pero se elabora en un obrador que puede contener trazas de gluten. No aptas para personas celíacas.");

/** Preguntas frecuentes (textos.md §8). `{…}` los pone la página. */
export const PREGUNTAS: { p: string; r: Texto }[] = [
  { p: "¿Llega a mi ciudad?", r: ok("Enviamos a toda la España peninsular. De momento no llegamos a las islas, a Ceuta ni a Melilla, ni fuera de España.") },
  { p: "¿Cómo lo compro?", r: ok("Elige tus {n_tartas} tartas en el tablero, rellena tus datos y paga. Solo se vende aquí, online.") },
  { p: "¿Llevan gluten? ¿Y otros alérgenos?", r: pendiente("No son aptas para personas celíacas. El crumble lleva galleta sin gluten, pero se elabora en un obrador que puede contener trazas de gluten. Los alérgenos de cada receta los tienes en su tarjeta y la información completa, en «Información alimentaria».") },
  { p: "¿Cuándo llega?", r: ok("Todos los kits se envían el {fecha_envio}, en frío, y llegan en {plazo}.") },
  { p: "¿Cuántas elijo? ¿Puedo repetir?", r: ok("Eliges {n_tartas} de {n_recetas} y puedes repetir: cuatro iguales o una de cada, como quieras.") },
  { p: "¿Llega bien?", r: ok("Viaja en frío y llega en {plazo}. Cada componente va en su envase y las tartas las montas tú en casa, así que viajan protegidas.") },
  { p: "¿Puedo recogerlo en tienda?", r: ok("No. Este kit solo se vende online y te lo llevamos a casa.") },
  { p: "¿Puedo enviarlo a otra dirección?", r: ok("Sí. Pon la dirección donde vayas a estar el día de la entrega: tu casa, la de tu familia o tu trabajo.") },
  { p: "¿Puedo pedir más de un kit?", r: ok("Sí. Con «Añadir otro kit» eliges las tartas de cada uno en el mismo pedido.") },
  { p: "¿Hace falta horno? ¿Es difícil?", r: ok("Nada de horno. Todo viene preparado, dosificado y con instrucciones. Montarlas es la mitad de la gracia.") },
  { p: "¿Cómo se conserva?", r: pendiente("") },
  { p: "¿Hasta cuándo puedo pedirlo?", r: ok("Hasta el {fecha_cierre} a las {hora_cierre}, o hasta que se acaben los kits.") },
];

/** Nivel 3 · información alimentaria por componente (T-007b). Todo pendiente hasta la validación de Artxanda. */
export type Componente = { nombre: string; ingredientes: Texto; peso: Texto };
const comp = (nombre: string): Componente => ({ nombre, ingredientes: pendiente(""), peso: pendiente("") });
export const CRUMBLE = comp("Crumble de galleta");
/** Por ingrediente_id de la crema o del topping (los de las recetas 17-22). */
export const COMPONENTES: Record<string, Componente> = {
  "Basque Cheesecake": comp("Basque Cheesecake"),
  "Lemon Pie": comp("Lemon Pie"),
  "Vainilla Real": comp("Vainilla Real"),
  "Mermelada Calabaza y vainilla": comp("Mermelada de calabaza y vainilla"),
  "Crema Pistacho y limón": comp("Crema de pistacho y limón"),
  "Mermelada Pera y vainilla": comp("Mermelada de pera y vainilla"),
  "Crema Sésamo negro y cardamomo": comp("Crema de sésamo negro y cardamomo"),
  "Mermelada Arándanos y café": comp("Mermelada de arándanos y café"),
  "Crema Pecana y mango": comp("Crema de pecana y mango"),
};
export const componente = (nombre: string): Componente => COMPONENTES[nombre] ?? comp(nombre);
export const CONSERVACION = pendiente("");
export const OPERADOR = pendiente("");

/** Lista de contenido sin validar. Para publicar tiene que estar vacía (B8). */
export function pendientesDePublicar(): string[] {
  const p: string[] = [];
  for (const [id, r] of Object.entries(RECETAS)) if (!r.sabor.validado) p.push(`Línea de sabor receta ${id}`);
  if (!PLAZO_ENTREGA.validado) p.push("Plazo de entrega");
  if (!HECHO_POR_NOSOTROS.titulo.validado || !HECHO_POR_NOSOTROS.linea.validado) p.push("Sección «Hecho en nuestro obrador»");
  if (!TRAZAS.validado) p.push("Frase de trazas");
  if (!GALLETA.validado) p.push("Mención de la galleta sin gluten");
  PREGUNTAS.forEach((q, i) => { if (!q.r.validado) p.push(`Pregunta ${i + 1}`); });
  for (const c of [CRUMBLE, ...Object.values(COMPONENTES)]) {
    if (!c.ingredientes.validado) p.push(`Ingredientes: ${c.nombre}`);
    if (!c.peso.validado) p.push(`Peso neto: ${c.nombre}`);
  }
  if (!CONSERVACION.validado) p.push("Conservación");
  if (!OPERADOR.validado) p.push("Operador");
  return p;
}

/** Sustituye {clave} por su valor. */
export function rellenar(texto: string, datos: Record<string, string | number>): string {
  return texto.replace(/\{(\w+)\}/g, (m, k: string) => (k in datos ? String(datos[k]) : m));
}
