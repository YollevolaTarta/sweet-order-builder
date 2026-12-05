import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  cargarCampana, cargarConfigWeb, confirmarPedido, consultarEstadoPago, ERRORES_PEDIDO_NUEVO, fechaEnvioLabel,
  guardarPago, irAPagar, mensajeError, mensajePago, pedirPresupuesto, plazoLabel,
  type Campana, type ConfigWeb, type DatosPedidoWeb, type Presupuesto, type ResultadoPedido,
} from "@/lib/checkout-web";
import {
  almacenLocal, almacenSesion, decidirAlCargar, estadoDeRespuesta, guardarDatos, guardarDiciembre,
  leerDatos, leerLocal, olvidarPedido, prepararPago,
} from "@/lib/checkout-local";
import { MAX_KITS, type Kit, contar, itemCampana, quitar, restaurarKits, sumar, todosCompletos } from "@/lib/kit-casa";
import { STORE_ID } from "@/lib/menu";
import { track } from "@/lib/meta-pixel";
// T-031 (B5): diseño aprobado B5_entrega_v1. La lógica de la página (carga, selección, persistencia T-024,
// presupuesto, pedido, pago Redsys y eventos de Meta) es la de siempre; cambia solo la presentación.
import { RECURSOS, recetaVisual, partirNombre } from "@/lib/diciembre-contenido";
import { Boton, eur, fechaCorta, horaCorta, irA } from "@/components/diciembre/piezas";
import { BarraMovil, Tablero, type EstadoTablero } from "@/components/diciembre/tablero";
import { KitCompra, TituloCompra } from "@/components/diciembre/compra";
import { InfoAlimentaria } from "@/components/diciembre/info-alimentaria";
import {
  Cabecera, CabeceraCompra, Caja, ComoSeJuega, FranjaAviso, FranjaConfianza, HechoPorNosotros, Hero, NoDisponible,
  SeccionElige, SeccionFinal, Pie, type DatosPagina,
} from "@/components/diciembre/secciones";

// Título y descripción para compartir (F-11): texto fijo aprobado, con los valores revisados al publicar.
// La imagen necesita la dirección completa del dominio definitivo (B7): se ajusta al publicar.
const TITULO = "Yo Llevo la Tarta en Casa · Elige tus tartas y móntalas tú";
const DESCRIPCION = "Kit para montar 4 tartas en vaso en casa, sin horno. 39,90 € con IVA y envío en frío a la península incluidos. Edición limitada, pedidos hasta el 16 de diciembre.";
export const Route = createFileRoute("/web/diciembre")({
  head: () => ({
    meta: [
      { title: TITULO },
      { name: "description", content: DESCRIPCION },
      { property: "og:title", content: TITULO },
      { property: "og:description", content: DESCRIPCION },
      { property: "og:type", content: "website" },
      { property: "og:image", content: RECURSOS.compartir },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: "Tartas en vaso de Yo Llevo la Tarta con el título «Yo Llevo la Tarta en Casa: elige tus tartas y móntalas tú»" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "preload", href: "/fonts/cooper-nouveau-regular.woff2", as: "font", type: "font/woff2", crossOrigin: "anonymous" }],
  }),
  component: Diciembre,
});

const CODIGO = "diciembre-2026";
const CAMPOS = [
  { key: "nombre", label: "Nombre", type: "text", autoComplete: "given-name", ejemplo: "Ane" },
  { key: "apellidos", label: "Apellidos", type: "text", autoComplete: "family-name", ejemplo: "Etxeberria" },
  { key: "email", label: "Email", type: "email", autoComplete: "email", ejemplo: "ane@correo.com" },
  { key: "telefono", label: "Teléfono", type: "tel", autoComplete: "tel", ejemplo: "600 000 000" },
  { key: "direccion", label: "Dirección", type: "text", autoComplete: "street-address", ejemplo: "Calle, número, piso" },
  { key: "codigo_postal", label: "Código postal", type: "text", autoComplete: "postal-code", ejemplo: "48001" },
  { key: "ciudad", label: "Ciudad", type: "text", autoComplete: "address-level2", ejemplo: "Bilbao" },
] as const;

