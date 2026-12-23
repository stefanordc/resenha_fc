import { BookOpen, Info } from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';

interface RulesTabProps {
  fatorSerieB: number;
  kValorizacao: number;
}

export function RulesTab({ fatorSerieB, kValorizacao }: RulesTabProps) {
  const S = APP_CONFIG.scoring;
  const P = APP_CONFIG.pricing;

  const tabelaPontos: Array<[string, string, string]> = [
    ['Gol', 'Todos', `+${S.gol}`],
    ['Assistência', 'Todos', `+${S.assistencia}`],
    ['Finalização na trave', 'Todos', `+${S.finalizacaoTrave}`],
    ['Finalização no gol que não entrou', 'Todos', `+${S.finalizacaoNoGol}`],
    ['Finalização para fora', 'Todos', `+${S.finalizacaoFora}`],
    ['Desarme', 'Todos', `+${S.desarme}`],
    ['Sem sofrer gol (11+ minutos em campo)', 'GOL, DEF', `+${S.semSofrerGol11Mais}`],
    ['Sem sofrer gol (1 a 10 minutos em campo)', 'GOL, DEF', `+${S.semSofrerGol1a10}`],
    ['Defesa simples', 'GOL', `+${S.defesaSimples}`],
    ['Defesa difícil', 'GOL', `+${S.defesaDificil}`],
    ['Pênalti defendido (total)', 'GOL', `+${S.penaltiDefendidoTotal}`],
    ['Gol sofrido', 'GOL', `${S.golSofridoGoleiro}`],
    ['Pênalti perdido', 'Todos', `${S.penaltiPerdido}`],
    ['Gol contra', 'Todos', `${S.golContra}`],
    ['Cartão amarelo*', 'Todos', `${S.cartaoAmarelo}`],
    ['Cartão vermelho* (substitui amarelo)', 'Todos', `${S.cartaoVermelho}`],
  ];

  return (
    <div className="space-y-4 max-w-4xl mx-auto">
      <div className="rounded-2xl border border-emerald-500/25 bg-slate-900/85 p-5 space-y-2">
        <h2 className="text-lg font-black text-white flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-emerald-400" />
          Como funciona o {APP_CONFIG.name}
        </h2>
        <p className="text-sm text-slate-300 leading-relaxed">
          Você disputa o <strong>Campeonato Brasileiro Série A 2026</strong> rodada a rodada, da Rodada 1 até a 38, sem nenhum spoiler. Antes de confirmar sua escalação, nenhum placar ou estatística da rodada atual ou das futuras é carregado.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-4 space-y-2 text-sm text-slate-300">
          <h3 className="text-base font-black text-amber-300">1. Escalação e Reservas</h3>
          <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm">
            <li>
              Você começa com <strong>{APP_CONFIG.season.initialBudget} {APP_CONFIG.currency.plural}</strong>.
            </li>
            <li>
              Escale <strong>11 titulares + 1 técnico</strong> em uma das 7 formações (3-4-3, 3-5-2, 4-3-3, 4-4-2, 4-5-1, 5-3-2, 5-4-1).
            </li>
            <li>
              Máximo de <strong>{APP_CONFIG.season.maxPerClub} nomes do mesmo clube</strong> somando titulares e técnico. Não há capitão.
            </li>
            <li>
              <strong>Reservas (opcionais):</strong> até 1 por posição, não gastam orçamento, mas não podem custar mais que o titular mais barato da mesma posição.
            </li>
            <li>
              O reserva só entra se um titular da mesma posição não jogar (cobre no máximo 1 ausência). Titular ausente sem cobertura faz zero.
            </li>
          </ul>
        </div>

        <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-4 space-y-2 text-sm text-slate-300">
          <h3 className="text-base font-black text-emerald-300">2. Preço inicial e Valorização</h3>
          <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm">
            <li>
              <strong>Preço inicial:</strong> calculado apenas com temporadas anteriores a 2026, ajustando poucos jogos e convertendo a Série B pelo fator histórico <strong>{fatorSerieB.toFixed(4).replace('.', ',')}</strong>. Fórmula: <code>3 + 17 × p²</code>. Sem histórico: <strong>5,08 {APP_CONFIG.currency.plural}</strong>.
            </li>
            <li>
              <strong>Meta para valorizar:</strong> <code>{kValorizacao.toFixed(4).replace('.', ',')} × preço atual</code>.
            </li>
            <li>
              <strong>Variação:</strong> <code>{String(P.valuationRate).replace('.', ',')} × (pontos − meta)</code>, limitada entre <strong>+{String(P.valuationCap).replace('.', ',')}</strong> e <strong>−{String(P.valuationCap).replace('.', ',')}</strong>.
            </li>
            <li>
              O preço nunca fica abaixo de <strong>{P.minPrice} {APP_CONFIG.currency.singular}</strong>. Quem não joga mantém o preço.
            </li>
            <li>
              <strong>Patrimônio:</strong> dinheiro em caixa + preço atual dos titulares e do técnico.
            </li>
          </ul>
        </div>
      </div>

      {/* Tabela de Pontuação */}
      <div className="rounded-2xl border border-white/10 bg-slate-900/85 p-4 space-y-3">
        <h3 className="text-base font-black text-white">3. Tabela de pontuação</h3>
        <p className="text-xs text-slate-400">
          Nunca contamos o mesmo lance duas vezes: gol não soma finalização; bola na trave não soma finalização para fora; defesa difícil substitui defesa simples; pênalti defendido vale 10 no total; cartão vermelho substitui o amarelo.
        </p>
        <div className="overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-white/5 text-slate-400">
              <tr>
                <th className="px-3 py-2">Estatística</th>
                <th className="px-3 py-2">Vale para</th>
                <th className="px-3 py-2 text-right">Pontos</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 bg-black/25 tabular-nums">
              {tabelaPontos.map(([stat, quem, pts]) => (
                <tr key={stat}>
                  <td className="px-3 py-2 font-semibold text-white">{stat}</td>
                  <td className="px-3 py-2 text-slate-300">{quem}</td>
                  <td
                    className={`px-3 py-2 text-right font-black ${
                      pts.startsWith('+') ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {pts}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Técnico */}
      <div className="rounded-2xl border border-white/10 bg-slate-900/85 p-4 space-y-3">
        <h3 className="text-base font-black text-purple-300">4. Pontuação do técnico</h3>
        <p className="text-xs sm:text-sm text-slate-300">
          Pontos = <strong>média dos titulares do clube na partida + bônus</strong>. Parte de cima é do 1º ao 10º; parte de baixo é do 11º ao 20º. Nas rodadas 1 a 5 vale a tabela final de 2025 (com os 4 promovidos na parte de baixo).
        </p>
        <div className="overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full text-left text-xs sm:text-sm tabular-nums">
            <thead className="bg-white/5 text-slate-400">
              <tr>
                <th className="px-3 py-2">Confronto</th>
                <th className="px-3 py-2 text-center">Vitória</th>
                <th className="px-3 py-2 text-center">Empate</th>
                <th className="px-3 py-2 text-center">Derrota</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 bg-black/25">
              <tr>
                <td className="px-3 py-2 font-semibold text-white">Time de cima × Time de baixo</td>
                <td className="px-3 py-2 text-center font-bold text-emerald-300">+2</td>
                <td className="px-3 py-2 text-center text-slate-300">0</td>
                <td className="px-3 py-2 text-center font-bold text-rose-300">−2</td>
              </tr>
              <tr>
                <td className="px-3 py-2 font-semibold text-white">Time de baixo × Time de cima</td>
                <td className="px-3 py-2 text-center font-bold text-emerald-300">+3</td>
                <td className="px-3 py-2 text-center font-bold text-emerald-300">+1</td>
                <td className="px-3 py-2 text-center font-bold text-rose-300">−1</td>
              </tr>
              <tr>
                <td className="px-3 py-2 font-semibold text-white">Cima × Cima ou Baixo × Baixo</td>
                <td className="px-3 py-2 text-center font-bold text-emerald-300">+1</td>
                <td className="px-3 py-2 text-center text-slate-300">0</td>
                <td className="px-3 py-2 text-center font-bold text-rose-300">−1</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Nota transparente sobre dados do banco */}
      <div className="rounded-2xl border border-amber-400/25 bg-amber-500/10 p-4 text-xs text-amber-100/90 space-y-1.5">
        <div className="font-black text-amber-300 flex items-center gap-1.5">
          <Info className="h-4 w-4" />
          Notas sobre os dados reais desta temporada
        </div>
        <p>
          • <strong>Defensores (DEF):</strong> o banco de dados agrupa laterais e zagueiros como Defensor, por isso as 7 formações unem LAT + ZAG em DEF.
        </p>
        <p>
          • <strong>*Cartões individuais:</strong> o banco registra apenas cartões totais por clube (não por jogador), portanto amarelos e vermelhos não descontam pontos nesta versão.
        </p>
        <p>
          • <strong>Sem sofrer gol:</strong> calculado exatamente pelos gols sofridos enquanto o jogador esteve em campo.
        </p>
      </div>
    </div>
  );
}
