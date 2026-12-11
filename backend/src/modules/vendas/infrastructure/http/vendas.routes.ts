import type { FastifyInstance } from 'fastify'
import type { PrismaClient } from '@prisma/client'
import { PrismaVendaRepository } from '../repositories/prisma-venda.repository.js'
import { PrismaClienteRepository } from '@/modules/clientes/infrastructure/repositories/prisma-cliente.repository.js'
import { CreateVendaUseCase } from '../../application/use-cases/create-venda.use-case.js'
import { GetVendaUseCase } from '../../application/use-cases/get-venda.use-case.js'
import { ListVendasUseCase } from '../../application/use-cases/list-vendas.use-case.js'
import { DeleteVendaUseCase } from '../../application/use-cases/delete-venda.use-case.js'
import { UpdateVendaUseCase } from '../../application/use-cases/update-venda.use-case.js'
import { RegistrarPagamentoVendaUseCase } from '../../application/use-cases/registrar-pagamento-venda.use-case.js'
import { RemoverPagamentoVendaUseCase } from '../../application/use-cases/remover-pagamento-venda.use-case.js'
import { DefinirCustoItemUseCase } from '../../application/use-cases/definir-custo-item.use-case.js'
import { CreateVendaSchema, UpdateVendaSchema, ListVendasQuerySchema, RegistrarPagamentoSchema, DefinirCustoItemSchema } from './vendas.schema.js'
import { ValidationError } from '@/shared/errors/validation.error.js'
import { avisosEstoqueDaVenda } from '@/modules/estoque/infrastructure/movimentacao-estoque.js'
import type { Venda } from '../../domain/entities/venda.entity.js'

function toResponse(v: Venda, extra?: { clienteNome?: string | null; animalNome?: string | null; lucroEstimado?: number }) {
  return {
    id: v.id,
    numero: v.numero,
    clienteId: v.clienteId,
    animalId: v.animalId,
    data: v.data,
    formaPag: v.formaPag,
    taxaCartao: v.taxaCartao,
    taxaEntrega: v.taxaEntrega,
    desconto: v.desconto,
    total: v.total,
    obs: v.obs,
    itens: v.itens,
    valorRecebido: v.valorRecebido,
    valorPago: v.valorPago,
    valorEmAberto: v.valorEmAberto,
    pagamentos: v.pagamentos,
    cliente: extra?.clienteNome ? { nome: extra.clienteNome } : undefined,
    animal: extra?.animalNome ? { nome: extra.animalNome } : undefined,
    lucroEstimado: extra?.lucroEstimado,
    // Mesmo valor com o nome antigo, para o frontend anterior continuar mostrando o lucro (spec-v10)
    lucroBruto: extra?.lucroEstimado,
    createdAt: v.createdAt,
  }
}

