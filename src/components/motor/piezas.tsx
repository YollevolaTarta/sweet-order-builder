// A10 · Piezas visuales del motor con el diseño de Comunicación (T-006): tarjetas de ingrediente con su
// animación, recetas y packs con su foto y su descripción, líquidos del shake y pregunta de la foto.
// Solo presentación: reciben lo que el motor ya tiene y devuelven las mismas acciones que antes.

import { useCallback, useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { euro } from "@/lib/menu";
import { OPCIONES_LIQUIDO } from "@/lib/cart";
import { TOPPING_CATEGORIES, type AlergenosByCode, type Ingrediente } from "@/lib/ingredientes";
import { medios } from "@/lib/medios";
import { sinMovimiento } from "@/components/diciembre/piezas";
import { useVisible } from "@/lib/visible";

/** Imagen del almacén con alternativa (color plano o nada) si la pieza todavía no está. */
export function Foto({
  src,
  alt,
  color,
  className = "",
}: {
  src: string;
  alt: string;
  color?: string | undefined;
  className?: string | undefined;
}) {
  const [fallo, setFallo] = useState(false);
  if (fallo)
    return (
      <span
        aria-hidden="true"
        className={`block ${className}`}
        style={{ backgroundColor: color ?? "#FDE4EC" }}
      />
    );
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setFallo(true)}
      className={className}
    />
  );
}

/**
 * Animación del ingrediente (M1, aprobada): se reproduce una vez al aparecer en pantalla y se queda en el
 * dibujo terminado; vuelve a reproducirse al elegirla. Con «reducir movimiento», solo el póster.
 */
/** Segundos finales de cada animación que son el fundido de salida (medido en las de T-007: ~0,45 s de 2,92 s). */
const CORTE_FUNDIDO_S = 0.6;

export function AnimacionIngrediente({
  id,
  color,
  elegido = false,
  className = "",
}: {
  id: number;
  color: string;
  elegido?: boolean;
  className?: string;
}) {
  const caja = useRef<HTMLSpanElement>(null);
  const cerca = useVisible(caja);
  return (
    <span ref={caja} className={`block ${className}`} style={{ backgroundColor: color }}>
      {cerca && <Animacion id={id} color={color} elegido={elegido} className="h-full w-full" />}
    </span>
  );
}

