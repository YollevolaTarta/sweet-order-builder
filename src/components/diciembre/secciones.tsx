// T-031 (B5): secciones de /web/diciembre según el diseño aprobado B5_entrega_v1. Solo presentación.
import * as Acordeon from "@radix-ui/react-accordion";
import type { ReactNode } from "react";
import { SiteFooter } from "@/components/site-footer";
import {
  GALLETA, HECHO_POR_NOSOTROS, INSTAGRAM, PLAZO_ENTREGA, PREGUNTAS, RECURSOS, TRAZAS, UNIDADES_KITS, VINETAS, rellenar,
} from "@/lib/diciembre-contenido";
import { Boton, Pend, eur, irA } from "./piezas";
import { VideoFondo } from "./video-fondo";
import { PORTADA_KIT } from "@/lib/medios";

export type DatosPagina = {
  precio: number | null; n_tartas: number; n_recetas: number;
  fecha_cierre: string; hora_cierre: string; fecha_envio: string;
  /** A4: kits del ciclo a la venta (pegatina). Sin dato, el de la campaña de diciembre. */
  cupo?: number | undefined;
};
const datosTexto = (d: DatosPagina): Record<string, string | number> => ({ ...d, cupo: d.cupo ?? UNIDADES_KITS, precio: d.precio !== null ? eur(d.precio) : "" });
/** Rellena {datos} y pone el plazo de entrega con su marca de pendiente (T-2: falta confirmarlo con SEUR y Legal). */
function conPlazo(texto: string, datos: Record<string, string | number>): ReactNode {
  const partes = texto.split("{plazo}");
  return partes.map((x, i) => <span key={i}>{rellenar(x, datos)}{i < partes.length - 1 && <Pend t={PLAZO_ENTREGA} />}</span>);
}

const ENVOLTORIO = "mx-auto w-full max-w-[1360px] px-4 lg:px-10";

/** Franja de aviso del sistema arriba del todo (cerrada, agotada, modo pruebas). */
export function FranjaAviso({ children }: { children: ReactNode }) {
  return <p role="status" className="bg-dic-marron px-4 py-3 text-center text-sm text-dic-rosa-claro">{children}</p>;
}

export function Cabecera({ n, onElegir }: { n: number; onElegir: () => void }) {
  return <header className="sticky top-0 z-30 border-b border-dic-marron/12 bg-dic-rosa">
    <div className={`${ENVOLTORIO} flex h-[60px] items-center justify-between gap-4 lg:h-[92px]`}>
      <div className="flex items-center gap-8">
        <img src={RECURSOS.logo} alt="Yo Llevo la Tarta" width={600} height={590} className="h-10 w-auto lg:h-14" />
        <nav aria-label="Secciones" className="hidden gap-7 text-[17px] underline underline-offset-4 lg:flex">
          <a href="#elige">Elige tu kit</a><a href="#como">Cómo se juega</a><a href="#preguntas">Preguntas</a>
        </nav>
      </div>
      <Boton onClick={onElegir} className="h-11 px-5 text-lg lg:h-[52px] lg:px-7 lg:text-xl">Elige tu kit</Boton>
    </div>
  </header>;
}

export function CabeceraCompra({ onVolver }: { onVolver: () => void }) {
  return <header className="sticky top-0 z-30 border-b border-dic-marron/12 bg-dic-rosa">
    <div className={`${ENVOLTORIO} flex h-[68px] items-center gap-4 lg:h-[92px]`}>
      <button type="button" onClick={onVolver} aria-label="Volver a la página" className="grid h-11 w-11 place-items-center rounded-full bg-white text-xl lg:hidden">←</button>
      <img src={RECURSOS.logo} alt="Yo Llevo la Tarta" width={600} height={590} className="hidden h-14 w-auto lg:block" />
      <h1 className="font-cooper text-[32px] lg:text-[44px]">Tu pedido</h1>
      <button type="button" onClick={onVolver} className="ml-auto hidden underline underline-offset-4 lg:block">← Volver a la página</button>
    </div>
  </header>;
}

