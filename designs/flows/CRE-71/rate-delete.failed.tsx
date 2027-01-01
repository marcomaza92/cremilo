import { Alert } from "../../design-system/CRE-71/Content";
import { ConfirmReplacement } from "../../design-system/CRE-71/RateDialogs";
import Rates from "../../design-system/CRE-71/Rates";

export default function Screen() {
  return <Rates><ConfirmReplacement alert={<Alert>No se pudo borrar. No se cambió ninguna entrada. Probá de nuevo.</Alert>} /></Rates>;
}
