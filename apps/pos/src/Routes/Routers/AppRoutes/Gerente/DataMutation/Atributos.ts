import { RouteObject } from "react-router";
import {
  createAtributoAction,
  deleteAtributoAction,
  alterarAtributoAction,
  restoreAtributoAction,
} from "../../../Actions/AtributosActions";

const AtributosMutationRoute: RouteObject[] = [
  {
    path: "atributos",
    action: async ({ request }) => {
      try {
        const method = request.method;
        const formData = await request.formData();
        let response = { response: "Resposta desconhecida" };
        switch (method) {
          case "POST":
            response = await createAtributoAction(formData);
            break;
          case "DELETE":
            response = await deleteAtributoAction(formData);
            break;
          case "PUT":
            response = await alterarAtributoAction(formData);
            break;
          case "PATCH":
            response = await restoreAtributoAction(formData);
            break;
        }
        return { ok: true, response: response?.response };
      } catch (e: any) {
        console.error(e);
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

export default AtributosMutationRoute;
