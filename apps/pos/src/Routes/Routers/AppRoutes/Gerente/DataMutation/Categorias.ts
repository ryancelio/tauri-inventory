import { RouteObject } from "react-router";
import {
  criarCategoriaAction,
  deleteCategoriaAction,
  alterarCategoriaAction,
  restoreCategoriaAction,
} from "../../../Actions/CategoriasActions";

const CategoriasMutationRoute: RouteObject[] = [
  {
    path: "categorias",
    action: async ({ request }) => {
      try {
        const method = request.method;
        const formData = await request.formData();
        let response = { response: "Resposta desconhecida" };
        switch (method) {
          case "POST":
            response = await criarCategoriaAction(formData);
            break;
          case "DELETE":
            response = await deleteCategoriaAction(formData);
            break;
          case "PUT":
            response = await alterarCategoriaAction(formData);
            break;
          case "PATCH":
            response = await restoreCategoriaAction(formData);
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

export default CategoriasMutationRoute;
