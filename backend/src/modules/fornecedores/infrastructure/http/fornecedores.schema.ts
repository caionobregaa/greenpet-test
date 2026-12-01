import { z } from 'zod'
import { nomeDeFornecedorValido } from '@/shared/domain/distribuidoras.js'
import { cnpjValido, limparCnpj, normalizarSite, UFS } from '../../domain/fornecedor.js'

/** Campo opcional: não enviado não muda; vazio ou null apaga. */
function opcional(max: number, tratar: (valor: string, ctx: z.RefinementCtx) => string = (v) => v) {
  return z
    .string()
    .trim()
    .max(max, `Use no máximo ${max} caracteres`)
    .nullish()
    .transform((valor, ctx) => {
      if (valor === undefined) return undefined
      return valor === null || valor === '' ? null : tratar(valor, ctx)
    })
}

function recusar(ctx: z.RefinementCtx, message: string): never {
  ctx.addIssue({ code: 'custom', message })
  return z.NEVER
}

/** Só dígitos; qualquer caractere fora da pontuação usual invalida o campo. */
function digitos(pontuacao: RegExp, formato: RegExp, message: string) {
  return (valor: string, ctx: z.RefinementCtx) => {
    const limpo = valor.replace(pontuacao, '')
    return formato.test(limpo) ? limpo : recusar(ctx, message)
  }
}

const campos = {
  nome: z
    .string({ error: 'Informe o nome do fornecedor' })
    .trim()
    .min(1, 'Informe o nome do fornecedor')
    .max(120, 'Use no máximo 120 caracteres')
    .refine(nomeDeFornecedorValido, 'Informe um nome com letras ou números, diferente de "Produtos Pets"'),
  razaoSocial: opcional(200),
  cnpj: opcional(30, (v, ctx) => (cnpjValido(v) ? limparCnpj(v) : recusar(ctx, 'CNPJ inválido'))),
  contato: opcional(120),
  telefone: opcional(30, digitos(/[\s().-]/g, /^\d{10,11}$/, 'Telefone inválido: informe o DDD e o número')),
  email: opcional(200, (v, ctx) => (z.string().email().safeParse(v).success ? v : recusar(ctx, 'E-mail inválido'))),
  site: opcional(300, (v, ctx) => normalizarSite(v) ?? recusar(ctx, 'Site inválido')),
  cep: opcional(15, digitos(/[\s.-]/g, /^\d{8}$/, 'CEP inválido: informe os 8 números')),
  endereco: opcional(200),
  bairro: opcional(120),
  cidade: opcional(120),
  uf: opcional(2, (v, ctx) => {
    const uf = v.toUpperCase()
    return (UFS as readonly string[]).includes(uf) ? uf : recusar(ctx, 'UF inválida')
  }),
  obs: opcional(2000),
  ativo: z.boolean().optional(),
}

export const CreateFornecedorSchema = z.object(campos)
export const UpdateFornecedorSchema = z.object({ ...campos, nome: campos.nome.optional() })
export const ListFornecedoresQuerySchema = z.object({
  busca: z.string().max(200).optional(),
  situacao: z.enum(['ativos', 'inativos', 'todos']).default('ativos'),
})
