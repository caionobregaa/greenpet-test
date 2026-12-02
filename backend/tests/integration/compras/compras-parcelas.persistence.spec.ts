import { readFileSync } from 'node:fs'
import { describe, it, expect, beforeEach, afterAll, beforeAll } from 'vitest'
import Fastify, { type FastifyInstance } from 'fastify'
import { prismaTest, truncateAll } from '../../helpers/prisma-test-client.js'
import { errorHandler } from '@/shared/infrastructure/http/error-handler'
import { registerComprasRoutes } from '@/modules/compras/infrastructure/http/compras.routes'
import { registerDashboardRoutes } from '@/modules/dashboard/infrastructure/http/dashboard.routes'
import { registerBiAvancadoRoutes } from '@/modules/bi-avancado/infrastructure/http/bi-avancado.routes'
import { registerFornecedoresRoutes } from '@/modules/fornecedores/infrastructure/http/fornecedores.routes'

// specs/compras/spec-v4.md e specs/dashboard/spec-v2.md — parcelamento, com banco real.

type Json = Record<string, unknown>
type Linha = { id: string; total: number; parcelas: number; parcela?: { numero: number; data: string; valor: number } }
let app: FastifyInstance

const chamar = (method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, payload?: Json) =>
  app.inject({ method, url: `/api/v1${url}`, payload })
const conta = (extra: Json = {}) => ({
  fornecedor: 'Loja', categoria: 'Marketing', totalManual: 100, dataPedido: '2026-12-10', formaPag: 'Cartão Crédito', itens: [], ...extra,
})
async function criar(extra: Json = {}) {
  const r = await chamar('POST', '/compras', conta(extra))
  expect(r.statusCode).toBe(201)
  return r.json().data as Json & { id: string; listaParcelas: Json[] }
}
const ler = async (id: string) => (await chamar('GET', `/compras/${id}`)).json().data
const mes = async (m: string, extra = '') =>
  (await chamar('GET', `/compras?mes=${m}${extra}`)).json() as { data: Linha[]; meta: { total: number; totalValor: number } }
/** [data, valor] das parcelas gravadas no banco, na ordem. */
const gravadas = async (compraId: string) =>
  (await prismaTest.compraParcela.findMany({ where: { compraId }, orderBy: { numero: 'asc' } }))
    .map((p) => [p.data.toISOString().slice(0, 10), Number(p.valor)])

