import { APP_CONFIG } from '../config/appConfig';
import {
  calcularCustoEscalacao,
  calcularNovoPreco,
  calcularPatrimonio,
  resolverSubstituicoesEResultadoTime,
  round2,
  type BootstrapDados,
  type DadosRodadaRevelada,
  type Escalacao,
  type FormacaoId,
  type LigaFutura,
  type Posicao,
  type ResultadoValorizacao,
  type SubstituicaoReserva,
} from '../engine';

export interface HistoricoRodadaSalvo {
  rodada: number;
  escalacao: Escalacao;
  pontosTotal: number;
  pontosTecnico: number;
  substituicoes: SubstituicaoReserva[];
  patrimonioAntes: number;
  patrimonioDepois: number;
  caixaDepois: number;
  variacaoPatrimonio: number;
  valorizacoesJogadores: Record<number, ResultadoValorizacao>;
  valorizacaoTecnico: ResultadoValorizacao | null;
}

export interface EstadoJogo {
  versao: number;
  rodadaAtual: number; // 1..38 (39 = temporada encerrada)
  confirmadaRodadaAtual: boolean;
  caixa: number;
  escalacaoAtual: Escalacao;
  precosJogadores: Record<number, number>;
  precosTecnicos: Record<number, number>;
  ultimasVariacoesJogadores: Record<number, number>;
  ultimasVariacoesTecnicos: Record<number, number>;
  clubesAtuaisJogadores: Record<number, number>;
  clubesAtuaisTecnicos: Record<number, number>;
  historicoRodadas: HistoricoRodadaSalvo[];
  rodadasReveladas: Record<number, DadosRodadaRevelada>;
  /** Estrutura reservada para ligas futuras (fora desta versão) */
  ligas: LigaFutura[];
}

export function criarEstadoInicial(bootstrap: BootstrapDados): EstadoJogo {
  const precosJogadores: Record<number, number> = {};
  const clubesAtuaisJogadores: Record<number, number> = {};
  for (const j of bootstrap.jogadores) {
    precosJogadores[j.id] = j.precoInicial;
    clubesAtuaisJogadores[j.id] = j.idClubeInicial;
  }

  const precosTecnicos: Record<number, number> = {};
  const clubesAtuaisTecnicos: Record<number, number> = {};
  for (const t of bootstrap.tecnicos) {
    precosTecnicos[t.id] = t.precoInicial;
    clubesAtuaisTecnicos[t.id] = t.idClubeInicial;
  }

  return {
    versao: 1,
    rodadaAtual: 1,
    confirmadaRodadaAtual: false,
    caixa: APP_CONFIG.season.initialBudget,
    escalacaoAtual: {
      formacao: '4-3-3',
      titulares: [],
      reservas: {},
      idTecnico: null,
    },
    precosJogadores,
    precosTecnicos,
    ultimasVariacoesJogadores: {},
    ultimasVariacoesTecnicos: {},
    clubesAtuaisJogadores,
    clubesAtuaisTecnicos,
    historicoRodadas: [],
    rodadasReveladas: {},
    ligas: [],
  };
}

export function carregarEstadoLocal(bootstrap: BootstrapDados): EstadoJogo {
  try {
    const bruto = localStorage.getItem(APP_CONFIG.storageKey);
    if (!bruto) return criarEstadoInicial(bootstrap);
    const parsed = JSON.parse(bruto) as Partial<EstadoJogo>;
    if (
      parsed.versao !== 1 ||
      typeof parsed.rodadaAtual !== 'number' ||
      !parsed.escalacaoAtual ||
      !parsed.precosJogadores ||
      !parsed.precosTecnicos
    ) {
      return criarEstadoInicial(bootstrap);
    }
    return {
      ...criarEstadoInicial(bootstrap),
      ...parsed,
    };
  } catch {
    return criarEstadoInicial(bootstrap);
  }
}

export function salvarEstadoLocal(estado: EstadoJogo): void {
  try {
    localStorage.setItem(APP_CONFIG.storageKey, JSON.stringify(estado));
  } catch {
    // Fallback: se localStorage ficar cheio por payloads de rodadas antigas, remove detalhes pesados mantendo o histórico
    try {
      const compacto: EstadoJogo = {
        ...estado,
        rodadasReveladas: {},
      };
      localStorage.setItem(APP_CONFIG.storageKey, JSON.stringify(compacto));
    } catch {
      // Ignora silenciosamente se storage estiver indisponível
    }
  }
}

export function exportarProgressoJson(estado: EstadoJogo): string {
  // Exporta sem o cache bruto das rodadas (será recarregado sob demanda) para gerar arquivo leve
  const payload = {
    ...estado,
    rodadasReveladas: {},
  };
  return JSON.stringify(payload, null, 2);
}

