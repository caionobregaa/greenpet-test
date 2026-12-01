import { Prisma, type Fornecedor, type PrismaClient } from '@prisma/client'
import { chaveFornecedor, ehDistribuidoraOficial, normalizarDistribuidora } from '@/shared/domain/distribuidoras.js'
import { ConflictError } from '@/shared/errors/conflict.error.js'
import { NotFoundError } from '@/shared/errors/not-found.error.js'
import { correspondeBusca, type FornecedorDados, type FornecedorResumo } from '../../domain/fornecedor.js'

export type Situacao = 'ativos' | 'inativos' | 'todos'

type Cliente = PrismaClient | Prisma.TransactionClient

const PETS = { categoria: 'Produtos Pets' }
const SEM_HISTORICO: FornecedorResumo = { totalComprado: 0, qtdDespesas: 0, ultimaCompra: null, qtdProdutos: 0 }

/** Grafias gravadas em produtos e em despesas "Produtos Pets" que são este fornecedor. */
async function grafias(db: Cliente, chave: string) {
  const produtos = await db.produto.findMany({
    where: { fornecedor: { not: null } }, distinct: ['fornecedor'], select: { fornecedor: true },
  })
  const compras = await db.compra.findMany({ where: PETS, distinct: ['fornecedor'], select: { fornecedor: true } })
  const equivalentes = (linhas: Array<{ fornecedor: string | null }>) =>
    linhas.flatMap((l) => (l.fornecedor && chaveFornecedor(l.fornecedor) === chave ? [l.fornecedor] : []))
  return { produtos: equivalentes(produtos), compras: equivalentes(compras) }
}

async function travar(tx: Prisma.TransactionClient, id: string): Promise<Fornecedor> {
  await tx.$queryRaw`SELECT id FROM fornecedores WHERE id = ${id} FOR UPDATE`
  const atual = await tx.fornecedor.findUnique({ where: { id } })
  if (!atual) throw new NotFoundError('NOT_FOUND', 'Fornecedor não encontrado')
  return atual
}

/** Os índices únicos decidem a duplicidade, inclusive em gravações simultâneas. */
function traduzirDuplicidade(erro: unknown): never {
  if (erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === 'P2002') {
    if (String(erro.meta?.target).includes('cnpj')) {
      throw new ConflictError('CNPJ_DUPLICADO', 'Já existe um fornecedor com este CNPJ')
    }
    throw new ConflictError('FORNECEDOR_DUPLICADO', 'Já existe um fornecedor com este nome')
  }
  throw erro
}

