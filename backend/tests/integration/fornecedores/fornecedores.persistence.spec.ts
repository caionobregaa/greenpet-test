import { readFileSync } from 'node:fs'
import { describe, it, expect, beforeEach, beforeAll, afterAll } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { prismaTest, truncateAll } from '../../helpers/prisma-test-client.js'
import { buildApp } from '@/shared/infrastructure/http/fastify-app'
import { registerFornecedoresRoutes } from '@/modules/fornecedores/infrastructure/http/fornecedores.routes'
import { registerProdutosRoutes } from '@/modules/produtos/infrastructure/http/produtos.routes'
import { registerComprasRoutes } from '@/modules/compras/infrastructure/http/compras.routes'

// specs/fornecedores/spec-v1.md, compras/spec-v3.md e produtos/spec-v12.md, pelo app completo e com banco real.

// A carga inicial é executada a partir do próprio arquivo da migração.
const MIGRACAO = readFileSync('prisma/migrations/20261201120000_add_fornecedores/migration.sql', 'utf8')
const CARGA = MIGRACAO.slice(MIGRACAO.indexOf('WITH oficiais'))

const OFICIAIS = ['AGROMINAS', 'AMAZON', 'BASSO PANCOTTE', 'CENTRAL PEC', 'DUNORTE', 'LATIDUS', 'MARKET', 'PETZ', 'PRIME', 'ZOOCENTER']

type Json = Record<string, unknown>
let app: FastifyInstance
let token: string
let sku = 0

async function chamar(method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH', url: string, payload?: Json) {
  return app.inject({ method, url: `/api/v1${url}`, payload, headers: { authorization: `Bearer ${token}` } })
}
const produtoNoBanco = (fornecedor: string | null, deletedAt: Date | null = null) =>
  prismaTest.produto.create({ data: { nome: `P${++sku}`, sku: `T-${sku}`, categoria: 'Ração', valorVenda: 10, fornecedor, deletedAt } })
const compraNoBanco = (fornecedor: string, extra: Json = {}) =>
  prismaTest.compra.create({ data: { fornecedor, dataPedido: new Date('2026-11-10'), total: 100, ...extra } })
const nomes = async (query = '') =>
  ((await chamar('GET', `/fornecedores${query}`)).json().data as Array<{ nome: string }>).map((f) => f.nome)
const criar = async (dados: Json) => (await chamar('POST', '/fornecedores', dados)).json().data as Json & { id: string }
const despesa = (fornecedor: string, categoria = 'Produtos Pets') =>
  chamar('POST', '/compras', { fornecedor, categoria, totalManual: 50, dataPedido: '2026-11-20' })

