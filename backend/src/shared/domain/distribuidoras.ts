// Lista oficial de distribuidoras e união das grafias repetidas (specs/produtos/spec-v5.md).
// A mesma regra está em frontend/src/lib/utils/distribuidoras.ts e na migração
// 20261030120000_unificar_distribuidoras: ao mudar aqui, mude lá também (e crie uma migração nova).

const ALIASES: Record<string, string> = {
  prime: 'PRIME',
  zoocenter: 'ZOOCENTER',
  market: 'MARKET',
  marketprime: 'MARKET',
  petz: 'PETZ',
  amazon: 'AMAZON',
  basso: 'BASSO PANCOTTE',
  bassopancotte: 'BASSO PANCOTTE',
  bassopacotte: 'BASSO PANCOTTE',
  bassoepancotte: 'BASSO PANCOTTE',
  agrominas: 'AGROMINAS',
  latidus: 'LATIDUS',
  centralpec: 'CENTRAL PEC',
}

function chave(nome: string): string {
  return nome
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
}

/** Nome oficial da distribuidora; nome fora das variações conhecidas volta como veio. */
export function normalizarDistribuidora(nome: string): string {
  const k = chave(nome)
  if (k.includes('dunort')) return 'DUNORTE'
  return ALIASES[k] ?? nome
}

const OFICIAIS = new Set([...Object.values(ALIASES), 'DUNORTE'])

/** As 10 distribuidoras oficiais não podem ser renomeadas nem excluídas (specs/fornecedores/rules.md). */
export function ehDistribuidoraOficial(nome: string): boolean {
  return OFICIAIS.has(normalizarDistribuidora(nome))
}

/**
 * Dois nomes são o mesmo fornecedor quando têm a mesma chave. Vazia = nome sem letra nem número.
 * A migração 20261201120000_add_fornecedores repete esta regra em SQL.
 */
export function chaveFornecedor(nome: string): string {
  return chave(normalizarDistribuidora(nome))
}

/** Nome vazio e "Produtos Pets" (gravado em despesa sem fornecedor) não são fornecedores. */
export function nomeDeFornecedorValido(nome: string): boolean {
  const k = chaveFornecedor(nome)
  return k !== '' && k !== 'produtospets'
}
