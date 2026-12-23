import { APP_CONFIG } from '../config/appConfig';
import { round2 } from './scoring';
import type {
  Escalacao,
  FormacaoConfig,
  FormacaoId,
  Posicao,
  ResultadoPontosJogador,
  SubstituicaoReserva,
} from './types';

export const POSICOES_ORDEM: Posicao[] = ['GOL', 'DEF', 'MEI', 'ATA'];

export const POSICAO_ROTULO: Record<Posicao, string> = {
  GOL: 'Goleiro',
  DEF: 'Defensor',
  MEI: 'Meio-campista',
  ATA: 'Atacante',
};

/**
 * Formações oficiais adaptadas para as 4 posições presentes no banco (GOL, DEF, MEI, ATA),
 * combinando LAT + ZAG em DEF e mantendo todas as 7 formações táticas.
 */
export const FORMACOES: Record<FormacaoId, FormacaoConfig> = {
  '3-4-3': {
    id: '3-4-3',
    rotulo: '3-4-3',
    vagas: { GOL: 1, DEF: 3, MEI: 4, ATA: 3 },
    reservasPermitidas: ['GOL', 'DEF', 'MEI', 'ATA'],
  },
  '3-5-2': {
    id: '3-5-2',
    rotulo: '3-5-2',
    vagas: { GOL: 1, DEF: 3, MEI: 5, ATA: 2 },
    reservasPermitidas: ['GOL', 'DEF', 'MEI', 'ATA'],
  },
  '4-3-3': {
    id: '4-3-3',
    rotulo: '4-3-3',
    vagas: { GOL: 1, DEF: 4, MEI: 3, ATA: 3 },
    reservasPermitidas: ['GOL', 'DEF', 'MEI', 'ATA'],
  },
  '4-4-2': {
    id: '4-4-2',
    rotulo: '4-4-2',
    vagas: { GOL: 1, DEF: 4, MEI: 4, ATA: 2 },
    reservasPermitidas: ['GOL', 'DEF', 'MEI', 'ATA'],
  },
  '4-5-1': {
    id: '4-5-1',
    rotulo: '4-5-1',
    vagas: { GOL: 1, DEF: 4, MEI: 5, ATA: 1 },
    reservasPermitidas: ['GOL', 'DEF', 'MEI', 'ATA'],
  },
  '5-3-2': {
    id: '5-3-2',
    rotulo: '5-3-2',
    vagas: { GOL: 1, DEF: 5, MEI: 3, ATA: 2 },
    reservasPermitidas: ['GOL', 'DEF', 'MEI', 'ATA'],
  },
  '5-4-1': {
    id: '5-4-1',
    rotulo: '5-4-1',
    vagas: { GOL: 1, DEF: 5, MEI: 4, ATA: 1 },
    reservasPermitidas: ['GOL', 'DEF', 'MEI', 'ATA'],
  },
};

export interface EntidadeMercadoResumo {
  id: number;
  posicao?: Posicao;
  idClube: number;
  precoAtual: number;
}

export interface ValidacaoEscalacao {
  valida: boolean;
  erros: string[];
  custoTotal: number;
  contagemPorClube: Record<number, number>;
}

export function calcularCustoEscalacao(
  escalacao: Escalacao,
  precosJogadores: Record<number, number>,
  precosTecnicos: Record<number, number>
): number {
  const somaTitulares = escalacao.titulares.reduce(
    (acc, id) => acc + (precosJogadores[id] ?? 0),
    0
  );
  const precoTec =
    escalacao.idTecnico !== null ? (precosTecnicos[escalacao.idTecnico] ?? 0) : 0;
  return round2(somaTitulares + precoTec);
}

export function calcularPatrimonio(
  caixa: number,
  escalacao: Escalacao,
  precosJogadores: Record<number, number>,
  precosTecnicos: Record<number, number>
): number {
  return round2(
    caixa + calcularCustoEscalacao(escalacao, precosJogadores, precosTecnicos)
  );
}

export function menorPrecoTitularNaPosicao(
  escalacao: Escalacao,
  posicao: Posicao,
  jogadoresPorId: Map<number, EntidadeMercadoResumo>
): number | null {
  let menor: number | null = null;
  for (const id of escalacao.titulares) {
    const j = jogadoresPorId.get(id);
    if (!j || j.posicao !== posicao) continue;
    if (menor === null || j.precoAtual < menor) {
      menor = j.precoAtual;
    }
  }
  return menor;
}

