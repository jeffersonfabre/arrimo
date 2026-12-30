import { r2, soma, diasEntre, somaMeses, somaDias } from './util.ts'

/* Tabelas públicas. INSS e IRRF: valores de 2026. A portaria do INSS de 2027 sai em janeiro;
   ao ser publicada, troque aqui. O salário mínimo de 2027 é o do Decreto 13.219/2026. */
export const INSS = [[1621, 0.075], [2902.84, 0.09], [4354.27, 0.12], [8475.55, 0.14]]
export const IRRF = [[2428.8, 0, 0], [2826.65, 0.075, 182.16], [3751.05, 0.15, 394.16], [4664.68, 0.225, 675.49], [Infinity, 0.275, 908.73]]
export const DEPENDENTE = 189.59, SIMPLIFICADO = 607.2
export const salarioMinimo = (ano: number) => (ano >= 2027 ? 1743 : 1621)

export const inss = (base: number) => {
  let v = 0, piso = 0
  for (const [teto, aliq] of INSS) { if (base > piso) v += (Math.min(base, teto) - piso) * aliq; piso = teto }
  return r2(v)
}
/** IRRF mensal com o desconto mais vantajoso e a redução da Lei 15.270/2025. */
export const irrf = (rendimento: number, previdencia: number, dependentes = 0) => {
  const base = Math.max(0, rendimento - Math.max(previdencia + dependentes * DEPENDENTE, SIMPLIFICADO))
  const [, aliq, ded] = IRRF.find(([teto]) => base <= teto)
  let v = Math.max(0, base * aliq - ded)
  if (rendimento <= 5000) v -= Math.min(v, 312.89)
  else if (rendimento <= 7350) v -= Math.min(v, 978.62 - 0.133145 * rendimento)
  return r2(Math.max(0, v))
}

export type Rubrica = { nome: string; valor: number; tipo: 'P' | 'D' }
const fechar = (rubricas: Rubrica[], fgts: number) => {
  const l = rubricas.filter((x) => x.valor > 0)
  const proventos = soma(l.filter((x) => x.tipo === 'P'), (x) => x.valor), descontos = soma(l.filter((x) => x.tipo === 'D'), (x) => x.valor)
  return { rubricas: l, proventos, descontos, liquido: r2(proventos - descontos), fgts: r2(fgts) }
}
const horaDe = (salario: number, jornada = 220) => salario / jornada

export const folhaMensal = (f: { salario: number; dependentes?: number; jornada?: number }, v: { extras50?: number; extras100?: number; faltas?: number; adiantamento?: number; outros?: number } = {}) => {
  const h = horaDe(f.salario, f.jornada)
  const e50 = r2((v.extras50 || 0) * h * 1.5), e100 = r2((v.extras100 || 0) * h * 2), faltas = r2((v.faltas || 0) * (f.salario / 30))
  const trib = r2(Math.max(0, f.salario + e50 + e100 + (v.outros || 0) - faltas)), prev = inss(trib)
  return fechar([
    { nome: 'Salário', valor: f.salario, tipo: 'P' }, { nome: 'Horas extras 50%', valor: e50, tipo: 'P' }, { nome: 'Horas extras 100%', valor: e100, tipo: 'P' },
    { nome: 'Outros proventos', valor: v.outros || 0, tipo: 'P' }, { nome: 'Faltas', valor: faltas, tipo: 'D' },
    { nome: 'INSS', valor: prev, tipo: 'D' }, { nome: 'IRRF', valor: irrf(trib, prev, f.dependentes), tipo: 'D' }, { nome: 'Adiantamento', valor: v.adiantamento || 0, tipo: 'D' },
  ], trib * 0.08)
}

export const ferias = (salario: number, dias = 30, abono = 0, dependentes = 0) => {
  if (dias + abono > 30 || abono > 10) throw Error('Gozo e abono somam no máximo 30 dias, com até 10 de abono')
  const gozo = r2((salario / 30) * dias), terco = r2(gozo / 3), ab = r2((salario / 30) * abono), prev = inss(gozo + terco)
  return fechar([
    { nome: `Férias (${dias} dias)`, valor: gozo, tipo: 'P' }, { nome: 'Um terço', valor: terco, tipo: 'P' },
    { nome: `Abono (${abono} dias)`, valor: ab, tipo: 'P' }, { nome: 'Um terço do abono', valor: r2(ab / 3), tipo: 'P' },
    { nome: 'INSS', valor: prev, tipo: 'D' }, { nome: 'IRRF', valor: irrf(gozo + terco, prev, dependentes), tipo: 'D' },
  ], (gozo + terco) * 0.08)
}

