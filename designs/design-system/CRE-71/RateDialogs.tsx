import type { ReactNode } from "react";
import { Info, Small, Step, Summary, Text } from "./Content";
import Dialog from "./Dialog";
import Field from "./Field";

const VALUE_HELP = "Pesos por cada unidad de la moneda. Con 1,00 queda sin configurar.";

export function NewRate({ invalid = false }: { invalid?: boolean }) {
  return (
    <Dialog title="Nueva tasa" actions={["Cancelar", "Guardar"]}>
      <Field label="Nombre" placeholder="Ej.: Dólar Blue" error={invalid ? "Ingresá un nombre." : undefined} />
      {invalid ? (
        <Field label="Valor" value="0" suffix="ARS" error="El valor tiene que ser mayor que 0." />
      ) : (
        <Field label="Valor" placeholder="0,00" suffix="ARS" help={VALUE_HELP} />
      )}
    </Dialog>
  );
}

export function EditRate({ focused = false, alert }: { focused?: boolean; alert?: ReactNode }) {
  return (
    <Dialog title="Editar tasa" actions={["Cancelar", "Guardar cambios"]} stack>
      {alert}
      <Field label="Nombre" value="Dólar Tarjeta" />
      <Field label="Valor" value="2.010,00" suffix="ARS" focused={focused} help={VALUE_HELP} />
      <Small>Última actualización: 30/12/2026, 18:40</Small>
      <Info>Las entradas sin pagar se calculan con este valor. Las pagadas no cambian.</Info>
    </Dialog>
  );
}

export function PickReplacement({ value, error }: { value?: string; error?: string }) {
  return (
    <Dialog title="Borrar Dólar Tarjeta" actions={["Cancelar", "Continuar"]}>
      <Step>Paso 1 de 2</Step>
      <Text>3 entradas usan “Dólar Tarjeta”. Elegí con qué tasa reemplazarla.</Text>
      <Field label="Reemplazo" choice {...(value ? { value } : {})} placeholder="Elegí una tasa" error={error} help="Las tasas sin configurar no aparecen." />
    </Dialog>
  );
}

export function ConfirmReplacement({ alert }: { alert?: ReactNode }) {
  return (
    <Dialog title="Borrar Dólar Tarjeta" actions={["Volver", "Borrar y reemplazar"]} stack>
      <Step>Paso 2 de 2</Step>
      {alert}
      <Text strong>3 entradas de “Dólar Tarjeta” (1.950,00 ARS) pasan a “USD” (1.500,00 ARS).</Text>
      <Summary lines={["2 sin pagar: se calculan con “USD”.", "1 pagada: mantiene su monto."]} />
      <Text>“Dólar Tarjeta” se borra. No se puede deshacer.</Text>
    </Dialog>
  );
}
