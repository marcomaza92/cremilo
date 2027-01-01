import { Text } from "../../design-system/CRE-71/Content";
import Dialog from "../../design-system/CRE-71/Dialog";
import Rates from "../../design-system/CRE-71/Rates";

export default function Screen() {
  return (
    <Rates only={["Dólar Tarjeta", "YEN"]}>
      <Dialog title="No se puede borrar" actions={["Cancelar", "Agregar tasa"]} stack>
        <Text>3 entradas usan “Dólar Tarjeta” y no hay otra tasa configurada para reemplazarla. Agregá una primero.</Text>
      </Dialog>
    </Rates>
  );
}
