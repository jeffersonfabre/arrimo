import { r2, soma, uid, hoje, agora, somaDias, somaMeses, parcelar, noMes, diaUtil, diasEntre, diasNoMes, compBR, dataBR, real } from './util.ts'
import { CATEGORIAS } from './contabil.ts'
import { folhaMensal, simples, LIMITE_SIMPLES } from './fiscal.ts'
import type { lerNfe } from './nfe.ts'

/** Todas as regras do sistema: recebem os dados, conferem e alteram. Um erro cancela a operação inteira. */
export type Db = Record<string, any> & { config: any }
export const PROPRIA = 'propria'
const achar = (db: Db, tabela: string, id: string) => { const x = db[tabela].find((i: any) => i.id === id); if (!x) throw Error('Registro não encontrado'); return x }
const exigir = (ok: any, msg: string) => { if (!ok) throw Error(msg) }
export const proximo = (db: Db, tabela: string) => db[tabela].reduce((m: number, x: any) => Math.max(m, x.numero || 0), 0) + 1
export const produto = (db: Db, id: string) => achar(db, 'produtos', id)
export const totalItens = (itens: any[]) => soma(itens, (i) => r2(i.qtd * i.preco))
export const totalPedido = (p: any) => r2(totalItens(p.itens) - (p.desconto || 0))
export const totalOs = (o: any) => r2(totalItens(o.itens) + (o.maoDeObra || 0))

const conferirItens = (itens: any[]) => {
  exigir(itens?.length, 'Inclua pelo menos um item')
  exigir(itens.every((i) => i.produtoId && i.qtd > 0 && i.preco >= 0), 'Confira produto, quantidade e preço de cada item')
}

/* ---------- Contabilidade ---------- */
export const lancar = (db: Db, l: { data: string; debito: string; credito: string; valor: number; historico: string; origem?: string; empresaId?: string }) => {
  if (r2(l.valor) === 0) return
  exigir(l.valor > 0, 'O valor do lançamento precisa ser positivo')
  exigir(l.debito !== l.credito, 'Débito e crédito precisam ser contas diferentes')
  db.lancamentos.push({ id: uid(), empresaId: PROPRIA, origem: 'manual', ...l, valor: r2(l.valor) })
}
const desfazer = (db: Db, origem: string, data = hoje()) => {
  for (const l of db.lancamentos.filter((x: any) => x.origem === origem)) lancar(db, { data, debito: l.credito, credito: l.debito, valor: l.valor, historico: 'Estorno: ' + l.historico, origem: origem + ':estorno' })
}

/* ---------- Financeiro ---------- */
export const movBanco = (db: Db, m: { bancoId: string; data: string; valor: number; descricao: string; contaId?: string; origem?: string }) => {
  achar(db, 'bancos', m.bancoId)
  if (r2(m.valor) === 0) return
  const n = { id: uid(), conciliado: false, ...m, valor: r2(m.valor) }; db.movBanco.push(n); return n
}
export const saldoBanco = (db: Db, id: string, ate = '9999') => r2(achar(db, 'bancos', id).saldoInicial + soma(db.movBanco.filter((m: any) => m.bancoId === id && m.data <= ate), (m) => m.valor))

export const criarConta = (db: Db, c: { tipo: 'receber' | 'pagar'; descricao: string; valor: number; vencimento: string; categoria: string; emissao?: string; pessoaId?: string; origem?: string }, contabilizar = true) => {
  exigir(c.valor > 0, 'Informe um valor maior que zero'); exigir(c.vencimento, 'Informe o vencimento'); exigir(c.descricao, 'Informe a descrição')
  const conta = CATEGORIAS[c.tipo][c.categoria]; exigir(conta, 'Escolha a categoria')
  const n = { id: uid(), emissao: hoje(), status: 'Aberta', origem: 'manual', ...c, valor: r2(c.valor) }
  db.contas.push(n)
  if (contabilizar) lancar(db, { data: n.emissao, debito: c.tipo === 'receber' ? '1.1.2' : conta, credito: c.tipo === 'receber' ? conta : '2.1.1', valor: n.valor, historico: n.descricao, origem: 'conta:' + n.id })
  return n
}
export const recorrente = (db: Db, c: any, vezes: number) => { for (let i = 0; i < vezes; i++) criarConta(db, { ...c, descricao: vezes > 1 ? `${c.descricao} (${i + 1}/${vezes})` : c.descricao, vencimento: somaMeses(c.vencimento, i), emissao: i ? noMes(somaMeses(c.vencimento, i).slice(0, 7), 1) : c.emissao || hoje() }) }

