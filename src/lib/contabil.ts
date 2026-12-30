import { r2, soma } from './util.ts'
export const PLANO: [string, string][] = [
  ['1', 'Ativo'], ['1.1', 'Circulante'], ['1.1.1', 'Caixa e bancos'], ['1.1.2', 'Clientes a receber'], ['1.1.3', 'Estoques'], ['1.2', 'Não circulante'], ['1.2.1', 'Imobilizado'],
  ['2', 'Passivo e patrimônio'], ['2.1', 'Circulante'], ['2.1.1', 'Fornecedores e contas a pagar'], ['2.1.2', 'Salários e encargos a pagar'], ['2.1.3', 'Impostos a recolher'], ['2.3', 'Patrimônio líquido'], ['2.3.1', 'Capital social'],
  ['3', 'Receitas'], ['3.1.1', 'Venda de mercadorias'], ['3.1.2', 'Prestação de serviços'], ['3.1.3', 'Outras receitas'],
  ['4', 'Custos e despesas'], ['4.1.1', 'Custo das mercadorias'], ['4.2.1', 'Pessoal'], ['4.2.2', 'Aluguel e ocupação'], ['4.2.3', 'Administrativas'], ['4.2.4', 'Impostos'], ['4.2.5', 'Financeiras e descontos'], ['4.2.6', 'Perdas de estoque'],
]
export const nomeConta = (c: string) => PLANO.find((x) => x[0] === c)?.[1] || c
export const analiticas = PLANO.filter(([c]) => c.split('.').length === 3)
export const CATEGORIAS = {
  receber: { 'Venda de mercadorias': '3.1.1', Serviços: '3.1.2', 'Outras receitas': '3.1.3' } as Record<string, string>,
  pagar: { 'Compra de mercadorias': '1.1.3', Pessoal: '4.2.1', 'Aluguel e ocupação': '4.2.2', Administrativas: '4.2.3', Impostos: '4.2.4', Financeiras: '4.2.5', Imobilizado: '1.2.1' } as Record<string, string>,
}
export type Lanc = { data: string; debito: string; credito: string; valor: number; empresaId: string }

export const balancete = (l: Lanc[], de: string, ate: string) => {
  const m = new Map<string, { anterior: number; debito: number; credito: number }>()
  const pos = (c: string) => { if (!m.has(c)) m.set(c, { anterior: 0, debito: 0, credito: 0 }); return m.get(c) }
  for (const x of l) {
    if (x.data > ate) continue
    for (const [c, s] of [[x.debito, 1], [x.credito, -1]] as [string, number][]) {
      const partes = c.split('.')
      // soma na conta e em todas as contas acima dela
      for (let i = 1; i <= partes.length; i++) {
        const cod = partes.slice(0, i).join('.')
        if (!PLANO.some((p) => p[0] === cod)) continue
        const o = pos(cod)
        if (x.data < de) o.anterior += s * x.valor; else if (s > 0) o.debito += x.valor; else o.credito += x.valor
      }
    }
  }
  return PLANO.filter(([c]) => m.has(c)).map(([codigo, nome]) => { const o = m.get(codigo); return { codigo, nome, anterior: r2(o.anterior), debito: r2(o.debito), credito: r2(o.credito), saldo: r2(o.anterior + o.debito - o.credito) } })
}
/** Resultado do período por competência. */
export const dre = (l: Lanc[], de: string, ate: string) => {
  const s = (c: string) => r2(soma(l.filter((x) => x.data >= de && x.data <= ate && x.credito.startsWith(c)), (x) => x.valor) - soma(l.filter((x) => x.data >= de && x.data <= ate && x.debito.startsWith(c)), (x) => x.valor))
  const receita = r2(s('3.1.1') + s('3.1.2')), custo = -s('4.1.1'), despesas = ['4.2.1', '4.2.2', '4.2.3', '4.2.4', '4.2.5', '4.2.6'].map((c) => ({ codigo: c, nome: nomeConta(c), valor: -s(c) }))
  const bruto = r2(receita - custo), outras = s('3.1.3'), total = soma(despesas, (d) => d.valor)
  return { mercadorias: s('3.1.1'), servicos: s('3.1.2'), receita, custo, bruto, despesas, totalDespesas: total, outras, lucro: r2(bruto - total + outras) }
}
export const balanco = (l: Lanc[], ate: string) => {
  const b = balancete(l, '0000-01-01', ate), v = (c: string) => b.find((x) => x.codigo === c)?.saldo || 0
  const lucro = r2(-(v('3') + v('4')))
  return { ativo: v('1'), passivo: r2(-v('2')), lucro, fecha: Math.abs(v('1') + v('2') - lucro) < 0.01, contas: b.filter((x) => /^[12]/.test(x.codigo)) }
}
