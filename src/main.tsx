import { Component, StrictMode, useEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { Banknote, Boxes, Building, Building2, CalendarDays, ClipboardList, Clock, Contact, Factory, FileBadge, Files, Gauge, Handshake, House, KeyRound, Landmark, LayoutDashboard, ListChecks, Map, Menu, MessageSquare, Package, Palmtree, Receipt, Scale, Settings, ShoppingBasket, ShoppingCart, Store, Target, Users, UserCog, Wrench, X } from 'lucide-react'
import '@fontsource-variable/instrument-sans'
import './estilo.css'
import { agir, useAvisos, useDb } from './lib/store.ts'
import * as C from './paginas/Comercial.tsx'
import * as F from './paginas/Financeiro.tsx'
import * as E from './paginas/Contabil.tsx'
import * as I from './paginas/Imobiliario.tsx'
import * as G from './paginas/Geral.tsx'
import { Btn, Pagina } from './ui.tsx'
declare const __VERSAO__: string

type Rota = [string, string, any, () => ReactNode]
const V = 'Vendas', K = 'Contábil', M = 'Imobiliária'
const MENU: [string, string[], Rota[]][] = [
  ['Início', [V, K, M], [['', 'Painel', LayoutDashboard, null], ['mapa', 'Mapa de funcionalidades', Map, () => <G.Mapa />]]],
  ['Comercial', [V], [['pdv', 'Frente de caixa', Store, () => <C.Pdv />], ['vendas', 'Vendas', ShoppingCart, () => <C.Vendas />], ['funil', 'Funil', Target, () => <C.Funil />], ['pessoas', 'Clientes e fornecedores', Contact, () => <C.Pessoas />], ['servicos', 'Ordens de serviço', Wrench, () => <C.Servicos />], ['agenda', 'Agenda', CalendarDays, () => <C.Agenda />]]],
  ['Operação', [V], [['produtos', 'Produtos', Package, () => <C.Produtos />], ['estoque', 'Estoque', Boxes, () => <C.Estoque />], ['compras', 'Compras', ShoppingBasket, () => <C.Compras />], ['producao', 'Produção', Factory, () => <C.Producao />]]],
  ['Financeiro', [], [['contas', 'Pagar e receber', Banknote, () => <F.Contas />], ['bancos', 'Bancos', Landmark, () => <F.Bancos />], ['resultado', 'Resultado e fluxo', Gauge, () => <F.Resultado />]]],
  ['Escritório contábil', [K], [['empresas', 'Empresas atendidas', Building2, () => <E.Empresas />], ['tarefas', 'Obrigações', ListChecks, () => <E.Tarefas />], ['contabilidade', 'Contabilidade', Scale, () => <E.Contabilidade />], ['fiscal', 'Fiscal', Receipt, () => <E.Fiscal />], ['folha', 'Folha', Users, () => <E.Folha />], ['ponto', 'Ponto', Clock, () => <E.Ponto />], ['legalizacao', 'Legalização', ClipboardList, () => <E.Legalizacao />], ['certidoes', 'Certidões', FileBadge, () => <E.Certidoes />], ['documentos', 'Documentos', Files, () => <E.Documentos />], ['atendimento', 'Atendimento', MessageSquare, () => <E.Atendimento />]]],
  ['Imobiliária', [M], [['imoveis', 'Imóveis', House, () => <I.Imoveis />], ['locacao', 'Locação', KeyRound, () => <I.Locacao />], ['condominios', 'Condomínios', Building, () => <I.Condominios />], ['corretagem', 'Corretagem', Handshake, () => <I.Corretagem />], ['temporada', 'Temporada', Palmtree, () => <I.Temporada />]]],
  ['Sistema', [], [['usuarios', 'Usuários', UserCog, () => <G.Usuarios />], ['ajustes', 'Ajustes e backup', Settings, () => <G.Ajustes />]]],
]
const Marca = () => <a className="marca" href="#/"><svg viewBox="0 0 32 32" aria-hidden><path d="M7 5h6v22H7z" fill="#fff" /><path d="M15 9v18h12z" fill="#f0b43c" /></svg>Carol em Dia</a>

/** Avisos acima de janelas abertas: popover sobe para a camada do topo a cada mensagem. */
const Avisos = () => { const l = useAvisos(), ref = useRef<HTMLDivElement>(null); useEffect(() => { const d = ref.current; if (d.matches(':popover-open')) d.hidePopover(); if (l.length) d.showPopover() }, [l]); return <div ref={ref} popover="manual" className="avisos" role="status" aria-live="polite">{l.map((a) => <p key={a.id} className={a.erro ? 'erro' : ''}>{a.texto}</p>)}</div> }

class Falha extends Component<{ children: ReactNode }, { erro?: Error }> {
  state: { erro?: Error } = {}
  static getDerivedStateFromError(erro: Error) { return { erro } }
  render() { return this.state.erro ? <Pagina titulo="Esta tela não abriu" sub="Seus dados continuam salvos. Volte ao painel ou exporte um backup em Ajustes."><Btn tipo="forte" onClick={() => { location.hash = '#/'; location.reload() }}>Voltar ao painel</Btn><p>{this.state.erro.message}</p></Pagina> : this.props.children }
}

const App = () => {
  const db = useDb(), ler = () => location.hash.replace(/^#\/?/, ''), [rota, setRota] = useState(ler), [aberto, setAberto] = useState(false), u = db.usuarios.find((x: any) => x.nome === db.config.usuario) || db.usuarios[0]
  useEffect(() => { const f = () => { setRota(ler()); setAberto(false); scrollTo(0, 0) }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  const grupos = MENU.filter(([, perfis]) => u.perfil === 'Administrador' || perfis.includes(u.perfil)), pode = (r: string) => grupos.some(([, , l]) => l.some((x) => x[0] === r)), g = grupos.find(([, , l]) => l.some((x) => x[0] === rota)), item = g?.[2].find((x) => x[0] === rota)
  useEffect(() => { document.title = `${item?.[1] || 'Página'} | Carol em Dia` }, [rota])
  return <><a className="pular" href="#conteudo" onClick={(e) => { e.preventDefault(); const m = document.getElementById('conteudo'); m.tabIndex = -1; m.focus() }}>Pular para o conteúdo</a>
    <div className="app"><div className="menu"><Marca /><Btn tipo="icone" tit={aberto ? 'Fechar menu' : 'Abrir menu'} onClick={() => setAberto(!aberto)}>{aberto ? <X /> : <Menu />}</Btn></div>
      <aside className={'lado' + (aberto ? ' aberto' : '')}><Marca /><nav aria-label="Módulos">{grupos.map(([nome, , l]) => <details key={nome} open={nome === 'Início' || nome === g?.[0] || (u.perfil !== 'Administrador') || undefined}><summary>{nome}</summary>{l.map(([r, t, Ic]) => <a key={r} href={'#/' + r} className={r === rota ? 'on' : ''} aria-current={r === rota ? 'page' : undefined}><Ic size={17} aria-hidden />{t}</a>)}</details>)}</nav>
        <div className="quem"><label>Você está como<select value={u.nome} onChange={(e) => { const n = e.target.value; agir(`Agora como ${n}`, (d) => { d.config.usuario = n }) }}>{db.usuarios.map((x: any) => <option key={x.id} value={x.nome}>{x.nome} ({x.perfil})</option>)}</select></label></div></aside>
      <div>{db.config.demo && <div className="faixa">Dados de demonstração, gravados só neste navegador. Para usar os seus, vá em <a href="#/ajustes">Ajustes</a>.</div>}
        <Falha key={rota}>{!item ? <Pagina titulo="Página não disponível" sub="O endereço não existe ou o seu perfil não tem essa área."><a className="link" href="#/">Voltar ao painel</a></Pagina> : rota === '' ? <G.Painel pode={pode} /> : item[3]()}</Falha>
        <footer className="demo"><img src="/domdevlabs-logo.webp" alt="DomDevLabs" /><span>Desenvolvido por DomDevLabs, <a href="mailto:domdevlabs@gmail.com">domdevlabs@gmail.com</a>. Carol em Dia {__VERSAO__}</span></footer></div></div><Avisos /></>
}
createRoot(document.getElementById('raiz')).render(<StrictMode><App /></StrictMode>)
