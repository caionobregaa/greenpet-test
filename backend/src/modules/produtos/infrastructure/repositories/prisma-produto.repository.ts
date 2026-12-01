import { Prisma, type PrismaClient } from '@prisma/client'
import type { IProdutoRepository } from '../../domain/repositories/produto.repository.interface.js'
import { Produto, SKU_PREFIXES } from '../../domain/entities/produto.entity.js'
import { ValidationError } from '@/shared/errors/validation.error.js'
import { parseTermosBusca } from './produto-busca.js'
import { chaveFornecedor } from '@/shared/domain/distribuidoras.js'
import { garantirFornecedor } from '@/modules/fornecedores/infrastructure/vinculo-fornecedor.js'

export class PrismaProdutoRepository implements IProdutoRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findById(id: string): Promise<Produto | null> {
    const row = await this.prisma.produto.findFirst({ where: { id, deletedAt: null } })
    return row ? this.toDomain(row) : null
  }

  async findByNome(nome: string): Promise<Produto | null> {
    const row = await this.prisma.produto.findFirst({ where: { nome, deletedAt: null } })
    return row ? this.toDomain(row) : null
  }

  async findBySku(sku: string): Promise<Produto | null> {
    const row = await this.prisma.produto.findFirst({ where: { sku, deletedAt: null } })
    return row ? this.toDomain(row) : null
  }

  async generateSkuForCategoria(categoria: string): Promise<string> {
    const prefix = SKU_PREFIXES[categoria as keyof typeof SKU_PREFIXES]
    if (!prefix) throw new ValidationError('VALIDATION_ERROR', `Categoria inválida: ${categoria}`)
    // Sequence dedicada por categoria (criada na migration add_produto_sku),
    // ex. "produto_sku_rac_seq" — nextval() é atômico, sem risco de colisão
    // entre criações concorrentes na mesma categoria.
    const seqName = `produto_sku_${prefix.toLowerCase()}_seq`
    const rows = await this.prisma.$queryRaw<Array<{ nextval: bigint }>>(
      Prisma.sql`SELECT nextval(${seqName}::regclass)`
    )
    const numero = Number(rows[0].nextval)
    return `${prefix}-${String(numero).padStart(4, '0')}`
  }

  async findMany(params: { q?: string; categoria?: string; especie?: string; fornecedor?: string; marca?: string; ocultos?: boolean; page: number; limit: number }) {
    const skip = (params.page - 1) * params.limit
    const take = params.limit
    const fornecedores = params.fornecedor ? await this.grafiasDoFornecedor(params.fornecedor) : undefined

    const termos = parseTermosBusca(params.q)
    if (termos.length > 0) {
      // Cada palavra precisa aparecer (sem acento/caixa, em qualquer posição) em algum
      // campo pesquisável — palavras em qualquer ordem. No SKU o hífen é opcional.
      const conditions: Prisma.Sql[] = [Prisma.sql`"deletedAt" IS NULL`]
      // Categoria principal ou adicional (specs/produtos/spec-v9.md)
      if (params.categoria)  conditions.push(Prisma.sql`(categoria = ${params.categoria} OR ${params.categoria} = ANY("categoriasAdicionais"))`)
      if (params.ocultos !== undefined) conditions.push(Prisma.sql`"ocultarCatalogo" = ${params.ocultos}`)
      if (params.especie)    conditions.push(Prisma.sql`especie    = ${params.especie}`)
      if (fornecedores)      conditions.push(Prisma.sql`fornecedor = ANY(${fornecedores})`)
      if (params.marca)      conditions.push(Prisma.sql`marca      = ${params.marca}`)
      for (const termo of termos) {
        const qParam = `%${termo}%`
        conditions.push(Prisma.sql`(
          unaccent(lower(nome))                           LIKE unaccent(lower(${qParam}))
          OR unaccent(lower(COALESCE(marca, '')))          LIKE unaccent(lower(${qParam}))
          OR unaccent(lower(COALESCE("subCategoria", ''))) LIKE unaccent(lower(${qParam}))
          OR replace(lower(sku), '-', '')                  LIKE replace(lower(${qParam}), '-', '')
          OR COALESCE("codigoBarras", '')                  LIKE ${qParam}
        )`)
      }
      const where = Prisma.join(conditions, ' AND ')
      type ProdutoRow = Record<string, unknown>
      const rows = await this.prisma.$queryRaw<ProdutoRow[]>(
        Prisma.sql`SELECT * FROM produtos WHERE ${where} ORDER BY nome ASC LIMIT ${take} OFFSET ${skip}`
      )
      const countResult = await this.prisma.$queryRaw<Array<{ count: string }>>(
        Prisma.sql`SELECT COUNT(*)::text AS count FROM produtos WHERE ${where}`
      )
      return { produtos: rows.map((r) => this.toDomain(r)), total: Number(countResult[0]?.count ?? 0) }
    }

    const where = {
      deletedAt: null,
      ...(params.categoria  ? { OR: [{ categoria: params.categoria }, { categoriasAdicionais: { has: params.categoria } }] } : {}),
      ...(params.ocultos !== undefined ? { ocultarCatalogo: params.ocultos } : {}),
      ...(params.especie    ? { especie:    params.especie }    : {}),
      ...(fornecedores      ? { fornecedor: { in: fornecedores } } : {}),
      ...(params.marca      ? { marca:      params.marca }      : {}),
    }
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.produto.findMany({ where, skip, take, orderBy: { nome: 'asc' } }),
      this.prisma.produto.count({ where }),
    ])
    return { produtos: rows.map((r) => this.toDomain(r)), total }
  }

  /** Grafias gravadas que são o mesmo fornecedor (specs/produtos/spec-v12.md). */
  private async grafiasDoFornecedor(nome: string): Promise<string[]> {
    const linhas = await this.prisma.produto.findMany({
      where: { deletedAt: null, fornecedor: { not: null } },
      distinct: ['fornecedor'],
      select: { fornecedor: true },
    })
    const chave = chaveFornecedor(nome)
    return linhas.flatMap((l) => (l.fornecedor && chaveFornecedor(l.fornecedor) === chave ? [l.fornecedor] : []))
  }

  async save(produto: Produto): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      // Excluir um produto não cria cadastro de fornecedor.
      if (produto.fornecedor && !produto.deletedAt) {
        produto.vincularFornecedor(await garantirFornecedor(tx, produto.fornecedor))
      }
      await this.gravar(tx, produto)
    })
  }

  private async gravar(tx: Prisma.TransactionClient, produto: Produto): Promise<void> {
    const data = {
      nome: produto.nome,
      sku: produto.sku,
      categoria: produto.categoria,
      especie: produto.especie ?? null,
      subCategoria: produto.subCategoria ?? null,
      faseDaVida: produto.faseDaVida ?? null,
      porte: produto.porte ?? null,
      sabor: produto.sabor ?? null,
      marca: produto.marca ?? null,
      fornecedor: produto.fornecedor ?? null,
      codigoBarras: produto.codigoBarras ?? null,
      semCodigoBarras: produto.semCodigoBarras,
      pesoEmbalagem: produto.pesoEmbalagem ?? null,
      unidadeEmbalagem: produto.unidadeEmbalagem ?? null,
      valorCusto: produto.valorCusto,
      valorVenda: produto.valorVenda,
      margemCartao: produto.margemCartao,
      margemImposto: produto.margemImposto,
      margemOperacao: produto.margemOperacao,
      margemLucro: produto.margemLucro,
      diasRecompra: produto.diasRecompra ?? null,
      estoqueMinimo: produto.estoqueMinimo ?? null,
      descricao: produto.descricao ?? null,
      imagemUrl: produto.imagemUrl ?? null,
      ocultarCatalogo: produto.ocultarCatalogo,
      categoriasAdicionais: produto.categoriasAdicionais,
      deletedAt: produto.deletedAt ?? null,
    }
    await tx.produto.upsert({
      where: { id: produto.id },
      create: { id: produto.id, ...data },
      update: data,
    })
  }

  private toDomain(row: Record<string, unknown>): Produto {
    return Produto.create({
      id: row.id as string,
      nome: row.nome as string,
      sku: row.sku as string,
      categoria: row.categoria as string,
      especie: (row.especie as string | null) ?? undefined,
      subCategoria: (row.subCategoria as string | null) ?? undefined,
      faseDaVida: (row.faseDaVida as string | null) ?? undefined,
      porte: (row.porte as string | null) ?? undefined,
      sabor: (row.sabor as string | null) ?? undefined,
      marca: (row.marca as string | null) ?? undefined,
      fornecedor: (row.fornecedor as string | null) ?? undefined,
      codigoBarras: (row.codigoBarras as string | null) ?? undefined,
      semCodigoBarras: (row.semCodigoBarras as boolean | null) ?? false,
      pesoEmbalagem: row.pesoEmbalagem != null ? Number(row.pesoEmbalagem) : undefined,
      unidadeEmbalagem: (row.unidadeEmbalagem as string | null) ?? undefined,
      valorCusto: Number(row.valorCusto),
      valorVenda: Number(row.valorVenda),
      margemCartao: Number(row.margemCartao),
      margemImposto: Number(row.margemImposto),
      margemOperacao: Number(row.margemOperacao),
      margemLucro: Number(row.margemLucro),
      diasRecompra: (row.diasRecompra as number | null) ?? undefined,
      estoqueMinimo: (row.estoqueMinimo as number | null) ?? undefined,
      descricao: (row.descricao as string | null) ?? undefined,
      imagemUrl: (row.imagemUrl as string | null) ?? undefined,
      ocultarCatalogo: (row.ocultarCatalogo as boolean | null) ?? false,
      categoriasAdicionais: (row.categoriasAdicionais as string[] | null) ?? [],
      deletedAt: (row.deletedAt as Date | null) ?? undefined,
    })
  }
}
