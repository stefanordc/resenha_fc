import { useMemo, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Lock, MapPin, Trophy } from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import type {
  ClassificacaoLinha,
  Clube,
  DadosRodadaRevelada,
  PartidaAgenda,
} from '../engine';
import { ClubBadge } from './BrandMark';

interface MatchesTabProps {
  rodadaAtual: number;
  agenda: PartidaAgenda[];
  rodadasReveladas: Record<number, DadosRodadaRevelada>;
  clubesPorId: Map<number, Clube>;
  classificacaoAtual: ClassificacaoLinha[];
  tabelaFinal2025: ClassificacaoLinha[];
}

function formatarDataBr(iso: string): string {
  const [ano, mes, dia] = iso.split('-');
  if (!dia) return iso;
  return `${dia}/${mes}/${ano}`;
}

export function MatchesTab({
  rodadaAtual,
  agenda,
  rodadasReveladas,
  clubesPorId,
  classificacaoAtual,
  tabelaFinal2025,
}: MatchesTabProps) {
  const rodadaInicial = Math.min(rodadaAtual, APP_CONFIG.season.totalRounds);
  const [rodadaSelecionada, setRodadaSelecionada] = useState(rodadaInicial);
  const [abaTabela, setAbaTabela] = useState<'2026' | '2025'>('2026');

  const dadosRevelados = rodadasReveladas[rodadaSelecionada];
  const jogosAgenda = useMemo(
    () => agenda.filter((j) => j.rodada === rodadaSelecionada),
    [agenda, rodadaSelecionada]
  );

  const tabelaExibida = abaTabela === '2026' ? classificacaoAtual : tabelaFinal2025;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Confrontos da rodada */}
      <div className="lg:col-span-7 space-y-3">
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-slate-900/85 p-3.5">
          <button
            type="button"
            disabled={rodadaSelecionada <= 1}
            onClick={() => setRodadaSelecionada((r) => Math.max(1, r - 1))}
            aria-label="Rodada anterior"
            className="rounded-xl bg-white/10 p-2 text-white hover:bg-white/20 disabled:opacity-35"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <div className="text-center">
            <div className="text-base font-black text-white">
              Rodada {rodadaSelecionada} de {APP_CONFIG.season.totalRounds}
            </div>
            <div className="text-xs font-semibold text-slate-400">
              {dadosRevelados
                ? 'Resultados revelados'
                : rodadaSelecionada === rodadaAtual
                  ? 'Sem spoiler — confirme sua escalação para revelar'
                  : 'Rodada futura — placares bloqueados'}
            </div>
          </div>

          <button
            type="button"
            disabled={rodadaSelecionada >= APP_CONFIG.season.totalRounds}
            onClick={() =>
              setRodadaSelecionada((r) => Math.min(APP_CONFIG.season.totalRounds, r + 1))
            }
            aria-label="Próxima rodada"
            className="rounded-xl bg-white/10 p-2 text-white hover:bg-white/20 disabled:opacity-35"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-2.5">
          {dadosRevelados
            ? dadosRevelados.partidas.map((p) => {
                const mand = clubesPorId.get(p.idMandante);
                const vis = clubesPorId.get(p.idVisitante);
                return (
                  <div
                    key={p.idJogo}
                    className="rounded-2xl border border-emerald-500/20 bg-slate-900/85 p-3.5 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {formatarDataBr(p.data)} {p.hora ? `• ${p.hora}` : ''}
                      </span>
                      {p.estadio && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5" />
                          {p.estadio}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                      <div className="flex items-center justify-end gap-2 min-w-0">
                        <span className="truncate text-sm font-extrabold text-white text-right">
                          {mand?.nome}
                        </span>
                        <ClubBadge clube={mand} size="sm" />
                      </div>

                      <div className="rounded-xl bg-black/50 px-3 py-1.5 text-base font-black text-amber-300 tabular-nums ring-1 ring-white/10">
                        {p.golsMandante} × {p.golsVisitante}
                      </div>

                      <div className="flex items-center gap-2 min-w-0">
                        <ClubBadge clube={vis} size="sm" />
                        <span className="truncate text-sm font-extrabold text-white">
                          {vis?.nome}
                        </span>
                      </div>
                    </div>

                    {p.gols.length > 0 && (
                      <div className="border-t border-white/5 pt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-300">
                        {p.gols.map((g, idx) => {
                          const c = clubesPorId.get(g.idClube);
                          const minStr = g.acrescimo
                            ? `${g.minuto}+${g.acrescimo}'`
                            : `${g.minuto}'`;
                          const tag =
                            g.tipoGol === 'Pênalti'
                              ? ' (P)'
                              : g.tipoGol === 'Gol contra'
                                ? ' (GC)'
                                : '';
                          return (
                            <span key={idx}>
                              ⚽ <strong>{g.nomeJogador}</strong> ({c?.sigla}) {minStr}
                              {tag}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            : jogosAgenda.map((p) => {
                const mand = clubesPorId.get(p.idMandante);
                const vis = clubesPorId.get(p.idVisitante);
                return (
                  <div
                    key={p.idJogo}
                    className="rounded-2xl border border-white/10 bg-slate-900/80 p-3.5 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {formatarDataBr(p.data)} {p.hora ? `• ${p.hora}` : ''}
                      </span>
                      {p.estadio && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5" />
                          {p.estadio}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                      <div className="flex items-center justify-end gap-2 min-w-0">
                        <span className="truncate text-sm font-extrabold text-white text-right">
                          {mand?.nome}
                        </span>
                        <ClubBadge clube={mand} size="sm" />
                      </div>

                      <div className="inline-flex items-center gap-1 rounded-xl bg-white/5 px-3 py-1.5 text-xs font-bold text-slate-400">
                        <Lock className="h-3 w-3" />
                        vs
                      </div>

                      <div className="flex items-center gap-2 min-w-0">
                        <ClubBadge clube={vis} size="sm" />
                        <span className="truncate text-sm font-extrabold text-white">
                          {vis?.nome}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
        </div>
      </div>

      {/* Classificação (sem spoiler — somente rodadas já reveladas) */}
      <div className="lg:col-span-5">
        <div className="rounded-2xl border border-white/10 bg-slate-900/85 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-black text-white flex items-center gap-1.5">
              <Trophy className="h-4 w-4 text-amber-300" />
              Classificação
            </h3>
            <div className="inline-flex rounded-lg bg-black/40 p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setAbaTabela('2026')}
                className={`rounded-md px-2.5 py-1 ${
                  abaTabela === '2026' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
                }`}
              >
                2026 (atual)
              </button>
              <button
                type="button"
                onClick={() => setAbaTabela('2025')}
                className={`rounded-md px-2.5 py-1 ${
                  abaTabela === '2025' ? 'bg-amber-400 text-slate-950' : 'text-slate-300'
                }`}
              >
                Ref. 2025 (R1–R5)
              </button>
            </div>
          </div>

          <p className="text-[11px] text-slate-400">
            {abaTabela === '2026'
              ? 'Calculada apenas com as rodadas já reveladas. Do 1º ao 10º = parte de cima; 11º ao 20º = parte de baixo.'
              : 'Tabela final de 2025 usada no bônus de técnicos nas rodadas 1 a 5 (promovidos ficam na parte de baixo).'}
          </p>

          <div className="overflow-x-auto rounded-xl border border-white/10">
            <table className="w-full text-left text-xs tabular-nums">
              <thead className="bg-white/5 text-slate-400">
                <tr>
                  <th className="px-2.5 py-2">#</th>
                  <th className="px-2 py-2">Clube</th>
                  <th className="px-2 py-2 text-center">P</th>
                  <th className="px-2 py-2 text-center">J</th>
                  <th className="px-2 py-2 text-center">V</th>
                  <th className="px-2 py-2 text-center">SG</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 bg-black/25">
                {tabelaExibida.map((linha) => {
                  const clube = clubesPorId.get(linha.idClube);
                  const bordaDivisao = linha.posicao === 10 ? 'border-b-2 border-amber-400/50' : '';
                  return (
                    <tr key={linha.idClube} className={bordaDivisao}>
                      <td className="px-2.5 py-1.5 font-bold">
                        <span
                          className={
                            linha.posicao <= 10 ? 'text-emerald-300' : 'text-slate-400'
                          }
                        >
                          {linha.posicao}º
                        </span>
                      </td>
                      <td className="px-2 py-1.5">
                        <div className="flex items-center gap-2">
                          <ClubBadge clube={clube} size="xs" />
                          <span className="font-semibold text-white truncate max-w-[130px]">
                            {linha.nomeClube}
                          </span>
                        </div>
                      </td>
                      <td className="px-2 py-1.5 text-center font-black text-white">
                        {linha.pontos}
                      </td>
                      <td className="px-2 py-1.5 text-center text-slate-300">{linha.jogos}</td>
                      <td className="px-2 py-1.5 text-center text-slate-300">{linha.vitorias}</td>
                      <td className="px-2 py-1.5 text-center text-slate-300">
                        {linha.saldoGols > 0 ? `+${linha.saldoGols}` : linha.saldoGols}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