describe('Despesas parceladas', () => {
  beforeAll(async () => {
    app = Fastify()
    app.setErrorHandler(errorHandler)
    registerComprasRoutes(app, prismaTest)
    registerDashboardRoutes(app, prismaTest)
    registerBiAvancadoRoutes(app, prismaTest)
    registerFornecedoresRoutes(app, prismaTest)
    await app.ready()
  })

  beforeEach(truncateAll)

  afterAll(async () => {
    await app.close()
    await prismaTest.$disconnect()
  })

  it('R$ 100 em 3x: 1ª no mês da compra, uma por mês virando o ano, e cada mês soma só a sua', async () => {
    const c = await criar({ parcelas: 3 })
    const esperado = [
      { numero: 1, data: '2026-12-10', valor: 33.34 },
      { numero: 2, data: '2027-01-10', valor: 33.33 },
      { numero: 3, data: '2027-02-10', valor: 33.33 },
    ]
    expect(c).toMatchObject({ total: 100, parcelas: 3, listaParcelas: esperado })
    expect(await ler(c.id)).toMatchObject({ total: 100, parcelas: 3, listaParcelas: esperado })
    expect(await gravadas(c.id)).toEqual(esperado.map((p) => [p.data, p.valor]))

    for (const p of esperado) {
      const r = await mes(p.data.slice(0, 7))
      expect(r.data.map((x) => [x.id, x.total, x.parcelas, x.parcela])).toEqual([[c.id, 100, 3, p]])
      expect(r.meta).toMatchObject({ total: 1, totalValor: p.valor })
    }
    expect((await mes('2026-11')).data).toEqual([])
    expect((await mes('2027-03')).data).toEqual([])
  })

  it('1x e as outras formas ficam inteiras na data da compra', async () => {
    const a = await criar()
    const b = await criar({ formaPag: 'Pix', parcelas: 1 })
    const c = await criar({ formaPag: undefined })
    for (const x of [a, b, c]) expect(await gravadas(x.id)).toEqual([['2026-12-10', 100]])
    expect((await mes('2026-12')).meta).toMatchObject({ total: 3, totalValor: 300 })
  })

  it('recusa parcelamento inválido sem gravar nada', async () => {
    const invalidos = [
      { parcelas: 0 }, { parcelas: 25 }, { parcelas: 1.5 }, { parcelas: 2, formaPag: 'Boleto' },
      { parcelas: 2, formaPag: undefined }, { parcelas: 3, totalManual: 0.02 },
    ]
    for (const x of invalidos) {
      const r = await chamar('POST', '/compras', conta(x))
      expect([r.statusCode, r.json().error.code]).toEqual([400, 'VALIDATION_ERROR'])
    }
    expect(await prismaTest.compra.count()).toBe(0)
    expect((await criar({ parcelas: 24, totalManual: 0.24 })).listaParcelas).toHaveLength(24)
  })

  it('editar total, data, quantidade ou forma refaz as parcelas', async () => {
    const { id } = await criar({ parcelas: 3 })
    await chamar('PUT', `/compras/${id}`, { totalManual: 200, itens: [] })
    expect(await gravadas(id)).toEqual([['2026-12-10', 66.68], ['2027-01-10', 66.66], ['2027-02-10', 66.66]])
    await chamar('PUT', `/compras/${id}`, { dataPedido: '2026-12-31' })
    expect((await gravadas(id)).map(([d]) => d)).toEqual(['2026-12-31', '2027-01-31', '2027-02-28'])
    await chamar('PUT', `/compras/${id}`, { parcelas: 2 })
    expect(await gravadas(id)).toEqual([['2026-12-31', 100], ['2027-01-31', 100]])
    // Campo que não é do parcelamento não muda nada.
    await chamar('PUT', `/compras/${id}`, { obs: 'x' })
    expect(await ler(id)).toMatchObject({ obs: 'x', parcelas: 2, total: 200 })

    expect((await chamar('PUT', `/compras/${id}`, { formaPag: 'Pix', parcelas: 2 })).statusCode).toBe(400)
    expect(await gravadas(id)).toHaveLength(2)
    expect((await chamar('PUT', `/compras/${id}`, { formaPag: 'Pix' })).json().data).toMatchObject({ formaPag: 'Pix', parcelas: 1 })
    expect(await gravadas(id)).toEqual([['2026-12-31', 200]])
    expect((await chamar('PUT', `/compras/${id}`, { parcelas: 2 })).statusCode).toBe(400)
  })

  it('editar itens grava itens, total e parcelas juntos', async () => {
    const item = (qtd: number) => [{ nome: 'Ração', qtd, valorUnitario: 100 }]
    const { id } = await criar({ categoria: 'Produtos Pets', itens: item(1), parcelas: 2 })
    const r = await chamar('PUT', `/compras/${id}`, { itens: [...item(3), { nome: 'Areia', qtd: 1, valorUnitario: 1 }] })
    expect(r.json().data.total).toBe(301)
    const lido = await ler(id)
    expect([lido.total, lido.itens.map((i: Json) => [i.nome, i.qtd]).sort()]).toEqual([301, [['Areia', 1], ['Ração', 3]]])
    expect(await gravadas(id)).toEqual([['2026-12-10', 150.5], ['2027-01-10', 150.5]])
    expect(await prismaTest.compraItem.count()).toBe(2)

    // Com itens, o total é sempre a soma deles.
    await chamar('PUT', `/compras/${id}`, { totalManual: 5 })
    expect((await ler(id)).total).toBe(301)
  })

  it('editar despesa sem itens, como a tela envia, grava o valor informado e não zera', async () => {
    const { id } = await criar()
    await chamar('PUT', `/compras/${id}`, { totalManual: 80, itens: [] })
    expect((await ler(id)).total).toBe(80)
    await chamar('PUT', `/compras/${id}`, { obs: 'x', itens: [] })
    expect((await ler(id)).total).toBe(80)
  })

  it('mudar o status não altera total, itens nem parcelas, mesmo se o total antigo difere dos itens', async () => {
    const { id } = await criar({ categoria: 'Produtos Pets', itens: [{ nome: 'Ração', qtd: 1, valorUnitario: 100 }] })
    await prismaTest.compra.update({ where: { id }, data: { total: 300 } })
    await prismaTest.compraParcela.updateMany({ where: { compraId: id }, data: { valor: 300 } })
    const retrato = async () => JSON.stringify([
      (await prismaTest.compra.findUniqueOrThrow({ where: { id } })).total,
      await prismaTest.compraItem.findMany(), await prismaTest.compraParcela.findMany(),
    ])
    const antes = await retrato()
    expect((await chamar('PATCH', `/compras/${id}/status`, { acao: 'confirmar' })).json().data.status).toBe('confirmado')
    expect((await chamar('PATCH', `/compras/${id}/status`, { acao: 'receber' })).json().data.status).toBe('recebido')
    expect((await prismaTest.compra.findUniqueOrThrow({ where: { id } })).dataRecebimento).not.toBeNull()
    expect(await retrato()).toBe(antes)
  })

  it('cancelar tira todas as parcelas dos totais, e excluir apaga todas', async () => {
    const a = await criar({ parcelas: 3 })
    const b = await criar({ parcelas: 2 })
    await chamar('PATCH', `/compras/${a.id}/status`, { acao: 'cancelar' })
    expect((await mes('2026-12')).meta).toMatchObject({ total: 2, totalValor: 50 })
    expect((await mes('2027-02')).meta).toMatchObject({ total: 1, totalValor: 0 })
    expect((await chamar('DELETE', `/compras/${b.id}`)).statusCode).toBe(204)
    expect(await gravadas(b.id)).toEqual([])
    expect((await mes('2027-01')).meta).toMatchObject({ total: 1, totalValor: 0 })
  })

  it('a paginação não repete nem pula, os filtros valem, e sem mes cada despesa aparece uma vez', async () => {
    const ids: string[] = []
    for (let i = 0; i < 5; i++) ids.push((await criar({ parcelas: 2 })).id)
    await criar({ categoria: 'Contas Pessoais', formaPag: 'Pix', dataPedido: '2027-01-20' })

    const paginas = await Promise.all([1, 2, 3].map((p) => mes('2027-01', `&limit=2&page=${p}`)))
    const linhas = paginas.flatMap((p) => p.data)
    expect(new Set(linhas.map((l) => l.id)).size).toBe(6)
    expect(linhas[0].parcela).toEqual({ numero: 1, data: '2027-01-20', valor: 100 })
    for (const p of paginas) expect(p.meta).toMatchObject({ total: 6, totalValor: 350 })
    expect((await mes('2027-01', '&categoria=Marketing&fornecedor=loja&status=pendente')).meta).toMatchObject({ total: 5, totalValor: 250 })

    const todas = (await chamar('GET', '/compras?limit=50')).json()
    expect(todas.data).toHaveLength(6)
    expect(todas.data.every((c: Linha) => c.parcela === undefined)).toBe(true)
    expect(todas.meta).toMatchObject({ total: 6, totalValor: 600 })
  })

  it('importar para o estoque lança os itens uma vez', async () => {
    const produto = await prismaTest.produto.create({ data: { nome: 'Ração', sku: 'T-1', categoria: 'Ração', valorVenda: 10 } })
    const { id } = await criar({
      categoria: 'Produtos Pets', parcelas: 10, itens: [{ produtoId: produto.id, nome: 'Ração', qtd: 4, valorUnitario: 100 }],
    })
    await chamar('POST', `/compras/${id}/importar-estoque`)
    expect((await prismaTest.estoqueItem.findMany()).map((e) => e.quantidade)).toEqual([4])
  })

  it('relatórios: custo e categorias contam as parcelas; distribuidora e fornecedor contam a compra', async () => {
    const agora = new Date()
    const dia = (delta: number) => new Date(Date.UTC(agora.getFullYear(), agora.getMonth() + delta, 5)).toISOString().slice(0, 10)
    await criar({ fornecedor: 'MARKET', categoria: 'Produtos Pets', totalManual: 300, parcelas: 3, dataPedido: dia(-1) })
    await criar({ totalManual: 40, formaPag: 'Pix', dataPedido: dia(0) })
    const cancelada = await criar({ totalManual: 999, parcelas: 3, dataPedido: dia(-1) })
    await chamar('PATCH', `/compras/${cancelada.id}/status`, { acao: 'cancelar' })
    const painel = async (inicio: string, fim: string) =>
      (await chamar('GET', `/dashboard?inicio=${inicio}&fim=${fim}`)).json().data

    const doMes = await painel(dia(0), dia(0))
    expect(doMes.totalCustoAquisicao).toBe(140)
    expect(doMes.despesasPorCategoria).toEqual([
      { categoria: 'Produtos Pets', total: 100, compras: 1 }, { categoria: 'Marketing', total: 40, compras: 1 },
    ])
    expect(doMes.comprasPorFornecedor).toEqual([{ fornecedor: 'Loja', totalComprado: 40, compras: 1 }])
    expect(doMes.totalLucroLiquido).toBe(0)

    const doisMeses = await painel(dia(-1), dia(0))
    expect(doisMeses.totalCustoAquisicao).toBe(240)
    expect(doisMeses.despesasPorCategoria[0]).toEqual({ categoria: 'Produtos Pets', total: 200, compras: 1 })
    expect(doisMeses.comprasPorFornecedor[0]).toEqual({ fornecedor: 'MARKET', totalComprado: 300, compras: 1 })
    // Período seguinte de mesma duração: só a 3ª parcela.
    expect((await painel(dia(1), dia(1))).totalCustoAquisicao).toBe(100)

    const mensal = (await chamar('GET', '/bi/compras-distribuidora-mensal')).json().data
    const market = mensal.distribuidoras.find((d: Json) => d.fornecedor === 'MARKET')
    expect([market.total, market.porMes[dia(-1).slice(0, 7)], market.porMes[dia(0).slice(0, 7)] ?? 0]).toEqual([300, 300, 0])

    const fornecedor = (await chamar('GET', '/fornecedores?busca=market')).json().data[0]
    expect(fornecedor.resumo).toMatchObject({ totalComprado: 300, qtdDespesas: 1, ultimaCompra: dia(-1) })
  })

  it('migração: uma parcela por despesa, com a data e o total gravados, sem alterar as despesas', async () => {
    const sql = readFileSync('prisma/migrations/20261202120000_add_compra_parcelas/migration.sql', 'utf8')
    const carga = sql.slice(sql.indexOf('INSERT INTO "compra_parcelas"'))
    const base = { fornecedor: 'X', categoria: 'Marketing' }
    const a = await prismaTest.compra.create({ data: { ...base, dataPedido: new Date('2026-09-30T23:30:00Z'), total: 12.34, formaPag: 'Cartão Crédito' } })
    const b = await prismaTest.compra.create({ data: { ...base, dataPedido: new Date('2026-10-01'), total: 50, status: 'cancelado' } })
    const antes = JSON.stringify(await prismaTest.compra.findMany({ orderBy: { id: 'asc' } }))

    await prismaTest.$executeRawUnsafe(carga)

    for (const c of [a, b]) {
      const p = await prismaTest.compraParcela.findMany({ where: { compraId: c.id } })
      expect(p.map((x) => [x.numero, x.data, Number(x.valor)])).toEqual([[1, c.dataPedido, Number(c.total)]])
      expect(c.parcelas).toBe(1)
    }
    expect(JSON.stringify(await prismaTest.compra.findMany({ orderBy: { id: 'asc' } }))).toBe(antes)
    expect((await mes('2026-09')).meta).toMatchObject({ total: 1, totalValor: 12.34 })
    expect((await mes('2026-10')).meta).toMatchObject({ total: 1, totalValor: 0 })
  })
})
