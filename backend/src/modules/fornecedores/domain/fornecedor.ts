// specs/fornecedores/spec-v1.md e rules.md

export interface FornecedorDados {
  nome: string
  razaoSocial: string | null
  cnpj: string | null
  contato: string | null
  telefone: string | null
  email: string | null
  site: string | null
  cep: string | null
  endereco: string | null
  bairro: string | null
  cidade: string | null
  uf: string | null
  obs: string | null
  ativo: boolean
}

export interface FornecedorResumo {
  totalComprado: number
  qtdDespesas: number
  ultimaCompra: string | null
  qtdProdutos: number
}

export const UFS = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA',
  'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
] as const

/** CNPJ sem pontuação e em maiúsculas. */
export function limparCnpj(valor: string): string {
  return valor.replace(/[.\-/\s]/g, '').toUpperCase()
}

/**
 * CNPJ numérico ou alfanumérico: 12 letras ou números e 2 dígitos verificadores (módulo 11).
 * Cada caractere vale o código ASCII menos 48, o que mantém o cálculo do CNPJ só de números.
 */
export function cnpjValido(valor: string): boolean {
  const cnpj = limparCnpj(valor)
  if (!/^[A-Z0-9]{12}\d{2}$/.test(cnpj) || /^(.)\1+$/.test(cnpj)) return false
  const digito = (base: string): number => {
    let soma = 0
    let peso = 2
    for (let i = base.length - 1; i >= 0; i--) {
      soma += (base.charCodeAt(i) - 48) * peso
      peso = peso === 9 ? 2 : peso + 1
    }
    const resto = soma % 11
    return resto < 2 ? 0 : 11 - resto
  }
  const base = cnpj.slice(0, 12)
  const primeiro = digito(base)
  return cnpj.endsWith(`${primeiro}${digito(`${base}${primeiro}`)}`)
}

/** Endereço http(s) completo; sem protocolo, assume https. Null quando não é um site válido. */
export function normalizarSite(valor: string): string | null {
  const temProtocolo = /^https?:\/\//i.test(valor)
  if (valor.includes('://') && !temProtocolo) return null
  try {
    const url = new URL(temProtocolo ? valor : `https://${valor}`)
    if (!url.hostname.includes('.') || url.username || url.password) return null
    return url.toString()
  } catch {
    return null
  }
}

function semAcento(texto: string): string {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

/** Busca por nome, razão social, contato ou CNPJ (com ou sem pontuação). */
export function correspondeBusca(
  f: Pick<FornecedorDados, 'nome' | 'razaoSocial' | 'contato' | 'cnpj'>,
  busca: string,
): boolean {
  const termo = semAcento(busca.trim())
  if (!termo) return true
  if ([f.nome, f.razaoSocial, f.contato].some((t) => t && semAcento(t).includes(termo))) return true
  const cnpj = limparCnpj(busca)
  return !!f.cnpj && cnpj !== '' && f.cnpj.includes(cnpj)
}
