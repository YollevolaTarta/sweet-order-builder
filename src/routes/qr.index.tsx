import { createFileRoute, redirect } from "@tanstack/react-router";
import { STORE_ID } from "@/lib/menu";

// A6 (Dirección, 08/12/2026): cada tienda tiene su QR, /qr/<tienda>. Sin tienda, la de Bilbao.
export const Route = createFileRoute("/qr/")({
  beforeLoad: () => {
    throw redirect({ to: "/qr/$tienda", params: { tienda: STORE_ID }, replace: true });
  },
});
