import { z } from 'zod'
import { MES_REGEX } from '@/shared/domain/mes.js'
import { MAX_PARCELAS } from '../../domain/parcelas.js'

const FORMAS_PAG = ['Pix', 'Dinheiro', 'Cartão Crédito', 'Cartão Débito', 'Boleto'] as const

const AVISO_PARCELAS = `Informe de 1 a ${MAX_PARCELAS} parcelas`
const ParcelasSchema = z.number().int(AVISO_PARCELAS).min(1, AVISO_PARCELAS).max(MAX_PARCELAS, AVISO_PARCELAS).optional()

const CompraItemSchema = z.object({
  produtoId: z.string().guid().nullish().transform((v) => v ?? undefined),
  nome: z.string().min(1),
  qtd: z.number().int().positive(),
  pesoKg: z.number().min(0).optional().nullable().transform((v) => v ?? undefined),
  valorUnitario: z.number().min(0),
})

export const CreateCompraSchema = z.object({
  fornecedor: z.string().min(1),
  dataPedido: z.string().date().optional().transform((v) => v ? new Date(v) : undefined),
  categoria: z.string().min(1).default('Produtos Pets'),
  descricaoSimples: z.string().optional(),
  formaPag: z.enum(FORMAS_PAG).optional(),
  parcelas: ParcelasSchema,
  totalManual: z.number().min(0).optional(),
  obs: z.string().optional(),
  itens: z.array(CompraItemSchema).default([]),
})

export const UpdateCompraSchema = z.object({
  fornecedor: z.string().min(1).optional(),
  dataPedido: z.string().date().optional().transform((v) => v ? new Date(v) : undefined),
  categoria: z.string().min(1).optional(),
  descricaoSimples: z.string().optional(),
  formaPag: z.enum(FORMAS_PAG).optional(),
  parcelas: ParcelasSchema,
  totalManual: z.number().min(0).optional(),
  obs: z.string().optional(),
  itens: z.array(CompraItemSchema).optional(),
})

export const UpdateCompraStatusSchema = z.object({
  acao: z.enum(['confirmar', 'receber', 'cancelar']),
})

export const ListComprasQuerySchema = z.object({
  status: z.enum(['pendente', 'confirmado', 'recebido', 'cancelado']).optional(),
  categoria: z.string().optional(),
  fornecedor: z.string().optional(),
  mes: z.string().regex(MES_REGEX, 'mes deve estar no formato YYYY-MM').optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
})
