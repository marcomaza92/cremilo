import { Alert } from "../../design-system/CRE-71/Content";
import { EditRate } from "../../design-system/CRE-71/RateDialogs";
import Rates from "../../design-system/CRE-71/Rates";

export default function Screen() {
  return <Rates><EditRate alert={<Alert>No se pudo guardar. Revisá tu conexión y probá de nuevo.</Alert>} /></Rates>;
}
