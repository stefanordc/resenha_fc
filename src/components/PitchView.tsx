import { useState, type DragEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Info,
  Lock,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { APP_CONFIG, formatCurrency } from '../config/appConfig';
import {
  FORMACOES,
  POSICOES_ORDEM,
  POSICAO_ROTULO,
  calcularMetaValorizacao,
  type Clube,
  type Escalacao,
  type FormacaoId,
  type JogadorCatalogo,
  type Posicao,
  type ProximoConfronto,
  type TecnicoCatalogo,
  type ValidacaoEscalacao,
} from '../engine';
import { ClubBadge, PersonAvatar, PosicaoBadge } from './BrandMark';

interface PitchViewProps {
  rodadaAtual: number;
  confirmada: boolean;
  carregandoAvanco: boolean;
  escalacao: Escalacao;
  caixa: number;
  patrimonio: number;
  custoTotal: number;
  validacao: ValidacaoEscalacao;
  kValorizacao: number;
  clubesPorId: Map<number, Clube>;
  proximosConfrontos: Map<number, ProximoConfronto>;
  jogadoresPorId: Map<number, JogadorCatalogo>;
  tecnicosPorId: Map<number, TecnicoCatalogo>;
  precosJogadores: Record<number, number>;
  precosTecnicos: Record<number, number>;
  clubesAtuaisJogadores: Record<number, number>;
  clubesAtuaisTecnicos: Record<number, number>;
  onMudarFormacao: (f: FormacaoId) => void;
  onAbrirMercadoPosicao: (pos: Posicao | 'TEC', modoReserva?: boolean, tetoPreco?: number) => void;
  onRemoverTitular: (idJogador: number) => void;
  onRemoverReserva: (pos: Posicao) => void;
  onRemoverTecnico: () => void;
  onDropJogador: (idJogador: number, destino: 'titular' | 'reserva', posAlvo?: Posicao) => void;
  onDropTecnico: (idTecnico: number) => void;
  onAbrirFichaJogador: (idJogador: number) => void;
  onAbrirFichaTecnico: (idTecnico: number) => void;
  onLimparTime: () => void;
  onAutoEscalar: () => void;
  onConfirmarEscalacao: () => void;
  onAvancarRodada: () => void;
}

const FORMACOES_LISTA: FormacaoId[] = [
  '4-3-3',
  '4-4-2',
  '3-4-3',
  '3-5-2',
  '4-5-1',
  '5-3-2',
  '5-4-1',
];

function nomeCurto(nome: string): string {
  const partes = nome.trim().split(/\s+/);
  if (partes.length <= 1) return nome;
  if (nome.length <= 14) return nome;
  return `${partes[0]} ${partes[partes.length - 1]}`;
}

export function PitchView({
  rodadaAtual,
  confirmada,
  carregandoAvanco,
  escalacao,
  caixa,
  patrimonio,
  custoTotal,
  validacao,
  kValorizacao,
  clubesPorId,
  proximosConfrontos,
  jogadoresPorId,
  tecnicosPorId,
  precosJogadores,
  precosTecnicos,
  clubesAtuaisJogadores,
  clubesAtuaisTecnicos,
  onMudarFormacao,
  onAbrirMercadoPosicao,
  onRemoverTitular,
  onRemoverReserva,
  onRemoverTecnico,
  onDropJogador,
  onDropTecnico,
  onAbrirFichaJogador,
  onAbrirFichaTecnico,
  onLimparTime,
  onAutoEscalar,
  onConfirmarEscalacao,
  onAvancarRodada,
}: PitchViewProps) {
  const [modalConfirmar, setModalConfirmar] = useState(false);
  const [dragOverSlot, setDragOverSlot] = useState<string | null>(null);

  const formacaoCfg = FORMACOES[escalacao.formacao];

  // Agrupa titulares por posição
  const titularesPorPosicao: Record<Posicao, number[]> = {
    GOL: [],
    DEF: [],
    MEI: [],
    ATA: [],
  };
  for (const id of escalacao.titulares) {
    const j = jogadoresPorId.get(id);
    if (j) titularesPorPosicao[j.posicao].push(id);
  }

  const menorPrecoPorPosicao = (pos: Posicao): number | undefined => {
    const lista = titularesPorPosicao[pos];
    if (lista.length === 0) return undefined;
    return Math.min(...lista.map((id) => precosJogadores[id] ?? 0));
  };

  const handleDrop = (
    e: DragEvent,
    destino: 'titular' | 'reserva' | 'tecnico',
    posAlvo?: Posicao
  ) => {
    e.preventDefault();
    setDragOverSlot(null);
    if (confirmada) return;
    const tipo = e.dataTransfer.getData('text/resenha-tipo');
    const idNum = Number(e.dataTransfer.getData('text/resenha-id'));
    if (!idNum) return;
    if (tipo === 'tecnico' && destino === 'tecnico') {
      onDropTecnico(idNum);
    } else if (tipo === 'jogador' && destino !== 'tecnico') {
      onDropJogador(idNum, destino, posAlvo);
    }
  };

  const linhasCampo: Posicao[] = ['ATA', 'MEI', 'DEF', 'GOL'];
  const tecEscalado =
    escalacao.idTecnico !== null ? tecnicosPorId.get(escalacao.idTecnico) : undefined;
  const precoTec = tecEscalado ? (precosTecnicos[tecEscalado.id] ?? tecEscalado.precoInicial) : 0;

  return (
    <div className="space-y-4">
      {/* Barra superior de finanças e formação */}
      <div className="rounded-2xl border border-emerald-500/20 bg-emerald-950/50 p-3.5 sm:p-4 backdrop-blur-sm">
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <div className="rounded-xl bg-black/35 p-2.5 sm:p-3 border border-white/5">
            <div className="text-[11px] uppercase tracking-wider text-emerald-300/75 font-semibold">
              Saldo em caixa
            </div>
            <div
              className={`mt-0.5 text-base sm:text-xl font-black tabular-nums ${
                caixa < 0 ? 'text-rose-400' : 'text-amber-300'
              }`}
            >
              {formatCurrency(caixa, true)}
            </div>
          </div>

          <div className="rounded-xl bg-black/35 p-2.5 sm:p-3 border border-white/5">
            <div className="text-[11px] uppercase tracking-wider text-emerald-300/75 font-semibold">
              Custo do time
            </div>
            <div className="mt-0.5 text-base sm:text-xl font-black text-white tabular-nums">
              {formatCurrency(custoTotal, true)}
            </div>
          </div>

          <div className="rounded-xl bg-black/35 p-2.5 sm:p-3 border border-white/5">
            <div className="text-[11px] uppercase tracking-wider text-emerald-300/75 font-semibold">
              Patrimônio
            </div>
            <div className="mt-0.5 text-base sm:text-xl font-black text-emerald-300 tabular-nums">
              {formatCurrency(patrimonio, true)}
            </div>
          </div>
        </div>

        {/* Formação + ações rápidas */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold text-slate-300 mr-1">Formação:</span>
            {FORMACOES_LISTA.map((f) => {
              const ativo = escalacao.formacao === f;
              return (
                <button
                  key={f}
                  type="button"
                  disabled={confirmada}
                  onClick={() => onMudarFormacao(f)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-extrabold transition-transform active:scale-95 ${
                    ativo
                      ? 'bg-amber-400 text-slate-950 shadow-sm'
                      : 'bg-white/10 text-slate-200 hover:bg-white/20 disabled:opacity-40'
                  }`}
                >
                  {f}
                </button>
              );
            })}
          </div>

          {!confirmada && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onAutoEscalar}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/20 px-2.5 py-1.5 text-xs font-bold text-emerald-200 ring-1 ring-emerald-400/30 hover:bg-emerald-500/30 transition-transform active:scale-95"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Sugerir time
              </button>
              <button
                type="button"
                onClick={onLimparTime}
                className="inline-flex items-center gap-1 rounded-lg bg-white/5 px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:bg-rose-500/20 hover:text-rose-200 transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Limpar
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Campinho visto de cima */}
      <div className="relative overflow-hidden rounded-3xl border-2 border-emerald-400/35 varzea-pitch p-3 sm:p-5 shadow-2xl">
        {/* Marcações do gramado em giz */}
        <svg
          viewBox="0 0 400 560"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-25"
          aria-hidden="true"
        >
          <rect x="12" y="12" width="376" height="536" fill="none" stroke="#FFFFFF" strokeWidth="2.5" rx="6" />
          <line x1="12" y1="280" x2="388" y2="280" stroke="#FFFFFF" strokeWidth="2" />
          <circle cx="200" cy="280" r="52" fill="none" stroke="#FFFFFF" strokeWidth="2" />
          <circle cx="200" cy="280" r="3" fill="#FFFFFF" />
          {/* Área superior */}
          <rect x="108" y="12" width="184" height="74" fill="none" stroke="#FFFFFF" strokeWidth="2" />
          <rect x="150" y="12" width="100" height="28" fill="none" stroke="#FFFFFF" strokeWidth="2" />
          {/* Área inferior */}
          <rect x="108" y="474" width="184" height="74" fill="none" stroke="#FFFFFF" strokeWidth="2" />
          <rect x="150" y="520" width="100" height="28" fill="none" stroke="#FFFFFF" strokeWidth="2" />
        </svg>

        {/* Selo de rodada no canto superior */}
        <div className="relative z-10 mb-3 flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-black/50 px-3 py-1 text-xs font-extrabold text-amber-300 ring-1 ring-amber-400/40 backdrop-blur-sm">
            Rodada {rodadaAtual} • {escalacao.formacao}
          </span>
          <span className="hidden lg:inline-flex items-center gap-1 rounded-full bg-black/45 px-2.5 py-1 text-[11px] font-medium text-emerald-100/80">
            Toque em uma vaga ou arraste do mercado
          </span>
        </div>

        {/* Linhas táticas: ATA -> MEI -> DEF -> GOL */}
        <div className="relative z-10 flex flex-col justify-between gap-4 sm:gap-5 py-1">
          {linhasCampo.map((pos) => {
            const totalVagas = formacaoCfg.vagas[pos];
            const escalados = titularesPorPosicao[pos];
            return (
              <div
                key={pos}
                onDragOver={(e) => {
                  if (!confirmada) {
                    e.preventDefault();
                    setDragOverSlot(`tit-${pos}`);
                  }
                }}
                onDragLeave={() => setDragOverSlot(null)}
                onDrop={(e) => handleDrop(e, 'titular', pos)}
                className={`flex flex-wrap items-center justify-center gap-2 sm:gap-3 rounded-2xl p-1.5 transition-transform ${
                  dragOverSlot === `tit-${pos}`
                    ? 'bg-amber-400/20 ring-2 ring-amber-300/70'
                    : ''
                }`}
              >
                {Array.from({ length: totalVagas }).map((_, idx) => {
                  const idJog = escalados[idx];
                  const jog = idJog !== undefined ? jogadoresPorId.get(idJog) : undefined;
                  if (!jog) {
                    return (
                      <motion.button
                        key={`${pos}-vaga-${idx}`}
                        type="button"
                        disabled={confirmada}
                        whileHover={confirmada ? undefined : { scale: 1.04 }}
                        whileTap={confirmada ? undefined : { scale: 0.96 }}
                        onClick={() => onAbrirMercadoPosicao(pos, false)}
                        className="group flex w-[84px] sm:w-[104px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-white/40 bg-black/35 px-2 py-3 text-center backdrop-blur-xs hover:border-amber-300 hover:bg-black/50 transition-colors"
                      >
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white group-hover:bg-amber-400 group-hover:text-slate-950 transition-colors">
                          <Plus className="h-4 w-4" />
                        </span>
                        <span className="mt-1.5 text-[11px] font-extrabold text-white">
                          {pos}
                        </span>
                        <span className="text-[10px] text-emerald-200/75">Escalar</span>
                      </motion.button>
                    );
                  }

                  const idClube = clubesAtuaisJogadores[jog.id] ?? jog.idClubeInicial;
                  const clube = clubesPorId.get(idClube);
                  const confronto = proximosConfrontos.get(idClube);
                  const preco = precosJogadores[jog.id] ?? jog.precoInicial;
                  const meta = calcularMetaValorizacao(preco, kValorizacao);

                  return (
                    <motion.div
                      key={jog.id}
                      initial={{ opacity: 0, scale: 0.92 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.16 }}
                      className="relative flex w-[92px] sm:w-[114px] flex-col items-center rounded-2xl bg-slate-950/90 p-2 text-center shadow-lg ring-1 ring-white/20 backdrop-blur-sm"
                    >
                      {!confirmada && (
                        <button
                          type="button"
                          onClick={() => onRemoverTitular(jog.id)}
                          aria-label={`Remover ${jog.nome}`}
                          className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-rose-600 text-white shadow hover:bg-rose-500 transition-transform active:scale-90"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onAbrirFichaJogador(jog.id)}
                        className="flex flex-col items-center w-full focus:outline-none"
                      >
                        <PersonAvatar
                          nome={jog.nome}
                          urlFoto={jog.urlFoto}
                          clube={clube}
                          size="md"
                        />
                        <span className="mt-1.5 w-full truncate text-[11px] font-extrabold text-white">
                          {nomeCurto(jog.nome)}
                        </span>
                        <span className="w-full truncate text-[9px] font-medium text-slate-300">
                          {clube?.nome}
                        </span>
                        {confronto && (
                          <span
                            title={`Próximo: ${confronto.mando === 'C' ? 'Casa vs' : 'Fora @'} ${confronto.adversario.nome}`}
                            className="w-full truncate text-[9px] font-bold text-amber-200/90"
                          >
                            {confronto.mando === 'C' ? 'vs' : '@'} {confronto.adversario.nome} ({confronto.mando})
                          </span>
                        )}
                        <div className="mt-0.5 flex items-center gap-1 text-[10px] tabular-nums">
                          <span className="font-bold text-amber-300">
                            {preco.toFixed(2).replace('.', ',')}
                          </span>
                          <span className="text-slate-400">•</span>
                          <span className="text-emerald-300/90" title="Meta para valorizar">
                            M {meta.toFixed(1).replace('.', ',')}
                          </span>
                        </div>
                      </button>
                    </motion.div>
                  );
                })}
              </div>
            );
          })}
        </div>

        {/* Área técnica (Técnico) na lateral inferior */}
        <div
          onDragOver={(e) => {
            if (!confirmada) {
              e.preventDefault();
              setDragOverSlot('tecnico');
            }
          }}
          onDragLeave={() => setDragOverSlot(null)}
          onDrop={(e) => handleDrop(e, 'tecnico')}
          className={`relative z-10 mt-4 flex items-center justify-between gap-3 rounded-2xl border border-white/20 bg-black/45 p-2.5 sm:p-3 backdrop-blur-sm ${
            dragOverSlot === 'tecnico' ? 'ring-2 ring-amber-300' : ''
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <PosicaoBadge pos="TEC" />
            {tecEscalado ? (
              <button
                type="button"
                onClick={() => onAbrirFichaTecnico(tecEscalado.id)}
                className="flex items-center gap-2 min-w-0 text-left"
              >
                <PersonAvatar
                  nome={tecEscalado.nome}
                  urlFoto={tecEscalado.urlFoto}
                  clube={clubesPorId.get(
                    clubesAtuaisTecnicos[tecEscalado.id] ?? tecEscalado.idClubeInicial
                  )}
                  size="md"
                />
                <div className="min-w-0">
                  <div className="truncate text-sm font-extrabold text-white">
                    {tecEscalado.nome}
                  </div>
                  <div className="text-[11px] text-emerald-200/80 tabular-nums truncate">
                    {
                      clubesPorId.get(
                        clubesAtuaisTecnicos[tecEscalado.id] ?? tecEscalado.idClubeInicial
                      )?.nome
                    }
                    {(() => {
                      const idCTec =
                        clubesAtuaisTecnicos[tecEscalado.id] ?? tecEscalado.idClubeInicial;
                      const confTec = proximosConfrontos.get(idCTec);
                      return confTec
                        ? ` (${confTec.mando === 'C' ? 'vs' : '@'} ${confTec.adversario.nome})`
                        : '';
                    })()}{' '}
                    • {formatCurrency(precoTec, true)} • Meta:{' '}
                    {calcularMetaValorizacao(precoTec, kValorizacao).toFixed(2).replace('.', ',')} pts
                  </div>
                </div>
              </button>
            ) : (
              <div className="text-xs text-slate-300">
                Nenhum técnico escalado (obrigatório)
              </div>
            )}
          </div>

          {!confirmada && (
            <div className="flex items-center gap-1.5 shrink-0">
              {tecEscalado && (
                <button
                  type="button"
                  onClick={onRemoverTecnico}
                  className="rounded-lg bg-rose-500/20 px-2 py-1 text-xs font-bold text-rose-200 hover:bg-rose-500/30"
                >
                  Remover
                </button>
              )}
              <button
                type="button"
                onClick={() => onAbrirMercadoPosicao('TEC', false)}
                className="rounded-lg bg-purple-500/30 px-2.5 py-1 text-xs font-bold text-purple-100 ring-1 ring-purple-400/40 hover:bg-purple-500/40"
              >
                {tecEscalado ? 'Trocar' : 'Escolher'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Banco de reservas (opcionais, sem gastar orçamento) */}
      <div className="rounded-2xl border border-white/10 bg-slate-900/75 p-3.5 sm:p-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-sm font-black text-white flex items-center gap-1.5">
              <Users className="h-4 w-4 text-emerald-400" />
              Banco de reservas (opcional)
            </h3>
            <p className="text-xs text-slate-400">
              Não gasta orçamento. Cada reserva precisa custar até o valor do titular mais barato da posição.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {POSICOES_ORDEM.map((pos) => {
            const idRes = escalacao.reservas[pos];
            const resJog = idRes !== undefined ? jogadoresPorId.get(idRes) : undefined;
            const teto = menorPrecoPorPosicao(pos);

            return (
              <div
                key={`res-${pos}`}
                onDragOver={(e) => {
                  if (!confirmada) {
                    e.preventDefault();
                    setDragOverSlot(`res-${pos}`);
                  }
                }}
                onDragLeave={() => setDragOverSlot(null)}
                onDrop={(e) => handleDrop(e, 'reserva', pos)}
                className={`relative rounded-xl border p-2.5 transition-colors ${
                  dragOverSlot === `res-${pos}`
                    ? 'border-amber-300 bg-amber-400/15'
                    : 'border-white/10 bg-black/30'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <PosicaoBadge pos={pos} />
                  {teto !== undefined && (
                    <span className="text-[10px] text-slate-400 tabular-nums">
                      até {teto.toFixed(2).replace('.', ',')}
                    </span>
                  )}
                </div>

                {resJog ? (
                  <div className="flex items-center justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={() => onAbrirFichaJogador(resJog.id)}
                      className="flex items-center gap-1.5 min-w-0 text-left"
                    >
                      <PersonAvatar
                        nome={resJog.nome}
                        urlFoto={resJog.urlFoto}
                        clube={clubesPorId.get(
                          clubesAtuaisJogadores[resJog.id] ?? resJog.idClubeInicial
                        )}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-white">
                          {nomeCurto(resJog.nome)}
                        </div>
                        <div className="text-[10px] text-amber-300 tabular-nums">
                          {(precosJogadores[resJog.id] ?? resJog.precoInicial)
                            .toFixed(2)
                            .replace('.', ',')}{' '}
                          {APP_CONFIG.currency.symbol}
                        </div>
                      </div>
                    </button>
                    {!confirmada && (
                      <button
                        type="button"
                        onClick={() => onRemoverReserva(pos)}
                        aria-label={`Remover reserva ${POSICAO_ROTULO[pos]}`}
                        className="rounded p-1 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={confirmada || teto === undefined}
                    onClick={() => onAbrirMercadoPosicao(pos, true, teto)}
                    className="w-full rounded-lg border border-dashed border-white/15 py-2 text-xs font-semibold text-slate-300 hover:border-emerald-400 hover:text-emerald-200 disabled:opacity-40 transition-colors"
                  >
                    {teto === undefined ? 'Escale um titular' : '+ Escolher reserva'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Resumo de clube máximo + validação + CTA Confirmar / Avançar */}
      <div className="rounded-2xl border border-white/10 bg-slate-900/90 p-4 space-y-3">
        {!validacao.valida && !confirmada && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200 space-y-1">
            <div className="font-bold flex items-center gap-1.5 text-amber-300">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Pendências para confirmar a Rodada {rodadaAtual}:
            </div>
            <ul className="list-disc pl-5 space-y-0.5">
              {validacao.erros.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        {Object.keys(validacao.contagemPorClube).length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-300">
            <span className="font-semibold text-slate-400">Limite por clube (máx. {APP_CONFIG.season.maxPerClub}):</span>
            {Object.entries(validacao.contagemPorClube)
              .sort((a, b) => b[1] - a[1])
              .map(([cidStr, qtd]) => {
                const c = clubesPorId.get(Number(cidStr));
                const estouro = qtd > APP_CONFIG.season.maxPerClub;
                return (
                  <span
                    key={cidStr}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-bold tabular-nums ${
                      estouro
                        ? 'bg-rose-500/25 text-rose-200 ring-1 ring-rose-400/50'
                        : 'bg-white/5 text-slate-200'
                    }`}
                  >
                    <ClubBadge clube={c} size="xs" />
                    {c?.nome ?? cidStr}: {qtd}/{APP_CONFIG.season.maxPerClub}
                  </span>
                );
              })}
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          {!confirmada ? (
            <motion.button
              type="button"
              disabled={!validacao.valida}
              whileHover={validacao.valida ? { scale: 1.01 } : undefined}
              whileTap={validacao.valida ? { scale: 0.98 } : undefined}
              onClick={() => setModalConfirmar(true)}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3.5 text-sm font-black text-slate-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 disabled:bg-slate-700 disabled:text-slate-400 disabled:shadow-none transition-colors"
            >
              <ShieldCheck className="h-5 w-5" />
              Confirmar escalação da Rodada {rodadaAtual}
            </motion.button>
          ) : (
            <>
              <div className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500/15 px-4 py-3 text-sm font-bold text-emerald-300 ring-1 ring-emerald-400/35">
                <Lock className="h-4 w-4" />
                Escalação confirmada e travada!
              </div>
              <motion.button
                type="button"
                disabled={carregandoAvanco}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                onClick={onAvancarRodada}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 px-6 py-3.5 text-sm font-black text-slate-950 shadow-lg shadow-amber-400/25 hover:bg-amber-300 disabled:opacity-60 transition-colors"
              >
                {carregandoAvanco ? 'Apitando o jogo...' : 'Avançar'}
                <ArrowRight className="h-5 w-5" />
              </motion.button>
            </>
          )}
        </div>
      </div>

      {/* Modal de confirmação antes de travar */}
      <AnimatePresence>
        {modalConfirmar && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 8 }}
              className="w-full max-w-md rounded-2xl border border-emerald-500/30 bg-slate-900 p-5 shadow-2xl space-y-4"
            >
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-400/20 text-amber-300">
                  <Info className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-base font-black text-white">
                    Confirmar escalação da Rodada {rodadaAtual}?
                  </h3>
                  <p className="mt-1 text-sm text-slate-300">
                    Depois de confirmar, não dá para mudar titulares, técnico nem reservas nesta rodada. Em seguida você poderá clicar em <strong>Avançar</strong> para ver os placares e a pontuação.
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-black/35 p-3 text-xs text-slate-300 space-y-1 tabular-nums">
                <div className="flex justify-between">
                  <span>Formação</span>
                  <strong className="text-white">{escalacao.formacao}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Custo do time</span>
                  <strong className="text-white">{formatCurrency(custoTotal)}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Saldo restante</span>
                  <strong className="text-amber-300">{formatCurrency(caixa)}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Reservas escolhidos</span>
                  <strong className="text-emerald-300">
                    {Object.keys(escalacao.reservas).length}/4
                  </strong>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalConfirmar(false)}
                  className="rounded-xl bg-white/10 px-4 py-2.5 text-xs font-bold text-slate-200 hover:bg-white/15"
                >
                  Revisar time
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setModalConfirmar(false);
                    onConfirmarEscalacao();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-black text-slate-950 hover:bg-emerald-400"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Confirmar mesmo assim
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