export const decimo = (salario: number, meses = 12, dependentes = 0, adiantado = 0) => {
  const bruto = r2((salario / 12) * meses), prev = inss(bruto)
  return fechar([
    { nome: `13º (${meses}/12)`, valor: bruto, tipo: 'P' }, { nome: '1ª parcela já paga', valor: adiantado, tipo: 'D' },
    { nome: 'INSS', valor: prev, tipo: 'D' }, { nome: 'IRRF', valor: irrf(bruto, prev, dependentes), tipo: 'D' },
  ], bruto * 0.08)
}

/** Meses com 15 dias ou mais trabalhados, contados entre duas datas (inclusive). */
export const avos = (de: string, ate: string) => {
  if (ate < de) return 0
  let n = 0, ini = de
  for (;;) { const prox = somaMeses(de, n + 1); if (prox > somaDias(ate, 1)) break; n++; ini = prox }
  return n + (diasEntre(ini, ate) + 1 >= 15 ? 1 : 0)
}
const avosDoAno = (de: string, ate: string) => {
  let n = 0
  for (let c = de.slice(0, 7); c <= ate.slice(0, 7); c = somaMeses(c, 1)) {
    const a = c === de.slice(0, 7) ? +de.slice(8) : 1, fim = c === ate.slice(0, 7) ? +ate.slice(8) : new Date(+c.slice(0, 4), +c.slice(5), 0).getDate()
    if (fim - a + 1 >= 15) n++
  }
  return n
}
export const MOTIVOS = ['Sem justa causa', 'Pedido de demissão', 'Acordo', 'Justa causa'] as const
export const rescisao = (e: { salario: number; admissao: string; saida: string; motivo: (typeof MOTIVOS)[number]; avisoIndenizado: boolean; feriasVencidas: number; saldoFgts: number; dependentes?: number }) => {
  if (e.saida < e.admissao) throw Error('A saída é anterior à admissão')
  const anos = Math.floor(avosCheios(e.admissao, e.saida) / 12), dia = e.salario / 30, justa = e.motivo === 'Justa causa'
  const diasAviso = Math.min(90, 30 + anos * 3)
  const paga = e.avisoIndenizado && (e.motivo === 'Sem justa causa' || e.motivo === 'Acordo')
  const aviso = paga ? r2(dia * diasAviso * (e.motivo === 'Acordo' ? 0.5 : 1)) : 0
  const projetada = paga ? somaDias(e.saida, diasAviso) : e.saida
  // Mês cheio vale o salário inteiro, tenha 28, 30 ou 31 dias.
  const ultimo = new Date(+e.saida.slice(0, 4), +e.saida.slice(5, 7), 0).getDate(), d = +e.saida.slice(8)
  const inicio = e.admissao.slice(0, 7) === e.saida.slice(0, 7) ? +e.admissao.slice(8) : 1
  const saldo = inicio === 1 && d === ultimo ? e.salario : r2(dia * Math.min(30, d - inicio + 1))
  const jan = projetada.slice(0, 4) + '-01-01'
  const m13 = justa ? 0 : avosDoAno(e.admissao > jan ? e.admissao : jan, projetada)
  const aquisitivo = somaMeses(e.admissao, Math.floor(avosCheios(e.admissao, projetada) / 12) * 12)
  const mFer = justa ? 0 : Math.min(12, avos(aquisitivo, projetada))
  const d13 = r2((e.salario / 12) * m13), prop = r2((e.salario / 12) * mFer), venc = r2(e.salario * e.feriasVencidas)
  const iS = inss(saldo), i13 = inss(d13), fgtsMes = r2((saldo + d13 + aviso) * 0.08)
  const multa = r2((e.saldoFgts + fgtsMes) * (e.motivo === 'Sem justa causa' ? 0.4 : e.motivo === 'Acordo' ? 0.2 : 0))
  return {
    ...fechar([
      { nome: 'Saldo de salário', valor: saldo, tipo: 'P' }, { nome: `Aviso indenizado (${diasAviso} dias)`, valor: aviso, tipo: 'P' },
      { nome: `13º proporcional (${m13}/12)`, valor: d13, tipo: 'P' }, { nome: 'Férias vencidas', valor: venc, tipo: 'P' },
      { nome: `Férias proporcionais (${mFer}/12)`, valor: prop, tipo: 'P' }, { nome: 'Um terço de férias', valor: r2((venc + prop) / 3), tipo: 'P' },
      { nome: 'INSS do saldo', valor: iS, tipo: 'D' }, { nome: 'INSS do 13º', valor: i13, tipo: 'D' },
      { nome: 'IRRF do saldo', valor: irrf(saldo, iS, e.dependentes), tipo: 'D' }, { nome: 'IRRF do 13º', valor: irrf(d13, i13, e.dependentes), tipo: 'D' },
    ], fgtsMes), multa, diasAviso, projetada,
  }
}
const avosCheios = (de: string, ate: string) => { let n = 0; while (somaMeses(de, n + 1) <= somaDias(ate, 1)) n++; return n }

