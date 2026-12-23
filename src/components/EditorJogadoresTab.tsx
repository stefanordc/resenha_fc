import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Database,
  Loader2,
  PencilLine,
  RotateCcw,
  Search,
  WifiOff,
  X,
} from 'lucide-react';
import type { Clube, JogadorCatalogo, PosicaoDetalhada } from '../engine';
import { ClubBadge, PersonAvatar, PosicaoBadge } from './BrandMark';

export interface EdicaoJogador {
  idJogador: number;
  nomeExibicao: string;
  posicaoExibicao: PosicaoDetalhada;
  atualizadoEm?: string | null;
}

interface EditorJogadoresTabProps {
  jogadores: JogadorCatalogo[];
  clubes: Clube[];
  clubesPorId: Map<number, Clube>;
  clubesAtuaisJogadores: Record<number, number>;
  edicoesSalvas: Record<number, EdicaoJogador>;
  apiConectada: boolean;
  onSalvarEdicao: (
    idJogador: number,
    nomeExibicao: string,
    posicaoExibicao: PosicaoDetalhada
  ) => Promise<{ ok: boolean; erro?: string }>;
  onRestaurarEdicao: (idJogador: number) => Promise<{ ok: boolean; erro?: string }>;
  onReconectarApi: () => void;
}

const OPCOES_POSICAO: Array<{ id: PosicaoDetalhada; label: string }> = [
  { id: 'GOL', label: 'GOL — Goleiro' },
  { id: 'LAT', label: 'LAT — Lateral (joga como DEF)' },
  { id: 'ZAG', label: 'ZAG — Zagueiro (joga como DEF)' },
  { id: 'DEF', label: 'DEF — Defensor' },
  { id: 'MEI', label: 'MEI — Meio-campista' },
  { id: 'ATA', label: 'ATA — Atacante' },
];

const POR_PAGINA = 40;