/** Baixa total, parcial (gera o restante em aberto) ou com juros (o excedente vira receita ou despesa financeira). */
export const baixarConta = (db: Db, id: string, b: { data: string; bancoId: string; valor: number }) => {
  const c = achar(db, 'contas', id), entra = c.tipo === 'receber'
  exigir(c.status === 'Aberta', 'Esta conta já foi baixada ou cancelada'); exigir(b.valor > 0, 'Informe o valor da baixa'); exigir(b.data, 'Informe a data da baixa')
  const resto = r2(c.valor - b.valor), principal = Math.min(c.valor, r2(b.valor))
  if (resto > 0) { db.contas.push({ ...c, id: uid(), valor: resto, descricao: c.descricao.replace(/ \(restante\)$/, '') + ' (restante)' }); c.valor = principal }
  Object.assign(c, { status: 'Baixada', dataBaixa: b.data, bancoId: b.bancoId, valorPago: r2(b.valor) })
  const m = movBanco(db, { bancoId: b.bancoId, data: b.data, valor: entra ? b.valor : -b.valor, descricao: c.descricao, contaId: c.id })
  const origem = 'baixa:' + c.id
  lancar(db, { data: b.data, debito: entra ? '1.1.1' : '2.1.1', credito: entra ? '1.1.2' : '1.1.1', valor: principal, historico: (entra ? 'Recebimento: ' : 'Pagamento: ') + c.descricao, origem })
  if (resto < 0) lancar(db, { data: b.data, debito: entra ? '1.1.1' : '4.2.5', credito: entra ? '3.1.3' : '1.1.1', valor: -resto, historico: 'Juros: ' + c.descricao, origem })
  return m
}
export const estornarBaixa = (db: Db, id: string) => {
  const c = achar(db, 'contas', id); exigir(c.status === 'Baixada', 'A conta não está baixada')
  exigir(!db.movBanco.some((m: any) => m.contaId === id && m.conciliado), 'O movimento já foi conciliado com o extrato; desfaça a conciliação antes')
  db.movBanco = db.movBanco.filter((m: any) => m.contaId !== id)
  desfazer(db, 'baixa:' + id); db.lancamentos.forEach((l: any) => { if (l.origem === 'baixa:' + id) l.origem += ':estornada' })
  Object.assign(c, { status: 'Aberta', dataBaixa: undefined, bancoId: undefined, valorPago: undefined })
}
export const cancelarConta = (db: Db, id: string) => {
  const c = achar(db, 'contas', id); exigir(c.status === 'Aberta', 'Só é possível cancelar conta em aberto')
  exigir(c.origem === 'manual', 'Esta conta veio de outro módulo; cancele por lá')
  // estorna o valor em aberto, que pode ser só o restante de uma baixa parcial
  const conta = CATEGORIAS[c.tipo as 'pagar'][c.categoria], entra = c.tipo === 'receber'
  lancar(db, { data: hoje(), debito: entra ? conta : '2.1.1', credito: entra ? '1.1.2' : conta, valor: c.valor, historico: 'Cancelamento: ' + c.descricao, origem: 'cancela:' + id })
  c.status = 'Cancelada'
}
export const transferir = (db: Db, de: string, para: string, valor: number, data: string) => {
  exigir(de !== para, 'Escolha contas diferentes'); exigir(valor > 0, 'Informe o valor')
  movBanco(db, { bancoId: de, data, valor: -valor, descricao: 'Transferência enviada' }); movBanco(db, { bancoId: para, data, valor, descricao: 'Transferência recebida' })
}
export const importarExtrato = (db: Db, bancoId: string, linhas: any[]) => {
  achar(db, 'bancos', bancoId)
  let n = 0
  for (const l of linhas) {
    if (l.fitid && db.extrato.some((x: any) => x.bancoId === bancoId && x.fitid === l.fitid)) continue
    db.extrato.push({ id: uid(), bancoId, movId: null, ...l }); n++
  }
  return n
}
export const conciliar = (db: Db, extratoId: string, par: { movId?: string; contaId?: string }) => {
  const e = achar(db, 'extrato', extratoId); exigir(!e.movId, 'Linha já conciliada')
  const m = par.contaId ? baixarConta(db, par.contaId, { data: e.data, bancoId: e.bancoId, valor: Math.abs(e.valor) }) : achar(db, 'movBanco', par.movId)
  exigir(!m.conciliado && m.bancoId === e.bancoId && Math.abs(m.valor - e.valor) < 0.005, 'O movimento não combina com esta linha')
  m.conciliado = true; e.movId = m.id
}
export const lancarDoExtrato = (db: Db, extratoId: string, categoria: string) => {
  const e = achar(db, 'extrato', extratoId)
  const c = criarConta(db, { tipo: e.valor > 0 ? 'receber' : 'pagar', descricao: e.descricao, valor: Math.abs(e.valor), vencimento: e.data, emissao: e.data, categoria })
  conciliar(db, extratoId, { contaId: c.id })
}
export const desconciliar = (db: Db, extratoId: string) => { const e = achar(db, 'extrato', extratoId); const m = db.movBanco.find((x: any) => x.id === e.movId); if (m) m.conciliado = false; e.movId = null }

/* ---------- Estoque ---------- */
export const mover = (db: Db, m: { produtoId: string; qtd: number; custo?: number; origem: string; data?: string }) => {
  const p = produto(db, m.produtoId); if (p.tipo === 'Serviço') return 0
  exigir(p.estoque + m.qtd >= -1e-9, `Estoque insuficiente de ${p.nome}: há ${p.estoque} ${p.unidade}`)
  const custo = m.custo ?? p.custo
  if (m.qtd > 0 && m.custo != null) p.custo = r2((p.estoque * p.custo + m.qtd * custo) / (p.estoque + m.qtd))
  p.estoque = Math.round((p.estoque + m.qtd) * 1000) / 1000
  db.movimentos.push({ id: uid(), data: m.data || hoje(), produtoId: p.id, qtd: m.qtd, custo, saldo: p.estoque, origem: m.origem })
  return r2(Math.abs(m.qtd) * custo)
}
/** Ajusta o estoque para a quantidade contada e contabiliza a diferença. */
export const inventariar = (db: Db, produtoId: string, contado: number) => {
  exigir(contado >= 0, 'Informe a quantidade contada')
  const p = produto(db, produtoId), dif = Math.round((contado - p.estoque) * 1000) / 1000; if (!dif) return
  const v = mover(db, { produtoId, qtd: dif, origem: 'Inventário' })
  lancar(db, { data: hoje(), debito: dif > 0 ? '1.1.3' : '4.2.6', credito: dif > 0 ? '3.1.3' : '1.1.3', valor: v, historico: 'Inventário: ' + p.nome, origem: 'inventario' })
}