/* Simples Nacional: LC 123/2006, com a redação da LC 214/2025 para 2027 e 2028 (só a 6ª faixa muda). */
const FAIXAS = [180000, 360000, 720000, 1800000, 3600000, 4800000]
const ANEXOS: Record<string, { aliq: number[]; ded: number[]; sexta2027: number }> = {
  I: { aliq: [0.04, 0.073, 0.095, 0.107, 0.143, 0.19], ded: [0, 5940, 13860, 22500, 87300, 378000], sexta2027: 0.189 },
  II: { aliq: [0.045, 0.078, 0.1, 0.112, 0.147, 0.3], ded: [0, 5940, 13860, 22500, 85500, 720000], sexta2027: 0.299 },
  III: { aliq: [0.06, 0.112, 0.135, 0.16, 0.21, 0.33], ded: [0, 9360, 17640, 35640, 125640, 648000], sexta2027: 0.329 },
  IV: { aliq: [0.045, 0.09, 0.102, 0.14, 0.22, 0.33], ded: [0, 8100, 12420, 39780, 183780, 828000], sexta2027: 0.329 },
  V: { aliq: [0.155, 0.18, 0.195, 0.205, 0.23, 0.305], ded: [0, 4500, 9900, 17100, 62100, 540000], sexta2027: 0.304 },
}
export const LIMITE_SIMPLES = 4800000, SUBLIMITE = 3600000
export const simples = (e: { anexo: string; rbt12: number; receita: number; folha12?: number; ano: number }) => {
  if (e.rbt12 > LIMITE_SIMPLES) throw Error('Receita de 12 meses acima do limite do Simples (R$ 4,8 milhões)')
  const fatorR = e.rbt12 > 0 ? (e.folha12 || 0) / e.rbt12 : 0
  const anexo = e.anexo === 'V' && fatorR >= 0.28 ? 'III' : e.anexo
  const t = ANEXOS[anexo], i = Math.max(0, FAIXAS.findIndex((f) => e.rbt12 <= f))
  const nominal = i === 5 && e.ano >= 2027 ? t.sexta2027 : t.aliq[i]
  const efetiva = e.rbt12 > 0 ? (e.rbt12 * nominal - t.ded[i]) / e.rbt12 : t.aliq[0]
  return { anexo, faixa: i + 1, nominal, efetiva, fatorR, das: r2(e.receita * efetiva), acimaSublimite: e.rbt12 > SUBLIMITE }
}

/** Comparação só de tributos federais sobre o consumo: PIS/Cofins até 2026 e CBS (10,4%) + IBS (0,1%) em 2027. */
export const reforma = (e: { receita: number; compras: number; regime: 'Lucro Presumido' | 'Lucro Real' }) => {
  const antes = e.regime === 'Lucro Real' ? r2(Math.max(0, (e.receita - e.compras) * 0.0925)) : r2(e.receita * 0.0365)
  const debito = r2(e.receita * 0.105), credito = r2(e.compras * 0.105)
  return { antes, debito, credito, depois: r2(Math.max(0, debito - credito)), saldoCredor: r2(Math.max(0, credito - debito)) }
}