export function validarEscalacao(
  escalacao: Escalacao,
  orcamentoTotalDisponivel: number,
  jogadoresPorId: Map<number, EntidadeMercadoResumo>,
  tecnicosPorId: Map<number, EntidadeMercadoResumo>
): ValidacaoEscalacao {
  const erros: string[] = [];
  const formacao = FORMACOES[escalacao.formacao];
  const contagemPosicao: Record<Posicao, number> = { GOL: 0, DEF: 0, MEI: 0, ATA: 0 };
  const contagemPorClube: Record<number, number> = {};
  const idsUnicos = new Set<number>();

  let custoTotal = 0;

  if (escalacao.titulares.length !== 11) {
    erros.push(`Escale exatamente 11 titulares (atual: ${escalacao.titulares.length}).`);
  }

  for (const id of escalacao.titulares) {
    if (idsUnicos.has(id)) {
      erros.push('Há jogadores repetidos entre os titulares.');
      continue;
    }
    idsUnicos.add(id);

    const j = jogadoresPorId.get(id);
    if (!j || !j.posicao) {
      erros.push(`Jogador #${id} não encontrado no mercado.`);
      continue;
    }
    contagemPosicao[j.posicao] += 1;
    contagemPorClube[j.idClube] = (contagemPorClube[j.idClube] ?? 0) + 1;
    custoTotal += j.precoAtual;
  }

  for (const pos of POSICOES_ORDEM) {
    const esperado = formacao.vagas[pos];
    if (contagemPosicao[pos] !== esperado) {
      erros.push(
        `A formação ${formacao.rotulo} exige ${esperado} ${POSICAO_ROTULO[pos]}(s) (atual: ${contagemPosicao[pos]}).`
      );
    }
  }

  if (escalacao.idTecnico === null) {
    erros.push('Escolha 1 técnico para o seu time.');
  } else {
    const tec = tecnicosPorId.get(escalacao.idTecnico);
    if (!tec) {
      erros.push(`Técnico #${escalacao.idTecnico} não encontrado no mercado.`);
    } else {
      contagemPorClube[tec.idClube] = (contagemPorClube[tec.idClube] ?? 0) + 1;
      custoTotal += tec.precoAtual;
    }
  }

  custoTotal = round2(custoTotal);
  if (custoTotal > round2(orcamentoTotalDisponivel) + 0.001) {
    erros.push(
      `O custo do time (${custoTotal.toFixed(2)}) passa do orçamento disponível (${orcamentoTotalDisponivel.toFixed(2)}).`
    );
  }

  for (const [idClubeStr, qtd] of Object.entries(contagemPorClube)) {
    if (qtd > APP_CONFIG.season.maxPerClub) {
      erros.push(
        `Limite de ${APP_CONFIG.season.maxPerClub} nomes do mesmo clube excedido (clube #${idClubeStr}: ${qtd}).`
      );
    }
  }

  // Validação dos reservas (opcionais, não gastam orçamento, preço <= titular mais barato da posição)
  for (const pos of POSICOES_ORDEM) {
    const idReserva = escalacao.reservas[pos];
    if (idReserva === undefined) continue;

    if (!formacao.reservasPermitidas.includes(pos)) {
      erros.push(`A formação ${formacao.rotulo} não permite reserva na posição ${pos}.`);
      continue;
    }
    if (idsUnicos.has(idReserva)) {
      erros.push(`O reserva de ${POSICAO_ROTULO[pos]} já está entre os titulares.`);
      continue;
    }
    const r = jogadoresPorId.get(idReserva);
    if (!r || r.posicao !== pos) {
      erros.push(`Reserva inválido para a posição ${POSICAO_ROTULO[pos]}.`);
      continue;
    }
    const menorTitular = menorPrecoTitularNaPosicao(escalacao, pos, jogadoresPorId);
    if (menorTitular !== null && r.precoAtual > menorTitular + 0.001) {
      erros.push(
        `O reserva de ${POSICAO_ROTULO[pos]} não pode custar mais que o titular mais barato da posição (${menorTitular.toFixed(2)}).`
      );
    }
  }

  return {
    valida: erros.length === 0,
    erros,
    custoTotal,
    contagemPorClube,
  };
}

/**
 * Aplica as substituições automáticas de reservas após a rodada ser revelada:
 * - Reserva só entra se pelo menos um titular da mesma posição NÃO jogou.
 * - Se dois titulares da mesma posição não jogarem, o reserva cobre apenas um.
 * - Se o próprio reserva também não jogou, não entra (todos ausentes fazem 0).
 */
export function resolverSubstituicoesEResultadoTime(
  escalacao: Escalacao,
  posicaoPorJogador: Map<number, Posicao>,
  pontuacoesJogadores: Record<number, ResultadoPontosJogador>,
  pontosTecnico: number
): {
  substituicoes: SubstituicaoReserva[];
  pontosTitularesEfetivos: Record<number, number>;
  totalPontos: number;
} {
  const substituicoes: SubstituicaoReserva[] = [];
  const pontosTitularesEfetivos: Record<number, number> = {};
  const ausentesPorPosicao: Record<Posicao, number[]> = {
    GOL: [],
    DEF: [],
    MEI: [],
    ATA: [],
  };

  for (const idTit of escalacao.titulares) {
    const res = pontuacoesJogadores[idTit];
    if (res && res.jogou) {
      pontosTitularesEfetivos[idTit] = res.total;
    } else {
      pontosTitularesEfetivos[idTit] = 0;
      const pos = posicaoPorJogador.get(idTit);
      if (pos) ausentesPorPosicao[pos].push(idTit);
    }
  }

  let total = Object.values(pontosTitularesEfetivos).reduce((a, b) => a + b, 0);

  for (const pos of POSICOES_ORDEM) {
    const ausentes = ausentesPorPosicao[pos];
    if (ausentes.length === 0) continue;
    const idReserva = escalacao.reservas[pos];
    if (idReserva === undefined) continue;

    const resReserva = pontuacoesJogadores[idReserva];
    if (resReserva && resReserva.jogou) {
      const idTitularCoberto = ausentes[0]!;
      substituicoes.push({
        posicao: pos,
        idTitularAusente: idTitularCoberto,
        idReservaEntrou: idReserva,
        pontosReserva: resReserva.total,
      });
      total += resReserva.total;
    }
  }

  total = round2(total + pontosTecnico);
  return {
    substituicoes,
    pontosTitularesEfetivos,
    totalPontos: total,
  };
}
