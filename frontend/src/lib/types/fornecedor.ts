// specs/fornecedores/spec-v1.md

export interface FornecedorCampos {
  nome: string;
  razaoSocial: string | null;
  cnpj: string | null;
  contato: string | null;
  telefone: string | null;
  email: string | null;
  site: string | null;
  cep: string | null;
  endereco: string | null;
  bairro: string | null;
  cidade: string | null;
  uf: string | null;
  obs: string | null;
}

export interface Fornecedor extends FornecedorCampos {
  id: string;
  ativo: boolean;
  /** Distribuidora oficial: o nome não muda e o cadastro não é excluído. */
  oficial: boolean;
  resumo: {
    totalComprado: number;
    qtdDespesas: number;
    ultimaCompra: string | null;
    qtdProdutos: number;
  };
}

export interface FornecedorDetalhe extends Fornecedor {
  produtos: Array<{ id: string; nome: string; sku: string; categoria: string }>;
  despesas: Array<{ id: string; dataPedido: string; status: string; total: number }>;
}

export type SituacaoFornecedor = "ativos" | "inativos" | "todos";

export type SalvarFornecedorInput = Partial<FornecedorCampos> & { ativo?: boolean };
