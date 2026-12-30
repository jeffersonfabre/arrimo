import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Plus, Search, Download, X, Trash2, Pencil } from 'lucide-react'
import { agir } from './lib/store.ts'
import { hoje, paraCsv, uid, real, num, dataBR } from './lib/util.ts'

export type Campo = { k: string; r: string; t?: 'texto' | 'num' | 'dinheiro' | 'data' | 'mes' | 'hora' | 'sel' | 'area' | 'email'; op?: (string | [string, string])[]; obr?: boolean; larga?: boolean; dica?: string; min?: number; se?: (v: any) => boolean }
export type Col<T = any> = { r: string; v: (x: T) => ReactNode; o?: (x: T) => string | number; dir?: boolean }

export const Pagina = ({ titulo, sub, acoes, children }: { titulo: string; sub?: string; acoes?: ReactNode; children: ReactNode }) => (
  <main className="pagina" id="conteudo"><header className="topo"><div><h1>{titulo}</h1>{sub && <p>{sub}</p>}</div>{acoes && <div className="acoes">{acoes}</div>}</header>{children}</main>
)
export const Btn = ({ children, onClick, tipo = '', tit, dis, submit }: { children: ReactNode; onClick?: () => void; tipo?: string; tit?: string; dis?: boolean; submit?: boolean }) => (
  <button type={submit ? 'submit' : 'button'} className={'btn ' + tipo} onClick={onClick} title={tit} aria-label={tit} disabled={dis}>{children}</button>
)
export const Novo = ({ children, onClick }: { children: ReactNode; onClick: () => void }) => <Btn tipo="forte" onClick={onClick}><Plus size={17} aria-hidden />{children}</Btn>
const TOM: Record<string, string> = {}
for (const [tom, l] of Object.entries({
  bom: 'Baixada Faturado Recebida Concluída Conciliado Repassado Paga Aceita Disponível Ativo Funciona Faturada Fechado Recebido Válida Resolvido Realizado Ganho',
  aviso: 'Aberta Aberto Orçamento Cotação Planejada Parcial Marcado',
  ruim: 'Vencida Vencido Cancelado Cancelada Recusada Perdido Atrasada',
  info: 'Pedido Proposta Confirmada',
})) l.split(' ').forEach((s) => (TOM[s] = tom))
export const Selo = ({ children, tom }: { children: string; tom?: string }) => <span className={'selo ' + (tom || TOM[children] || '')}>{children}</span>
export const Num = ({ r, v, d, tom }: { r: string; v: ReactNode; d?: ReactNode; tom?: string }) => <div className={'num ' + (tom || '')}><span>{r}</span><strong>{v}</strong>{d && <small>{d}</small>}</div>
export const Nums = ({ children }: { children: ReactNode }) => <section className="nums">{children}</section>
export const Bloco = ({ titulo, acoes, children }: { titulo?: string; acoes?: ReactNode; children: ReactNode }) => <section className="bloco">{(titulo || acoes) && <header><h2>{titulo}</h2><div className="acoes">{acoes}</div></header>}{children}</section>
export const Nota = ({ children }: { children: ReactNode }) => <p className="nota">{children}</p>
export const Abas = ({ op, v, set }: { op: string[]; v: string; set: (s: string) => void }) => <nav className="abas" aria-label="Seções">{op.map((o) => <button key={o} className={o === v ? 'on' : ''} aria-current={o === v || undefined} onClick={() => set(o)}>{o}</button>)}</nav>
export const Escolha = ({ r, v, set, op }: { r: string; v: string; set: (s: string) => void; op: (string | [string, string])[] }) => <label className="escolha"><span>{r}</span><select value={v} onChange={(e) => set(e.target.value)}>{op.map((o) => { const [a, b] = Array.isArray(o) ? o : [o, o]; return <option key={a} value={a}>{b}</option> })}</select></label>
export const Mes = ({ v, set, r = 'Mês' }: { v: string; set: (s: string) => void; r?: string }) => <label className="escolha"><span>{r}</span><input type="month" value={v} onChange={(e) => e.target.value && set(e.target.value)} /></label>
export const Dia = ({ v, set, r }: { v: string; set: (s: string) => void; r: string }) => <label className="escolha"><span>{r}</span><input type="date" value={v} onChange={(e) => e.target.value && set(e.target.value)} /></label>
export const Vazio = ({ children }: { children: ReactNode }) => <p className="vazio">{children}</p>

