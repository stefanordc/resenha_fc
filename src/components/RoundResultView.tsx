import { useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Award,
  BarChart3,
  Flame,
  History,
  RefreshCw,
  ThumbsDown,
  Trophy,
  TrendingUp,
  Users,
} from 'lucide-react';
import { APP_CONFIG, formatCurrency } from '../config/appConfig';
import {
  gerarAnalisePosRodada,
  type Clube,
  type DadosRodadaRevelada,
  type JogadorCatalogo,
  type TecnicoCatalogo,
} from '../engine';
import type { HistoricoRodadaSalvo } from '../state/gameStore';
import { ClubBadge, PersonAvatar, PosicaoBadge, VariacaoBadge } from './BrandMark';

interface RoundResultViewProps {
  resumo: HistoricoRodadaSalvo;
  historicoCompleto: HistoricoRodadaSalvo[];
  dadosRodada?: DadosRodadaRevelada;
  usuariosReaisRodada?: number[];
  clubesPorId: Map<number, Clube>;
  jogadoresPorId: Map<number, JogadorCatalogo>;
  tecnicosPorId: Map<number, TecnicoCatalogo>;
  ehRodadaRecente: boolean;
  onIrProximaRodada: () => void;
  onAbrirFichaJogador: (id: number) => void;
}

