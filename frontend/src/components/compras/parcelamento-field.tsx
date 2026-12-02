"use client";

import { Label } from "@/components/ui/label";
import { formatBRL } from "@/lib/utils/format";
import { rotuloMes } from "@/lib/utils/mes";
import { calcularParcelas, CARTAO_CREDITO, MAX_PARCELAS } from "@/lib/utils/parcelas";

interface ParcelamentoFieldProps {
  id: string;
  formaPag: string | undefined;
  parcelas: number;
  onChange: (parcelas: number) => void;
  total: number;
  /** Data da compra (YYYY-MM-DD). */
  data: string | undefined;
}

/** Parcelas do cartão de crédito, com a prévia de cada mês (specs/compras/spec-v4.md). */
export function ParcelamentoField({ id, formaPag, parcelas, onChange, total, data }: ParcelamentoFieldProps) {
  if (formaPag !== CARTAO_CREDITO) return null;

  const valorInformado = Math.round(total * 100) >= parcelas;
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>Parcelas</Label>
      <select
        id={id}
        value={parcelas}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
      >
        {Array.from({ length: MAX_PARCELAS }, (_, i) => i + 1).map((n) => (
          <option key={n} value={n}>{n}x</option>
        ))}
      </select>
      {parcelas > 1 && (valorInformado && data ? (
        <ol aria-label="Prévia das parcelas" className="grid gap-x-6 gap-y-1 rounded-lg border border-border bg-muted/30 p-3 text-sm sm:grid-cols-2">
          {calcularParcelas(total, data, parcelas).map((p) => (
            <li key={p.numero} className="flex justify-between gap-3">
              <span className="text-muted-foreground">{p.numero}ª · {rotuloMes(p.data.slice(0, 7))}</span>
              <span className="font-mono font-semibold">{formatBRL(p.valor)}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-xs text-muted-foreground">Informe a data e o valor da despesa para ver as parcelas de cada mês.</p>
      ))}
    </div>
  );
}
