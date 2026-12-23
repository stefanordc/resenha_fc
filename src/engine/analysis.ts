import { APP_CONFIG } from '../config/appConfig';
import { round2 } from './scoring';
import type {
  Clube,
  DadosRodadaRevelada,
  Escalacao,
  JogadorCatalogo,
  PartidaAgenda,
  Posicao,
  TecnicoCatalogo,
} from './types';

export interface ProximoConfronto {
  idJogo: number;
  rodada: number;
  mando: 'C' | 'F';
  adversario: Clube;
  data: string;
  hora: string | null;
  estadio: string | null;
}

/**
 * Mapeia, para cada clube, qual é o seu adversário na rodada atual (sem spoiler).
 */
export function mapearProximosConfrontos(
  agenda: PartidaAgenda[],
  rodada: number,
  clubesPorId: Map<number, Clube>
): Map<number, ProximoConfronto> {
  const mapa = new Map<number, ProximoConfronto>();
  for (const jogo of agenda) {
    if (jogo.rodada !== rodada) continue;
    const mand = clubesPorId.get(jogo.idMandante);
    const vis = clubesPorId.get(jogo.idVisitante);
    if (mand && vis) {
      mapa.set(jogo.idMandante, {
        idJogo: jogo.idJogo,
        rodada,
        mando: 'C',
        adversario: vis,
        data: jogo.data,
        hora: jogo.hora,
        estadio: jogo.estadio,
      });
      mapa.set(jogo.idVisitante, {
        idJogo: jogo.idJogo,
        rodada,
        mando: 'F',
        adversario: mand,
        data: jogo.data,
        hora: jogo.hora,
        estadio: jogo.estadio,
      });
    }
  }
  return mapa;
}

export interface DestaqueItem {
  id: number;
  tipo: 'jogador' | 'tecnico';
  nome: string;
  posicao: string;
  idClube: number;
  urlFoto: string | null;
  pontos: number;
  jogou: boolean;
  variacaoPreco: number;
  motivo: string;
  foiReservaQueEntrou?: boolean;
}

export interface SetorAnalise {
  setor: Posicao | 'TEC';
  rotulo: string;
  quantidade: number;
  pontosTotal: number;
  media: number;
}

export interface ComparativoHistorico {
  rodadasJogadas: number;
  mediaHistorica: number;
  diferencaParaMedia: number;
  melhorRodadaPontos: number;
  melhorRodadaNumero: number;
  piorRodadaPontos: number;
  bateuRecordePessoal: boolean;
  posicaoNoRankingPessoal: number;
  tendenciaUltimas3: number | null;
}

export interface ComparativoUsuarios {
  /** Média real de um time-base da rodada (11 titulares médios + técnico médio da rodada) */
  mediaMercadoRodada: number;
  diferencaParaMediaMercado: number;
  /** Pontuação da Seleção da Rodada (teto teórico 4-3-3 + melhor técnico) */
  selecaoDaRodadaPontos: number;
  aproveitamentoTetoPct: number;
  /** Percentil real (0–100) comparando com 200 escalações realistas da rodada */
  percentilRodada: number;
  /** Se houver pontuações reais de outros usuários gravadas no banco para esta rodada */
  usuariosReais?: {
    totalRegistros: number;
    mediaUsuarios: number;
    melhorUsuario: number;
    percentilUsuarios: number;
  } | null;
}

export interface AnalisePosRodada {
  positivos: DestaqueItem[];
  negativos: DestaqueItem[];
  setores: SetorAnalise[];
  pontosPorMoeda: number;
  ativosQueValorizaram: number;
  ativosQueDesvalorizaram: number;
  pontosSalvosPeloBanco: number;
  ausentesSemCobertura: number;
  diagnosticos: string[];
  historico: ComparativoHistorico;
  comunidade: ComparativoUsuarios;
}

function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Calcula análise completa da rodada concluída:
 * - Destaques positivos e negativos do time
 * - Rendimento por setor e eficiência financeira
 * - Comparação com o histórico pessoal
 * - Comparação com os demais usuários (benchmark real da rodada + registros do banco se houver)
 */
