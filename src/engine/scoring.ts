import { APP_CONFIG } from '../config/appConfig';
import type {
  ClassificacaoLinha,
  Clube,
  EstatisticaPartidaJogador,
  ItemPontuacao,
  MetadeTabela,
  PartidaResultado,
  ResultadoPartida,
  ResultadoPontosJogador,
  ResultadoPontosTecnico,
} from './types';

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function round4(value: number): number {
  return Math.round((value + Number.EPSILON) * 10000) / 10000;
}

/**
 * Calcula a pontuação detalhada de um jogador em uma partida.
 * Regras de não duplicação garantidas:
 * - Gol não soma finalização (entrada já deve vir sem gols nas finalizações).
 * - Trave não soma finalização para fora.
 * - Pênalti defendido vale 10 no total (descontado de defesasTotais).
 * - Defesa difícil substitui defesa simples (descontada das defesas restantes).
 * - Cartão vermelho substitui cartão amarelo (inclusive segundo amarelo).
 */
export function calcularPontosJogador(
  stats: EstatisticaPartidaJogador
): ResultadoPontosJogador {
  const S = APP_CONFIG.scoring;
  const itens: ItemPontuacao[] = [];
  const jogou = stats.minutosJogados > 0;

  if (!jogou) {
    return { total: 0, itens: [], jogou: false };
  }

  const add = (chave: string, rotulo: string, quantidade: number, pontosUnitarios: number) => {
    if (quantidade <= 0) return;
    const pontosTotal = round2(quantidade * pontosUnitarios);
    itens.push({ chave, rotulo, quantidade, pontosUnitarios, pontosTotal });
  };

  add('gol', 'Gol', stats.gols, S.gol);
  add('assistencia', 'Assistência', stats.assistencias, S.assistencia);
  add('trave', 'Finalização na trave', stats.finalizacoesTrave, S.finalizacaoTrave);
  add(
    'finalizacao_gol',
    'Finalização no gol (defendida)',
    stats.finalizacoesNoGolNaoEntrou,
    S.finalizacaoNoGol
  );
  add('finalizacao_fora', 'Finalização para fora', stats.finalizacoesFora, S.finalizacaoFora);
  add('desarme', 'Desarme', stats.desarmes, S.desarme);

  // Sem sofrer gol: válido apenas para GOL e DEF, considerando só o tempo em campo
  if ((stats.posicao === 'GOL' || stats.posicao === 'DEF') && stats.golsSofridos === 0) {
    if (stats.minutosJogados >= 11) {
      add('sem_sofrer_gol', 'Sem sofrer gol (11+ min)', 1, S.semSofrerGol11Mais);
    } else if (stats.minutosJogados >= 1) {
      add('sem_sofrer_gol_curto', 'Sem sofrer gol (1 a 10 min)', 1, S.semSofrerGol1a10);
    }
  }

  // Estatísticas exclusivas de goleiro
  if (stats.posicao === 'GOL') {
    const penaltisDefendidos = Math.max(0, stats.penaltisDefendidos);
    const defesasNaoPenalti = Math.max(0, stats.defesasTotais - penaltisDefendidos);
    const defesasDificeis = Math.min(defesasNaoPenalti, Math.max(0, stats.defesasDificeis));
    const defesasSimples = Math.max(0, defesasNaoPenalti - defesasDificeis);

    add('penalti_defendido', 'Pênalti defendido', penaltisDefendidos, S.penaltiDefendidoTotal);
    add('defesa_dificil', 'Defesa difícil', defesasDificeis, S.defesaDificil);
    add('defesa_simples', 'Defesa simples', defesasSimples, S.defesaSimples);
    add('gol_sofrido', 'Gol sofrido', stats.golsSofridos, S.golSofridoGoleiro);
  }

  add('penalti_perdido', 'Pênalti perdido', stats.penaltisPerdidos, S.penaltiPerdido);
  add('gol_contra', 'Gol contra', stats.golsContra, S.golContra);

  // Cartão vermelho substitui o amarelo, inclusive em caso de segundo amarelo
  if (stats.cartoesVermelhos > 0) {
    add('cartao_vermelho', 'Cartão vermelho', 1, S.cartaoVermelho);
  } else if (stats.cartoesAmarelos > 0) {
    add('cartao_amarelo', 'Cartão amarelo', stats.cartoesAmarelos, S.cartaoAmarelo);
  }

  const total = round2(itens.reduce((acc, item) => acc + item.pontosTotal, 0));
  return { total, itens, jogou: true };
}

