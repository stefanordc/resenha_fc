import { useRef, useState } from 'react';
import { Award, Download, RotateCcw, TrendingUp, Upload } from 'lucide-react';
import { APP_CONFIG, formatCurrency } from '../config/appConfig';
import type { HistoricoRodadaSalvo } from '../state/gameStore';
import { VariacaoBadge } from './BrandMark';

interface HistoryTabProps {
  historico: HistoricoRodadaSalvo[];
  patrimonioAtual: number;
  onVerRodada: (rodada: number) => void;
  onExportar: () => void;
  onImportar: (conteudo: string) => { ok: boolean; erro?: string };
  onReiniciar: () => void;
}

export function HistoryTab({
  historico,
  patrimonioAtual,
  onVerRodada,
  onExportar,
  onImportar,
  onReiniciar,
}: HistoryTabProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [confirmandoReset, setConfirmandoReset] = useState(false);

  const totalPontos = historico.reduce((acc, h) => acc + h.pontosTotal, 0);
  const mediaPontos = historico.length > 0 ? totalPontos / historico.length : 0;
  const melhorRodada =
    historico.length > 0
      ? historico.reduce((best, h) => (h.pontosTotal > best.pontosTotal ? h : best), historico[0]!)
      : null;

  const maxPts = Math.max(40, ...historico.map((h) => Math.abs(h.pontosTotal)));
  const maxPat = Math.max(120, ...historico.map((h) => h.patrimonioDepois));
  const minPat = Math.min(80, ...historico.map((h) => h.patrimonioDepois));

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = onImportar(String(reader.result ?? ''));
      setMensagem(res.ok ? 'Progresso importado com sucesso!' : (res.erro ?? 'Erro ao importar.'));
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-5">
      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
        <div className="rounded-2xl border border-white/10 bg-slate-900/85 p-4">
          <div className="text-xs text-slate-400">Pontos acumulados</div>
          <div className="mt-1 text-2xl font-black text-white">
            {totalPontos.toFixed(2).replace('.', ',')}
          </div>
          <div className="text-[11px] text-emerald-300">{historico.length} rodadas jogadas</div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-slate-900/85 p-4">
          <div className="text-xs text-slate-400">Média por rodada</div>
          <div className="mt-1 text-2xl font-black text-emerald-300">
            {mediaPontos.toFixed(2).replace('.', ',')}
          </div>
          <div className="text-[11px] text-slate-400">pts/rodada</div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-slate-900/85 p-4">
          <div className="text-xs text-slate-400 flex items-center gap-1">
            <Award className="h-3.5 w-3.5 text-amber-300" />
            Melhor rodada
          </div>
          <div className="mt-1 text-2xl font-black text-amber-300">
            {melhorRodada ? melhorRodada.pontosTotal.toFixed(2).replace('.', ',') : '—'}
          </div>
          <div className="text-[11px] text-slate-400">
            {melhorRodada ? `Rodada ${melhorRodada.rodada}` : 'Nenhuma ainda'}
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-slate-900/85 p-4">
          <div className="text-xs text-slate-400 flex items-center gap-1">
            <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
            Patrimônio atual
          </div>
          <div className="mt-1 text-2xl font-black text-white">
            {formatCurrency(patrimonioAtual, true)}
          </div>
          <div className="mt-1">
            <VariacaoBadge valor={patrimonioAtual - APP_CONFIG.season.initialBudget} />
          </div>
        </div>
      </div>

      {/* Gráficos simples */}
      {historico.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-white/10 bg-slate-900/85 p-4 space-y-2">
            <h3 className="text-sm font-black text-white">Pontos por rodada</h3>
            <div className="overflow-x-auto pb-1">
              <div className="flex items-end gap-2 min-h-[130px] pt-4">
                {historico.map((h) => {
                  const pct = Math.max(10, Math.round((Math.abs(h.pontosTotal) / maxPts) * 85));
                  return (
                    <button
                      key={h.rodada}
                      type="button"
                      onClick={() => onVerRodada(h.rodada)}
                      className="flex flex-col items-center gap-1 min-w-[32px] group"
                      title={`Rodada ${h.rodada}: ${h.pontosTotal.toFixed(2)} pts`}
                    >
                      <span className="text-[10px] font-bold text-emerald-300 tabular-nums">
                        {h.pontosTotal.toFixed(0)}
                      </span>
                      <div className="flex h-20 w-5 items-end">
                        <div
                          style={{ height: `${pct}%` }}
                          className="w-full rounded-t bg-emerald-500 group-hover:bg-amber-400 transition-colors"
                        />
                      </div>
                      <span className="text-[10px] text-slate-400">R{h.rodada}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-slate-900/85 p-4 space-y-2">
            <h3 className="text-sm font-black text-white">
              Evolução do patrimônio ({APP_CONFIG.currency.plural})
            </h3>
            <svg viewBox="0 0 360 120" className="w-full h-32">
              <line x1="0" y1="100" x2="360" y2="100" stroke="rgba(255,255,255,0.1)" />
              <polyline
                fill="none"
                stroke="#FACC15"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={[
                  { r: 0, v: APP_CONFIG.season.initialBudget },
                  ...historico.map((h) => ({ r: h.rodada, v: h.patrimonioDepois })),
                ]
                  .map((pt, idx, arr) => {
                    const x = arr.length <= 1 ? 10 : 12 + (idx / (arr.length - 1)) * 336;
                    const range = Math.max(1, maxPat - minPat);
                    const y = 104 - ((pt.v - minPat) / range) * 86;
                    return `${x.toFixed(1)},${y.toFixed(1)}`;
                  })
                  .join(' ')}
              />
            </svg>
          </div>
        </div>
      )}

      {/* Tabela de rodadas jogadas */}
      <div className="rounded-2xl border border-white/10 bg-slate-900/85 p-4 space-y-3">
        <h3 className="text-sm font-black text-white">Rodadas concluídas</h3>
        {historico.length === 0 ? (
          <p className="text-xs text-slate-400">
            Você ainda não concluiu nenhuma rodada. Monte seu time na Rodada 1 e clique em Confirmar escalação!
          </p>
        ) : (
          <div className="space-y-2">
            {[...historico].reverse().map((h) => (
              <button
                key={h.rodada}
                type="button"
                onClick={() => onVerRodada(h.rodada)}
                className="w-full flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/5 bg-black/30 px-3.5 py-2.5 text-left hover:border-emerald-400/40 transition-colors tabular-nums"
              >
                <div>
                  <div className="text-sm font-extrabold text-white">Rodada {h.rodada}</div>
                  <div className="text-[11px] text-slate-400">
                    Formação {h.escalacao.formacao} • {h.substituicoes.length} substituição(ões) do banco
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <div className="text-xs font-bold text-amber-300">
                      {formatCurrency(h.patrimonioDepois, true)}
                    </div>
                    <VariacaoBadge valor={h.variacaoPatrimonio} />
                  </div>
                  <div className="rounded-xl bg-emerald-500/20 px-3 py-1.5 text-sm font-black text-emerald-300">
                    {h.pontosTotal.toFixed(2).replace('.', ',')} pts
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Backup local: Exportar, Importar e Reiniciar */}
      <div className="rounded-2xl border border-white/10 bg-slate-900/85 p-4 space-y-3">
        <div>
          <h3 className="text-sm font-black text-white">Salvar e gerenciar temporada</h3>
          <p className="text-xs text-slate-400">
            Seu progresso fica salvo automaticamente neste navegador. Você pode exportar um arquivo de backup, importar em outro dispositivo ou reiniciar a temporada 2026 do zero.
          </p>
        </div>

        {mensagem && (
          <div className="rounded-xl bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 ring-1 ring-emerald-400/30">
            {mensagem}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onExportar}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/20 px-4 py-2.5 text-xs font-bold text-emerald-200 ring-1 ring-emerald-400/35 hover:bg-emerald-500/30"
          >
            <Download className="h-4 w-4" />
            Exportar progresso
          </button>

          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/15"
          >
            <Upload className="h-4 w-4" />
            Importar progresso
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFile}
            className="hidden"
          />

          {!confirmandoReset ? (
            <button
              type="button"
              onClick={() => setConfirmandoReset(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500/15 px-4 py-2.5 text-xs font-bold text-rose-200 ring-1 ring-rose-400/30 hover:bg-rose-500/25"
            >
              <RotateCcw className="h-4 w-4" />
              Reiniciar temporada
            </button>
          ) : (
            <div className="flex items-center gap-2 rounded-xl bg-rose-950/70 px-3 py-1.5 ring-1 ring-rose-500/50">
              <span className="text-xs font-bold text-rose-200">Apagar tudo e voltar à Rodada 1?</span>
              <button
                type="button"
                onClick={() => {
                  setConfirmandoReset(false);
                  onReiniciar();
                  setMensagem(
                    `Temporada reiniciada na Rodada 1 com ${formatCurrency(APP_CONFIG.season.initialBudget)}.`
                  );
                }}
                className="rounded-lg bg-rose-500 px-2.5 py-1 text-xs font-black text-white"
              >
                Sim, reiniciar
              </button>
              <button
                type="button"
                onClick={() => setConfirmandoReset(false)}
                className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-bold text-slate-200"
              >
                Cancelar
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
