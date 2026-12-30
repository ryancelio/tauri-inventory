import { RouteObject } from "react-router";
import {
  createGrupoAction,
  updateGrupo,
  deleteGrupoAction,
  restoreGrupoAction,
} from "../../../Actions/GruposActions";

const GruposMutationRoute: RouteObject[] = [
  {
    path: "grupos",
    action: async ({ request }) => {
      try {
        const method = request.method;
        const formData = await request.formData();
        let response = { response: "Resposta desconhecida" };
        switch (method) {
          case "POST":
            response = await createGrupoAction(formData);
            break;
          case "PUT":
            response = await updateGrupo(formData);
            break;
          case "DELETE":
            response = await deleteGrupoAction(formData);
            break;
          case "PATCH":
            response = await restoreGrupoAction(formData);
            break;
        }
        return { ok: true, response: response.response };
      } catch (e: any) {
        return {
          ok: false,
          response: e?.message?.response ?? "Erro desconhecido",
          code: e?.message?.code,
          conflito: e?.message?.conflito,
        };
      }
    },
  },
];

export default GruposMutationRoute;
