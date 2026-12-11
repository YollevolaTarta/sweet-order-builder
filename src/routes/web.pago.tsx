// Página de vuelta desde Redsys (T-014, DEC-011).
// La vuelta (?r=ok o ?r=ko) no dice si el pago se ha hecho: solo cuenta estado_pago_web (servidor).
// Esta página nunca cambia nada: solo consulta el estado y, si se puede, reintenta el pago del MISMO pedido.
// Devoluciones automáticas (T-021, M51): si estado_pago_web trae `devolucion`, se explica al cliente con
// textos fijos; nunca se muestran motivos, estados ni códigos.

import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  consultarEstadoPago,
  ERRORES_PEDIDO_NUEVO,
  guardarPago,
  irAPagar,
  leerPago,
  mensajePago,
  olvidarPago,
  type DevolucionPago,
  type EstadoPago,
  type OrigenPago,
} from "@/lib/checkout-web";
import {
  almacenLocal,
  almacenSesion,
  borrarDatos,
  borrarPorPedido,
  decidirAlCargar,
  olvidarPorPedido,
} from "@/lib/checkout-local";
import { STORE_ID, euro } from "@/lib/menu";
import { AVISO_LISTO } from "@/lib/qr-contenido";
import { track } from "@/lib/meta-pixel";
import { vaciarCestaGuardada } from "@/lib/motor/hooks";

type Busqueda = { p?: number; r?: "ok" | "ko" };

export const Route = createFileRoute("/web/pago")({
  validateSearch: (s: Record<string, unknown>): Busqueda => {
    const p = Number(s["p"]);
    return {
      ...(Number.isSafeInteger(p) && p > 0 ? { p } : {}),
      ...(s["r"] === "ok" || s["r"] === "ko" ? { r: s["r"] } : {}),
    };
  },
  head: () => ({
    meta: [{ title: "Pago — Yo Llevo la Tarta" }, { name: "robots", content: "noindex" }],
  }),
  component: Pago,
});

const INTERVALO_MS = 2000;
const CONSULTAS = 30; // unos 60 segundos

/** Importe en formato «7,50 €». */
const importeTxt = (n: number) => n.toLocaleString("es-ES", { style: "currency", currency: "EUR" });

/** Texto de la devolución según su estado (textos aprobados en T-021). */
function textoDevolucion(d: DevolucionPago): string {
  const importe = importeTxt(d.importe);
  return d.estado === "completada"
    ? `Hemos completado la devolución de ${importe} al mismo medio de pago. Dependiendo de tu banco, puede tardar unos días en aparecer en tu cuenta.`
    : `Estamos gestionando la devolución completa de ${importe} al mismo medio de pago. Dependiendo de tu banco, puede tardar unos días en aparecer. No necesitas hacer nada.`;
}

/** Sin pagar y sin nada que esperar ni reintentar (pedido cancelado, sin intentos posibles…). */
const sinSalida = (e: EstadoPago) =>
  e.pago !== "pagado" &&
  !e.puede_reintentar &&
  e.ultimo_intento !== "pendiente" &&
  e.ultimo_intento !== "abandonado";