export const Modal = ({ titulo, fechar, children, largo }: { titulo: string; fechar: () => void; children: ReactNode; largo?: boolean }) => {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current; if (!d.open) d.showModal() }, [])
  return <dialog ref={ref} className={largo ? 'largo' : ''} aria-label={titulo} onCancel={(e) => { e.preventDefault(); fechar() }}><header><h2>{titulo}</h2><Btn tipo="icone" tit="Fechar" onClick={fechar}><X size={18} /></Btn></header><div className="corpo">{children}</div></dialog>
}

const baixar = (nome: string, conteudo: BlobPart, tipo: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([conteudo], { type: tipo })); a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000) }
export const baixarArquivo = baixar
export const csv = (nome: string, cab: string[], linhas: any[][]) => baixar(`${nome}-${hoje()}.csv`, paraCsv(cab, linhas), 'text/csv;charset=utf-8')

/** Texto puro de uma célula, para busca, ordenação e CSV. */
const puro = (n: ReactNode): string => (n == null || typeof n === 'boolean' ? '' : typeof n === 'object' ? (Array.isArray(n) ? n.map(puro).join(' ') : puro((n as any).props?.children)) : String(n))
export const Tabela = <T extends { id?: string }>({ cols, linhas, abrir, nome, acoes, vazio = 'Nada por aqui ainda.', busca = true, filtro }: { cols: Col<T>[]; linhas: T[]; abrir?: (x: T) => void; nome?: string; acoes?: (x: T) => ReactNode; vazio?: string; busca?: boolean; filtro?: ReactNode }) => {
  const [q, setQ] = useState(''), [ord, setOrd] = useState<[number, number] | null>(null), [ate, setAte] = useState(50)
  const val = (c: Col<T>, x: T) => (c.o ? c.o(x) : puro(c.v(x)))
  const l = useMemo(() => {
    const alvo = q.trim().toLowerCase(); let r = alvo ? linhas.filter((x) => cols.some((c) => puro(c.v(x)).toLowerCase().includes(alvo))) : linhas
    if (ord) { const c = cols[ord[0]]; r = [...r].sort((a, b) => { const x = val(c, a), y = val(c, b); return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'pt-BR', { numeric: true })) * ord[1] }) }
    return r
  }, [linhas, q, ord])
  return <div className="tabela">
    {(busca || filtro || nome) && <div className="barra">{busca && <label className="busca"><Search size={16} aria-hidden /><input type="search" placeholder="Buscar" aria-label="Buscar" value={q} onChange={(e) => setQ(e.target.value)} /></label>}{filtro}{nome && <Btn onClick={() => csv(nome, cols.map((c) => c.r), l.map((x) => cols.map((c) => val(c, x))))}><Download size={16} aria-hidden />CSV</Btn>}</div>}
    {l.length ? <div className="rolagem"><table><thead><tr>{cols.map((c, i) => <th key={c.r} className={c.dir ? 'dir' : ''} aria-sort={ord?.[0] === i ? (ord[1] > 0 ? 'ascending' : 'descending') : undefined}><button onClick={() => setOrd([i, ord?.[0] === i ? -ord[1] : 1])}>{c.r}{ord?.[0] === i ? (ord[1] > 0 ? ' ↑' : ' ↓') : ''}</button></th>)}{acoes && <th><span className="oculto">Ações</span></th>}</tr></thead>
      <tbody>{l.slice(0, ate).map((x, i) => <tr key={x.id || i}>{cols.map((c, j) => <td key={c.r} data-r={c.r} className={c.dir ? 'dir' : ''}>{j === 0 && abrir ? <button className="link" onClick={() => abrir(x)}>{c.v(x)}</button> : c.v(x)}</td>)}{acoes && <td className="fim">{acoes(x)}</td>}</tr>)}</tbody></table></div> : <Vazio>{q ? 'Nada encontrado para essa busca.' : vazio}</Vazio>}
    {l.length > ate && <Btn onClick={() => setAte(ate + 100)}>Mostrar mais ({l.length - ate})</Btn>}
  </div>
}

