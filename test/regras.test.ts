import test from 'node:test'
import assert from 'node:assert/strict'
import * as a from '../src/lib/acoes.ts'
import * as f from '../src/lib/fiscal.ts'
import * as u from '../src/lib/util.ts'
import { demo, vazio } from '../src/lib/demo.ts'
import { balanco, dre } from '../src/lib/contabil.ts'
import { pix, crc16, lerOfx, sugerir } from '../src/lib/financeiro.ts'
import { lerNfe } from '../src/lib/nfe.ts'

const eq = assert.equal
/** O razão precisa bater com os controles de cada módulo. */
const integro = (db: a.Db) => {
  const l = db.lancamentos.filter((x: any) => x.empresaId === a.PROPRIA), b = balanco(l, '9999-12-31'), v = (c: string) => b.contas.find((x) => x.codigo === c)?.saldo || 0
  assert.ok(b.fecha, 'balanço não fecha')
  eq(v('1.1.1'), u.soma(db.bancos, (x: any) => a.saldoBanco(db, x.id)), 'bancos')
  const aberto = (t: string) => u.soma(db.contas.filter((c: any) => c.tipo === t && c.status === 'Aberta'), (c: any) => c.valor)
  eq(v('1.1.2'), aberto('receber'), 'clientes'); eq(u.r2(-v('2.1.1')), aberto('pagar'), 'fornecedores')
  // o custo médio é arredondado a centavos, então o estoque pode variar por centavos por unidade
  const est = db.produtos.reduce((s: number, p: any) => s + p.estoque * p.custo, 0); assert.ok(Math.abs(v('1.1.3') - est) < 5, `estoque ${v('1.1.3')} x ${est}`)
  assert.ok(db.produtos.every((p: any) => p.estoque >= 0))
}
const base = () => { const db = vazio('T'); db.pessoas = [{ id: 'c', nome: 'Cliente', limite: 1000 }, { id: 'f', nome: 'Forn' }]; db.produtos = [{ id: 'p', nome: 'Peça', tipo: 'Produto', unidade: 'UN', custo: 0, preco: 50, estoque: 0, minimo: 0 }, { id: 's', nome: 'Serv', tipo: 'Serviço', unidade: 'UN', custo: 0, preco: 100, estoque: 0 }]; return db }
const comprar = (db: a.Db, qtd = 10, preco = 20) => a.receberCompra(db, a.salvarCompra(db, { fornecedorId: 'f', itens: [{ produtoId: 'p', qtd, preco }] }).id)

