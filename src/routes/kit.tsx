// A4 · /kit: venta de kits (prediseñados y «Crea tu kit») del ciclo a la venta (DEC-021).
// Portada: la landing B5 (diseño y textos aprobados; lo que solo valía para diciembre, pendiente).
// Elección: el motor de A3 (vía kit). Datos y pago: el circuito de siempre (crear_pedido_web con la vía,
// Redsys, /web/pago y recuperación T-024 con el origen «kit»). El servidor decide precio, cupo y fechas.
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  cargarConfigWeb, confirmarPedido, consultarEstadoPago, ERRORES_PEDIDO_NUEVO, fechaEnvioLabel, guardarPago, irAPagar,
  mensajeError, mensajePago, pedirPresupuesto, plazoLabel,
  type ConfigWeb, type DatosPedidoWeb, type Presupuesto, type ResultadoPedido,
} from "@/lib/checkout-web";
import {
  almacenLocal, almacenSesion, decidirAlCargar, estadoDeRespuesta, guardarDatos, leerDatos, leerLocal, olvidarPedido,
  prepararPago,
} from "@/lib/checkout-local";
import { STORE_ID } from "@/lib/menu";
import { track } from "@/lib/meta-pixel";
import { cargarCiclo, estadoKit, type Ciclo } from "@/lib/ciclo";
import { CookieConsent } from "@/components/cookie-consent";
import { Motor } from "@/components/motor/Motor";
import { BotonPagar, Casilla, usePendientes } from "@/components/motor/formulario";
import { avisoCampo } from "@/lib/pendientes";
import { useCatalogo } from "@/lib/motor/hooks";
import { leerCesta } from "@/lib/motor/persistencia";
import { kitServidor, resumenKit } from "@/lib/motor/pedido";
import { precioBase, reglasDe, validarKit } from "@/lib/motor/reglas";
import type { KitCesta } from "@/lib/motor/estado";
import { tartasDeKits, tartasDeRecetas } from "@/lib/kit-alergenos";
import { CONDICIONES_KIT, META_KIT, PREGUNTAS_KIT, SUBTITULO_ELIGE, TITULO_ELIGE } from "@/lib/kit-contenido";
import { RECURSOS } from "@/lib/diciembre-contenido";
import { Boton, Pend, eur, fechaCorta, horaCorta, irA } from "@/components/diciembre/piezas";
import { TituloCompra } from "@/components/diciembre/compra";
import { InfoAlimentaria } from "@/components/diciembre/info-alimentaria";
import {
  Cabecera, CabeceraCompra, Caja, ComoSeJuega, FranjaAviso, FranjaConfianza, HechoPorNosotros, Hero, NoDisponible,
  SeccionElige, SeccionFinal, Pie, type DatosPagina,
} from "@/components/diciembre/secciones";

export const Route = createFileRoute("/kit")({
  head: () => ({
    meta: [
      { title: META_KIT.titulo },
      { name: "description", content: META_KIT.descripcion.texto },
      { property: "og:title", content: META_KIT.titulo },
      { property: "og:description", content: META_KIT.descripcion.texto },
      { property: "og:type", content: "website" },
      { property: "og:image", content: RECURSOS.compartir },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "preload", href: "/fonts/cooper-nouveau-regular.woff2", as: "font", type: "font/woff2", crossOrigin: "anonymous" }],
  }),
  component: PaginaKit,
});

// A10.2: ayudas de los campos con los textos de Comunicación (textos-configurador §1.6).
const CAMPOS = [
  { key: "nombre", label: "Nombre", type: "text", autoComplete: "given-name", ejemplo: "Ane", ayuda: null },
  { key: "apellidos", label: "Apellidos", type: "text", autoComplete: "family-name", ejemplo: "Etxeberria", ayuda: null },
  { key: "email", label: "Email", type: "email", autoComplete: "email", ejemplo: "ane@correo.com", ayuda: "Aquí te llega la confirmación del pedido." },
  { key: "telefono", label: "Teléfono", type: "tel", autoComplete: "tel", ejemplo: "600 000 000", ayuda: "Por si el reparto necesita localizarte." },
  { key: "direccion", label: "Dirección", type: "text", autoComplete: "street-address", ejemplo: "Calle, número, piso", ayuda: null },
  { key: "codigo_postal", label: "Código postal", type: "text", autoComplete: "postal-code", ejemplo: "48001", ayuda: "Enviamos a toda la España peninsular." },
  { key: "ciudad", label: "Ciudad", type: "text", autoComplete: "address-level2", ejemplo: "Bilbao", ayuda: null },
] as const;
const CLIENTE_VACIO = { nombre: "", apellidos: "", email: "", telefono: "", direccion: "", codigo_postal: "", ciudad: "" };