export const Form = ({ campos, inicial = {}, salvar, rotulo = 'Salvar', extra, children }: { campos: Campo[]; inicial?: any; salvar: (v: any) => boolean | void; rotulo?: string; extra?: ReactNode; children?: (v: any, set: (v: any) => void) => ReactNode }) => {
  const [v, setV] = useState<any>(() => { const o = { ...inicial }; for (const c of campos) if (o[c.k] == null) o[c.k] = c.t === 'sel' && c.op?.length && c.obr ? (Array.isArray(c.op[0]) ? c.op[0][0] : c.op[0]) : ''; return o })
  const set = (n: any) => setV((a: any) => ({ ...a, ...n }))
  return <form className="form" onSubmit={(e) => { e.preventDefault(); const o = { ...v }; for (const c of campos) if (c.t === 'num' || c.t === 'dinheiro') o[c.k] = o[c.k] === '' ? 0 : +o[c.k]; salvar(o) }}>
    <div className="campos">{campos.filter((c) => !c.se || c.se(v)).map((c) => {
      const p = { id: 'f-' + c.k, value: v[c.k] ?? '', required: c.obr, onChange: (e: any) => set({ [c.k]: e.target.value }) }
      return <label key={c.k} className={c.larga || c.t === 'area' ? 'larga' : ''}><span>{c.r}{c.obr ? '' : ' (opcional)'}</span>
        {c.t === 'sel' ? <select {...p}>{!c.obr || !c.op.length ? <option value="">Escolha</option> : null}{c.op.map((o) => { const [a, b] = Array.isArray(o) ? o : [o, o]; return <option key={a} value={a}>{b}</option> })}</select>
          : c.t === 'area' ? <textarea rows={3} {...p} /> : <input {...p} type={{ num: 'number', dinheiro: 'number', data: 'date', mes: 'month', hora: 'time', email: 'email' }[c.t as string] || 'text'} step={c.t === 'dinheiro' ? '0.01' : c.t === 'num' ? 'any' : undefined} min={c.t === 'num' || c.t === 'dinheiro' ? c.min ?? 0 : undefined} />}
        {c.dica && <small>{c.dica}</small>}</label>
    })}</div>
    {children?.(v, set)}
    <footer>{extra}<Btn tipo="forte" submit>{rotulo}</Btn></footer>
  </form>
}

/** Cadastro completo de uma tabela: lista, busca, inclusão, edição, exclusão e CSV. */
export const Cadastro = ({ tabela, dados, cols, campos, singular, nome, padrao = {}, emUso, validar, filtro, acoes, vazio }: { tabela: string; dados: any[]; cols: Col[]; campos: Campo[]; singular: string; nome?: string; padrao?: any; emUso?: (x: any) => string | false; validar?: (v: any, db: any) => void; filtro?: ReactNode; acoes?: (x: any) => ReactNode; vazio?: string }) => {
  const [ed, setEd] = useState<any>(null), [apagar, setApagar] = useState(false)
  const fechar = () => { setEd(null); setApagar(false) }
  return <>
    <Tabela nome={nome || tabela} linhas={dados} cols={cols} abrir={setEd} acoes={acoes} vazio={vazio} filtro={<>{filtro}<Novo onClick={() => setEd({ ...padrao })}>{singular}</Novo></>} />
    {ed && <Modal titulo={ed.id ? `Editar ${singular.toLowerCase()}` : `Incluir ${singular.toLowerCase()}`} fechar={fechar}>
      <Form campos={campos} inicial={ed} salvar={(v) => { if (agir(`${singular}: salvo`, (db) => { validar?.(v, db); const i = db[tabela].findIndex((x: any) => x.id === v.id); if (i >= 0) db[tabela][i] = { ...db[tabela][i], ...v }; else db[tabela].push({ ...v, id: uid() }) })) fechar() }}
        extra={ed.id && (apagar ? <><span>Excluir de vez?</span><Btn tipo="perigo" onClick={() => { if (agir(`${singular}: excluído`, (db) => { const m = emUso?.(ed); if (m) throw Error(m); db[tabela] = db[tabela].filter((x: any) => x.id !== ed.id) })) fechar() }}>Sim, excluir</Btn><Btn onClick={() => setApagar(false)}>Não</Btn></> : <Btn onClick={() => setApagar(true)}><Trash2 size={16} aria-hidden />Excluir</Btn>)} />
    </Modal>}
  </>
}
export const Editar = ({ onClick }: { onClick: () => void }) => <Btn tipo="icone" tit="Editar" onClick={onClick}><Pencil size={16} /></Btn>

