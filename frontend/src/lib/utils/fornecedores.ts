import type { Fornecedor } from "@/lib/types/fornecedor";

/** CNPJ numérico ou alfanumérico, formatado enquanto digita: 12.ABC.345/01DE-35. */
export function formatCnpj(valor: string): string {
  const c = valor.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 14);
  return [c.slice(0, 2), c.slice(2, 5) && `.${c.slice(2, 5)}`, c.slice(5, 8) && `.${c.slice(5, 8)}`,
    c.slice(8, 12) && `/${c.slice(8, 12)}`, c.slice(12) && `-${c.slice(12)}`].join("");
}

export function formatCep(valor: string): string {
  const d = valor.replace(/\D/g, "").slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

/** Celular (11 dígitos) ou fixo (10), comum em distribuidoras. */
export function formatTelefoneFornecedor(valor: string): string {
  const d = valor.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d;
  const corte = d.length === 11 ? 7 : 6;
  const numero = d.length > corte ? `${d.slice(2, corte)}-${d.slice(corte)}` : d.slice(2);
  return `(${d.slice(0, 2)}) ${numero}`;
}

function semAcento(texto: string): string {
  return texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** Busca da despesa: nome, razão social ou CNPJ (specs/compras/spec-v3.md). */
export function filtrarFornecedores(fornecedores: Fornecedor[], busca: string): Fornecedor[] {
  const termo = semAcento(busca.trim());
  if (!termo) return fornecedores;
  const cnpj = busca.toUpperCase().replace(/[.\-/\s]/g, "");
  return fornecedores.filter(
    (f) =>
      semAcento(f.nome).includes(termo) ||
      (!!f.razaoSocial && semAcento(f.razaoSocial).includes(termo)) ||
      (!!f.cnpj && cnpj !== "" && f.cnpj.includes(cnpj)),
  );
}

/** Código e mensagem do erro devolvido pela API. */
export function erroDaApi(err: unknown): { code?: string; message?: string } {
  return (err as { response?: { data?: { error?: { code?: string; message?: string } } } })?.response?.data?.error ?? {};
}