function Pegatina({ className = "", unidades = UNIDADES_KITS }: { className?: string; unidades?: number }) {
  const puntos = Array.from({ length: 36 }, (_, i) => {
    const a = (i / 36) * Math.PI * 2; const r = i % 2 ? 46 : 50;
    return `${(50 + r * Math.cos(a)).toFixed(2)}% ${(50 + r * Math.sin(a)).toFixed(2)}%`;
  }).join(",");
  return <div role="img" aria-label={`Edición limitada, ${unidades} kits`} className={`grid -rotate-[10deg] place-items-center bg-dic-naranja text-center text-dic-rosa-claro ${className}`} style={{ clipPath: `polygon(${puntos})` }}>
    <span className="leading-none"><span className="block text-[11px] lg:text-[15px]">Edición<br />limitada</span><span className="block font-cooper text-[34px] leading-9 lg:text-[50px] lg:leading-[52px]">{unidades}</span><span className="block text-[11px] lg:text-[14px]">kits</span></span>
  </div>;
}

export function Hero({ d, onElegir, cargando }: { d: DatosPagina; onElegir: () => void; cargando: boolean }) {
  return <section className="bg-dic-rosa">
    <div className="lg:mx-auto lg:grid lg:max-w-[1360px] lg:grid-cols-[1fr_1.1fr] lg:items-center lg:gap-10 lg:px-10 lg:py-14">
      <div className="relative lg:order-2">
        <VideoFondo v={PORTADA_KIT} prioridad className="aspect-[4/5] w-full lg:aspect-[16/10] lg:rounded-[28px]" />
        <Pegatina unidades={d.cupo ?? UNIDADES_KITS} className="absolute right-4 top-6 h-[104px] w-[104px] lg:-right-4 lg:-top-6 lg:h-[150px] lg:w-[150px]" />
      </div>
      <div className="px-5 pb-9 pt-7 text-center lg:order-1 lg:p-0 lg:text-left">
        <h1 className="tit-rosa font-cooper text-[44px] leading-[46px] lg:text-[76px] lg:leading-[78px]">Elige {d.n_tartas} tartas.<br />Móntalas tú.</h1>
        <p className="mx-auto mt-5 max-w-[22em] text-[17px] leading-[25px] lg:mx-0 lg:text-[20px] lg:leading-[30px]">El kit para montar {d.n_tartas} tartas en vaso en casa. Sin horno, con ingredientes premium y todo listo para jugar.</p>
        {cargando || d.precio === null
          ? <div className="anim-esqueleto mx-auto mt-5 h-11 w-40 rounded-full bg-dic-rosa-claro/70 lg:mx-0" />
          : <p className="mt-5 font-cooper text-[40px] leading-[44px] lg:text-[52px] lg:leading-[56px]">{eur(d.precio)}</p>}
        <p className="mt-2 text-[14px] lg:text-[15px]">IVA y envío en frío incluidos · España peninsular</p>
        <div className="mt-5 flex flex-col items-center gap-4 lg:flex-row lg:items-center">
          <Boton onClick={onElegir} className="h-[56px] w-full text-[22px] lg:w-auto lg:px-10">Elige tu kit</Boton>
          {d.fecha_cierre && <p className="text-[14px] lg:text-[15px]">Pedidos hasta el {d.fecha_cierre} a las {d.hora_cierre}</p>}
        </div>
      </div>
    </div>
  </section>;
}

export function FranjaConfianza() {
  const items = [
    { i: RECURSOS.iconos.frio, t: <>Envío en frío en <Pend t={PLAZO_ENTREGA} /></> },
    { i: RECURSOS.iconos.horno, t: "Sin horno" },
    { i: RECURSOS.iconos.dosificado, t: "Todo dosificado" },
    { i: RECURSOS.iconos.pago, t: "Pago seguro" },
  ];
  return <section aria-label="Lo que incluye" className="bg-white">
    <ul className={`${ENVOLTORIO} grid grid-cols-2 gap-x-3 gap-y-4 py-5 lg:flex lg:justify-around lg:py-6`}>
      {items.map((x, k) => <li key={k} className="flex items-center gap-3 text-[15px] lg:text-[17px]"><img src={x.i} alt="" width={32} height={32} className="h-8 w-8 shrink-0" />{x.t}</li>)}
    </ul>
  </section>;
}

