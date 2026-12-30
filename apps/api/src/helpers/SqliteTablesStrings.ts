const createMercadoria = `
    CREATE TABLE Mercadorias (
    id INTEGER PRIMARY KEY,
    key INTEGER NOT NULL,
    descricao TEXT NOT NULL,
    precoCusto REAL NOT NULL DEFAULT 0.00,
    precoVenda REAL NOT NULL DEFAULT 0.00,
    observacoes TEXT,
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL,
    fabricanteId INTEGER,
    categoriaId INTEGER,
    deletedAt TEXT
);`;
const insertMercadoriaStatment =
  "INSERT INTO Mercadorias (id, key,descricao, precoCusto,precoVenda,observacoes,fabricanteId,categoriaId,createdAt,updatedAt,deletedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";

const createMercadoriaKey = `
  CREATE TABLE MercadoriaKeys (
  key INTEGER PRIMARY KEY
  );
  `;
const insertMercadoriaKeyStatement =
  "INSERT INTO MercadoriaKeys (key) VALUES (?);";

const createAtributos = `CREATE TABLE Atributos (
    id INTEGER PRIMARY KEY,
    tipo TEXT NOT NULL,
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL,
    nome TEXT NOT NULL UNIQUE,
    deletedAt TEXT
);`;

const insertAtributosStatement =
  "INSERT INTO Atributos (id,nome,tipo,createdAt,updatedAt,deletedAt) VALUES (?,?,?,?,?,?)";

const createMercadoriaAtributos = `CREATE TABLE MercadoriaAtributos (
    valor TEXT NOT NULL,
    mercadoriaId INTEGER NOT NULL,
    atributoId INTEGER NOT NULL,

    PRIMARY KEY (mercadoriaId, atributoId)
);`;

const insertMercadoriaAtributos = `
INSERT INTO MercadoriaAtributos (valor,mercadoriaId,atributoId) VALUES (?,?,?)`;

const createCategoria = `CREATE TABLE Categorias (
  id INTEGER NOT NULL PRIMARY KEY,
  nome TEXT NOT NULL UNIQUE,
  grupoId INTEGER DEFAULT NULL,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL,
  deletedAt TEXT DEFAULT NULL
);`;
const insertCategoriaStatement =
  "INSERT INTO Categorias (id,nome,grupoId,createdAt,updatedAt,deletedAt) VALUES (?,?,?,?,?,?)";

const createFabricantes = `CREATE TABLE Fabricantes (
  id INTEGER NOT NULL PRIMARY KEY,
  nome TEXT NOT NULL UNIQUE,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL,
  deletedAt TEXT DEFAULT NULL
);`;

const insertFabricantesStatement =
  "INSERT INTO Fabricantes (id,nome,createdAt,updatedAt,deletedAt) VALUES (?,?,?,?,?)";

const createGrupos = `CREATE TABLE Grupos (
  id INTEGER NOT NULL PRIMARY KEY,
  nome TEXT NOT NULL UNIQUE,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL,
  deletedAt TEXT DEFAULT NULL
);`;

const insertGruposStatement =
  "INSERT INTO Grupos (id,nome,createdAt,updatedAt,deletedAt) VALUES (?,?,?,?,?)";

const createMercPhotos = `CREATE TABLE MercadoriaPhotos (
  id INTEGER NOT NULL PRIMARY KEY,
  url TEXT NOT NULL,
  mercadoriaId INTEGER DEFAULT NULL,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL,
  deletedAt TEXT DEFAULT NULL
);`;
const insertMercPhotosStatement =
  "INSERT INTO MercadoriaPhotos (id,url,mercadoriaId,createdAt,updatedAt,deletedAt) VALUES (?,?,?,?,?,?)";

const createLojas = `CREATE TABLE Lojas (
  id INTEGER NOT NULL PRIMARY KEY,
  nome TEXT NOT NULL,
  CNPJ TEXT NOT NULL,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL,
  deletedAt TEXT DEFAULT NULL
);`;