/** Itens de venda, compra e ordem de serviço. */
export const Itens = ({ itens, set, produtos, preco }: { itens: any[]; set: (l: any[]) => void; produtos: any[]; preco: 'preco' | 'custo' }) => {
  const muda = (i: number, n: any) => set(itens.map((x, j) => (j === i ? { ...x, ...n } : x)))
  return <div className="itens"><table><thead><tr><th>Item</th><th>Qtd.</th><th>Valor</th><th className="dir">Total</th><th /></tr></thead><tbody>{itens.map((x, i) => <tr key={i}>
    <td><select aria-label={`Item ${i + 1}`} value={x.produtoId} onChange={(e) => { const p = produtos.find((y) => y.id === e.target.value); muda(i, { produtoId: e.target.value, preco: p?.[preco] || 0 }) }}><option value="">Escolha</option>{produtos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></td>
    <td><input aria-label="Quantidade" type="number" min="0" step="any" value={x.qtd} onChange={(e) => muda(i, { qtd: +e.target.value })} /></td><td><input aria-label="Valor unitário" type="number" min="0" step="0.01" value={x.preco} onChange={(e) => muda(i, { preco: +e.target.value })} /></td>
    <td className="dir">{real(x.qtd * x.preco)}</td><td><Btn tipo="icone" tit="Tirar item" onClick={() => set(itens.filter((_, j) => j !== i))}><X size={16} /></Btn></td></tr>)}</tbody></table>
    <Btn onClick={() => set([...itens, { produtoId: '', qtd: 1, preco: 0 }])}><Plus size={16} aria-hidden />Item</Btn></div>
}

export const Rubricas = ({ c, rodape }: { c: { rubricas: any[]; proventos: number; descontos: number; liquido: number; fgts: number }; rodape?: ReactNode }) => <table className="recibo"><thead><tr><th>Verba</th><th className="dir">Proventos</th><th className="dir">Descontos</th></tr></thead><tbody>{c.rubricas.map((r) => <tr key={r.nome}><td>{r.nome}</td><td className="dir">{r.tipo === 'P' ? real(r.valor) : ''}</td><td className="dir">{r.tipo === 'D' ? real(r.valor) : ''}</td></tr>)}</tbody>
  <tfoot><tr><td>Totais</td><td className="dir">{real(c.proventos)}</td><td className="dir">{real(c.descontos)}</td></tr><tr className="total"><td>Líquido</td><td colSpan={2} className="dir">{real(c.liquido)}</td></tr><tr><td>FGTS do empregador</td><td colSpan={2} className="dir">{real(c.fgts)}</td></tr>{rodape}</tfoot></table>

/** Quadro com etapas em colunas; os botões mudam de etapa também pelo teclado. */
export const Quadro = ({ etapas, itens, campo = 'etapa', mover, cartao }: { etapas: string[]; itens: any[]; campo?: string; mover: (x: any, etapa: string) => void; cartao: (x: any) => ReactNode }) => <div className="quadro">{etapas.map((e) => { const l = itens.filter((x) => x[campo] === e); return <section key={e} onDragOver={(ev) => ev.preventDefault()} onDrop={(ev) => { const x = itens.find((y) => y.id === ev.dataTransfer.getData('id')); if (x && x[campo] !== e) mover(x, e) }}><h3>{e} <small>{l.length}</small></h3>{l.map((x) => <article key={x.id} draggable onDragStart={(ev) => ev.dataTransfer.setData('id', x.id)}>{cartao(x)}<select aria-label="Mudar etapa" value={e} onChange={(ev) => mover(x, ev.target.value)}>{etapas.map((o) => <option key={o}>{o}</option>)}</select></article>)}</section> })}</div>

/** Duas séries por mês, com valores no foco ou ao passar o mouse e tabela alternativa. */
export const Colunas = ({ dados, nomes }: { dados: { r: string; a: number; b: number }[]; nomes: [string, string] }) => {
  const [i, setI] = useState<number | null>(null), max = Math.max(1, ...dados.flatMap((d) => [d.a, d.b])), L = 600, A = 180, w = L / dados.length, y = (v: number) => (v / max) * (A - 14)
  const col = (x: number, v: number, c: string) => { const h = Math.max(v > 0 ? 2 : 0, y(v)), r = Math.min(4, h); return <path className={c} d={`M${x},${A} v${-(h - r)} q0,${-r} ${r},${-r} h${22 - 2 * r} q${r},0 ${r},${r} v${h - r} z`} /> }
  return <figure className="grafico"><div className="legenda"><span><i className="s1" />{nomes[0]}</span><span><i className="s2" />{nomes[1]}</span></div>
    <div className="area"><svg viewBox={`0 0 ${L} ${A + 24}`} role="img" aria-label={`${nomes[0]} e ${nomes[1]} por mês`}>{[0.5, 1].map((g) => <line key={g} className="grade" x1="0" x2={L} y1={A - y(max * g)} y2={A - y(max * g)} />)}<line className="eixo" x1="0" x2={L} y1={A} y2={A} />
      {dados.map((d, k) => <g key={d.r} tabIndex={0} aria-label={`${d.r}: ${nomes[0]} ${real(d.a)}, ${nomes[1]} ${real(d.b)}`} onMouseEnter={() => setI(k)} onMouseLeave={() => setI(null)} onFocus={() => setI(k)} onBlur={() => setI(null)}><rect x={k * w} y="0" width={w} height={A + 24} className={i === k ? 'foco' : 'alvo'} />{col(k * w + w / 2 - 23, d.a, 's1')}{col(k * w + w / 2 + 1, d.b, 's2')}<text x={k * w + w / 2} y={A + 18} textAnchor="middle">{d.r}</text></g>)}</svg>
      {i != null && <div className="dica" style={{ left: `${Math.min(80, Math.max(20, ((i + 0.5) / dados.length) * 100))}%` }}><b>{dados[i].r}</b><span>{nomes[0]}: {real(dados[i].a)}</span><span>{nomes[1]}: {real(dados[i].b)}</span></div>}</div>
    <details><summary>Ver em tabela</summary><table><thead><tr><th>Mês</th><th className="dir">{nomes[0]}</th><th className="dir">{nomes[1]}</th></tr></thead><tbody>{dados.map((d) => <tr key={d.r}><td>{d.r}</td><td className="dir">{real(d.a)}</td><td className="dir">{real(d.b)}</td></tr>)}</tbody></table></details></figure>
}
export const lerArquivo = (aceita: string, f: (t: string, nome: string) => void, modo: 'texto' | 'dados' = 'texto') => { const i = document.createElement('input'); i.type = 'file'; i.accept = aceita; i.onchange = () => { const a = i.files?.[0]; if (!a) return; const r = new FileReader(); r.onload = () => f(String(r.result), a.name); if (modo === 'dados') r.readAsDataURL(a); else a.arrayBuffer().then((b) => { let t = new TextDecoder('utf-8').decode(b); if (t.includes('\ufffd')) t = new TextDecoder('windows-1252').decode(b); f(t, a.name) }) }; i.click() }
export { real, num, dataBR }
