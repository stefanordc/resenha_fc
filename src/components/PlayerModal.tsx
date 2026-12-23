import { motion } from 'framer-motion';
import { BarChart3, TrendingUp, X } from 'lucide-react';
import { formatCurrency } from '../config/appConfig';
import {
  POSICAO_ROTULO,
  calcularMetaValorizacao,
  type Clube,
  type DadosRodadaRevelada,
  type JogadorCatalogo,
  type ProximoConfronto,
  type TecnicoCatalogo,
} from '../engine';
import { ClubBadge, PersonAvatar, PosicaoBadge } from './BrandMark';

interface PlayerModalProps {
  jogador?: JogadorCatalogo;
  tecnico?: TecnicoCatalogo;
  clube?: Clube;
  proximoConfronto?: ProximoConfronto;
  precoAtual: number;
  kValorizacao: number;
  rodadasReveladas: Record<number, DadosRodadaRevelada>;
  onClose: () => void;
}

const ORIGEM_ROTULO: Record<string, string> = {
  serie_a_2025: 'Série A 2025',
  serie_b_2025: 'Série B 2025 (com fator de conversão)',
  anterior_a: 'Temporada anterior da Série A',
  anterior_b: 'Temporada anterior da Série B (com fator)',
  sem_historico: 'Sem histórico no banco (p = 0,35)',
};

