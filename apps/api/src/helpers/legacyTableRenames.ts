import type { Sequelize } from "sequelize-typescript";

/**
 * Legacy -> canonical table names.
 *
 * The API creates/updates its schema with `sequelize.sync({ alter: true })`,
 * which does NOT rename existing tables: it would create empty new ones and
 * leave all data behind. Run this before `sync` so existing installations keep
 * their rows (and therefore their ids, which audit logs and mercadorias use).
 */
const LEGACY_TABLE_RENAMES: ReadonlyArray<readonly [string, string]> = [
  ["atributos", "Atributos"],
  ["categoria", "Categorias"],
  ["fabricantes", "Fabricantes"],
  ["grupos", "Grupos"],
  ["mercadoriaPhotos", "MercadoriaPhotos"],
  ["Mercadoria_Atributos", "MercadoriaAtributos"],
  ["mercadorias", "Mercadorias"],
  ["AuditLog", "AuditLogs"],
  ["lojas", "Lojas"],
  ["Estoque", "Estoques"],
  ["estoques", "Estoques"],
  ["usuarios", "Usuarios"],
];

export async function renameLegacyTables(sequelize: Sequelize): Promise<void> {
  const queryInterface = sequelize.getQueryInterface();
  const existing = await queryInterface.showAllTables();
  const collisions: string[] = [];

  for (const [legacyName, canonicalName] of LEGACY_TABLE_RENAMES) {
    const legacyExact = existing.find((table) => table === legacyName);
    const canonicalExact = existing.find((table) => table === canonicalName);

    // Both names really exist as different tables: never guess which one is
    // authoritative. Fail loudly so the operator can merge them by hand.
    if (canonicalExact && legacyExact && canonicalExact !== legacyExact) {
      collisions.push(`${legacyName} / ${canonicalName}`);
      continue;
    }

    if (canonicalExact) continue;

    if (legacyExact) {
      await queryInterface.renameTable(legacyExact, canonicalName);
      console.log(`[tables] ${legacyExact} -> ${canonicalName}`);

      const renamedIndex = existing.indexOf(legacyExact);
      if (renamedIndex >= 0) existing[renamedIndex] = canonicalName;
      continue;
    }

    // MySQL with lower_case_table_names=1 stores `Usuarios` as `usuarios`, so
    // showAllTables() can only return the folded name. In that case the table
    // is already canonical for this server; do not try to rename it again.
    if (existing.some((table) => table.toLowerCase() === canonicalName.toLowerCase())) {
      continue;
    }
  }

  if (collisions.length > 0) {
    throw new Error(
      `Não foi possível padronizar os nomes das tabelas. Resolva manualmente: ${collisions.join(", ")}`,
    );
  }
}