/** A4: /kit pasa su título y su subtítulo (pendientes de Comunicación); sin ellos, los de diciembre. */
export function SeccionElige({ d, children, titulo, subtitulo }: { d: DatosPagina; children: ReactNode; titulo?: ReactNode; subtitulo?: ReactNode }) {
  return <section id="elige" className="scroll-mt-[70px] bg-dic-rosa py-9 lg:scroll-mt-24 lg:py-[72px]">
    <div className={ENVOLTORIO}>
      <h2 className="tit-rosa text-center font-cooper text-[40px] leading-[44px] lg:text-[64px] lg:leading-[68px]">{titulo ?? <>Elige {d.n_tartas} de {d.n_recetas}</>}</h2>
      <p className="mt-2 text-center text-[16px] lg:text-[19px]">{subtitulo ?? "Puedes repetir. Si una te enamora, pide cuatro iguales."}</p>
      <div className="mt-5 lg:mt-8">{children}</div>
    </div>
  </section>;
}

export function Caja({ d, onElegir }: { d: DatosPagina; onElegir: () => void }) {
  const capsula = "absolute rounded-full bg-white px-3.5 py-1.5 text-[13px] shadow-sm lg:text-[15px]";
  return <section className="bg-white py-9 lg:py-[72px]">
    <div className={`${ENVOLTORIO} lg:grid lg:grid-cols-2 lg:items-center lg:gap-14`}>
      <h2 className="text-center font-cooper text-[34px] leading-[38px] lg:hidden">Todo listo para jugar</h2>
      <div className="relative mt-5 lg:mt-0">
        <img src={RECURSOS.kitAbierto} alt="Kit abierto con los envases etiquetados de cremas, toppings y crumble, ocho mangas pasteleras vacías y cuatro vasos" width={1024} height={1024} loading="lazy" decoding="async" className="aspect-square w-full rounded-[24px] object-cover" />
        <span className={`${capsula} left-3 top-3`}>Cremas y toppings en su envase</span>
        <span className={`${capsula} right-3 top-1/2`}>Vasos</span>
        <span className={`${capsula} bottom-3 left-3`}>Mangas pasteleras vacías</span>
      </div>
      <div className="mt-5 text-center lg:mt-0 lg:text-left">
        <h2 className="hidden font-cooper text-[56px] leading-[60px] lg:block">Todo listo para jugar</h2>
        <p className="text-[17px] leading-[25px] lg:mt-5 lg:text-[20px] lg:leading-[30px]">Cada crema y cada topping llegan en su envase, con su etiqueta, junto al crumble de galleta y los vasos. Las mangas vienen vacías: las rellenas tú y empieza el juego.</p>
        <Boton onClick={onElegir} className="mt-6 h-[56px] w-full text-[22px] lg:w-auto lg:px-10">Elige tu kit</Boton>
      </div>
    </div>
  </section>;
}

export function ComoSeJuega({ d }: { d: DatosPagina }) {
  const datos = datosTexto(d);
  return <section id="como" className="scroll-mt-[70px] bg-dic-rosa py-9 lg:scroll-mt-24 lg:py-[72px]">
    <div className={ENVOLTORIO}>
      <h2 className="tit-rosa text-center font-cooper text-[40px] leading-[44px] lg:text-[64px] lg:leading-[68px]">Cómo se juega</h2>
      <p className="mt-2 text-center text-[16px] lg:text-[19px]">Sin horno y sin experiencia. Solo ganas.</p>
      <picture>
        <source media="(min-width: 1024px)" srcSet={RECURSOS.laminaHorizontal} width={1920} height={1154} />
        <img src={RECURSOS.laminaVertical} loading="lazy" decoding="async" width={1080} height={2115}
          alt="Instrucciones dibujadas en seis pasos: te llega en frío, organiza los envases, rellena cada manga, monta las tartas que has pedido o juega con tus combinaciones, y a disfrutar"
          className="mt-6 h-auto w-full rounded-[24px]" />
      </picture>
      <ol className="mt-4 grid gap-3 lg:mt-5 lg:grid-cols-3 lg:gap-4">
        {VINETAS.map((v, i) => <li key={i} className="flex gap-3 rounded-[20px] bg-white px-4 py-4 lg:px-5">
          <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-dic-naranja font-cooper text-lg text-dic-rosa-claro">{i + 1}</span>
          <p className="text-[15px] leading-[22px] lg:text-[16px]"><strong className="font-cooper text-[18px] font-normal lg:text-[20px]">{v.titulo}</strong>{" "}
            {conPlazo(v.texto, datos)}</p>
        </li>)}
      </ol>
      <VideoFondo v={RECURSOS.videos.montaje} diferido className="mx-auto mt-6 aspect-[4/5] w-full max-w-[860px] rounded-[24px] lg:aspect-video" />
    </div>
  </section>;
}