/* ---------- Vendas ---------- */
/** Receita separada entre mercadoria e serviço, com o desconto dividido na proporção. */
const receitas = (db: Db, itens: any[], total: number, servicoExtra = 0) => {
  const bruto = r2(totalItens(itens) + servicoExtra)
  const serv = r2(soma(itens.filter((i) => produto(db, i.produtoId).tipo === 'Serviço'), (i) => i.qtd * i.preco) + servicoExtra)
  const servico = bruto ? r2((total * serv) / bruto) : 0
  return { servico, mercadoria: r2(total - servico) }
}
const vender = (db: Db, v: { itens: any[]; total: number; origem: string; rotulo: string; data: string; debito: string; servicoExtra?: number }) => {
  const r = receitas(db, v.itens, v.total, v.servicoExtra)
  lancar(db, { data: v.data, debito: v.debito, credito: '3.1.1', valor: r.mercadoria, historico: v.rotulo, origem: v.origem })
  lancar(db, { data: v.data, debito: v.debito, credito: '3.1.2', valor: r.servico, historico: v.rotulo + ' (serviços)', origem: v.origem })
  const custo = soma(v.itens, (i) => mover(db, { produtoId: i.produtoId, qtd: -i.qtd, origem: v.rotulo, data: v.data }))
  lancar(db, { data: v.data, debito: '4.1.1', credito: '1.1.3', valor: custo, historico: 'Custo: ' + v.rotulo, origem: v.origem })
  return custo
}
const devolver = (db: Db, itens: any[], rotulo: string) => itens.forEach((i) => mover(db, { produtoId: i.produtoId, qtd: i.qtd, origem: 'Cancelamento: ' + rotulo }))

export const salvarPedido = (db: Db, p: any) => {
  exigir(p.clienteId, 'Escolha o cliente'); conferirItens(p.itens); exigir(totalPedido(p) > 0, 'O desconto não pode zerar o pedido')
  if (p.id) { const a = achar(db, 'pedidos', p.id); exigir(!['Faturado', 'Cancelado'].includes(a.status), 'Pedido fechado não pode ser alterado'); Object.assign(a, p); return a }
  const n = { status: 'Orçamento', data: hoje(), parcelas: 1, desconto: 0, ...p, id: uid(), numero: proximo(db, 'pedidos') }; db.pedidos.push(n); return n
}
const gerarParcelas = (db: Db, o: { total: number; n: number; rotulo: string; origem: string; pessoaId: string; data: string; categoria: string; tipo: 'receber' | 'pagar'; prazo?: number }) =>
  parcelar(o.total, o.n).forEach((valor, i) => criarConta(db, { tipo: o.tipo, descricao: `${o.rotulo} ${i + 1}/${o.n}`, valor, vencimento: o.prazo != null ? somaDias(o.data, o.prazo) : somaMeses(o.data, i + 1), emissao: o.data, categoria: o.categoria, pessoaId: o.pessoaId, origem: o.origem }, false))
export const devido = (db: Db, pessoaId: string) => soma(db.contas.filter((c: any) => c.tipo === 'receber' && c.status === 'Aberta' && c.pessoaId === pessoaId), (c) => c.valor)

export const faturar = (db: Db, id: string, data = hoje()) => {
  const p = achar(db, 'pedidos', id), total = totalPedido(p), cli = achar(db, 'pessoas', p.clienteId)
  exigir(['Orçamento', 'Pedido'].includes(p.status), 'Este pedido já foi fechado')
  exigir(!cli.limite || devido(db, cli.id) + total <= cli.limite, `Limite de crédito excedido: ${cli.nome} tem ${real(cli.limite)} e já deve ${real(devido(db, cli.id))}`)
  const rotulo = `Pedido ${p.numero}`, origem = 'pedido:' + id
  p.custo = vender(db, { itens: p.itens, total, origem, rotulo, data, debito: '1.1.2' })
  gerarParcelas(db, { total, n: p.parcelas || 1, rotulo, origem, pessoaId: p.clienteId, data, categoria: 'Venda de mercadorias', tipo: 'receber' })
  Object.assign(p, { status: 'Faturado', faturadoEm: data })
}
const cancelarTitulos = (db: Db, origem: string) => {
  const l = db.contas.filter((c: any) => c.origem === origem)
  exigir(l.every((c: any) => c.status !== 'Baixada'), 'Há parcela já baixada; estorne a baixa antes de cancelar')
  l.forEach((c: any) => (c.status = 'Cancelada'))
}
export const cancelarPedido = (db: Db, id: string) => {
  const p = achar(db, 'pedidos', id); exigir(p.status !== 'Cancelado', 'Pedido já cancelado')
  if (p.status === 'Faturado') { cancelarTitulos(db, 'pedido:' + id); devolver(db, p.itens, `Pedido ${p.numero}`); desfazer(db, 'pedido:' + id) }
  p.status = 'Cancelado'
}

