import { normalizarDistribuidora } from '@/shared/domain/distribuidoras.js'
import { AggregateRoot } from '@/shared/domain/aggregate-root.base.js'
import { Money } from '@/shared/domain/value-objects/money.vo.js'
import { ValidationError } from '@/shared/errors/validation.error.js'

export const CATEGORIAS_VALIDAS = ['Ração', 'Ração Úmida', 'Petisco', 'Suplemento', 'Medicamento', 'Acessório', 'Higiene', 'Serviço'] as const
type Categoria = (typeof CATEGORIAS_VALIDAS)[number]

// Prefixo de 3 letras usado para montar o SKU ("PREFIXO-0001") de cada categoria.
// Fonte única de verdade: reaproveitado pelo repositório Prisma para escolher
// a sequence (produto_sku_<prefixo>_seq) que gera o próximo número.
export const SKU_PREFIXES: Record<Categoria, string> = {
  'Ração': 'RAC',
  'Ração Úmida': 'RUM',
  'Petisco': 'PET',
  'Suplemento': 'SUP',
  'Medicamento': 'MED',
  'Acessório': 'ACE',
  'Higiene': 'HIG',
  'Serviço': 'SER',
}

interface ProdutoProps {
  nome: string
  sku: string
  categoria: Categoria
  especie?: string
  subCategoria?: string
  faseDaVida?: string
  porte?: string
  sabor?: string
  marca?: string
  fornecedor?: string
  codigoBarras?: string
  semCodigoBarras: boolean
  pesoEmbalagem?: number
  unidadeEmbalagem?: string
  valorCusto: Money
  valorVenda: Money
  margemCartao: number
  margemImposto: number
  margemOperacao: number
  margemLucro: number
  diasRecompra?: number
  estoqueMinimo?: number
  descricao?: string
  imagemUrl?: string
  ocultarCatalogo: boolean
  categoriasAdicionais: string[]
  deletedAt?: Date
}

/** Sem repetição, sem a principal e só categorias válidas (specs/produtos/spec-v9.md). */
export function normalizarCategoriasAdicionais(lista: string[] | undefined, principal: string): string[] {
  return [...new Set(lista ?? [])].filter(
    (c) => c !== principal && (CATEGORIAS_VALIDAS as readonly string[]).includes(c),
  )
}

export class Produto extends AggregateRoot<ProdutoProps> {
  static create(data: {
    id?: string
    nome: string
    sku: string
    categoria: string
    especie?: string
    subCategoria?: string
    faseDaVida?: string
    porte?: string
    sabor?: string
    marca?: string
    fornecedor?: string
    codigoBarras?: string | null
    semCodigoBarras?: boolean
    pesoEmbalagem?: number
    unidadeEmbalagem?: string
    valorCusto?: number
    valorVenda: number
    margemCartao?: number
    margemImposto?: number
    margemOperacao?: number
    margemLucro?: number
    diasRecompra?: number
    estoqueMinimo?: number
    descricao?: string
    imagemUrl?: string
    ocultarCatalogo?: boolean
    categoriasAdicionais?: string[]
    deletedAt?: Date
  }): Produto {
    if (!CATEGORIAS_VALIDAS.includes(data.categoria as Categoria)) {
      throw new ValidationError('VALIDATION_ERROR', `Categoria inválida: ${data.categoria}. Use: ${CATEGORIAS_VALIDAS.join(', ')}`)
    }
    if (!data.sku || !data.sku.trim()) {
      throw new ValidationError('VALIDATION_ERROR', 'SKU é obrigatório')
    }
    return new Produto(
      {
        nome: data.nome,
        sku: data.sku,
        categoria: data.categoria as Categoria,
        especie: data.especie,
        subCategoria: data.subCategoria,
        faseDaVida: data.faseDaVida,
        porte: data.porte,
        sabor: data.sabor,
        marca: data.marca,
        fornecedor: data.fornecedor === undefined ? undefined : normalizarDistribuidora(data.fornecedor),
        codigoBarras: data.codigoBarras ?? undefined,
        semCodigoBarras: data.semCodigoBarras ?? false,
        pesoEmbalagem: data.pesoEmbalagem,
        unidadeEmbalagem: data.unidadeEmbalagem,
        valorCusto: Money.create(data.valorCusto ?? 0),
        valorVenda: Money.create(data.valorVenda),
        margemCartao: data.margemCartao ?? 0,
        margemImposto: data.margemImposto ?? 0,
        margemOperacao: data.margemOperacao ?? 0,
        margemLucro: data.margemLucro ?? 0,
        diasRecompra: data.diasRecompra,
        estoqueMinimo: data.estoqueMinimo,
        descricao: data.descricao,
        imagemUrl: data.imagemUrl,
        ocultarCatalogo: data.ocultarCatalogo ?? false,
        categoriasAdicionais: normalizarCategoriasAdicionais(data.categoriasAdicionais, data.categoria),
        deletedAt: data.deletedAt,
      },
      data.id,
    )
  }