export function HechoPorNosotros() {
  return <section className="bg-white py-9 lg:py-[72px]">
    <div className={`${ENVOLTORIO} lg:grid lg:grid-cols-[minmax(0,520px)_1fr] lg:items-center lg:gap-14`}>
      <VideoFondo v={RECURSOS.videos.asier} diferido className="aspect-[4/5] w-full rounded-[24px]" />
      <div className="mt-6 text-center lg:mt-0 lg:text-left">
        <h2 className="font-cooper text-[34px] leading-[38px] lg:text-[56px] lg:leading-[60px]"><Pend t={HECHO_POR_NOSOTROS.titulo} /></h2>
        <p className="mt-4 text-[17px] leading-[25px] lg:text-[20px] lg:leading-[30px]"><Pend t={HECHO_POR_NOSOTROS.linea} /></p>
        <p className="mt-3 font-cooper text-[20px]">Yo Llevo la Tarta</p>
      </div>
    </div>
  </section>;
}

function Desplegable({ value, titulo, children, grande }: { value: string; titulo: ReactNode; children: ReactNode; grande?: boolean }) {
  return <Acordeon.Item value={value} className="rounded-[16px] bg-white">
    <Acordeon.Header>
      <Acordeon.Trigger className={`group flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left ${grande ? "font-cooper text-[20px] lg:text-[22px]" : "text-[15px] lg:text-[16px]"}`}>
        {titulo}<span aria-hidden="true" className="text-dic-naranja transition-transform duration-200 group-data-[state=open]:rotate-45">+</span>
      </Acordeon.Trigger>
    </Acordeon.Header>
    <Acordeon.Content className="overflow-hidden px-4 pb-4 text-[15px] leading-[23px] data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down">{children}</Acordeon.Content>
  </Acordeon.Item>;
}

export function Cierre({ d, onElegir }: { d: DatosPagina; onElegir: () => void }) {
  return <div className="rounded-[24px] bg-dic-naranja px-6 py-7 text-center text-dic-rosa-claro lg:flex lg:items-center lg:justify-between lg:gap-8 lg:rounded-[28px] lg:px-10 lg:py-8 lg:text-left">
    <div>
      <h2 className="tit-naranja font-cooper text-[28px] leading-[32px] lg:text-[44px] lg:leading-[48px]">Pedidos hasta el {d.fecha_cierre} a las {d.hora_cierre}</h2>
      <p className="mt-3 text-[16px] lg:text-[18px]">Los kits salen el {d.fecha_envio}. Cuando se acaban, se acaban.</p>
    </div>
    <Boton variante="claro" onClick={onElegir} className="mt-5 h-[52px] px-8 text-[22px] lg:mt-0 lg:shrink-0">Elige tu kit</Boton>
  </div>;
}

export function Preguntas({ d, bloquesLegales, preguntas = PREGUNTAS }: { d: DatosPagina; bloquesLegales: ReactNode; preguntas?: typeof PREGUNTAS | undefined }) {
  const datos = datosTexto(d);
  return <div className="mt-9 lg:mt-12">
    <h2 id="preguntas" className="tit-rosa scroll-mt-[70px] text-center font-cooper text-[40px] leading-[44px] lg:scroll-mt-24 lg:text-[64px] lg:leading-[68px]">Preguntas</h2>
    <Acordeon.Root type="multiple" className="mt-6 grid gap-2.5 lg:grid-cols-2 lg:gap-x-4">
      {preguntas.map((q, i) => <Desplegable key={i} value={`p${i}`} titulo={q.p}>
        <Pend t={q.r}>{q.r.texto ? conPlazo(q.r.texto, datos) : null}</Pend>
      </Desplegable>)}
    </Acordeon.Root>
    <Acordeon.Root type="multiple" className="mt-9 grid gap-2.5 lg:grid-cols-3 lg:gap-4">{bloquesLegales}</Acordeon.Root>
  </div>;
}