/* ---------- PDV ---------- */
export const FORMAS = ['Dinheiro', 'Pix', 'Débito', 'Crédito', 'Fiado']
export const caixaAberto = (db: Db) => db.caixas.find((c: any) => !c.fechadoEm)
export const abrirCaixa = (db: Db, operador: string, inicial: number) => {
  exigir(!caixaAberto(db), 'Já existe um caixa aberto'); exigir(operador, 'Informe quem vai operar'); exigir(inicial >= 0, 'Informe o troco inicial')
  db.caixas.push({ id: uid(), numero: proximo(db, 'caixas'), operador, inicial, abertoEm: `${hoje()} ${agora()}`, movs: [] })
}
export const esperadoCaixa = (db: Db, c: any) => r2(c.inicial + soma(c.movs, (m: any) => m.valor) + soma(db.vendasPdv.filter((v: any) => v.caixaId === c.id && v.status === 'Concluída'), (v) => soma(v.pagamentos.filter((p: any) => p.forma === 'Dinheiro'), (p: any) => p.valor) - v.troco))
export const moverCaixa = (db: Db, tipo: 'Sangria' | 'Suprimento', valor: number, obs: string) => {
  const c = caixaAberto(db); exigir(c, 'Abra o caixa primeiro'); exigir(valor > 0, 'Informe o valor')
  exigir(tipo === 'Suprimento' || valor <= esperadoCaixa(db, c), 'Não há esse valor em dinheiro no caixa')
  c.movs.push({ tipo, valor: tipo === 'Sangria' ? -valor : valor, obs, hora: agora() })
}
export const fecharCaixa = (db: Db, contado: number) => {
  const c = caixaAberto(db); exigir(c, 'Não há caixa aberto'); exigir(contado >= 0, 'Informe o valor contado')
  const esperado = esperadoCaixa(db, c), dif = r2(contado - esperado)
  Object.assign(c, { fechadoEm: `${hoje()} ${agora()}`, contado, esperado, diferenca: dif })
  if (dif) {
    movBanco(db, { bancoId: db.config.bancoCaixa, data: hoje(), valor: dif, descricao: `Diferença do caixa ${c.numero}` })
    lancar(db, { data: hoje(), debito: dif > 0 ? '1.1.1' : '4.2.5', credito: dif > 0 ? '3.1.3' : '1.1.1', valor: Math.abs(dif), historico: `Diferença do caixa ${c.numero}`, origem: 'caixa:' + c.id })
  }
  return dif
}
export const venderPdv = (db: Db, v: { itens: any[]; desconto?: number; pagamentos: { forma: string; valor: number }[]; clienteId?: string }) => {
  const c = caixaAberto(db); exigir(c, 'Abra o caixa primeiro'); conferirItens(v.itens)
  const total = r2(totalItens(v.itens) - (v.desconto || 0)); exigir(total > 0, 'O total precisa ser maior que zero')
  const pg = v.pagamentos.filter((p) => p.valor > 0), pago = soma(pg, (p) => p.valor), dinheiro = soma(pg.filter((p) => p.forma === 'Dinheiro'), (p) => p.valor), troco = r2(pago - total)
  exigir(troco >= 0, `Faltam ${real(-troco)}`); exigir(troco <= dinheiro, 'Só o pagamento em dinheiro pode gerar troco')
  const fiado = pg.some((p) => p.forma === 'Fiado'); exigir(!fiado || v.clienteId, 'Escolha o cliente para vender fiado')
  if (fiado) { const cli = achar(db, 'pessoas', v.clienteId), f = soma(pg.filter((p) => p.forma === 'Fiado'), (p) => p.valor); exigir(!cli.limite || devido(db, cli.id) + f <= cli.limite, 'Limite de crédito do cliente excedido') }
  const n = { id: uid(), numero: proximo(db, 'vendasPdv'), data: hoje(), hora: agora(), caixaId: c.id, status: 'Concluída', ...v, pagamentos: pg, total, troco }
  const origem = 'pdv:' + n.id, rotulo = `Venda ${n.numero}`
  vender(db, { itens: v.itens, total, origem, rotulo, data: n.data, debito: '1.1.2' })
  for (const p of pg) {
    const valor = p.forma === 'Dinheiro' ? 0 : p.valor
    if (!valor) continue
    if (['Crédito', 'Fiado'].includes(p.forma)) gerarParcelas(db, { tipo: 'receber', total: valor, n: 1, prazo: 30, rotulo: `${rotulo} ${p.forma.toLowerCase()}`, origem, pessoaId: p.forma === 'Fiado' ? v.clienteId : undefined, data: n.data, categoria: 'Venda de mercadorias' })
    else { movBanco(db, { bancoId: db.config.bancoPrincipal, data: n.data, valor, descricao: `${rotulo} ${p.forma}`, origem }); lancar(db, { data: n.data, debito: '1.1.1', credito: '1.1.2', valor, historico: `${rotulo} ${p.forma}`, origem }) }
  }
  const liquido = r2(dinheiro - troco)
  movBanco(db, { bancoId: db.config.bancoCaixa, data: n.data, valor: liquido, descricao: rotulo + ' dinheiro', origem }); lancar(db, { data: n.data, debito: '1.1.1', credito: '1.1.2', valor: liquido, historico: rotulo + ' dinheiro', origem })
  db.vendasPdv.push(n); return n
}
export const cancelarPdv = (db: Db, id: string) => {
  const v = achar(db, 'vendasPdv', id), origem = 'pdv:' + id; exigir(v.status === 'Concluída', 'Venda já cancelada')
  exigir(caixaAberto(db)?.id === v.caixaId, 'Só é possível cancelar venda do caixa que está aberto')
  exigir(!db.movBanco.some((m: any) => m.origem === origem && m.conciliado), 'O pagamento já foi conciliado com o extrato')
  cancelarTitulos(db, origem); devolver(db, v.itens, `Venda ${v.numero}`); desfazer(db, origem)
  db.movBanco = db.movBanco.filter((m: any) => m.origem !== origem); v.status = 'Cancelada'
}

