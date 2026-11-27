import { describe, it, expect, beforeEach, afterAll } from 'vitest'
import Fastify from 'fastify'
import { prismaTest, truncateAll } from '../../helpers/prisma-test-client.js'
import { registerVendasRoutes } from '@/modules/vendas/infrastructure/http/vendas.routes'
import { registerDashboardRoutes } from '@/modules/dashboard/infrastructure/http/dashboard.routes'
import { PrismaDashboardOperacionalRepository } from '@/modules/dashboard-operacional/infrastructure/repositories/prisma-dashboard-operacional.repository'
import { errorHandler } from '@/shared/infrastructure/http/error-handler'
import { PrismaProdutoRepository } from '@/modules/produtos/infrastructure/repositories/prisma-produto.repository'
import { CreateProdutoUseCase } from '@/modules/produtos/application/use-cases/create-produto.use-case'

// specs/vendas/spec-v8.md — custo do produto só neste pedido.

async function buildApp() {
  const app = Fastify()
  app.setErrorHandler(errorHandler)
  registerVendasRoutes(app, prismaTest)
  registerDashboardRoutes(app, prismaTest)
  await app.ready()
  return app
}

type Item = { id: string; produtoId?: string; custoUnitario: number | null; custoProduto: number | null }

describe('Vendas — custo do produto só neste pedido', () => {
  let clienteId: string
  let produtoId: string

  beforeEach(async () => {
    await truncateAll()
    clienteId = (await prismaTest.cliente.create({ data: { nome: 'Ana', telefone: '92911111111' } })).id
    produtoId = (await new CreateProdutoUseCase(new PrismaProdutoRepository(prismaTest))
      .execute({ nome: 'Ração Golden 10kg', categoria: 'Ração', valorVenda: 150, valorCusto: 100 })).id
  })

  afterAll(async () => {
    await prismaTest.$disconnect()
  })

  async function vender(app: Awaited<ReturnType<typeof buildApp>>, data = '2026-11-20') {
    const r = await app.inject({
      method: 'POST', url: '/api/v1/vendas',
      payload: { clienteId, formaPag: 'Pix', data, itens: [{ produtoId, nome: 'Ração Golden 10kg', qtd: 2, valorUnitario: 150 }] },
    })
    return r.json().data.id as string
  }
  const detalhe = async (app: Awaited<ReturnType<typeof buildApp>>, id: string) =>
    (await app.inject({ url: `/api/v1/vendas/${id}` })).json().data as { lucroBruto: number; itens: Item[] }

  it('muda o lucro só daquela venda, sem mexer no custo do produto, e volta ao padrão com null', async () => {
    const app = await buildApp()
    const vendaId = await vender(app)
    const outraId = await vender(app)

    const antes = await detalhe(app, vendaId)
    expect(antes.lucroBruto).toBe(100) // 300 - 2 x 100
    expect(antes.itens[0]).toMatchObject({ custoUnitario: null, custoProduto: 100 })

    const r = await app.inject({
      method: 'PATCH', url: `/api/v1/vendas/${vendaId}/itens/${antes.itens[0].id}/custo`, payload: { custoUnitario: 130 },
    })
    expect(r.statusCode).toBe(200)
    expect(r.json().data).toMatchObject({ lucroBruto: 40, itens: [{ custoUnitario: 130, custoProduto: 100 }] })

    expect((await detalhe(app, vendaId)).lucroBruto).toBe(40)
    expect((await detalhe(app, outraId)).lucroBruto).toBe(100)
    expect(Number((await prismaTest.produto.findUniqueOrThrow({ where: { id: produtoId } })).valorCusto)).toBe(100)

    const volta = await app.inject({
      method: 'PATCH', url: `/api/v1/vendas/${vendaId}/itens/${antes.itens[0].id}/custo`, payload: { custoUnitario: null },
    })
    expect(volta.json().data).toMatchObject({ lucroBruto: 100, itens: [{ custoUnitario: null }] })
  })

  it('o Dashboard e as vendas com margem negativa usam o custo do pedido', async () => {
    const app = await buildApp()
    const vendaId = await vender(app)
    const itemId = (await detalhe(app, vendaId)).itens[0].id
    await app.inject({ method: 'PATCH', url: `/api/v1/vendas/${vendaId}/itens/${itemId}/custo`, payload: { custoUnitario: 160 } })

    const dash = (await app.inject({ url: '/api/v1/dashboard?inicio=2026-11-01&fim=2026-11-30' })).json().data
    expect(dash.totalLucroLiquido).toBe(-20) // 300 - 2 x 160

    const negativas = await new PrismaDashboardOperacionalRepository(prismaTest)
      .findVendasMargemNegativa(new Date('2026-11-01'), new Date('2026-11-30T23:59:59Z'))
    expect(negativas.map((v) => v.custo)).toEqual([320])
  })

  it('item com custo próprio sai do aviso de produto sem custo', async () => {
    const app = await buildApp()
    await prismaTest.produto.update({ where: { id: produtoId }, data: { valorCusto: 0 } })
    const vendaId = await vender(app, new Date().toISOString().slice(0, 10))
    const semCusto = async () => (await app.inject({ url: '/api/v1/vendas/sem-custo' })).json().data as unknown[]
    expect(await semCusto()).toHaveLength(1)

    const itemId = (await detalhe(app, vendaId)).itens[0].id
    await app.inject({ method: 'PATCH', url: `/api/v1/vendas/${vendaId}/itens/${itemId}/custo`, payload: { custoUnitario: 90 } })
    expect(await semCusto()).toHaveLength(0)
  })

  it('editar a venda mantém o custo do pedido dos itens que continuam', async () => {
    const app = await buildApp()
    const vendaId = await vender(app)
    const itemId = (await detalhe(app, vendaId)).itens[0].id
    await app.inject({ method: 'PATCH', url: `/api/v1/vendas/${vendaId}/itens/${itemId}/custo`, payload: { custoUnitario: 120 } })

    const editada = await app.inject({
      method: 'PATCH', url: `/api/v1/vendas/${vendaId}`,
      payload: { formaPag: 'Dinheiro', itens: [{ produtoId, nome: 'Ração Golden 10kg', qtd: 3, valorUnitario: 150 }] },
    })
    expect(editada.statusCode).toBe(200)
    const depois = await detalhe(app, vendaId)
    expect(depois.itens[0].custoUnitario).toBe(120)
    expect(depois.lucroBruto).toBe(90) // 450 - 3 x 120
  })

  it('custo negativo retorna 400; venda ou item inexistente retorna 404', async () => {
    const app = await buildApp()
    const vendaId = await vender(app)
    const itemId = (await detalhe(app, vendaId)).itens[0].id

    const negativo = await app.inject({ method: 'PATCH', url: `/api/v1/vendas/${vendaId}/itens/${itemId}/custo`, payload: { custoUnitario: -1 } })
    expect(negativo.statusCode).toBe(400)
    expect(negativo.json().error.code).toBe('VALIDATION_ERROR')

    const semVenda = await app.inject({ method: 'PATCH', url: `/api/v1/vendas/${crypto.randomUUID()}/itens/${itemId}/custo`, payload: { custoUnitario: 10 } })
    expect(semVenda.statusCode).toBe(404)
    const semItem = await app.inject({ method: 'PATCH', url: `/api/v1/vendas/${vendaId}/itens/${crypto.randomUUID()}/custo`, payload: { custoUnitario: 10 } })
    expect(semItem.statusCode).toBe(404)
  })
})
