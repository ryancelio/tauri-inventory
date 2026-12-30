import { RouteObject } from "react-router";
import {
  createFabricanteAction,
  deletarFabricanteAction,
  alterarFabricanteAction,
  deleteReasignFabricante,
  restoreFabricanteAction,
} from "../../../Actions/FabricantesActions";

const FabricanteMutationRoute: RouteObject[] = [
  {
    path: "fabricantes",
    action: async ({ request }) => {
      try {
        const method = request.method;
        const formData = await request.formData();
        let response: any = { response: "Resposta desconhecida" };
        switch (method) {
          case "POST":
            response = await createFabricanteAction(formData);
            break;
          case "DELETE":
            response = await deletarFabricanteAction(formData);
            break;
          case "PUT":
            response = await alterarFabricanteAction(formData);
            break;
          case "PATCH":
            response = await restoreFabricanteAction(formData);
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
    children: [
      {
        path: "reassign",
        action: async ({ request }) => {
          try {
            const res = await deleteReasignFabricante(await request.formData());
            return { ok: true, response: res.response };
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
    ],
  },
];

export default FabricanteMutationRoute;
