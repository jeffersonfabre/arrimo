const entidades: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const tag = (x: string, k: string) => (x.match(new RegExp(`<${k}(?:\\s[^>]*)?>([\\s\\S]*?)</${k}>`))?.[1] || '').trim()
const texto = (x: string, k: string) => tag(x, k).replace(/&(amp|lt|gt|quot|apos);/g, (_, e) => entidades[e])
/** Lê os dados de uma NF-e (modelo 55) recebida em XML. */
export const lerNfe = (xml: string) => {
  const inf = tag(xml, 'infNFe'), emit = tag(inf, 'emit'), ide = tag(inf, 'ide')
  if (!inf || !emit) throw Error('O arquivo não parece ser um XML de NF-e')
  const itens = (inf.match(/<det\s[\s\S]*?<\/det>/g) || []).map((d) => {
    const p = tag(d, 'prod'), ean = texto(p, 'cEAN')
    return { codigo: texto(p, 'cProd'), ean: /^\d{8,14}$/.test(ean) ? ean : '', nome: texto(p, 'xProd'), ncm: texto(p, 'NCM'), unidade: texto(p, 'uCom'), qtd: Number(texto(p, 'qCom')), preco: Number(texto(p, 'vUnCom')) }
  })
  if (!itens.length || itens.some((i) => !(i.qtd > 0) || !(i.preco >= 0))) throw Error('A nota não tem itens válidos')
  return {
    chave: xml.match(/Id="NFe(\w{44})"/)?.[1] || '', numero: texto(ide, 'nNF'), data: texto(ide, 'dhEmi').slice(0, 10),
    fornecedor: { nome: texto(emit, 'xNome'), doc: texto(emit, 'CNPJ') || texto(emit, 'CPF') }, itens,
    total: Number(texto(tag(inf, 'ICMSTot'), 'vNF')), vencimentos: (inf.match(/<dup>[\s\S]*?<\/dup>/g) || []).map((d) => ({ data: texto(d, 'dVenc'), valor: Number(texto(d, 'vDup')) })).filter((d) => d.data && d.valor > 0),
  }
}