/* ---------- Compras, serviços e produção ---------- */
export const salvarCompra = (db: Db, c: any) => {
  exigir(c.fornecedorId, 'Escolha o fornecedor'); conferirItens(c.itens)
  if (c.id) { const a = achar(db, 'compras', c.id); exigir(['Cotação', 'Pedido'].includes(a.status), 'Compra fechada não pode ser alterada'); Object.assign(a, c); return a }
  const n = { status: 'Pedido', data: hoje(), acrescimo: 0, parcelas: 1, ...c, id: uid(), numero: proximo(db, 'compras') }; db.compras.push(n); return n
}
export const totalCompra = (c: any) => r2(totalItens(c.itens) + (c.acrescimo || 0))
export const receberCompra = (db: Db, id: string) => {
  const c = achar(db, 'compras', id); exigir(['Cotação', 'Pedido'].includes(c.status), 'Compra já fechada')
  const base = totalItens(c.itens), total = totalCompra(c), rotulo = `Compra ${c.numero}`, origem = 'compra:' + id
  exigir(total > 0, 'A compra está sem valor')
  // frete, IPI e desconto da nota entram no custo na proporção de cada item
  for (const i of c.itens) mover(db, { produtoId: i.produtoId, qtd: i.qtd, custo: base ? (i.preco * total) / base : 0, origem: rotulo })
  lancar(db, { data: hoje(), debito: '1.1.3', credito: '2.1.1', valor: total, historico: rotulo, origem })
  const v = c.vencimentos || [], bate = v.length && Math.abs(soma(v, (x: any) => x.valor) - total) < 0.01
  if (bate) v.forEach((x: any, i: number) => criarConta(db, { tipo: 'pagar', descricao: `${rotulo} ${i + 1}/${v.length}`, valor: x.valor, vencimento: x.data, categoria: 'Compra de mercadorias', pessoaId: c.fornecedorId, origem }, false))
  else gerarParcelas(db, { tipo: 'pagar', total, n: c.parcelas || 1, rotulo, origem, pessoaId: c.fornecedorId, data: hoje(), categoria: 'Compra de mercadorias' })
  Object.assign(c, { status: 'Recebida', recebidaEm: hoje() })
}
export const importarNfe = (db: Db, nf: ReturnType<typeof lerNfe>) => {
  exigir(!nf.chave || !db.compras.some((c: any) => c.chave === nf.chave && c.status !== 'Cancelada'), 'Esta nota já foi importada')
  const so = (s: string) => (s || '').replace(/[^0-9A-Z]/gi, '')
  let f = db.pessoas.find((p: any) => so(p.doc) && so(p.doc) === so(nf.fornecedor.doc))
  if (!f) { f = { id: uid(), nome: nf.fornecedor.nome, doc: nf.fornecedor.doc, tipo: 'Fornecedor' }; db.pessoas.push(f) }
  const itens = nf.itens.map((i) => {
    let p = db.produtos.find((x: any) => (i.ean && x.ean === i.ean) || x.codFornecedor === f.id + ':' + i.codigo)
    if (!p) { p = { id: uid(), codigo: 'N' + (db.produtos.length + 1), ean: i.ean, codFornecedor: f.id + ':' + i.codigo, nome: i.nome, tipo: 'Produto', unidade: i.unidade || 'UN', ncm: i.ncm, custo: i.preco, preco: r2(i.preco * 1.5), estoque: 0, minimo: 0 }; db.produtos.push(p) }
    return { produtoId: p.id, qtd: i.qtd, preco: i.preco }
  })
  return salvarCompra(db, { fornecedorId: f.id, itens, chave: nf.chave, nota: nf.numero, vencimentos: nf.vencimentos, acrescimo: nf.total ? r2(nf.total - totalItens(itens)) : 0 })
}
export const salvarOs = (db: Db, o: any) => {
  exigir(o.clienteId, 'Escolha o cliente'); exigir(o.descricao, 'Descreva o serviço'); if (o.itens?.length) conferirItens(o.itens)
  if (o.id) { const a = achar(db, 'os', o.id); exigir(a.status !== 'Faturada', 'OS faturada não pode ser alterada'); Object.assign(a, o); return a }
  db.os.push({ status: 'Aberta', data: hoje(), itens: [], maoDeObra: 0, ...o, id: uid(), numero: proximo(db, 'os') })
}
export const faturarOs = (db: Db, id: string) => {
  const o = achar(db, 'os', id), total = totalOs(o); exigir(o.status !== 'Faturada', 'OS já faturada'); exigir(total > 0, 'A OS está sem valor')
  const origem = 'os:' + id, rotulo = `OS ${o.numero}`
  vender(db, { itens: o.itens, total, servicoExtra: o.maoDeObra || 0, origem, rotulo, data: hoje(), debito: '1.1.2' })
  gerarParcelas(db, { tipo: 'receber', total, n: 1, prazo: 10, rotulo, origem, pessoaId: o.clienteId, data: hoje(), categoria: 'Serviços' }); o.status = 'Faturada'
}
export const necessidade = (db: Db, produtoId: string, qtd: number) => {
  const f = db.fichas.find((x: any) => x.produtoId === produtoId); exigir(f, 'Este produto não tem ficha técnica')
  return f.itens.map((i: any) => { const p = produto(db, i.produtoId), precisa = Math.round(i.qtd * qtd * 1000) / 1000; return { produtoId: p.id, nome: p.nome, unidade: p.unidade, precisa, tem: p.estoque, falta: Math.max(0, r2(precisa - p.estoque)), custo: r2(precisa * p.custo) } })
}
export const produzir = (db: Db, id: string) => {
  const o = achar(db, 'ordens', id); exigir(o.status !== 'Concluída', 'Ordem já concluída')
  const n = necessidade(db, o.produtoId, o.qtd), rotulo = `Produção ${o.numero}`
  const custo = soma(n, (i: any) => mover(db, { produtoId: i.produtoId, qtd: -i.precisa, origem: rotulo }))
  mover(db, { produtoId: o.produtoId, qtd: o.qtd, custo: custo / o.qtd, origem: rotulo }); Object.assign(o, { status: 'Concluída', custo, concluidaEm: hoje() })
}

