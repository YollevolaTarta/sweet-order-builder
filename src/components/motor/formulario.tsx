// A10 · Datos del cliente y botón de pago con el diseño de Comunicación (T-006: kit_08, recoger_12, qr_03).
//
// Con datos pendientes, el botón dice «Faltan N datos»; al pulsarlo marca cada uno con «Nos falta este dato»
// y lleva al primero. Los datos pendientes son las MISMAS comprobaciones que ya hace cada página para dejar
// pagar (no cambia ninguna validación): esto solo las enseña.

import { useState, type ReactNode } from "react";
import { Boton } from "@/components/diciembre/piezas";
import { avisoCampo, textoFaltan } from "@/lib/pendientes";

export type Pendiente = { clave: string; ok: boolean; nombre?: string };

export const NOS_FALTA = "Nos falta este dato";

/** Estado de «marcar los pendientes» y acción del botón cuando faltan datos. */
export function usePendientes(lista: Pendiente[]) {
  const [marcar, setMarcar] = useState(false);
  const pendientes = lista.filter((p) => !p.ok).map((p) => p.clave);
  const ir = () => {
    setMarcar(true);
    const primero = pendientes[0];
    if (!primero) return;
    const el = document.getElementById(`dato-${primero}`);
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
    if (el instanceof HTMLInputElement) el.focus({ preventScroll: true });
  };
  const falta = (clave: string) => marcar && pendientes.includes(clave);
  // A10.2: con un solo dato pendiente, su nombre para «Falta: {campo}».
  const campo =
    pendientes.length === 1 ? lista.find((p) => p.clave === pendientes[0])?.nombre : undefined;
  return { pendientes, falta, ir, campo };
}

export { textoFaltan };

const caja =
  "h-12 w-full rounded-[12px] border-2 bg-dic-rosa-claro px-4 text-base outline-none placeholder:text-dic-marron/40 focus:border-dic-marron focus:bg-white lg:h-[52px] lg:rounded-[14px]";

export function Campo({
  clave,
  label,
  value,
  onChange,
  falta = false,
  type = "text",
  autoComplete,
  inputMode,
  placeholder,
  ayuda,
  className = "",
}: {
  clave: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  falta?: boolean;
  type?: string;
  autoComplete?: string;
  inputMode?: "numeric" | "tel" | "email" | "text" | undefined;
  placeholder?: string | undefined;
  ayuda?: ReactNode;
  className?: string;
}) {
  // A10.2: la ayuda y el aviso van fuera de la etiqueta (el nombre del campo es solo su etiqueta) y se leen
  // como descripción.
  const describe = falta ? `falta-${clave}` : ayuda ? `ayuda-${clave}` : undefined;
  return (
    <div className={`block ${className}`}>
      <label className="block">
        <span className="mb-1.5 block text-[15px]">{label}</span>
        <input
          id={`dato-${clave}`}
          type={type}
          value={value}
          autoComplete={autoComplete}
          inputMode={inputMode}
          placeholder={placeholder}
          aria-invalid={falta || undefined}
          aria-describedby={describe}
          onChange={(e) => onChange(e.target.value)}
          className={`${caja} ${falta ? "border-dic-error bg-white" : "border-transparent"}`}
        />
      </label>
      {ayuda && !falta && (
        <span id={`ayuda-${clave}`} className="mt-1 block text-[12px]">
          {ayuda}
        </span>
      )}
      {falta && (
        <span id={`falta-${clave}`} className="mt-1 block text-[13px] text-dic-error">
          {avisoCampo(clave, value)}
        </span>
      )}
    </div>
  );
}

export function Casilla({
  clave,
  checked,
  onChange,
  disabled,
  falta = false,
  children,
}: {
  clave: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  falta?: boolean;
  children: ReactNode;
}) {
  return (
    <label
      className={`flex items-start gap-3 rounded-[16px] border-2 bg-white px-4 py-3.5 text-[14px] ${falta ? "border-dic-error" : "border-transparent"}`}
    >
      <input
        id={`dato-${clave}`}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        aria-invalid={falta || undefined}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-6 w-6 shrink-0 accent-dic-naranja"
      />
      <span>
        {children}
        {falta && <span className="mt-1 block text-[13px] text-dic-error">{NOS_FALTA}</span>}
      </span>
    </label>
  );
}

/**
 * Botón de pago. Con datos pendientes: «Faltan N datos» con aspecto apagado; se puede pulsar para
 * marcar los pendientes (no paga). Sin pendientes: «Pagar {importe}», desactivado mientras no se pueda pagar.
 */
export function BotonPagar({
  pendientes,
  onMarcar,
  puedePagar,
  sending,
  onPagar,
  importe,
  campo,
  className = "",
}: {
  pendientes: number;
  onMarcar: () => void;
  puedePagar: boolean;
  sending: boolean;
  onPagar?: (() => void) | undefined;
  /** A10.2: importe ya formateado para «Pagar {importe}». Sin él, «Pagar ahora». */
  importe?: string | undefined;
  /** A10.2: nombre del único dato pendiente, para «Falta: {campo}». */
  campo?: string | undefined;
  className?: string;
}) {
  if (pendientes > 0 && !sending)
    return (
      <button
        type="button"
        data-faltan={pendientes}
        onClick={onMarcar}
        className={`inline-flex items-center justify-center rounded-full bg-dic-desactivado font-cooper text-dic-marron/55 ${className}`}
      >
        {textoFaltan(pendientes, campo)}
      </button>
    );
  return (
    <Boton
      type={onPagar ? "button" : "submit"}
      disabled={!puedePagar}
      onClick={onPagar}
      className={className}
    >
      {sending ? "Enviando…" : importe ? `Pagar ${importe}` : "Pagar ahora"}
    </Boton>
  );
}
