import { describe, it, expect, beforeEach, afterAll } from 'vitest'
import Fastify from 'fastify'
import { prismaTest, truncateAll } from '../../helpers/prisma-test-client.js'
import { registerVendasRoutes } from '@/modules/vendas/infrastructure/http/vendas.routes'
import { errorHandler } from '@/shared/infrastructure/http/error-handler'

// specs/vendas/spec-v7.md — ordem fixa no histórico: data mais recente, depois o maior código.

async function buildApp() {
  const app = Fastify()
  app.setErrorHandler(errorHandler)
  registerVendasRoutes(app, prismaTest)
  await app.ready()
  return app
}

type Linha = { id: string; numero: number }

describe('Vendas — ordem do histórico', () => {
  beforeEach(async () => {
    await truncateAll()
  })

  afterAll(async () => {
    await prismaTest.$disconnect()
  })

  it('mesmo dia: maior código primeiro; a ordem não muda depois de editar uma venda e a paginação não repete', async () => {
    const app = await buildApp()
    const cliente = await prismaTest.cliente.create({ data: { nome: 'Ana', telefone: '92911111111' } })
    const itens = [{ nome: 'Ração', qtd: 1, valorUnitario: 50 }]
    const criar = async (data: string): Promise<Linha> => {
      const { id } = (await app.inject({ method: 'POST', url: '/api/v1/vendas', payload: { clienteId: cliente.id, formaPag: 'Pix', data, itens } })).json().data
      const { numero } = (await prismaTest.venda.findUniqueOrThrow({ where: { id }, select: { numero: true } }))
      return { id, numero }
    }

    // Criadas fora de ordem de data, como acontece quando a venda é lançada depois.
    const a = await criar('2026-11-25')
    const b = await criar('2026-11-26')
    const c = await criar('2026-11-25')
    const d = await criar('2026-11-26')
    const e = await criar('2026-11-25')
    const esperado = [d, b, e, c, a].map((v) => v.numero)

    const listar = async (page = 1, limit = 10) =>
      ((await app.inject({ url: `/api/v1/vendas?page=${page}&limit=${limit}` })).json().data as Linha[]).map((v) => v.numero)

    expect(await listar()).toEqual(esperado)

    // Editar mexe na posição física das linhas no banco; a lista não pode mudar.
    for (const v of [a, e, b]) {
      await prismaTest.venda.update({ where: { id: v.id }, data: { formaPag: 'Dinheiro' } })
      expect(await listar()).toEqual(esperado)
    }

    const paginas = [...(await listar(1, 2)), ...(await listar(2, 2)), ...(await listar(3, 2))]
    expect(paginas).toEqual(esperado)
  })
})