/* ---------- Escritório contábil ---------- */
export const rbt12 = (db: Db, empresaId: string, comp: string) => {
  const l = db.faturamentos.filter((f: any) => f.empresaId === empresaId && f.competencia < comp && f.competencia >= somaMeses(comp, -12))
  return { receita: soma(l, (f) => f.receita), folha: soma(l, (f) => f.folha || 0), meses: l.length }
}
export const apurar = (db: Db, empresaId: string, comp: string) => {
  const e = achar(db, 'empresas', empresaId), h = rbt12(db, empresaId, comp), mes = db.faturamentos.find((f: any) => f.empresaId === empresaId && f.competencia === comp)
  // com menos de 12 meses de histórico, usa a média multiplicada por 12
  const base = h.meses && h.meses < 12 ? r2((h.receita / h.meses) * 12) : h.receita, folha = h.meses && h.meses < 12 ? r2((h.folha / h.meses) * 12) : h.folha
  return { ...simples({ anexo: e.anexo || 'I', rbt12: base, receita: mes?.receita || 0, folha12: folha, ano: +comp.slice(0, 4) }), rbt12: base, meses: h.meses, receita: mes?.receita || 0 }
}
export const vencimento = (m: any, comp: string) => { const mes = somaMeses(comp, m.mesesDepois ?? 1); return diaUtil(noMes(mes, m.dia), m.ajuste === 'Prorroga' ? 1 : -1) }
export const gerarTarefas = (db: Db, comp: string) => {
  let n = 0
  for (const e of db.empresas) for (const m of db.modelos) {
    if (!m.regimes.includes(e.regime) || db.tarefas.some((t: any) => t.empresaId === e.id && t.modeloId === m.id && t.competencia === comp)) continue
    db.tarefas.push({ id: uid(), empresaId: e.id, modeloId: m.id, titulo: m.nome, competencia: comp, vencimento: vencimento(m, comp), responsavel: e.responsavel, status: 'A fazer', etapas: m.etapas.map((nome: string) => ({ nome, feito: false })) }); n++
  }
  return n
}
export const marcarEtapa = (db: Db, tabela: 'tarefas' | 'processos', id: string, i: number) => {
  const t = achar(db, tabela, id); t.etapas[i].feito = !t.etapas[i].feito; t.etapas[i].em = t.etapas[i].feito ? hoje() : undefined
  const f = t.etapas.filter((e: any) => e.feito).length; t.status = f === t.etapas.length ? 'Concluída' : f ? 'Em andamento' : 'A fazer'; t.concluidaEm = t.status === 'Concluída' ? hoje() : undefined
}
/** Minutos trabalhados: soma os pares de batidas (entrada, saída). */
export const minutos = (batidas: string[]) => { let t = 0; const m = (h: string) => +h.slice(0, 2) * 60 + +h.slice(3, 5); for (let i = 0; i + 1 < batidas.length; i += 2) { const d = m(batidas[i + 1]) - m(batidas[i]); t += d < 0 ? d + 1440 : d } return t }
export const TOLERANCIA = 10
export const saldoPonto = (f: any, batidas: string[]) => { const s = minutos(batidas) - (f.jornadaDia || 8) * 60; return Math.abs(s) <= TOLERANCIA ? 0 : s }
export const bater = (db: Db, funcionarioId: string, hora = agora(), data = hoje()) => {
  let p = db.pontos.find((x: any) => x.funcionarioId === funcionarioId && x.data === data)
  if (!p) { p = { id: uid(), funcionarioId, data, batidas: [] }; db.pontos.push(p) }
  exigir(p.batidas.at(-1) !== hora, 'Batida já registrada neste minuto'); p.batidas.push(hora)
}
export const calcularFolha = (db: Db, empresaId: string, comp: string) => db.funcionarios.filter((f: any) => f.empresaId === empresaId && f.status === 'Ativo' && f.admissao.slice(0, 7) <= comp).map((f: any) => {
  const v = db.variaveis.find((x: any) => x.funcionarioId === f.id && x.competencia === comp) || {}
  // admitido no meio do mês recebe só os dias trabalhados
  const salario = f.admissao.slice(0, 7) === comp && +f.admissao.slice(8) > 1 ? r2((f.salario / 30) * Math.max(1, Math.min(30, diasNoMes(comp)) - +f.admissao.slice(8) + 1)) : f.salario
  return { funcionario: f, variaveis: v, ...folhaMensal({ ...f, salario }, v) }
})
export const fecharFolha = (db: Db, empresaId: string, comp: string) => {
  exigir(!db.folhas.some((f: any) => f.empresaId === empresaId && f.competencia === comp), 'A folha desta competência já foi fechada')
  const l = calcularFolha(db, empresaId, comp); exigir(l.length, 'Não há funcionários ativos nesta empresa')
  const s = (f: (x: any) => number) => soma(l, f), data = noMes(comp, 31), bruto = r2(s((x) => x.liquido) + s((x) => x.descontos) - s((x) => soma(x.rubricas.filter((r: any) => r.nome === 'Faltas'), (r: any) => r.valor)))
  const fgts = s((x) => x.fgts), liquido = s((x) => x.liquido), retido = r2(bruto - liquido)
  db.folhas.push({ id: uid(), empresaId, competencia: comp, fechadaEm: hoje(), bruto, liquido, fgts, retido, recibos: l.map((x: any) => ({ funcionarioId: x.funcionario.id, nome: x.funcionario.nome, cargo: x.funcionario.cargo, rubricas: x.rubricas, proventos: x.proventos, descontos: x.descontos, liquido: x.liquido, fgts: x.fgts })) })
  if (empresaId === PROPRIA) {
    const prox = somaMeses(comp, 1), c = (descricao: string, valor: number, dia: number) => valor > 0 && criarConta(db, { tipo: 'pagar', descricao, valor, emissao: data, vencimento: diaUtil(noMes(prox, dia), -1), categoria: 'Pessoal', origem: 'folha:' + comp })
    c(`Salários ${compBR(comp)}`, liquido, 5); c(`FGTS ${compBR(comp)}`, fgts, 20); c(`INSS e IRRF retidos ${compBR(comp)}`, retido, 20)
  } else {
    lancar(db, { empresaId, data, debito: '4.2.1', credito: '2.1.2', valor: bruto, historico: `Folha ${compBR(comp)}`, origem: 'folha' })
    lancar(db, { empresaId, data, debito: '4.2.1', credito: '2.1.2', valor: fgts, historico: `FGTS ${compBR(comp)}`, origem: 'folha' })
  }
}