const insertLojasStatement =
  "INSERT INTO Lojas (id,nome,CNPJ,createdAt,updatedAt,deletedAt) VALUES (?,?,?,?,?,?)";

// `Estoques` é a única fonte de verdade do estoque: substitui as colunas
// `estoque02/03/04` de `Mercadorias`. Uma linha por (mercadoria, loja).
const createEstoques = `CREATE TABLE Estoques (
  id INTEGER NOT NULL PRIMARY KEY,
  mercadoriaId INTEGER NOT NULL,
  lojaId INTEGER NOT NULL,
  estoque INTEGER NOT NULL DEFAULT 0,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL,
  deletedAt TEXT DEFAULT NULL
);
CREATE INDEX idx_Estoques_mercadoriaId ON Estoques (mercadoriaId);
CREATE INDEX idx_Estoques_lojaId ON Estoques (lojaId);`;

const insertEstoquesStatement =
  "INSERT INTO Estoques (id,mercadoriaId,lojaId,estoque,createdAt,updatedAt,deletedAt) VALUES (?,?,?,?,?,?,?)";

// `lojaId` substitui a antiga coluna `local TEXT`, que era uma string hardcoded
// ("02"/"03"/"04"). Espelha `UsuarioModel.lojaId` + `@BelongsTo(() => LojasModel)`
// em `apps/api/src/models/Usuario.ts`. `ativo` espelha `UsuarioModel.ativo`
// (o filtro da API chamava `active`, que não existe no model).
const createUsuarios = `CREATE TABLE Usuarios (
  id INTEGER NOT NULL PRIMARY KEY,
  nome TEXT NOT NULL,
  funcao TEXT NOT NULL,
  usuario TEXT NOT NULL UNIQUE,
  senhaHash TEXT NOT NULL,
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL,
  lojaId INTEGER NOT NULL,
  ativo INTEGER NOT NULL DEFAULT 1,
  deletedAt TEXT DEFAULT NULL
);
CREATE INDEX idx_Usuarios_lojaId ON Usuarios (lojaId);`;

const insertUsuariosStatement =
  "INSERT INTO Usuarios (id,nome,funcao,usuario,senhaHash,createdAt,updatedAt,lojaId,ativo,deletedAt) VALUES (?,?,?,?,?,?,?,?,?,?)";

const createAuditLogs = `
  CREATE TABLE AuditLogs (
  id INTEGER NOT NULL PRIMARY KEY,
  alvoTipo TEXT NOT NULL,
  alvoId INTEGER DEFAULT NULL,
  acao TEXT NOT NULL,
  nivel TEXT NOT NULL,
  dados TEXT DEFAULT NULL,
  data TEXT NOT NULL,
  ip TEXT DEFAULT NULL,
  usuarioId INTEGER DEFAULT NULL
);`
const insertAuditLogsStatement = "INSERT INTO AuditLogs (id,alvoTipo,alvoId,acao,nivel,dados,data,ip,usuarioId) VALUES (?,?,?,?,?,?,?,?,?)";

const sqliteCreateTable = {
  mercadoria: { create: createMercadoria, insert: insertMercadoriaStatment },
  mercadoriaKey: {
    create: createMercadoriaKey,
    insert: insertMercadoriaKeyStatement,
  },
  atributos: { create: createAtributos, insert: insertAtributosStatement },
  mercadoriaAtributos: {
    create: createMercadoriaAtributos,
    insert: insertMercadoriaAtributos,
  },
  categoria: { create: createCategoria, insert: insertCategoriaStatement },
  fabricante: { create: createFabricantes, insert: insertFabricantesStatement },
  grupos: { create: createGrupos, insert: insertGruposStatement },
  // mercPhotos: { create: createMercPhotos, insert: insertMercPhotosStatement },
  lojas: { create: createLojas, insert: insertLojasStatement },
  estoques: { create: createEstoques, insert: insertEstoquesStatement },
  auditLogs: { create: createAuditLogs, insert: insertAuditLogsStatement },
  usuarios: { create: createUsuarios, insert: insertUsuariosStatement },
};

export default sqliteCreateTable;