function Pago() {
  const { p, r } = Route.useSearch();
  const [montado, setMontado] = useState(false);
  const [email, setEmail] = useState<string | null>(null);
  const [origen, setOrigen] = useState<OrigenPago | null>(null);
  const [tiendaQr, setTiendaQr] = useState<string | null>(null); // A6: tienda del QR para volver a su página
  const [emailEscrito, setEmailEscrito] = useState("");
  const [noEncontrado, setNoEncontrado] = useState(false);
  const [estado, setEstado] = useState<EstadoPago | null>(null);
  const [tiempoAgotado, setTiempoAgotado] = useState(false);
  const [ronda, setRonda] = useState(0);
  const [reintentando, setReintentando] = useState(false);
  const [errorReintento, setErrorReintento] = useState<string | null>(null);
  const purchaseEnviado = useRef(false);
  const enCurso = useRef(false);
  const [revisarPedido, setRevisarPedido] = useState(false);

  // T-024: lo local se ajusta a lo que dice el servidor, nunca al revés.
  // Pagado → la cesta de ese pedido y sus datos personales dejan de existir en el navegador.
  // Sin salida (cancelado, devolución, sin intentos) → se olvida el vínculo con el pedido y se conserva la cesta.
  useEffect(() => {
    if (!p || !estado) return;
    const ahora = Date.now();
    if (estado.pago === "pagado") {
      const o = borrarPorPedido(almacenLocal(), p, ahora);
      if (o) borrarDatos(almacenSesion(), o, ahora);
      // A4/A5/A6: la cesta de /kit, /recoger y el QR las guarda el motor.
      if (o === "kit" || o === "recogida" || o === "qr") vaciarCestaGuardada(o);
    } else if (decidirAlCargar(estado) === "olvidar") {
      olvidarPorPedido(almacenLocal(), p, ahora);
    }
  }, [p, estado]);

  // T-024: empezar de cero. Limpia el estado local del pedido anterior; el pedido del servidor no se toca.
  const pedidoNuevo = () => {
    const ahora = Date.now();
    if (p) borrarPorPedido(almacenLocal(), p, ahora);
    borrarDatos(almacenSesion(), origen ?? "configura", ahora);
    olvidarPago();
    if (origen === "kit" || origen === "recogida" || origen === "qr") vaciarCestaGuardada(origen);
  };
  const botonPedidoNuevo = (
    <Button
      asChild
      className="mt-6 h-auto rounded-full bg-yllt-naranja px-8 py-4 text-lg font-extrabold text-yllt-naranja-foreground hover:bg-yllt-naranja/90"
    >
      {origen === "kit" ? (
        <Link to="/kit" onClick={pedidoNuevo}>
          Hacer un pedido nuevo
        </Link>
      ) : origen === "qr" ? (
        // A6: vuelve al QR de su tienda
        <Link to="/qr/$tienda" params={{ tienda: tiendaQr ?? STORE_ID }} onClick={pedidoNuevo}>
          Hacer un pedido nuevo
        </Link>
      ) : origen === "diciembre" ? (
        <Link to="/web/diciembre" onClick={pedidoNuevo}>
          Hacer un pedido nuevo
        </Link>
      ) : (
        // A5: la recogida (y los pedidos de la página antigua /web/configura) vuelven a /recoger.
        <Link to="/recoger" onClick={pedidoNuevo}>
          Hacer un pedido nuevo
        </Link>
      )}
    </Button>
  );

  // El email y el origen solo están en esta pestaña (sessionStorage).
  useEffect(() => {
    if (p) {
      const g = leerPago(p);
      if (g) {
        setEmail(g.email);
        setOrigen(g.origen);
        setTiendaQr(g.tienda ?? null);
      }
    }
    setMontado(true);
  }, [p]);

  // Al volver atrás desde Redsys con la página guardada por el navegador, el botón vuelve a estar activo.
  useEffect(() => {
    const alVolver = (e: PageTransitionEvent) => {
      if (e.persisted) {
        enCurso.current = false;
        setReintentando(false);
      }
    };
    window.addEventListener("pageshow", alVolver);
    return () => window.removeEventListener("pageshow", alVolver);
  }, []);

  // Consulta el estado cada 2 s durante unos 60 s, hasta tener una respuesta definitiva.
  useEffect(() => {
    if (!p || !email) return;
    let activo = true;
    let consultas = 0;
    let t: ReturnType<typeof setTimeout> | undefined;
    setTiempoAgotado(false);
    const consultar = async () => {
      consultas += 1;
      const e = await consultarEstadoPago(p, email);
      if (!activo) return;
      if (!e.ok) {
        if (e.error === "pedido_no_encontrado") {
          setNoEncontrado(true);
          return;
        }
        // error de red: se vuelve a intentar en la siguiente consulta
      } else {
        setEstado(e);
        // Una incidencia sin devolución todavía puede convertirse en devolución automática:
        // se sigue consultando hasta el límite. Con devolución, la respuesta ya es definitiva.
        const definitivo =
          e.pago === "pagado" ||
          e.devolucion !== null ||
          e.ultimo_intento === "rechazado" ||
          (sinSalida(e) && e.ultimo_intento !== "incidencia");
        if (definitivo) return;
      }
      if (consultas >= CONSULTAS) {
        setTiempoAgotado(true);
        return;
      }
      t = setTimeout(consultar, INTERVALO_MS);
    };
    consultar();
    return () => {
      activo = false;
      if (t) clearTimeout(t);
    };
  }, [p, email, ronda]);

  // Meta Pixel: Purchase solo con el pago confirmado por el servidor y en compras de la campaña.
  // Una vez por pedido. Sin datos personales ni número de pedido.
  useEffect(() => {
    if (!p || estado?.pago !== "pagado" || (origen !== "diciembre" && origen !== "kit") || purchaseEnviado.current)
      return;
    purchaseEnviado.current = true;
    const marca = `yllt_purchase_${p}`;
    try {
      if (window.sessionStorage.getItem(marca)) return;
      window.sessionStorage.setItem(marca, "1");
    } catch {
      // sin sessionStorage: se envía igualmente una vez en esta página
    }
    track("Purchase", { value: estado.total, currency: "EUR" });
  }, [p, estado, origen]);

  const reintentar = async () => {
    if (!p || !email || enCurso.current) return; // T-024: un segundo clic no hace nada
    enCurso.current = true;
    setReintentando(true);
    setErrorReintento(null);
    const e = await irAPagar({ pedido_id: p, email, origen, ...(tiendaQr ? { tienda: tiendaQr } : {}) });
    if (!e) return; // el navegador ya está yendo a Redsys
    enCurso.current = false;
    setReintentando(false);
    if (e.error === "pedido_ya_pagado") {
      setRonda((n) => n + 1);
      return;
    }
    setErrorReintento(mensajePago(e));
    // T-024: este pedido ya no sirve (franja llena, campaña agotada…): se suelta y se conserva la cesta.
    if (ERRORES_PEDIDO_NUEVO.includes(e.error)) {
      olvidarPorPedido(almacenLocal(), p, Date.now());
      setRevisarPedido(true);
    }
  };

  const verEstado = (ev: FormEvent) => {
    ev.preventDefault();
    const m = emailEscrito.trim();
    if (!p || !m) return;
    guardarPago({ pedido_id: p, email: m, origen: null });
    setNoEncontrado(false);
    setEstado(null);
    setEmail(m);
    setRonda((n) => n + 1);
  };

  // A6: en el QR el cliente está en la tienda; «Hacer un pedido nuevo» ya le devuelve a su QR.
  const volver =
    origen === "qr" ? null : (
      <Button asChild className="mt-6 h-auto rounded-full px-8 py-4 text-lg font-extrabold">
        <Link to="/web">Volver al inicio</Link>
      </Button>
    );

  if (!montado) {
    return (
      <Pantalla>
        <p role="status" className="text-muted-foreground">
          Cargando…
        </p>
      </Pantalla>
    );
  }

  if (!p) {
    return (
      <Pantalla>
        <p className="text-2xl font-black">No encontramos tu pedido</p>
        {volver}
      </Pantalla>
    );
  }

  // Sin email en esta pestaña, o el email no corresponde al pedido: se pide el de la compra.
  if (!email || noEncontrado) {
    return (
      <Pantalla>
        <form onSubmit={verEstado} className="w-full max-w-sm space-y-4">
          <p className="text-2xl font-black">Consulta tu pago</p>
          {noEncontrado && (
            <p role="alert" className="font-bold text-destructive">
              No encontramos ningún pedido con ese email.
            </p>
          )}
          <label className="block text-left">
            <span className="mb-1 block text-xs font-extrabold uppercase text-muted-foreground">
              Email de la compra
            </span>
            <input
              type="email"
              autoComplete="email"
              required
              value={emailEscrito}
              onChange={(e) => setEmailEscrito(e.target.value)}
              className="w-full rounded-2xl border-2 border-border bg-card px-4 py-3 text-base font-bold outline-none focus:border-primary"
            />
          </label>
          <Button
            type="submit"
            className="h-auto w-full rounded-full px-8 py-4 text-lg font-extrabold"
          >
            Ver el estado del pago
          </Button>
        </form>
      </Pantalla>
    );
  }

  if (estado?.pago === "pagado") {
    return (
      <Pantalla>
        {/* A10.2 · textos de Comunicación (pago.ok.*). Sin fechas: este estado no las trae. */}
        <h1 className="tit-rosa font-cooper text-[36px] leading-tight">¡Pedido confirmado!</h1>
        {estado.numero ? (
          <>
            <p className="text-lg font-bold text-muted-foreground">Tu número de pedido es</p>
            <div className="flex items-center gap-4">
              <img
                src="/brand/yllt-sello.png"
                alt=""
                aria-hidden="true"
                className="h-14 w-14 object-contain"
              />
              <p className="animate-pop font-display text-7xl font-bold text-yllt-naranja">
                {estado.numero}
              </p>
            </div>
          </>
        ) : null}
        {email && <p className="max-w-sm">Te hemos enviado todos los detalles a {email}.</p>}
        {/* A6: en el QR el cliente espera en la tienda (texto de la tablet). */}
        {origen === "qr" && <p className="max-w-xs text-lg font-bold">{AVISO_LISTO.texto}</p>}
        <p className="text-xl font-bold">Total (IVA incluido): {euro(estado.total)}</p>
        {estado.devolucion?.motivo === "doble_cobro" && (
          <div className="max-w-sm space-y-2 rounded-lg bg-warn-soft px-4 py-3 text-left">
            <p className="font-bold">
              Se te ha cobrado dos veces. Tu pedido sigue confirmado y solo te devolvemos el cargo
              adicional.
            </p>
            <p>{textoDevolucion(estado.devolucion)}</p>
          </div>
        )}
        {botonPedidoNuevo}
        {volver}
      </Pantalla>
    );
  }

  // Devolución automática de un pedido que no está pagado: manda sobre «Estamos revisando tu pago».
  if (estado?.devolucion) {
    const d = estado.devolucion;
    const sinSitio = d.motivo === "sin_disponibilidad";
    // A6 (corrección de A4): el kit de /kit también es un kit; antes caía en el texto de la recogida.
    const campana = origen === "diciembre" || origen === "kit";
    return (
      <Pantalla>
        <p className="max-w-sm text-2xl font-black">
          {sinSitio ? "No hemos podido confirmar tu pedido" : "Te devolvemos tu pago"}
        </p>
        {sinSitio ? (
          <p className="max-w-sm">
            {campana
              ? "Mientras pagabas se agotaron los kits, así que no hemos podido confirmar tu pedido."
              : "Mientras pagabas se completó la producción en la hora de recogida que elegiste, así que no hemos podido confirmar tu pedido. Puedes hacer otro para otra hora o fecha disponible."}
          </p>
        ) : d.motivo === "pedido_no_pendiente" ? (
          <p className="max-w-sm">
            Este pedido ya no se podía pagar, si quieres puedes intentar hacer otro pedido.
          </p>
        ) : null}
        <p className="max-w-sm">{textoDevolucion(d)}</p>
        {/* Pedido nuevo desde cero: nunca se reutiliza este. En campaña agotada, sin botón (T-021). */}
        {sinSitio && !campana && botonPedidoNuevo}
        {/* T-024 (mejora pendiente de T-021): también en «Te devolvemos tu pago». */}
        {d.motivo === "pedido_no_pendiente" && botonPedidoNuevo}
      </Pantalla>
    );
  }

  if (estado?.ultimo_intento === "incidencia") {
    return (
      <Pantalla>
        <p className="max-w-sm text-2xl font-black">Estamos revisando tu pago. Te escribiremos.</p>
        {volver}
      </Pantalla>
    );
  }

  const noCompletado = estado?.ultimo_intento === "rechazado" || r === "ko";
  if (noCompletado || (estado && sinSalida(estado))) {
    const puede = !!estado?.puede_reintentar;
    return (
      <Pantalla>
        <p className="text-2xl font-black">El pago no se ha completado</p>
        {puede && (
          <p className="max-w-sm">
            El banco no ha aceptado el pago. Tu pedido sigue guardado: puedes intentarlo otra vez.
          </p>
        )}
        {errorReintento && (
          <p role="alert" className="max-w-sm font-bold text-destructive">
            {errorReintento}
          </p>
        )}
        {puede && (
          <Button
            type="button"
            disabled={reintentando}
            onClick={reintentar}
            className="mt-2 h-auto rounded-full bg-yllt-naranja px-8 py-4 text-lg font-extrabold text-yllt-naranja-foreground hover:bg-yllt-naranja/90"
          >
            {reintentando ? "Abriendo el pago…" : "Reintentar el pago"}
          </Button>
        )}
        {/* T-024: si este pedido ya no se puede pagar, se vuelve a la cesta guardada para hacer otro. */}
        {(revisarPedido || (estado && !puede)) && (
          <Button asChild variant="outline" className="mt-2 h-auto rounded-full px-8 py-4 text-lg font-extrabold">
            {origen === "kit" ? (
              <Link to="/kit">Revisar mi pedido</Link>
            ) : origen === "qr" ? (
              <Link to="/qr/$tienda" params={{ tienda: tiendaQr ?? STORE_ID }}>
                Revisar mi pedido
              </Link>
            ) : origen === "diciembre" ? (
              <Link to="/web/diciembre">Revisar mi pedido</Link>
            ) : (
              <Link to="/recoger">Revisar mi pedido</Link>
            )}
          </Button>
        )}
        {volver}
      </Pantalla>
    );
  }

  return (
    <Pantalla>
      <p role="status" className="text-2xl font-black">
        Estamos confirmando tu pago…
      </p>
      {!tiempoAgotado && (
        <p className="max-w-sm">No cierres esta página. Solo tarda unos segundos.</p>
      )}
      {tiempoAgotado && (
        <p className="max-w-sm text-lg font-bold">Te llegará un email en cuanto se confirme.</p>
      )}
      {tiempoAgotado && volver}
    </Pantalla>
  );
}

// A10: diseño de Comunicación (T-006, pago_01–06): tarjeta blanca sobre el rosa de marca. Solo presentación.
function Pantalla({ children }: { children: ReactNode }) {
  return (
    <div className="a10 dic flex flex-1 items-center justify-center px-4 py-10">
      <main className="a10-tarjeta flex flex-col items-center gap-4 text-center">{children}</main>
    </div>
  );
}
