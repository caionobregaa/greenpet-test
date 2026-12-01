import { describe, it, expect } from 'vitest'
import { cnpjValido, correspondeBusca, limparCnpj, normalizarSite } from '@/modules/fornecedores/domain/fornecedor'
import { CreateFornecedorSchema, UpdateFornecedorSchema } from '@/modules/fornecedores/infrastructure/http/fornecedores.schema'
import { chaveFornecedor, ehDistribuidoraOficial, nomeDeFornecedorValido } from '@/shared/domain/distribuidoras'

// specs/fornecedores/spec-v1.md e rules.md

describe('CNPJ', () => {
  it.each(['11.222.333/0001-81', '11222333000181', '12.ABC.345/01DE-35', '12abc34501de35'])('aceita %s', (cnpj) => {
    expect(cnpjValido(cnpj)).toBe(true)
  })

  it.each([
    '11.222.333/0001-82', '11.222.333/0001-91', '12.ABC.345/01DE-36', '12ABC34501DEAB',
    '00000000000000', '11111111111111', '1122233300018', '112223330001811', '11_222_333_0001_81', '',
  ])('recusa "%s"', (cnpj) => {
    expect(cnpjValido(cnpj)).toBe(false)
  })

  it('é guardado sem pontuação e em maiúsculas', () => {
    expect(limparCnpj('12.abc.345/01de-35')).toBe('12ABC34501DE35')
  })
})

describe('Site', () => {
  it('completa com https e mantém http', () => {
    expect(normalizarSite('www.market.com.br')).toBe('https://www.market.com.br/')
    expect(normalizarSite('http://market.com.br/loja')).toBe('http://market.com.br/loja')
  })

  it.each(['javascript:alert(1)', 'ftp://market.com.br', 'javascript://market.com.br/%0aalert(1)', 'mailto:a@market.com.br', 'market', 'a b.com'])(
    'recusa %s',
    (site) => expect(normalizarSite(site)).toBeNull(),
  )
})

describe('Nome equivalente', () => {
  it('ignora maiúscula, acento, espaço e pontuação, e aplica as variações oficiais', () => {
    expect(chaveFornecedor(' Zé-Pet ')).toBe(chaveFornecedor('ZE PET'))
    expect(chaveFornecedor('Basso')).toBe(chaveFornecedor('BASSO PANCOTTE'))
    expect(chaveFornecedor('Amazon Prime')).not.toBe(chaveFornecedor('AMAZON'))
  })

  it('reconhece as oficiais e os nomes que não são fornecedor', () => {
    expect(ehDistribuidoraOficial('Dunorte Distribuidora')).toBe(true)
    expect(ehDistribuidoraOficial('central pec')).toBe(true)
    expect(ehDistribuidoraOficial('Amazon Prime')).toBe(false)
    expect(['', '  ', '---', 'Produtos Pets', 'PRODUTOS-PETS'].filter(nomeDeFornecedorValido)).toEqual([])
  })
})

describe('Busca', () => {
  const f = { nome: 'ZÉ PET', razaoSocial: 'Comércio Ração Ltda', contato: 'João', cnpj: '12ABC34501DE35' }

  it.each(['ze', 'COMERCIO RACAO', 'joao', '12.ABC.345', '12abc34501de35', ' '])('encontra por "%s"', (b) => {
    expect(correspondeBusca(f, b)).toBe(true)
  })

  it('não encontra o que não existe, nem por pontuação solta', () => {
    expect(correspondeBusca(f, 'market')).toBe(false)
    expect(correspondeBusca(f, '.-/')).toBe(false)
  })
})

describe('Dados enviados', () => {
  it('limpa a pontuação, apaga campo vazio e não mexe no que não foi enviado', () => {
    expect(UpdateFornecedorSchema.parse({
      cnpj: '11.222.333/0001-81', telefone: '(92) 99123-4567', cep: '69000-000', uf: 'am', email: ' a@b.com ', obs: '  ', contato: null,
    })).toEqual({
      cnpj: '11222333000181', telefone: '92991234567', cep: '69000000', uf: 'AM', email: 'a@b.com', obs: null, contato: null,
    })
    expect(CreateFornecedorSchema.parse({ nome: ' Zé Pet ' })).toEqual({ nome: 'Zé Pet' })
  })

  it.each([
    [{}], [{ nome: ' ' }], [{ nome: null }], [{ nome: '---' }], [{ nome: 'produtos pets' }],
    [{ nome: 'A', cnpj: '123' }], [{ nome: 'A', email: 'x' }], [{ nome: 'A', telefone: '9912' }], [{ nome: 'A', telefone: '92991234567 ramal 2' }],
    [{ nome: 'A', site: 'javascript:alert(1)' }], [{ nome: 'A', cep: '123' }], [{ nome: 'A', uf: 'XX' }], [{ nome: 'A'.repeat(121) }],
  ])('recusa %j', (dados) => {
    expect(CreateFornecedorSchema.safeParse(dados).success).toBe(false)
  })
})