/** Bloques legales desplegables. El texto legal va tal cual (Condiciones: T-027; Alérgenos: T-007b, Legal T-032). */
export function BloquesLegales({ onInfo, condiciones }: { onInfo: () => void; condiciones?: ReactNode }) {
  return <>
    <Desplegable value="info" grande titulo="Información alimentaria">
      <p>Todo lo que lleva cada componente de tu kit.</p>
      <button type="button" onClick={onInfo} className="mt-2 font-cooper text-lg underline underline-offset-4">Ver información alimentaria completa →</button>
    </Desplegable>
    <Desplegable value="alergenos" grande titulo="Alérgenos">
      <div className="space-y-2">
        <p>Debajo de cada tarta tienes sus alérgenos: los de la crema, el topping y el crumble de galleta. Revísalos antes de elegir tus tartas.</p>
        <p><Pend t={TRAZAS} /></p>
        <p><Pend t={GALLETA} /></p>
        <p>Si tienes una alergia o intolerancia, escríbenos a rrss.yollevolatarta@gmail.com antes de comprar.</p>
      </div>
    </Desplegable>
    <Desplegable value="condiciones" grande titulo="Condiciones de la campaña">{condiciones ?? <CondicionesCampana />}</Desplegable>
  </>;
}

/** Condiciones de la campaña (texto legal de T-027, sin cambios). */
export function CondicionesCampana() {
  return (
    <section className="space-y-3 text-sm leading-relaxed">
      <h3 className="text-base font-bold">Condiciones de la campaña de diciembre</h3>
      <p>Estas condiciones se aplican a «Plan Yo Llevo la Tarta en Casa» y forman parte de nuestras <a href="/condiciones#campanas" target="_blank" rel="noopener" className="underline">Condiciones de compra</a>. Donde digan algo distinto, mandan estas.</p>
      <ul className="list-disc space-y-3 pl-5">
        <li><strong>Qué compras:</strong> un kit para montar en casa 4 tartas, que eliges entre las 6 recetas; puedes repetir receta.
          <ul className="mt-2 list-[circle] space-y-1 pl-5">
            <li>Incluye los ingredientes de las 4 tartas (crumble, crema base y topping), separados y etiquetados, 8 mangas pasteleras (2 por tarta) y 4 vasos.</li>
            <li>No incluye tartas montadas.</li>
            <li>Tendrás las instrucciones de montaje disponibles en la página de venta de los planes.</li>
          </ul>
        </li>
        <li><strong>Precio:</strong> 39,90 € por kit, IVA y envío refrigerado incluidos. Puedes comprar varios kits, cada uno con sus tartas.</li>
        <li><strong>Solo envío a domicilio</strong>, en España peninsular. No hay recogida en tienda.</li>
        <li><strong>Envío y entrega:</strong>
          <ul className="mt-2 list-[circle] space-y-1 pl-5">
            <li>Cada kit es una expedición independiente; si compras varios, pueden llegar por separado.</li>
            <li>Todos salen el jueves 17 de diciembre de 2026 con SEUR.</li>
            <li>Entrega prevista el viernes 18 de diciembre antes de las 13:30. No se puede elegir otro día.</li>
          </ul>
        </li>
        <li><strong>Unidades limitadas:</strong> 30 kits en total. La venta se cierra el 16 de diciembre de 2026 a las 16:00 (hora peninsular), o antes si se agotan. El pedido solo queda confirmado cuando se completa el pago.</li>
        <li><strong>Cancelación:</strong> gratis hasta el 16 de diciembre de 2026 a las 16:00. Escríbenos a rrss.yollevolatarta@gmail.com con tu número de pedido. Se cancela el pedido completo, con todos sus kits, y te devolvemos el importe íntegro, envío incluido, por el mismo medio de pago y en un máximo de 14 días. Después ya no se puede cancelar: es un producto perecedero preparado para una única expedición.</li>
        <li><strong>Al recibirlo:</strong> guárdalo en la nevera nada más llegar y sigue las instrucciones de montaje de la página de venta de los planes.</li>
        <li><strong>Si no se puede entregar</strong> porque no hay nadie o la dirección o el teléfono son incorrectos, no hay reembolso ni reenvío.</li>
        <li><strong>Si llega dañado, incompleto o en mal estado,</strong> avísanos en las 24 horas siguientes a la entrega, en rrss.yollevolatarta@gmail.com, con el número de pedido y fotos del producto y del embalaje. Si la causa es nuestra o del transportista, te lo reponemos si es posible o te devolvemos el importe de lo afectado.</li>
      </ul>
      <p><a href="/condiciones#campanas" target="_blank" rel="noopener" className="underline">Ver condiciones de la campaña</a></p>
    </section>
  );
}