describe('Fornecedores', () => {
  beforeAll(async () => {
    app = await buildApp({ jwtSecret: 'test-secret-at-least-32-chars-long!!' })
    registerFornecedoresRoutes(app, prismaTest)
    registerProdutosRoutes(app, prismaTest)
    registerComprasRoutes(app, prismaTest)
    await app.ready()
    token = app.jwt.sign({ sub: 'u1' })
  })

  beforeEach(async () => {
    await truncateAll()
    await prismaTest.$executeRawUnsafe(CARGA)
  })

  afterAll(async () => {
    await app.close()
    await prismaTest.$disconnect()
  })

  it('migração: junta as três fontes sem repetir e não altera produtos nem despesas', async () => {
    await prismaTest.fornecedor.deleteMany()
    await produtoNoBanco(' Zé Pet ')
    await produtoNoBanco('basso e pancotte')
    await produtoNoBanco('Dunorte Distribuidora')
    await produtoNoBanco('Só Excluído', new Date())
    await produtoNoBanco('  ')
    await produtoNoBanco(null)
    await compraNoBanco('ZE-PET')
    await compraNoBanco('Amazon Prime')
    await compraNoBanco('Market / Prime', { status: 'cancelado' })
    await compraNoBanco('Produtos Pets')
    await compraNoBanco('Energia', { categoria: 'Contas' })
    const antes = JSON.stringify([
      await prismaTest.produto.findMany({ orderBy: { id: 'asc' } }), await prismaTest.compra.findMany({ orderBy: { id: 'asc' } }),
    ])

    await prismaTest.$executeRawUnsafe(CARGA)

    expect(await nomes()).toEqual(['AGROMINAS', 'AMAZON', 'Amazon Prime', ...OFICIAIS.slice(2, 9), 'Zé Pet', 'ZOOCENTER'])
    expect(JSON.stringify([
      await prismaTest.produto.findMany({ orderBy: { id: 'asc' } }), await prismaTest.compra.findMany({ orderBy: { id: 'asc' } }),
    ])).toBe(antes)
  })

  it('a chave da migração é a mesma que o sistema calcula ao salvar', async () => {
    await prismaTest.fornecedor.deleteMany()
    const variados = ['Açaí & Cão Ltda.', 'ÀÉÎÕÜ Ç Ñ', 'Pet 24h', 'Market/Prime', 'Central-Pec', 'ﬁ Ø ª Loja']
    for (const nome of variados) await produtoNoBanco(nome)
    await prismaTest.$executeRawUnsafe(CARGA)
    const total = await prismaTest.fornecedor.count()
    for (const nome of variados) expect((await despesa(nome)).statusCode).toBe(201)
    expect(await prismaTest.fornecedor.count()).toBe(total)
  })

  it('cadastra só com o nome, completa, apaga campos e recusa dados inválidos', async () => {
    const novo = await chamar('POST', '/fornecedores', { nome: '  Zé Pet ' })
    expect(novo.statusCode).toBe(201)
    expect(novo.json().data).toMatchObject({
      nome: 'Zé Pet', cnpj: null, ativo: true, oficial: false, produtos: [], despesas: [],
      resumo: { totalComprado: 0, qtdDespesas: 0, ultimaCompra: null, qtdProdutos: 0 },
    })
    expect(novo.json().data).not.toHaveProperty('chave')
    const { id } = novo.json().data

    const completo = await chamar('PUT', `/fornecedores/${id}`, { cnpj: '12.ABC.345/01DE-35', telefone: '(92) 99123-4567', uf: 'am', site: 'zepet.com.br' })
    expect(completo.json().data).toMatchObject({ nome: 'Zé Pet', cnpj: '12ABC34501DE35', telefone: '92991234567', uf: 'AM', site: 'https://zepet.com.br/' })
    expect((await chamar('PUT', `/fornecedores/${id}`, { telefone: '' })).json().data).toMatchObject({ telefone: null, cnpj: '12ABC34501DE35' })

    for (const invalido of [{ cnpj: '11.222.333/0001-82' }, { email: 'x' }, { nome: '' }, { nome: 'Produtos Pets' }, { site: 'javascript:alert(1)' }]) {
      const r = await chamar('PUT', `/fornecedores/${id}`, invalido)
      expect([r.statusCode, r.json().error.code]).toEqual([400, 'VALIDATION_ERROR'])
    }
  })

  it('recusa nome equivalente (mesmo inativo), variação de oficial e CNPJ repetido', async () => {
    const a = await criar({ nome: 'Zé Pet', cnpj: '11222333000181', ativo: false })
    const b = await criar({ nome: 'Outra' })
    const erro = async (r: Promise<Awaited<ReturnType<typeof chamar>>>) => {
      const x = await r
      return [x.statusCode, x.json().error.code]
    }
    expect(await erro(chamar('POST', '/fornecedores', { nome: 'ZE-PET' }))).toEqual([409, 'FORNECEDOR_DUPLICADO'])
    expect(await erro(chamar('POST', '/fornecedores', { nome: 'Basso' }))).toEqual([409, 'FORNECEDOR_DUPLICADO'])
    expect(await erro(chamar('PUT', `/fornecedores/${b.id}`, { nome: 'Basso' }))).toEqual([409, 'FORNECEDOR_DUPLICADO'])
    expect(await erro(chamar('POST', '/fornecedores', { nome: 'Nova', cnpj: '11.222.333/0001-81' }))).toEqual([409, 'CNPJ_DUPLICADO'])
    expect(await erro(chamar('PUT', `/fornecedores/${b.id}`, { cnpj: '11.222.333/0001-81' }))).toEqual([409, 'CNPJ_DUPLICADO'])
    // Salvar o próprio cadastro sem mudar nada não é duplicidade.
    expect((await chamar('PUT', `/fornecedores/${a.id}`, { nome: 'Zé Pet', cnpj: '11222333000181' })).statusCode).toBe(200)
  })

  it('renomear leva produtos e despesas Produtos Pets, sem mexer em outras categorias', async () => {
    const f = await criar({ nome: 'Zé Pet' })
    await produtoNoBanco('ZE PET')
    await produtoNoBanco('Zé Pet', new Date())
    await compraNoBanco('zé-pet', { status: 'recebido' })
    await compraNoBanco('Zé Pet', { status: 'cancelado' })
    const outra = await compraNoBanco('Zé Pet', { categoria: 'Contas' })
    const alheio = await produtoNoBanco('MARKET')

    const r = await chamar('PUT', `/fornecedores/${f.id}`, { nome: 'Pet do Zé' })
    expect(r.json().data).toMatchObject({ nome: 'Pet do Zé', resumo: { qtdProdutos: 1, qtdDespesas: 1, totalComprado: 100 } })
    expect(await prismaTest.produto.count({ where: { fornecedor: 'Pet do Zé' } })).toBe(2)
    expect(await prismaTest.compra.count({ where: { fornecedor: 'Pet do Zé', categoria: 'Produtos Pets' } })).toBe(2)
    expect((await prismaTest.compra.findUniqueOrThrow({ where: { id: outra.id } })).fornecedor).toBe('Zé Pet')
    expect((await prismaTest.produto.findUniqueOrThrow({ where: { id: alheio.id } })).fornecedor).toBe('MARKET')
  })

  it('renomear para um nome que já existe não muda nada', async () => {
    const f = await criar({ nome: 'Zé Pet' })
    const p = await produtoNoBanco('Zé Pet')
    expect((await chamar('PUT', `/fornecedores/${f.id}`, { nome: 'Market', obs: 'x' })).statusCode).toBe(409)
    expect(await prismaTest.fornecedor.findUnique({ where: { id: f.id } })).toMatchObject({ nome: 'Zé Pet', obs: null })
    expect((await prismaTest.produto.findUniqueOrThrow({ where: { id: p.id } })).fornecedor).toBe('Zé Pet')
  })

  it('oficial não é renomeada nem excluída, mas os outros dados e a situação podem mudar', async () => {
    const market = await prismaTest.fornecedor.findUniqueOrThrow({ where: { chave: 'market' } })
    const renomear = await chamar('PUT', `/fornecedores/${market.id}`, { nome: 'Mercado' })
    expect([renomear.statusCode, renomear.json().error.code]).toEqual([409, 'FORNECEDOR_OFICIAL'])
    const excluir = await chamar('DELETE', `/fornecedores/${market.id}`)
    expect([excluir.statusCode, excluir.json().error.code]).toEqual([409, 'FORNECEDOR_OFICIAL'])
    const r = await chamar('PUT', `/fornecedores/${market.id}`, { nome: 'Market', razaoSocial: 'Market Ltda', ativo: false })
    expect(r.json().data).toMatchObject({ nome: 'MARKET', razaoSocial: 'Market Ltda', ativo: false, oficial: true })
  })

  it('só exclui quem não tem produto (nem excluído) nem despesa (nem cancelada)', async () => {
    const comProduto = await criar({ nome: 'Com Produto' })
    await produtoNoBanco('COM PRODUTO', new Date())
    const comDespesa = await criar({ nome: 'Com Despesa' })
    await compraNoBanco('com despesa', { status: 'cancelado' })
    const livre = await criar({ nome: 'Livre' })
    await compraNoBanco('Livre', { categoria: 'Contas' })

    for (const f of [comProduto, comDespesa]) {
      const r = await chamar('DELETE', `/fornecedores/${f.id}`)
      expect([r.statusCode, r.json().error.code]).toEqual([409, 'FORNECEDOR_EM_USO'])
      expect((await chamar('PUT', `/fornecedores/${f.id}`, { ativo: false })).statusCode).toBe(200)
    }
    expect((await chamar('DELETE', `/fornecedores/${livre.id}`)).statusCode).toBe(204)
    expect((await chamar('GET', `/fornecedores/${livre.id}`)).statusCode).toBe(404)
    expect((await chamar('PUT', `/fornecedores/${livre.id}`, { obs: 'x' })).statusCode).toBe(404)
    expect((await chamar('DELETE', `/fornecedores/${livre.id}`)).statusCode).toBe(404)
  })

  it('despesa Produtos Pets com nome novo cria o cadastro; com nome equivalente usa o que existe', async () => {
    expect((await despesa('Zé Pet')).json().data.fornecedor).toBe('Zé Pet')
    const repetida = (await despesa('ZE-PET')).json().data
    expect(repetida.fornecedor).toBe('Zé Pet')
    expect((await despesa('basso')).json().data.fornecedor).toBe('BASSO PANCOTTE')
    expect(await nomes()).toEqual([...OFICIAIS.slice(0, 9), 'Zé Pet', 'ZOOCENTER'])

    const editada = await chamar('PUT', `/compras/${repetida.id}`, { fornecedor: 'Casa Nova' })
    expect(editada.json().data.fornecedor).toBe('Casa Nova')
    expect(await nomes('?busca=casa')).toEqual(['Casa Nova'])
  })

  it('outra categoria, despesa sem fornecedor e nome sem letras não criam cadastro', async () => {
    await despesa('Energia Elétrica', 'Contas')
    await despesa('Produtos Pets')
    await despesa('---')
    expect(await nomes('?situacao=todos')).toEqual(OFICIAIS)
  })

  it('produto com nome novo cria o cadastro, e excluir um produto não cria', async () => {
    const r = await chamar('POST', '/produtos', { nome: 'Ração A', categoria: 'Ração', valorVenda: 10, valorCusto: 5, fornecedor: 'Zé Pet' })
    expect(r.statusCode).toBe(201)
    const segundo = await chamar('POST', '/produtos', { nome: 'Ração B', categoria: 'Ração', valorVenda: 10, valorCusto: 5, fornecedor: 'ZE PET' })
    expect(segundo.json().data.fornecedor).toBe('Zé Pet')
    expect(await nomes('?busca=ze pet')).toEqual(['Zé Pet'])

    const antigo = await produtoNoBanco('Sem Cadastro')
    expect((await chamar('DELETE', `/produtos/${antigo.id}`)).statusCode).toBe(204)
    expect(await nomes('?busca=sem cadastro&situacao=todos')).toEqual([])
  })

  it('salvar com fornecedor inativo é permitido e não o reativa', async () => {
    await criar({ nome: 'Zé Pet', ativo: false })
    expect((await despesa('ze pet')).json().data.fornecedor).toBe('Zé Pet')
    expect(await nomes('?busca=ze pet')).toEqual([])
    expect(await nomes('?situacao=inativos')).toEqual(['Zé Pet'])
  })

  it('gravações simultâneas do mesmo nome novo criam um cadastro só', async () => {
    const r = await Promise.all(['Zé Pet', 'ZE PET', 'zé-pet', 'Ze Pet', 'ZÉPET'].map((n) => despesa(n)))
    expect(r.map((x) => x.statusCode)).toEqual([201, 201, 201, 201, 201])
    expect(await nomes('?busca=ze&situacao=todos')).toHaveLength(1)
    expect(await prismaTest.compra.findMany({ distinct: ['fornecedor'], select: { fornecedor: true } })).toHaveLength(1)
  })

  it('o resumo soma as grafias, ignora canceladas e outras categorias, e o detalhe traz o histórico', async () => {
    const f = await criar({ nome: 'Zé Pet' })
    await compraNoBanco('Zé Pet', { total: 10.1, dataPedido: new Date('2026-10-01') })
    await compraNoBanco('ZE PET', { total: 20.2, dataPedido: new Date('2026-11-20') })
    await compraNoBanco('Zé Pet', { total: 999, status: 'cancelado', dataPedido: new Date('2026-11-30') })
    await compraNoBanco('Zé Pet', { total: 500, categoria: 'Contas' })
    const p = await produtoNoBanco('zé pet')
    await produtoNoBanco('Zé Pet', new Date())

    const resumo = { totalComprado: 30.3, qtdDespesas: 2, ultimaCompra: '2026-11-20', qtdProdutos: 1 }
    const lista = (await chamar('GET', '/fornecedores?busca=ze')).json().data
    expect(lista).toHaveLength(1)
    expect(lista[0].resumo).toEqual(resumo)

    const d = (await chamar('GET', `/fornecedores/${f.id}`)).json().data
    expect(d.resumo).toEqual(resumo)
    expect(d.produtos.map((x: Json) => x.id)).toEqual([p.id])
    expect(d.despesas.map((x: Json) => [x.total, x.status])).toEqual([[999, 'cancelado'], [20.2, 'pendente'], [10.1, 'pendente']])

    for (let i = 0; i < 10; i++) await compraNoBanco('Zé Pet')
    expect((await chamar('GET', `/fornecedores/${f.id}`)).json().data.despesas).toHaveLength(10)
  })

  it('busca por razão social, contato e CNPJ, e recusa situação inválida', async () => {
    await criar({ nome: 'Zé Pet', razaoSocial: 'Comércio Ração Ltda', contato: 'João', cnpj: '11222333000181' })
    for (const b of ['comercio racao', 'JOAO', '11.222.333', '11222333000181']) {
      expect(await nomes(`?busca=${encodeURIComponent(b)}`)).toEqual(['Zé Pet'])
    }
    expect((await chamar('GET', '/fornecedores?situacao=x')).statusCode).toBe(400)
  })

  it('o filtro de Produtos encontra as grafias equivalentes, com e sem busca', async () => {
    const a = await produtoNoBanco('Zé Pet')
    const b = await produtoNoBanco('ZE-PET')
    await produtoNoBanco('MARKET')
    const ids = async (extra = '') =>
      ((await chamar('GET', `/produtos?limit=50&fornecedor=${encodeURIComponent('zé pet')}${extra}`)).json().data as Array<{ id: string }>).map((x) => x.id).sort()
    expect(await ids()).toEqual([a.id, b.id].sort())
    expect(await ids('&q=P')).toEqual([a.id, b.id].sort())
    expect((await chamar('GET', '/produtos?fornecedor=Inexistente')).json().data).toEqual([])
    expect((await chamar('GET', '/produtos?fornecedor=Inexistente&q=P')).json().data).toEqual([])
  })

  it('sem login, todas as rotas retornam 401', async () => {
    for (const [method, url] of [['GET', ''], ['POST', ''], ['GET', '/x'], ['PUT', '/x'], ['DELETE', '/x']] as const) {
      expect((await app.inject({ method, url: `/api/v1/fornecedores${url}` })).statusCode).toBe(401)
    }
  })
})
