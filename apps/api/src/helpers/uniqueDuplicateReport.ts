import sequelize from "../config/db";

/**
 * Read-only preflight for the global unique indexes added in this rollout.
 * Raw SQL is used deliberately: importing `models/models.ts` would start
 * `sequelize.sync({ alter: true })`, which must not run until duplicates have
 * been resolved by hand.
 */
const TARGETS = [
  { tabela: "Atributos", campo: "nome" },
  { tabela: "Categorias", campo: "nome" },
  { tabela: "Fabricantes", campo: "nome" },
  { tabela: "Grupos", campo: "nome" },
  { tabela: "Usuarios", campo: "usuario" },
] as const;

type DuplicateRow = {
  id: number;
  valor: string;
  deletedAt: string | null;
};

export async function findUniqueDuplicates() {
  const report: Array<{
    tabela: string;
    campo: string;
    valor: string;
    linhas: DuplicateRow[];
  }> = [];

  for (const { tabela, campo } of TARGETS) {
    // Identifiers come from the constant above, never from user input.
    // Group with the column's own collation: a case/accent-insensitive
    // MySQL collation treats "Teste" and "teste" as the same unique key even
    // though a JS Map comparison would not.
    const [rows] = await sequelize.query(
      `SELECT d.valor AS valorGrupo, t.id AS id, t.\`${campo}\` AS valor, t.deletedAt
       FROM (
         SELECT \`${campo}\` AS valor FROM \`${tabela}\`
         GROUP BY \`${campo}\` HAVING COUNT(*) > 1
       ) d
       JOIN \`${tabela}\` t ON t.\`${campo}\` = d.valor
       ORDER BY d.valor, t.id`,
    );

    const groups = new Map<string, DuplicateRow[]>();
    for (const raw of rows as Array<Record<string, unknown>>) {
      const valorGrupo = String(raw.valorGrupo);
      const group = groups.get(valorGrupo) ?? [];
      group.push({
        id: Number(raw.id),
        valor: String(raw.valor),
        deletedAt: raw.deletedAt ? new Date(raw.deletedAt as string).toISOString() : null,
      });
      groups.set(valorGrupo, group);
    }

    for (const [valor, linhas] of groups) {
      if (linhas.length > 1) {
        report.push({ tabela, campo, valor, linhas });
      }
    }
  }

  return report;
}

async function main() {
  try {
    const duplicates = await findUniqueDuplicates();
    if (duplicates.length === 0) {
      console.log("OK: nenhum valor duplicado nas cinco tabelas.");
      return;
    }

    console.error(
      "DUPLICADOS encontrados. Renomeie ou mescle manualmente antes de adicionar os índices únicos:",
    );
    for (const entry of duplicates) {
      console.error(
        `${entry.tabela}.${entry.campo} = ${JSON.stringify(entry.valor)}`,
      );
      for (const row of entry.linhas) {
        console.error(
          `  id=${row.id} valor=${JSON.stringify(row.valor)} deletedAt=${row.deletedAt ?? "null (ativo)"}`,
        );
      }
    }
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
}

if (process.argv[1]?.endsWith("uniqueDuplicateReport.ts")) {
  void main();
}
