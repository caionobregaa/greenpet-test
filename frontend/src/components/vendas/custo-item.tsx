"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import { toast } from "sonner";
import { isAxiosError } from "axios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDefinirCustoItem } from "@/lib/hooks/use-vendas";
import { formatBRL } from "@/lib/utils/format";
import type { VendaItem } from "@/lib/types/venda";

/** "12,50" ou "12.50" → 12.5; vazio ou inválido → null. */
export function lerCusto(texto: string): number | null {
  const limpo = texto.trim().replace(/\s|R\$/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".");
  if (limpo === "") return null;
  const n = Number(limpo);
  return Number.isFinite(n) ? n : null;
}

/**
 * Custo do item usado no lucro desta venda (specs/vendas/spec-v8.md): o custo só neste pedido,
 * se houver, senão o da aba Produtos. O lápis abre a edição; o custo do produto não muda.
 */
export function CustoItem({ vendaId, item }: { vendaId: string; item: VendaItem }) {
  const definir = useDefinirCustoItem();
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState<string | null>(null);

  const proprio = item.custoUnitario ?? null;
  const padrao = item.custoProduto ?? null;
  const usado = proprio ?? padrao;

  function abrir() {
    setTexto(usado !== null ? usado.toFixed(2).replace(".", ",") : "");
    setErro(null);
    setEditando(true);
  }

  async function gravar(custoUnitario: number | null) {
    try {
      await definir.mutateAsync({ id: vendaId, itemId: item.id, custoUnitario });
      setEditando(false);
      toast.success(custoUnitario === null ? "Custo do produto restaurado neste pedido" : "Custo deste pedido atualizado");
    } catch (err) {
      const msg = isAxiosError(err) ? err.response?.data?.error?.message : undefined;
      setErro(msg ?? "Não foi possível salvar o custo.");
    }
  }

  function salvar(e: React.FormEvent) {
    e.preventDefault();
    const valor = lerCusto(texto);
    if (valor === null || valor < 0) {
      setErro("Informe um custo válido, maior ou igual a zero.");
      return;
    }
    gravar(valor);
  }

  if (editando) {
    return (
      <form onSubmit={salvar} className="flex flex-col items-end gap-1.5" aria-label={`Custo neste pedido — ${item.nome}`}>
        <Input
          autoFocus
          inputMode="decimal"
          aria-label={`Custo neste pedido de ${item.nome}`}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="R$ 0,00"
          className="h-8 w-28 text-right font-mono text-sm"
        />
        {erro && <p role="alert" className="text-[11px] text-destructive text-right">{erro}</p>}
        <div className="flex flex-wrap justify-end gap-1">
          <Button type="submit" size="sm" className="h-7 px-2 text-xs" disabled={definir.isPending}>Salvar</Button>
          <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setEditando(false)}>Cancelar</Button>
          {proprio !== null && (
            <Button type="button" size="sm" variant="outline" className="h-7 px-2 text-xs" disabled={definir.isPending} onClick={() => gravar(null)}>
              Usar custo do produto
            </Button>
          )}
        </div>
      </form>
    );
  }

  return (
    <div className="flex items-center justify-end gap-1">
      <div className="text-right leading-tight">
        <span className="font-mono text-sm text-muted-foreground">{usado !== null ? formatBRL(usado) : "—"}</span>
        {proprio !== null && (
          <>
            <span className="block whitespace-nowrap text-[10px] text-primary font-semibold">neste pedido</span>
            {padrao !== null && <s className="block whitespace-nowrap text-[10px] text-muted-foreground">{formatBRL(padrao)}</s>}
          </>
        )}
      </div>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-7 w-7 p-0 text-muted-foreground"
        title="Alterar o custo só neste pedido"
        aria-label={`Alterar custo de ${item.nome} neste pedido`}
        onClick={abrir}
      >
        <Pencil className="w-3.5 h-3.5" />
      </Button>
    </div>
  );
}