/* ---------- Imobiliária ---------- */
export const reajustar = (db: Db, contratoId: string, percentual: number, data = hoje()) => {
  const c = achar(db, 'contratos', contratoId); exigir(c.status === 'Ativo', 'Contrato encerrado'); exigir(Number.isFinite(percentual) && percentual > -100 && percentual !== 0, 'Informe o percentual acumulado do índice')
  exigir(diasEntre(c.ultimoReajuste || c.inicio, data) >= 365, `O reajuste só pode ocorrer a cada 12 meses; o próximo é em ${dataBR(somaMeses(c.ultimoReajuste || c.inicio, 12))}`)
  const de = c.valor; c.valor = r2(de * (1 + percentual / 100)); c.ultimoReajuste = data; (c.historico ||= []).push({ data, de, para: c.valor, percentual })
}
export const gerarAlugueis = (db: Db, comp: string) => {
  let n = 0
  for (const c of db.contratos) {
    if (c.status !== 'Ativo' || c.inicio.slice(0, 7) > comp || c.fim.slice(0, 7) < comp || db.alugueis.some((a: any) => a.contratoId === c.id && a.competencia === comp)) continue
    const dias = diasNoMes(comp), ini = c.inicio.slice(0, 7) === comp ? +c.inicio.slice(8) : 1, fim = c.fim.slice(0, 7) === comp ? +c.fim.slice(8) : dias
    db.alugueis.push({ id: uid(), contratoId: c.id, competencia: comp, vencimento: noMes(somaMeses(comp, 1), c.diaVencimento), valor: r2((c.valor * (fim - ini + 1)) / dias), extras: 0, status: 'Aberto' }); n++
  }
  return n
}
/** Multa de 10% e juros de 1% ao mês, proporcionais aos dias de atraso. */
export const encargos = (a: any, data = hoje()) => { const d = Math.max(0, diasEntre(a.vencimento, data)), v = r2(a.valor + (a.extras || 0)); return { dias: d, multa: d ? r2(v * 0.1) : 0, juros: r2((v * 0.01 * d) / 30), total: r2(v + (d ? r2(v * 0.1) : 0) + r2((v * 0.01 * d) / 30)) } }
export const receberAluguel = (db: Db, id: string, data = hoje()) => { const a = achar(db, 'alugueis', id); exigir(a.status === 'Aberto', 'Cobrança já recebida'); const e = encargos(a, data); Object.assign(a, { status: 'Recebido', recebidoEm: data, recebido: e.total }) }
/** Repassa ao proprietário o recebido menos a taxa, e lança a taxa como receita da imobiliária. */
export const repassar = (db: Db, id: string, data = hoje()) => {
  const a = achar(db, 'alugueis', id); exigir(a.status === 'Recebido', 'Só é possível repassar aluguel recebido')
  const c = achar(db, 'contratos', a.contratoId), taxa = r2(((a.valor * c.taxaAdm) / 100)); Object.assign(a, { status: 'Repassado', repassadoEm: data, taxa, repasse: r2(a.recebido - taxa) })
  if (taxa > 0) baixarConta(db, criarConta(db, { tipo: 'receber', descricao: `Taxa de administração ${c.locatario} ${compBR(a.competencia)}`, valor: taxa, vencimento: data, emissao: data, categoria: 'Serviços', origem: 'aluguel:' + id }).id, { data, bancoId: db.config.bancoPrincipal, valor: taxa })
}
export const reservar = (db: Db, r: any) => {
  exigir(r.imovelId && r.hospede && r.entrada && r.saida > r.entrada, 'Informe imóvel, hóspede e datas válidas')
  exigir(!db.temporada.some((x: any) => x.id !== r.id && x.imovelId === r.imovelId && x.status !== 'Cancelada' && r.entrada < x.saida && r.saida > x.entrada), 'O imóvel já está reservado nesse período')
  db.temporada.push({ status: 'Confirmada', ...r, id: uid(), total: r2(r.diaria * diasEntre(r.entrada, r.saida)) })
}
export const ratear = (total: number, unidades: { id: string; fracao: number }[]) => {
  const f = unidades.reduce((s, u) => s + u.fracao, 0); exigir(f > 0, 'Informe a fração das unidades')
  let acum = 0, dado = 0
  return unidades.map((u) => { acum += u.fracao; const ate = r2((total * acum) / f), valor = r2(ate - dado); dado = ate; return { id: u.id, valor } })
}
export const gerarCotas = (db: Db, condominioId: string, comp: string) => {
  const c = achar(db, 'condominios', condominioId), un = db.unidades.filter((u: any) => u.condominioId === condominioId), desp = soma(db.despesasCond.filter((d: any) => d.condominioId === condominioId && d.competencia === comp), (d) => d.valor)
  exigir(un.length, 'Cadastre as unidades'); exigir(desp > 0, 'Lance as despesas do mês antes de ratear'); exigir(!db.cotas.some((x: any) => x.condominioId === condominioId && x.competencia === comp), 'As cotas deste mês já foram geradas')
  const total = r2(desp * (1 + c.fundoReserva / 100))
  ratear(total, un).forEach((x) => db.cotas.push({ id: uid(), condominioId, unidadeId: x.id, competencia: comp, vencimento: noMes(somaMeses(comp, 1), c.diaVencimento), valor: x.valor, status: 'Aberta' }))
  return total
}
export const reservarArea = (db: Db, r: any) => {
  exigir(r.area && r.data && r.unidadeId, 'Informe área, data e unidade'); exigir(r.data >= hoje(), 'Escolha uma data futura')
  exigir(!db.reservasArea.some((x: any) => x.condominioId === r.condominioId && x.area === r.area && x.data === r.data), 'Esta área já está reservada nesse dia'); db.reservasArea.push({ id: uid(), ...r })
}
export const votar = (db: Db, assembleiaId: string, unidadeId: string, opcao: string) => {
  const a = achar(db, 'assembleias', assembleiaId); exigir(a.encerra >= hoje(), 'Votação encerrada'); exigir(!a.votos[unidadeId], 'Esta unidade já votou'); exigir(a.opcoes.includes(opcao), 'Opção inválida'); a.votos[unidadeId] = opcao
}
/** Imóveis disponíveis para o que o interessado procura, do mais ao menos parecido. */
export const combinar = (lead: any, imoveis: any[]) => imoveis.filter((i) => i.status === 'Disponível' && (i.finalidade === lead.finalidade || i.finalidade === 'Venda e locação')).map((i) => {
  const preco = lead.finalidade === 'Locação' ? i.valorAluguel : i.valorVenda; let p = 0; const motivos: string[] = []
  if (preco && preco <= lead.maximo) { p += 40; motivos.push('cabe no orçamento') } else if (preco && preco <= lead.maximo * 1.1) { p += 20; motivos.push('até 10% acima do orçamento') }
  if (lead.bairro && i.bairro?.toLowerCase() === lead.bairro.toLowerCase()) { p += 30; motivos.push('mesmo bairro') }
  if (i.quartos >= (lead.quartos || 0)) { p += 30; motivos.push(`${i.quartos} quartos`) }
  return { imovel: i, preco, pontos: p, motivos }
}).filter((x) => x.pontos >= 50).sort((a, b) => b.pontos - a.pontos)
export const fecharProposta = (db: Db, id: string) => {
  const p = achar(db, 'propostas', id), i = achar(db, 'imoveis', p.imovelId), l = achar(db, 'leads', p.leadId); exigir(p.status === 'Em análise', 'Proposta já encerrada'); exigir(i.status === 'Disponível', 'O imóvel não está mais disponível')
  p.status = 'Aceita'; l.etapa = 'Fechado'; i.status = l.finalidade === 'Locação' ? 'Alugado' : 'Vendido'; p.comissao = r2((p.valor * p.percentual) / 100)
  if (p.comissao > 0) criarConta(db, { tipo: 'receber', descricao: `Comissão ${i.codigo} ${l.nome}`, valor: p.comissao, vencimento: somaDias(hoje(), 30), categoria: 'Serviços', origem: 'proposta:' + id })
}