export class PrismaFornecedorRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async listar(filtro: { busca?: string; situacao: Situacao }) {
    const [rows, resumos] = await Promise.all([
      this.prisma.fornecedor.findMany({
        where: filtro.situacao === 'todos' ? {} : { ativo: filtro.situacao === 'ativos' },
      }),
      this.resumos(),
    ])
    return rows
      .filter((f) => correspondeBusca(f, filtro.busca ?? ''))
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
      .map((f) => ({ ...f, resumo: resumos.get(f.chave) ?? SEM_HISTORICO }))
  }

  async detalhar(id: string) {
    const fornecedor = await this.prisma.fornecedor.findUnique({ where: { id } })
    if (!fornecedor) throw new NotFoundError('NOT_FOUND', 'Fornecedor não encontrado')
    const nomes = await grafias(this.prisma, fornecedor.chave)
    const [resumos, produtos, despesas] = await Promise.all([
      this.resumos(),
      this.prisma.produto.findMany({
        where: { fornecedor: { in: nomes.produtos }, deletedAt: null },
        select: { id: true, nome: true, sku: true, categoria: true },
        orderBy: { nome: 'asc' },
      }),
      this.prisma.compra.findMany({
        where: { ...PETS, fornecedor: { in: nomes.compras } },
        select: { id: true, dataPedido: true, status: true, total: true },
        orderBy: [{ dataPedido: 'desc' }, { createdAt: 'desc' }],
        take: 10,
      }),
    ])
    return {
      ...fornecedor,
      resumo: resumos.get(fornecedor.chave) ?? SEM_HISTORICO,
      produtos,
      despesas: despesas.map((d) => ({ ...d, total: Number(d.total) })),
    }
  }

  async criar(dados: Partial<FornecedorDados> & { nome: string }): Promise<string> {
    const nome = normalizarDistribuidora(dados.nome)
    try {
      const criado = await this.prisma.fornecedor.create({ data: { ...dados, nome, chave: chaveFornecedor(nome) } })
      return criado.id
    } catch (erro) {
      return traduzirDuplicidade(erro)
    }
  }

  /** Renomear leva junto produtos e despesas "Produtos Pets", tudo ou nada. */
  async atualizar(id: string, dados: Partial<FornecedorDados>): Promise<void> {
    try {
      await this.prisma.$transaction(async (tx) => {
        const atual = await travar(tx, id)
        const nome = dados.nome === undefined ? atual.nome : normalizarDistribuidora(dados.nome)
        const renomeou = nome !== atual.nome
        if (renomeou && ehDistribuidoraOficial(atual.nome)) {
          throw new ConflictError('FORNECEDOR_OFICIAL', 'O nome de uma distribuidora oficial não pode ser alterado. Use o campo Razão social.')
        }
        await tx.fornecedor.update({ where: { id }, data: { ...dados, nome, chave: chaveFornecedor(nome) } })
        if (!renomeou) return
        const nomes = await grafias(tx, atual.chave)
        await tx.produto.updateMany({ where: { fornecedor: { in: nomes.produtos } }, data: { fornecedor: nome } })
        await tx.compra.updateMany({ where: { ...PETS, fornecedor: { in: nomes.compras } }, data: { fornecedor: nome } })
      })
    } catch (erro) {
      traduzirDuplicidade(erro)
    }
  }

  async excluir(id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const atual = await travar(tx, id)
      if (ehDistribuidoraOficial(atual.nome)) {
        throw new ConflictError('FORNECEDOR_OFICIAL', 'Uma distribuidora oficial não pode ser excluída. Você pode inativá-la.')
      }
      const nomes = await grafias(tx, atual.chave)
      if (nomes.produtos.length > 0 || nomes.compras.length > 0) {
        throw new ConflictError('FORNECEDOR_EM_USO', 'Este fornecedor tem produtos ou despesas e não pode ser excluído. Você pode inativá-lo.')
      }
      await tx.fornecedor.delete({ where: { id } })
    })
  }

  /** Resumo por chave, calculado do que está gravado; despesas canceladas ficam fora. */
  private async resumos(): Promise<Map<string, FornecedorResumo>> {
    const [compras, produtos] = await Promise.all([
      this.prisma.compra.groupBy({
        by: ['fornecedor'],
        where: { ...PETS, status: { not: 'cancelado' } },
        _sum: { total: true },
        _count: { _all: true },
        _max: { dataPedido: true },
      }),
      this.prisma.produto.groupBy({
        by: ['fornecedor'],
        where: { deletedAt: null, fornecedor: { not: null } },
        _count: { _all: true },
      }),
    ])
    const mapa = new Map<string, FornecedorResumo>()
    const doFornecedor = (nome: string): FornecedorResumo => {
      const chave = chaveFornecedor(nome)
      const resumo = mapa.get(chave) ?? { ...SEM_HISTORICO }
      mapa.set(chave, resumo)
      return resumo
    }
    for (const c of compras) {
      const r = doFornecedor(c.fornecedor)
      r.totalComprado = Math.round((r.totalComprado + Number(c._sum.total ?? 0)) * 100) / 100
      r.qtdDespesas += c._count._all
      const data = c._max.dataPedido?.toISOString().slice(0, 10) ?? null
      if (data && (!r.ultimaCompra || data > r.ultimaCompra)) r.ultimaCompra = data
    }
    for (const p of produtos) doFornecedor(p.fornecedor!).qtdProdutos += p._count._all
    return mapa
  }
}
