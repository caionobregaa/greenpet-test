// União das grafias repetidas de distribuidoras (specs/produtos/spec-v5.md). A mesma regra
// está em backend/src/shared/domain/distribuidoras.ts: ao mudar aqui, mude lá também.
// A lista de fornecedores vem do cadastro (specs/produtos/spec-v12.md).

const ALIASES: Record<string, string> = {
  prime: "PRIME",
  zoocenter: "ZOOCENTER",
  market: "MARKET",
  marketprime: "MARKET",
  petz: "PETZ",
  amazon: "AMAZON",
  basso: "BASSO PANCOTTE",
  bassopancotte: "BASSO PANCOTTE",
  bassopacotte: "BASSO PANCOTTE",
  bassoepancotte: "BASSO PANCOTTE",
  agrominas: "AGROMINAS",
  latidus: "LATIDUS",
  centralpec: "CENTRAL PEC",
};

function chave(nome: string): string {
  return nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

/** Nome oficial da distribuidora; nome fora das variações conhecidas volta como veio. */
export function normalizarDistribuidora(nome: string): string {
  const k = chave(nome);
  if (k.includes("dunort")) return "DUNORTE";
  return ALIASES[k] ?? nome;
}

/** Dois nomes são o mesmo fornecedor quando têm a mesma chave (specs/fornecedores/rules.md). */
export function chaveFornecedor(nome: string): string {
  return chave(normalizarDistribuidora(nome));
}
