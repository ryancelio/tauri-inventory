import type { Sequelize } from "sequelize-typescript";

/**
 * `ativo` foi substituído por `deletedAt` como única fonte de verdade para
 * inatividade de usuários. Antes de `sequelize.sync({ alter: true })` remover a
 * coluna antiga, todo `ativo = 0` sem `deletedAt` recebe a data de hoje, para
 * que o usuário continue bloqueado no login e apareça na listagem de inativos.
 *
 * Roda antes do sync porque, depois dele, a coluna `ativo` não existe mais.
 */
export async function migrateUsuarioAtivoToDeletedAt(
  sequelize: Sequelize,
): Promise<void> {
  const queryInterface = sequelize.getQueryInterface();
  const tables = await queryInterface.showAllTables();
  const usuariosTable = tables.find(
    (table) => table.toLowerCase() === "usuarios",
  );
  if (!usuariosTable) return;

  const columns = await queryInterface.describeTable(usuariosTable);
  if (!columns.ativo) return;

  const [result] = await sequelize.query(
    `UPDATE \`${usuariosTable}\` SET \`deletedAt\` = NOW()
     WHERE \`ativo\` = 0 AND \`deletedAt\` IS NULL`,
  );

  const afetados =
    typeof result === "object" && result !== null && "affectedRows" in result
      ? (result as { affectedRows?: number }).affectedRows ?? 0
      : 0;

  if (afetados > 0) {
    console.log(
      `[migration] ${afetados} usuário(s) inativo(s) migrados para deletedAt (hoje).`,
    );
  }
}