export function SeccionFinal({ d, onElegir, onInfo, preguntas, condiciones }: {
  d: DatosPagina; onElegir: () => void; onInfo: () => void; preguntas?: typeof PREGUNTAS | undefined; condiciones?: ReactNode;
}) {
  return <section className="bg-dic-rosa pb-12 pt-9 lg:py-[72px]">
    <div className={ENVOLTORIO}>
      <Cierre d={d} onElegir={onElegir} />
      <Preguntas d={d} preguntas={preguntas} bloquesLegales={<BloquesLegales onInfo={onInfo} condiciones={condiciones} />} />
    </div>
  </section>;
}

/** Pie marrón con logo, lema, Instagram y los enlaces legales y «Configurar cookies» del sistema (SiteFooter, sin cambios). */
export function Pie({ conBarra }: { conBarra: boolean }) {
  return <footer className={`bg-dic-marron text-dic-rosa-claro ${conBarra ? "pb-[73px] lg:pb-0" : ""}`}>
    <div className={`${ENVOLTORIO} flex flex-col items-center gap-6 py-10 text-center lg:flex-row lg:justify-between lg:text-left`}>
      <div className="flex flex-col items-center gap-4 lg:flex-row">
        <img src={RECURSOS.logo} alt="Yo Llevo la Tarta" width={600} height={590} loading="lazy" className="h-20 w-auto" />
        <div>
          <p className="font-cooper text-[22px] lg:text-[26px]">Una celebración sin tarta es una reunión.</p>
          <a href={INSTAGRAM.url} target="_blank" rel="noopener" className="mt-2 inline-block underline underline-offset-4">{INSTAGRAM.usuario}</a>
        </div>
      </div>
      <div className="rounded-[14px] border border-dashed border-dic-rosa-claro/50 px-4 text-sm [&_footer]:mt-0 [&_footer]:border-0 [&_footer]:px-0 [&_footer]:py-3 [&_footer]:text-dic-rosa-claro [&_nav]:justify-center">
        <SiteFooter />
      </div>
    </div>
  </footer>;
}

export function NoDisponible() {
  return <main className="dic flex min-h-dvh flex-col items-center justify-center gap-6 bg-dic-rosa px-6 py-16 text-center">
    <img src={RECURSOS.logo} alt="Yo Llevo la Tarta" width={600} height={590} className="h-32 w-auto" />
    <h1 className="tit-rosa font-cooper text-[40px] leading-[44px] lg:text-[64px] lg:leading-[68px]">Este plan no está disponible ahora mismo.</h1>
    <p className="max-w-md text-[17px] leading-[25px]">Síguenos en {INSTAGRAM.usuario} para saber cuándo vuelve.</p>
    <a href={INSTAGRAM.url} target="_blank" rel="noopener" className="inline-flex h-[56px] items-center rounded-full bg-dic-naranja px-8 font-cooper text-[22px] text-dic-rosa-claro">Ver Instagram</a>
  </main>;
}

export const irAElige = () => irA("elige");
