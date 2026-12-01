import { api } from "./client";
import type { ApiResponse } from "@/lib/types/api";
import type { Fornecedor, FornecedorDetalhe, SalvarFornecedorInput, SituacaoFornecedor } from "@/lib/types/fornecedor";

export const apiFornecedores = {
  list: async (params: { busca?: string; situacao: SituacaoFornecedor }): Promise<Fornecedor[]> => {
    const { data } = await api.get<ApiResponse<Fornecedor[]>>("/fornecedores", { params });
    return data.data;
  },

  get: async (id: string): Promise<FornecedorDetalhe> => {
    const { data } = await api.get<ApiResponse<FornecedorDetalhe>>(`/fornecedores/${id}`);
    return data.data;
  },

  create: async (input: SalvarFornecedorInput): Promise<FornecedorDetalhe> => {
    const { data } = await api.post<ApiResponse<FornecedorDetalhe>>("/fornecedores", input);
    return data.data;
  },

  update: async (id: string, input: SalvarFornecedorInput): Promise<FornecedorDetalhe> => {
    const { data } = await api.put<ApiResponse<FornecedorDetalhe>>(`/fornecedores/${id}`, input);
    return data.data;
  },

  delete: async (id: string): Promise<void> => {
    await api.delete(`/fornecedores/${id}`);
  },
};
