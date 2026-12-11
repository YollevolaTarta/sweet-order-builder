// A3 · Motor de configuración común. Una pieza para las cuatro vías: formato → crema → toppings → cesta
// (o kits en la vía kit), con lo que permite el catálogo de la vía. Las pantallas de cada recorrido
// (A4–A7) lo montan y deciden qué pasa al continuar desde la cesta (franja, datos, pago…).
//
// Kiosko (tablets compartidas): nada se guarda en el navegador; «Empezar de nuevo» y un tiempo sin uso
// dejan la cesta limpia para el cliente siguiente. Su confirmación y cobro son los de la línea C.
//
// A10: presentación con el diseño de Comunicación (T-006): montaje por capas, animaciones de ingredientes,
// fotos y descripciones. La lógica (pasos, reglas, cesta, persistencia y acciones) es la de A3–A8.

import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { ShoppingBag } from "lucide-react";
import { euro } from "@/lib/menu";
import { almacenLocal } from "@/lib/checkout-local";
import { Recipiente } from "@/components/motor/Recipiente";
import {
  Cremas,
  Foto,
  Liquidos,
  Productos,
  Toppings,
  claseTarjeta,
  type ProductoVista,
} from "@/components/motor/piezas";
import { Boton } from "@/components/diciembre/piezas";
import { FOTO_KIT_REFERENCIA, medios } from "@/lib/medios";
import {
  aIngrediente,
  alergenosDe,
  cargarCatalogo,
  type Catalogo,
  type FormatoId,
  type Via,
} from "@/lib/catalogo";
import {
  CATEGORIAS_TOPPING_KIT,
  TARTAS_POR_KIT,
  esKitPrediseñado,
  precioBase,
  precioPack,
  precioReceta,
  reglasDe,
  type KitMotor,
  type ReglasVia,
} from "@/lib/motor/reglas";
import {
  estadoInicial,
  pasoCompleto,
  pasosDe,
  reducir,
  type Accion,
  type Contexto,
  type EstadoMotor,
  type ItemMotor,
  type Paso,
} from "@/lib/motor/estado";
import { resumenCesta } from "@/lib/motor/pedido";
import { guardarCesta, leerCesta } from "@/lib/motor/persistencia";
import { KIOSKO_INACTIVIDAD_S, useCatalogo } from "@/lib/motor/hooks";
import { FORMATO_TARJETA, MODO_NOMBRE } from "@/lib/motor/textos";

// A10.2: títulos con los textos de Comunicación (textos-configurador v1.2). Solo presentación.
const TITULO_PASO: Record<Paso, string> = {
  formato: "Elige el formato",
  liquido: "Elige la bebida",
  modo: "¿Qué te apetece?",
  crema: "Elige la crema",
  toppings: "Elige tus toppings",
  catalogo: "Elige",
  foto: "¿Es para una foto?",
  resumen: "Tu elección",
  cesta: "Tu pedido",
  kit_tipo: "¿Cómo quieres jugar?",
  kit_pack: "Kits listos para jugar",
  kit_tartas: "Crea tu kit",
};

/** Título de cada paso según lo elegido (los que dependen del formato o de qué se pide). */
function tituloPaso(e: EstadoMotor, via: Via): string {
  if (e.paso === "toppings" && e.borrador.formato === "shake") return "Elige 2 toppings";
  if (e.paso === "catalogo" && e.borrador.modo === "pack") return "Elige tu pack";
  if (e.paso === "cesta" && via === "kit") return "Tu cesta";
  return TITULO_PASO[e.paso];
}

/** Aviso del kiosko antes de volver al inicio por inactividad (A10.2, C12): el tiempo total no cambia. */
const AVISO_INACTIVIDAD_S = 15;

export type PropsMotor = {
  via: Via;
  tienda: string;
  /** Nombre de la tienda para los textos (p. ej. «Pide ahora y recógelo en {tienda}»). */
  nombreTienda?: string | undefined;
  /** Qué hacer al continuar desde la cesta (lo pone cada recorrido). Sin él, el botón no aparece. */
  onContinuar?: ((e: EstadoMotor, ctx: Contexto) => void) | undefined;
  /** Texto del botón de continuar. */
  textoContinuar?: string | undefined;
  /** Contenido extra bajo la cesta (p. ej. el aviso del kiosko). */
  pieCesta?: ReactNode | undefined;
  /** Nivel del título de cada paso: h1 si el motor es la página (QR, kiosko); h2 si va dentro de otra (/kit). */
  nivelTitulo?: "h1" | "h2" | undefined;
  /** Solo pruebas: segundos de inactividad del kiosko. */
  inactividadS?: number | undefined;
  /** Kiosko: aviso al recorrido cuando empieza un cliente nuevo (para volver a la pantalla de reposo). */
  onReiniciar?: (() => void) | undefined;
};

export function Motor({ via, tienda, ...props }: PropsMotor) {
  const { cat, error, cargando, reintentar } = useCatalogo(via, tienda);
  if (!cat)
    return (
      <div className="dic rounded-[24px] bg-white p-6 text-center" role="status">
        {error ? (
          <>
            <p className="font-cooper text-[24px]">No hemos podido cargar esto</p>
            <p className="mb-3 mt-1">Comprueba tu conexión y vuelve a intentarlo.</p>
            <Boton variante="secundario" onClick={reintentar} className="h-11 px-6 text-lg">
              Reintentar
            </Boton>
          </>
        ) : (
          <p className="anim-esqueleto font-bold">{cargando ? "Preparando las tartas…" : ""}</p>
        )}
      </div>
    );
  return (
    <MotorConCatalogo key={`${via}:${tienda}`} via={via} tienda={tienda} cat={cat} {...props} />
  );
}

