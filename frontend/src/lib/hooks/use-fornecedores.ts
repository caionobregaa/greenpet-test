import { useMemo } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFornecedores } from "@/lib/api/fornecedores";
import type { SalvarFornecedorInput, SituacaoFornecedor } from "@/lib/types/fornecedor";

export function useFornecedores(params: { busca?: string; situacao: SituacaoFornecedor }) {
  return useQuery({
    queryKey: ["fornecedores", params],
    queryFn: () => apiFornecedores.list(params),
    placeholderData: keepPreviousData,
  });
}

/** Nomes dos fornecedores ativos, para as listas de Produtos e Estoque (specs/produtos/spec-v12.md). */
export function useNomesFornecedores(): string[] {
  const { data } = useFornecedores({ situacao: "ativos" });
  return useMemo(() => (data ?? []).map((f) => f.nome), [data]);
}

export function useFornecedor(id: string) {
  return useQuery({
    queryKey: ["fornecedores", id],
    queryFn: () => apiFornecedores.get(id),
    enabled: !!id,
  });
}

/** Renomear muda o nome em produtos e despesas, então tudo que mostra fornecedor é recarregado. */
function useInvalidar() {
  const qc = useQueryClient();
  return () => {
    for (const chave of ["fornecedores", "produtos", "estoque", "compras", "dashboard", "bi-avancado"]) {
      qc.invalidateQueries({ queryKey: [chave] });
    }
  };
}

export function useSalvarFornecedor() {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: SalvarFornecedorInput }) =>
      id ? apiFornecedores.update(id, input) : apiFornecedores.create(input),
    onSuccess: invalidar,
  });
}

export function useExcluirFornecedor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiFornecedores.delete(id),
    onSuccess: (_data, id) => {
      // A tela de detalhe ainda está aberta: buscar o excluído de novo daria erro 404.
      qc.invalidateQueries({ queryKey: ["fornecedores"], predicate: (q) => q.queryKey[1] !== id });
    },
  });
}