export function PlayerModal({
  jogador,
  tecnico,
  clube,
  proximoConfronto,
  precoAtual,
  kValorizacao,
  rodadasReveladas,
  onClose,
}: PlayerModalProps) {
  const entidade = jogador ?? tecnico;
  if (!entidade) return null;

  const meta = calcularMetaValorizacao(precoAtual, kValorizacao);
  const rodadasOrdenadas = Object.values(rodadasReveladas).sort((a, b) => a.rodada - b.rodada);

  const serie2026 = rodadasOrdenadas
    .map((rod) => {
      if (jogador) {
        const res = rod.pontuacoesJogadores[jogador.id];
        if (!res || !res.jogou) return null;
        return {
          rodada: rod.rodada,
          pontos: res.total,
          resumo: res.itens.map((i) => `${i.rotulo} x${i.quantidade}`).join(', ') || 'Sem scouts',
        };
      }
      if (tecnico) {
        const res = rod.pontuacoesTecnicos[tecnico.id];
        if (!res) return null;
        return {
          rodada: rod.rodada,
          pontos: res.total,
          resumo: `Média ${res.mediaTitulares.toFixed(2)} + bônus ${res.bonus >= 0 ? '+' : ''}${res.bonus} (${res.resultado})`,
        };
      }
      return null;
    })
    .filter((x): x is { rodada: number; pontos: number; resumo: string } => x !== null);

  const maxAbs = Math.max(10, ...serie2026.map((s) => Math.abs(s.pontos)));
  const media2026 =
    serie2026.length > 0
      ? serie2026.reduce((acc, s) => acc + s.pontos, 0) / serie2026.length
      : null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4 backdrop-blur-sm"
    >
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 20, scale: 0.97 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-emerald-500/25 bg-slate-900 p-5 shadow-2xl space-y-5"
      >
        {/* Cabeçalho */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <PersonAvatar
              nome={entidade.nome}
              urlFoto={entidade.urlFoto}
              clube={clube}
              size="xl"
            />
            <div>
              <div className="flex items-center gap-2">
                <PosicaoBadge pos={jogador ? (jogador.posicaoDetalhada ?? jogador.posicao) : 'TEC'} />
                <ClubBadge clube={clube} size="xs" />
                <span className="text-xs font-semibold text-slate-300">
                  {jogador ? POSICAO_ROTULO[jogador.posicao] : 'Técnico'} • {clube?.nome}
                </span>
              </div>
              <h2 className="mt-0.5 text-xl font-black text-white">{entidade.nome}</h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar ficha"
            className="rounded-xl bg-white/10 p-2 text-slate-300 hover:bg-white/20 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Próximo adversário (sem spoiler) */}
        {proximoConfronto && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/25 bg-amber-500/10 px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-bold text-amber-300">
                Próximo jogo (Rodada {proximoConfronto.rodada}):
              </span>
              <span className="text-slate-300">
                {proximoConfronto.mando === 'C' ? 'Em casa contra' : 'Fora contra'}
              </span>
              <ClubBadge clube={proximoConfronto.adversario} size="xs" />
              <strong className="text-white">{proximoConfronto.adversario.nome}</strong>
            </div>
            <span className="text-[11px] text-slate-300">
              {proximoConfronto.data.split('-').reverse().join('/')}
              {proximoConfronto.hora ? ` • ${proximoConfronto.hora}` : ''}
              {proximoConfronto.estadio ? ` • ${proximoConfronto.estadio}` : ''}
            </span>
          </div>
        )}

        {/* Cartões de preço e meta */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
          <div className="rounded-xl bg-black/40 p-3 border border-white/5">
            <div className="text-[11px] text-slate-400">Preço atual</div>
            <div className="text-lg font-black text-amber-300">
              {formatCurrency(precoAtual, true)}
            </div>
          </div>
          <div className="rounded-xl bg-black/40 p-3 border border-white/5">
            <div className="text-[11px] text-slate-400">Preço inicial</div>
            <div className="text-lg font-black text-white">
              {formatCurrency(entidade.precoInicial, true)}
            </div>
          </div>
          <div className="rounded-xl bg-black/40 p-3 border border-white/5">
            <div className="text-[11px] text-slate-400">Meta p/ valorizar</div>
            <div className="text-lg font-black text-emerald-300">
              {meta.toFixed(2).replace('.', ',')} pts
            </div>
          </div>
          <div className="rounded-xl bg-black/40 p-3 border border-white/5">
            <div className="text-[11px] text-slate-400">Média 2026 (reveladas)</div>
            <div className="text-lg font-black text-sky-300">
              {media2026 !== null ? `${media2026.toFixed(2).replace('.', ',')} pts` : '—'}
            </div>
          </div>
        </div>

        {/* Origem do preço inicial */}
        <div className="rounded-xl bg-emerald-950/40 border border-emerald-500/20 p-3 text-xs text-emerald-100/90">
          <strong>Base do preço inicial (pré-2026):</strong>{' '}
          {ORIGEM_ROTULO[entidade.origemPreco.origem] ?? entidade.origemPreco.origem}
          {entidade.origemPreco.jogos > 0 && (
            <>
              {' '}
              — {entidade.origemPreco.jogos} jogos, média{' '}
              {entidade.origemPreco.mediaBruta?.toFixed(2).replace('.', ',')} pts, percentil{' '}
              {(entidade.origemPreco.percentil * 100).toFixed(0)}%.
            </>
          )}
        </div>

        {/* Gráfico simples das rodadas reveladas de 2026 */}
        <div className="space-y-2">
          <h3 className="text-sm font-black text-white flex items-center gap-1.5">
            <BarChart3 className="h-4 w-4 text-emerald-400" />
            Desempenho em 2026 (somente rodadas reveladas)
          </h3>

          {serie2026.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/10 bg-black/25 p-4 text-xs text-slate-400">
              Ainda não há atuações reveladas na temporada 2026.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-xl border border-white/10 bg-black/35 p-3 overflow-x-auto">
                <div className="flex items-end gap-2 min-h-[120px] pt-4">
                  {serie2026.map((item) => {
                    const alturaPct = Math.max(10, Math.round((Math.abs(item.pontos) / maxAbs) * 85));
                    const positivo = item.pontos >= 0;
                    return (
                      <div
                        key={item.rodada}
                        className="flex flex-col items-center gap-1 min-w-[34px]"
                        title={`Rodada ${item.rodada}: ${item.pontos} pts — ${item.resumo}`}
                      >
                        <span
                          className={`text-[10px] font-bold tabular-nums ${
                            positivo ? 'text-emerald-300' : 'text-rose-300'
                          }`}
                        >
                          {item.pontos.toFixed(1).replace('.', ',')}
                        </span>
                        <div className="flex h-20 w-6 items-end justify-center">
                          <div
                            style={{ height: `${alturaPct}%` }}
                            className={`w-full rounded-t-md ${
                              positivo ? 'bg-emerald-500' : 'bg-rose-500'
                            }`}
                          />
                        </div>
                        <span className="text-[10px] text-slate-400 font-semibold">
                          R{item.rodada}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="max-h-40 overflow-y-auto space-y-1">
                {[...serie2026].reverse().map((s) => (
                  <div
                    key={s.rodada}
                    className="flex items-center justify-between gap-2 rounded-lg bg-white/5 px-3 py-1.5 text-xs"
                  >
                    <span className="font-bold text-slate-300 shrink-0">Rodada {s.rodada}</span>
                    <span className="truncate text-slate-400">{s.resumo}</span>
                    <span
                      className={`font-black tabular-nums shrink-0 ${
                        s.pontos >= 0 ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {s.pontos.toFixed(2).replace('.', ',')} pts
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Histórico anterior a 2026 */}
        <div className="space-y-2">
          <h3 className="text-sm font-black text-white flex items-center gap-1.5">
            <TrendingUp className="h-4 w-4 text-amber-300" />
            Temporadas anteriores (Série A e Série B)
          </h3>

          {entidade.historico.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/10 bg-black/25 p-4 text-xs text-slate-400">
              Sem histórico anterior no banco de dados.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-white/10">
              <table className="w-full text-left text-xs tabular-nums">
                <thead className="bg-white/5 text-slate-400">
                  <tr>
                    <th className="px-3 py-2">Ano</th>
                    <th className="px-3 py-2">Série</th>
                    <th className="px-3 py-2">Jogos</th>
                    {jogador ? (
                      <>
                        <th className="px-3 py-2">Gols</th>
                        <th className="px-3 py-2">Assist.</th>
                        <th className="px-3 py-2">Desarmes</th>
                      </>
                    ) : (
                      <th className="px-3 py-2">V-E-D</th>
                    )}
                    <th className="px-3 py-2 text-right">Média pts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 bg-black/25">
                  {entidade.historico.map((h) => (
                    <tr key={`${h.temporada}-${h.divisao}`}>
                      <td className="px-3 py-2 font-bold text-white">{h.temporada}</td>
                      <td className="px-3 py-2">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            h.divisao === 'A'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-amber-500/20 text-amber-300'
                          }`}
                        >
                          Série {h.divisao}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-slate-200">{h.jogos}</td>
                      {jogador && 'gols' in h ? (
                        <>
                          <td className="px-3 py-2 text-slate-200">{h.gols}</td>
                          <td className="px-3 py-2 text-slate-200">{h.assistencias}</td>
                          <td className="px-3 py-2 text-slate-200">{h.desarmes}</td>
                        </>
                      ) : 'vitorias' in h ? (
                        <td className="px-3 py-2 text-slate-200">
                          {h.vitorias}-{h.empates}-{h.derrotas}
                        </td>
                      ) : null}
                      <td className="px-3 py-2 text-right font-black text-emerald-300">
                        {h.mediaPontos.toFixed(2).replace('.', ',')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
