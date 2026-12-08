import { createFileRoute, redirect } from "@tanstack/react-router";
import { STORE_ID } from "@/lib/menu";

// A7 (Dirección, 08/12/2026): cada tienda tiene su kiosko, /tienda/<tienda>. Sin tienda, la de Bilbao.
export const Route = createFileRoute("/tienda/")({
  beforeLoad: () => {
    throw redirect({ to: "/tienda/$tienda", params: { tienda: STORE_ID }, replace: true });
  },
});
