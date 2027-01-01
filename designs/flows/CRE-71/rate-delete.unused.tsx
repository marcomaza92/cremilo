import { Text } from "../../design-system/CRE-71/Content";
import Dialog from "../../design-system/CRE-71/Dialog";
import Rates from "../../design-system/CRE-71/Rates";

export default function Screen() {
  return (
    <Rates>
      <Dialog title="Borrar tasa" actions={["Cancelar", "Borrar"]}>
        <Text>¿Borrar “EUR”? Ninguna entrada la usa.</Text>
      </Dialog>
    </Rates>
  );
}
