import { useSyncExternalStore } from 'react'
import type { Db } from './acoes.ts'
import { demo } from './demo.ts'
import { uid } from './util.ts'

// O sistema já se chamou Arrimo. A chave continua a mesma para não perder os dados já salvos no navegador.
const CHAVE = 'arrimo:1'
export const TABELAS = Object.keys(demo()).filter((k) => k !== 'config')
const ler = (): Db => { try { const t = localStorage.getItem(CHAVE); if (t) return conferir(JSON.parse(t)) } catch (e) { console.error('Dados ilegíveis, abrindo a demonstração', e) } return demo() }
/** Um backup só entra se tiver o formato esperado. */
export const conferir = (d: any): Db => {
  if (!d || typeof d !== 'object' || typeof d.config?.nome !== 'string') throw Error('O arquivo não é um backup do Carol em Dia')
  for (const t of TABELAS) { if (d[t] === undefined) d[t] = []; if (!Array.isArray(d[t])) throw Error('Backup danificado em: ' + t) }
  return d
}
let db = ler()
const ouvintes = new Set<() => void>()
const avisar = () => ouvintes.forEach((f) => f())
export const useDb = () => useSyncExternalStore((f) => { ouvintes.add(f); return () => ouvintes.delete(f) }, () => db)
export const atual = () => db

let avisos: { id: string; texto: string; erro: boolean }[] = []
const ouvAvisos = new Set<() => void>()
export const useAvisos = () => useSyncExternalStore((f) => { ouvAvisos.add(f); return () => ouvAvisos.delete(f) }, () => avisos)
export const avisa = (texto: string, erro = false) => {
  const id = uid(); avisos = [...avisos.slice(-2), { id, texto, erro }]; ouvAvisos.forEach((f) => f())
  setTimeout(() => { avisos = avisos.filter((a) => a.id !== id); ouvAvisos.forEach((f) => f()) }, erro ? 7000 : 3500)
}
const gravar = (novo: Db) => { try { localStorage.setItem(CHAVE, JSON.stringify(novo)) } catch { throw Error('O navegador não tem espaço para salvar. Exporte um backup e apague documentos grandes.') } db = novo; avisar() }

/** Executa uma alteração por inteiro ou não altera nada. Devolve se deu certo. */
export const agir = (nome: string, f: (db: Db) => any): boolean => {
  try {
    const novo = structuredClone(db), r = f(novo)
    novo.registro = [...novo.registro.slice(-299), { id: uid(), em: new Date().toISOString(), usuario: novo.config.usuario, acao: nome }]
    gravar(novo); avisa(typeof r === 'string' ? r : nome); return true
  } catch (e) { avisa((e as Error).message, true); return false }
}
export const trocar = (d: Db) => gravar(d)
window.addEventListener('storage', (e) => { if (e.key === CHAVE) { db = ler(); avisar() } })
