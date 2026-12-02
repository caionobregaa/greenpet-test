import type { Prisma, PrismaClient } from '@prisma/client'
import type { ICompraRepository } from '../../domain/repositories/compra.repository.interface.js'
import { Compra, type CompraStatus } from '../../domain/entities/compra.entity.js'
import { intervaloDoMes } from '@/shared/domain/mes.js'
import { garantirFornecedor } from '@/modules/fornecedores/infrastructure/vinculo-fornecedor.js'

export class PrismaCompraRepository implements ICompraRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findById(id: string): Promise<Compra | null> {
    const row = await this.prisma.compra.findUnique({ where: { id }, include: { itens: true } })
    return row ? this.toDomain(row) : null
  }

  async findMany(params: { status?: string; categoria?: string; fornecedor?: string; mes?: string; page: number; limit: number }) {
    const where = {
      ...(params.status ? { status: params.status } : {}),
      ...(params.categoria ? { categoria: params.categoria } : {}),
      ...(params.fornecedor ? { fornecedor: { contains: params.fornecedor, mode: 'insensitive' as const } } : {}),
    }
    // Soma do filtro inteiro (não só da página); cancelados ficam fora, como no dashboard.
    const whereTotalValor = { ...where, AND: [{ status: { not: 'cancelado' } }] }
    const pagina = { skip: (params.page - 1) * params.limit, take: params.limit }

    if (params.mes) {
      // No mês, cada linha é uma parcela (specs/compras/spec-v4.md).
      const { inicio, fim } = intervaloDoMes(params.mes)
      const data = { gte: inicio, lt: fim }
      const [rows, total, soma] = await this.prisma.$transaction([
        this.prisma.compraParcela.findMany({
          where: { data, compra: where },
          include: { compra: { include: { itens: true } } },
          ...pagina,
          orderBy: [{ data: 'desc' }, { compra: { createdAt: 'desc' } }, { id: 'asc' }],
        }),
        this.prisma.compraParcela.count({ where: { data, compra: where } }),
        this.prisma.compraParcela.aggregate({ where: { data, compra: whereTotalValor }, _sum: { valor: true } }),
      ])
      const compras = rows.map((r) => ({
        compra: this.toDomain(r.compra),
        parcela: { numero: r.numero, data: r.data, valor: Number(r.valor) },
      }))
      return { compras, total, totalValor: Number(soma._sum.valor ?? 0) }
    }

    const [rows, total, soma] = await this.prisma.$transaction([
      this.prisma.compra.findMany({
        where,
        include: { itens: true },
        ...pagina,
        orderBy: [{ dataPedido: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }],
      }),
      this.prisma.compra.count({ where }),
      this.prisma.compra.aggregate({ where: whereTotalValor, _sum: { total: true } }),
    ])
    return { compras: rows.map((r) => ({ compra: this.toDomain(r) })), total, totalValor: Number(soma._sum.total ?? 0) }
  }

  async save(compra: Compra): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      // Nas outras categorias o campo é "Fonte / Referência", não um fornecedor.
      if (compra.categoria === 'Produtos Pets') {
        compra.vincularFornecedor(await garantirFornecedor(tx, compra.fornecedor))
      }
      await this.gravar(tx, compra)
    })
  }

  async saveStatus(compra: Compra): Promise<void> {
    await this.prisma.compra.update({
      where: { id: compra.id },
      data: { status: compra.status, dataRecebimento: compra.dataRecebimento ?? null },
    })
  }

  private async gravar(tx: Prisma.TransactionClient, compra: Compra): Promise<void> {
    const itens = compra.itens.map((i) => ({
      id: i.id,
      produtoId: i.produtoId ?? null,
      nome: i.nome,
      qtd: i.qtd,
      pesoKg: i.pesoKg ?? null,
      valorUnitario: i.valorUnitario,
      total: i.total,
    }))
    const listaParcelas = compra.listaParcelas
    const existing = await tx.compra.findUnique({ where: { id: compra.id } })
    if (existing) {
      await tx.compra.update({
        where: { id: compra.id },
        data: {
          fornecedor: compra.fornecedor,
          categoria: compra.categoria,
          descricaoSimples: compra.descricaoSimples ?? null,
          formaPag: compra.formaPag ?? null,
          status: compra.status,
          obs: compra.obs ?? null,
          total: compra.total,
          dataPedido: compra.dataPedido,
          dataRecebimento: compra.dataRecebimento ?? null,
          parcelas: compra.parcelas,
          // Itens, total e parcelas são gravados juntos, para a soma sempre bater.
          itens: { deleteMany: {}, create: itens },
          listaParcelas: { deleteMany: {}, create: listaParcelas },
        },
      })
    } else {
      await tx.compra.create({
        data: {
          id: compra.id,
          fornecedor: compra.fornecedor,
          dataPedido: compra.dataPedido,
          dataRecebimento: compra.dataRecebimento ?? null,
          categoria: compra.categoria,
          descricaoSimples: compra.descricaoSimples ?? null,
          formaPag: compra.formaPag ?? null,
          status: compra.status,
          total: compra.total,
          obs: compra.obs ?? null,
          parcelas: compra.parcelas,
          itens: { create: itens },
          listaParcelas: { create: listaParcelas },
        },
      })
    }
  }

  async delete(id: string): Promise<void> {
    await this.prisma.compra.delete({ where: { id } })
  }

  private toDomain(row: {
    id: string
    fornecedor: string
    dataPedido: Date
    dataRecebimento: Date | null
    categoria: string
    descricaoSimples: string | null
    formaPag?: string | null
    parcelas: number
    status: string
    total: unknown
    obs: string | null
    itens: Array<{
      id: string
      produtoId: string | null
      nome: string
      qtd: number
      pesoKg?: unknown
      valorUnitario: unknown
      total: unknown
    }>
  }): Compra {
    return Compra.create({
      id: row.id,
      fornecedor: row.fornecedor,
      dataPedido: row.dataPedido,
      dataRecebimento: row.dataRecebimento ?? undefined,
      categoria: row.categoria,
      descricaoSimples: row.descricaoSimples ?? undefined,
      formaPag: row.formaPag ?? undefined,
      parcelas: row.parcelas,
      status: row.status as CompraStatus,
      obs: row.obs ?? undefined,
      // Despesas sem itens (aluguel, luz...) só têm o total gravado; com itens, a entidade recalcula.
      totalManual: Number(row.total),
      itens: row.itens.map((i) => ({
        id: i.id,
        produtoId: i.produtoId ?? undefined,
        nome: i.nome,
        qtd: i.qtd,
        pesoKg: i.pesoKg != null ? Number(i.pesoKg) : undefined,
        valorUnitario: Number(i.valorUnitario),
      })),
    })
  }
}
