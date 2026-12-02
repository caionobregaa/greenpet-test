export type CompraStatus = "pendente" | "confirmado" | "recebido" | "cancelado";
export type CompraAcao = "confirmar" | "receber" | "cancelar";

export interface CompraItem {
  id: string;
  produtoId: string | null;
  nome: string;
  qtd: number;
  pesoKg: number | null;
  valorUnitario: number;
  total: number;
}

/** Data em YYYY-MM-DD (specs/compras/spec-v4.md). */
export interface Parcela {
  numero: number;
  data: string;
  valor: number;
}

export interface Compra {
  id: string;
  dataPedido: string | null;
  dataRecebimento: string | null;
  fornecedor: string;
  categoria: string;
  descricaoSimples: string | null;
  formaPag: string | null;
  parcelas: number;
  listaParcelas: Parcela[];
  /** Na listagem por mês, a parcela daquele mês; `total` continua sendo o da despesa inteira. */
  parcela?: Parcela;
  status: CompraStatus;
  total: number;
  obs: string | null;
  createdAt: string;
  updatedAt: string;
  itens: CompraItem[];
}

/** Meta da listagem (no mês, conta e soma parcelas): `totalValor` soma o filtro inteiro (sem canceladas), não só a página. */
export interface ComprasMeta {
  page: number;
  limit: number;
  total: number;
  totalValor: number;
}

// Categorias padrão do sistema
export const CATEGORIAS_DESPESA_PADRAO = ["Produtos Pets", "Contas Pessoais", "Marketing"];
