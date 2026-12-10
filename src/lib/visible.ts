// A10 · Carga diferida: true cuando el elemento está cerca de la pantalla (y ya no vuelve a false).
// Así las piezas del almacén solo se piden al llegar a ellas (rendimiento de B1 §3.5).
import { useEffect, useState, type RefObject } from "react";

export function useVisible(ref: RefObject<Element | null>, margen = "200px"): boolean {
  const [visto, setVisto] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (visto || !el) return;
    if (typeof IntersectionObserver === "undefined") return setVisto(true);
    const io = new IntersectionObserver(([e]) => e?.isIntersecting && setVisto(true), {
      rootMargin: margen,
    });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, margen, visto]);
  return visto;
}
