// import MercadoriaModel from "./Mercadoria";
// import FabricanteModel from "./Fabricante";
// import GrupoModel from "./Grupo";
// import CategoriaModel from "./Categoria";
// import MercadoriaPhotoModel from "./MercadoriaPhotos";
// import UsuarioModel from "./Usuario";
// import sequelize from "../config/db";
// import AtributoModel from "./Atributo";
// import MercadoriaAtributosModel from "./MercadoriaAtributos";

import sequelize from "../config/db";
import { renameLegacyTables } from "../helpers/legacyTableRenames";
import { migrateUsuarioAtivoToDeletedAt } from "../helpers/migrateUsuarioAtivo";
import AtributoModel from "./Atributo";
import AuditLog from "./AuditLogs";
import CategoriaModel from "./Categoria";
import FabricanteModel from "./Fabricante";
import GrupoModel from "./Grupo";
import KeyPhotosModel from "./KeyPhotos";
import MercadoriaModel from "./Mercadoria";
import Caracteristicas from "./MercadoriaAtributos";
import { MercadoriaKey } from "./MercadoriaKeys";
import MercadoriaPhotosModel from "./MercadoriaPhotos";
import UsuarioModel from "./Usuario";
import LojasModel from "./Lojas";
import EstoqueModel from "./Estoque";

sequelize.addModels([
  GrupoModel,
  CategoriaModel,
  FabricanteModel,
  MercadoriaModel,
  MercadoriaPhotosModel,
  AtributoModel,
  Caracteristicas,
  UsuarioModel,
  MercadoriaKey,
  KeyPhotosModel,
  AuditLog,
  LojasModel,
  EstoqueModel
]);

void (async () => {
  try {
    await renameLegacyTables(sequelize);
    await migrateUsuarioAtivoToDeletedAt(sequelize);
    await sequelize.sync({ alter: true });
    console.log("Modelos sincronizados com sucesso.");
  } catch (e) {
    console.error("Falha ao sincronizar modelos:", e);
    // Nunca continue com um schema parcialmente renomeado: isso deixaria
    // dados órfãos nas tabelas antigas.
    throw e;
  }
})();

export {
  MercadoriaModel as Mercadoria,
  FabricanteModel as Fabricante,
  CategoriaModel as Categoria,
  GrupoModel as Grupo,
  MercadoriaPhotosModel as MercadoriaPhoto,
  UsuarioModel as Usuario,
  AtributoModel as Atributo,
  KeyPhotosModel as KeyPhoto,
};
