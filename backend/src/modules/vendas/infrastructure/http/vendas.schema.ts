import { z } from 'zod'

const VendaItemSchema = z.object({
  produtoId: z.string().guid().nullable().optional().transform((v) => v ?? undefined),
  nome: z.string().min(1),
  qtd: z.number().int().positive(),
  valorUnitario: z.number().min(0),
  desconto: z.number().min(0).optional().default(0),
  itemAnimalId: z.string().nullable().optional().transform((v) => v || undefined),
  consumoDiario: z.number().int().min(1).nullable().optional().transform((v) => v ?? undefined),
  recompraData: z.string().date().nullable().optional().transform((v) => v ? new Date(v) : undefined),
  brinde: z.boolean().optional().default(false),
})

export const CreateVendaSchema = z.object({
  clienteId: z.string().guid(),
  animalId: z.string().guid().nullable().optional().transform((v) => v ?? undefined),
  data: z.string().date().optional().transform((v) => v ? new Date(v + 'T12:00:00.000Z') : undefined),
  formaPag: z.enum(['Pix', 'Dinheiro', 'Cartão Crédito', 'Cartão Débito', 'Boleto']),
  taxaCartao: z.number().min(0).max(100).optional().default(0),
  taxaEntrega: z.number().min(0).optional().default(0),
  desconto: z.number().min(0).optional().default(0),
  obs: z.string().optional(),
  itens: z.array(VendaItemSchema).min(1),
  // Pago no ato; sem informar, a venda é paga por inteiro (spec-v6)
  valorRecebido: z.number().min(0).optional(),
})

export const UpdateVendaSchema = z.object({
  animalId: z.string().guid().nullable().optional().transform((v) => v ?? undefined),
  data: z.string().date().optional().transform((v) => v ? new Date(v + 'T12:00:00.000Z') : undefined),
  formaPag: z.enum(['Pix', 'Dinheiro', 'Cartão Crédito', 'Cartão Débito', 'Boleto']).optional(),
  taxaCartao: z.number().min(0).max(100).optional(),
  taxaEntrega: z.number().min(0).optional(),
  desconto: z.number().min(0).optional(),
  obs: z.string().optional(),
  itens: z.array(VendaItemSchema).min(1).optional(),
})

export const RegistrarPagamentoSchema = z.object({
  valor: z.number().positive(),
  data: z.string().date().optional().transform((v) => v ? new Date(v + 'T12:00:00.000Z') : undefined),
  formaPag: z.enum(['Pix', 'Dinheiro', 'Cartão Crédito', 'Cartão Débito', 'Boleto']),
  obs: z.string().optional(),
})

export const ListVendasQuerySchema = z.object({
  clienteId: z.string().guid().optional(),
  animalId: z.string().guid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
})

// specs/vendas/spec-v8.md: custo do produto só neste pedido; null volta ao custo da aba Produtos.
export const DefinirCustoItemSchema = z.object({
  custoUnitario: z.number().min(0, 'O custo não pode ser negativo').nullable(),
})