function Animacion({
  id,
  color,
  elegido,
  className = "",
}: {
  id: number;
  color: string;
  elegido: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [fallo, setFallo] = useState(false);
  const [quieto] = useState(() => sinMovimiento());
  // Las animaciones de Comunicación terminan con un fundido (pensadas para repetirse en bucle). Se cortan antes
  // del fundido y queda el póster, que es el ingrediente terminado: así se queda siempre visible.
  const [hecho, setHecho] = useState(false);
  const vigilar = useCallback(() => {
    const v = ref.current;
    if (!v) return;
    const mirar = () => {
      if (v.paused || v.ended) return;
      // Mientras no se conoce la duración (aún cargando), se sigue mirando.
      if (
        Number.isFinite(v.duration) &&
        v.currentTime >= Math.max(0, v.duration - CORTE_FUNDIDO_S)
      ) {
        v.pause();
        setHecho(true);
        return;
      }
      requestAnimationFrame(mirar);
    };
    requestAnimationFrame(mirar);
  }, []);
  // Una vez al entrar en pantalla; al acabar se queda en el último fotograma (el trazo terminado).
  useEffect(() => {
    const v = ref.current;
    if (!v || quieto || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e?.isIntersecting) {
          io.disconnect();
          v.preload = "auto";
          void v.play().catch(() => undefined);
        }
      },
      { rootMargin: "0px" },
    );
    io.observe(v);
    return () => io.disconnect();
  }, [quieto]);
  // Al elegirla, otra vez desde el principio.
  useEffect(() => {
    const v = ref.current;
    if (!v || quieto || !elegido) return;
    setHecho(false);
    v.currentTime = 0;
    void v.play().catch(() => undefined);
  }, [elegido, quieto]);
  if (fallo)
    return (
      <span
        aria-hidden="true"
        className={`block ${className}`}
        style={{ backgroundColor: color }}
      />
    );
  if (quieto)
    return (
      <Foto src={medios.poster(id)} alt="" color={color} className={`object-cover ${className}`} />
    );
  return (
    <>
      <video
        ref={ref}
        src={medios.animacion(id)}
        poster={medios.poster(id)}
        muted
        playsInline
        preload="none"
        aria-hidden="true"
        onError={() => setFallo(true)}
        onPlay={vigilar}
        onEnded={() => setHecho(true)}
        className={`object-cover ${className}`}
      />
      {hecho && (
        <img
          src={medios.poster(id)}
          alt=""
          aria-hidden="true"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
    </>
  );
}

function Siglas({ codes, dic }: { codes: string[]; dic: AlergenosByCode }) {
  const a = codes.map((c) => dic[c]).filter((x) => x !== undefined);
  if (!a.length) return null;
  return (
    <span
      className="mt-1 block text-[12px] tracking-wide"
      aria-label={`Alérgenos: ${a.map((x) => x.name).join(", ")}`}
    >
      {a.map((x) => x.abbreviation).join(" · ")}
    </span>
  );
}

export function Leyenda({ items, dic }: { items: Ingrediente[]; dic: AlergenosByCode }) {
  const codes = [...new Set(items.flatMap((i) => i.allergens))].filter((c) => dic[c]);
  if (!codes.length) return null;
  return (
    <p className="mt-3 text-[12px]">
      {codes.map((c, i) => (
        <span key={c}>
          {i > 0 && <span aria-hidden="true"> · </span>}
          {dic[c]!.abbreviation} {dic[c]!.name.toLocaleLowerCase("es")}
        </span>
      ))}
    </p>
  );
}

const Marca = () => (
  <span className="absolute right-2 top-2 flex size-7 items-center justify-center rounded-full bg-dic-naranja text-dic-rosa-claro">
    <Check className="size-4 stroke-[3]" />
  </span>
);

const tarjeta = (sel: boolean) =>
  `relative flex flex-col overflow-hidden rounded-[22px] bg-white p-2.5 text-left outline outline-[3px] transition-transform active:scale-[0.98] ${sel ? "outline-dic-naranja" : "outline-transparent"}`;

function TarjetaIngrediente({
  i,
  dic,
  sel,
  precio,
  ...p
}: {
  i: Ingrediente;
  dic: AlergenosByCode;
  sel: boolean;
  precio?: string | null;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...p}
      className={`${tarjeta(sel)} disabled:opacity-40 ${p.className ?? ""}`}
      data-ingrediente={i.id}
    >
      <span className="relative block aspect-square w-full overflow-hidden rounded-[16px] bg-dic-rosa">
        <AnimacionIngrediente
          id={Number(i.id)}
          color={i.color}
          elegido={sel}
          className="absolute inset-0 h-full w-full"
        />
        {sel && <Marca />}
      </span>
      <span className="mt-2 block font-cooper text-[19px] leading-[1.1]">{i.name}</span>
      {i.desc && <span className="mt-1 block text-[13px] leading-snug">{i.desc}</span>}
      {precio && <span className="mt-1 block font-cooper text-[17px]">{precio}</span>}
      <Siglas codes={i.allergens} dic={dic} />
    </button>
  );
}

const rejilla = "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4";

export function Cremas({
  cremas,
  dic,
  cremaId,
  onSelect,
}: {
  cremas: Ingrediente[];
  dic: AlergenosByCode;
  cremaId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <div>
      <div className={rejilla}>
        {cremas.map((c) => (
          <TarjetaIngrediente
            key={c.id}
            i={c}
            dic={dic}
            sel={cremaId === c.id}
            aria-pressed={cremaId === c.id}
            onClick={() => onSelect(c.id)}
          />
        ))}
      </div>
      <Leyenda items={cremas} dic={dic} />
    </div>
  );
}

