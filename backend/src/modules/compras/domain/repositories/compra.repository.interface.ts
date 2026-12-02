import type { Compra } from '../entities/compra.entity.js'
import type { Parcela } from '../parcelas.js'

/** Com filtro de mês, cada linha é uma parcela daquele mês; sem ele, é a despesa inteira. */
export interface CompraListada {
  compra: Compra
  parcela?: Parcela
}

export interface ICompraRepository {
  findById(id: string): Promise<Compra | null>
  findMany(params: {
    status?: string
    categoria?: string
    fornecedor?: string
    mes?: string
    page: number
    limit: number
  }): Promise<{ compras: CompraListada[]; total: number; totalValor: number }>
  save(compra: Compra): Promise<void>
  /** Grava só o status e o recebimento: total, itens e parcelas não mudam. */
  saveStatus(compra: Compra): Promise<void>
  delete(id: string): Promise<void>
}
