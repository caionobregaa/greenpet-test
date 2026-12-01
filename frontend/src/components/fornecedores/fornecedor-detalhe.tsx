"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, Pencil, Trash2 } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { StatusPill } from "@/components/shared/status-pill";
import { FornecedorDialog } from "./fornecedor-dialog";
import { useExcluirFornecedor, useFornecedor, useSalvarFornecedor } from "@/lib/hooks/use-fornecedores";
import { formatBRL, formatDate } from "@/lib/utils/format";
import { erroDaApi, formatCep, formatCnpj, formatTelefoneFornecedor } from "@/lib/utils/fornecedores";
import type { FornecedorDetalhe } from "@/lib/types/fornecedor";

function enderecoCompleto(f: FornecedorDetalhe): string | null {
  const cidade = [f.cidade, f.uf].filter(Boolean).join("/");
  return [f.endereco, f.bairro, cidade, f.cep && `CEP ${formatCep(f.cep)}`].filter(Boolean).join(", ") || null;
}

function Cartao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="bg-card rounded-xl border border-border p-4 shadow-sm">
      <h2 className="font-semibold mb-3">{titulo}</h2>
      {children}
    </section>
  );
}

/** Dados, resumo, produtos e últimas despesas do fornecedor (specs/fornecedores/spec-v1.md). */
export function FornecedorDetalheView({ id }: { id: string }) {
  const router = useRouter();
  const { data: f, isLoading } = useFornecedor(id);
  const salvar = useSalvarFornecedor();
  const excluir = useExcluirFornecedor();
  const [editando, setEditando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  /** Motivo de não poder excluir, mostrado junto com a opção de inativar. */
  const [bloqueio, setBloqueio] = useState<string | null>(null);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (!f) {
    return (
      <div>
        <EmptyState message="Fornecedor não encontrado" description="Ele pode ter sido excluído, ou houve uma falha de conexão." />
        <div className="text-center">
          <Link href="/fornecedores" className={buttonVariants({ variant: "outline" })}>Voltar para Fornecedores</Link>
        </div>
      </div>
    );
  }

  async function mudarSituacao(ativo: boolean) {
    try {
      await salvar.mutateAsync({ id, input: { ativo } });
      toast.success(ativo ? "Fornecedor reativado!" : "Fornecedor inativado.");
    } catch (err) {
      toast.error("Erro ao mudar a situação", { description: erroDaApi(err).message });
    } finally {
      setBloqueio(null);
    }
  }

  async function confirmarExclusao() {
    try {
      await excluir.mutateAsync(id);
      toast.success("Fornecedor excluído.");
      router.push("/fornecedores");
    } catch (err) {
      const { code, message } = erroDaApi(err);
      const temVinculo = code === "FORNECEDOR_EM_USO" || code === "FORNECEDOR_OFICIAL";
      if (temVinculo && message && f?.ativo) setBloqueio(message);
      else toast.error("Não foi possível excluir o fornecedor", { description: message });
    } finally {
      setConfirmando(false);
    }
  }

  const dados: Array<[string, ReactNode]> = [
    ["Razão social", f.razaoSocial],
    ["CNPJ", f.cnpj && formatCnpj(f.cnpj)],
    ["Contato ou vendedor", f.contato],
    ["Telefone / WhatsApp", f.telefone && formatTelefoneFornecedor(f.telefone)],
    ["E-mail", f.email],
    ["Site", f.site && (
      <a href={f.site} target="_blank" rel="noopener noreferrer" className="text-primary underline">{f.site}</a>
    )],
    ["Endereço", enderecoCompleto(f)],
    ["Observações", f.obs],
  ];
  const resumo: Array<[string, string]> = [
    ["Total comprado", formatBRL(f.resumo.totalComprado)],
    ["Despesas", String(f.resumo.qtdDespesas)],
    ["Última compra", formatDate(f.resumo.ultimaCompra)],
    ["Produtos", String(f.resumo.qtdProdutos)],
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/fornecedores" aria-label="Voltar para Fornecedores" className={buttonVariants({ variant: "ghost", size: "sm" })}>
          <ArrowLeft className="w-4 h-4" />
        </Link>
        <h1 className="text-xl font-bold [overflow-wrap:anywhere]">{f.nome}</h1>
        <StatusPill status={f.ativo ? "ativo" : "inativo"} />
        <div className="flex flex-wrap gap-2 sm:ml-auto">
          <Button variant="outline" size="sm" onClick={() => setEditando(true)}>
            <Pencil className="w-3.5 h-3.5 mr-1.5" /> Editar
          </Button>
          <Button variant="outline" size="sm" disabled={salvar.isPending} onClick={() => mudarSituacao(!f.ativo)}>
            {f.ativo ? "Inativar" : "Reativar"}
          </Button>
          <Button variant="outline" size="sm" className="text-destructive" onClick={() => setConfirmando(true)}>
            <Trash2 className="w-3.5 h-3.5 mr-1.5" /> Excluir
          </Button>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {resumo.map(([rotulo, valor]) => (
          <div key={rotulo} className="bg-card rounded-xl border border-border p-4 shadow-sm">
            <dt className="text-xs text-muted-foreground">{rotulo}</dt>
            <dd className="mt-1 font-semibold">{valor}</dd>
          </div>
        ))}
      </dl>

      <Cartao titulo="Dados do fornecedor">
        {!f.cnpj && (
          <button
            type="button"
            onClick={() => setEditando(true)}
            className="mb-3 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800"
          >
            Completar dados
          </button>
        )}
        <dl className="grid gap-3 sm:grid-cols-2">
          {dados.map(([rotulo, valor]) => (
            <div key={rotulo}>
              <dt className="text-xs text-muted-foreground">{rotulo}</dt>
              <dd className="text-sm whitespace-pre-line [overflow-wrap:anywhere]">{valor || "—"}</dd>
            </div>
          ))}
        </dl>
      </Cartao>

      <div className="grid gap-4 lg:grid-cols-2">
        <Cartao titulo="Últimas despesas">
          {f.despesas.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhuma despesa com este fornecedor.</p>
          ) : (
            <ul className="divide-y divide-border">
              {f.despesas.map((d) => (
                <li key={d.id}>
                  <Link href={`/compras/${d.id}`} className="flex items-center justify-between gap-3 py-2 text-sm hover:underline">
                    {/* Gravada como meia-noite UTC: só a parte da data, para o fuso não mudar o dia. */}
                    <span>{formatDate(d.dataPedido.slice(0, 10))}</span>
                    <StatusPill status={d.status} />
                    <span className="font-mono">{formatBRL(d.total)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Cartao>

        <Cartao titulo="Produtos vinculados">
          {f.produtos.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum produto deste fornecedor.</p>
          ) : (
            <ul className="max-h-96 divide-y divide-border overflow-y-auto">
              {f.produtos.map((p) => (
                <li key={p.id} className="py-2 text-sm">
                  <p className="break-words">{p.nome}</p>
                  <p className="text-xs text-muted-foreground">{p.sku} · {p.categoria}</p>
                </li>
              ))}
            </ul>
          )}
        </Cartao>
      </div>

      <FornecedorDialog open={editando} onOpenChange={setEditando} fornecedor={f} />
      <ConfirmDialog
        open={confirmando}
        onOpenChange={setConfirmando}
        title={`Excluir ${f.nome}?`}
        description="O cadastro é apagado e não dá para desfazer. Fornecedor com produto ou despesa não pode ser excluído."
        onConfirm={confirmarExclusao}
        loading={excluir.isPending}
      />
      <ConfirmDialog
        open={!!bloqueio}
        onOpenChange={(o) => { if (!o) setBloqueio(null); }}
        title="Não é possível excluir"
        description={`${bloqueio ?? ""} Inativo, ele sai das buscas, e o histórico continua.`}
        confirmLabel="Inativar"
        onConfirm={() => mudarSituacao(false)}
        loading={salvar.isPending}
      />
    </div>
  );
}
