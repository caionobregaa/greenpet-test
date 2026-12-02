import { formatDate } from "@/lib/utils/format";
import type { Parcela } from "@/lib/types/compra";

// specs/compras/spec-v4.md. A prévia repete a conta de backend/src/modules/compras/domain/parcelas.ts,
// que é quem grava: ao mudar aqui, mude lá também.

export const CARTAO_CREDITO = "Cartão Crédito";
export const MAX_PARCELAS = 24;

/** A 1ª na data da compra (YYYY-MM-DD) e uma por mês; os centavos que sobram ficam na 1ª. */
export function calcularParcelas(total: number, dataCompra: string, quantidade: number): Parcela[] {
  const [ano, mes, dia] = dataCompra.split("-").map(Number);
  const centavos = Math.round(total * 100);
  const base = Math.floor(centavos / quantidade);
  const primeira = centavos - base * (quantidade - 1);
  return Array.from({ length: quantidade }, (_, i) => {
    const ultimoDia = new Date(Date.UTC(ano, mes + i, 0)).getUTCDate();
    const data = new Date(Date.UTC(ano, mes - 1 + i, Math.min(dia, ultimoDia)));
    return { numero: i + 1, data: data.toISOString().slice(0, 10), valor: (i === 0 ? primeira : base) / 100 };
  });
}

/** Data de negócio, gravada como meia-noite UTC: usa só a parte da data, para o fuso não mudar o dia. */
export function formatDataCompra(data: string | null | undefined): string {
  return formatDate(data?.slice(0, 10));
}

export function descreverPagamento(formaPag: string | null, parcelas: number): string {
  if (!formaPag) return "—";
  return parcelas > 1 ? `${formaPag} em ${parcelas}x` : formaPag;
}

export function avisoExclusao(parcelas: number | undefined): string {
  return (parcelas ?? 1) > 1
    ? `Todas as ${parcelas} parcelas, de todos os meses, serão apagadas. Esta ação não pode ser desfeita.`
    : "Esta ação não pode ser desfeita.";
}