export function EditorJogadoresTab({
  jogadores,
  clubes,
  clubesPorId,
  clubesAtuaisJogadores,
  edicoesSalvas,
  apiConectada,
  onSalvarEdicao,
  onRestaurarEdicao,
  onReconectarApi,
}: EditorJogadoresTabProps) {
  const [busca, setBusca] = useState('');
  const [filtroClube, setFiltroClube] = useState<number>(0);
  const [filtroPos, setFiltroPos] = useState<'TODOS' | PosicaoDetalhada>('TODOS');
  const [soEditados, setSoEditados] = useState(false);
  const [pagina, setPagina] = useState(1);

  // Rascunhos locais por idJogador
  const [rascunhos, setRascunhos] = useState<
    Record<number, { nome: string; posicao: PosicaoDetalhada }>
  >({});
  const [salvandoId, setSalvandoId] = useState<number | null>(null);
  const [feedbackId, setFeedbackId] = useState<Record<number, 'salvo' | 'erro'>>({});

  useEffect(() => {
    setPagina(1);
  }, [busca, filtroClube, filtroPos, soEditados]);

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return jogadores
      .filter((j) => {
        const idClube = clubesAtuaisJogadores[j.id] ?? j.idClubeInicial;
        if (filtroClube !== 0 && idClube !== filtroClube) return false;
        const posAtual = j.posicaoDetalhada ?? j.posicao;
        if (filtroPos !== 'TODOS' && posAtual !== filtroPos) return false;
        if (soEditados && !edicoesSalvas[j.id]) return false;
        if (termo) {
          const nomeClube = clubesPorId.get(idClube)?.nome ?? '';
          const orig = j.nomeOriginal ?? j.nome;
          const bate =
            j.nome.toLowerCase().includes(termo) ||
            orig.toLowerCase().includes(termo) ||
            nomeClube.toLowerCase().includes(termo);
          if (!bate) return false;
        }
        return true;
      })
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }, [jogadores, clubesAtuaisJogadores, filtroClube, filtroPos, soEditados, edicoesSalvas, busca, clubesPorId]);

  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA));
  const visiveis = filtrados.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);
  const totalEditados = Object.keys(edicoesSalvas).length;

  const obterRascunho = (j: JogadorCatalogo) => {
    return (
      rascunhos[j.id] ?? {
        nome: j.nome,
        posicao: (j.posicaoDetalhada ?? j.posicao) as PosicaoDetalhada,
      }
    );
  };

  const atualizarRascunho = (
    j: JogadorCatalogo,
    campo: 'nome' | 'posicao',
    valor: string
  ) => {
    const atual = obterRascunho(j);
    setRascunhos((prev) => ({
      ...prev,
      [j.id]: {
        ...atual,
        [campo]: valor,
      },
    }));
  };

  const handleSalvar = async (j: JogadorCatalogo) => {
    const r = obterRascunho(j);
    if (!r.nome.trim()) return;
    setSalvandoId(j.id);
    const res = await onSalvarEdicao(j.id, r.nome.trim(), r.posicao);
    setSalvandoId(null);
    setFeedbackId((prev) => ({ ...prev, [j.id]: res.ok ? 'salvo' : 'erro' }));
    if (res.ok) {
      setRascunhos((prev) => {
        const copia = { ...prev };
        delete copia[j.id];
        return copia;
      });
      window.setTimeout(() => {
        setFeedbackId((prev) => {
          const copia = { ...prev };
          delete copia[j.id];
          return copia;
        });
      }, 2000);
    }
  };

  const handleRestaurar = async (j: JogadorCatalogo) => {
    setSalvandoId(j.id);
    const res = await onRestaurarEdicao(j.id);
    setSalvandoId(null);
    if (res.ok) {
      setRascunhos((prev) => {
        const copia = { ...prev };
        delete copia[j.id];
        return copia;
      });
    }
  };

  return (
    <div className="space-y-4">
      {/* Cabeçalho e status da tabela no MotherDuck */}
      <div className="rounded-2xl border border-emerald-500/25 bg-slate-900/90 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-white flex items-center gap-2">
            <PencilLine className="h-5 w-5 text-amber-300" />
            Editar Jogadores (Nome e Posição)
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-300">
            As alterações são gravadas na tabela exclusiva{' '}
            <code className="rounded bg-black/50 px-1.5 py-0.5 text-emerald-300">
              resenha_fc_jogadores
            </code>{' '}
            do banco MotherDuck (sem alterar nenhuma tabela original do Futebol Dados) e atualizadas imediatamente no jogo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/5 px-3 py-1.5 text-xs font-bold text-slate-200 tabular-nums">
            Editados: <strong className="text-amber-300">{totalEditados}</strong> / {jogadores.length}
          </span>

          {apiConectada ? (
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-300 ring-1 ring-emerald-400/35">
              <Database className="h-3.5 w-3.5" />
              Banco conectado
            </span>
          ) : (
            <button
              type="button"
              onClick={onReconectarApi}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/20 px-3 py-1.5 text-xs font-bold text-rose-200 ring-1 ring-rose-400/40 hover:bg-rose-500/30"
            >
              <WifiOff className="h-3.5 w-3.5" />
              API offline — Tentar reconectar
            </button>
          )}
        </div>
      </div>

      {/* Barra de filtros */}
      <div className="rounded-2xl border border-white/10 bg-slate-900/85 p-3.5 sm:p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-5 relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar jogador ou clube..."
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

          <select
            value={filtroClube}
            onChange={(e) => setFiltroClube(Number(e.target.value))}
            aria-label="Filtrar por clube"
            className="sm:col-span-3 rounded-xl border border-white/10 bg-black/45 px-3 py-2.5 text-xs font-semibold text-white focus:border-emerald-400 focus:outline-none"
          >
            <option value={0}>Todos os clubes</option>
            {clubes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>

          <select
            value={filtroPos}
            onChange={(e) => setFiltroPos(e.target.value as 'TODOS' | PosicaoDetalhada)}
            aria-label="Filtrar por posição"
            className="sm:col-span-2 rounded-xl border border-white/10 bg-black/45 px-3 py-2.5 text-xs font-semibold text-white focus:border-emerald-400 focus:outline-none"
          >
            <option value="TODOS">Todas posições</option>
            <option value="GOL">GOL</option>
            <option value="LAT">LAT</option>
            <option value="ZAG">ZAG</option>
            <option value="DEF">DEF</option>
            <option value="MEI">MEI</option>
            <option value="ATA">ATA</option>
          </select>

          <label className="sm:col-span-2 flex items-center gap-2 rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-xs font-bold text-slate-200 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={soEditados}
              onChange={(e) => setSoEditados(e.target.checked)}
              className="h-4 w-4 accent-amber-400"
            />
            Só editados
          </label>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>
            Mostrando <strong className="text-white">{visiveis.length}</strong> de{' '}
            <strong className="text-white">{filtrados.length}</strong> jogadores
          </span>
          {totalPaginas > 1 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={pagina <= 1}
                onClick={() => setPagina((p) => Math.max(1, p - 1))}
                className="rounded-lg bg-white/10 px-2.5 py-1 font-bold text-white disabled:opacity-35"
              >
                Anterior
              </button>
              <span className="tabular-nums font-bold text-slate-200">
                {pagina} / {totalPaginas}
              </span>
              <button
                type="button"
                disabled={pagina >= totalPaginas}
                onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))}
                className="rounded-lg bg-white/10 px-2.5 py-1 font-bold text-white disabled:opacity-35"
              >
                Próxima
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Lista de edição */}
      <div className="space-y-2">
        {visiveis.map((j) => {
          const idClube = clubesAtuaisJogadores[j.id] ?? j.idClubeInicial;
          const clube = clubesPorId.get(idClube);
          const rasc = obterRascunho(j);
          const posAtual = (j.posicaoDetalhada ?? j.posicao) as PosicaoDetalhada;
          const temAlteracaoNaoSalva =
            rasc.nome.trim() !== j.nome || rasc.posicao !== posAtual;
          const foiEditadoNoBanco = Boolean(edicoesSalvas[j.id]);
          const salvando = salvandoId === j.id;
          const status = feedbackId[j.id];

          return (
            <div
              key={j.id}
              className={`rounded-2xl border p-3 transition-colors ${
                foiEditadoNoBanco
                  ? 'border-amber-400/35 bg-amber-950/15'
                  : 'border-white/10 bg-slate-900/80'
              }`}
            >
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                {/* Foto + info original */}
                <div className="md:col-span-4 flex items-center gap-2.5 min-w-0">
                  <PersonAvatar nome={j.nome} urlFoto={j.urlFoto} clube={clube} size="md" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <PosicaoBadge pos={posAtual} />
                      <span className="truncate text-sm font-extrabold text-white">{j.nome}</span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-400">
                      <ClubBadge clube={clube} size="xs" />
                      <span className="truncate">{clube?.nome}</span>
                      {j.nomeOriginal && j.nomeOriginal !== j.nome && (
                        <span className="truncate text-amber-300/80">
                          (orig: {j.nomeOriginal})
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Campo Nome */}
                <div className="md:col-span-4">
                  <label className="sr-only" htmlFor={`nome-${j.id}`}>
                    Nome de exibição
                  </label>
                  <input
                    id={`nome-${j.id}`}
                    type="text"
                    value={rasc.nome}
                    onChange={(e) => atualizarRascunho(j, 'nome', e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && temAlteracaoNaoSalva && apiConectada) {
                        void handleSalvar(j);
                      }
                    }}
                    className="w-full rounded-xl border border-white/15 bg-black/50 px-3 py-2 text-sm font-semibold text-white focus:border-emerald-400 focus:outline-none"
                  />
                </div>

                {/* Campo Posição */}
                <div className="md:col-span-2">
                  <label className="sr-only" htmlFor={`pos-${j.id}`}>
                    Posição
                  </label>
                  <select
                    id={`pos-${j.id}`}
                    value={rasc.posicao}
                    onChange={(e) => atualizarRascunho(j, 'posicao', e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-black/50 px-2.5 py-2 text-xs font-bold text-white focus:border-emerald-400 focus:outline-none"
                  >
                    {OPCOES_POSICAO.map((op) => (
                      <option key={op.id} value={op.id}>
                        {op.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Botões Salvar / Restaurar */}
                <div className="md:col-span-2 flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    disabled={!apiConectada || salvando || (!temAlteracaoNaoSalva && status !== 'erro')}
                    onClick={() => void handleSalvar(j)}
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-black text-slate-950 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 transition-colors"
                  >
                    {salvando ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : status === 'salvo' ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : null}
                    {status === 'salvo' ? 'Salvo' : 'Salvar'}
                  </button>

                  {foiEditadoNoBanco && (
                    <button
                      type="button"
                      disabled={!apiConectada || salvando}
                      onClick={() => void handleRestaurar(j)}
                      title="Restaurar nome e posição originais"
                      className="inline-flex items-center justify-center rounded-xl bg-white/10 p-2 text-slate-300 hover:bg-rose-500/20 hover:text-rose-200 disabled:opacity-40"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
