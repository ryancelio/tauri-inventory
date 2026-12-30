export interface IFabricante {
  id: number;
  nome: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
}

export interface FabricanteDB {
  id: number;
  nome: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string;
}