/* ---------- Pendências de todos os módulos ---------- */
export type Pendencia = { grupo: string; texto: string; detalhe: string; grave: boolean; link: string }
export const pendencias = (db: Db, h = hoje()): Pendencia[] => {
  const l: Pendencia[] = [], add = (grupo: string, texto: string, detalhe: string, grave: boolean, link: string) => l.push({ grupo, texto, detalhe, grave, link }), em = (d: string, n: number) => d && d <= somaDias(h, n)
  const emp = (id: string) => db.empresas.find((e: any) => e.id === id)?.nome || db.config.nome
  for (const c of db.contas) if (c.status === 'Aberta' && c.vencimento < h) add(c.tipo === 'receber' ? 'A receber' : 'A pagar', c.descricao, `${real(c.valor)}, venceu em ${dataBR(c.vencimento)}`, true, 'contas')
  for (const p of db.produtos) { if (p.tipo !== 'Serviço' && p.minimo > 0 && p.estoque <= p.minimo) add('Estoque', p.nome, `Restam ${p.estoque} ${p.unidade}; o mínimo é ${p.minimo}`, p.estoque <= 0, 'estoque'); if (p.estoque > 0 && em(p.validade, 30)) add('Validade', p.nome, `${p.validade < h ? 'Venceu' : 'Vence'} em ${dataBR(p.validade)}`, p.validade < h, 'estoque') }
  for (const t of db.tarefas) if (t.status !== 'Concluída' && em(t.vencimento, 3)) add('Obrigações', `${t.titulo}, ${emp(t.empresaId)}`, `${t.vencimento < h ? 'Venceu' : 'Vence'} em ${dataBR(t.vencimento)}`, t.vencimento < h, 'tarefas')
  for (const v of db.validades) if (em(v.validade, 30)) add('Certidões', `${v.tipo}, ${emp(v.empresaId)}`, `${v.validade < h ? 'Venceu' : 'Vence'} em ${dataBR(v.validade)}`, v.validade < h, 'certidoes')
  for (const e of db.empresas) if (e.regime === 'Simples Nacional') { const r = rbt12(db, e.id, somaMeses(h.slice(0, 7), 1)).receita; if (r > LIMITE_SIMPLES * 0.8) add('Limite do Simples', e.nome, `${real(r)} em 12 meses, de ${real(LIMITE_SIMPLES)}`, r > LIMITE_SIMPLES, 'fiscal') }
  for (const c of db.contratos) if (c.status === 'Ativo') {
    const prox = somaMeses(c.ultimoReajuste || c.inicio, 12)
    if (em(prox, 15)) add('Reajuste', `${c.locatario}`, `Aniversário do contrato em ${dataBR(prox)} (${c.indice})`, false, 'locacao')
    if (em(c.fim, 60)) add('Contrato', `${c.locatario}`, `Termina em ${dataBR(c.fim)}`, c.fim < h, 'locacao')
    if (em(c.seguroVence, 30)) add('Seguro incêndio', `${c.locatario}`, `Vence em ${dataBR(c.seguroVence)}`, c.seguroVence < h, 'locacao')
  }
  for (const a of db.alugueis) if (a.status === 'Aberto' && a.vencimento < h) add('Aluguel', db.contratos.find((c: any) => c.id === a.contratoId)?.locatario || '', `${real(a.valor)}, venceu em ${dataBR(a.vencimento)}`, true, 'locacao')
  for (const c of db.condominios) if (em(c.mandatoFim, 60)) add('Condomínio', c.nome, `Mandato do síndico termina em ${dataBR(c.mandatoFim)}`, false, 'condominios')
  return l.sort((a, b) => +b.grave - +a.grave)
}
