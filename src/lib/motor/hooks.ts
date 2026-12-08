// A3 · Utilidades del motor para las pantallas (carga del catálogo por vía y cesta guardada).
import { useCallback, useEffect, useState } from "react";
import { almacenLocal } from "@/lib/checkout-local";
import { cargarCatalogo, type Catalogo, type Via } from "@/lib/catalogo";
import { borrarCesta } from "@/lib/motor/persistencia";

/** Kiosko: segundos sin tocar la pantalla tras los que se vacía para el cliente siguiente. */
export const KIOSKO_INACTIVIDAD_S = 120;

export function useCatalogo(via: Via, tienda: string) {
  const [estado, setEstado] = useState<{ cat: Catalogo | null; error: boolean; cargando: boolean }>(
    { cat: null, error: false, cargando: true },
  );
  const cargar = useCallback(
    (refrescar = false) => {
      setEstado((s) => ({ ...s, cargando: true, error: false }));
      cargarCatalogo(via, tienda, refrescar)
        .then((cat) => setEstado({ cat, error: false, cargando: false }))
        .catch(() => setEstado((s) => ({ cat: s.cat, error: true, cargando: false })));
    },
    [via, tienda],
  );
  useEffect(() => cargar(false), [cargar]);
  return { ...estado, reintentar: () => cargar(true) };
}

/** Para los recorridos: vaciar la cesta guardada de una vía tras un pedido pagado. */
export const vaciarCestaGuardada = (via: Via) => borrarCesta(almacenLocal(), via, Date.now());