export function calcularBonusTecnico(
  parteClube: MetadeTabela,
  parteAdversario: MetadeTabela,
  resultado: ResultadoPartida
): number {
  if (parteClube === 'cima' && parteAdversario === 'baixo') {
    if (resultado === 'V') return 2;
    if (resultado === 'E') return 0;
    return -2;
  }
  if (parteClube === 'baixo' && parteAdversario === 'cima') {
    if (resultado === 'V') return 3;
    if (resultado === 'E') return 1;
    return -1;
  }
  // Cima x Cima ou Baixo x Baixo
  if (resultado === 'V') return 1;
  if (resultado === 'E') return 0;
  return -1;
}

export function calcularPontosTecnico(
  pontosTitulares: number[],
  parteClube: MetadeTabela,
  parteAdversario: MetadeTabela,
  resultado: ResultadoPartida
): ResultadoPontosTecnico {
  const mediaTitulares =
    pontosTitulares.length > 0
      ? round2(pontosTitulares.reduce((acc, p) => acc + p, 0) / pontosTitulares.length)
      : 0;
  const bonus = calcularBonusTecnico(parteClube, parteAdversario, resultado);
  const total = round2(mediaTitulares + bonus);
  return {
    mediaTitulares,
    bonus,
    total,
    parteClube,
    parteAdversario,
    resultado,
  };
}

export function calcularClassificacao(
  clubes: Pick<Clube, 'id' | 'nome'>[],
  partidasReveladas: Pick<
    PartidaResultado,
    'idMandante' | 'idVisitante' | 'golsMandante' | 'golsVisitante'
  >[]
): ClassificacaoLinha[] {
  const mapa = new Map<number, ClassificacaoLinha>();
  for (const c of clubes) {
    mapa.set(c.id, {
      posicao: 0,
      idClube: c.id,
      nomeClube: c.nome,
      pontos: 0,
      jogos: 0,
      vitorias: 0,
      empates: 0,
      derrotas: 0,
      golsPro: 0,
      golsContra: 0,
      saldoGols: 0,
      metade: 'baixo',
    });
  }

  for (const p of partidasReveladas) {
    const mand = mapa.get(p.idMandante);
    const vis = mapa.get(p.idVisitante);
    if (!mand || !vis) continue;

    mand.jogos += 1;
    vis.jogos += 1;
    mand.golsPro += p.golsMandante;
    mand.golsContra += p.golsVisitante;
    vis.golsPro += p.golsVisitante;
    vis.golsContra += p.golsMandante;

    if (p.golsMandante > p.golsVisitante) {
      mand.pontos += 3;
      mand.vitorias += 1;
      vis.derrotas += 1;
    } else if (p.golsVisitante > p.golsMandante) {
      vis.pontos += 3;
      vis.vitorias += 1;
      mand.derrotas += 1;
    } else {
      mand.pontos += 1;
      vis.pontos += 1;
      mand.empates += 1;
      vis.empates += 1;
    }
  }

  const lista = Array.from(mapa.values());
  for (const l of lista) {
    l.saldoGols = l.golsPro - l.golsContra;
  }

  lista.sort((a, b) => {
    if (b.pontos !== a.pontos) return b.pontos - a.pontos;
    if (b.vitorias !== a.vitorias) return b.vitorias - a.vitorias;
    if (b.saldoGols !== a.saldoGols) return b.saldoGols - a.saldoGols;
    if (b.golsPro !== a.golsPro) return b.golsPro - a.golsPro;
    return a.nomeClube.localeCompare(b.nomeClube, 'pt-BR');
  });

  lista.forEach((l, idx) => {
    l.posicao = idx + 1;
    l.metade = idx < 10 ? 'cima' : 'baixo';
  });

  return lista;
}

/**
 * Retorna se cada clube está na parte de cima (1º-10º) ou de baixo (11º-20º)
 * antes do início da rodada informada.
 * Nas rodadas 1 a 5 usa a tabela final de 2025, com promovidos na parte de baixo.
 */
export function obterMetadeClubesParaRodada(
  rodada: number,
  tabelaFinal2025: ClassificacaoLinha[],
  classificacaoAntesDaRodada: ClassificacaoLinha[]
): Map<number, MetadeTabela> {
  const resultado = new Map<number, MetadeTabela>();
  if (rodada <= APP_CONFIG.season.referenceTableLastRound) {
    const mapa2025 = new Map<number, MetadeTabela>();
    for (const linha of tabelaFinal2025) {
      mapa2025.set(linha.idClube, linha.posicao <= 10 ? 'cima' : 'baixo');
    }
    for (const linha of classificacaoAntesDaRodada) {
      // Clubes promovidos não estavam no Top 10 de 2025 → parte de baixo
      resultado.set(linha.idClube, mapa2025.get(linha.idClube) ?? 'baixo');
    }
    return resultado;
  }

  for (const linha of classificacaoAntesDaRodada) {
    resultado.set(linha.idClube, linha.posicao <= 10 ? 'cima' : 'baixo');
  }
  return resultado;
}
