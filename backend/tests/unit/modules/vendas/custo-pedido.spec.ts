import { describe, it, expect } from 'vitest'
import { Venda } from '@/modules/vendas/domain/entities/venda.entity'
import { manterCustoDoPedido } from '@/modules/vendas/application/use-cases/update-venda.use-case'

// specs/vendas/spec-v8.md — custo do produto só neste pedido
const venda = () => Venda.create({
  clienteId: 'c1', formaPag: 'Pix',
  itens: [
    { id: 'i1', produtoId: 'p1', nome: 'Ração', qtd: 1, valorUnitario: 100 },
    { id: 'i2', nome: 'Banho avulso', qtd: 1, valorUnitario: 50 },
  ],
})

describe('Venda.definirCustoItem', () => {
  it('grava o custo do item com 2 casas e null volta ao custo do produto', () => {
    const v = venda()
    expect(v.definirCustoItem('i1', 42.555)).toBe(true)
    expect(v.itens[0].custoUnitario).toBe(42.56)
    v.definirCustoItem('i1', null)
    expect(v.itens[0].custoUnitario).toBeUndefined()
  })

  it('item avulso também aceita custo; zero é válido', () => {
    const v = venda()
    v.definirCustoItem('i2', 0)
    expect(v.itens[1].custoUnitario).toBe(0)
  })

  it('custo negativo é recusado e item inexistente retorna false', () => {
    const v = venda()
    expect(() => v.definirCustoItem('i1', -1)).toThrow(/negativo/)
    expect(v.definirCustoItem('nao-existe', 10)).toBe(false)
  })

  it('não muda preço nem total da venda', () => {
    const v = venda()
    v.definirCustoItem('i1', 300)
    expect(v.total).toBe(150)
  })
})

describe('manterCustoDoPedido (editar a venda)', () => {
  const antigos = Venda.create({
    clienteId: 'c1', formaPag: 'Pix',
    itens: [
      { id: 'a', produtoId: 'p1', nome: 'Ração', qtd: 1, valorUnitario: 100, custoUnitario: 80 },
      { id: 'b', nome: 'Banho avulso', qtd: 1, valorUnitario: 50, custoUnitario: 20 },
      { id: 'c', produtoId: 'p2', nome: 'Areia', qtd: 1, valorUnitario: 30 },
    ],
  }).itens

  it('itens que continuam (mesmo produto ou mesmo nome avulso) mantêm o custo', () => {
    const r = manterCustoDoPedido([
      { produtoId: 'p1', nome: 'Ração', qtd: 3, valorUnitario: 100 },
      { nome: 'Banho avulso', qtd: 1, valorUnitario: 50 },
      { produtoId: 'p2', nome: 'Areia', qtd: 1, valorUnitario: 30 },
      { produtoId: 'p3', nome: 'Petisco', qtd: 1, valorUnitario: 10 },
    ], antigos)
    expect(r.map((i) => i.custoUnitario)).toEqual([80, 20, undefined, undefined])
  })

  it('o mesmo custo não é reaproveitado por dois itens novos do mesmo produto', () => {
    const r = manterCustoDoPedido([
      { produtoId: 'p1', nome: 'Ração', qtd: 1, valorUnitario: 100 },
      { produtoId: 'p1', nome: 'Ração', qtd: 1, valorUnitario: 100 },
    ], antigos)
    expect(r.map((i) => i.custoUnitario)).toEqual([80, undefined])
  })

  it('custo informado explicitamente prevalece', () => {
    const r = manterCustoDoPedido([{ produtoId: 'p1', nome: 'Ração', qtd: 1, valorUnitario: 100, custoUnitario: 95 }], antigos)
    expect(r[0].custoUnitario).toBe(95)
  })
})
