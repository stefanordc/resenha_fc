/**
 * Script de simulação das 38 rodadas de 2026 para calibrar a valorização
 * e validar a consistência entre o motor TypeScript e os dados reais do banco.
 *
 * Uso: npm run simular:precos
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP_CONFIG } from '../src/config/appConfig';
import {
  calcularNovoPreco,
  calcularPontosJogador,
  round2,
  type BootstrapDados,
  type DadosRodadaRevelada,
} from '../src/engine';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, '../public/data');

const bootstrap = JSON.parse(
  fs.readFileSync(path.join(dataDir, 'bootstrap.json'), 'utf-8')
) as BootstrapDados;

const rodadas: DadosRodadaRevelada[] = [];
for (let r = 1; r <= 38; r++) {
  const arq = path.join(dataDir, 'rodadas', `rodada-${String(r).padStart(2, '0')}.json`);
  rodadas.push(JSON.parse(fs.readFileSync(arq, 'utf-8')) as DadosRodadaRevelada);
}

// 1. Validação cruzada: garante 100% de igualdade entre Python (exportação) e TypeScript (motor)
let divergencias = 0;
let totalAtuacoes = 0;
for (const rod of rodadas) {
  for (const [idStr, stats] of Object.entries(rod.estatisticasJogadores)) {
    totalAtuacoes += 1;
    const calcTs = calcularPontosJogador(stats);
    const exportado = rod.pontuacoesJogadores[Number(idStr)];
    if (!exportado || Math.abs(calcTs.total - exportado.total) > 0.001) {
      divergencias += 1;
    }
  }
}

console.log('=== VALIDAÇÃO MOTOR TS × DADOS EXPORTADOS ===');
console.log(`Atuações verificadas em 2026: ${totalAtuacoes} | Divergências: ${divergencias}`);

// 2. Simulação das 38 rodadas com k configurado vs k da exportação
function simular(kTeste: number, rotulo: string) {
  const precosJog = new Map<number, number>(
    bootstrap.jogadores.map((j) => [j.id, j.precoInicial])
  );
  const precosTec = new Map<number, number>(
    bootstrap.tecnicos.map((t) => [t.id, t.precoInicial])
  );

  const precoMedio = (mapa: Map<number, number>) => {
    const vals = Array.from(mapa.values());
    return round2(vals.reduce((a, b) => a + b, 0) / vals.length);
  };

  console.log(`\n=== SIMULAÇÃO 38 RODADAS (${rotulo} | k=${kTeste}, taxa=${APP_CONFIG.pricing.valuationRate}, limite=±${APP_CONFIG.pricing.valuationCap}) ===`);
  const inicioJog = precoMedio(precosJog);
  const inicioTec = precoMedio(precosTec);
  console.log(`Rodada 00 (inicial) | Preço médio jogadores: ${inicioJog.toFixed(2)} | técnicos: ${inicioTec.toFixed(2)}`);

  const marcos = new Set([1, 5, 10, 15, 19, 25, 30, 35, 38]);
  let minGlobal = Infinity;
  let maxGlobal = -Infinity;

  for (const rod of rodadas) {
    for (const [id, precoAtual] of precosJog.entries()) {
      const res = rod.pontuacoesJogadores[id];
      const val = calcularNovoPreco(precoAtual, res?.total ?? 0, Boolean(res?.jogou), {
        k: kTeste,
      });
      precosJog.set(id, val.novoPreco);
      if (val.novoPreco < minGlobal) minGlobal = val.novoPreco;
      if (val.novoPreco > maxGlobal) maxGlobal = val.novoPreco;
    }

    for (const [id, precoAtual] of precosTec.entries()) {
      const res = rod.pontuacoesTecnicos[id];
      const val = calcularNovoPreco(precoAtual, res?.total ?? 0, Boolean(res), {
        k: kTeste,
      });
      precosTec.set(id, val.novoPreco);
    }

    if (marcos.has(rod.rodada)) {
      const mediaJ = precoMedio(precosJog);
      const mediaT = precoMedio(precosTec);
      const mediaAtivos = (() => {
        const idsAtivos = Object.keys(rod.pontuacoesJogadores).map(Number);
        const s = idsAtivos.reduce((acc, id) => acc + (precosJog.get(id) ?? 0), 0);
        return idsAtivos.length ? round2(s / idsAtivos.length) : 0;
      })();
      console.log(
        `Rodada ${String(rod.rodada).padStart(2, '0')}           | Média geral: ${mediaJ.toFixed(2)} | Média quem jogou: ${mediaAtivos.toFixed(2)} | Técnicos: ${mediaT.toFixed(2)}`
      );
    }
  }

  const fimJog = precoMedio(precosJog);
  const fimTec = precoMedio(precosTec);
  const variacaoPct = round2(((fimJog - inicioJog) / inicioJog) * 100);
  console.log(
    `Resumo: início ${inicioJog.toFixed(2)} -> fim ${fimJog.toFixed(2)} (${variacaoPct >= 0 ? '+' : ''}${variacaoPct}%) | Faixa final min/max: ${minGlobal.toFixed(2)} / ${maxGlobal.toFixed(2)} | Técnicos fim: ${fimTec.toFixed(2)}`
  );

  // Top 5 mais caros ao fim da rodada 38
  const top5 = Array.from(precosJog.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([id, pr]) => {
      const j = bootstrap.jogadores.find((x) => x.id === id)!;
      return `${j.nome} (${j.posicao}): ${j.precoInicial.toFixed(2)} -> ${pr.toFixed(2)}`;
    });
  console.log('Top 5 mais caros na R38:', top5.join(' | '));
}

simular(bootstrap.calibracao.kValorizacao, 'k calibrado (2025 ponderado)');
const kSimples = round2(
  (bootstrap.calibracao.mediaPontos2025 /
    ((bootstrap.calibracao as unknown as { precoMedioSimples2025?: number })
      .precoMedioSimples2025 ?? bootstrap.calibracao.precoMedioInicial2025)) *
    100
) / 100;
if (Math.abs(kSimples - bootstrap.calibracao.kValorizacao) > 0.01) {
  simular(kSimples, 'k alternativo (2025 simples)');
}

// 3. Exemplos reais para conferência do usuário
console.log('\n=== EXEMPLOS REAIS: TOP 8 PREÇOS INICIAIS DE 2026 (base pré-2026) ===');
const clubesMap = new Map(bootstrap.clubes.map((c) => [c.id, c.nome]));
for (const pos of ['GOL', 'DEF', 'MEI', 'ATA'] as const) {
  const topPos = bootstrap.jogadores
    .filter((j) => j.posicao === pos)
    .sort((a, b) => b.precoInicial - a.precoInicial)
    .slice(0, 3);
  console.log(`  [${pos}]`);
  for (const j of topPos) {
    console.log(
      `    ${j.nome} (${clubesMap.get(j.idClubeInicial)}) | Preço: ${j.precoInicial.toFixed(2)} | Base: ${j.origemPreco.origem} (${j.origemPreco.jogos}j, média ${j.origemPreco.mediaBruta}, ajustada ${j.origemPreco.notaAjustada}, p=${j.origemPreco.percentil})`
    );
  }
}

console.log('\n=== EXEMPLOS REAIS: JOGADORES VINDOS DA SÉRIE B 2025 E SEM HISTÓRICO ===');
const exB = bootstrap.jogadores
  .filter((j) => j.origemPreco.origem === 'serie_b_2025')
  .sort((a, b) => b.precoInicial - a.precoInicial)
  .slice(0, 4);
for (const j of exB) {
  console.log(
    `  [Série B 2025] ${j.nome} (${j.posicao}, ${clubesMap.get(j.idClubeInicial)}) | Preço: ${j.precoInicial.toFixed(2)} | ${j.origemPreco.jogos}j, média B ${j.origemPreco.mediaBruta}, ajustada ${j.origemPreco.notaAjustada}, p=${j.origemPreco.percentil}`
  );
}
const exSem = bootstrap.jogadores
  .filter((j) => j.origemPreco.origem === 'sem_historico')
  .slice(0, 2);
for (const j of exSem) {
  console.log(
    `  [Sem histórico] ${j.nome} (${j.posicao}, ${clubesMap.get(j.idClubeInicial)}) | Preço: ${j.precoInicial.toFixed(2)} | p=${j.origemPreco.percentil}`
  );
}

console.log('\n=== EXEMPLOS REAIS: TOP 5 TÉCNICOS PREÇO INICIAL 2026 ===');
for (const t of [...bootstrap.tecnicos].sort((a, b) => b.precoInicial - a.precoInicial).slice(0, 5)) {
  console.log(
    `  ${t.nome} (${clubesMap.get(t.idClubeInicial)}) | Preço: ${t.precoInicial.toFixed(2)} | Base: ${t.origemPreco.origem} (${t.origemPreco.jogos}j, média ${t.origemPreco.mediaBruta}, p=${t.origemPreco.percentil})`
  );
}

console.log('\n=== EXEMPLOS REAIS: RODADA 1 DE 2026 (DESTAQUES DE PONTUAÇÃO) ===');
const r1 = rodadas[0]!;
const jogMap = new Map(bootstrap.jogadores.map((j) => [j.id, j]));
const destaquesR1 = Object.entries(r1.pontuacoesJogadores)
  .sort((a, b) => b[1].total - a[1].total)
  .slice(0, 5);
for (const [idStr, res] of destaquesR1) {
  const j = jogMap.get(Number(idStr))!;
  const resumoItens = res.itens
    .map((i) => `${i.rotulo} x${i.quantidade} (${i.pontosTotal >= 0 ? '+' : ''}${i.pontosTotal})`)
    .join(', ');
  console.log(`  ${j.nome} (${j.posicao}, ${clubesMap.get(j.idClubeInicial)}): ${res.total.toFixed(2)} pts -> ${resumoItens}`);
}

const tecMap = new Map(bootstrap.tecnicos.map((t) => [t.id, t]));
console.log('\n=== EXEMPLOS REAIS: TÉCNICOS NA RODADA 1 DE 2026 ===');
const tecsR1 = Object.entries(r1.pontuacoesTecnicos)
  .sort((a, b) => b[1].total - a[1].total)
  .slice(0, 4);
for (const [idStr, res] of tecsR1) {
  const t = tecMap.get(Number(idStr))!;
  console.log(
    `  ${t.nome} (${clubesMap.get(res.idClube)}): ${res.total.toFixed(2)} pts (média titulares ${res.mediaTitulares} + bônus ${res.bonus >= 0 ? '+' : ''}${res.bonus} [${res.parteClube} x ${res.parteAdversario}, ${res.resultado}])`
  );
}