export function registerVendasRoutes(app: FastifyInstance, prisma: PrismaClient): void {
  const vendaRepo = new PrismaVendaRepository(prisma)
  const clienteRepo = new PrismaClienteRepository(prisma)
  const createUC = new CreateVendaUseCase(vendaRepo, clienteRepo)
  const getUC = new GetVendaUseCase(vendaRepo)
  const listUC = new ListVendasUseCase(vendaRepo)
  const deleteUC = new DeleteVendaUseCase(vendaRepo)
  const updateUC = new UpdateVendaUseCase(vendaRepo)
  const registrarPagamentoUC = new RegistrarPagamentoVendaUseCase(vendaRepo)
  const removerPagamentoUC = new RemoverPagamentoVendaUseCase(vendaRepo)
  const definirCustoUC = new DefinirCustoItemUseCase(vendaRepo)

  async function nomes(id: string) {
    const row = await prisma.venda.findUnique({
      where: { id },
      select: { cliente: { select: { nome: true } }, animal: { select: { nome: true } } },
    })
    return { clienteNome: row?.cliente?.nome, animalNome: row?.animal?.nome }
  }

  // Vendas com valor em aberto, da mais antiga para a mais nova (spec-v6)
  app.get('/api/v1/vendas/em-aberto', async (_req, rep) => {
    const rows = await prisma.$queryRaw<Array<{
      vendaId: string
      vendaNumero: number
      vendaData: Date
      clienteId: string
      clienteNome: string
      clienteTelefone: string
      total: string
      valorPago: string
    }>>`
      SELECT
        v.id AS "vendaId",
        v.numero AS "vendaNumero",
        v.data AS "vendaData",
        c.id AS "clienteId",
        c.nome AS "clienteNome",
        c.telefone AS "clienteTelefone",
        v.total::text AS "total",
        (v."valorRecebido" + COALESCE((SELECT SUM(p.valor) FROM venda_pagamentos p WHERE p."vendaId" = v.id), 0))::text AS "valorPago"
      FROM vendas v
      JOIN clientes c ON c.id = v."clienteId"
      WHERE v."valorRecebido" IS NOT NULL
        AND v.total - v."valorRecebido" - COALESCE((SELECT SUM(p.valor) FROM venda_pagamentos p WHERE p."vendaId" = v.id), 0) > 0
      ORDER BY v.data ASC, v.numero ASC
    `
    const data = rows.map((r) => {
      const total = Number(r.total)
      const valorPago = Number(r.valorPago)
      return { ...r, total, valorPago, valorEmAberto: Math.round((total - valorPago) * 100) / 100 }
    })
    const totalEmAberto = Math.round(data.reduce((s, r) => s + r.valorEmAberto, 0) * 100) / 100
    rep.send({ data, meta: { totalEmAberto } })
  })

  app.post('/api/v1/vendas/:id/pagamentos', async (req, rep) => {
    const { id } = req.params as { id: string }
    const body = RegistrarPagamentoSchema.safeParse(req.body)
    if (!body.success) throw new ValidationError('VALIDATION_ERROR', body.error.issues[0].message)
    const venda = await registrarPagamentoUC.execute({ vendaId: id, ...body.data })
    rep.status(201).send({ data: toResponse(venda, await nomes(id)) })
  })

  app.delete('/api/v1/vendas/:id/pagamentos/:pagamentoId', async (req, rep) => {
    const { id, pagamentoId } = req.params as { id: string; pagamentoId: string }
    const venda = await removerPagamentoUC.execute({ vendaId: id, pagamentoId })
    rep.send({ data: toResponse(venda, await nomes(id)) })
  })

  app.get('/api/v1/vendas/sem-custo', async (_req, rep) => {
    const noventa = new Date()
    noventa.setDate(noventa.getDate() - 90)

    const rows = await prisma.$queryRaw<Array<{
      vendaId: string
      vendaNumero: number
      vendaData: Date
      produtoId: string
      produtoNome: string
    }>>`
      SELECT DISTINCT
        v.id            AS "vendaId",
        v.numero        AS "vendaNumero",
        v.data          AS "vendaData",
        p.id            AS "produtoId",
        p.nome          AS "produtoNome"
      FROM venda_itens vi
      JOIN vendas v ON v.id = vi."vendaId"
      JOIN produtos p ON p.id = vi."produtoId"
      WHERE v.data >= ${noventa}
        AND vi."produtoId" IS NOT NULL
        AND vi.brinde = false
        AND vi."custoUnitario" IS NULL
        AND (p."valorCusto" IS NULL OR CAST(p."valorCusto" AS DOUBLE PRECISION) = 0)
      ORDER BY v.data DESC
      LIMIT 100
    `

    const vendaMap = new Map<string, { vendaId: string; vendaNumero: number; vendaData: Date; produtos: Array<{ produtoId: string; produtoNome: string }> }>()
    for (const row of rows) {
      if (!vendaMap.has(row.vendaId)) {
        vendaMap.set(row.vendaId, { vendaId: row.vendaId, vendaNumero: row.vendaNumero, vendaData: row.vendaData, produtos: [] })
      }
      const entry = vendaMap.get(row.vendaId)!
      if (!entry.produtos.find((p) => p.produtoId === row.produtoId)) {
        entry.produtos.push({ produtoId: row.produtoId, produtoNome: row.produtoNome })
      }
    }

    rep.send({ data: Array.from(vendaMap.values()) })
  })

  app.get('/api/v1/vendas', async (req, rep) => {
    const q = ListVendasQuerySchema.safeParse(req.query)
    if (!q.success) throw new ValidationError('VALIDATION_ERROR', q.error.issues[0].message)
    const result = await listUC.execute(q.data)

    const ids = result.vendas.map((v) => v.id)
    const rows = await prisma.venda.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        cliente: { select: { nome: true } },
        animal: { select: { nome: true } },
      },
    })
    const extraMap = new Map(rows.map((r) => [r.id, { clienteNome: r.cliente?.nome, animalNome: r.animal?.nome }]))
    const custos = await custosDasVendas(result.vendas)

    rep.send({
      data: result.vendas.map((v) => toResponse(v, { ...extraMap.get(v.id), lucroEstimado: custos.get(v.id)!.lucroEstimado })),
      meta: { page: q.data.page, limit: q.data.limit, total: result.total },
    })
  })

  app.post('/api/v1/vendas', async (req, rep) => {
    const body = CreateVendaSchema.safeParse(req.body)
    if (!body.success) throw new ValidationError('VALIDATION_ERROR', body.error.issues[0].message)
    const venda = await createUC.execute(body.data)
    // Itens vendidos com estoque insuficiente (specs/estoque/spec-v2.md)
    const avisosEstoque = await avisosEstoqueDaVenda(prisma, venda.id)
    rep.status(201).send({ data: { ...toResponse(venda), avisosEstoque } })
  })

  /**
   * Custo de cada item (o deste pedido, se houver; senão o da aba Produtos, specs/vendas/spec-v8.md)
   * e lucro estimado = líquido estimado (total − taxa do cartão) − custo dos produtos (spec-v9).
   * Uma consulta só para todas as vendas, usada no detalhe e no histórico (spec-v10).
   */
  async function custosDasVendas(vendas: Venda[]) {
    const produtoIds = [...new Set(vendas.flatMap((v) => v.itens.flatMap((i) => (i.produtoId ? [i.produtoId] : []))))]
    const produtos = produtoIds.length
      ? await prisma.produto.findMany({ where: { id: { in: produtoIds } }, select: { id: true, valorCusto: true } })
      : []
    const custoDoProduto = new Map(produtos.map((p) => [p.id, p.valorCusto == null ? null : Number(p.valorCusto)]))
    return new Map(vendas.map((venda) => {
      const itens = venda.itens.map((i) => ({
        ...i,
        custoUnitario: i.custoUnitario ?? null,
        custoProduto: i.produtoId ? (custoDoProduto.get(i.produtoId) ?? null) : null,
      }))
      const custoTotal = itens.reduce((s, i) => s + i.qtd * (i.custoUnitario ?? i.custoProduto ?? 0), 0)
      const taxaCartao = venda.total * (venda.taxaCartao / 100)
      const lucroEstimado = Math.round((venda.total - taxaCartao - custoTotal) * 100) / 100
      return [venda.id, { itens, lucroEstimado }] as const
    }))
  }

  async function detalhe(venda: Venda) {
    const [nomesVenda, custos] = await Promise.all([nomes(venda.id), custosDasVendas([venda])])
    const { itens, lucroEstimado } = custos.get(venda.id)!
    return { ...toResponse(venda, { ...nomesVenda, lucroEstimado }), itens }
  }

  app.get('/api/v1/vendas/:id', async (req, rep) => {
    const { id } = req.params as { id: string }
    rep.send({ data: await detalhe(await getUC.execute({ id })) })
  })

  app.patch('/api/v1/vendas/:id/itens/:itemId/custo', async (req, rep) => {
    const { id, itemId } = req.params as { id: string; itemId: string }
    const body = DefinirCustoItemSchema.safeParse(req.body)
    if (!body.success) throw new ValidationError('VALIDATION_ERROR', body.error.issues[0].message)
    const venda = await definirCustoUC.execute({ vendaId: id, itemId, custoUnitario: body.data.custoUnitario })
    rep.send({ data: await detalhe(venda) })
  })

  app.patch('/api/v1/vendas/:id', async (req, rep) => {
    const { id } = req.params as { id: string }
    const body = UpdateVendaSchema.safeParse(req.body)
    if (!body.success) throw new ValidationError('VALIDATION_ERROR', body.error.issues[0].message)
    const venda = await updateUC.execute({ id, ...body.data })
    const row = await prisma.venda.findUnique({
      where: { id },
      select: { cliente: { select: { nome: true } }, animal: { select: { nome: true } } },
    })
    const avisosEstoque = await avisosEstoqueDaVenda(prisma, id)
    rep.send({ data: { ...toResponse(venda, { clienteNome: row?.cliente?.nome, animalNome: row?.animal?.nome }), avisosEstoque } })
  })

  app.delete('/api/v1/vendas/:id', async (req, rep) => {
    const { id } = req.params as { id: string }
    await deleteUC.execute({ id })
    rep.status(204).send()
  })
}