export function validarImportacaoEstado(
  texto: string,
  bootstrap: BootstrapDados
): { ok: true; estado: EstadoJogo } | { ok: false; erro: string } {
  try {
    const parsed = JSON.parse(texto) as Partial<EstadoJogo>;
    if (
      parsed.versao !== 1 ||
      typeof parsed.rodadaAtual !== 'number' ||
      parsed.rodadaAtual < 1 ||
      parsed.rodadaAtual > APP_CONFIG.season.totalRounds + 1 ||
      !parsed.escalacaoAtual ||
      !Array.isArray(parsed.escalacaoAtual.titulares)
    ) {
      return { ok: false, erro: 'Arquivo de progresso inválido ou incompatível.' };
    }
    const base = criarEstadoInicial(bootstrap);
    return {
      ok: true,
      estado: {
        ...base,
        ...parsed,
        precosJogadores: { ...base.precosJogadores, ...(parsed.precosJogadores ?? {}) },
        precosTecnicos: { ...base.precosTecnicos, ...(parsed.precosTecnicos ?? {}) },
        clubesAtuaisJogadores: {
          ...base.clubesAtuaisJogadores,
          ...(parsed.clubesAtuaisJogadores ?? {}),
        },
        clubesAtuaisTecnicos: {
          ...base.clubesAtuaisTecnicos,
          ...(parsed.clubesAtuaisTecnicos ?? {}),
        },
      },
    };
  } catch {
    return { ok: false, erro: 'Não foi possível ler o arquivo JSON selecionado.' };
  }
}

export function ajustarEscalacaoAoMudarFormacao(
  escalacao: Escalacao,
  novaFormacao: FormacaoId,
  posicaoPorJogador: Map<number, Posicao>,
  vagasNovaFormacao: Record<Posicao, number>,
  precosJogadores: Record<number, number>
): { novaEscalacao: Escalacao; reembolso: number } {
  const mantidos: number[] = [];
  const contagem: Record<Posicao, number> = { GOL: 0, DEF: 0, MEI: 0, ATA: 0 };
  let reembolso = 0;

  for (const id of escalacao.titulares) {
    const pos = posicaoPorJogador.get(id);
    if (!pos) continue;
    if (contagem[pos] < vagasNovaFormacao[pos]) {
      contagem[pos] += 1;
      mantidos.push(id);
    } else {
      reembolso += precosJogadores[id] ?? 0;
    }
  }

  // Revalida teto de preço dos reservas após possível remoção de titular
  const novasReservas: Partial<Record<Posicao, number>> = { ...escalacao.reservas };
  for (const pos of ['GOL', 'DEF', 'MEI', 'ATA'] as Posicao[]) {
    const idRes = novasReservas[pos];
    if (idRes === undefined) continue;
    const precosTitPos = mantidos
      .filter((id) => posicaoPorJogador.get(id) === pos)
      .map((id) => precosJogadores[id] ?? 0);
    if (precosTitPos.length > 0) {
      const menor = Math.min(...precosTitPos);
      if ((precosJogadores[idRes] ?? 0) > menor + 0.001) {
        delete novasReservas[pos];
      }
    }
  }

  return {
    novaEscalacao: {
      ...escalacao,
      formacao: novaFormacao,
      titulares: mantidos,
      reservas: novasReservas,
    },
    reembolso: round2(reembolso),
  };
}

/**
 * Processa a revelação de uma rodada:
 * - Calcula pontos dos titulares, substituições automáticas de reservas e técnico.
 * - Atualiza preços de TODOS os jogadores e técnicos do mercado conforme a fórmula de valorização.
 * - Atualiza patrimônio e transferências reveladas nessa rodada.
 */
