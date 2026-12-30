import { LoaderFunction, LoaderFunctionArgs, redirect } from "react-router";
import { getFabricantes } from "../../../api/apiHelper";
import { userContext } from "../../../context/contexts";
import { getIsOfflineModeActive } from "../../../backend/backendHelper";
import { FabricantePageComponent } from "./FabricantePageComponent";

export async function loader({ context }: LoaderFunctionArgs){
  const [fabricantes, todosFabricantes] = await Promise.all([
    getFabricantes(),
    getFabricantes(true),
  ]);
  const deletedFabricantes = todosFabricantes.filter((fab) =>
    Boolean(fab.deletedAt),
  );
  const isOfflineMode = await getIsOfflineModeActive();
  const usuario = context.get(userContext);
  if (!usuario) {
    return redirect("unauthorized")
  }
  return { fabricantes, deletedFabricantes, usuario, isOfflineMode };
};

export const Component = FabricantePageComponent;