export function gerarAnalisePosRodada(params: {
  rodada: number;
  escalacao: Escalacao;
  pontosTotal: number;
  pontosTecnico: number;
  custoEscalacao: number;
  substituicoes: Array<{
    posicao: Posicao;
    idTitularAusente: number;
    idReservaEntrou: number;
    pontosReserva: number;
  }>;
  valorizacoesJogadores: Record<number, { variacao: number }>;
  valorizacaoTecnico: { variacao: number } | null;
  dadosRodada?: DadosRodadaRevelada;
  jogadoresPorId: Map<number, JogadorCatalogo>;
  tecnicosPorId: Map<number, TecnicoCatalogo>;
  historicoCompleto: Array<{ rodada: number; pontosTotal: number }>;
  usuariosReaisRodada?: number[];
}): AnalisePosRodada {
  const {
    rodada,
    escalacao,
    pontosTotal,
    pontosTecnico,
    custoEscalacao,
    substituicoes,
    valorizacoesJogadores,
    valorizacaoTecnico,
    dadosRodada,
    jogadoresPorId,
    tecnicosPorId,
    historicoCompleto,
    usuariosReaisRodada,
  } = params;

  const subsPorAusente = new Map(substituicoes.map((s) => [s.idTitularAusente, s]));
  const membros: DestaqueItem[] = [];

  const setoresAcc: Record<Posicao | 'TEC', { soma: number; qtd: number }> = {
    GOL: { soma: 0, qtd: 0 },
    DEF: { soma: 0, qtd: 0 },
    MEI: { soma: 0, qtd: 0 },
    ATA: { soma: 0, qtd: 0 },
    TEC: { soma: 0, qtd: 0 },
  };

  let ausentesSemCobertura = 0;

  for (const idTit of escalacao.titulares) {
    const jog = jogadoresPorId.get(idTit);
    if (!jog) continue;
    const pont = dadosRodada?.pontuacoesJogadores[idTit];
    const stats = dadosRodada?.estatisticasJogadores[idTit];
    const sub = subsPorAusente.get(idTit);
    const val = valorizacoesJogadores[idTit]?.variacao ?? 0;

    if (sub) {
      // Titular ausente que foi coberto pelo banco
      const resJog = jogadoresPorId.get(sub.idReservaEntrou);
      const resPont = dadosRodada?.pontuacoesJogadores[sub.idReservaEntrou];
      const resStats = dadosRodada?.estatisticasJogadores[sub.idReservaEntrou];
      setoresAcc[jog.posicao].soma += sub.pontosReserva;
      setoresAcc[jog.posicao].qtd += 1;

      if (resJog) {
        membros.push({
          id: resJog.id,
          tipo: 'jogador',
          nome: resJog.nome,
          posicao: resJog.posicaoDetalhada ?? resJog.posicao,
          idClube: resStats?.idClube ?? resJog.idClubeInicial,
          urlFoto: resJog.urlFoto,
          pontos: sub.pontosReserva,
          jogou: true,
          variacaoPreco: valorizacoesJogadores[resJog.id]?.variacao ?? 0,
          motivo:
            resPont?.itens
              .slice(0, 2)
              .map((i) => `${i.rotulo} ×${i.quantidade}`)
              .join(', ') || `Entrou do banco no lugar de ${jog.nome}`,
          foiReservaQueEntrou: true,
        });
      }
      // Registra também o titular que não jogou como alerta negativo leve
      membros.push({
        id: jog.id,
        tipo: 'jogador',
        nome: jog.nome,
        posicao: jog.posicaoDetalhada ?? jog.posicao,
        idClube: jog.idClubeInicial,
        urlFoto: jog.urlFoto,
        pontos: 0,
        jogou: false,
        variacaoPreco: 0,
        motivo: `Não entrou em campo (coberto por ${resJog?.nome ?? 'reserva'})`,
      });
      continue;
    }

    const jogou = Boolean(pont?.jogou);
    const pts = jogou ? (pont?.total ?? 0) : 0;
    if (!jogou) ausentesSemCobertura += 1;

    setoresAcc[jog.posicao].soma += pts;
    setoresAcc[jog.posicao].qtd += 1;

    const topScouts =
      pont?.itens
        .slice()
        .sort((a, b) => Math.abs(b.pontosTotal) - Math.abs(a.pontosTotal))
        .slice(0, 2)
        .map((i) => `${i.rotulo} ×${i.quantidade}`)
        .join(', ') ?? '';

    membros.push({
      id: jog.id,
      tipo: 'jogador',
      nome: jog.nome,
      posicao: jog.posicaoDetalhada ?? jog.posicao,
      idClube: stats?.idClube ?? jog.idClubeInicial,
      urlFoto: jog.urlFoto,
      pontos: pts,
      jogou,
      variacaoPreco: val,
      motivo: jogou
        ? topScouts || `${stats?.minutosJogados ?? 0} min sem scouts`
        : 'Não entrou em campo (zerou sem reserva)',
    });
  }

  if (escalacao.idTecnico !== null) {
    const tec = tecnicosPorId.get(escalacao.idTecnico);
    const pontTec = dadosRodada?.pontuacoesTecnicos[escalacao.idTecnico];
    setoresAcc.TEC.soma += pontosTecnico;
    setoresAcc.TEC.qtd += 1;

    if (tec) {
      membros.push({
        id: tec.id,
        tipo: 'tecnico',
        nome: tec.nome,
        posicao: 'TEC',
        idClube: pontTec?.idClube ?? tec.idClubeInicial,
        urlFoto: tec.urlFoto,
        pontos: pontosTecnico,
        jogou: Boolean(pontTec),
        variacaoPreco: valorizacaoTecnico?.variacao ?? 0,
        motivo: pontTec
          ? `Média ${pontTec.mediaTitulares.toFixed(2).replace('.', ',')} + bônus ${pontTec.bonus >= 0 ? '+' : ''}${pontTec.bonus}`
          : 'Não comandou clube na rodada',
      });
    }
  }

  // Destaques positivos (top 3 entre os que atuaram com pontuação positiva)
  const positivos = membros
    .filter((m) => m.jogou && m.pontos > 0)
    .sort((a, b) => b.pontos - a.pontos || b.variacaoPreco - a.variacaoPreco)
    .slice(0, 3);

  const idsPositivos = new Set(positivos.map((p) => `${p.tipo}-${p.id}`));

  // Destaques negativos (3 piores pontuações/ausências não listadas nos positivos)
  const negativos = membros
    .filter((m) => !idsPositivos.has(`${m.tipo}-${m.id}`))
    .sort((a, b) => {
      // Prioriza quem negativou ou zerou sem cobertura, depois menor pontuação
      if (a.pontos !== b.pontos) return a.pontos - b.pontos;
      if (a.jogou !== b.jogou) return a.jogou ? 1 : -1;
      return a.variacaoPreco - b.variacaoPreco;
    })
    .slice(0, 3);

  const rotulosSetor: Record<Posicao | 'TEC', string> = {
    GOL: 'Goleiro',
    DEF: 'Defesa',
    MEI: 'Meio-campo',
    ATA: 'Ataque',
    TEC: 'Técnico',
  };

  const setores: SetorAnalise[] = (['GOL', 'DEF', 'MEI', 'ATA', 'TEC'] as const).map((s) => ({
    setor: s,
    rotulo: rotulosSetor[s],
    quantidade: setoresAcc[s].qtd,
    pontosTotal: round2(setoresAcc[s].soma),
    media: setoresAcc[s].qtd > 0 ? round2(setoresAcc[s].soma / setoresAcc[s].qtd) : 0,
  }));

  const variacoesTodos = [
    ...escalacao.titulares.map((id) => valorizacoesJogadores[id]?.variacao ?? 0),
    ...(valorizacaoTecnico ? [valorizacaoTecnico.variacao] : []),
  ];
  const ativosQueValorizaram = variacoesTodos.filter((v) => v > 0.005).length;
  const ativosQueDesvalorizaram = variacoesTodos.filter((v) => v < -0.005).length;
  const pontosSalvosPeloBanco = round2(
    substituicoes.reduce((acc, s) => acc + s.pontosReserva, 0)
  );
  const pontosPorMoeda = custoEscalacao > 0 ? round2(pontosTotal / custoEscalacao) : 0;

  // Comparativo com o histórico pessoal (até a rodada analisada)
  const histAteRodada = historicoCompleto
    .filter((h) => h.rodada <= rodada)
    .sort((a, b) => a.rodada - b.rodada);
  const rodadasJogadas = histAteRodada.length;
  const somaHist = histAteRodada.reduce((a, h) => a + h.pontosTotal, 0);
  const mediaHistorica = rodadasJogadas > 0 ? round2(somaHist / rodadasJogadas) : pontosTotal;
  const melhor =
    histAteRodada.length > 0
      ? histAteRodada.reduce((best, h) => (h.pontosTotal > best.pontosTotal ? h : best), histAteRodada[0]!)
      : { rodada, pontosTotal };
  const pior =
    histAteRodada.length > 0
      ? histAteRodada.reduce((worst, h) => (h.pontosTotal < worst.pontosTotal ? h : worst), histAteRodada[0]!)
      : { rodada, pontosTotal };

  const ordenadoDesc = [...histAteRodada].sort((a, b) => b.pontosTotal - a.pontosTotal);
  const posicaoNoRankingPessoal =
    Math.max(1, ordenadoDesc.findIndex((h) => h.rodada === rodada) + 1);
  const ultimas3 = histAteRodada.slice(-3);
  const tendenciaUltimas3 =
    ultimas3.length >= 2
      ? round2(ultimas3.reduce((a, h) => a + h.pontosTotal, 0) / ultimas3.length)
      : null;

  const historico: ComparativoHistorico = {
    rodadasJogadas,
    mediaHistorica,
    diferencaParaMedia: round2(pontosTotal - mediaHistorica),
    melhorRodadaPontos: melhor.pontosTotal,
    melhorRodadaNumero: melhor.rodada,
    piorRodadaPontos: pior.pontosTotal,
    bateuRecordePessoal: melhor.rodada === rodada && rodadasJogadas > 1,
    posicaoNoRankingPessoal,
    tendenciaUltimas3,
  };

  // Comparativo com demais usuários / benchmark real da rodada
  let mediaMercadoRodada = 0;
  let selecaoDaRodadaPontos = 0;
  let percentilRodada = 50;

  if (dadosRodada) {
    const porPos: Record<Posicao, number[]> = { GOL: [], DEF: [], MEI: [], ATA: [] };
    for (const [idStr, pont] of Object.entries(dadosRodada.pontuacoesJogadores)) {
      if (!pont.jogou) continue;
      const stats = dadosRodada.estatisticasJogadores[Number(idStr)];
      const jog = jogadoresPorId.get(Number(idStr));
      const pos = jog?.posicao ?? stats?.posicao;
      if (pos) porPos[pos].push(pont.total);
    }
    const ptsTecs = Object.values(dadosRodada.pontuacoesTecnicos).map((t) => t.total);

    for (const pos of ['GOL', 'DEF', 'MEI', 'ATA'] as Posicao[]) {
      porPos[pos].sort((a, b) => b - a);
    }
    ptsTecs.sort((a, b) => b - a);

    // Seleção da rodada (4-3-3 + melhor técnico)
    const topSelecao =
      (porPos.GOL[0] ?? 0) +
      porPos.DEF.slice(0, 4).reduce((a, b) => a + b, 0) +
      porPos.MEI.slice(0, 3).reduce((a, b) => a + b, 0) +
      porPos.ATA.slice(0, 3).reduce((a, b) => a + b, 0) +
      (ptsTecs[0] ?? 0);
    selecaoDaRodadaPontos = round2(topSelecao);

    // Simulação determinística de 200 times de outros cartoleiros (4-3-3 com quem atuou na rodada)
    const rand = lcg(202600 + rodada * 7919);
    const pontuacoesSimuladas: number[] = [];
    const pickRandom = (arr: number[], count: number): number => {
      if (arr.length === 0) return 0;
      let s = 0;
      for (let i = 0; i < count; i++) {
        // Viés leve para metade superior (cartoleiros escolhem mais titulares/destaques)
        const idx = Math.floor(Math.pow(rand(), 1.35) * arr.length);
        s += arr[Math.min(arr.length - 1, idx)] ?? 0;
      }
      return s;
    };

    for (let t = 0; t < 200; t++) {
      const somaTime =
        pickRandom(porPos.GOL, 1) +
        pickRandom(porPos.DEF, 4) +
        pickRandom(porPos.MEI, 3) +
        pickRandom(porPos.ATA, 3) +
        pickRandom(ptsTecs, 1);
      pontuacoesSimuladas.push(round2(somaTime));
    }

    mediaMercadoRodada = round2(
      pontuacoesSimuladas.reduce((a, b) => a + b, 0) / pontuacoesSimuladas.length
    );
    const superados = pontuacoesSimuladas.filter((p) => p < pontosTotal).length;
    percentilRodada = Math.round((superados / pontuacoesSimuladas.length) * 100);
  }

  let usuariosReais: ComparativoUsuarios['usuariosReais'] = null;
  if (usuariosReaisRodada && usuariosReaisRodada.length >= 2) {
    const mediaUsuarios = round2(
      usuariosReaisRodada.reduce((a, b) => a + b, 0) / usuariosReaisRodada.length
    );
    const melhorUsuario = round2(Math.max(...usuariosReaisRodada));
    const superados = usuariosReaisRodada.filter((p) => p < pontosTotal).length;
    usuariosReais = {
      totalRegistros: usuariosReaisRodada.length,
      mediaUsuarios,
      melhorUsuario,
      percentilUsuarios: Math.round((superados / Math.max(1, usuariosReaisRodada.length - 1)) * 100),
    };
  }

  const comunidade: ComparativoUsuarios = {
    mediaMercadoRodada,
    diferencaParaMediaMercado: round2(pontosTotal - mediaMercadoRodada),
    selecaoDaRodadaPontos,
    aproveitamentoTetoPct:
      selecaoDaRodadaPontos > 0
        ? Math.max(0, Math.min(100, Math.round((pontosTotal / selecaoDaRodadaPontos) * 100)))
        : 0,
    percentilRodada,
    usuariosReais,
  };

  // Diagnósticos objetivos do time em linguagem simples
  const diagnosticos: string[] = [];
  const setoresComGente = setores.filter((s) => s.quantidade > 0);
  if (setoresComGente.length > 0) {
    const melhorSetor = [...setoresComGente].sort((a, b) => b.media - a.media)[0]!;
    const piorSetor = [...setoresComGente].sort((a, b) => a.media - b.media)[0]!;
    diagnosticos.push(
      `O setor mais forte foi ${melhorSetor.rotulo} (média de ${melhorSetor.media.toFixed(2).replace('.', ',')} pts por nome, somando ${melhorSetor.pontosTotal.toFixed(2).replace('.', ',')} pts).`
    );
    if (piorSetor.setor !== melhorSetor.setor) {
      diagnosticos.push(
        `O ponto de atenção ficou em ${piorSetor.rotulo} (média de ${piorSetor.media.toFixed(2).replace('.', ',')} pts).`
      );
    }
  }
  if (pontosSalvosPeloBanco > 0) {
    diagnosticos.push(
      `O banco de reservas salvou +${pontosSalvosPeloBanco.toFixed(2).replace('.', ',')} pontos cobrindo titulares ausentes.`
    );
  }
  if (ausentesSemCobertura > 0) {
    diagnosticos.push(
      `${ausentesSemCobertura} titular(es) não entraram em campo e ficaram sem cobertura no banco, custando pontos importantes.`
    );
  }
  if (ativosQueValorizaram >= 7) {
    diagnosticos.push(
      `Excelente leitura de mercado: ${ativosQueValorizaram} de ${variacoesTodos.length} escalados valorizaram.`
    );
  } else if (ativosQueDesvalorizaram >= 7) {
    diagnosticos.push(
      `Mercado pesado: ${ativosQueDesvalorizaram} escalados ficaram abaixo da meta e desvalorizaram (${APP_CONFIG.currency.plural}).`
    );
  }

  return {
    positivos,
    negativos,
    setores,
    pontosPorMoeda,
    ativosQueValorizaram,
    ativosQueDesvalorizaram,
    pontosSalvosPeloBanco,
    ausentesSemCobertura,
    diagnosticos,
    historico,
    comunidade,
  };
}