function Diciembre() {
  const [campana, setCampana] = useState<Campana | null>(null);
  const [config, setConfig] = useState<ConfigWeb | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [noDisponible, setNoDisponible] = useState(false);
  const [loadKey, setLoadKey] = useState(0);
  const [compra, setCompra] = useState(false);
  // T-031 (F-01): estado de PANTALLA, no de selección. «compra» sigue significando «compra iniciada» (y se
  // guarda como siempre, T-024). Por defecto «compra»: si la compra está iniciada (o se recupera al volver de
  // Redsys), se ve la compra; «←» solo cambia de pantalla y no borra nada.
  const [vista, setVista] = useState<"landing" | "compra">("compra");
  const [info, setInfo] = useState<{ abierta: boolean; receta: number | null }>({ abierta: false, receta: null });
  // M54: un kit por elemento, con las receta_id elegidas (el servidor valida la elección y fija el precio).
  const [kits, setKits] = useState<Kit[]>([[]]);
  const cantidad = kits.length;
  const [cliente, setCliente] = useState({ nombre: "", apellidos: "", email: "", telefono: "", direccion: "", codigo_postal: "", ciudad: "" });
  const [aceptaCondiciones, setAceptaCondiciones] = useState(false);
  const [aceptaComercial, setAceptaComercial] = useState(false);
  const [presupuesto, setPresupuesto] = useState<Presupuesto | null>(null);
  const [quoteFor, setQuoteFor] = useState("");
  const [quoteKey, setQuoteKey] = useState(0);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<ResultadoPedido | null>(null);
  const navigate = useNavigate();
  // T-024: el pedido de pasarela ya creado se guarda en el navegador (checkout-local.ts), no en memoria,
  // para no crear otro (ni reservar otro kit) al volver de Redsys o recargar. Bloqueo de doble clic.
  const enCurso = useRef(false);
  const restaurado = useRef(false);
  const [listo, setListo] = useState(false);

  // Al volver atrás desde Redsys con la página guardada por el navegador, el botón vuelve a estar activo.
  useEffect(() => {
    const alVolver = (e: PageTransitionEvent) => { if (e.persisted) { enCurso.current = false; setSending(false); } };
    window.addEventListener("pageshow", alVolver);
    return () => window.removeEventListener("pageshow", alVolver);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);
    setNoDisponible(false);
    Promise.all([cargarCampana(CODIGO), cargarConfigWeb()])
      .then(([c, cfg]) => {
        if (!active) return;
        if (!("codigo" in c)) {
          if (c.error === "campana_no_disponible") setNoDisponible(true);
          else setLoadError(mensajeError(c));
          return;
        }
        setCampana(c);
        setConfig(cfg);
      })
      .catch(() => active && setLoadError(mensajeError({ ok: false, error: "red" })))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [loadKey]);

  // T-024: reconstrucción al cargar la campaña. Primero el servidor (si hay pedido guardado), después lo local.
  useEffect(() => {
    if (!campana || restaurado.current) return;
    restaurado.current = true;
    setListo(true);
    const ahora = Date.now();
    const seccion = leerLocal(almacenLocal(), ahora).diciembre;
    const datosGuardados = leerDatos(almacenSesion(), "diciembre", ahora);
    if (!seccion && !datosGuardados) return;
    if (datosGuardados) setCliente((c) => ({ ...c, ...datosGuardados }));
    // Kits y tartas elegidas: solo se ofrecen. La página los limita a las recetas y kits disponibles y el
    // servidor vuelve a validarlo todo al pedir el presupuesto y al crear el pedido.
    if (seccion?.cantidad) {
      setKits(restaurarKits(seccion.selecciones, seccion.cantidad, campana.tartas.map((t) => t.receta_id),
        campana.tartas_por_kit, Math.max(1, campana.disponibles)));
    }
    if (campana.se_puede_comprar) setCompra(true);
    const pedido = seccion?.pedido;
    const emailPedido = datosGuardados?.email?.trim();
    if (!pedido || !emailPedido) return; // sin email en esta pestaña se comprueba al pulsar «Pagar ahora»
    void consultarEstadoPago(pedido.id, emailPedido).then((r) => {
      const d = decidirAlCargar(estadoDeRespuesta(r));
      if (d === "ir_a_pago") {
        guardarPago({ pedido_id: pedido.id, email: emailPedido, origen: "diciembre" });
        navigate({ to: "/web/pago", search: { p: pedido.id } });
      } else if (d === "olvidar") {
        olvidarPedido(almacenLocal(), "diciembre", Date.now());
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campana]);

  // T-024: kits y tartas elegidas → localStorage (sin datos personales); datos del formulario → solo sessionStorage.
  useEffect(() => {
    if (listo) guardarDiciembre(almacenLocal(), { cantidad: compra ? kits.length : null, selecciones: compra ? kits : null }, Date.now());
  }, [listo, compra, kits]);
  useEffect(() => {
    if (listo) guardarDatos(almacenSesion(), "diciembre", cliente, Date.now());
  }, [listo, cliente]);

  const cp = cliente.codigo_postal.trim();
  const cpCompleto = /^[0-9]{5}$/.test(cp);
  const datos = useMemo<DatosPedidoWeb>(() => ({
    store_id: STORE_ID, entrega: "envio",
    items: [itemCampana(CODIGO, kits)],
    cliente: Object.fromEntries(Object.entries(cliente).map(([k, v]) => [k, v.trim()])),
    acepta_condiciones: false, acepta_comercial: false,
  }), [kits, cliente]);
  const datosRef = useRef(datos);
  // Meta Pixel (T-012, DEC-010): solo eventos aprobados y sin datos personales. track() no hace nada sin consentimiento.
  const viewContentEnviado = useRef(false);
  useEffect(() => {
    if (!campana?.se_puede_comprar || viewContentEnviado.current) return;
    viewContentEnviado.current = true;
    track("ViewContent", { content_ids: [CODIGO], content_type: "product", content_name: campana.nombre, value: campana.precio_pack, currency: "EUR" });
  }, [campana]);
  datosRef.current = datos;
  const firma = `${JSON.stringify(kits)}:${cp}:${quoteKey}`;
  const disponibilidad = campana?.disponibles ?? 0;
  // Sin tartas por kit (base anterior a la M54) no se puede comprar: nunca se envía un pedido a medias.
  const comprable = !!campana?.se_puede_comprar && (campana?.tartas_por_kit ?? 0) > 0;
  const tartasPorKit = campana?.tartas_por_kit ?? 0;
  const orden = useMemo(() => (campana?.tartas ?? []).map((t) => t.receta_id), [campana]);
  const kitsCompletos = todosCompletos(kits, tartasPorKit);
  const cambiarKit = (i: number, f: (k: Kit) => Kit) => setKits((ks) => ks.map((k, j) => (j === i ? f(k) : k)));

  useEffect(() => {
    if (!compra || !comprable || !cpCompleto || !kitsCompletos || cantidad < 1 || cantidad > disponibilidad) {
      setPresupuesto(null);
      setQuoteLoading(false);
      return;
    }
    let active = true;
    setQuoteLoading(true);
    setQuoteError(null);
    const t = setTimeout(async () => {
      const r = await pedirPresupuesto(datosRef.current);
      if (!active) return;
      setQuoteLoading(false);
      if (r.ok) {
        setPresupuesto(r);
        setQuoteFor(firma);
      } else {
        setPresupuesto(null);
        setQuoteError(mensajeError(r));
        if (r.error === "campana_agotada") {
          const restantes = Number(r.disponibles ?? 0);
          setCampana((c) => c ? { ...c, disponibles: restantes, agotado: restantes === 0, se_puede_comprar: restantes > 0 } : c);
          if (restantes > 0) setKits((ks) => ks.slice(0, restantes));
        } else if (r.error === "campana_cerrada" || r.error === "campana_no_disponible") {
          setCampana((c) => c ? { ...c, se_puede_comprar: false } : c);
        }
      }
    }, 300);
    return () => { active = false; clearTimeout(t); };
  }, [compra, comprable, kitsCompletos, cantidad, disponibilidad, cpCompleto, firma]);

  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cliente.email.trim());
  const telOk = /^[+0-9][0-9\s]{7,}$/.test(cliente.telefono.trim());
  const clienteOk = cliente.nombre.trim().length > 1 && cliente.apellidos.trim().length > 1 && emailOk && telOk;
  const entregaOk = cliente.direccion.trim().length > 3 && cpCompleto && cliente.ciudad.trim().length > 1;
  const quoteActual = quoteFor === firma && !quoteLoading && !quoteError && cpCompleto;
  const puedePagar = comprable && kitsCompletos && cantidad >= 1 && cantidad <= disponibilidad && !!config && aceptaCondiciones && clienteOk && entregaOk && !!presupuesto?.fecha_envio && quoteActual && !sending;

  async function confirmar() {
    if (enCurso.current || !puedePagar || !presupuesto || !config || !presupuesto.fecha_envio) return;
    enCurso.current = true;
    setSending(true);
    setError(null);
    const datosPedido: DatosPedidoWeb = {
      ...datos, acepta_condiciones: true, condiciones_version: config.condiciones_version,
      acepta_comercial: aceptaComercial, total_esperado: presupuesto.total,
      fecha_envio_esperada: presupuesto.fecha_envio,
    };
    // Pasarela (T-014, T-024): si hay un pedido guardado, primero se pregunta al servidor qué pasa con él.
    // Mismo pedido pendiente y mismos datos → solo un intento nuevo (no reserva otro pack). Pagado → /web/pago.
    const emailPedido = cliente.email.trim();
    const prep = await prepararPago("diciembre", JSON.stringify(datosPedido), emailPedido, {
      local: almacenLocal(), sesion: almacenSesion(), ahora: Date.now, consultar: consultarEstadoPago, crear: () => confirmarPedido(datosPedido),
    });
    if (prep.tipo === "sin_respuesta") {
      enCurso.current = false; setSending(false); setError(mensajeError({ ok: false, error: "red" })); return;
    }
    if (prep.tipo === "ir_a_pago") {
      guardarPago({ pedido_id: prep.pedidoId, email: emailPedido, origen: "diciembre" });
      navigate({ to: "/web/pago", search: { p: prep.pedidoId } }); return;
    }
    if (prep.tipo === "pagar") { await pagarConRedsys(prep.pedidoId, emailPedido); return; }
    const r = prep.respuesta;
    enCurso.current = false;
    setSending(false);
    if (r.ok) { setDone(r); return; }
    setError(mensajeError(r));
    if (r.error === "precio_actualizado" || r.error === "fecha_envio_actualizada") {
      setPresupuesto((p) => p ? {
        ...p,
        ...(r.subtotal !== undefined ? { subtotal: Number(r.subtotal) } : {}),
        ...(r.envio !== undefined ? { envio: Number(r.envio) } : {}),
        ...(r.total !== undefined ? { total: Number(r.total) } : {}),
        ...(r.fecha_envio !== undefined ? { fecha_envio: r.fecha_envio } : {}),
        ...(r.plazo_cancelacion !== undefined ? { plazo_cancelacion: r.plazo_cancelacion } : {}),
        ...(r.puede_cancelar !== undefined ? { puede_cancelar: !!r.puede_cancelar } : {}),
      } : p);
      if (r.error === "precio_actualizado") setQuoteKey((k) => k + 1);
    } else if (r.error === "campana_agotada") {
      const restantes = Number(r.disponibles ?? 0);
      setCampana((c) => c ? { ...c, disponibles: restantes, agotado: restantes === 0, se_puede_comprar: restantes > 0 } : c);
      if (restantes > 0) { setKits((ks) => ks.slice(0, restantes)); setQuoteKey((k) => k + 1); }
    } else if (r.error === "campana_cerrada" || r.error === "campana_no_disponible") {
      setCampana((c) => c ? { ...c, se_puede_comprar: false } : c);
    } else if (r.error === "condiciones_version_no_vigente") {
      setAceptaCondiciones(false);
      setConfig(null);
      setLoadKey((k) => k + 1);
    }
  }

  // Lleva a Redsys. Si el servidor no deja iniciar el pago, se muestra el motivo y se puede volver a intentar.
  async function pagarConRedsys(pedido_id: number, emailPedido: string) {
    const e = await irAPagar({ pedido_id, email: emailPedido, origen: "diciembre" });
    if (!e) return; // el navegador ya está yendo a Redsys
    enCurso.current = false;
    setSending(false);
    if (e.error === "pedido_ya_pagado") { navigate({ to: "/web/pago", search: { p: pedido_id } }); return; }
    setError(mensajePago(e));
    if (ERRORES_PEDIDO_NUEVO.includes(e.error)) olvidarPedido(almacenLocal(), "diciembre", Date.now());
    // Nuevo presupuesto: actualiza kits disponibles, venta cerrada o día de salida.
    if (["campana_agotada", "campana_cerrada", "fecha_envio_actualizada"].includes(e.error)) setQuoteKey((k) => k + 1);
  }


  // T-031 (F-01): «Lo quiero» hace exactamente lo que hacía «Elegir mis tartas» y después enseña la compra.
  function iniciarCompra() {
    if (!comprable) return;
    if (!compra) {
      track("InitiateCheckout", { content_ids: [CODIGO], content_type: "product", num_items: kits.length, currency: "EUR" });
      setCompra(true); setAceptaCondiciones(false); setAceptaComercial(false);
    }
    setVista("compra");
    requestAnimationFrame(() => window.scrollTo({ top: 0 }));
  }
  function volverALaPagina() {
    setVista("landing");
    requestAnimationFrame(() => irA("elige"));
  }
  const abrirInfo = (receta: number | null) => setInfo({ abierta: true, receta });

  if (noDisponible) return <NoDisponible />;

  const tartas = campana?.tartas ?? [];
  // Mientras carga (sin datos del servidor) los títulos usan 4 y 6 solo como marcador visual.
  const d: DatosPagina = {
    precio: campana ? campana.precio_pack : null,
    n_tartas: campana?.tartas_por_kit || 4,
    n_recetas: campana?.tartas.length || 6,
    fecha_cierre: campana ? fechaCorta(campana.venta_hasta) : "",
    hora_cierre: campana ? horaCorta(campana.venta_hasta) : "",
    fecha_envio: campana ? fechaCorta(campana.fecha_envio) : "",
  };
  const estadoTablero: EstadoTablero = loading ? "cargando"
    : (loadError || !campana || !config) ? "error"
    : !comprable ? (campana.agotado ? "agotada" : "cerrada") : "ok";
  const kit1 = kits[0] ?? [];
  const nombreDe = (id: number) => { const t = tartas.find((x) => x.receta_id === id); return t ? partirNombre(t.nombre, t.crema) : { arriba: "", abajo: "" }; };
  const modoPruebas = config?.pago_web_modo === "simulado";
  const infoModal = <InfoAlimentaria abierta={info.abierta} recetaId={info.receta} tartas={tartas} onCerrar={() => setInfo((x) => ({ ...x, abierta: false }))} />;

  if (done && campana) return (
    <div className="dic min-h-dvh bg-dic-rosa">
      {done.pago_simulado && <FranjaAviso>MODO PRUEBAS · este número solo se ve en pruebas</FranjaAviso>}
      <main className="mx-auto flex w-full max-w-[560px] flex-col items-center px-4 py-8">
        <img src={RECURSOS.logo} alt="Yo Llevo la Tarta" width={600} height={590} className="h-16 w-auto" />
        <section className="mt-6 w-full rounded-[28px] bg-white px-5 py-7 text-center">
          <h1 className="font-cooper text-[34px]">{done.numero ? "Pedido recibido" : "Pedido recibido, pendiente de pago"}</h1>
          {done.numero && <><p className="mt-3 text-sm">Nº de pedido</p><p className="mt-1 font-cooper text-[52px] leading-none text-dic-naranja">{done.numero}</p></>}
          <div className="mt-5 space-y-4 border-t border-dic-marron/12 pt-5 text-left">
            {kits.map((k, i) => <div key={i}>
              <div className="flex items-center justify-between"><p className="font-cooper text-xl">Kit {i + 1}</p><span className="rounded-full bg-dic-naranja px-3 py-1 text-xs text-dic-rosa-claro">{k.length}/{campana.tartas_por_kit} tartas</span></div>
              <ul className="mt-2 space-y-1.5">
                {[...new Set(k)].map((id) => <li key={id} className="flex items-center gap-2.5 text-[15px]">
                  <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: recetaVisual(id).solido }} />
                  <span className="flex-1">{tartas.find((t) => t.receta_id === id)?.nombre}</span>{contar(k, id) > 1 && <span>×{contar(k, id)}</span>}
                </li>)}
              </ul>
            </div>)}
          </div>
          <div className="mt-5 flex items-baseline justify-between border-t border-dic-marron/12 pt-4">
            <p><span className="font-cooper text-2xl">Total</span> <span className="text-xs">IVA y envío incluidos</span></p>
            <p className="font-cooper text-[34px]">{eur(done.total)}</p>
          </div>
          {done.fecha_envio && <p className="mt-2 text-left text-sm">Tu pedido saldrá el {fechaEnvioLabel(done.fecha_envio)} con SEUR.</p>}
          <div className="mt-5 space-y-2 rounded-[16px] bg-dic-rosa-claro px-4 py-3 text-left text-sm">
            <p>Entrega prevista el viernes 18 de diciembre antes de las 13:30.</p>
            {done.puede_cancelar && done.plazo_cancelacion ? <p>Puedes cancelarlo gratis hasta el {plazoLabel(done.plazo_cancelacion)}. Escríbenos a rrss.yollevolatarta@gmail.com con tu número de pedido.</p> : <p>Este pedido ya no se puede cancelar.</p>}
          </div>
        </section>
        <Link to="/web" className="mt-6 inline-flex h-[56px] items-center rounded-full bg-dic-naranja px-8 font-cooper text-[22px] text-dic-rosa-claro">Volver al inicio</Link>
      </main>
    </div>
  );

  const verCompra = !!campana && !!config && comprable && compra && vista === "compra";
  const avisoSistema = campana && !loading && !comprable ? (campana.agotado ? "Campaña agotada" : "Campaña cerrada") : null;

  if (verCompra && campana && config) {
    const expediciones = campana.packs_por_envio > 0 ? Math.ceil((presupuesto?.packs ?? cantidad) / campana.packs_por_envio) : 1;
    const primera = kits.flat()[0] ?? null;
    return (
      <div className="dic min-h-dvh bg-dic-rosa">
        {modoPruebas && <FranjaAviso>MODO PRUEBAS — no se cobra</FranjaAviso>}
        <CabeceraCompra onVolver={volverALaPagina} />
        <main className="mx-auto w-full max-w-[1360px] px-4 pb-16 pt-6 lg:px-10 lg:pt-8">
          <form onSubmit={(e) => { e.preventDefault(); void confirmar(); }} className="lg:grid lg:grid-cols-[1fr_380px] lg:items-start lg:gap-8">
            <div className="space-y-5">
              <TituloCompra>Elige tus tartas</TituloCompra>
              <fieldset disabled={sending} className="space-y-4">
                <legend className="sr-only">Elige tus tartas</legend>
                {kits.map((kit, i) => <KitCompra key={i} i={i} kit={kit} tartas={tartas} n={tartasPorKit} deshabilitado={sending}
                  puedeQuitarKit={kits.length > 1} onQuitarKit={() => setKits((ks) => ks.filter((_, j) => j !== i))}
                  onSumar={(id) => cambiarKit(i, (k) => sumar(k, id, tartasPorKit, orden))} onQuitar={(id) => cambiarKit(i, (k) => quitar(k, id))}
                  onInfo={abrirInfo} />)}
                {kits.length < Math.min(disponibilidad, MAX_KITS) && <div className="text-center">
                  <button type="button" onClick={() => setKits((ks) => [...ks, []])} className="h-[52px] w-full rounded-full border-2 border-dashed border-dic-marron font-cooper text-[20px] lg:text-[22px]">+ Añadir otro kit</button>
                  <p className="mt-2 text-sm">¿Uno para ti y otro para regalar?</p>
                </div>}
              </fieldset>
              <TituloCompra>Tus datos y dirección de envío</TituloCompra>
              <fieldset disabled={sending} className="grid gap-4 rounded-[24px] bg-white p-4 sm:grid-cols-2 lg:rounded-[28px] lg:p-6">
                <legend className="sr-only">Tus datos y dirección de envío</legend>
                {CAMPOS.map((f) => <label key={f.key} className={f.key === "direccion" ? "block sm:col-span-2" : "block"}>
                  <span className="mb-1.5 block text-[15px]">{f.label}</span>
                  <input type={f.type} autoComplete={f.autoComplete} value={cliente[f.key]} required placeholder={f.ejemplo} inputMode={f.key === "codigo_postal" ? "numeric" : undefined}
                    onChange={(e) => setCliente((c) => ({ ...c, [f.key]: e.target.value }))}
                    className="h-12 w-full rounded-[12px] border-2 border-transparent bg-dic-rosa-claro px-4 text-base outline-none placeholder:text-dic-marron/40 focus:border-dic-marron focus:bg-white lg:h-[52px] lg:rounded-[14px]" />
                </label>)}
                <p className="text-xs sm:col-span-2">YO LLEVO LA TARTA, S.L.U. trata tus datos para gestionar tu pedido. Más información y tus derechos en la <a href="/privacidad" className="underline">Política de privacidad</a>.</p>
              </fieldset>
            </div>
            <div className="mt-8 space-y-3 lg:sticky lg:top-28 lg:mt-0">
              <h2 className="tit-rosa font-cooper text-[30px] lg:hidden">Resumen</h2>
              <div aria-live="polite" className="rounded-[24px] bg-white p-5 shadow-[0_10px_30px_rgba(74,28,18,0.12)] lg:rounded-[28px]">
                <h2 className="hidden font-cooper text-[30px] lg:block">Resumen</h2>
                {!kitsCompletos ? <p role="status" className="py-2 text-[15px] font-bold lg:mt-3">Elige tus {tartasPorKit} tartas para ver el total</p> : <>
                  <div className="flex justify-between gap-4 text-[15px] lg:mt-3"><span>Kit {tartasPorKit} tartas × {cantidad}</span><span>{presupuesto && quoteActual ? eur(presupuesto.subtotal) : "—"}</span></div>
                  <div className="mt-2 flex justify-between gap-4 text-[15px]"><span>Envío en frío</span><span>{presupuesto && quoteActual ? (presupuesto.envio === 0 ? "Incluido" : eur(presupuesto.envio)) : "—"}</span></div>
                  <div className="mt-3 flex items-baseline justify-between gap-4 border-t border-dic-marron/12 pt-3">
                    <span><span className="font-cooper text-2xl">Total</span> <span className="text-xs">IVA incluido</span></span>
                    <span className="shrink-0 font-cooper text-[34px] lg:text-[40px]">{presupuesto && quoteActual ? eur(presupuesto.total) : "—"}</span>
                  </div>
                  {quoteLoading && <p className="mt-2 text-sm opacity-70">Calculando…</p>}
                  {presupuesto && quoteActual && <>
                    {presupuesto.fecha_envio && <p className="mt-2 text-sm">Tu pedido saldrá el {fechaEnvioLabel(presupuesto.fecha_envio)} con SEUR.</p>}
                    {expediciones > 1 && <p className="mt-1 text-sm">Sale en {expediciones} expediciones, que pueden llegar por separado</p>}
                  </>}
                </>}
              </div>
              {quoteError && <div role="alert" className="space-y-3 rounded-[16px] border-2 border-dic-error bg-white px-4 py-3 text-dic-error"><p>{quoteError}</p><Boton variante="secundario" className="h-11 px-6 text-lg" onClick={() => setQuoteKey((k) => k + 1)}>Reintentar</Boton></div>}
              <button type="button" onClick={() => abrirInfo(primera)} className="flex w-full items-center justify-between gap-3 rounded-[20px] bg-white px-4 py-4 text-left">
                <span><span className="block font-cooper text-[19px] leading-6">Revisa la información alimentaria de tu pedido</span><span className="mt-1 block text-[13px]">Ingredientes, alérgenos y trazas de cada tarta</span></span><span aria-hidden="true">→</span>
              </button>
              <label className="flex items-start gap-3 rounded-[16px] bg-white px-4 py-3.5 text-[14px]"><input type="checkbox" checked={aceptaCondiciones} disabled={sending} onChange={(e) => setAceptaCondiciones(e.target.checked)} className="mt-0.5 h-6 w-6 shrink-0 accent-dic-naranja" /><span>{config.texto_casilla_condiciones}</span></label>
              <label className="flex items-start gap-3 rounded-[16px] bg-white px-4 py-3.5 text-[14px]"><input type="checkbox" checked={aceptaComercial} disabled={sending} onChange={(e) => setAceptaComercial(e.target.checked)} className="mt-0.5 h-6 w-6 shrink-0 accent-dic-naranja" /><span>{config.texto_casilla_comercial}</span></label>
              <p className="px-1 text-xs"><a href="/condiciones#campanas" target="_blank" rel="noopener" className="underline">Ver condiciones de la campaña</a></p>
              {presupuesto && quoteActual && <p className="px-1 text-sm">{presupuesto.puede_cancelar && presupuesto.plazo_cancelacion ? `Puedes cancelarlo gratis hasta el ${plazoLabel(presupuesto.plazo_cancelacion)}.` : "Una vez pagado, este pedido ya no se puede cancelar."}</p>}
              <Boton type="submit" disabled={!puedePagar} className="h-[58px] w-full text-[24px]">{sending ? "Enviando…" : "Pagar ahora"}</Boton>
              <p className="text-center text-xs">El pago se hace en la página segura del banco.</p>
              {error && <p role="alert" className="flex items-start gap-2 rounded-[16px] border-2 border-dic-error bg-white px-4 py-3 text-[14px] text-dic-error"><span aria-hidden="true" className="font-bold">!</span><span>{error}</span></p>}
            </div>
          </form>
        </main>
        {infoModal}
      </div>
    );
  }

  return (
    <div className="dic bg-dic-rosa">
      {avisoSistema && <FranjaAviso>{avisoSistema}</FranjaAviso>}
      {modoPruebas && <FranjaAviso>MODO PRUEBAS — no se cobra</FranjaAviso>}
      <Cabecera n={d.n_tartas} onElegir={() => irA("elige")} />
      <main>
        <Hero d={d} cargando={loading} onElegir={() => irA("elige")} />
        <FranjaConfianza />
        <SeccionElige d={d}>
          <Tablero estado={estadoTablero} tartas={tartas} kit={kit1} tartasPorKit={tartasPorKit || d.n_tartas} precio={d.precio}
            fechaEnvio={d.fecha_envio || null} fechaCierre={d.fecha_cierre || null} horaCierre={d.hora_cierre || null}
            onSumar={(id) => cambiarKit(0, (k) => sumar(k, id, tartasPorKit, orden))} onQuitar={(id) => cambiarKit(0, (k) => quitar(k, id))}
            onLoQuiero={iniciarCompra} onInfo={abrirInfo} onReintentar={() => setLoadKey((k) => k + 1)}
            instagram={{ usuario: "@yollevolatarta", url: "https://www.instagram.com/yollevolatarta/" }} alergenosCompletos={campana?.alergenos_completos ?? true} />
        </SeccionElige>
        <Caja d={d} onElegir={() => irA("elige")} />
        <ComoSeJuega d={d} />
        <HechoPorNosotros />
        <SeccionFinal d={d} onElegir={() => irA("elige")} onInfo={() => abrirInfo(null)} />
      </main>
      <Pie conBarra />
      <BarraMovil estado={estadoTablero} kitLen={kit1.length} n={tartasPorKit || d.n_tartas} precio={d.precio} onLoQuiero={iniciarCompra} />
      {infoModal}
    </div>
  );
}