export function RoundResultView({
  resumo,
  historicoCompleto,
  dadosRodada,
  usuariosReaisRodada,
  clubesPorId,
  jogadoresPorId,
  tecnicosPorId,
  ehRodadaRecente,
  onIrProximaRodada,
  onAbrirFichaJogador,
}: RoundResultViewProps) {
  const proximaRodada = resumo.rodada + 1;
  const acabouTemporada = resumo.rodada >= APP_CONFIG.season.totalRounds;
  const tec =
    resumo.escalacao.idTecnico !== null
      ? tecnicosPorId.get(resumo.escalacao.idTecnico)
      : undefined;
  const pontTec =
    tec && dadosRodada ? dadosRodada.pontuacoesTecnicos[tec.id] : undefined;

  const substituidosMap = new Map(
    resumo.substituicoes.map((s) => [s.idTitularAusente, s])
  );

  const analise = useMemo(
    () =>
      gerarAnalisePosRodada({
        rodada: resumo.rodada,
        escalacao: resumo.escalacao,
        pontosTotal: resumo.pontosTotal,
        pontosTecnico: resumo.pontosTecnico,
        custoEscalacao: Math.max(1, resumo.patrimonioAntes - resumo.caixaDepois),
        substituicoes: resumo.substituicoes,
        valorizacoesJogadores: resumo.valorizacoesJogadores,
        valorizacaoTecnico: resumo.valorizacaoTecnico,
        dadosRodada,
        jogadoresPorId,
        tecnicosPorId,
        historicoCompleto: historicoCompleto.map((h) => ({
          rodada: h.rodada,
          pontosTotal: h.pontosTotal,
        })),
        usuariosReaisRodada,
      }),
    [
      resumo,
      dadosRodada,
      jogadoresPorId,
      tecnicosPorId,
      historicoCompleto,
      usuariosReaisRodada,
    ]
  );

  const maxSetorMedia = Math.max(
    6,
    ...analise.setores.map((s) => Math.abs(s.media))
  );

  return (
    <div className="space-y-5">
      {/* 1. Banner principal de pontuação da rodada */}
      <div className="relative overflow-hidden rounded-3xl border border-emerald-400/35 bg-gradient-to-br from-emerald-900/90 via-emerald-950 to-slate-950 p-5 sm:p-6 shadow-2xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3 py-1 text-xs font-extrabold text-amber-300 ring-1 ring-amber-400/40">
                <Trophy className="h-3.5 w-3.5" />
                Resultado da Rodada {resumo.rodada}
              </span>
              {analise.historico.bateuRecordePessoal && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-2.5 py-1 text-xs font-black text-emerald-200 ring-1 ring-emerald-300/40">
                  <Award className="h-3.5 w-3.5" />
                  Novo recorde pessoal!
                </span>
              )}
            </div>

            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ type: 'spring', stiffness: 280, damping: 22 }}
              className="mt-2 text-4xl sm:text-5xl font-black text-white tabular-nums"
            >
              {resumo.pontosTotal.toFixed(2).replace('.', ',')}{' '}
              <span className="text-lg font-bold text-emerald-300">pts</span>
            </motion.div>
            <p className="mt-1 text-xs text-emerald-100/80">
              {analise.ativosQueValorizaram} valorizaram • {analise.ativosQueDesvalorizaram}{' '}
              desvalorizaram • eficiência de{' '}
              <strong className="text-amber-300">
                {analise.pontosPorMoeda.toFixed(2).replace('.', ',')} pts/{APP_CONFIG.currency.symbol}
              </strong>
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:min-w-[290px] tabular-nums">
            <div className="rounded-2xl bg-black/40 p-3 border border-white/10">
              <div className="text-[11px] text-slate-400">Patrimônio</div>
              <div className="text-lg font-black text-emerald-300">
                {formatCurrency(resumo.patrimonioDepois, true)}
              </div>
              <div className="mt-1">
                <VariacaoBadge valor={resumo.variacaoPatrimonio} />
              </div>
            </div>
            <div className="rounded-2xl bg-black/40 p-3 border border-white/10">
              <div className="text-[11px] text-slate-400">Técnico</div>
              <div className="text-lg font-black text-purple-300">
                {resumo.pontosTecnico.toFixed(2).replace('.', ',')} pts
              </div>
              <div className="mt-1 text-[11px] text-slate-400 truncate">{tec?.nome ?? '—'}</div>
            </div>
          </div>
        </div>

        {ehRodadaRecente && (
          <div className="mt-5 flex justify-end">
            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={onIrProximaRodada}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-6 py-3 text-sm font-black text-slate-950 shadow-lg shadow-amber-400/20 hover:bg-amber-300"
            >
              {acabouTemporada
                ? 'Ver resumo final da temporada'
                : `Montar time da Rodada ${proximaRodada}`}
              <ArrowRight className="h-4 w-4" />
            </motion.button>
          </div>
        )}
      </div>

      {/* 2. Destaques Positivos e Negativos do seu time */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/35 p-4 space-y-3">
          <h3 className="text-sm font-black text-emerald-300 flex items-center gap-1.5">
            <Flame className="h-4 w-4 text-amber-300" />
            Destaques positivos do seu time
          </h3>
          <div className="space-y-2">
            {analise.positivos.map((item, idx) => {
              const clube = clubesPorId.get(item.idClube);
              return (
                <div
                  key={`pos-${item.tipo}-${item.id}`}
                  className="flex items-center justify-between gap-2 rounded-xl bg-black/35 p-2.5 border border-emerald-500/15"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-xs font-black text-amber-300 w-4 shrink-0">
                      #{idx + 1}
                    </span>
                    <PersonAvatar
                      nome={item.nome}
                      urlFoto={item.urlFoto}
                      clube={clube}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <PosicaoBadge pos={item.posicao as 'GOL' | 'DEF' | 'LAT' | 'ZAG' | 'MEI' | 'ATA' | 'TEC'} />
                        <span className="truncate text-xs sm:text-sm font-extrabold text-white">
                          {item.nome}
                        </span>
                      </div>
                      <div className="truncate text-[11px] text-emerald-200/75">
                        {item.motivo}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <div className="text-sm font-black text-emerald-300">
                      +{item.pontos.toFixed(2).replace('.', ',')}
                    </div>
                    <VariacaoBadge valor={item.variacaoPreco} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-rose-500/30 bg-rose-950/25 p-4 space-y-3">
          <h3 className="text-sm font-black text-rose-300 flex items-center gap-1.5">
            <ThumbsDown className="h-4 w-4" />
            Destaques negativos e alertas
          </h3>
          <div className="space-y-2">
            {analise.negativos.map((item) => {
              const clube = clubesPorId.get(item.idClube);
              return (
                <div
                  key={`neg-${item.tipo}-${item.id}`}
                  className="flex items-center justify-between gap-2 rounded-xl bg-black/35 p-2.5 border border-rose-500/15"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <PersonAvatar
                      nome={item.nome}
                      urlFoto={item.urlFoto}
                      clube={clube}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <PosicaoBadge pos={item.posicao as 'GOL' | 'DEF' | 'LAT' | 'ZAG' | 'MEI' | 'ATA' | 'TEC'} />
                        <span className="truncate text-xs sm:text-sm font-extrabold text-white">
                          {item.nome}
                        </span>
                      </div>
                      <div className="truncate text-[11px] text-rose-200/80">
                        {item.motivo}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <div
                      className={`text-sm font-black ${
                        item.pontos < 0 ? 'text-rose-300' : 'text-slate-300'
                      }`}
                    >
                      {item.pontos.toFixed(2).replace('.', ',')}
                    </div>
                    <VariacaoBadge valor={item.variacaoPreco} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 3. Análise do time, comparativo histórico e comparativo com demais usuários */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Análise do time por setor */}
        <div className="rounded-2xl border border-white/10 bg-slate-900/85 p-4 space-y-3">
          <h3 className="text-sm font-black text-white flex items-center gap-1.5">
            <BarChart3 className="h-4 w-4 text-emerald-400" />
            Análise do seu time por setor
          </h3>

          <div className="space-y-2 tabular-nums">
            {analise.setores.map((s) => {
              const largura = Math.max(8, Math.min(100, Math.round((Math.abs(s.media) / maxSetorMedia) * 100)));
              return (
                <div key={s.setor} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-200">
                      {s.rotulo} <span className="text-slate-400">({s.quantidade})</span>
                    </span>
                    <span className="font-black text-white">
                      {s.pontosTotal.toFixed(2).replace('.', ',')} pts{' '}
                      <span className="text-[11px] font-semibold text-emerald-300">
                        (média {s.media.toFixed(1).replace('.', ',')})
                      </span>
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      style={{ width: `${largura}%` }}
                      className={`h-full rounded-full ${
                        s.media >= 5
                          ? 'bg-emerald-400'
                          : s.media >= 2.5
                            ? 'bg-amber-400'
                            : 'bg-rose-400'
                      }`}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <ul className="border-t border-white/10 pt-2.5 space-y-1.5 text-xs text-slate-300">
            {analise.diagnosticos.map((d, i) => (
              <li key={i} className="leading-relaxed">
                • {d}
              </li>
            ))}
          </ul>
        </div>

        {/* Análise em relação ao seu histórico */}
        <div className="rounded-2xl border border-white/10 bg-slate-900/85 p-4 space-y-3 tabular-nums">
          <h3 className="text-sm font-black text-white flex items-center gap-1.5">
            <History className="h-4 w-4 text-amber-300" />
            Em relação ao seu histórico
          </h3>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl bg-black/35 p-3 border border-white/5">
              <div className="text-[11px] text-slate-400">Sua média geral</div>
              <div className="text-lg font-black text-white">
                {analise.historico.mediaHistorica.toFixed(2).replace('.', ',')} pts
              </div>
              <div
                className={`text-[11px] font-bold ${
                  analise.historico.diferencaParaMedia >= 0
                    ? 'text-emerald-300'
                    : 'text-rose-300'
                }`}
              >
                {analise.historico.diferencaParaMedia >= 0 ? '+' : ''}
                {analise.historico.diferencaParaMedia.toFixed(2).replace('.', ',')} vs média
              </div>
            </div>

            <div className="rounded-xl bg-black/35 p-3 border border-white/5">
              <div className="text-[11px] text-slate-400">Ranking pessoal</div>
              <div className="text-lg font-black text-amber-300">
                {analise.historico.posicaoNoRankingPessoal}ª melhor
              </div>
              <div className="text-[11px] text-slate-400">
                de {analise.historico.rodadasJogadas} rodada(s)
              </div>
            </div>

            <div className="rounded-xl bg-black/35 p-3 border border-white/5">
              <div className="text-[11px] text-slate-400">Seu recorde</div>
              <div className="text-base font-black text-emerald-300">
                {analise.historico.melhorRodadaPontos.toFixed(2).replace('.', ',')} pts
              </div>
              <div className="text-[11px] text-slate-400">
                Rodada {analise.historico.melhorRodadaNumero}
              </div>
            </div>

            <div className="rounded-xl bg-black/35 p-3 border border-white/5">
              <div className="text-[11px] text-slate-400">Tendência (últ. 3)</div>
              <div className="text-base font-black text-sky-300">
                {analise.historico.tendenciaUltimas3 !== null
                  ? `${analise.historico.tendenciaUltimas3.toFixed(2).replace('.', ',')} pts`
                  : 'Estreia'}
              </div>
              <div className="text-[11px] text-slate-400">
                Pior: {analise.historico.piorRodadaPontos.toFixed(2).replace('.', ',')}
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed">
            {analise.historico.rodadasJogadas === 1
              ? 'Primeira rodada concluída! Ela vira sua linha de base para medir a evolução nas próximas 37 rodadas.'
              : analise.historico.bateuRecordePessoal
                ? `Melhor atuação sua na temporada até agora! Você superou sua média histórica em ${analise.historico.diferencaParaMedia.toFixed(2).replace('.', ',')} pontos.`
                : analise.historico.diferencaParaMedia >= 0
                  ? `Rodada acima do seu padrão habitual (+${analise.historico.diferencaParaMedia.toFixed(2).replace('.', ',')} pts sobre sua média).`
                  : `Rodada abaixo da sua média histórica (${analise.historico.diferencaParaMedia.toFixed(2).replace('.', ',')} pts). Vale revisar o setor mais fraco antes da próxima rodada.`}
          </p>
        </div>

        {/* Análise em relação aos demais usuários */}
        <div className="rounded-2xl border border-white/10 bg-slate-900/85 p-4 space-y-3 tabular-nums">
          <h3 className="text-sm font-black text-white flex items-center gap-1.5">
            <Users className="h-4 w-4 text-sky-300" />
            Em relação aos demais usuários
          </h3>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl bg-black/35 p-3 border border-white/5">
              <div className="text-[11px] text-slate-400">Média da rodada</div>
              <div className="text-lg font-black text-white">
                {analise.comunidade.mediaMercadoRodada.toFixed(2).replace('.', ',')} pts
              </div>
              <div
                className={`text-[11px] font-bold ${
                  analise.comunidade.diferencaParaMediaMercado >= 0
                    ? 'text-emerald-300'
                    : 'text-rose-300'
                }`}
              >
                {analise.comunidade.diferencaParaMediaMercado >= 0 ? '+' : ''}
                {analise.comunidade.diferencaParaMediaMercado.toFixed(2).replace('.', ',')} vs média
              </div>
            </div>

            <div className="rounded-xl bg-black/35 p-3 border border-white/5">
              <div className="text-[11px] text-slate-400">Posição estimada</div>
              <div className="text-lg font-black text-amber-300">
                Top {Math.max(1, 100 - analise.comunidade.percentilRodada)}%
              </div>
              <div className="text-[11px] text-emerald-300">
                Superou {analise.comunidade.percentilRodada}% dos times
              </div>
            </div>

            <div className="col-span-2 rounded-xl bg-black/35 p-3 border border-white/5">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-slate-400">Seleção da Rodada (teto máximo)</span>
                <strong className="text-white">
                  {analise.comunidade.selecaoDaRodadaPontos.toFixed(2).replace('.', ',')} pts (
                  {analise.comunidade.aproveitamentoTetoPct}%)
                </strong>
              </div>
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  style={{ width: `${analise.comunidade.aproveitamentoTetoPct}%` }}
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-amber-400"
                />
              </div>
            </div>
          </div>

          {analise.comunidade.usuariosReais ? (
            <div className="rounded-xl border border-sky-400/25 bg-sky-500/10 p-2.5 text-xs text-sky-100">
              <strong>Comunidade no banco ({analise.comunidade.usuariosReais.totalRegistros} times):</strong>{' '}
              média real{' '}
              <strong>
                {analise.comunidade.usuariosReais.mediaUsuarios.toFixed(2).replace('.', ',')} pts
              </strong>{' '}
              (melhor: {analise.comunidade.usuariosReais.melhorUsuario.toFixed(2).replace('.', ',')}) • você superou{' '}
              <strong>{analise.comunidade.usuariosReais.percentilUsuarios}%</strong> dos registros reais.
            </div>
          ) : (
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Comparação feita contra 200 escalações realistas da Rodada {resumo.rodada} (calculadas com as notas reais de todos os jogadores da rodada). Conforme mais usuários jogarem, o placar real da comunidade também aparece aqui.
            </p>
          )}
        </div>
      </div>

      {/* 4. Reservas que entraram */}
      {resumo.substituicoes.length > 0 && (
        <div className="rounded-2xl border border-amber-400/35 bg-amber-500/10 p-4 space-y-2">
          <h3 className="text-sm font-black text-amber-300 flex items-center gap-1.5">
            <RefreshCw className="h-4 w-4" />
            Reservas que entraram no time
          </h3>
          <div className="space-y-2">
            {resumo.substituicoes.map((sub) => {
              const ausente = jogadoresPorId.get(sub.idTitularAusente);
              const entrou = jogadoresPorId.get(sub.idReservaEntrou);
              const det = dadosRodada?.pontuacoesJogadores[sub.idReservaEntrou];
              return (
                <div
                  key={sub.idReservaEntrou}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-black/35 p-3 text-xs"
                >
                  <div>
                    <PosicaoBadge pos={sub.posicao} />{' '}
                    <strong className="text-emerald-300">{entrou?.nome}</strong> entrou no lugar de{' '}
                    <span className="text-slate-400 line-through">{ausente?.nome}</span> (não jogou)
                    {det && det.itens.length > 0 && (
                      <div className="mt-1 text-[11px] text-slate-300">
                        {det.itens
                          .map(
                            (i) =>
                              `${i.rotulo} ×${i.quantidade} (${i.pontosTotal >= 0 ? '+' : ''}${i.pontosTotal})`
                          )
                          .join(' • ')}
                      </div>
                    )}
                  </div>
                  <div className="text-base font-black text-emerald-300 tabular-nums">
                    {sub.pontosReserva.toFixed(2).replace('.', ',')} pts
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 5. Pontuação detalhada dos titulares, técnico e placares da rodada */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 space-y-2.5">
          <h3 className="text-sm font-black text-white flex items-center gap-1.5">
            <TrendingUp className="h-4 w-4 text-emerald-400" />
            Detalhamento por jogador e estatística
          </h3>

          {resumo.escalacao.titulares.map((idJog) => {
            const jog = jogadoresPorId.get(idJog);
            if (!jog) return null;
            const pont = dadosRodada?.pontuacoesJogadores[idJog];
            const stats = dadosRodada?.estatisticasJogadores[idJog];
            const val = resumo.valorizacoesJogadores[idJog];
            const clube = clubesPorId.get(stats?.idClube ?? jog.idClubeInicial);
            const substituido = substituidosMap.get(idJog);

            return (
              <div
                key={idJog}
                className="rounded-2xl border border-white/10 bg-slate-900/85 p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onAbrirFichaJogador(idJog)}
                    className="flex items-center gap-2.5 min-w-0 text-left"
                  >
                    <PersonAvatar
                      nome={jog.nome}
                      urlFoto={jog.urlFoto}
                      clube={clube}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <PosicaoBadge pos={jog.posicaoDetalhada ?? jog.posicao} />
                        <span className="truncate text-sm font-extrabold text-white">
                          {jog.nome}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {clube?.nome}
                        {stats ? ` • ${stats.minutosJogados} min` : ' • Não jogou'}
                        {substituido && (
                          <span className="ml-1 text-amber-300 font-semibold">
                            (coberto pelo banco)
                          </span>
                        )}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-3 shrink-0 tabular-nums">
                    {val && (
                      <div className="text-right">
                        <div className="text-xs font-bold text-amber-300">
                          {val.novoPreco.toFixed(2).replace('.', ',')}
                        </div>
                        <VariacaoBadge valor={val.variacao} />
                      </div>
                    )}
                    <div
                      className={`min-w-[62px] rounded-xl px-2.5 py-1.5 text-center text-sm font-black ${
                        !pont?.jogou
                          ? 'bg-slate-800 text-slate-400'
                          : pont.total > 0
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : pont.total < 0
                              ? 'bg-rose-500/20 text-rose-300'
                              : 'bg-white/10 text-slate-200'
                      }`}
                    >
                      {pont?.jogou ? pont.total.toFixed(2).replace('.', ',') : '0,00'}
                    </div>
                  </div>
                </div>

                {pont?.jogou && pont.itens.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1 border-t border-white/5">
                    {pont.itens.map((it) => (
                      <span
                        key={it.chave}
                        className={`rounded-md px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                          it.pontosTotal >= 0
                            ? 'bg-emerald-500/15 text-emerald-200'
                            : 'bg-rose-500/15 text-rose-200'
                        }`}
                      >
                        {it.rotulo} ×{it.quantidade} (
                        {it.pontosTotal >= 0 ? `+${it.pontosTotal}` : it.pontosTotal})
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {tec && (
            <div className="rounded-2xl border border-purple-400/30 bg-purple-950/35 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <PersonAvatar
                    nome={tec.nome}
                    urlFoto={tec.urlFoto}
                    clube={clubesPorId.get(pontTec?.idClube ?? tec.idClubeInicial)}
                    size="md"
                  />
                  <div>
                    <div className="flex items-center gap-1.5">
                      <PosicaoBadge pos="TEC" />
                      <span className="text-sm font-extrabold text-white">{tec.nome}</span>
                    </div>
                    <div className="text-[11px] text-purple-200/80">
                      {pontTec
                        ? `Média titulares ${pontTec.mediaTitulares.toFixed(2).replace('.', ',')} + bônus ${pontTec.bonus >= 0 ? '+' : ''}${pontTec.bonus} (${pontTec.parteClube} × ${pontTec.parteAdversario}, ${pontTec.resultado})`
                        : 'Não comandou clube nesta rodada (0,00)'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 tabular-nums">
                  {resumo.valorizacaoTecnico && (
                    <div className="text-right">
                      <div className="text-xs font-bold text-amber-300">
                        {resumo.valorizacaoTecnico.novoPreco.toFixed(2).replace('.', ',')}
                      </div>
                      <VariacaoBadge valor={resumo.valorizacaoTecnico.variacao} />
                    </div>
                  )}
                  <div className="rounded-xl bg-purple-500/25 px-3 py-1.5 text-sm font-black text-purple-200">
                    {resumo.pontosTecnico.toFixed(2).replace('.', ',')}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Placares da rodada */}
        <div className="lg:col-span-5 space-y-2.5">
          <h3 className="text-sm font-black text-white">
            Placares da Rodada {resumo.rodada}
          </h3>
          {dadosRodada ? (
            <div className="space-y-2">
              {dadosRodada.partidas.map((p) => {
                const mand = clubesPorId.get(p.idMandante);
                const vis = clubesPorId.get(p.idVisitante);
                return (
                  <div
                    key={p.idJogo}
                    className="rounded-xl border border-white/10 bg-slate-900/80 p-2.5 space-y-1.5"
                  >
                    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-xs">
                      <div className="flex items-center justify-end gap-1.5 min-w-0">
                        <span className="truncate font-bold text-white">{mand?.nome}</span>
                        <ClubBadge clube={mand} size="xs" />
                      </div>
                      <span className="rounded-lg bg-black/50 px-2 py-1 font-black text-amber-300 tabular-nums">
                        {p.golsMandante} × {p.golsVisitante}
                      </span>
                      <div className="flex items-center gap-1.5 min-w-0">
                        <ClubBadge clube={vis} size="xs" />
                        <span className="truncate font-bold text-white">{vis?.nome}</span>
                      </div>
                    </div>
                    {p.gols.length > 0 && (
                      <div className="text-[10px] text-slate-400 flex flex-wrap gap-x-2 gap-y-0.5">
                        {p.gols.map((g, i) => (
                          <span key={i}>
                            {g.nomeJogador} {g.minuto}
                            {g.acrescimo ? `+${g.acrescimo}` : ''}'
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-white/10 bg-slate-900/60 p-4 text-xs text-slate-400">
              Carregando placares da rodada...
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
