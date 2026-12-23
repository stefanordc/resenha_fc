import { APP_CONFIG } from '../config/appConfig';
import { round2, round4 } from './scoring';
import type { HistoricoBasePreco, ResultadoValorizacao } from './types';

export interface CandidatoPreco {
  id: number;
  grupo: string; // Posicao para jogadores, ou 'TEC' para técnicos
  origem: HistoricoBasePreco['origem'];
  temporadaUsada: number | null;
  jogos: number;
  somaPontosBruta: number;
}

export interface ResultadoPrecoInicial {
  id: number;
  precoInicial: number;
  origemPreco: HistoricoBasePreco;
}

/**
 * Fator = média na Série A ÷ média na Série B dos jogadores que jogaram a B
 * em um ano e a A no ano seguinte.
 */
export function calcularFatorSerieB(
  paresBparaA: Array<{ mediaB: number; mediaA: number }>
): number {
  const validos = paresBparaA.filter(
    (p) => Number.isFinite(p.mediaB) && Number.isFinite(p.mediaA) && p.mediaB > 0
  );
  if (validos.length === 0) return 1;
  const mediaA = validos.reduce((acc, p) => acc + p.mediaA, 0) / validos.length;
  const mediaB = validos.reduce((acc, p) => acc + p.mediaB, 0) / validos.length;
  if (mediaB <= 0) return 1;
  return round4(mediaA / mediaB);
}

/**
 * Calcula preço inicial estritamente com dados anteriores a 2026:
 * 1. Média de pontos por jogo na temporada de referência (multiplicada por fatorSerieB se Série B).
 * 2. Ajuste para poucos jogos: (somaAjustada + 5 * média do grupo) / (jogos + 5).
 * 3. Nota p (0 a 1) dentro do grupo: fração de jogadores com histórico que ele supera.
 *    Sem histórico: p = 0,35 (preço = 5,08).
 * 4. Preço = 3 + 17 * p².
 */
export function calcularPrecosIniciais(
  candidatos: CandidatoPreco[],
  mediaReferenciaPorGrupo: Record<string, number>,
  fatorSerieB: number
): Map<number, ResultadoPrecoInicial> {
  const P = APP_CONFIG.pricing;
  const porGrupo = new Map<string, CandidatoPreco[]>();

  for (const c of candidatos) {
    const arr = porGrupo.get(c.grupo) ?? [];
    arr.push(c);
    porGrupo.set(c.grupo, arr);
  }

  const resultados = new Map<number, ResultadoPrecoInicial>();

  for (const [grupo, lista] of porGrupo.entries()) {
    const mediaGrupo = mediaReferenciaPorGrupo[grupo] ?? 0;

    // Passo 1 e 2: calcula nota ajustada para quem tem histórico
    const comHistorico: Array<{
      candidato: CandidatoPreco;
      mediaBruta: number;
      notaAjustada: number;
    }> = [];

    for (const c of lista) {
      if (c.origem === 'sem_historico' || c.jogos <= 0) {
        const p = P.noHistoryPercentile;
        const preco = round2(P.minInitialPrice + P.initialPriceSpread * p * p);
        resultados.set(c.id, {
          id: c.id,
          precoInicial: preco,
          origemPreco: {
            origem: 'sem_historico',
            temporadaUsada: null,
            jogos: 0,
            somaPontosBruta: 0,
            mediaBruta: null,
            notaAjustada: null,
            percentil: p,
          },
        });
        continue;
      }

      const mediaBruta = c.somaPontosBruta / c.jogos;
      const usaFatorB = c.origem === 'serie_b_2025' || c.origem === 'anterior_b';
      const mediaConvertida = usaFatorB ? mediaBruta * fatorSerieB : mediaBruta;
      const somaConvertida = mediaConvertida * c.jogos;
      const notaAjustada =
        (somaConvertida + P.shrinkageGames * mediaGrupo) /
        (c.jogos + P.shrinkageGames);

      comHistorico.push({
        candidato: c,
        mediaBruta: round2(mediaBruta),
        notaAjustada: round4(notaAjustada),
      });
    }

    // Passo 3 e 4: fração de jogadores do mesmo grupo que ele supera -> 3 + 17 * p²
    const totalComHistorico = comHistorico.length;
    const denominador = Math.max(1, totalComHistorico - 1);

    for (const item of comHistorico) {
      const superados = comHistorico.filter(
        (outro) => outro.notaAjustada < item.notaAjustada
      ).length;
      const p = totalComHistorico <= 1 ? 0.5 : round4(superados / denominador);
      const preco = round2(P.minInitialPrice + P.initialPriceSpread * p * p);

      resultados.set(item.candidato.id, {
        id: item.candidato.id,
        precoInicial: preco,
        origemPreco: {
          origem: item.candidato.origem,
          temporadaUsada: item.candidato.temporadaUsada,
          jogos: item.candidato.jogos,
          somaPontosBruta: round2(item.candidato.somaPontosBruta),
          mediaBruta: item.mediaBruta,
          notaAjustada: round2(item.notaAjustada),
          percentil: p,
        },
      });
    }
  }

  return resultados;
}

export function calcularKCalibrado(
  mediaPontosPorJogo2025: number,
  precoMedio2025: number
): number {
  if (precoMedio2025 <= 0) return APP_CONFIG.pricing.valuationK;
  return round4(mediaPontosPorJogo2025 / precoMedio2025);
}

export function calcularMetaValorizacao(
  precoAtual: number,
  k: number = APP_CONFIG.pricing.valuationK
): number {
  return round2(k * precoAtual);
}

export function calcularNovoPreco(
  precoAtual: number,
  pontos: number,
  jogou: boolean,
  params?: { k?: number; rate?: number; cap?: number; minPrice?: number }
): ResultadoValorizacao {
  const k = params?.k ?? APP_CONFIG.pricing.valuationK;
  const rate = params?.rate ?? APP_CONFIG.pricing.valuationRate;
  const cap = params?.cap ?? APP_CONFIG.pricing.valuationCap;
  const minPrice = params?.minPrice ?? APP_CONFIG.pricing.minPrice;

  const meta = calcularMetaValorizacao(precoAtual, k);

  if (!jogou) {
    return {
      precoAnterior: round2(precoAtual),
      meta,
      variacao: 0,
      novoPreco: round2(precoAtual),
    };
  }

  const variacaoBruta = rate * (pontos - meta);
  const variacaoLimitada = Math.max(-cap, Math.min(cap, variacaoBruta));
  const novoPrecoBruto = Math.max(minPrice, round2(precoAtual + variacaoLimitada));
  const variacaoEfetiva = round2(novoPrecoBruto - precoAtual);

  return {
    precoAnterior: round2(precoAtual),
    meta,
    variacao: variacaoEfetiva,
    novoPreco: novoPrecoBruto,
  };
}
