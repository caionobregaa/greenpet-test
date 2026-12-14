import { describe, it, expect, beforeEach, afterAll } from 'vitest'
import Fastify from 'fastify'
import { prismaTest, truncateAll } from '../../helpers/prisma-test-client.js'
import { registerVendasRoutes } from '@/modules/vendas/infrastructure/http/vendas.routes'
import { errorHandler } from '@/shared/infrastructure/http/error-handler'

// specs/estoque/spec-v4.md — baixa segura com vendas simultâneas.

async function buildApp() {
  const app = Fastify()
  app.setErrorHandler(errorHandler)
  registerVendasRoutes(app, prismaTest)
  await app.ready()
  return app
}

const estoqueDe = async (produtoId: string) =>
  (await prismaTest.estoqueItem.aggregate({ where: { produtoId }, _sum: { quantidade: true } }))._sum.quantidade ?? 0

let seq = 0
async function criarProduto(nome: string) {
  seq++
  return prismaTest.produto.create({ data: { nome, sku: `ACE-${String(seq).padStart(4, '0')}`, categoria: 'Acessório', valorVenda: 50 } })
}

describe('Estoque × vendas simultâneas (spec-v4)', () => {
  let clienteId: string
  let app: Awaited<ReturnType<typeof buildApp>>

  beforeEach(async () => {
    await truncateAll()
    clienteId = (await prismaTest.cliente.create({ data: { nome: 'Fernanda', telefone: '92911111111' } })).id
    app = await buildApp()
    return () => app.close()
  })

  afterAll(() => prismaTest.$disconnect())

  function vender(itens: Array<Record<string, unknown>>) {
    return app.inject({ method: 'POST', url: '/api/v1/vendas', payload: { clienteId, formaPag: 'Pix', itens } })
  }

  it('cinco vendas ao mesmo tempo com lote de 8: cada uma tira 1 e o estoque fica em 3', async () => {
    const p = await criarProduto('Pelúcia Macaco')
    await prismaTest.estoqueItem.create({ data: { produtoId: p.id, quantidade: 8 } })
    const item = { produtoId: p.id, nome: 'Pelúcia Macaco', qtd: 1, valorUnitario: 50 }

    const rs = await Promise.all([1, 2, 3, 4, 5].map(() => vender([item])))

    expect(rs.map((r) => r.statusCode)).toEqual([201, 201, 201, 201, 201])
    expect((await prismaTest.vendaItem.findMany()).map((i) => i.qtdBaixada)).toEqual([1, 1, 1, 1, 1])
    expect(await estoqueDe(p.id)).toBe(3)
  })

  it('duas vendas ao mesmo tempo com lote de 1: as duas são registradas, só uma tira e a outra avisa', async () => {
    const p = await criarProduto('Pelúcia Macaco')
    await prismaTest.estoqueItem.create({ data: { produtoId: p.id, quantidade: 1 } })
    const item = { produtoId: p.id, nome: 'Pelúcia Macaco', qtd: 1, valorUnitario: 50 }

    const rs = await Promise.all([vender([item]), vender([item])])

    expect(rs.map((r) => r.statusCode)).toEqual([201, 201])
    expect((await prismaTest.vendaItem.findMany()).map((i) => i.qtdBaixada).sort()).toEqual([0, 1])
    expect(rs.map((r) => r.json().data.avisosEstoque.length).sort()).toEqual([0, 1])
    expect(await estoqueDe(p.id)).toBe(0)
  })

  it('várias vendas com dois produtos em ordens opostas terminam sem travar e com as contas certas', async () => {
    const a = await criarProduto('Guia')
    const b = await criarProduto('Coleira')
    await prismaTest.estoqueItem.createMany({ data: [{ produtoId: a.id, quantidade: 10 }, { produtoId: b.id, quantidade: 10 }] })
    const ia = { produtoId: a.id, nome: 'Guia', qtd: 1, valorUnitario: 50 }
    const ib = { produtoId: b.id, nome: 'Coleira', qtd: 1, valorUnitario: 50 }

    const rs = await Promise.all([vender([ia, ib]), vender([ib, ia]), vender([ia, ib]), vender([ib, ia])])

    expect(rs.map((r) => r.statusCode)).toEqual([201, 201, 201, 201])
    expect(await estoqueDe(a.id)).toBe(6)
    expect(await estoqueDe(b.id)).toBe(6)
  })

  it('editar a mesma venda duas vezes ao mesmo tempo não tira a diferença em dobro', async () => {
    const p = await criarProduto('Pelúcia Macaco')
    await prismaTest.estoqueItem.create({ data: { produtoId: p.id, quantidade: 5 } })
    const venda = (await vender([{ produtoId: p.id, nome: 'Pelúcia Macaco', qtd: 1, valorUnitario: 50 }])).json().data
    const editar = () => app.inject({
      method: 'PATCH',
      url: `/api/v1/vendas/${venda.id}`,
      payload: { itens: [{ produtoId: p.id, nome: 'Pelúcia Macaco', qtd: 2, valorUnitario: 50 }] },
    })

    const rs = await Promise.all([editar(), editar()])

    expect(rs.map((r) => r.statusCode)).toEqual([200, 200])
    expect(await estoqueDe(p.id)).toBe(3)
    expect((await prismaTest.vendaItem.findFirst())!.qtdBaixada).toBe(2)
  })

  it('excluir a mesma venda várias vezes ao mesmo tempo devolve uma única vez', async () => {
    const p = await criarProduto('Pelúcia Macaco')
    await prismaTest.estoqueItem.create({ data: { produtoId: p.id, quantidade: 1 } })
    const venda = (await vender([{ produtoId: p.id, nome: 'Pelúcia Macaco', qtd: 1, valorUnitario: 50 }])).json().data
    expect(await estoqueDe(p.id)).toBe(0)

    const rs = await Promise.all([1, 2, 3].map(() => app.inject({ method: 'DELETE', url: `/api/v1/vendas/${venda.id}` })))

    expect(rs.map((r) => r.statusCode).sort()).toEqual([204, 404, 404])
    expect(await estoqueDe(p.id)).toBe(1)
  })
})
