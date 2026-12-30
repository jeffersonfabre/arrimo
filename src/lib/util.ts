/** Arredonda a centavos; a folga corrige meios centavos que o ponto flutuante guarda um pouco abaixo. */
export const r2 = (n: number) => (Math.sign(n) * Math.round(Math.abs(n) * 100 + 1e-6)) / 100 || 0
export const soma = (l: readonly any[], f: (x: any) => number) => r2(l.reduce((s, x) => s + (f(x) || 0), 0))
export const real = (n: number) => (n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export const num = (n: number, c = 0) => (n || 0).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: Math.max(c, 3) })
export const pct = (n: number, c = 2) => (n * 100).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }) + '%'
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)

// Datas são sempre texto AAAA-MM-DD; competências, AAAA-MM.
const p = (n: number) => String(n).padStart(2, '0')
export const iso = (d: Date) => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
export const hoje = () => iso(new Date())
export const agora = () => { const d = new Date(); return `${p(d.getHours())}:${p(d.getMinutes())}` }
export const paraData = (s: string) => new Date(s.slice(0, 10) + 'T12:00:00')
export const somaDias = (s: string, n: number) => { const d = paraData(s); d.setDate(d.getDate() + n); return iso(d) }
export const diasEntre = (a: string, b: string) => Math.round((paraData(b).getTime() - paraData(a).getTime()) / 864e5)
export const diasNoMes = (comp: string) => new Date(+comp.slice(0, 4), +comp.slice(5, 7), 0).getDate()
export const somaMeses = (s: string, n: number) => {
  const total = +s.slice(0, 4) * 12 + (+s.slice(5, 7) - 1) + n
  const comp = `${Math.floor(total / 12)}-${p((total % 12) + 1)}`
  return s.length === 7 ? comp : `${comp}-${p(Math.min(+s.slice(8, 10), diasNoMes(comp)))}`
}
export const noMes = (comp: string, dia: number) => `${comp}-${p(Math.min(dia, diasNoMes(comp)))}`
export const dataBR = (s?: string) => (s ? s.slice(0, 10).split('-').reverse().join('/') : '')
export const compBR = (s?: string) => (s ? `${s.slice(5, 7)}/${s.slice(0, 4)}` : '')
/** Só tira fim de semana; feriados não são considerados. */
export const diaUtil = (s: string, sentido: 1 | -1) => { while ([0, 6].includes(paraData(s).getDay())) s = somaDias(s, sentido); return s }

/** Divide um valor em n partes que somam exatamente o total. */
export const parcelar = (total: number, n: number) => {
  const cent = Math.round(total * 100), base = Math.floor(cent / n)
  return Array.from({ length: n }, (_, i) => (base + (i < cent - base * n ? 1 : 0)) / 100)
}

export const cpfValido = (v: string) => {
  const d = v.replace(/\D/g, '')
  if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false
  const dv = (n: number) => { let s = 0; for (let i = 0; i < n; i++) s += +d[i] * (n + 1 - i); return ((s * 10) % 11) % 10 }
  return dv(9) === +d[9] && dv(10) === +d[10]
}
/** Aceita o CNPJ numérico e o alfanumérico (cada caractere vale o código ASCII menos 48). */
export const cnpjValido = (v: string) => {
  const c = v.toUpperCase().replace(/[^0-9A-Z]/g, '')
  if (!/^[0-9A-Z]{12}\d{2}$/.test(c) || /^(.)\1+$/.test(c)) return false
  const dv = (n: number) => {
    let s = 0, peso = 2
    for (let i = n - 1; i >= 0; i--) { s += (c.charCodeAt(i) - 48) * peso; peso = peso === 9 ? 2 : peso + 1 }
    return s % 11 < 2 ? 0 : 11 - (s % 11)
  }
  return dv(12) === +c[12] && dv(13) === +c[13]
}
export const docValido = (v: string) => cpfValido(v) || cnpjValido(v)

/** Neutraliza texto que uma planilha leria como fórmula. */
const celula = (v: any) => {
  let s = v == null ? '' : typeof v === 'number' ? String(v).replace('.', ',') : String(v)
  if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = "'" + s
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
export const paraCsv = (cab: string[], linhas: any[][]) => '\ufeff' + [cab, ...linhas].map((l) => l.map(celula).join(';')).join('\r\n')