test('a demonstração nasce íntegra', () => integro(demo()))
test('demonstração íntegra em qualquer dia do calendário', (t) => {
  for (const d of ['2027-01-01', '2027-01-31', '2027-02-28', '2028-02-29', '2027-03-15', '2027-08-31', '2027-12-31']) { t.mock.timers.enable({ apis: ['Date'], now: new Date(d + 'T12:00:00') }); integro(demo()); t.mock.timers.reset() }
})
test('compra, venda parcelada, baixa parcial, juros, estorno', () => {
  const db = base(); comprar(db); eq(a.produto(db, 'p').custo, 20); eq(a.produto(db, 'p').estoque, 10)
  const p = a.salvarPedido(db, { clienteId: 'c', parcelas: 3, desconto: 50, itens: [{ produtoId: 'p', qtd: 5, preco: 50 }, { produtoId: 's', qtd: 1, preco: 100 }] })
  a.faturar(db, p.id); integro(db); const cs = db.contas.filter((c: any) => c.tipo === 'receber'); eq(u.soma(cs, (c: any) => c.valor), 300); eq(a.produto(db, 'p').estoque, 5)
  const l = db.lancamentos; eq(l.find((x: any) => x.credito === '3.1.2').valor, 85.71); eq(l.find((x: any) => x.credito === '3.1.1').valor, 214.29)
  a.baixarConta(db, cs[0].id, { data: u.hoje(), bancoId: 'b1', valor: 40 }); integro(db); a.baixarConta(db, cs[1].id, { data: u.hoje(), bancoId: 'b1', valor: 110 }); integro(db)
  assert.throws(() => a.cancelarPedido(db, p.id), /baixada/); a.estornarBaixa(db, cs[0].id); a.estornarBaixa(db, cs[1].id); integro(db)
  a.baixarConta(db, cs[1].id, { data: u.hoje(), bancoId: 'b1', valor: 100 }); a.estornarBaixa(db, cs[1].id); integro(db)
  a.cancelarPedido(db, p.id); integro(db); eq(a.produto(db, 'p').estoque, 10); eq(dre(l, '0', '9999').lucro, 0)
})
test('custo médio, falta de estoque e limite de crédito', () => {
  const db = base(); comprar(db); comprar(db, 10, 30); eq(a.produto(db, 'p').custo, 25)
  assert.throws(() => a.faturar(db, a.salvarPedido(db, { clienteId: 'c', itens: [{ produtoId: 'p', qtd: 21, preco: 1 }] }).id), /insuficiente/)
  assert.throws(() => a.faturar(db, a.salvarPedido(db, { clienteId: 'c', itens: [{ produtoId: 'p', qtd: 20, preco: 51 }] }).id), /Limite/)
})
test('PDV: troco, formas de pagamento, sangria, quebra e cancelamento', () => {
  const db = base(); comprar(db); const it = [{ produtoId: 'p', qtd: 1, preco: 50 }]; assert.throws(() => a.venderPdv(db, { itens: it, pagamentos: [{ forma: 'Pix', valor: 50 }] }), /Abra/)
  a.abrirCaixa(db, 'Ana', 100); assert.throws(() => a.venderPdv(db, { itens: it, pagamentos: [{ forma: 'Pix', valor: 60 }] }), /troco/); assert.throws(() => a.venderPdv(db, { itens: it, pagamentos: [{ forma: 'Fiado', valor: 50 }] }), /cliente/)
  const v = a.venderPdv(db, { itens: it, pagamentos: [{ forma: 'Dinheiro', valor: 40 }, { forma: 'Pix', valor: 30 }] }); eq(v.troco, 20); integro(db); eq(a.esperadoCaixa(db, a.caixaAberto(db)), 120)
  const w = a.venderPdv(db, { itens: it, clienteId: 'c', pagamentos: [{ forma: 'Fiado', valor: 20 }, { forma: 'Crédito', valor: 30 }] }); integro(db); a.cancelarPdv(db, v.id); a.cancelarPdv(db, w.id); integro(db); eq(a.produto(db, 'p').estoque, 10)
  a.moverCaixa(db, 'Sangria', 30, ''); assert.throws(() => a.moverCaixa(db, 'Sangria', 900, ''), /dinheiro/); eq(a.fecharCaixa(db, 65), -5); integro(db)
})
test('produção, OS e inventário mantêm o razão', () => {
  const db = demo(); const antes = a.produto(db, 'p1').estoque; a.produzir(db, 'op1'); eq(a.produto(db, 'p1').estoque, antes + 20); a.faturarOs(db, db.os[0].id); a.inventariar(db, 'p3', 1); integro(db)
})
test('OFX: importa uma vez, sugere e concilia', () => {
  const db = base(); const c = a.criarConta(db, { tipo: 'pagar', descricao: 'Luz', valor: 120.5, vencimento: '2027-01-10', categoria: 'Administrativas' })
  const l = lerOfx('<OFX><BANKTRANLIST><STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20270112120000[-3:BRT]<TRNAMT>-120.50<FITID>A1<MEMO>LUZ</STMTTRN><STMTTRN><DTPOSTED>20270113<TRNAMT>-9,90<FITID>A2<MEMO>TARIFA</STMTTRN></BANKTRANLIST></OFX>')
  eq(l.length, 2); eq(l[0].data, '2027-01-12'); eq(a.importarExtrato(db, 'b1', l), 2); eq(a.importarExtrato(db, 'b1', l), 0)
  eq(sugerir(l[0], [{ valor: -120.5, data: '2027-01-10' }]).data, '2027-01-10'); eq(sugerir(l[0], [{ valor: -120.5, data: '2026-12-10' }]), undefined)
  a.conciliar(db, db.extrato[0].id, { contaId: c.id }); a.lancarDoExtrato(db, db.extrato[1].id, 'Financeiras'); eq(a.saldoBanco(db, 'b1'), -130.4); integro(db); assert.throws(() => a.estornarBaixa(db, c.id), /conciliado/)
})
test('NF-e em XML vira compra com custo rateado e não entra duas vezes', () => {
  const db = base(), ch = '3'.repeat(44), xml = `<nfeProc><NFe><infNFe Id="NFe${ch}" versao="4.00"><ide><nNF>77</nNF><dhEmi>2027-01-05T10:00:00-03:00</dhEmi></ide><emit><CNPJ>11222333000181</CNPJ><xNome>Alfa &amp; Beta</xNome></emit><det nItem="1"><prod><cProd>X1</cProd><cEAN>SEM GTIN</cEAN><xProd>Caixa</xProd><NCM>44152000</NCM><uCom>UN</uCom><qCom>4.0000</qCom><vUnCom>25.00</vUnCom></prod></det><total><ICMSTot><vNF>110.00</vNF></ICMSTot></total><cobr><dup><nDup>1</nDup><dVenc>2027-02-05</dVenc><vDup>110.00</vDup></dup></cobr></infNFe></NFe></nfeProc>`
  const nf = lerNfe(xml); eq(nf.fornecedor.nome, 'Alfa & Beta'); const c = a.importarNfe(db, nf); a.receberCompra(db, c.id); const p = db.produtos.at(-1); eq(p.custo, 27.5); eq(p.estoque, 4); eq(db.contas[0].vencimento, '2027-02-05'); integro(db)
  assert.throws(() => a.importarNfe(db, nf), /já foi importada/); assert.throws(() => lerNfe('<x/>'), /NF-e/)
})
test('Pix: formato e CRC conferem com o exemplo do manual', () => {
  const s = pix({ chave: '123e4567-e12b-12d1-a456-426655440000', nome: 'Fulano de Tal', cidade: 'BRASILIA', valor: 1, txid: '***' })
  eq(crc16('00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304'), '1D3D')
  assert.match(s, /^000201/); assert.match(s, /54041\.00/); assert.match(s, /62070503\*\*\*6304[0-9A-F]{4}$/)
})
test('INSS, IRRF e folha', () => {
  eq(f.inss(1621), 121.58); eq(f.inss(8475.55), 988.09); eq(f.inss(20000), 988.09); eq(f.irrf(5000, f.inss(5000)), 0)
  // 7.350: sem redução. Base 7350 - 830,51 (INSS) = 6.519,49
  eq(f.irrf(7350, f.inss(7350)), u.r2((7350 - f.inss(7350)) * 0.275 - 908.73)); assert.ok(f.irrf(6000, f.inss(6000)) > 0)
  const x = f.folhaMensal({ salario: 3000 }, { faltas: 1 }); eq(x.proventos, 3000); eq(x.rubricas.find((r) => r.nome === 'Faltas').valor, 100); eq(x.fgts, 232)
})
test('rescisão, férias e 13º', () => {
  const r = f.rescisao({ salario: 3000, admissao: '2025-01-10', saida: '2027-03-31', motivo: 'Sem justa causa', avisoIndenizado: true, feriasVencidas: 0, saldoFgts: 5000 })
  eq(r.diasAviso, 36); eq(r.projetada, '2027-05-06'); const v = (n: string) => r.rubricas.find((x) => x.nome.startsWith(n))?.valor || 0
  eq(v('Saldo'), 3000); eq(v('Aviso'), 3600); eq(v('13º'), 1000); eq(v('Férias prop'), 1000); eq(v('Um terço'), 333.33); eq(r.multa, u.r2((5000 + r.fgts) * 0.4))
  const j = f.rescisao({ salario: 3000, admissao: '2025-01-10', saida: '2027-03-10', motivo: 'Justa causa', avisoIndenizado: true, feriasVencidas: 1, saldoFgts: 5000 }); eq(j.multa, 0); eq(j.proventos, 1000 + 3000 + 1000)
  eq(f.ferias(3000, 20, 10).proventos, 4000); eq(f.decimo(3000, 6).proventos, 1500); eq(f.avos('2027-01-01', '2027-06-14'), 5); eq(f.avos('2027-01-01', '2027-06-15'), 6)
})
test('Simples: faixas, fator R e tabela de 2027', () => {
  eq(f.simples({ anexo: 'I', rbt12: 180000, receita: 10000, ano: 2026 }).das, 400); eq(f.simples({ anexo: 'III', rbt12: 300000, receita: 20000, ano: 2026 }).das, 1616)
  eq(f.simples({ anexo: 'V', rbt12: 500000, folha12: 140000, receita: 1, ano: 2026 }).anexo, 'III'); eq(f.simples({ anexo: 'V', rbt12: 500000, folha12: 139000, receita: 1, ano: 2026 }).anexo, 'V')
  eq(f.simples({ anexo: 'I', rbt12: 4000000, receita: 1, ano: 2027 }).nominal, 0.189); eq(f.simples({ anexo: 'I', rbt12: 4000000, receita: 1, ano: 2026 }).nominal, 0.19); assert.throws(() => f.simples({ anexo: 'I', rbt12: 4800001, receita: 1, ano: 2027 }))
})
test('folha: fechar uma vez, razão íntegro', () => { const db = demo(), c = u.hoje().slice(0, 7); a.fecharFolha(db, a.PROPRIA, c); integro(db); assert.throws(() => a.fecharFolha(db, a.PROPRIA, c), /fechada/); a.fecharFolha(db, 'e3', c); assert.ok(balanco(db.lancamentos.filter((l: any) => l.empresaId === 'e3'), '9999').fecha) })
test('locação: pró-rata, reajuste anual, encargos e repasse', () => {
  const db = vazio(); db.contratos = [{ id: 'c', locatario: 'L', status: 'Ativo', inicio: '2027-04-16', fim: '2029-04-15', valor: 3000, diaVencimento: 31, taxaAdm: 10 }]
  eq(a.gerarAlugueis(db, '2027-04'), 1); eq(a.gerarAlugueis(db, '2027-04'), 0); eq(db.alugueis[0].valor, 1500); eq(db.alugueis[0].vencimento, '2027-05-31')
  assert.throws(() => a.reajustar(db, 'c', 5, '2028-04-14'), /12 meses/); a.reajustar(db, 'c', 5, '2028-04-16'); eq(db.contratos[0].valor, 3150)
  eq(a.encargos(db.alugueis[0], '2027-06-30').total, 1665); a.receberAluguel(db, db.alugueis[0].id, '2027-06-30'); a.repassar(db, db.alugueis[0].id, '2027-06-30'); eq(db.alugueis[0].repasse, 1515); integro(db)
})
test('temporada, rateio, assembleia e busca', () => {
  const db = demo(); const r = db.temporada[0]; assert.throws(() => a.reservar(db, { imovelId: 'im5', hospede: 'X', entrada: r.entrada, saida: r.saida, diaria: 1 }), /reservado/); a.reservar(db, { imovelId: 'im5', hospede: 'X', entrada: r.saida, saida: u.somaDias(r.saida, 2), diaria: 100 }); eq(db.temporada.at(-1).total, 200)
  const q = a.ratear(100, [1, 1, 1].map((fracao, i) => ({ id: String(i), fracao }))); eq(u.soma(q, (x) => x.valor), 100)
  a.votar(db, 'as1', 'un1', 'Sim'); assert.throws(() => a.votar(db, 'as1', 'un1', 'Não'), /já votou/); eq(a.combinar(db.leads[0], db.imoveis)[0].imovel.id, 'im4'); a.fecharProposta(db, 'pp1'); integro(db)
})
test('tarefas, ponto e utilidades', () => {
  const db = demo(); eq(a.gerarTarefas(db, u.somaMeses(u.hoje().slice(0, 7), -1)), 0); eq(a.vencimento({ dia: 20, ajuste: 'Prorroga' }, '2027-01'), '2027-02-22'); eq(a.vencimento({ dia: 20, ajuste: 'Antecipa' }, '2027-01'), '2027-02-19')
  eq(a.minutos(['22:00', '02:00', '03:00', '06:00']), 420); eq(a.saldoPonto({ jornadaDia: 8 }, ['08:00', '12:00', '13:00', '17:08']), 0); eq(a.saldoPonto({ jornadaDia: 8 }, ['08:00', '12:00', '13:00', '18:00']), 60)
  eq(u.cnpjValido('11.222.333/0001-81'), true); eq(u.cnpjValido('12.ABC.345/01DE-35'), true); eq(u.cnpjValido('12.ABC.345/01DE-36'), false); eq(u.cpfValido('529.982.247-25'), true)
  eq(u.somaMeses('2027-01-31', 1), '2027-02-28'); eq(u.somaMeses('2027-01', -1), '2026-12'); assert.deepEqual(u.parcelar(100, 3), [33.34, 33.33, 33.33]); assert.match(u.paraCsv(['a'], [['=1+1']]), /'=1\+1/)
})
