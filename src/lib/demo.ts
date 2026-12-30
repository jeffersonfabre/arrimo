import { hoje, somaDias, somaMeses, noMes, r2 } from './util.ts'
import * as a from './acoes.ts'

/* Dados inventados. As datas são calculadas a partir de hoje para a demonstração nunca ficar velha. */
const LISTAS = ['pessoas', 'produtos', 'movimentos', 'pedidos', 'caixas', 'vendasPdv', 'compras', 'os', 'negocios', 'agenda', 'fichas', 'ordens', 'contas', 'bancos', 'movBanco', 'extrato', 'lancamentos',
  'empresas', 'faturamentos', 'modelos', 'tarefas', 'funcionarios', 'variaveis', 'folhas', 'pontos', 'processos', 'validades', 'documentos', 'atendimentos',
  'imoveis', 'contratos', 'alugueis', 'temporada', 'condominios', 'unidades', 'despesasCond', 'cotas', 'reservasArea', 'assembleias', 'mural', 'leads', 'visitas', 'propostas', 'usuarios', 'registro']

export const vazio = (nome = 'Minha empresa'): a.Db => {
  const db: a.Db = { config: { nome, doc: '', cidade: '', pixChave: '', usuario: 'Administrador', bancoPrincipal: 'b1', bancoCaixa: 'b2', demo: false } }
  for (const t of LISTAS) db[t] = []
  db.bancos = [{ id: 'b1', nome: 'Conta corrente', saldoInicial: 0 }, { id: 'b2', nome: 'Caixa da loja', saldoInicial: 0 }]
  db.usuarios = [{ id: 'u1', nome: 'Administrador', perfil: 'Administrador' }]
  db.modelos = [
    { id: 'm1', nome: 'DAS do Simples Nacional', dia: 20, mesesDepois: 1, ajuste: 'Prorroga', regimes: ['Simples Nacional'], etapas: ['Receber notas', 'Apurar', 'Enviar guia'] },
    { id: 'm2', nome: 'eSocial: fechamento da folha', dia: 15, mesesDepois: 1, ajuste: 'Prorroga', regimes: ['Simples Nacional', 'Lucro Presumido', 'Lucro Real'], etapas: ['Conferir ponto', 'Calcular folha', 'Transmitir'] },
    { id: 'm3', nome: 'FGTS Digital', dia: 20, mesesDepois: 1, ajuste: 'Antecipa', regimes: ['Simples Nacional', 'Lucro Presumido', 'Lucro Real'], etapas: ['Gerar guia', 'Enviar ao cliente'] },
    { id: 'm4', nome: 'EFD-Reinf', dia: 15, mesesDepois: 1, ajuste: 'Prorroga', regimes: ['Lucro Presumido', 'Lucro Real'], etapas: ['Conferir retenções', 'Transmitir'] },
    { id: 'm5', nome: 'DCTFWeb', dia: 31, mesesDepois: 1, ajuste: 'Antecipa', regimes: ['Lucro Presumido', 'Lucro Real'], etapas: ['Conferir débitos', 'Transmitir', 'Enviar guia'] },
    { id: 'm6', nome: 'Balancete mensal', dia: 25, mesesDepois: 1, ajuste: 'Antecipa', regimes: ['Lucro Presumido', 'Lucro Real'], etapas: ['Conciliar bancos', 'Revisar', 'Publicar'] },
  ]
  return db
}

const cnpj = (n: number) => {
  const b = '99000' + String(n).padStart(3, '0') + '0001'
  const dv = (s: string) => { let t = 0, p = 2; for (let i = s.length - 1; i >= 0; i--) { t += +s[i] * p; p = p === 9 ? 2 : p + 1 } return t % 11 < 2 ? 0 : 11 - (t % 11) }
  const x = b + dv(b), c = x + dv(x); return c.replace(/(..)(...)(...)(....)(..)/, '$1.$2.$3/$4-$5')
}