function PaginaKit() {
  const navigate = useNavigate();
  const { cat, error: errorCatalogo, cargando: cargandoCatalogo, reintentar: reintentarCatalogo } = useCatalogo("kit", STORE_ID);
  const reglas = useMemo(() => (cat ? reglasDe("kit", cat) : null), [cat]);
  const [ciclo, setCiclo] = useState<Ciclo | null>(null);
  const [config, setConfig] = useState<ConfigWeb | null>(null);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState(false);
  const [loadKey, setLoadKey] = useState(0);
  const [vista, setVista] = useState<"landing" | "compra">("landing");
  const [kits, setKits] = useState<KitCesta[]>([]);
  const [info, setInfo] = useState(false);
  const [cliente, setCliente] = useState(CLIENTE_VACIO);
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
  // T-024: el pedido de pasarela ya creado se guarda en el navegador (origen «kit»), para no crear otro (ni
  // reservar otro kit) al volver de Redsys o recargar. Bloqueo de doble clic.
  const enCurso = useRef(false);
  const restaurado = useRef(false);
  const [listo, setListo] = useState(false);

  useEffect(() => {
    const alVolver = (e: PageTransitionEvent) => { if (e.persisted) { enCurso.current = false; setSending(false); } };
    window.addEventListener("pageshow", alVolver);
    return () => window.removeEventListener("pageshow", alVolver);
  }, []);

  useEffect(() => {
    let activo = true;
    setCargando(true);
    setErrorCarga(false);
    Promise.all([cargarCiclo(), cargarConfigWeb()])
      .then(([c, cfg]) => {
        if (!activo) return;
        if (!c.ok) return setErrorCarga(true);
        setCiclo(c.ciclo);
        setConfig(cfg);
      })
      .catch(() => activo && setErrorCarga(true))
      .finally(() => activo && setCargando(false));
    return () => { activo = false; };
  }, [loadKey]);

  const estado = cargando || cargandoCatalogo ? null : estadoKit(ciclo, reglas);

  // T-024: reconstrucción. Primero el servidor (si hay pedido guardado), después lo local.
  useEffect(() => {
    if (!cat || !reglas || cargando || restaurado.current) return;
    restaurado.current = true;
    setListo(true);
    const ahora = Date.now();
    const seccion = leerLocal(almacenLocal(), ahora).kit;
    const datosGuardados = leerDatos(almacenSesion(), "kit", ahora);
    if (datosGuardados) setCliente((c) => ({ ...c, ...datosGuardados }));
    // Con un pedido ya creado (vuelta de Redsys, recarga), se vuelve a la compra con los kits guardados que sigan siendo válidos.
    const guardados = (leerCesta(almacenLocal(), "kit", ahora)?.kits ?? []).filter((k) => validarKit(k, reglas, cat) === null);
    if (seccion?.pedido && guardados.length) {
      setKits(guardados);
      setVista("compra");
    }
    const pedido = seccion?.pedido;
    const emailPedido = datosGuardados?.email?.trim();
    if (!pedido || !emailPedido) return;
    void consultarEstadoPago(pedido.id, emailPedido).then((r) => {
      const d = decidirAlCargar(estadoDeRespuesta(r));
      if (d === "ir_a_pago") {
        guardarPago({ pedido_id: pedido.id, email: emailPedido, origen: "kit" });
        navigate({ to: "/web/pago", search: { p: pedido.id } });
      } else if (d === "olvidar") {
        olvidarPedido(almacenLocal(), "kit", Date.now());
      }
    });
  }, [cat, reglas, cargando, navigate]);

  useEffect(() => {
    if (listo) guardarDatos(almacenSesion(), "kit", cliente, Date.now());
  }, [listo, cliente]);

  // Meta Pixel (T-012, DEC-010): mismos eventos que la campaña, sin datos personales y solo con consentimiento.
  // M62: un único precio para todos los kits (config_web.precio_base_vaso, que el catálogo da como precio del vaso).
  const precioPortada = useMemo(() => (cat && reglas?.kit ? precioBase(cat, "vaso") : null), [cat, reglas]);
  const viewContentEnviado = useRef(false);
  useEffect(() => {
    if (estado !== "abierto" || !ciclo || viewContentEnviado.current) return;
    viewContentEnviado.current = true;
    track("ViewContent", { content_ids: [ciclo.codigo], content_type: "product", content_name: ciclo.nombre, value: precioPortada ?? 0, currency: "EUR" });
  }, [estado, ciclo, precioPortada]);

  const cp = cliente.codigo_postal.trim();
  const cpCompleto = /^[0-9]{5}$/.test(cp);
  const datos = useMemo<DatosPedidoWeb>(() => ({
    store_id: STORE_ID, via: "kit",
    items: ciclo ? [{ tipo: "kit", ciclo: ciclo.codigo, kits: kits.map(kitServidor) }] : [],
    cliente: Object.fromEntries(Object.entries(cliente).map(([k, v]) => [k, v.trim()])),
    acepta_condiciones: false, acepta_comercial: false,
  }), [kits, cliente, ciclo]);
  const datosRef = useRef(datos);
  datosRef.current = datos;
  const firma = `${JSON.stringify(kits.map(kitServidor))}:${cp}:${quoteKey}`;
  const comprable = estado === "abierto";

  useEffect(() => {
    if (vista !== "compra" || !comprable || !cpCompleto || kits.length < 1) {
      setPresupuesto(null);
      setQuoteLoading(false);
      return;
    }
    let activo = true;
    setQuoteLoading(true);
    setQuoteError(null);
    const t = setTimeout(async () => {
      const r = await pedirPresupuesto(datosRef.current);
      if (!activo) return;
      setQuoteLoading(false);
      if (r.ok) {
        setPresupuesto(r);
        setQuoteFor(firma);
      } else {
        setPresupuesto(null);
        setQuoteError(mensajeError(r));
        if (["campana_agotada", "campana_cerrada", "campana_no_disponible"].includes(r.error)) setLoadKey((k) => k + 1);
      }
    }, 300);
    return () => { activo = false; clearTimeout(t); };
  }, [vista, comprable, cpCompleto, kits.length, firma]);

  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cliente.email.trim());
  const telOk = /^[+0-9][0-9\s]{7,}$/.test(cliente.telefono.trim());
  const clienteOk = cliente.nombre.trim().length > 1 && cliente.apellidos.trim().length > 1 && emailOk && telOk;
  const entregaOk = cliente.direccion.trim().length > 3 && cpCompleto && cliente.ciudad.trim().length > 1;
  const quoteActual = quoteFor === firma && !quoteLoading && !quoteError && cpCompleto;
  const puedePagar = comprable && kits.length >= 1 && !!config && aceptaCondiciones && clienteOk && entregaOk && !!presupuesto?.fecha_envio && quoteActual && !sending;

  // A10: datos pendientes = las mismas comprobaciones de puedePagar que dependen del cliente.
  const faltan = usePendientes([
    { clave: "nombre", ok: cliente.nombre.trim().length > 1, nombre: "Nombre" },
    { clave: "apellidos", ok: cliente.apellidos.trim().length > 1, nombre: "Apellidos" },
    { clave: "email", ok: emailOk, nombre: "Email" },
    { clave: "telefono", ok: telOk, nombre: "Teléfono" },
    { clave: "direccion", ok: cliente.direccion.trim().length > 3, nombre: "Dirección" },
    { clave: "codigo_postal", ok: cpCompleto, nombre: "Código postal" },
    { clave: "ciudad", ok: cliente.ciudad.trim().length > 1, nombre: "Ciudad" },
    { clave: "condiciones", ok: aceptaCondiciones, nombre: "Condiciones" },
  ]);

  async function confirmar() {
    if (enCurso.current || !puedePagar || !presupuesto || !config || !presupuesto.fecha_envio) return;
    enCurso.current = true;
    setSending(true);
    setError(null);
    const datosPedido: DatosPedidoWeb = {
      ...datos, acepta_condiciones: true, condiciones_version: config.condiciones_version,
      acepta_comercial: aceptaComercial, total_esperado: presupuesto.total, fecha_envio_esperada: presupuesto.fecha_envio,
    };
    const emailPedido = cliente.email.trim();
    const prep = await prepararPago("kit", JSON.stringify(datosPedido), emailPedido, {
      local: almacenLocal(), sesion: almacenSesion(), ahora: Date.now, consultar: consultarEstadoPago, crear: () => confirmarPedido(datosPedido),
    });
    if (prep.tipo === "sin_respuesta") {
      enCurso.current = false; setSending(false); setError(mensajeError({ ok: false, error: "red" })); return;
    }
    if (prep.tipo === "ir_a_pago") {
      guardarPago({ pedido_id: prep.pedidoId, email: emailPedido, origen: "kit" });
      navigate({ to: "/web/pago", search: { p: prep.pedidoId } }); return;
    }
    if (prep.tipo === "pagar") { await pagarConRedsys(prep.pedidoId, emailPedido); return; }
    const r = prep.respuesta;
    enCurso.current = false;
    setSending(false);
    if (r.ok) { setDone(r); return; }
    setError(mensajeError(r));
    if (r.error === "precio_actualizado" || r.error === "fecha_envio_actualizada") setQuoteKey((k) => k + 1);
    else if (["campana_agotada", "campana_cerrada", "campana_no_disponible"].includes(r.error)) setLoadKey((k) => k + 1);
    else if (r.error === "condiciones_version_no_vigente") { setAceptaCondiciones(false); setConfig(null); setLoadKey((k) => k + 1); }
  }

  async function pagarConRedsys(pedido_id: number, emailPedido: string) {
    const e = await irAPagar({ pedido_id, email: emailPedido, origen: "kit" });
    if (!e) return; // el navegador ya está yendo a Redsys
    enCurso.current = false;
    setSending(false);
    if (e.error === "pedido_ya_pagado") { navigate({ to: "/web/pago", search: { p: pedido_id } }); return; }
    setError(mensajePago(e));
    if (ERRORES_PEDIDO_NUEVO.includes(e.error)) olvidarPedido(almacenLocal(), "kit", Date.now());
    if (["campana_agotada", "campana_cerrada", "fecha_envio_actualizada"].includes(e.error)) setQuoteKey((k) => k + 1);
  }

  function irACompra(nuevos: KitCesta[]) {
    if (!comprable || !nuevos.length) return;
    track("InitiateCheckout", { content_ids: [ciclo?.codigo ?? "kit"], content_type: "product", num_items: nuevos.length, currency: "EUR" });
    setKits(nuevos);
    setAceptaCondiciones(false);
    setAceptaComercial(false);
    setVista("compra");
    requestAnimationFrame(() => window.scrollTo({ top: 0 }));
  }
  function volverALaPagina() {
    setVista("landing");
    requestAnimationFrame(() => irA("elige"));
  }

  if (estado === "no_disponible" && !errorCarga && !errorCatalogo) return <NoDisponible />;

  const d: DatosPagina = {
    precio: precioPortada,
    n_tartas: 4,
    n_recetas: cat?.recetas.length ?? 0,
    fecha_cierre: ciclo ? fechaCorta(ciclo.venta_hasta) : "",
    hora_cierre: ciclo ? horaCorta(ciclo.venta_hasta) : "",
    fecha_envio: ciclo ? fechaCorta(ciclo.fecha_envio) : "",
    cupo: ciclo?.cupo,
  };
  const modoPruebas = config?.pago_web_modo === "simulado";
  const tartasInfo = cat ? (vista === "compra" ? tartasDeKits(kits, cat) : tartasDeRecetas(cat)) : [];
  const infoModal = <InfoAlimentaria abierta={info} recetaId={null} tartas={tartasInfo} onCerrar={() => setInfo(false)} />;
  const lineas = cat ? kits.map((k, i) => resumenKit(k, cat, i + 1)) : [];

  if (done) return (
    <div className="dic min-h-dvh bg-dic-rosa">
      {done.pago_simulado && <FranjaAviso>MODO PRUEBAS · este número solo se ve en pruebas</FranjaAviso>}
      <main className="mx-auto flex w-full max-w-[560px] flex-col items-center px-4 py-8">
        <img src={RECURSOS.logo} alt="Yo Llevo la Tarta" width={600} height={590} className="h-16 w-auto" />
        <section className="mt-6 w-full rounded-[28px] bg-white px-5 py-7 text-center">
          <h1 className="font-cooper text-[34px]">{done.numero ? "Pedido recibido" : "Pedido recibido, pendiente de pago"}</h1>
          {done.numero && <><p className="mt-3 text-sm">Nº de pedido</p><p className="mt-1 font-cooper text-[52px] leading-none text-dic-naranja">{done.numero}</p></>}
          <ul className="mt-5 space-y-3 border-t border-dic-marron/12 pt-5 text-left">
            {lineas.map((l) => <li key={l.uid}><p className="font-cooper text-xl">{l.titulo}</p><p className="text-sm">{l.detalle.join(" · ")}</p></li>)}
          </ul>
          <div className="mt-5 flex items-baseline justify-between border-t border-dic-marron/12 pt-4">
            <p className="font-cooper text-2xl">Total</p><p className="font-cooper text-[34px]">{eur(done.total)}</p>
          </div>
          {done.fecha_envio && <p className="mt-2 text-left text-sm">Sale el {fechaEnvioLabel(done.fecha_envio)}, en frío.</p>}
          <div className="mt-5 space-y-2 rounded-[16px] bg-dic-rosa-claro px-4 py-3 text-left text-sm">
            {done.puede_cancelar && done.plazo_cancelacion ? <p>Puedes cancelarlo gratis hasta el {plazoLabel(done.plazo_cancelacion)}.</p> : <p>Este pedido ya no se puede cancelar.</p>}
          </div>
        </section>
        <Link to="/kit" className="mt-6 inline-flex h-[56px] items-center rounded-full bg-dic-naranja px-8 font-cooper text-[22px] text-dic-rosa-claro">Volver al inicio</Link>
      </main>
      <CookieConsent />
    </div>
  );

  if (vista === "compra" && cat && config && comprable) return (
    <div className="dic min-h-dvh bg-dic-rosa" data-vista="compra">
      {modoPruebas && <FranjaAviso>MODO PRUEBAS — no se cobra</FranjaAviso>}
      <CabeceraCompra onVolver={volverALaPagina} />
      <main className="mx-auto w-full max-w-[1360px] px-4 pb-16 pt-6 lg:px-10 lg:pt-8">
        <form onSubmit={(e) => { e.preventDefault(); void confirmar(); }} className="lg:grid lg:grid-cols-[1fr_380px] lg:items-start lg:gap-8">
          <div className="space-y-5">
            <TituloCompra>Tus kits</TituloCompra>
            <ul className="space-y-3">
              {lineas.map((l) => <li key={l.uid} className="rounded-[20px] bg-white px-4 py-4">
                <div className="flex items-start justify-between gap-3"><p className="font-cooper text-xl">{l.titulo}</p><p className="font-cooper text-xl">{l.precio !== null ? eur(l.precio) : "—"}</p></div>
                <p className="mt-1 text-sm">{l.detalle.join(" · ")}</p>
              </li>)}
            </ul>
            <button type="button" onClick={volverALaPagina} disabled={sending} className="h-[52px] w-full rounded-full border-2 border-dashed border-dic-marron font-cooper text-[20px]">Cambiar mis kits</button>
            <TituloCompra>¿A dónde te lo enviamos?</TituloCompra>
            <fieldset disabled={sending} className="grid gap-4 rounded-[24px] bg-white p-4 sm:grid-cols-2 lg:rounded-[28px] lg:p-6">
              <legend className="sr-only">Tus datos y dirección de envío</legend>
              {CAMPOS.map((f) => <div key={f.key} className={f.key === "direccion" ? "block sm:col-span-2" : "block"}><label className="block">
                <span className="mb-1.5 block text-[15px]">{f.label}</span>
                <input id={`dato-${f.key}`} type={f.type} autoComplete={f.autoComplete} value={cliente[f.key]} required placeholder={f.ejemplo} inputMode={f.key === "codigo_postal" ? "numeric" : undefined}
                  aria-invalid={faltan.falta(f.key) || undefined} aria-describedby={faltan.falta(f.key) ? `falta-${f.key}` : f.ayuda ? `ayuda-${f.key}` : undefined}
                  onChange={(e) => setCliente((c) => ({ ...c, [f.key]: e.target.value }))}
                  className={`h-12 w-full rounded-[12px] border-2 bg-dic-rosa-claro px-4 text-base outline-none placeholder:text-dic-marron/40 focus:border-dic-marron focus:bg-white lg:h-[52px] lg:rounded-[14px] ${faltan.falta(f.key) ? "border-dic-error bg-white" : "border-transparent"}`} />
              </label>
                {f.ayuda && !faltan.falta(f.key) && <span id={`ayuda-${f.key}`} className="mt-1 block text-[12px]">{f.ayuda}</span>}
                {faltan.falta(f.key) && <span id={`falta-${f.key}`} className="mt-1 block text-[13px] text-dic-error">{avisoCampo(f.key, cliente[f.key])}</span>}
              </div>)}
              <p className="text-xs sm:col-span-2">YO LLEVO LA TARTA, S.L.U. trata tus datos para gestionar tu pedido. Más información y tus derechos en la <a href="/privacidad" className="underline">Política de privacidad</a>.</p>
            </fieldset>
          </div>
          <div className="mt-8 space-y-3 lg:sticky lg:top-28 lg:mt-0">
            <div aria-live="polite" className="rounded-[24px] bg-white p-5 shadow-[0_10px_30px_rgba(74,28,18,0.12)] lg:rounded-[28px]">
              <h2 className="font-cooper text-[30px]">Tu pedido</h2>
              {!cpCompleto ? <p role="status" className="py-2 text-[15px] font-bold">Escribe tu código postal para ver el total</p> : <>
                <div className="mt-3 flex justify-between gap-4 text-[15px]"><span>Kits × {kits.length}</span><span>{presupuesto && quoteActual ? eur(presupuesto.subtotal) : "—"}</span></div>
                <div className="mt-2 flex justify-between gap-4 text-[15px]"><span>Envío en frío</span><span>{presupuesto && quoteActual ? (presupuesto.envio === 0 ? "Incluido" : eur(presupuesto.envio)) : "—"}</span></div>
                <div className="mt-3 flex items-baseline justify-between gap-4 border-t border-dic-marron/12 pt-3">
                  <span><span className="font-cooper text-2xl">Total</span> <span className="text-xs">IVA incluido</span></span>
                  <span className="shrink-0 font-cooper text-[34px] lg:text-[40px]" data-total>{presupuesto && quoteActual ? eur(presupuesto.total) : "—"}</span>
                </div>
                {quoteLoading && <p className="mt-2 text-sm opacity-70">Calculando…</p>}
                {presupuesto && quoteActual && presupuesto.fecha_envio && <p className="mt-2 text-sm">Sale el {fechaEnvioLabel(presupuesto.fecha_envio)}, en frío.</p>}
                {kits.length > 1 && <p className="mt-1 text-sm">Sale en {kits.length} expediciones, que pueden llegar por separado</p>}
              </>}
            </div>
            {quoteError && <div role="alert" className="space-y-3 rounded-[16px] border-2 border-dic-error bg-white px-4 py-3 text-dic-error"><p>{quoteError}</p><Boton variante="secundario" className="h-11 px-6 text-lg" onClick={() => setQuoteKey((k) => k + 1)}>Reintentar</Boton></div>}
            <button type="button" onClick={() => setInfo(true)} className="flex w-full items-center justify-between gap-3 rounded-[20px] bg-white px-4 py-4 text-left">
              <span><span className="block font-cooper text-[19px] leading-6">Revisa la información alimentaria de tu pedido</span><span className="mt-1 block text-[13px]">Ingredientes, alérgenos y trazas de cada tarta</span></span><span aria-hidden="true">→</span>
            </button>
            <Casilla clave="condiciones" checked={aceptaCondiciones} disabled={sending} onChange={setAceptaCondiciones} falta={faltan.falta("condiciones")}>{config.texto_casilla_condiciones}</Casilla>
            <label className="flex items-start gap-3 rounded-[16px] bg-white px-4 py-3.5 text-[14px]"><input type="checkbox" checked={aceptaComercial} disabled={sending} onChange={(e) => setAceptaComercial(e.target.checked)} className="mt-0.5 h-6 w-6 shrink-0 accent-dic-naranja" /><span>{config.texto_casilla_comercial}</span></label>
            {presupuesto && quoteActual && <p className="px-1 text-sm">{presupuesto.puede_cancelar && presupuesto.plazo_cancelacion ? `Puedes cancelarlo gratis hasta el ${plazoLabel(presupuesto.plazo_cancelacion)}.` : "Una vez pagado, este pedido ya no se puede cancelar."}</p>}
            <BotonPagar pendientes={faltan.pendientes.length} campo={faltan.campo} importe={presupuesto && quoteActual ? eur(presupuesto.total) : undefined} onMarcar={faltan.ir} puedePagar={puedePagar} sending={sending} className="h-[58px] w-full text-[24px]" />
            <p className="text-center text-xs">🔒 Pago seguro con tarjeta o Bizum</p>
            {error && <p role="alert" className="flex items-start gap-2 rounded-[16px] border-2 border-dic-error bg-white px-4 py-3 text-[14px] text-dic-error"><span aria-hidden="true" className="font-bold">!</span><span>{error}</span></p>}
          </div>
        </form>
      </main>
      {infoModal}
      <CookieConsent />
    </div>
  );

  const aviso = estado === "agotado" ? "Se han agotado los kits." : estado === "proximo" ? "Próximamente" : null;
  return (
    <div className="dic bg-dic-rosa" data-vista="landing" data-estado={estado ?? "cargando"}>
      {aviso && <FranjaAviso>{aviso}</FranjaAviso>}
      {modoPruebas && <FranjaAviso>MODO PRUEBAS — no se cobra</FranjaAviso>}
      <Cabecera n={d.n_tartas} onElegir={() => irA("elige")} />
      <main>
        <Hero d={d} cargando={cargando || cargandoCatalogo} onElegir={() => irA("elige")} />
        <FranjaConfianza />
        <SeccionElige d={d} titulo={<Pend t={TITULO_ELIGE} />} subtitulo={<Pend t={SUBTITULO_ELIGE} />}>
          {errorCarga || errorCatalogo ? (
            <div role="alert" className="rounded-[24px] bg-white p-6 text-center">
              <p className="font-bold">{mensajeError({ ok: false, error: "red" })}</p>
              <Boton variante="secundario" className="mt-3 h-11 px-6 text-lg" onClick={() => { setLoadKey((k) => k + 1); reintentarCatalogo(); }}>Reintentar</Boton>
            </div>
          ) : estado === null ? (
            <div className="anim-esqueleto h-64 rounded-[24px] bg-dic-rosa-claro/70" />
          ) : estado === "abierto" ? (
            <div className="lg:px-2">
              <Motor via="kit" tienda={STORE_ID} nivelTitulo="h2" textoContinuar="Continuar" onContinuar={(e) => irACompra(e.kits)} />
            </div>
          ) : (
            <div role="status" className="rounded-[24px] bg-white p-6 text-center">
              {estado === "agotado" ? <p className="font-cooper text-2xl">Se han agotado los kits.</p>
                : <p className="font-cooper text-2xl">Próximamente{ciclo?.venta_desde ? `: la venta abre el ${fechaCorta(ciclo.venta_desde)} a las ${horaCorta(ciclo.venta_desde)}` : ""}</p>}
            </div>
          )}
        </SeccionElige>
        <Caja d={d} onElegir={() => irA("elige")} />
        <ComoSeJuega d={d} />
        <HechoPorNosotros />
        <SeccionFinal d={d} onElegir={() => irA("elige")} onInfo={() => setInfo(true)} preguntas={PREGUNTAS_KIT}
          condiciones={<p><Pend t={CONDICIONES_KIT} /></p>} />
      </main>
      <Pie conBarra={false} />
      {infoModal}
      <CookieConsent />
    </div>
  );
}