export function Toppings({
  toppings,
  dic,
  toppingIds,
  conPrecio,
  onToggle,
  max = 2,
}: {
  toppings: Ingrediente[];
  dic: AlergenosByCode;
  toppingIds: string[];
  conPrecio: boolean;
  onToggle: (id: string) => void;
  max?: number;
}) {
  return (
    <div className="space-y-6">
      {TOPPING_CATEGORIES.filter((c) => toppings.some((t) => t.category === c.id)).map((c) => (
        <section key={c.id} aria-labelledby={`cat-${c.id}`}>
          <h3 id={`cat-${c.id}`} className="mb-3 font-cooper text-[24px]">
            {c.name}
          </h3>
          <div className={rejilla}>
            {toppings
              .filter((t) => t.category === c.id)
              .map((t) => {
                const sel = toppingIds.includes(t.id);
                // Con uno solo (kit), elegir otro lo cambia: no se bloquean los demás.
                const disabled = max > 1 && !sel && toppingIds.length >= max;
                return (
                  <TarjetaIngrediente
                    key={t.id}
                    i={t}
                    dic={dic}
                    sel={sel}
                    aria-pressed={sel}
                    disabled={disabled}
                    precio={conPrecio ? `+ ${euro(t.price)}` : null}
                    onClick={() => onToggle(t.id)}
                  />
                );
              })}
          </div>
        </section>
      ))}
      <Leyenda items={toppings} dic={dic} />
    </div>
  );
}

export type ProductoVista = {
  id: number;
  nombre: string;
  /** Texto alternativo de la foto (Comunicación, §11). */
  alt: string;
  descripcion: string | null;
  foto: string;
  precio: string;
  recetas?: string[] | undefined;
};

export function Productos({
  titulo,
  items,
  sel,
  onSelect,
  id,
}: {
  titulo: string;
  items: ProductoVista[];
  sel: number | null;
  onSelect: (id: number | null) => void;
  id: string;
}) {
  if (!items.length) return null;
  return (
    <section className="mb-7" aria-labelledby={id}>
      <h3 id={id} className="mb-3 font-cooper text-[24px]">
        {titulo}
      </h3>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {items.map((x) => {
          const s = sel === x.id;
          return (
            <button
              key={x.id}
              type="button"
              aria-pressed={s}
              onClick={() => onSelect(s ? null : x.id)}
              className={tarjeta(s)}
            >
              <span className="relative block aspect-square w-full overflow-hidden rounded-[16px] bg-dic-rosa-claro">
                <Foto src={x.foto} alt={x.alt} className="h-full w-full object-cover" />
                {s && <Marca />}
              </span>
              <span className="mt-2 block font-cooper text-[18px] leading-[1.1]">{x.nombre}</span>
              {x.descripcion && (
                <span className="mt-1 block text-[13px] leading-snug">{x.descripcion}</span>
              )}
              {x.recetas?.map((r) => (
                <span key={r} className="block text-[12px] leading-snug">
                  · {r}
                </span>
              ))}
              <span className="mt-auto block pt-2 font-cooper text-[18px]">{x.precio}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function Liquidos({
  value,
  onSelect,
}: {
  value: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {OPCIONES_LIQUIDO.map((o) => (
        <button
          key={o.id}
          type="button"
          onClick={() => onSelect(o.id)}
          aria-pressed={value === o.id}
          className={tarjeta(value === o.id)}
        >
          <span className="relative block aspect-[2/1] w-full overflow-hidden rounded-[16px] bg-dic-rosa-claro">
            <Foto src={medios.liquido(o.id)} alt="" className="h-full w-full object-cover" />
            {value === o.id && <Marca />}
          </span>
          <span className="mt-2 block font-cooper text-[19px] leading-tight">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

export const claseTarjeta = tarjeta;