export const demo = (): a.Db => {
  const db = vazio('Casa Aurora (demonstração)'), h = hoje(), mes = h.slice(0, 7), ha = (n: number) => somaDias(h, -n), em = (n: number) => somaDias(h, n)
  Object.assign(db.config, { demo: true, doc: cnpj(1), cidade: 'Petrópolis', pixChave: 'demo@example.com', usuario: 'Helena Prado' })
  db.bancos[0].saldoInicial = 48000; db.bancos[1].saldoInicial = 600
  const inicio = noMes(somaMeses(mes, -6), 1)
  a.lancar(db, { data: inicio, debito: '1.1.1', credito: '2.3.1', valor: 48600, historico: 'Capital inicial', origem: 'abertura' })

  const P = (id: string, nome: string, tipo: string, limite = 0, fone = '') => db.pessoas.push({ id, nome, tipo, limite, fone, email: id + '@example.com', cidade: 'Petrópolis', doc: '' })
  P('c1', 'Ateliê Folha Seca', 'Cliente', 9000, '(24) 90000-0001'); P('c2', 'Pousada do Mirante Azul', 'Cliente', 20000, '(24) 90000-0002'); P('c3', 'Marcos Tavares', 'Cliente', 1500, '(24) 90000-0003')
  P('c4', 'Café Beira-Rio', 'Cliente', 6000, '(24) 90000-0004'); P('c5', 'Lívia Andrade', 'Cliente', 1200, '(24) 90000-0005'); P('f1', 'Madeiras Serra Alta', 'Fornecedor'); P('f2', 'Tecidos Linha Reta', 'Fornecedor'); P('f3', 'Distribuidora Vale Verde', 'Fornecedor')
  const X = (id: string, codigo: string, nome: string, tipo: string, unidade: string, custo: number, preco: number, estoque: number, minimo: number, extra = {}) => db.produtos.push({ id, codigo, nome, tipo, unidade, custo, preco, estoque, minimo, ...extra })
  X('p1', '1001', 'Banqueta de pinus', 'Produto', 'UN', 62, 149, 64, 10, { ean: '7890000000017', categoria: 'Móveis' }); X('p2', '1002', 'Mesa lateral', 'Produto', 'UN', 118, 289, 41, 6, { ean: '7890000000024', categoria: 'Móveis' })
  X('p3', '1003', 'Almofada de linho', 'Produto', 'UN', 27, 79, 120, 20, { ean: '7890000000031', categoria: 'Decoração' }); X('p4', '1004', 'Vela aromática', 'Produto', 'UN', 11, 34.9, 95, 25, { ean: '7890000000048', categoria: 'Decoração', validade: em(21) })
  X('p5', '1005', 'Café torrado 500 g', 'Produto', 'UN', 19.5, 38, 46, 15, { ean: '7890000000055', categoria: 'Empório', validade: em(75) }); X('p6', '1006', 'Luminária de mesa', 'Produto', 'UN', 74, 189, 9, 8, { ean: '7890000000062', categoria: 'Decoração' })
  X('i1', '2001', 'Tábua de pinus 2 m', 'Insumo', 'UN', 14.5, 0, 130, 40); X('i2', '2002', 'Parafuso 5x50', 'Insumo', 'UN', 0.12, 0, 3200, 500); X('i3', '2003', 'Verniz fosco', 'Insumo', 'L', 38, 0, 11, 4)
  X('s1', '3001', 'Montagem no local', 'Serviço', 'UN', 0, 120, 0, 0); X('s2', '3002', 'Entrega na cidade', 'Serviço', 'UN', 0, 45, 0, 0)
  a.lancar(db, { data: inicio, debito: '1.1.3', credito: '2.3.1', valor: r2(db.produtos.reduce((s: number, p: any) => s + p.estoque * p.custo, 0)), historico: 'Estoque inicial', origem: 'abertura' })
  db.fichas.push({ id: 'ft1', produtoId: 'p1', itens: [{ produtoId: 'i1', qtd: 3 }, { produtoId: 'i2', qtd: 12 }, { produtoId: 'i3', qtd: 0.15 }] })

  const vendas: [number, string, any[], number, number][] = [
    [172, 'c2', [['p1', 8], ['p2', 4]], 2, 0], [158, 'c4', [['p5', 6], ['p3', 6]], 1, 0], [139, 'c1', [['p2', 5], ['s1', 1]], 2, 60], [121, 'c2', [['p3', 18], ['p6', 2]], 2, 0], [104, 'c4', [['p1', 9], ['s2', 1]], 1, 0],
    [88, 'c1', [['p2', 7], ['p4', 10]], 2, 100], [67, 'c2', [['p1', 10], ['p2', 4], ['s1', 2]], 3, 0], [49, 'c4', [['p5', 8], ['p4', 12]], 1, 0], [33, 'c1', [['p3', 22], ['p2', 3]], 2, 0], [12, 'c2', [['p1', 7], ['p2', 5], ['s2', 1]], 2, 80]]
  for (const [d, clienteId, it, parcelas, desconto] of vendas) {
    const p = a.salvarPedido(db, { clienteId, parcelas, desconto, data: ha(d), itens: it.map(([produtoId, qtd]: any) => ({ produtoId, qtd, preco: a.produto(db, produtoId).preco })) })
    // recebe o que já venceu, para a demonstração respeitar o limite de cada cliente
    for (const c of db.contas.filter((x: any) => x.tipo === 'receber' && x.status === 'Aberta' && x.vencimento <= ha(d))) a.baixarConta(db, c.id, { data: c.vencimento, bancoId: 'b1', valor: c.valor })
    a.faturar(db, p.id, ha(d))
  }
  for (const c of db.contas.filter((x: any) => x.tipo === 'receber' && x.status === 'Aberta' && x.vencimento < ha(6))) a.baixarConta(db, c.id, { data: c.vencimento, bancoId: 'b1', valor: c.valor })
  a.criarConta(db, { tipo: 'receber', descricao: 'Encomenda de vitrine', valor: 640, vencimento: ha(4), emissao: ha(24), categoria: 'Venda de mercadorias', pessoaId: 'c3' })
  a.salvarPedido(db, { clienteId: 'c5', itens: [{ produtoId: 'p6', qtd: 1, preco: 189 }, { produtoId: 'p3', qtd: 2, preco: 79 }], data: ha(1) })
  a.salvarPedido(db, { clienteId: 'c4', itens: [{ produtoId: 'p1', qtd: 4, preco: 149 }], status: 'Pedido', data: ha(2), parcelas: 2 })
  for (let i = 5; i >= 0; i--) {
    const c = somaMeses(mes, -i)
    for (const [descricao, valor, dia, categoria] of [['Aluguel da loja', 1450, 8, 'Aluguel e ocupação'], ['Energia e internet', 312.4 + i * 9, 14, 'Administrativas'], ['Contabilidade', 420, 20, 'Administrativas']] as any[]) {
      const venc = noMes(c, dia), n = a.criarConta(db, { tipo: 'pagar', descricao, valor, vencimento: venc, emissao: noMes(c, 1), categoria })
      if (venc < h) a.baixarConta(db, n.id, { data: venc, bancoId: 'b1', valor })
    }
  }
  a.criarConta(db, { tipo: 'pagar', descricao: 'Manutenção da serra', valor: 380, vencimento: em(5), categoria: 'Administrativas' })
  a.salvarCompra(db, { fornecedorId: 'f1', itens: [{ produtoId: 'i1', qtd: 60, preco: 14.2 }, { produtoId: 'i3', qtd: 6, preco: 37 }], data: ha(3), parcelas: 2 })
  a.salvarCompra(db, { fornecedorId: 'f3', itens: [{ produtoId: 'p5', qtd: 40, preco: 19 }], data: ha(1), status: 'Cotação' })
  a.salvarOs(db, { clienteId: 'c3', equipamento: 'Cadeira de jantar', descricao: 'Trocar encosto e refazer o acabamento', tecnico: 'Rui Moreira', maoDeObra: 160, itens: [{ produtoId: 's2', qtd: 1, preco: 45 }], data: ha(2) })
  db.ordens.push({ id: 'op1', numero: 1, data: ha(1), produtoId: 'p1', qtd: 20, status: 'Planejada' })
  db.negocios = [{ id: 'n1', titulo: 'Mobiliário para 12 quartos', contato: 'Pousada do Mirante Azul', valor: 18400, etapa: 'Proposta', origem: 'Indicação', proximo: em(2) }, { id: 'n2', titulo: 'Kit de boas-vindas', contato: 'Café Beira-Rio', valor: 2200, etapa: 'Contato', origem: 'Instagram', proximo: em(1) }, { id: 'n3', titulo: 'Decoração de escritório', contato: 'Estúdio Norte', valor: 7600, etapa: 'Novo', origem: 'Site', proximo: em(4) }, { id: 'n4', titulo: 'Reposição trimestral', contato: 'Ateliê Folha Seca', valor: 5100, etapa: 'Negociação', origem: 'Cliente', proximo: h }]
  db.agenda = [{ id: 'g1', data: h, hora: '10:00', titulo: 'Medição na pousada', pessoa: 'Pousada do Mirante Azul', responsavel: 'Rui Moreira', status: 'Marcado' }, { id: 'g2', data: em(1), hora: '15:30', titulo: 'Entrega e montagem', pessoa: 'Café Beira-Rio', responsavel: 'Rui Moreira', status: 'Marcado' }]

  const E = (id: string, nome: string, regime: string, anexo: string, responsavel: string, base: number, folha: number, n: number) => {
    db.empresas.push({ id, nome, doc: cnpj(n), regime, anexo, responsavel, email: id + '@example.com' })
    for (let i = 13; i >= 0; i--) db.faturamentos.push({ id: id + i, empresaId: id, competencia: somaMeses(mes, -i), receita: r2(base * (1 + ((i * 7 + n * 3) % 9) / 50)), folha })
  }
  E('e1', 'Padaria Trigo Bom', 'Simples Nacional', 'I', 'Caio Lemos', 61000, 14200, 11); E('e2', 'Clínica Passo Leve', 'Simples Nacional', 'V', 'Caio Lemos', 43000, 13900, 12); E('e3', 'Metalúrgica Prensa Forte', 'Lucro Presumido', '', 'Duda Rocha', 288000, 71000, 13); E('e4', 'Loja Pé na Trilha', 'Simples Nacional', 'I', 'Duda Rocha', 342000, 38000, 14)
  a.gerarTarefas(db, somaMeses(mes, -2)); for (const t of db.tarefas) { t.etapas.forEach((e: any) => (e.feito = true)); t.status = 'Concluída'; t.concluidaEm = t.vencimento }
  a.gerarTarefas(db, somaMeses(mes, -1)); db.tarefas.filter((t: any) => t.status !== 'Concluída').forEach((t: any, i: number) => { if (i % 5 !== 2) { t.etapas.forEach((e: any) => (e.feito = true)); t.status = 'Concluída'; t.concluidaEm = t.vencimento < h ? t.vencimento : h } })
  const F = (id: string, empresaId: string, nome: string, cargo: string, salario: number, meses: number, dependentes = 0) => db.funcionarios.push({ id, empresaId, nome, cargo, salario, dependentes, admissao: noMes(somaMeses(mes, -meses), 5), jornada: 220, jornadaDia: 8, status: 'Ativo' })
  F('t1', a.PROPRIA, 'Rui Moreira', 'Marceneiro', 2950, 31, 1); F('t2', a.PROPRIA, 'Bia Fontes', 'Vendedora', 2180, 14); F('t3', 'e1', 'Ana Queiroz', 'Padeira', 2640, 22, 2); F('t4', 'e1', 'Téo Barros', 'Atendente', 1880, 7); F('t5', 'e3', 'Iara Mello', 'Engenheira', 8900, 40, 1); F('t6', 'e3', 'Vitor Paz', 'Soldador', 4300, 18)
  for (let i = 1; i <= 6; i++) { const d = ha(i); if ([0, 6].includes(new Date(d + 'T12:00:00').getDay())) continue; db.pontos.push({ id: 'pt1' + i, funcionarioId: 't1', data: d, batidas: ['08:02', '12:00', '13:00', i === 2 ? '18:25' : '17:04'] }, { id: 'pt2' + i, funcionarioId: 't2', data: d, batidas: ['09:00', '13:00', '14:00', i === 3 ? '17:10' : '18:00'] }) }
  for (const i of [2, 1]) a.fecharFolha(db, a.PROPRIA, somaMeses(mes, -i))
  for (const c of db.contas.filter((x: any) => x.origem.startsWith('folha:') && x.vencimento < h)) a.baixarConta(db, c.id, { data: c.vencimento, bancoId: 'b1', valor: c.valor })
  const comp = noMes(somaMeses(mes, -1), 28)
  a.lancar(db, { empresaId: 'e1', data: noMes(somaMeses(mes, -3), 1), debito: '1.1.1', credito: '2.3.1', valor: 30000, historico: 'Capital' })
  a.lancar(db, { empresaId: 'e1', data: comp, debito: '1.1.1', credito: '3.1.1', valor: 62400, historico: 'Vendas do mês' }); a.lancar(db, { empresaId: 'e1', data: comp, debito: '4.1.1', credito: '1.1.1', valor: 27150, historico: 'Insumos consumidos' }); a.fecharFolha(db, 'e1', somaMeses(mes, -1))
  db.processos = [
    { id: 'l1', empresa: 'Estúdio Norte', tipo: 'Abertura', responsavel: 'Duda Rocha', inicio: ha(12), status: 'Em andamento', etapas: [['Viabilidade', 1], ['Contrato social', 1], ['Junta comercial', 0], ['CNPJ', 0], ['Inscrição municipal', 0], ['Alvará', 0]].map(([nome, f]) => ({ nome, feito: !!f, em: f ? ha(6) : undefined })) },
    { id: 'l2', empresa: 'Padaria Trigo Bom', tipo: 'Alteração', responsavel: 'Caio Lemos', inicio: ha(5), status: 'A fazer', etapas: ['Minuta da alteração', 'Assinaturas', 'Junta comercial', 'Atualização cadastral'].map((nome) => ({ nome, feito: false })) }]
  db.validades = [{ id: 'v1', empresaId: 'e1', tipo: 'Certificado digital A1', numero: '', validade: em(18) }, { id: 'v2', empresaId: 'e2', tipo: 'CND federal', numero: '', validade: em(96) }, { id: 'v3', empresaId: 'e3', tipo: 'Certidão do FGTS', numero: '', validade: ha(3) }, { id: 'v4', empresaId: 'e4', tipo: 'Alvará de funcionamento', numero: '', validade: em(140) }]
  db.atendimentos = [{ id: 'at1', empresaId: 'e1', assunto: 'Dúvida sobre férias da equipe', canal: 'WhatsApp', status: 'Aberto', aberto: ha(1), mensagens: [{ de: 'Cliente', texto: 'Posso dividir as férias da Ana em dois períodos?', em: ha(1) }] }, { id: 'at2', empresaId: 'e4', assunto: 'Aviso de limite do Simples', canal: 'E-mail', status: 'Aguardando cliente', aberto: ha(4), mensagens: [{ de: 'Escritório', texto: 'O faturamento está perto do limite. Vamos marcar uma conversa?', em: ha(4) }] }]

  const I = (id: string, codigo: string, titulo: string, tipo: string, finalidade: string, bairro: string, quartos: number, area: number, valorVenda: number, valorAluguel: number, proprietario: string, status = 'Disponível') => db.imoveis.push({ id, codigo, titulo, tipo, finalidade, bairro, cidade: 'Petrópolis', quartos, vagas: 1, area, valorVenda, valorAluguel, proprietario, status })
  I('im1', 'AP-101', 'Apartamento com varanda', 'Apartamento', 'Locação', 'Centro', 2, 68, 0, 1850, 'Olga Ramires', 'Alugado'); I('im2', 'CA-204', 'Casa com quintal', 'Casa', 'Locação', 'Valparaíso', 3, 140, 0, 3200, 'Nestor Vidal', 'Alugado'); I('im3', 'AP-330', 'Cobertura duplex', 'Apartamento', 'Venda', 'Centro', 3, 156, 690000, 0, 'Olga Ramires')
  I('im4', 'CA-118', 'Casa de vila reformada', 'Casa', 'Venda e locação', 'Valparaíso', 2, 92, 420000, 2300, 'Família Brandt'); I('im5', 'CH-012', 'Chalé na serra', 'Chalé', 'Temporada', 'Itaipava', 2, 80, 0, 0, 'Nestor Vidal'); I('im6', 'AP-212', 'Studio mobiliado', 'Apartamento', 'Locação', 'Centro', 1, 34, 0, 1290, 'Olga Ramires')
  db.contratos = [
    { id: 'ct1', numero: 1, imovelId: 'im1', locatario: 'Sara Lopes', email: 'sara@example.com', inicio: somaMeses(em(8), -12), fim: somaMeses(em(8), 18), valor: 1850, diaVencimento: 10, indice: 'IPCA', taxaAdm: 10, garantia: 'Caução', seguroVence: em(25), status: 'Ativo' },
    { id: 'ct2', numero: 2, imovelId: 'im2', locatario: 'Gil Nogueira', email: 'gil@example.com', inicio: somaMeses(h, -5), fim: somaMeses(h, 25), valor: 3200, diaVencimento: 5, indice: 'IGP-M', taxaAdm: 8, garantia: 'Seguro fiança', seguroVence: em(200), status: 'Ativo' }]
  for (const i of [3, 2]) a.gerarAlugueis(db, somaMeses(mes, -i))
  for (const x of db.alugueis) { const c = db.contratos.find((y: any) => y.id === x.contratoId); if (x.vencimento < h && !(c.id === 'ct2' && x.competencia === somaMeses(mes, -2))) { a.receberAluguel(db, x.id, x.vencimento); a.repassar(db, x.id, x.vencimento) } }
  a.gerarAlugueis(db, somaMeses(mes, -1))
  a.reservar(db, { imovelId: 'im5', hospede: 'Família Teles', entrada: em(9), saida: em(13), diaria: 480 })
  db.condominios = [{ id: 'cd1', nome: 'Residencial Pedra Clara', sindico: 'Mauro Pires', mandatoFim: em(44), fundoReserva: 10, diaVencimento: 10, areas: 'Salão de festas, Churrasqueira, Quadra' }]
  db.unidades = [['101', 'Sílvia Neto', 1], ['102', 'Otto Reis', 1], ['201', 'Nair Campos', 1], ['202', 'Beto Lins', 1], ['Cobertura', 'Família Assis', 1.8]].map(([nome, morador, fracao], i) => ({ id: 'un' + i, condominioId: 'cd1', nome, morador, fracao }))
  for (const i of [1, 0]) for (const [descricao, valor] of [['Portaria e limpeza', 3100], ['Água e luz das áreas comuns', 742.3], ['Manutenção do elevador', 590]] as [string, number][]) db.despesasCond.push({ id: `d${i}${descricao.length}`, condominioId: 'cd1', competencia: somaMeses(mes, -i), descricao, valor })
  a.gerarCotas(db, 'cd1', somaMeses(mes, -1))
  a.reservarArea(db, { condominioId: 'cd1', area: 'Churrasqueira', data: em(6), unidadeId: 'un1' })
  db.assembleias = [{ id: 'as1', condominioId: 'cd1', titulo: 'Trocar a iluminação da garagem por LED?', opcoes: ['Sim', 'Não', 'Abstenção'], votos: { un0: 'Sim', un2: 'Sim', un3: 'Não' }, encerra: em(7) }]
  db.mural = [{ id: 'mu1', condominioId: 'cd1', tipo: 'Aviso', titulo: 'Limpeza da caixa d’água', texto: 'Haverá interrupção das 9h às 12h.', data: em(3), autor: 'Mauro Pires' }, { id: 'mu2', condominioId: 'cd1', tipo: 'Classificado', titulo: 'Bicicleta infantil', texto: 'Aro 16, pouco uso.', data: ha(2), autor: 'Nair Campos' }]
  db.leads = [{ id: 'ld1', nome: 'Jonas Peixoto', fone: '(24) 90000-0011', origem: 'Portal', etapa: 'Visita', finalidade: 'Venda', bairro: 'Valparaíso', quartos: 2, maximo: 450000 }, { id: 'ld2', nome: 'Clara Diniz', fone: '(24) 90000-0012', origem: 'Instagram', etapa: 'Novo', finalidade: 'Locação', bairro: 'Centro', quartos: 1, maximo: 1500 }, { id: 'ld3', nome: 'Raul Sena', fone: '(24) 90000-0013', origem: 'Indicação', etapa: 'Proposta', finalidade: 'Venda', bairro: 'Centro', quartos: 3, maximo: 700000 }]
  db.visitas = [{ id: 'vs1', leadId: 'ld1', imovelId: 'im4', data: em(1), hora: '11:00', corretor: 'Helena Prado', parecer: '' }]
  db.propostas = [{ id: 'pp1', leadId: 'ld3', imovelId: 'im3', valor: 665000, percentual: 5, status: 'Em análise', data: ha(1) }]
  db.usuarios = [{ id: 'u1', nome: 'Helena Prado', perfil: 'Administrador' }, { id: 'u2', nome: 'Bia Fontes', perfil: 'Vendas' }, { id: 'u3', nome: 'Caio Lemos', perfil: 'Contábil' }, { id: 'u4', nome: 'Iris Matos', perfil: 'Imobiliária' }]
  return db
}
