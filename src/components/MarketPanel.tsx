import { useMemo, useRef, useState, type UIEvent } from 'react';
import { ArrowDownUp, Filter, GripVertical, Search, UserCheck, UserPlus, X } from 'lucide-react';
import { APP_CONFIG, formatCurrency } from '../config/appConfig';
import {
  FORMACOES,
  calcularMetaValorizacao,
  type Clube,
  type Escalacao,
  type JogadorCatalogo,
  type Posicao,
  type PosicaoDetalhada,
  type ProximoConfronto,
  type TecnicoCatalogo,
} from '../engine';
import { ClubBadge, PersonAvatar, PosicaoBadge, VariacaoBadge } from './BrandMark';

export type FiltroPosicaoMercado = 'TODOS' | Posicao | 'TEC';
type OrdenacaoMercado = 'preco_desc' | 'preco_asc' | 'meta_asc' | 'media_desc' | 'nome_asc';

interface MarketPanelProps {
  confirmada: boolean;
  modoReserva: boolean;
  filtroPosicao: FiltroPosicaoMercado;
  tetoPrecoInicial?: number;
  caixa: number;
  escalacao: Escalacao;
  kValorizacao: number;
  clubes: Clube[];
  clubesPorId: Map<number, Clube>;
  proximosConfrontos: Map<number, ProximoConfronto>;
  jogadores: JogadorCatalogo[];
  tecnicos: TecnicoCatalogo[];
  precosJogadores: Record<number, number>;
  precosTecnicos: Record<number, number>;
  ultimasVariacoesJogadores: Record<number, number>;
  ultimasVariacoesTecnicos: Record<number, number>;
  clubesAtuaisJogadores: Record<number, number>;
  clubesAtuaisTecnicos: Record<number, number>;
  mediasReveladasJogadores: Record<number, number>;
  mediasReveladasTecnicos: Record<number, number>;
  onMudarFiltroPosicao: (f: FiltroPosicaoMercado) => void;
  onMudarModoReserva: (v: boolean) => void;
  onEscalarJogador: (idJogador: number, comoReserva: boolean) => void;
  onRemoverJogador: (idJogador: number) => void;
  onEscalarTecnico: (idTecnico: number) => void;
  onRemoverTecnico: () => void;
  onAbrirFichaJogador: (idJogador: number) => void;
  onAbrirFichaTecnico: (idTecnico: number) => void;
}

const ITEM_HEIGHT = 96;
const VIEWPORT_HEIGHT = 576;
const OVERSCAN = 5;

interface ItemLista {
  tipo: 'jogador' | 'tecnico';
  id: number;
  nome: string;
  urlFoto: string | null;
  posicao: Posicao | 'TEC';
  posicaoExibida: PosicaoDetalhada | 'TEC';
  idClube: number;
  preco: number;
  meta: number;
  variacao: number;
  mediaExibida: number;
}