function MotorConCatalogo({
  via,
  cat,
  nombreTienda,
  onContinuar,
  textoContinuar,
  pieCesta,
  inactividadS,
  onReiniciar,
  nivelTitulo = "h1",
}: PropsMotor & { cat: Catalogo }) {
  const reglas = useMemo(() => reglasDe(via, cat), [via, cat]);
  const ctx = useMemo<Contexto>(() => ({ reglas, cat }), [reglas, cat]);
  const ctxRef = useRef(ctx);
  ctxRef.current = ctx;
  const [e, dispatch] = useReducer(
    (s: EstadoMotor, a: Accion) => reducir(s, a, ctxRef.current),
    ctx,
    (c) => {
      // Cesta guardada de esta vía (nunca en el kiosko), revalidada con el catálogo actual.
      const ini = estadoInicial(c);
      const g = c.reglas.guardaEnNavegador
        ? leerCesta(almacenLocal(), c.reglas.via, Date.now())
        : null;
      if (!g) return ini;
      return reducir({ ...ini, cesta: g.cesta, kits: g.kits, paso: "cesta" }, { t: "catalogo" }, c);
    },
  );

  // Catálogo nuevo (reintento, cambio de oferta): fuera lo que ya no se puede pedir.
  useEffect(() => dispatch({ t: "catalogo" }), [cat]);

  // Guardar la cesta de esta vía (el kiosko nunca guarda).
  useEffect(() => {
    if (reglas.guardaEnNavegador) guardarCesta(almacenLocal(), via, e.cesta, e.kits, Date.now());
  }, [reglas.guardaEnNavegador, via, e.cesta, e.kits]);

  // Kiosko: «Empezar de nuevo» y, tras un tiempo sin uso, cliente nuevo (vuelve al reposo si lo hay).
  const onReiniciarRef = useRef(onReiniciar);
  onReiniciarRef.current = onReiniciar;
  const reiniciar = useCallback(() => {
    dispatch({ t: "reiniciar" });
    onReiniciarRef.current?.();
  }, []);
  const limite = (inactividadS ?? KIOSKO_INACTIVIDAD_S) * 1000;
  // A10.2 (C12): «¿Sigues ahí?» en los últimos segundos; el tiempo total hasta volver al inicio es el mismo.
  const [quedan, setQuedan] = useState<number | null>(null);
  useEffect(() => {
    if (via !== "kiosko") return;
    const avisoMs = limite > AVISO_INACTIVIDAD_S * 2000 ? AVISO_INACTIVIDAD_S * 1000 : 0;
    let fin = Date.now() + limite;
    let t = setTimeout(reiniciar, limite);
    const reloj = setInterval(() => {
      const r = Math.ceil((fin - Date.now()) / 1000);
      setQuedan(avisoMs && r * 1000 <= avisoMs && r > 0 ? r : null);
    }, 500);
    const tocar = () => {
      clearTimeout(t);
      fin = Date.now() + limite;
      t = setTimeout(reiniciar, limite);
      setQuedan(null);
    };
    const eventos = ["pointerdown", "keydown", "touchstart"] as const;
    eventos.forEach((ev) => window.addEventListener(ev, tocar, { passive: true }));
    return () => {
      clearTimeout(t);
      clearInterval(reloj);
      eventos.forEach((ev) => window.removeEventListener(ev, tocar));
    };
  }, [via, limite, reiniciar]);

  const Titulo = nivelTitulo;
  const pasos = pasosDe(e, ctx);
  const idx = pasos.indexOf(e.paso);
  const completo = pasoCompleto(e, ctx);
  const ultimoAntesDeResumen = pasos[idx + 1] === "resumen";
  const enCesta = via === "kit" ? e.kits.length : e.cesta.length;
  // C4: pasos del recorrido (sin la cesta), para el indicador de la cabecera.
  const pasosVisibles: Paso[] = pasos.filter((p) => p !== "cesta");
  const pasoActual = pasosVisibles.indexOf(e.paso);

  return (
    <div className="dic mx-auto max-w-5xl space-y-5" data-motor={via} data-paso={e.paso}>
      <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        {idx > 0 && e.paso !== "cesta" ? (
          <button
            type="button"
            onClick={() => dispatch({ t: "atras" })}
            className="h-11 justify-self-start rounded-full px-2 text-[17px]"
          >
            <span aria-hidden="true">‹ </span>Atrás
          </button>
        ) : (
          <span />
        )}
        {pasoActual >= 0 && pasosVisibles.length > 1 ? (
          <ol
            className="flex items-center gap-1.5"
            aria-label={`Paso ${pasoActual + 1} de ${pasosVisibles.length}`}
          >
            {pasosVisibles.map((p, i) => (
              <li
                key={p}
                aria-hidden="true"
                className={`h-1.5 w-6 rounded-full ${i <= pasoActual ? "bg-dic-naranja" : "bg-white/70"}`}
              />
            ))}
          </ol>
        ) : (
          <span />
        )}
        {via === "kiosko" ? (
          <Boton
            variante="secundario"
            onClick={reiniciar}
            className="h-12 justify-self-end px-5 text-[18px]"
          >
            Empezar de nuevo
          </Boton>
        ) : e.paso !== "cesta" && enCesta > 0 ? (
          <button
            type="button"
            onClick={() => dispatch({ t: "ir_cesta" })}
            aria-label={`Ver cesta (${enCesta})`}
            className="relative flex size-12 items-center justify-center justify-self-end rounded-full bg-white"
          >
            <ShoppingBag className="size-5" aria-hidden="true" />
            <span
              aria-hidden="true"
              className="absolute -right-1 -top-1 flex size-6 items-center justify-center rounded-full bg-dic-naranja font-cooper text-[13px] text-dic-rosa-claro"
            >
              {enCesta}
            </span>
          </button>
        ) : (
          <span />
        )}
      </header>
      {e.paso !== "kit_tartas" && (
        <Titulo className="tit-rosa font-cooper text-[36px] leading-[1.05] lg:text-[48px]">
          {tituloPaso(e, via)}
        </Titulo>
      )}

      {e.retirados > 0 && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-[16px] border-2 border-dic-error bg-white p-4 text-dic-error"
        >
          <p className="font-bold">
            {e.retirados === 1
              ? "Un producto de tu cesta ya no está disponible y lo hemos quitado."
              : `${e.retirados} productos de tu cesta ya no están disponibles y los hemos quitado.`}
          </p>
          <button
            type="button"
            onClick={() => dispatch({ t: "aviso_visto" })}
            className="font-bold underline"
          >
            Entendido
          </button>
        </div>
      )}

      {via === "kit" ? (
        <PasosKit e={e} ctx={ctx} dispatch={dispatch} Titulo={Titulo} />
      ) : (
        <PasosTarta e={e} ctx={ctx} dispatch={dispatch} nombreTienda={nombreTienda} />
      )}

      {!["cesta", "resumen", "kit_tipo", "kit_pack", "kit_tartas"].includes(e.paso) && (
        <Barra>
          <Boton
            disabled={!completo}
            onClick={() => dispatch({ t: "siguiente" })}
            className="h-[58px] w-full text-[24px]"
          >
            {ultimoAntesDeResumen ? "Ver mi elección" : "Continuar"}
          </Boton>
        </Barra>
      )}

      {e.paso === "cesta" &&
        (via === "kit" ? (
          <CestaKits
            e={e}
            ctx={ctx}
            dispatch={dispatch}
            onContinuar={onContinuar}
            textoContinuar={textoContinuar}
          />
        ) : (
          <Cesta
            e={e}
            ctx={ctx}
            reglas={reglas}
            dispatch={dispatch}
            onContinuar={onContinuar}
            textoContinuar={textoContinuar}
            pie={pieCesta}
          />
        ))}

      {quedan !== null &&
        createPortal(
          <div
            role="alertdialog"
            aria-labelledby="aviso-inactivo"
            className="dic fixed inset-0 z-50 flex items-end justify-center bg-dic-marron/40 p-8"
          >
            <div className="w-full max-w-2xl rounded-[32px] bg-white p-10 text-center">
              <p id="aviso-inactivo" className="font-cooper text-[44px] leading-tight">
                ¿Sigues ahí?
              </p>
              <p className="mt-3 text-[24px]">Volvemos al inicio en {quedan} segundos.</p>
              <Boton onClick={() => setQuedan(null)} className="mt-8 h-[112px] w-full text-[34px]">
                Sigo aquí
              </Boton>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

/** Barra fija abajo con la acción principal (como en las pantallas de Comunicación). */
function Barra({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 -mx-1 bg-gradient-to-t from-dic-rosa via-dic-rosa/95 to-transparent px-1 pb-3 pt-6">
      {children}
    </div>
  );
}

/** Recipiente sobre fondo rosa claro, con lo elegido hasta ahora. */
function Vista({ children, pie }: { children: ReactNode; pie?: ReactNode }) {
  return (
    <div className="a10-vista rounded-[28px] bg-white px-4 pb-4 pt-3">
      {pie && (
        <p className="mx-auto mb-1 w-fit rounded-full bg-dic-rosa-claro px-4 py-1.5 text-center text-[14px]">
          {pie}
        </p>
      )}
      {children}
    </div>
  );
}

type PropsPasos = { e: EstadoMotor; ctx: Contexto; dispatch: (a: Accion) => void };

const nombreIng = (cat: Catalogo, id: number | null) =>
  id ? (cat.ingredientes.find((i) => i.id === id)?.nombre ?? "") : "";

/** C13: textos alternativos de las fotos (textos-configurador §11). */
const altReceta = (nombre: string, kit: boolean) =>
  `${kit ? "Tarta en vaso" : "Tarta en lata"} de ${nombre}`;
const altPack = (nombre: string, n: number) => `Pack ${nombre} con ${n} tartas en lata`;
const ALT_KIT =
  "Kit abierto con los envases etiquetados de cremas, toppings y crumble, mangas pasteleras vacías y vasos";

const BASE_COMUN = "Todas empiezan igual: crumble de galleta.";

const FORMATO_TEXTO: Record<string, string> = {
  lata: "Cerrada y lista para llevar.",
  abierta: "Para comértela aquí, recién montada.",
  shake: "Crema, dos toppings y tu bebida, todo batido.",
};

function Ayuda({ children }: { children: ReactNode }) {
  return <p className="-mt-2 text-[16px]">{children}</p>;
}

function PasosTarta({
  e,
  ctx,
  dispatch,
  nombreTienda,
}: PropsPasos & { nombreTienda?: string | undefined }) {
  const { cat, reglas } = ctx;
  const b = e.borrador;
  const alergenos = useMemo(() => alergenosDe(cat), [cat]);
  const cremas = useMemo(
    () => cat.ingredientes.filter((i) => i.categoria === "crema").map(aIngrediente),
    [cat],
  );
  const toppings = useMemo(
    () => cat.ingredientes.filter((i) => i.categoria !== "crema").map(aIngrediente),
    [cat],
  );
  const formato = b.formato;
  // A5 (recogida, qué pedir primero): con la receta o el pack ya elegido, el formato enseña su precio.
  const precioEnFormato = (x: typeof b, f: FormatoId) => {
    if (f === "vaso") return null;
    const p =
      x.modo === "receta" && x.recetaId !== null
        ? precioReceta(x.recetaId, f, cat)
        : x.modo === "pack" && x.packId !== null
          ? precioPack(x.packId, f, cat)
          : null;
    return p === null ? null : euro(p);
  };
  const precioProducto = (item: {
    precio_abierta: number;
    precio_lata: number;
    precio_shake: number;
  }) =>
    formato
      ? euro(
          formato === "abierta"
            ? item.precio_abierta
            : formato === "lata"
              ? item.precio_lata
              : item.precio_shake,
        )
      : `Desde ${euro(Math.min(item.precio_lata, item.precio_shake))}`;
  // C10: con una receta elegida (tarta abierta o shake), la vista la monta con su crema y sus toppings.
  const receta =
    b.modo === "receta" && b.recetaId ? cat.recetas.find((r) => r.id === b.recetaId) : undefined;
  const cremaVista = receta?.crema?.id ?? b.cremaId;
  const toppingsVista = receta ? receta.toppings.map((t) => t.id) : b.toppingIds;
  const pie = [
    formato === "shake" ? null : "Crumble de galleta",
    nombreIng(cat, cremaVista),
    ...toppingsVista.map((t) => nombreIng(cat, t)),
  ]
    .filter(Boolean)
    .join(" + ");
  const vista = (
    <Vista pie={formato ? pie : undefined}>
      <Recipiente
        formato={formato}
        cremaId={cremaVista}
        toppingIds={toppingsVista}
        liquido={b.liquido}
        className="mx-auto aspect-square w-full max-w-[300px]"
      />
    </Vista>
  );

  switch (e.paso) {
    case "formato":
      return (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {reglas.formatos
            .filter((f) => f !== "vaso")
            .map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={b.formato === f}
                onClick={() =>
                  dispatch({ t: "formato", formato: f as "abierta" | "lata" | "shake" })
                }
                className={claseTarjeta(b.formato === f)}
              >
                <Recipiente
                  formato={f}
                  conCrumble={false}
                  decorativo
                  className="mx-auto aspect-square w-full"
                />
                <span className="block font-cooper text-[22px] leading-tight">
                  {FORMATO_TARJETA[f]}
                </span>
                {FORMATO_TEXTO[f] && (
                  <span className="mt-1 block text-[14px] leading-snug">{FORMATO_TEXTO[f]}</span>
                )}
                <span className="mt-1 block font-cooper text-[17px]">
                  {precioEnFormato(b, f) ?? `Desde ${euro(precioBase(cat, f) ?? 0)}`}
                </span>
              </button>
            ))}
        </div>
      );
    case "liquido":
      return (
        <div className="space-y-4">
          {vista}
          <Liquidos value={b.liquido} onSelect={(id) => dispatch({ t: "liquido", id })} />
        </div>
      );
    case "modo": {
      const fotoModo = (m: string) =>
        m === "receta" && cat.recetas[0]
          ? medios.receta(cat.recetas[0].id)
          : m === "pack" && cat.packs[0]
            ? medios.pack(cat.packs[0].id)
            : null;
      return (
        <div className="space-y-4">
          {reglas.via === "recogida" && nombreTienda && (
            <Ayuda>Pide ahora y recógelo en {nombreTienda} a la hora que elijas.</Ayuda>
          )}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {reglas.modos.map((m) => {
              const foto = fotoModo(m);
              return (
                <button
                  key={m}
                  type="button"
                  aria-pressed={b.modo === m}
                  onClick={() => dispatch({ t: "modo", modo: m })}
                  className={claseTarjeta(b.modo === m)}
                >
                  <span className="block aspect-square w-full overflow-hidden rounded-[16px] bg-dic-rosa-claro">
                    {foto ? (
                      <Foto src={foto} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <Recipiente
                        formato={formato}
                        cremaId={null}
                        decorativo
                        className="h-full w-full"
                      />
                    )}
                  </span>
                  <span className="mt-2 block font-cooper text-[22px] leading-tight">
                    {MODO_NOMBRE[m]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      );
    }
    case "crema":
      return (
        <div className="space-y-5">
          {formato !== "shake" && <Ayuda>{BASE_COMUN}</Ayuda>}
          {vista}
          <Cremas
            cremas={cremas}
            dic={alergenos}
            cremaId={b.cremaId ? String(b.cremaId) : null}
            onSelect={(id) => dispatch({ t: "crema", id: Number(id) })}
          />
        </div>
      );
    case "toppings":
      return (
        <div className="space-y-5">
          <Ayuda>
            {formato === "shake"
              ? "Justo dos, distintos."
              : "Hasta 2, distintos. Mermelada, crema de frutos de cáscara o mousse."}
          </Ayuda>
          {vista}
          <Toppings
            toppings={toppings}
            dic={alergenos}
            toppingIds={b.toppingIds.map(String)}
            conPrecio={formato !== "shake"}
            onToggle={(id) => dispatch({ t: "topping", id: Number(id) })}
          />
        </div>
      );
    case "catalogo": {
      const recetas: ProductoVista[] =
        b.modo === "receta"
          ? cat.recetas.map((r) => ({
              id: r.id,
              nombre: r.nombre,
              alt: altReceta(r.nombre, false),
              descripcion: r.descripcion,
              foto: medios.receta(r.id),
              precio: precioProducto(r),
            }))
          : [];
      const packs =
        b.modo === "pack" ? cat.packs.filter((p) => p.tipo_producto === "pack_tienda") : [];
      return (
        <>
          <Productos
            id="sec-recetas"
            titulo="Recetas"
            items={recetas}
            sel={b.recetaId}
            onSelect={(id) => dispatch({ t: "receta", id })}
          />
          {[2, 4, 6].map((n) => (
            <Productos
              key={n}
              id={`sec-pack-${n}`}
              titulo={`Pack de ${n}`}
              items={packs
                .filter((p) => p.tamano === n)
                .map((p) => ({
                  id: p.id,
                  nombre: p.nombre,
                  alt: altPack(p.nombre, p.tamano),
                  descripcion: p.descripcion,
                  foto: medios.pack(p.id),
                  precio: precioProducto(p),
                  recetas: p.recetas.map((r) => r.nombre),
                }))}
              sel={b.packId}
              onSelect={(id) => dispatch({ t: "pack", id })}
            />
          ))}
        </>
      );
    }
    case "foto":
      // A6 (M63): solo tarta abierta. Textos de Comunicación (textos-configurador §4).
      return (
        <div className="space-y-4">
          <Ayuda>Si dices que sí, le ponemos una decoración especial.</Ayuda>
          {vista}
          <div className="grid grid-cols-2 gap-3">
            {[
              { v: true, label: "Sí, que luzca", emoji: "📸" },
              { v: false, label: "No, me la como ya", emoji: "🙂" },
            ].map((o) => (
              <button
                key={String(o.v)}
                type="button"
                aria-pressed={b.foto === o.v}
                onClick={() => dispatch({ t: "foto", valor: o.v })}
                className={`${claseTarjeta(b.foto === o.v)} items-center gap-2 py-5 text-center`}
              >
                <span className="text-4xl" aria-hidden="true">
                  {o.emoji}
                </span>
                <span className="font-cooper text-[22px] leading-tight">{o.label}</span>
              </button>
            ))}
          </div>
        </div>
      );
    case "resumen":
      return <Resumen e={e} ctx={ctx} dispatch={dispatch} />;
    default:
      return null;
  }
}

/**
 * C10: miniatura de un artículo. Personalizado → montaje por capas. Receta en tarta abierta o shake →
 * montada en su recipiente con la crema y los toppings de la receta (las fotos son en lata). Receta en
 * lata y packs → su foto.
 */
export function MiniaturaArticulo({
  it,
  cat,
  className,
}: {
  it: ItemMotor;
  cat: Catalogo;
  className: string;
}) {
  if (it.tipo === "personalizada")
    return (
      <Recipiente
        formato={it.formato}
        cremaId={it.cremaId}
        toppingIds={it.toppingIds}
        liquido={it.liquido ? `${it.extraMatcha ? "matcha-" : ""}${it.liquido}` : null}
        decorativo
        className={className}
      />
    );
  if (it.tipo === "receta" && it.formato !== "lata") {
    const r = cat.recetas.find((x) => x.id === it.recetaId);
    if (r?.crema)
      return (
        <Recipiente
          formato={it.formato}
          cremaId={r.crema.id}
          toppingIds={r.toppings.map((t) => t.id)}
          liquido={it.liquido ? `${it.extraMatcha ? "matcha-" : ""}${it.liquido}` : null}
          decorativo
          className={className}
        />
      );
  }
  return (
    <Foto
      src={it.tipo === "receta" ? medios.receta(it.recetaId) : medios.pack(it.packId)}
      alt=""
      className={`object-cover ${className}`}
    />
  );
}

function Resumen({ e, ctx, dispatch }: PropsPasos) {
  const { cat, reglas } = ctx;
  const b = e.borrador;
  // Artículo provisional para mostrar su nombre y precio con las mismas funciones que la cesta.
  const prov = useMemo(() => {
    const st = reducir(
      { ...e, cesta: [], editando: null },
      { t: "añadir" },
      { ...ctx, uid: () => "resumen" },
    );
    return { res: resumenCesta(st, reglas, cat), item: st.cesta[0] ?? null };
  }, [e, ctx, reglas, cat]);
  const linea = prov.res.lineas[0];
  return (
    <div className="space-y-4 rounded-[28px] bg-white p-5">
      {prov.item ? (
        <MiniaturaArticulo
          it={prov.item}
          cat={cat}
          className="mx-auto aspect-square w-full max-w-[300px] rounded-[20px]"
        />
      ) : (
        <Recipiente
          formato={b.formato}
          cremaId={b.cremaId}
          toppingIds={b.toppingIds}
          liquido={b.liquido}
          className="mx-auto aspect-square w-full max-w-[300px]"
        />
      )}
      {linea ? (
        <>
          <p className="font-cooper text-[28px] leading-tight">{linea.titulo}</p>
          {linea.detalle.length > 0 && <p className="text-[15px]">{linea.detalle.join(" · ")}</p>}
          <p className="font-cooper text-[30px]">
            {linea.precio !== null ? euro(linea.precio) : "—"}
          </p>
          <Boton onClick={() => dispatch({ t: "añadir" })} className="h-[58px] w-full text-[24px]">
            {e.editando ? "Guardar cambios" : "Añadir a la cesta"}
          </Boton>
        </>
      ) : (
        <p className="font-bold">Esta elección ya no está disponible. Vuelve atrás y elige otra.</p>
      )}
    </div>
  );
}

/** Tartas de un kit para dibujarlas: las del kit creado o las recetas del kit prediseñado. */
function tartasDe(
  k: KitMotor,
  cat: Catalogo,
): { cremaId: number | null; toppingId: number | null }[] {
  if (k.tipo === "personalizado") return k.tartas;
  const p = cat.packs.find((x) => x.id === k.packId);
  return (p?.recetas ?? []).map((r) => {
    const rc = cat.recetas.find((x) => x.id === r.id);
    return { cremaId: rc?.crema?.id ?? null, toppingId: rc?.toppings[0]?.id ?? null };
  });
}

function MiniTarta({
  t,
  className,
}: {
  t: { cremaId: number | null; toppingId: number | null };
  className: string;
}) {
  return (
    <Recipiente
      formato="vaso"
      cremaId={t.cremaId}
      toppingIds={t.toppingId ? [t.toppingId] : []}
      decorativo
      className={className}
    />
  );
}

function PasosKit({ e, ctx, dispatch, Titulo }: PropsPasos & { Titulo: "h1" | "h2" }) {
  const { cat, reglas } = ctx;
  const [slot, setSlot] = useState(0);
  // C5: «1 · Crema / 2 · Topping», una cosa cada vez. C6: «¡Kit completo!» antes de añadirlo. Solo vista.
  const [pestana, setPestana] = useState<"crema" | "topping">("crema");
  const [verCompleto, setVerCompleto] = useState(false);
  // Al cambiar de tarta o abrir «¡Kit completo!», se vuelve arriba del bloque (el botón está abajo).
  const arriba = useRef<HTMLDivElement>(null);
  const primeraVez = useRef(true);
  useEffect(() => {
    if (primeraVez.current) {
      primeraVez.current = false;
      return;
    }
    arriba.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [slot, verCompleto]);
  const alergenos = useMemo(() => alergenosDe(cat), [cat]);
  const cremas = useMemo(
    () => cat.ingredientes.filter((i) => i.categoria === "crema").map(aIngrediente),
    [cat],
  );
  const toppings = useMemo(
    () =>
      cat.ingredientes
        .filter((i) => CATEGORIAS_TOPPING_KIT.includes(i.categoria))
        .map(aIngrediente),
    [cat],
  );
  const predis = cat.packs.filter(esKitPrediseñado);
  // «¿Sin ganas de pensar?»: recetas del kit en la oferta (crema + 1 topping). Rellenan la tarta con la misma acción.
  const rapidas = cat.recetas.filter((r) => r.crema && r.toppings.length === 1);
  const precioKit = euro(precioBase(cat, "vaso") ?? 0);

  if (e.paso === "kit_tipo")
    return (
      <div className="space-y-4">
        <Ayuda>Cada kit trae 4 tartas para montar en casa, sin horno.</Ayuda>
        <div className="grid gap-3 sm:grid-cols-2">
          {reglas.kit?.prediseñado && (
            <button
              type="button"
              onClick={() => dispatch({ t: "kit_tipo", tipo: "prediseñado" })}
              className={claseTarjeta(false)}
            >
              <Foto
                src={FOTO_KIT_REFERENCIA}
                alt={ALT_KIT}
                className="aspect-square w-full rounded-[16px] object-cover"
              />
              <span className="mt-2 block font-cooper text-[24px]">Kits listos para jugar</span>
              <span className="block text-[15px]">
                Cuatro tartas elegidas por nosotros. Tú solo tienes que montarlas.
              </span>
            </button>
          )}
          {reglas.kit?.personalizado && (
            <button
              type="button"
              onClick={() => dispatch({ t: "kit_tipo", tipo: "personalizado" })}
              className={claseTarjeta(false)}
            >
              <Recipiente
                formato="vaso"
                cremaId={null}
                decorativo
                className="mx-auto aspect-square w-full max-w-[260px]"
              />
              <span className="mt-2 block font-cooper text-[24px]">Crea tu kit</span>
              <span className="block text-[15px]">
                Elige tus 4 tartas, una a una. Mezcla, repite y juega.
              </span>
              <span className="mt-3 inline-flex h-11 items-center justify-center rounded-full bg-dic-naranja px-6 font-cooper text-[18px] text-dic-rosa-claro">
                Crear mi kit
              </span>
            </button>
          )}
        </div>
      </div>
    );

  if (e.paso === "kit_pack")
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        {predis.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => dispatch({ t: "kit_pack", packId: p.id })}
            className={claseTarjeta(false)}
          >
            <Foto
              src={medios.pack(p.id)}
              alt={ALT_KIT}
              className="aspect-square w-full rounded-[16px] object-cover"
            />
            <span className="mt-2 block font-cooper text-[24px]">{p.nombre}</span>
            {p.descripcion && <span className="block text-[14px]">{p.descripcion}</span>}
            <span className="block text-[13px]">{p.recetas.map((r) => r.nombre).join(" · ")}</span>
            <span className="mt-2 block font-cooper text-[20px]">
              {precioKit}
              <span className="font-sans text-[13px]"> · IVA y envío en frío incluidos</span>
            </span>
            <span className="mt-3 inline-flex h-11 items-center justify-center rounded-full bg-dic-naranja px-6 font-cooper text-[18px] text-dic-rosa-claro">
              Lo quiero
            </span>
          </button>
        ))}
      </div>
    );

  if (e.paso === "kit_tartas") {
    const tartas =
      e.kitBorrador?.tartas ??
      Array.from({ length: TARTAS_POR_KIT }, () => ({ cremaId: null, toppingId: null }));
    const t = tartas[slot]!;
    const completo = pasoCompleto(e, ctx);
    const hecha = (x: { cremaId: number | null; toppingId: number | null }) =>
      !!x.cremaId && !!x.toppingId;
    const faltan = tartas.filter((x) => !hecha(x)).length;
    const siguienteHueco = (desde: number) => tartas.findIndex((x, i) => i !== desde && !hecha(x));
    const irA = (i: number) => {
      setSlot(i);
      setPestana("crema");
      setVerCompleto(false);
    };
    const resumen = (x: { cremaId: number | null; toppingId: number | null }) =>
      [nombreIng(cat, x.cremaId), nombreIng(cat, x.toppingId)].filter(Boolean).join(" + ");

    // C6: ¡Kit completo! Las 4 tartas montadas; cambiar una vuelve a ella; añadir es la acción de siempre.
    if (verCompleto && completo)
      return (
        <div ref={arriba} className="scroll-mt-28 space-y-5" data-vista="kit-completo">
          <Titulo className="tit-rosa font-cooper text-[36px] leading-[1.05] lg:text-[48px]">
            ¡Kit completo!
          </Titulo>
          <Ayuda>Cuatro tartas listas para jugar. ¿Cambiamos alguna o al carrito?</Ayuda>
          <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {tartas.map((x, i) => (
              <li key={i} className="rounded-[24px] bg-white p-3 text-center">
                <MiniTarta t={x} className="mx-auto aspect-square w-full" />
                <p className="mt-1 font-cooper text-[18px] leading-tight">
                  {nombreIng(cat, x.cremaId)}
                </p>
                <p className="text-[14px]">+ {nombreIng(cat, x.toppingId)}</p>
                <button type="button" onClick={() => irA(i)} className="mt-2 text-[14px] underline">
                  Cambiar tarta {i + 1}
                </button>
              </li>
            ))}
          </ul>
          <Barra>
            <Boton
              onClick={() => dispatch({ t: "kit_añadir" })}
              className="h-[58px] w-full text-[22px]"
            >
              Añadir a la cesta · {precioKit}
            </Boton>
          </Barra>
        </div>
      );

    return (
      <div ref={arriba} className="scroll-mt-28 space-y-5" data-vista="kit-tartas">
        <Titulo className="tit-rosa font-cooper text-[36px] leading-[1.05] lg:text-[48px]">
          Tarta {slot + 1} de {TARTAS_POR_KIT}
        </Titulo>
        <Ayuda>{BASE_COMUN}</Ayuda>
        <div className="lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start lg:gap-8">
          <div className="space-y-4 lg:sticky lg:top-24">
            <div className="grid grid-cols-4 gap-2" role="tablist" aria-label="Tartas del kit">
              {tartas.map((x, i) => (
                <button
                  key={i}
                  type="button"
                  role="tab"
                  aria-selected={slot === i}
                  onClick={() => irA(i)}
                  className={`rounded-[18px] bg-white p-1.5 outline outline-[3px] ${slot === i ? "outline-dic-naranja" : "outline-transparent"}`}
                >
                  <MiniTarta t={x} className="mx-auto aspect-square w-full" />
                  <span className="block text-center font-cooper text-[15px]">Tarta {i + 1}</span>
                </button>
              ))}
            </div>
            <Vista pie={["Crumble de galleta", resumen(t)].filter(Boolean).join(" + ")}>
              <Recipiente
                formato="vaso"
                cremaId={t.cremaId}
                toppingIds={t.toppingId ? [t.toppingId] : []}
                className="mx-auto aspect-square w-full max-w-[300px]"
              />
            </Vista>
            {rapidas.length > 0 && (
              <section aria-label="Recetas para la tarta" className="rounded-[22px] bg-white p-3">
                <p className="font-cooper text-[20px]">¿Sin ganas de pensar?</p>
                <p className="text-[13px]">
                  Elige una de nuestras {rapidas.length} recetas y listo.
                </p>
                <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto pb-1">
                  {rapidas.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        dispatch({
                          t: "kit_tarta",
                          i: slot,
                          cremaId: r.crema!.id,
                          toppingId: r.toppings[0]!.id,
                        });
                        setPestana("topping");
                      }}
                      className="w-28 shrink-0 text-left"
                    >
                      <Foto
                        src={medios.receta(r.id)}
                        alt=""
                        className="aspect-square w-full rounded-[14px] object-cover"
                      />
                      <span className="mt-1 block text-[12px] leading-tight">{r.nombre}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>
          <div className="mt-5 space-y-4 lg:mt-0">
            <div className="flex gap-2" role="tablist" aria-label={`Tarta ${slot + 1}`}>
              {(["crema", "topping"] as const).map((p, n) => (
                <button
                  key={p}
                  type="button"
                  role="tab"
                  aria-selected={pestana === p}
                  onClick={() => setPestana(p)}
                  className={`h-10 rounded-full px-4 text-[15px] ${pestana === p ? "bg-dic-marron text-dic-rosa-claro" : "bg-white"}`}
                >
                  {n + 1} · {p === "crema" ? "Crema" : "Topping"}
                  {(p === "crema" ? t.cremaId : t.toppingId) ? " ✓" : ""}
                </button>
              ))}
            </div>
            {pestana === "crema" ? (
              <section aria-label={`Crema de la tarta ${slot + 1}`}>
                <h3 className="font-cooper text-[26px]">Elige la crema</h3>
                <p className="mb-3 text-[15px]">La crema central de tu tarta.</p>
                <Cremas
                  cremas={cremas}
                  dic={alergenos}
                  cremaId={t.cremaId ? String(t.cremaId) : null}
                  onSelect={(id) => {
                    dispatch({ t: "kit_tarta", i: slot, cremaId: Number(id) });
                    setPestana("topping");
                  }}
                />
              </section>
            ) : (
              <section aria-label={`Topping de la tarta ${slot + 1}`}>
                <h3 className="font-cooper text-[26px]">Elige el topping</h3>
                <p className="mb-3 text-[15px]">Una mermelada o una crema de frutos de cáscara.</p>
                <Toppings
                  toppings={toppings}
                  dic={alergenos}
                  toppingIds={t.toppingId ? [String(t.toppingId)] : []}
                  conPrecio={false}
                  max={1}
                  onToggle={(id) => dispatch({ t: "kit_tarta", i: slot, toppingId: Number(id) })}
                />
              </section>
            )}
          </div>
        </div>
        <Barra>
          {hecha(t) && (
            <p className="mb-2 flex items-center gap-3 rounded-[20px] bg-dic-marron px-4 py-3 text-dic-rosa-claro">
              <MiniTarta t={t} className="size-12 shrink-0" />
              <span>
                <span className="block font-cooper text-[20px]">¡Tarta {slot + 1} montada!</span>
                <span className="block text-[13px]">{resumen(t)}</span>
              </span>
            </p>
          )}
          <div className="flex items-center gap-3 rounded-[24px] bg-white p-3">
            <p className="min-w-0 flex-1 text-[14px]">
              {faltan === 0 ? "" : faltan === 1 ? "Te falta 1 tarta" : `Te faltan ${faltan} tartas`}
            </p>
            <Boton
              disabled={!hecha(t)}
              onClick={() => {
                const s = siguienteHueco(slot);
                if (s >= 0) irA(s);
                else setVerCompleto(true);
              }}
              className="h-[52px] shrink-0 px-6 text-[20px]"
            >
              {completo ? "Continuar" : "Siguiente tarta"}
            </Boton>
          </div>
        </Barra>
      </div>
    );
  }
  return null;
}

/** C7: cesta de kits con las 4 tartas montadas de cada kit y «Tu pedido» al lado (ordenador). */
function CestaKits({
  e,
  ctx,
  dispatch,
  onContinuar,
  textoContinuar,
}: PropsPasos & {
  onContinuar?: PropsMotor["onContinuar"] | undefined;
  textoContinuar?: string | undefined;
}) {
  const res = resumenCesta(e, ctx.reglas, ctx.cat);
  if (res.lineas.length === 0)
    return (
      <div className="rounded-[24px] bg-white p-6 text-center">
        <p className="font-cooper text-[26px]">Tu cesta está vacía</p>
        <Boton onClick={() => dispatch({ t: "nuevo" })} className="mt-4 h-[52px] px-8 text-[20px]">
          Empieza el plan
        </Boton>
      </div>
    );
  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-6">
      <div className="space-y-3">
        <ul className="space-y-3">
          {e.kits.map((k, i) => {
            const l = res.lineas[i]!;
            return (
              <li key={k.uid} className="rounded-[24px] bg-white p-4">
                <div className="flex items-start justify-between gap-3">
                  <p className="font-cooper text-[24px] leading-tight">Kit {i + 1}</p>
                  <span className="font-cooper text-[22px]">
                    {l.precio !== null ? euro(l.precio) : "—"}
                  </span>
                </div>
                <div className="mt-2 flex gap-2">
                  {tartasDe(k, ctx.cat).map((t, n) => (
                    <span
                      key={n}
                      className="block size-16 overflow-hidden rounded-[12px] bg-dic-rosa-claro"
                    >
                      <MiniTarta t={t} className="h-full w-full" />
                    </span>
                  ))}
                </div>
                <p className="mt-2 text-[13px]">{l.detalle.join(" · ")}</p>
                <button
                  type="button"
                  onClick={() => dispatch({ t: "quitar", uid: k.uid })}
                  className="mt-1 text-[14px] underline"
                >
                  Quitar
                </button>
              </li>
            );
          })}
        </ul>
        <button
          type="button"
          onClick={() => dispatch({ t: "nuevo" })}
          className="h-[52px] w-full rounded-full border-2 border-dashed border-dic-marron font-cooper text-[20px]"
        >
          Añadir otro kit
        </button>
        <p className="text-center text-[13px]">¿Uno para ti y otro para regalar?</p>
      </div>
      <div className="mt-4 space-y-3 lg:sticky lg:top-24 lg:mt-0">
        <div className="rounded-[24px] bg-white p-4">
          <p className="font-cooper text-[24px]">Tu pedido</p>
          <p className="mt-2 flex justify-between text-[15px]">
            <span>
              {e.kits.length} {e.kits.length === 1 ? "kit" : "kits"}
            </span>
            <span>{res.subtotal !== null ? euro(res.subtotal) : "—"}</span>
          </p>
          <p className="text-[13px]">Cada kit viaja en su propia caja.</p>
          <p className="mt-3 flex items-baseline justify-between border-t border-dic-marron/12 pt-3">
            <span className="font-cooper text-[24px]">Total</span>
            <span className="font-cooper text-[30px]">
              {res.subtotal !== null ? euro(res.subtotal) : "—"}
            </span>
          </p>
          <p className="text-[12px]">IVA y envío en frío incluidos</p>
        </div>
        {onContinuar && (
          <Barra>
            <Boton onClick={() => onContinuar(e, ctx)} className="h-[58px] w-full text-[24px]">
              {textoContinuar ?? "Continuar"}
            </Boton>
          </Barra>
        )}
      </div>
    </div>
  );
}

function Cesta({
  e,
  ctx,
  reglas,
  dispatch,
  onContinuar,
  textoContinuar,
  pie,
}: PropsPasos & {
  reglas: ReglasVia;
  onContinuar?: PropsMotor["onContinuar"] | undefined;
  textoContinuar?: string | undefined;
  pie?: ReactNode | undefined;
}) {
  const res = resumenCesta(e, reglas, ctx.cat);
  const vacia = res.lineas.length === 0;
  return (
    <div className="space-y-4">
      {vacia && <p className="rounded-[20px] bg-white p-5 font-bold">Tu cesta está vacía.</p>}
      <ul className="space-y-3">
        {res.lineas.map((l) => {
          const it = e.cesta.find((x) => x.uid === l.uid);
          return (
            <li key={l.uid} className="flex items-start gap-3 rounded-[20px] bg-white p-3">
              <span className="block size-20 shrink-0 overflow-hidden rounded-[14px] bg-dic-rosa-claro">
                {it && <MiniaturaArticulo it={it} cat={ctx.cat} className="h-full w-full" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-cooper text-[20px] leading-tight">{l.titulo}</p>
                {l.detalle.length > 0 && <p className="text-[13px]">{l.detalle.join(" · ")}</p>}
                <div className="mt-1 flex gap-4 text-[14px]">
                  <button
                    type="button"
                    onClick={() => dispatch({ t: "editar", uid: l.uid })}
                    className="underline"
                  >
                    Cambiar
                  </button>
                  <button
                    type="button"
                    onClick={() => dispatch({ t: "quitar", uid: l.uid })}
                    className="underline"
                  >
                    Quitar
                  </button>
                </div>
              </div>
              <span className="shrink-0 font-cooper text-[20px]">
                {l.precio !== null ? euro(l.precio) : "—"}
              </span>
            </li>
          );
        })}
      </ul>
      {!vacia && (
        <p className="flex justify-between rounded-[20px] bg-white px-4 py-3 font-cooper text-[26px]">
          <span>Subtotal</span>
          <span>{res.subtotal !== null ? euro(res.subtotal) : "—"}</span>
        </p>
      )}
      <button
        type="button"
        onClick={() => dispatch({ t: "nuevo" })}
        className="h-[52px] w-full rounded-full border-2 border-dashed border-dic-marron font-cooper text-[20px]"
      >
        Añadir algo más
      </button>
      {/* C11: hueco para que el botón fijo no tape «Añadir algo más». */}
      <div aria-hidden="true" className="h-4" />
      {onContinuar && !vacia && (
        <Barra>
          <Boton onClick={() => onContinuar(e, ctx)} className="h-[58px] w-full text-[24px]">
            {textoContinuar ?? "Continuar"}
          </Boton>
        </Barra>
      )}
      {pie}
    </div>
  );
}
