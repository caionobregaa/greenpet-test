import { describe, it, expect } from 'vitest'
import { calcularParcelas, validarParcelamento } from '@/modules/compras/domain/parcelas'
import { Compra } from '@/modules/compras/domain/entities/compra.entity'

// specs/compras/spec-v4.md — parcelamento no cartão de crédito

const datas = (compra: string, n: number) =>
  calcularParcelas(100, new Date(compra), n).map((p) => p.data.toISOString().slice(0, 10))

describe('calcularParcelas', () => {
  it('a 1ª fica na data da compra e os centavos que sobram ficam nela', () => {
    expect(calcularParcelas(100, new Date('2026-12-10'), 3).map((p) => p.valor)).toEqual([33.34, 33.33, 33.33])
    expect(datas('2026-12-10', 3)).toEqual(['2026-12-10', '2027-01-10', '2027-02-10'])
  })

  it('usa o último dia quando o mês não tem o dia da compra, sem perder o dia nos seguintes', () => {
    expect(datas('2027-01-31', 4)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30'])
    expect(datas('2028-01-30', 2)).toEqual(['2028-01-30', '2028-02-29'])
  })

  it('em 1x mantém exatamente a data e o valor', () => {
    const data = new Date('2026-09-30T23:30:00Z')
    expect(calcularParcelas(12.34, data, 1)).toEqual([{ numero: 1, data, valor: 12.34 }])
  })

  it('a soma é sempre igual ao total, com uma parcela em cada mês', () => {
    for (const total of [0.24, 19.99, 100, 1234.57, 99999.99]) {
      for (let n = 1; n <= 24; n++) {
        const p = calcularParcelas(total, new Date('2026-08-31'), n)
        expect(p.reduce((s, x) => s + Math.round(x.valor * 100), 0)).toBe(Math.round(total * 100))
        expect(new Set(p.map((x) => x.data.toISOString().slice(0, 7))).size).toBe(n)
        expect(p.every((x) => x.valor >= 0.01)).toBe(true)
      }
    }
  })
})

describe('validarParcelamento', () => {
  it.each([[0, 'Cartão Crédito', 10], [25, 'Cartão Crédito', 10], [1.5, 'Cartão Crédito', 10], [2, 'Boleto', 10], [2, undefined, 10], [3, 'Cartão Crédito', 0.02]])(
    'recusa %s parcela(s) em %s com total %s',
    (n, forma, total) => expect(() => validarParcelamento(n, forma, total)).toThrow(),
  )

  it('aceita 1x em qualquer forma e o limite no cartão', () => {
    expect(() => validarParcelamento(1, undefined, 0)).not.toThrow()
    expect(() => validarParcelamento(24, 'Cartão Crédito', 0.24)).not.toThrow()
  })
})

describe('Compra parcelada', () => {
  const nova = (extra = {}) => Compra.create({
    fornecedor: 'Loja', categoria: 'Marketing', dataPedido: new Date('2026-12-10'), formaPag: 'Cartão Crédito', parcelas: 3, totalManual: 90, itens: [], ...extra,
  })

  it('trocar a forma de pagamento volta para 1x', () => {
    const c = nova()
    c.update({ formaPag: 'Pix' })
    expect([c.parcelas, c.listaParcelas.map((p) => p.valor)]).toEqual([1, [90]])
  })

  it('despesa sem itens mantém ou troca o total, mas não zera', () => {
    const c = nova()
    c.update({ itens: [] })
    expect(c.total).toBe(90)
    c.update({ itens: [], totalManual: 30 })
    expect(c.listaParcelas.map((p) => p.valor)).toEqual([10, 10, 10])
  })

  it('com itens o total é a soma deles; tirar todos sem informar valor é recusado se parcelada', () => {
    const c = nova({ itens: [{ nome: 'Ração', qtd: 2, valorUnitario: 50 }] })
    c.update({ totalManual: 5 })
    expect(c.total).toBe(100)
    expect(() => c.update({ itens: [] })).toThrow()
  })
})
