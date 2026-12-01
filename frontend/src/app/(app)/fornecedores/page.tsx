"use client";

import { useState } from "react";
import Link from "next/link";
import { Eye, Pencil, Plus } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { SearchInput } from "@/components/shared/search-input";
import { StatusPill } from "@/components/shared/status-pill";
import { FornecedorDialog } from "@/components/fornecedores/fornecedor-dialog";
import { useFornecedores } from "@/lib/hooks/use-fornecedores";
import { formatBRL, formatDate } from "@/lib/utils/format";
import { formatCnpj, formatTelefoneFornecedor } from "@/lib/utils/fornecedores";
import { cn } from "@/lib/utils/cn";
import type { Fornecedor, SituacaoFornecedor } from "@/lib/types/fornecedor";

const SITUACOES: Array<{ valor: SituacaoFornecedor; label: string }> = [
  { valor: "ativos", label: "Ativos" },
  { valor: "inativos", label: "Inativos" },
  { valor: "todos", label: "Todos" },
];

const TH = "px-4 py-3 text-left font-semibold text-muted-foreground text-xs uppercase tracking-wide";

// specs/fornecedores/spec-v1.md
export default function FornecedoresPage() {
  const [busca, setBusca] = useState("");
  const [situacao, setSituacao] = useState<SituacaoFornecedor>("ativos");
  const [dialogAberto, setDialogAberto] = useState(false);
  const [editando, setEditando] = useState<Fornecedor | undefined>();
  const { data, isLoading, isError } = useFornecedores({ busca: busca || undefined, situacao });

  function abrirDialog(fornecedor?: Fornecedor) {
    setEditando(fornecedor);
    setDialogAberto(true);
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-xl font-bold">Fornecedores</h1>
          <p className="text-sm text-muted-foreground">Locais onde a loja compra</p>
        </div>
        <Button onClick={() => abrirDialog()}>
          <Plus className="w-4 h-4 mr-2" />
          Novo fornecedor
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-4">
        <SearchInput
          value={busca}
          onChange={setBusca}
          placeholder="Nome, razão social, CNPJ ou contato..."
          className="w-full sm:max-w-sm"
        />
        <div role="group" aria-label="Situação" className="flex gap-1">
          {SITUACOES.map((s) => (
            <Button
              key={s.valor}
              size="sm"
              variant={situacao === s.valor ? "default" : "outline"}
              aria-pressed={situacao === s.valor}
              onClick={() => setSituacao(s.valor)}
            >
              {s.label}
            </Button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}</div>
      ) : isError ? (
        <EmptyState message="Erro ao carregar fornecedores" description="Verifique a conexão com o servidor." />
      ) : !data?.length ? (
        <EmptyState message="Nenhum fornecedor encontrado" description="Ajuste a busca ou cadastre um novo fornecedor." />
      ) : (
        <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/50">
                <th className={TH}>Fornecedor</th>
                <th className={cn(TH, "hidden lg:table-cell")}>Contato</th>
                <th className={cn(TH, "hidden md:table-cell")}>Última compra</th>
                <th className={cn(TH, "hidden sm:table-cell text-right")}>Total comprado</th>
                <th className={cn(TH, "hidden lg:table-cell text-right")}>Produtos</th>
                <th className={TH}><span className="sr-only">Ações</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.map((f) => (
                <tr key={f.id}>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/fornecedores/${f.id}`} className="font-medium hover:underline [overflow-wrap:anywhere]">
                        {f.nome}
                      </Link>
                      {!f.ativo && <StatusPill status="inativo" />}
                    </div>
                    {f.cnpj ? (
                      <p className="text-xs text-muted-foreground">{formatCnpj(f.cnpj)}</p>
                    ) : (
                      <button
                        type="button"
                        onClick={() => abrirDialog(f)}
                        aria-label={`Completar dados de ${f.nome}`}
                        className="mt-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800"
                      >
                        Completar dados
                      </button>
                    )}
                    {f.telefone && <p className="text-xs text-muted-foreground lg:hidden">{formatTelefoneFornecedor(f.telefone)}</p>}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground hidden lg:table-cell">
                    <p className="[overflow-wrap:anywhere]">{f.contato ?? (f.telefone ? "" : "—")}</p>
                    {f.telefone && <p className="text-xs">{formatTelefoneFornecedor(f.telefone)}</p>}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground hidden md:table-cell">{formatDate(f.resumo.ultimaCompra)}</td>
                  <td className="px-4 py-3 text-right font-mono hidden sm:table-cell">{formatBRL(f.resumo.totalComprado)}</td>
                  <td className="px-4 py-3 text-right hidden lg:table-cell">{f.resumo.qtdProdutos}</td>
                  <td className="px-2 py-3">
                    <div className="flex justify-end gap-1">
                      <Link
                        href={`/fornecedores/${f.id}`}
                        aria-label={`Ver ${f.nome}`}
                        className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "h-8 w-8 p-0")}
                      >
                        <Eye className="w-4 h-4" />
                      </Link>
                      <Button variant="ghost" size="sm" className="h-8 w-8 p-0" aria-label={`Editar ${f.nome}`} onClick={() => abrirDialog(f)}>
                        <Pencil className="w-4 h-4" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <FornecedorDialog open={dialogAberto} onOpenChange={setDialogAberto} fornecedor={editando} />
    </div>
  );
}