  get nome(): string { return this.props.nome }
  get sku(): string { return this.props.sku }
  get categoria(): string { return this.props.categoria }
  get especie(): string | undefined { return this.props.especie }
  get subCategoria(): string | undefined { return this.props.subCategoria }
  get faseDaVida(): string | undefined { return this.props.faseDaVida }
  get porte(): string | undefined { return this.props.porte }
  get sabor(): string | undefined { return this.props.sabor }
  get marca(): string | undefined { return this.props.marca }
  get fornecedor(): string | undefined { return this.props.fornecedor }
  get codigoBarras(): string | undefined { return this.props.codigoBarras }
  get semCodigoBarras(): boolean { return this.props.semCodigoBarras }
  get pesoEmbalagem(): number | undefined { return this.props.pesoEmbalagem }
  get unidadeEmbalagem(): string | undefined { return this.props.unidadeEmbalagem }
  get valorCusto(): number { return this.props.valorCusto.value }
  get valorVenda(): number { return this.props.valorVenda.value }
  get margemCartao(): number { return this.props.margemCartao }
  get margemImposto(): number { return this.props.margemImposto }
  get margemOperacao(): number { return this.props.margemOperacao }
  get margemLucro(): number { return this.props.margemLucro }
  get diasRecompra(): number | undefined { return this.props.diasRecompra }
  get estoqueMinimo(): number | undefined { return this.props.estoqueMinimo }
  get descricao(): string | undefined { return this.props.descricao }
  get imagemUrl(): string | undefined { return this.props.imagemUrl }
  get ocultarCatalogo(): boolean { return this.props.ocultarCatalogo }
  get categoriasAdicionais(): string[] { return this.props.categoriasAdicionais }
  get deletedAt(): Date | undefined { return this.props.deletedAt }
  get isActive(): boolean { return !this.props.deletedAt }

  get margemCalculada(): number {
    const venda = this.props.valorVenda.value
    if (venda === 0) return 0
    const custo = this.props.valorCusto.value
    return Math.round(((venda - custo) / venda) * 100 * 100) / 100
  }

  softDelete(): void {
    if (this.props.deletedAt) return
    this.props.deletedAt = new Date()
  }

  /** Nome do cadastro de fornecedor equivalente (specs/fornecedores/rules.md). */
  vincularFornecedor(nome: string): void {
    this.props.fornecedor = nome
  }

  update(fields: Partial<{
    nome: string
    categoria: string
    especie: string
    subCategoria: string
    faseDaVida: string
    porte: string
    sabor: string
    marca: string
    fornecedor: string
    codigoBarras: string | null
    semCodigoBarras: boolean
    pesoEmbalagem: number | null
    unidadeEmbalagem: string
    valorCusto: number
    valorVenda: number
    margemCartao: number
    margemImposto: number
    margemOperacao: number
    margemLucro: number
    diasRecompra: number
    estoqueMinimo: number | null
    descricao: string
    imagemUrl: string | null
    ocultarCatalogo: boolean
    categoriasAdicionais: string[]
  }>): void {
    if (fields.nome !== undefined) this.props.nome = fields.nome
    if (fields.categoria !== undefined) {
      if (!CATEGORIAS_VALIDAS.includes(fields.categoria as Categoria)) {
        throw new ValidationError('VALIDATION_ERROR', `Categoria inválida: ${fields.categoria}`)
      }
      this.props.categoria = fields.categoria as Categoria
    }
    if (fields.categoriasAdicionais !== undefined || fields.categoria !== undefined) {
      this.props.categoriasAdicionais = normalizarCategoriasAdicionais(
        fields.categoriasAdicionais ?? this.props.categoriasAdicionais,
        this.props.categoria,
      )
    }
    if (fields.valorCusto !== undefined) this.props.valorCusto = Money.create(fields.valorCusto)
    if (fields.valorVenda !== undefined) this.props.valorVenda = Money.create(fields.valorVenda)
    if (fields.especie !== undefined) this.props.especie = fields.especie
    if (fields.subCategoria !== undefined) this.props.subCategoria = fields.subCategoria
    if (fields.faseDaVida !== undefined) this.props.faseDaVida = fields.faseDaVida
    if (fields.porte !== undefined) this.props.porte = fields.porte
    if (fields.sabor !== undefined) this.props.sabor = fields.sabor
    if (fields.marca !== undefined) this.props.marca = fields.marca
    if (fields.fornecedor !== undefined) this.props.fornecedor = normalizarDistribuidora(fields.fornecedor)
    if (fields.codigoBarras !== undefined) this.props.codigoBarras = fields.codigoBarras ?? undefined
    if (fields.semCodigoBarras !== undefined) this.props.semCodigoBarras = fields.semCodigoBarras
    if (fields.pesoEmbalagem !== undefined) this.props.pesoEmbalagem = fields.pesoEmbalagem ?? undefined
    if (fields.unidadeEmbalagem !== undefined) this.props.unidadeEmbalagem = fields.unidadeEmbalagem
    if (fields.margemCartao !== undefined) this.props.margemCartao = fields.margemCartao
    if (fields.margemImposto !== undefined) this.props.margemImposto = fields.margemImposto
    if (fields.margemOperacao !== undefined) this.props.margemOperacao = fields.margemOperacao
    if (fields.margemLucro !== undefined) this.props.margemLucro = fields.margemLucro
    if (fields.diasRecompra !== undefined) this.props.diasRecompra = fields.diasRecompra
    if (fields.estoqueMinimo !== undefined) this.props.estoqueMinimo = fields.estoqueMinimo ?? undefined
    if (fields.descricao !== undefined) this.props.descricao = fields.descricao
    if (fields.imagemUrl !== undefined) this.props.imagemUrl = fields.imagemUrl ?? undefined
    if (fields.ocultarCatalogo !== undefined) this.props.ocultarCatalogo = fields.ocultarCatalogo
    this.updatedAt = new Date()
  }
}
