import { r2, diasEntre } from './util.ts'

export const crc16 = (s: string) => {
  let c = 0xffff
  for (const ch of s) { c ^= ch.charCodeAt(0) << 8; for (let i = 0; i < 8; i++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff }
  return c.toString(16).toUpperCase().padStart(4, '0')
}
const limpo = (s: string, n: number) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9 .\-]/g, '').trim().slice(0, n)
const campo = (id: string, v: string) => id + String(v.length).padStart(2, '0') + v
/** Pix copia e cola estático (padrão BR Code do Banco Central). */
export const pix = (e: { chave: string; nome: string; cidade: string; valor: number; txid: string }) => {
  if (!e.chave) throw Error('Informe a chave Pix em Ajustes')
  const s = campo('00', '01') + campo('26', campo('00', 'br.gov.bcb.pix') + campo('01', e.chave)) + campo('52', '0000') + campo('53', '986') +
    campo('54', e.valor.toFixed(2)) + campo('58', 'BR') + campo('59', limpo(e.nome, 25) || 'RECEBEDOR') + campo('60', limpo(e.cidade, 15) || 'BRASIL') +
    campo('62', campo('05', e.txid.replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***')) + '6304'
  return s + crc16(s)
}

export const lerOfx = (t: string) => {
  const v = (b: string, k: string) => b.match(new RegExp(`<${k}>([^<\\r\\n]*)`, 'i'))?.[1].trim() || ''
  const l = (t.match(/<STMTTRN>[\s\S]*?(?=<\/STMTTRN>|<STMTTRN>|<\/BANKTRANLIST>|$)/gi) || []).map((b) => {
    const d = v(b, 'DTPOSTED'), bruto = v(b, 'TRNAMT')
    return { data: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`, valor: r2(Number(bruto.includes(',') ? bruto.replace(/\./g, '').replace(',', '.') : bruto)), descricao: v(b, 'MEMO') || v(b, 'NAME') || 'Sem descrição', fitid: v(b, 'FITID') }
  }).filter((x) => /^\d{4}-\d\d-\d\d$/.test(x.data) && Number.isFinite(x.valor) && x.valor !== 0)
  if (!l.length) throw Error('Nenhum lançamento encontrado. O arquivo é um extrato OFX?')
  return l
}
/** Procura o melhor par para uma linha do extrato: mesmo valor e até 5 dias de diferença. */
export const sugerir = <T extends { valor: number; data: string }>(linha: { valor: number; data: string }, candidatos: T[]) =>
  candidatos.filter((c) => Math.abs(c.valor - linha.valor) < 0.005 && Math.abs(diasEntre(c.data, linha.data)) <= 5)
    .sort((a, b) => Math.abs(diasEntre(a.data, linha.data)) - Math.abs(diasEntre(b.data, linha.data)))[0]