export function MarketPanel({
  confirmada,
  modoReserva,
  filtroPosicao,
  tetoPrecoInicial,
  caixa,
  escalacao,
  kValorizacao,
  clubes,
  clubesPorId,
  proximosConfrontos,
  jogadores,
  tecnicos,
  precosJogadores,
  precosTecnicos,
  ultimasVariacoesJogadores,
  ultimasVariacoesTecnicos,
  clubesAtuaisJogadores,
  clubesAtuaisTecnicos,
  mediasReveladasJogadores,
  mediasReveladasTecnicos,
  onMudarFiltroPosicao,
  onMudarModoReserva,
  onEscalarJogador,
  onRemoverJogador,
  onEscalarTecnico,
  onRemoverTecnico,
  onAbrirFichaJogador,
  onAbrirFichaTecnico,
}: MarketPanelProps) {
  const [busca, setBusca] = useState('');
  const [filtroClube, setFiltroClube] = useState<number>(0);
  const [precoMax, setPrecoMax] = useState<string>(
    tetoPrecoInicial !== undefined ? String(tetoPrecoInicial) : ''
  );
  const [soCabeNoCaixa, setSoCabeNoCaixa] = useState(false);
  const [ordenacao, setOrdenacao] = useState<OrdenacaoMercado>('preco_desc');
  const [scrollTop, setScrollTop] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Sincroniza quando o usuário clica num slot de reserva com teto específico
  const tetoNumerico = useMemo(() => {
    if (precoMax.trim() !== '') {
      const n = Number(precoMax.replace(',', '.'));
      return Number.isFinite(n) && n > 0 ? n : undefined;
    }
    return modoReserva ? tetoPrecoInicial : undefined;
  }, [precoMax, modoReserva, tetoPrecoInicial]);

  const titularesSet = useMemo(() => new Set(escalacao.titulares), [escalacao.titulares]);
  const reservasSet = useMemo(
    () =>
      new Set(
        Object.values(escalacao.reservas).filter((x): x is number => typeof x === 'number')
      ),
    [escalacao.reservas]
  );

  const formacaoCfg = FORMACOES[escalacao.formacao];
  const vagasOcupadasPorPos = useMemo(() => {
    const map: Record<Posicao, number> = { GOL: 0, DEF: 0, MEI: 0, ATA: 0 };
    const jogMap = new Map(jogadores.map((j) => [j.id, j.posicao]));
    for (const id of escalacao.titulares) {
      const p = jogMap.get(id);
      if (p) map[p] += 1;
    }
    return map;
  }, [escalacao.titulares, jogadores]);

  const itensFiltrados = useMemo<ItemLista[]>(() => {
    const termo = busca.trim().toLowerCase();
    const lista: ItemLista[] = [];

    if (filtroPosicao !== 'TEC') {
      for (const j of jogadores) {
        if (filtroPosicao !== 'TODOS' && j.posicao !== filtroPosicao) continue;
        const idClube = clubesAtuaisJogadores[j.id] ?? j.idClubeInicial;
        if (filtroClube !== 0 && idClube !== filtroClube) continue;
        const preco = precosJogadores[j.id] ?? j.precoInicial;
        if (tetoNumerico !== undefined && preco > tetoNumerico + 0.001) continue;
        if (soCabeNoCaixa && !modoReserva && !titularesSet.has(j.id) && preco > caixa + 0.001) {
          continue;
        }
        const nomeClube = clubesPorId.get(idClube)?.nome ?? '';
        if (
          termo &&
          !j.nome.toLowerCase().includes(termo) &&
          !nomeClube.toLowerCase().includes(termo)
        ) {
          continue;
        }
        const mediaExibida =
          mediasReveladasJogadores[j.id] ?? j.origemPreco.mediaBruta ?? 0;

        lista.push({
          tipo: 'jogador',
          id: j.id,
          nome: j.nome,
          urlFoto: j.urlFoto,
          posicao: j.posicao,
          posicaoExibida: j.posicaoDetalhada ?? j.posicao,
          idClube,
          preco,
          meta: calcularMetaValorizacao(preco, kValorizacao),
          variacao: ultimasVariacoesJogadores[j.id] ?? 0,
          mediaExibida,
        });
      }
    }

    if (!modoReserva && (filtroPosicao === 'TODOS' || filtroPosicao === 'TEC')) {
      for (const t of tecnicos) {
        const idClube = clubesAtuaisTecnicos[t.id] ?? t.idClubeInicial;
        if (filtroClube !== 0 && idClube !== filtroClube) continue;
        const preco = precosTecnicos[t.id] ?? t.precoInicial;
        if (tetoNumerico !== undefined && preco > tetoNumerico + 0.001) continue;
        if (soCabeNoCaixa && escalacao.idTecnico !== t.id && preco > caixa + 0.001) {
          continue;
        }
        const nomeClube = clubesPorId.get(idClube)?.nome ?? '';
        if (
          termo &&
          !t.nome.toLowerCase().includes(termo) &&
          !nomeClube.toLowerCase().includes(termo)
        ) {
          continue;
        }
        const mediaExibida =
          mediasReveladasTecnicos[t.id] ?? t.origemPreco.mediaBruta ?? 0;

        lista.push({
          tipo: 'tecnico',
          id: t.id,
          nome: t.nome,
          urlFoto: t.urlFoto,
          posicao: 'TEC',
          posicaoExibida: 'TEC',
          idClube,
          preco,
          meta: calcularMetaValorizacao(preco, kValorizacao),
          variacao: ultimasVariacoesTecnicos[t.id] ?? 0,
          mediaExibida,
        });
      }
    }

    lista.sort((a, b) => {
      switch (ordenacao) {
        case 'preco_desc':
          return b.preco - a.preco || a.nome.localeCompare(b.nome, 'pt-BR');
        case 'preco_asc':
          return a.preco - b.preco || a.nome.localeCompare(b.nome, 'pt-BR');
        case 'meta_asc':
          return a.meta - b.meta || b.mediaExibida - a.mediaExibida;
        case 'media_desc':
          return b.mediaExibida - a.mediaExibida || b.preco - a.preco;
        case 'nome_asc':
          return a.nome.localeCompare(b.nome, 'pt-BR');
      }
    });

    return lista;
  }, [
    busca,
    filtroPosicao,
    filtroClube,
    tetoNumerico,
    soCabeNoCaixa,
    modoReserva,
    caixa,
    ordenacao,
    jogadores,
    tecnicos,
    clubesAtuaisJogadores,
    clubesAtuaisTecnicos,
    precosJogadores,
    precosTecnicos,
    ultimasVariacoesJogadores,
    ultimasVariacoesTecnicos,
    mediasReveladasJogadores,
    mediasReveladasTecnicos,
    clubesPorId,
    kValorizacao,
    titularesSet,
    escalacao.idTecnico,
  ]);

  const handleScroll = (e: UIEvent<HTMLDivElement>) => {
    setScrollTop(e.currentTarget.scrollTop);
  };

  const totalHeight = itensFiltrados.length * ITEM_HEIGHT;
  const startIdx = Math.max(0, Math.floor(scrollTop / ITEM_HEIGHT) - OVERSCAN);
  const visibleCount = Math.ceil(VIEWPORT_HEIGHT / ITEM_HEIGHT) + OVERSCAN * 2;
  const endIdx = Math.min(itensFiltrados.length, startIdx + visibleCount);
  const itensVisiveis = itensFiltrados.slice(startIdx, endIdx);

  const tabsPosicao: Array<{ id: FiltroPosicaoMercado; label: string }> = [
    { id: 'TODOS', label: 'Todos' },
    { id: 'GOL', label: 'GOL' },
    { id: 'DEF', label: 'DEF' },
    { id: 'MEI', label: 'MEI' },
    { id: 'ATA', label: 'ATA' },
    ...(!modoReserva ? [{ id: 'TEC' as const, label: 'TEC' }] : []),
  ];

  return (
    <div className="rounded-2xl border border-white/10 bg-slate-900/85 p-3.5 sm:p-4 flex flex-col gap-3">
      {/* Cabeçalho e modo titular/reserva */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-black text-white flex items-center gap-2">
            <Filter className="h-4 w-4 text-amber-300" />
            Mercado
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs font-bold text-slate-300 tabular-nums">
              {itensFiltrados.length}
            </span>
          </h2>
          {modoReserva && (
            <p className="text-xs text-emerald-300">
              Escolhendo <strong>reserva</strong> (não gasta caixa
              {tetoNumerico !== undefined ? `, até ${formatCurrency(tetoNumerico, true)}` : ''})
            </p>
          )}
        </div>

        <div className="inline-flex rounded-xl bg-black/40 p-1 text-xs font-bold">
          <button
            type="button"
            onClick={() => onMudarModoReserva(false)}
            className={`rounded-lg px-2.5 py-1 transition-colors ${
              !modoReserva ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            Titulares
          </button>
          <button
            type="button"
            onClick={() => {
              if (filtroPosicao === 'TEC') onMudarFiltroPosicao('TODOS');
              onMudarModoReserva(true);
            }}
            className={`rounded-lg px-2.5 py-1 transition-colors ${
              modoReserva ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            Reservas
          </button>
        </div>
      </div>

      {/* Busca */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={busca}
          onChange={(e) => {
            setBusca(e.target.value);
            if (containerRef.current) containerRef.current.scrollTop = 0;
            setScrollTop(0);
          }}
          placeholder="Buscar por jogador, técnico ou clube..."
          className="w-full rounded-xl border border-white/10 bg-black/45 py-2.5 pl-9 pr-8 text-sm text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
        />
        {busca && (
          <button
            type="button"
            onClick={() => setBusca('')}
            aria-label="Limpar busca"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Filtros de posição */}
      <div className="flex flex-wrap gap-1.5">
        {tabsPosicao.map((tab) => {
          const ativo = filtroPosicao === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                onMudarFiltroPosicao(tab.id);
                if (containerRef.current) containerRef.current.scrollTop = 0;
                setScrollTop(0);
              }}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-extrabold transition-colors ${
                ativo
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-white/5 text-slate-300 hover:bg-white/15'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Filtros secundários: Clube, Preço máx, Ordenação, Cabe no caixa */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        <select
          value={filtroClube}
          onChange={(e) => setFiltroClube(Number(e.target.value))}
          aria-label="Filtrar por clube"
          className="rounded-xl border border-white/10 bg-black/45 px-2.5 py-2 text-xs font-semibold text-slate-100 focus:border-emerald-400 focus:outline-none"
        >
          <option value={0}>Todos os clubes</option>
          {clubes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </select>

        <div className="relative">
          <input
            type="number"
            min="1"
            step="0.5"
            value={precoMax}
            onChange={(e) => setPrecoMax(e.target.value)}
            placeholder={`Preço máx (${APP_CONFIG.currency.symbol})`}
            className="w-full rounded-xl border border-white/10 bg-black/45 px-2.5 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none tabular-nums"
          />
        </div>

        <div className="col-span-2 sm:col-span-1 flex items-center gap-1.5">
          <ArrowDownUp className="h-3.5 w-3.5 text-slate-400 shrink-0" />
          <select
            value={ordenacao}
            onChange={(e) => setOrdenacao(e.target.value as OrdenacaoMercado)}
            aria-label="Ordenar mercado"
            className="w-full rounded-xl border border-white/10 bg-black/45 px-2 py-2 text-xs font-semibold text-slate-100 focus:border-emerald-400 focus:outline-none"
          >
            <option value="preco_desc">Maior preço</option>
            <option value="preco_asc">Menor preço</option>
            <option value="meta_asc">Menor meta</option>
            <option value="media_desc">Maior média</option>
            <option value="nome_asc">Nome (A-Z)</option>
          </select>
        </div>
      </div>

      {!modoReserva && (
        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-300 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={soCabeNoCaixa}
            onChange={(e) => setSoCabeNoCaixa(e.target.checked)}
            className="h-4 w-4 rounded border-white/20 bg-black/50 accent-emerald-500"
          />
          Mostrar apenas quem cabe no saldo atual ({formatCurrency(caixa, true)})
        </label>
      )}

      {/* Lista virtualizada */}
      <div
        ref={containerRef}
        onScroll={handleScroll}
        style={{ height: VIEWPORT_HEIGHT }}
        className="relative overflow-y-auto rounded-xl border border-white/10 bg-black/30"
      >
        {itensFiltrados.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center p-6 text-center text-sm text-slate-400">
            Nenhum jogador encontrado com esses filtros.
          </div>
        ) : (
          <div style={{ height: totalHeight, position: 'relative' }}>
            {itensVisiveis.map((item, idx) => {
              const absoluteIndex = startIdx + idx;
              const clube = clubesPorId.get(item.idClube);
              const confronto = proximosConfrontos.get(item.idClube);
              const ehTitular = item.tipo === 'jogador' && titularesSet.has(item.id);
              const ehReserva = item.tipo === 'jogador' && reservasSet.has(item.id);
              const ehTecAtual = item.tipo === 'tecnico' && escalacao.idTecnico === item.id;
              const jaNoTime = ehTitular || ehReserva || ehTecAtual;

              const vagasCheias =
                item.tipo === 'jogador' &&
                !modoReserva &&
                !ehTitular &&
                vagasOcupadasPorPos[item.posicao as Posicao] >=
                  formacaoCfg.vagas[item.posicao as Posicao];

              return (
                <div
                  key={`${item.tipo}-${item.id}`}
                  draggable={!confirmada && !jaNoTime}
                  onDragStart={(e) => {
                    e.dataTransfer.setData('text/resenha-tipo', item.tipo);
                    e.dataTransfer.setData('text/resenha-id', String(item.id));
                    e.dataTransfer.effectAllowed = 'copy';
                  }}
                  style={{
                    position: 'absolute',
                    top: absoluteIndex * ITEM_HEIGHT,
                    left: 0,
                    right: 0,
                    height: ITEM_HEIGHT,
                  }}
                  className="px-2 py-1"
                >
                  <div
                    className={`flex h-full items-center justify-between gap-2 rounded-xl border px-2.5 transition-colors ${
                      jaNoTime
                        ? 'border-emerald-500/40 bg-emerald-950/50'
                        : 'border-white/5 bg-slate-900/90 hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {!confirmada && !jaNoTime && (
                        <GripVertical className="hidden lg:block h-4 w-4 shrink-0 text-slate-600 cursor-grab" />
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          item.tipo === 'jogador'
                            ? onAbrirFichaJogador(item.id)
                            : onAbrirFichaTecnico(item.id)
                        }
                        className="flex items-center gap-2.5 min-w-0 text-left group"
                      >
                        <PersonAvatar
                          nome={item.nome}
                          urlFoto={item.urlFoto}
                          clube={clube}
                          size="md"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <PosicaoBadge pos={item.posicaoExibida} />
                            <span className="truncate text-sm font-bold text-white group-hover:text-emerald-300 transition-colors">
                              {item.nome}
                            </span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-300">
                            <span className="font-semibold">{clube?.nome}</span>
                            {confronto && (
                              <span
                                title={`Próximo jogo (Rodada ${confronto.rodada}): ${confronto.mando === 'C' ? 'Em casa contra' : 'Fora contra'} ${confronto.adversario.nome}`}
                                className="inline-flex items-center gap-1 rounded-md bg-white/8 px-1.5 py-0.5 text-[10px] font-bold text-amber-200 ring-1 ring-white/10"
                              >
                                <span className="text-slate-400">
                                  {confronto.mando === 'C' ? 'vs' : '@'}
                                </span>
                                <ClubBadge clube={confronto.adversario} size="xs" />
                                <span className="truncate max-w-[90px]">
                                  {confronto.adversario.nome}
                                </span>
                                <span className="text-[9px] text-emerald-300">
                                  ({confronto.mando})
                                </span>
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-400 tabular-nums">
                            <span className="text-emerald-300/90 font-semibold">
                              Meta {item.meta.toFixed(2).replace('.', ',')} pts
                            </span>
                            {item.mediaExibida > 0 && (
                              <>
                                <span>•</span>
                                <span>Média {item.mediaExibida.toFixed(2).replace('.', ',')}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </button>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right tabular-nums">
                        <div className="text-sm font-black text-amber-300">
                          {item.preco.toFixed(2).replace('.', ',')}
                        </div>
                        <VariacaoBadge valor={item.variacao} />
                      </div>

                      {!confirmada && (
                        <div>
                          {jaNoTime ? (
                            <button
                              type="button"
                              onClick={() =>
                                item.tipo === 'jogador'
                                  ? onRemoverJogador(item.id)
                                  : onRemoverTecnico()
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-rose-500/20 px-2.5 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/30"
                            >
                              <UserCheck className="h-3.5 w-3.5" />
                              <span className="hidden sm:inline">Vender</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={vagasCheias}
                              onClick={() =>
                                item.tipo === 'jogador'
                                  ? onEscalarJogador(item.id, modoReserva)
                                  : onEscalarTecnico(item.id)
                              }
                              title={vagasCheias ? 'Vagas da posição preenchidas' : 'Escalar'}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-2 text-xs font-black text-slate-950 hover:bg-emerald-400 disabled:bg-slate-700 disabled:text-slate-400 transition-transform active:scale-95"
                            >
                              <UserPlus className="h-3.5 w-3.5" />
                              <span className="hidden sm:inline">
                                {modoReserva ? 'Banco' : 'Escalar'}
                              </span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
