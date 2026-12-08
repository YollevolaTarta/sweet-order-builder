// A7 · Portada «/» (provisional, Dirección 08/12/2026): lleva a la recogida con la tienda inaugurada, al kit sin
// inaugurar y la entrada antigua del QR (/?canal=qr) al QR de la tienda. No pinta nada mientras decide.
// La pantalla antigua de la tablet se sustituye por el kiosko (/tienda/<tienda>, A7).
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { STORE_ID } from "@/lib/menu";
import { consultarTiendaAbierta } from "@/lib/apertura";
import { destinoPortada } from "@/lib/portada";

export const Route = createFileRoute("/")({
  component: Portada,
});

function Portada() {
  const navigate = useNavigate();
  useEffect(() => {
    let vivo = true;
    const search = window.location.search;
    const inmediato = destinoPortada(search, null);
    if (inmediato) {
      navigate({ to: inmediato, replace: true });
      return;
    }
    void consultarTiendaAbierta(STORE_ID).then((abierta) => {
      if (vivo) navigate({ to: destinoPortada(search, abierta)!, replace: true });
    });
    return () => {
      vivo = false;
    };
  }, [navigate]);
  return null;
}