export function processarRodadaRevelada(
  estado: EstadoJogo,
  dadosRodada: DadosRodadaRevelada,
  bootstrap: BootstrapDados
): {
  proximoEstado: EstadoJogo;
  resumoRodada: HistoricoRodadaSalvo;
} {
  const k = bootstrap.calibracao.kValorizacao;
  const posicaoPorJogador = new Map<number, Posicao>(
    bootstrap.jogadores.map((j) => [j.id, j.posicao])
  );

  const patrimonioAntes = calcularPatrimonio(
    estado.caixa,
    estado.escalacaoAtual,
    estado.precosJogadores,
    estado.precosTecnicos
  );

  const idTec = estado.escalacaoAtual.idTecnico;
  const resTec = idTec !== null ? dadosRodada.pontuacoesTecnicos[idTec] : undefined;
  const pontosTecnico = resTec ? resTec.total : 0;

  const { substituicoes, totalPontos } = resolverSubstituicoesEResultadoTime(
    estado.escalacaoAtual,
    posicaoPorJogador,
    dadosRodada.pontuacoesJogadores,
    pontosTecnico
  );

  // Atualiza preços de TODOS os jogadores do mercado
  const novosPrecosJog: Record<number, number> = {};
  const novasVarJog: Record<number, number> = {};
  const valorizacoesDoTime: Record<number, ResultadoValorizacao> = {};

  const idsRelevantes = new Set<number>([
    ...estado.escalacaoAtual.titulares,
    ...(Object.values(estado.escalacaoAtual.reservas).filter(
      (x): x is number => typeof x === 'number'
    )),
  ]);

  for (const j of bootstrap.jogadores) {
    const precoAnt = estado.precosJogadores[j.id] ?? j.precoInicial;
    const pont = dadosRodada.pontuacoesJogadores[j.id];
    const val = calcularNovoPreco(precoAnt, pont?.total ?? 0, Boolean(pont?.jogou), { k });
    novosPrecosJog[j.id] = val.novoPreco;
    novasVarJog[j.id] = val.variacao;
    if (idsRelevantes.has(j.id)) {
      valorizacoesDoTime[j.id] = val;
    }
  }

  // Atualiza preços de TODOS os técnicos do mercado
  const novosPrecosTec: Record<number, number> = {};
  const novasVarTec: Record<number, number> = {};
  let valorizacaoTecnico: ResultadoValorizacao | null = null;

  for (const t of bootstrap.tecnicos) {
    const precoAnt = estado.precosTecnicos[t.id] ?? t.precoInicial;
    const pont = dadosRodada.pontuacoesTecnicos[t.id];
    const val = calcularNovoPreco(precoAnt, pont?.total ?? 0, Boolean(pont), { k });
    novosPrecosTec[t.id] = val.novoPreco;
    novasVarTec[t.id] = val.variacao;
    if (t.id === idTec) {
      valorizacaoTecnico = val;
    }
  }

  // Aplica transferências reveladas nesta rodada (sem spoiler!)
  const novosClubesJog = { ...estado.clubesAtuaisJogadores };
  for (const tr of dadosRodada.transferenciasReveladas) {
    novosClubesJog[tr.idJogador] = tr.novoIdClube;
  }
  const novosClubesTec = { ...estado.clubesAtuaisTecnicos };
  for (const tr of dadosRodada.tecnicosClubeRevelados) {
    novosClubesTec[tr.idTecnico] = tr.novoIdClube;
  }

  // Mantém a escalação anterior preenchida para a próxima rodada (vendendo pelo preço atual)
  // Se algum reserva ficou mais caro que o titular mais barato após a valorização, remove esse reserva
  const reservasAjustadas: Partial<Record<Posicao, number>> = {
    ...estado.escalacaoAtual.reservas,
  };
  for (const pos of ['GOL', 'DEF', 'MEI', 'ATA'] as Posicao[]) {
    const idRes = reservasAjustadas[pos];
    if (idRes === undefined) continue;
    const precosTitPos = estado.escalacaoAtual.titulares
      .filter((id) => posicaoPorJogador.get(id) === pos)
      .map((id) => novosPrecosJog[id] ?? 0);
    if (precosTitPos.length > 0 && (novosPrecosJog[idRes] ?? 0) > Math.min(...precosTitPos) + 0.001) {
      delete reservasAjustadas[pos];
    }
  }

  const escalacaoProxima: Escalacao = {
    ...estado.escalacaoAtual,
    reservas: reservasAjustadas,
  };

  // Patrimônio depois = caixa (inalterado pela rodada) + novos preços atuais dos titulares + técnico
  const patrimonioDepois = calcularPatrimonio(
    estado.caixa,
    escalacaoProxima,
    novosPrecosJog,
    novosPrecosTec
  );

  // Garante consistência: caixa + custoAtual === patrimonioDepois
  const custoNovo = calcularCustoEscalacao(escalacaoProxima, novosPrecosJog, novosPrecosTec);
  const caixaDepois = round2(patrimonioDepois - custoNovo);

  const resumoRodada: HistoricoRodadaSalvo = {
    rodada: dadosRodada.rodada,
    escalacao: {
      ...estado.escalacaoAtual,
      titulares: [...estado.escalacaoAtual.titulares],
      reservas: { ...estado.escalacaoAtual.reservas },
    },
    pontosTotal: totalPontos,
    pontosTecnico,
    substituicoes,
    patrimonioAntes,
    patrimonioDepois,
    caixaDepois,
    variacaoPatrimonio: round2(patrimonioDepois - patrimonioAntes),
    valorizacoesJogadores: valorizacoesDoTime,
    valorizacaoTecnico,
  };

  const proximoEstado: EstadoJogo = {
    ...estado,
    rodadaAtual: dadosRodada.rodada + 1,
    confirmadaRodadaAtual: false,
    caixa: caixaDepois,
    escalacaoAtual: escalacaoProxima,
    precosJogadores: novosPrecosJog,
    precosTecnicos: novosPrecosTec,
    ultimasVariacoesJogadores: novasVarJog,
    ultimasVariacoesTecnicos: novasVarTec,
    clubesAtuaisJogadores: novosClubesJog,
    clubesAtuaisTecnicos: novosClubesTec,
    historicoRodadas: [...estado.historicoRodadas, resumoRodada],
    rodadasReveladas: {
      ...estado.rodadasReveladas,
      [dadosRodada.rodada]: dadosRodada,
    },
  };

  return { proximoEstado, resumoRodada };
}
