import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  BookOpen,
  Calendar,
  History,
  PencilLine,
  RefreshCw,
  Shield,
  ShoppingBag,
  Trophy,
} from 'lucide-react';
import { APP_CONFIG, formatCurrency } from './config/appConfig';
import {
  FORMACOES,
  POSICOES_ORDEM,
  calcularClassificacao,
  calcularCustoEscalacao,
  calcularPatrimonio,
  mapearProximosConfrontos,
  menorPrecoTitularNaPosicao,
  round2,
  validarEscalacao,
  type BootstrapDados,
  type DadosRodadaRevelada,
  type EntidadeMercadoResumo,
  type FormacaoId,
  type Posicao,
  type PosicaoDetalhada,
} from './engine';
import {
  ajustarEscalacaoAoMudarFormacao,
  carregarEstadoLocal,
  criarEstadoInicial,
  exportarProgressoJson,
  processarRodadaRevelada,
  salvarEstadoLocal,
  validarImportacaoEstado,
  type EstadoJogo,
} from './state/gameStore';
import { BrandMark } from './components/BrandMark';
import { PitchView } from './components/PitchView';
import { MarketPanel, type FiltroPosicaoMercado } from './components/MarketPanel';
import { PlayerModal } from './components/PlayerModal';
import { MatchesTab } from './components/MatchesTab';
import { RoundResultView } from './components/RoundResultView';
import { HistoryTab } from './components/HistoryTab';
import { RulesTab } from './components/RulesTab';
import { EditorJogadoresTab, type EdicaoJogador } from './components/EditorJogadoresTab';

type AbaId = 'escalacao' | 'mercado' | 'jogos' | 'resultado' | 'historico' | 'editar' | 'regras';

function posicaoEfetiva(posDet: PosicaoDetalhada): Posicao {
  if (posDet === 'LAT' || posDet === 'ZAG') return 'DEF';
  return posDet;
}

function aplicarEdicoesNoBootstrap(
  base: BootstrapDados,
  edicoes: Record<number, EdicaoJogador>
): BootstrapDados {
  return {
    ...base,
    jogadores: base.jogadores.map((j) => {
      const nomeOrig = j.nomeOriginal ?? j.nome;
      const posOrig = j.posicaoOriginal ?? j.posicao;
      const ed = edicoes[j.id];
      if (!ed) {
        return {
          ...j,
          nomeOriginal: nomeOrig,
          posicaoOriginal: posOrig,
          posicaoDetalhada: j.posicaoDetalhada ?? posOrig,
        };
      }
      const posDet = ed.posicaoExibicao;
      return {
        ...j,
        nomeOriginal: nomeOrig,
        posicaoOriginal: posOrig,
        nome: ed.nomeExibicao || nomeOrig,
        posicaoDetalhada: posDet,
        posicao: posicaoEfetiva(posDet),
      };
    }),
  };
}

function LoadingSkeleton() {
  return (
    <div className="min-h-screen varzea-bg p-4 sm:p-6">
      <div className="mx-auto max-w-7xl space-y-5 animate-pulse">
        <div className="h-16 rounded-2xl bg-white/5 border border-white/10" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-4">
            <div className="h-28 rounded-2xl bg-white/5" />
            <div className="h-[520px] rounded-3xl bg-emerald-950/50 border border-emerald-500/15" />
          </div>
          <div className="lg:col-span-5 h-[660px] rounded-2xl bg-white/5" />
        </div>
      </div>
    </div>
  );
}

export function App() {
  const [bootstrap, setBootstrap] = useState<BootstrapDados | null>(null);
  const [erroCarga, setErroCarga] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);

  const [estado, setEstado] = useState<EstadoJogo | null>(null);
  const [aba, setAba] = useState<AbaId>('escalacao');
  const [rodadaResultadoAberta, setRodadaResultadoAberta] = useState<number | null>(null);
  const [carregandoAvanco, setCarregandoAvanco] = useState(false);

  // Filtros do mercado controlados pelo campinho
  const [filtroPosicao, setFiltroPosicao] = useState<FiltroPosicaoMercado>('TODOS');
  const [modoReserva, setModoReserva] = useState(false);
  const [tetoPrecoReserva, setTetoPrecoReserva] = useState<number | undefined>(undefined);

  // Modal de ficha do jogador/técnico
  const [fichaJogadorId, setFichaJogadorId] = useState<number | null>(null);
  const [fichaTecnicoId, setFichaTecnicoId] = useState<number | null>(null);

  // Edições de jogadores na tabela dedicada `resenha_fc_jogadores` (MotherDuck)
  const [edicoesJogadores, setEdicoesJogadores] = useState<Record<number, EdicaoJogador>>({});
  const [apiAdminConectada, setApiAdminConectada] = useState(false);
  const [usuariosReaisPorRodada, setUsuariosReaisPorRodada] = useState<Record<number, number[]>>({});

  // Feedback rápido (toast)
  const [toast, setToast] = useState<{ texto: string; tipo: 'ok' | 'erro' } | null>(null);

  const mostrarToast = useCallback((texto: string, tipo: 'ok' | 'erro' = 'ok') => {
    setToast({ texto, tipo });
  }, []);

  useEffect(() => {
    document.title = APP_CONFIG.name;
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(id);
  }, [toast]);

  const carregarEdicoesApi = useCallback(async () => {
    try {
      const resp = await fetch('/api/jogadores/edicoes');
      if (!resp.ok) {
        setApiAdminConectada(false);
        return null;
      }
      const payload = (await resp.json()) as { edicoes?: EdicaoJogador[] };
      const mapa: Record<number, EdicaoJogador> = {};
      for (const ed of payload.edicoes ?? []) {
        if (ed.idJogador && ed.nomeExibicao && ed.posicaoExibicao) {
          mapa[ed.idJogador] = ed;
        }
      }
      setEdicoesJogadores(mapa);
      setApiAdminConectada(true);
      setBootstrap((prev) => (prev ? aplicarEdicoesNoBootstrap(prev, mapa) : prev));
      return mapa;
    } catch {
      setApiAdminConectada(false);
      return null;
    }
  }, []);

  const carregarBootstrap = useCallback(async () => {
    setCarregando(true);
    setErroCarga(null);
    try {
      const resp = await fetch('/data/bootstrap.json');
      if (!resp.ok) {
        throw new Error(`Falha ao carregar dados iniciais (HTTP ${resp.status}).`);
      }
      let data = (await resp.json()) as BootstrapDados;
      try {
        const respEd = await fetch('/api/jogadores/edicoes');
        if (respEd.ok) {
          const payload = (await respEd.json()) as { edicoes?: EdicaoJogador[] };
          const mapa: Record<number, EdicaoJogador> = {};
          for (const ed of payload.edicoes ?? []) {
            if (ed.idJogador && ed.nomeExibicao && ed.posicaoExibicao) {
              mapa[ed.idJogador] = ed;
            }
          }
          setEdicoesJogadores(mapa);
          setApiAdminConectada(true);
          data = aplicarEdicoesNoBootstrap(data, mapa);
        } else {
          setApiAdminConectada(false);
        }
      } catch {
        setApiAdminConectada(false);
      }

      setBootstrap(data);
      const salvo = carregarEstadoLocal(data);
      setEstado(salvo);
    } catch (err) {
      setErroCarga(
        err instanceof Error
          ? err.message
          : 'Não foi possível conectar aos dados do campeonato.'
      );
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    void carregarBootstrap();
  }, [carregarBootstrap]);

  // Salva automaticamente no localStorage a cada mudança de estado
  useEffect(() => {
    if (estado) {
      salvarEstadoLocal(estado);
    }
  }, [estado]);

  // Busca dados de uma rodada APENAS quando já revelada ou no clique de Avançar
  const buscarDadosRodada = useCallback(async (rodada: number): Promise<DadosRodadaRevelada> => {
    const arq = `/data/rodadas/rodada-${String(rodada).padStart(2, '0')}.json`;
    const resp = await fetch(arq);
    if (!resp.ok) {
      throw new Error(`Não foi possível carregar os dados da Rodada ${rodada}.`);
    }
    return (await resp.json()) as DadosRodadaRevelada;
  }, []);

  // Recarrega rodadas já concluídas caso não estejam em memória (ex.: após importar backup)
  useEffect(() => {
    if (!estado) return;
    const faltando = estado.historicoRodadas
      .map((h) => h.rodada)
      .filter((r) => !estado.rodadasReveladas[r]);
    if (faltando.length === 0) return;

    let cancelado = false;
    void (async () => {
      try {
        const resultados = await Promise.all(faltando.map((r) => buscarDadosRodada(r)));
        if (cancelado) return;
        setEstado((prev) => {
          if (!prev) return prev;
          const mapa = { ...prev.rodadasReveladas };
          for (const d of resultados) {
            mapa[d.rodada] = d;
          }
          return { ...prev, rodadasReveladas: mapa };
        });
      } catch {
        // Silencioso; usuário pode tentar novamente ao abrir o resultado
      }
    })();

    return () => {
      cancelado = true;
    };
  }, [estado?.historicoRodadas.length, buscarDadosRodada]);

  // Mapas rápidos em memória (<1ms)
  const clubesPorId = useMemo(
    () => new Map((bootstrap?.clubes ?? []).map((c) => [c.id, c])),
    [bootstrap]
  );
  const jogadoresPorId = useMemo(
    () => new Map((bootstrap?.jogadores ?? []).map((j) => [j.id, j])),
    [bootstrap]
  );
  const tecnicosPorId = useMemo(
    () => new Map((bootstrap?.tecnicos ?? []).map((t) => [t.id, t])),
    [bootstrap]
  );
  const posicaoPorJogador = useMemo(
    () => new Map((bootstrap?.jogadores ?? []).map((j) => [j.id, j.posicao])),
    [bootstrap]
  );

  // Entidades com preço e clube atuais para validação
  const jogadoresMercadoMap = useMemo(() => {
    const map = new Map<number, EntidadeMercadoResumo>();
    if (!bootstrap || !estado) return map;
    for (const j of bootstrap.jogadores) {
      map.set(j.id, {
        id: j.id,
        posicao: j.posicao,
        idClube: estado.clubesAtuaisJogadores[j.id] ?? j.idClubeInicial,
        precoAtual: estado.precosJogadores[j.id] ?? j.precoInicial,
      });
    }
    return map;
  }, [bootstrap, estado]);

  const tecnicosMercadoMap = useMemo(() => {
    const map = new Map<number, EntidadeMercadoResumo>();
    if (!bootstrap || !estado) return map;
    for (const t of bootstrap.tecnicos) {
      map.set(t.id, {
        id: t.id,
        idClube: estado.clubesAtuaisTecnicos[t.id] ?? t.idClubeInicial,
        precoAtual: estado.precosTecnicos[t.id] ?? t.precoInicial,
      });
    }
    return map;
  }, [bootstrap, estado]);

  // Médias em 2026 calculadas SOMENTE com rodadas já reveladas
  const { mediasReveladasJogadores, mediasReveladasTecnicos } = useMemo(() => {
    const somaJ: Record<number, number> = {};
    const cntJ: Record<number, number> = {};
    const somaT: Record<number, number> = {};
    const cntT: Record<number, number> = {};

    if (estado) {
      for (const rod of Object.values(estado.rodadasReveladas)) {
        for (const [idStr, p] of Object.entries(rod.pontuacoesJogadores)) {
          if (!p.jogou) continue;
          const id = Number(idStr);
          somaJ[id] = (somaJ[id] ?? 0) + p.total;
          cntJ[id] = (cntJ[id] ?? 0) + 1;
        }
        for (const [idStr, p] of Object.entries(rod.pontuacoesTecnicos)) {
          const id = Number(idStr);
          somaT[id] = (somaT[id] ?? 0) + p.total;
          cntT[id] = (cntT[id] ?? 0) + 1;
        }
      }
    }

    const medJ: Record<number, number> = {};
    for (const [idStr, s] of Object.entries(somaJ)) {
      const id = Number(idStr);
      medJ[id] = round2(s / (cntJ[id] ?? 1));
    }
    const medT: Record<number, number> = {};
    for (const [idStr, s] of Object.entries(somaT)) {
      const id = Number(idStr);
      medT[id] = round2(s / (cntT[id] ?? 1));
    }
    return { mediasReveladasJogadores: medJ, mediasReveladasTecnicos: medT };
  }, [estado]);

  // Classificação atual calculada SOMENTE com rodadas já reveladas
  const classificacaoAtual = useMemo(() => {
    if (!bootstrap || !estado) return [];
    const partidasReveladas = Object.values(estado.rodadasReveladas).flatMap((r) => r.partidas);
    return calcularClassificacao(bootstrap.clubes, partidasReveladas);
  }, [bootstrap, estado]);

  // Próximo adversário de cada clube na rodada atual (sem spoiler)
  const proximosConfrontos = useMemo(() => {
    if (!bootstrap || !estado) return new Map();
    const rod = Math.min(estado.rodadaAtual, APP_CONFIG.season.totalRounds);
    return mapearProximosConfrontos(bootstrap.agenda, rod, clubesPorId);
  }, [bootstrap, estado?.rodadaAtual, clubesPorId]);

  // Métricas financeiras e validação
  const { custoTotal, patrimonio, validacao } = useMemo(() => {
    if (!estado) {
      return {
        custoTotal: 0,
        patrimonio: APP_CONFIG.season.initialBudget,
        validacao: { valida: false, erros: [], custoTotal: 0, contagemPorClube: {} },
      };
    }
    const custo = calcularCustoEscalacao(
      estado.escalacaoAtual,
      estado.precosJogadores,
      estado.precosTecnicos
    );
    const pat = calcularPatrimonio(
      estado.caixa,
      estado.escalacaoAtual,
      estado.precosJogadores,
      estado.precosTecnicos
    );
    const val = validarEscalacao(
      estado.escalacaoAtual,
      pat,
      jogadoresMercadoMap,
      tecnicosMercadoMap
    );
    return { custoTotal: custo, patrimonio: pat, validacao: val };
  }, [estado, jogadoresMercadoMap, tecnicosMercadoMap]);

  // Ações de escalação
  const handleMudarFormacao = useCallback(
    (novaFormacao: FormacaoId) => {
      if (!estado || estado.confirmadaRodadaAtual) return;
      const { novaEscalacao, reembolso } = ajustarEscalacaoAoMudarFormacao(
        estado.escalacaoAtual,
        novaFormacao,
        posicaoPorJogador,
        FORMACOES[novaFormacao].vagas,
        estado.precosJogadores
      );
      setEstado({
        ...estado,
        caixa: round2(estado.caixa + reembolso),
        escalacaoAtual: novaEscalacao,
      });
    },
    [estado, posicaoPorJogador]
  );

  const handleEscalarJogador = useCallback(
    (idJogador: number, comoReserva: boolean) => {
      if (!estado || !bootstrap || estado.confirmadaRodadaAtual) return;
      const jog = jogadoresPorId.get(idJogador);
      if (!jog) return;

      const preco = estado.precosJogadores[idJogador] ?? jog.precoInicial;
      const esc = estado.escalacaoAtual;

      if (esc.titulares.includes(idJogador)) {
        mostrarToast(`${jog.nome} já está nos titulares.`, 'erro');
        return;
      }

      if (comoReserva) {
        const menorTit = menorPrecoTitularNaPosicao(esc, jog.posicao, jogadoresMercadoMap);
        if (menorTit === null) {
          mostrarToast(`Escale ao menos um titular de ${jog.posicao} antes do reserva.`, 'erro');
          return;
        }
        if (preco > menorTit + 0.001) {
          mostrarToast(
            `Reserva de ${jog.posicao} precisa custar até ${formatCurrency(menorTit, true)}.`,
            'erro'
          );
          return;
        }
        setEstado({
          ...estado,
          escalacaoAtual: {
            ...esc,
            reservas: { ...esc.reservas, [jog.posicao]: idJogador },
          },
        });
        mostrarToast(`${jog.nome} foi para o banco de reservas!`);
        return;
      }

      // Titular
      const vagasPos = FORMACOES[esc.formacao].vagas[jog.posicao];
      const atuaisNaPos = esc.titulares.filter(
        (id) => posicaoPorJogador.get(id) === jog.posicao
      ).length;
      if (atuaisNaPos >= vagasPos) {
        mostrarToast(`As ${vagasPos} vaga(s) de ${jog.posicao} já estão preenchidas.`, 'erro');
        return;
      }

      if (preco > estado.caixa + 0.001) {
        mostrarToast(
          `Saldo insuficiente! Faltam ${formatCurrency(round2(preco - estado.caixa), true)}.`,
          'erro'
        );
        return;
      }

      // Verifica limite de 5 do mesmo clube (titulares + técnico)
      const idClube = estado.clubesAtuaisJogadores[idJogador] ?? jog.idClubeInicial;
      let qtdClube = esc.titulares.filter(
        (id) => (estado.clubesAtuaisJogadores[id] ?? jogadoresPorId.get(id)?.idClubeInicial) === idClube
      ).length;
      if (
        esc.idTecnico !== null &&
        (estado.clubesAtuaisTecnicos[esc.idTecnico] ??
          tecnicosPorId.get(esc.idTecnico)?.idClubeInicial) === idClube
      ) {
        qtdClube += 1;
      }
      if (qtdClube >= APP_CONFIG.season.maxPerClub) {
        const nomeClube = clubesPorId.get(idClube)?.nome ?? 'este clube';
        mostrarToast(
          `Limite de ${APP_CONFIG.season.maxPerClub} nomes de ${nomeClube} atingido.`,
          'erro'
        );
        return;
      }

      // Se estava como reserva, remove do banco
      const novasReservas = { ...esc.reservas };
      if (novasReservas[jog.posicao] === idJogador) {
        delete novasReservas[jog.posicao];
      }

      // Se o novo titular ficou mais barato que o reserva atual da posição, remove o reserva incompatível
      const novosTitulares = [...esc.titulares, idJogador];
      const idResAtual = novasReservas[jog.posicao];
      if (idResAtual !== undefined) {
        const menorNovo = Math.min(
          ...novosTitulares
            .filter((id) => posicaoPorJogador.get(id) === jog.posicao)
            .map((id) => estado.precosJogadores[id] ?? 0)
        );
        if ((estado.precosJogadores[idResAtual] ?? 0) > menorNovo + 0.001) {
          delete novasReservas[jog.posicao];
        }
      }

      setEstado({
        ...estado,
        caixa: round2(estado.caixa - preco),
        escalacaoAtual: {
          ...esc,
          titulares: novosTitulares,
          reservas: novasReservas,
        },
      });
      mostrarToast(`${jog.nome} escalado!`);
    },
    [
      estado,
      bootstrap,
      jogadoresPorId,
      tecnicosPorId,
      clubesPorId,
      jogadoresMercadoMap,
      posicaoPorJogador,
      mostrarToast,
    ]
  );

  const handleRemoverJogador = useCallback(
    (idJogador: number) => {
      if (!estado || estado.confirmadaRodadaAtual) return;
      const esc = estado.escalacaoAtual;
      const jog = jogadoresPorId.get(idJogador);
      if (!jog) return;

      if (esc.titulares.includes(idJogador)) {
        const preco = estado.precosJogadores[idJogador] ?? jog.precoInicial;
        const novosTitulares = esc.titulares.filter((id) => id !== idJogador);
        const novasReservas = { ...esc.reservas };
        // Revalida teto do reserva
        const idRes = novasReservas[jog.posicao];
        if (idRes !== undefined) {
          const precosRest = novosTitulares
            .filter((id) => posicaoPorJogador.get(id) === jog.posicao)
            .map((id) => estado.precosJogadores[id] ?? 0);
          if (
            precosRest.length === 0 ||
            (estado.precosJogadores[idRes] ?? 0) > Math.min(...precosRest) + 0.001
          ) {
            delete novasReservas[jog.posicao];
          }
        }
        setEstado({
          ...estado,
          caixa: round2(estado.caixa + preco),
          escalacaoAtual: {
            ...esc,
            titulares: novosTitulares,
            reservas: novasReservas,
          },
        });
        return;
      }

      // Remove se for reserva
      if (esc.reservas[jog.posicao] === idJogador) {
        const novasReservas = { ...esc.reservas };
        delete novasReservas[jog.posicao];
        setEstado({
          ...estado,
          escalacaoAtual: { ...esc, reservas: novasReservas },
        });
      }
    },
    [estado, jogadoresPorId, posicaoPorJogador]
  );

  const handleRemoverReserva = useCallback(
    (pos: Posicao) => {
      if (!estado || estado.confirmadaRodadaAtual) return;
      const novasReservas = { ...estado.escalacaoAtual.reservas };
      delete novasReservas[pos];
      setEstado({
        ...estado,
        escalacaoAtual: { ...estado.escalacaoAtual, reservas: novasReservas },
      });
    },
    [estado]
  );

  const handleEscalarTecnico = useCallback(
    (idTecnico: number) => {
      if (!estado || estado.confirmadaRodadaAtual) return;
      const tec = tecnicosPorId.get(idTecnico);
      if (!tec) return;
      const esc = estado.escalacaoAtual;
      const reembolsoAnt =
        esc.idTecnico !== null ? (estado.precosTecnicos[esc.idTecnico] ?? 0) : 0;
      const caixaDisp = round2(estado.caixa + reembolsoAnt);
      const precoNovo = estado.precosTecnicos[idTecnico] ?? tec.precoInicial;

      if (precoNovo > caixaDisp + 0.001) {
        mostrarToast(
          `Saldo insuficiente para contratar ${tec.nome} (${formatCurrency(precoNovo, true)}).`,
          'erro'
        );
        return;
      }

      const idClube = estado.clubesAtuaisTecnicos[idTecnico] ?? tec.idClubeInicial;
      const qtdClube = esc.titulares.filter(
        (id) => (estado.clubesAtuaisJogadores[id] ?? jogadoresPorId.get(id)?.idClubeInicial) === idClube
      ).length;
      if (qtdClube >= APP_CONFIG.season.maxPerClub) {
        mostrarToast(
          `Limite de ${APP_CONFIG.season.maxPerClub} nomes do mesmo clube excedido com esse técnico.`,
          'erro'
        );
        return;
      }

      setEstado({
        ...estado,
        caixa: round2(caixaDisp - precoNovo),
        escalacaoAtual: { ...esc, idTecnico },
      });
      mostrarToast(`Técnico ${tec.nome} contratado!`);
    },
    [estado, tecnicosPorId, jogadoresPorId, mostrarToast]
  );

  const handleRemoverTecnico = useCallback(() => {
    if (!estado || estado.confirmadaRodadaAtual || estado.escalacaoAtual.idTecnico === null) {
      return;
    }
    const preco = estado.precosTecnicos[estado.escalacaoAtual.idTecnico] ?? 0;
    setEstado({
      ...estado,
      caixa: round2(estado.caixa + preco),
      escalacaoAtual: { ...estado.escalacaoAtual, idTecnico: null },
    });
  }, [estado]);

  const handleLimparTime = useCallback(() => {
    if (!estado || estado.confirmadaRodadaAtual) return;
    setEstado({
      ...estado,
      caixa: patrimonio,
      escalacaoAtual: {
        formacao: estado.escalacaoAtual.formacao,
        titulares: [],
        reservas: {},
        idTecnico: null,
      },
    });
    mostrarToast('Escalação limpa. Saldo devolvido ao caixa.');
  }, [estado, patrimonio, mostrarToast]);

  // Auto-escalação rápida (100% sem spoiler — usa apenas preços e médias conhecidas!)
  const handleAutoEscalar = useCallback(() => {
    if (!estado || !bootstrap || estado.confirmadaRodadaAtual) return;
    const formacao = estado.escalacaoAtual.formacao;
    const vagas = FORMACOES[formacao].vagas;
    let saldoRestante = patrimonio;
    const titulares: number[] = [];
    const contagemClube: Record<number, number> = {};

    // Ordena por custo-benefício moderado para montar time competitivo dentro do orçamento
    const vagasTotais = 12; // 11 + técnico
    let slotsFaltando = vagasTotais;

    for (const pos of POSICOES_ORDEM) {
      const qtd = vagas[pos];
      const candidatos = bootstrap.jogadores
        .filter((j) => j.posicao === pos)
        .map((j) => ({
          id: j.id,
          idClube: estado.clubesAtuaisJogadores[j.id] ?? j.idClubeInicial,
          preco: estado.precosJogadores[j.id] ?? j.precoInicial,
        }))
        .sort((a, b) => b.preco - a.preco);

      for (let i = 0; i < qtd; i++) {
        const reservaMinOutros = (slotsFaltando - 1) * 3.5;
        const tetoIdeal = Math.max(3.5, Math.min(saldoRestante - reservaMinOutros, saldoRestante / slotsFaltando * 1.35));
        const escolhido =
          candidatos.find(
            (c) =>
              !titulares.includes(c.id) &&
              (contagemClube[c.idClube] ?? 0) < APP_CONFIG.season.maxPerClub &&
              c.preco <= tetoIdeal
          ) ??
          [...candidatos]
            .reverse()
            .find(
              (c) =>
                !titulares.includes(c.id) &&
                (contagemClube[c.idClube] ?? 0) < APP_CONFIG.season.maxPerClub &&
                c.preco <= saldoRestante
            );

        if (escolhido) {
          titulares.push(escolhido.id);
          contagemClube[escolhido.idClube] = (contagemClube[escolhido.idClube] ?? 0) + 1;
          saldoRestante = round2(saldoRestante - escolhido.preco);
          slotsFaltando -= 1;
        }
      }
    }

    // Escolhe técnico dentro do saldo restante
    const tecsOrdenados = bootstrap.tecnicos
      .map((t) => ({
        id: t.id,
        idClube: estado.clubesAtuaisTecnicos[t.id] ?? t.idClubeInicial,
        preco: estado.precosTecnicos[t.id] ?? t.precoInicial,
      }))
      .sort((a, b) => b.preco - a.preco);

    const tecEscolhido =
      tecsOrdenados.find(
        (t) =>
          (contagemClube[t.idClube] ?? 0) < APP_CONFIG.season.maxPerClub &&
          t.preco <= saldoRestante
      ) ?? null;

    if (tecEscolhido) {
      saldoRestante = round2(saldoRestante - tecEscolhido.preco);
    }

    // Escolhe 1 reserva elegível por posição (mais caro possível <= titular mais barato)
    const reservas: Partial<Record<Posicao, number>> = {};
    for (const pos of POSICOES_ORDEM) {
      const precosPos = titulares
        .filter((id) => posicaoPorJogador.get(id) === pos)
        .map((id) => estado.precosJogadores[id] ?? 0);
      if (precosPos.length === 0) continue;
      const menorTit = Math.min(...precosPos);
      const melhorRes = bootstrap.jogadores
        .filter(
          (j) =>
            j.posicao === pos &&
            !titulares.includes(j.id) &&
            (estado.precosJogadores[j.id] ?? j.precoInicial) <= menorTit + 0.001
        )
        .sort(
          (a, b) =>
            (estado.precosJogadores[b.id] ?? b.precoInicial) -
            (estado.precosJogadores[a.id] ?? a.precoInicial)
        )[0];
      if (melhorRes) {
        reservas[pos] = melhorRes.id;
      }
    }

    setEstado({
      ...estado,
      caixa: saldoRestante,
      escalacaoAtual: {
        formacao,
        titulares,
        reservas,
        idTecnico: tecEscolhido?.id ?? null,
      },
    });
    mostrarToast('Sugestão montada dentro do seu orçamento! Ajuste como quiser.');
  }, [estado, bootstrap, patrimonio, posicaoPorJogador, mostrarToast]);

  const handleConfirmarEscalacao = useCallback(() => {
    if (!estado || !validacao.valida) return;
    setEstado({ ...estado, confirmadaRodadaAtual: true });
    mostrarToast(`Escalação da Rodada ${estado.rodadaAtual} confirmada! Clique em Avançar.`);
  }, [estado, validacao.valida, mostrarToast]);

  const handleAvancarRodada = useCallback(async () => {
    if (!estado || !bootstrap || !estado.confirmadaRodadaAtual) return;
    setCarregandoAvanco(true);
    try {
      const dadosRod = await buscarDadosRodada(estado.rodadaAtual);
      const { proximoEstado, resumoRodada } = processarRodadaRevelada(
        estado,
        dadosRod,
        bootstrap
      );
      setEstado(proximoEstado);
      setRodadaResultadoAberta(resumoRodada.rodada);
      setAba('resultado');
      window.scrollTo({ top: 0, behavior: 'smooth' });

      // Registra/consulta placar anônimo da comunidade na tabela dedicada do MotherDuck (se API ativa)
      void (async () => {
        try {
          let sessaoId = localStorage.getItem('resenha_fc_session_id');
          if (!sessaoId) {
            sessaoId = `u_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
            localStorage.setItem('resenha_fc_session_id', sessaoId);
          }
          const respCom = await fetch(`/api/rodadas/${resumoRodada.rodada}/pontuacao`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              idRegistro: `${sessaoId}_r${resumoRodada.rodada}`,
              pontos: resumoRodada.pontosTotal,
              patrimonio: resumoRodada.patrimonioDepois,
            }),
          });
          if (respCom.ok) {
            const payload = (await respCom.json()) as { pontuacoes?: number[] };
            if (Array.isArray(payload.pontuacoes)) {
              setUsuariosReaisPorRodada((prev) => ({
                ...prev,
                [resumoRodada.rodada]: payload.pontuacoes!,
              }));
            }
          }
        } catch {
          // Opcional — benchmark real da rodada já funciona 100% offline
        }
      })();
    } catch (err) {
      mostrarToast(
        err instanceof Error ? err.message : 'Erro ao carregar o resultado da rodada.',
        'erro'
      );
    } finally {
      setCarregandoAvanco(false);
    }
  }, [estado, bootstrap, buscarDadosRodada, mostrarToast]);

  const handleAbrirMercadoPosicao = useCallback(
    (pos: Posicao | 'TEC', isReserva = false, teto?: number) => {
      setFiltroPosicao(pos);
      setModoReserva(isReserva);
      setTetoPrecoReserva(teto);
      // Em telas pequenas, troca para a aba Mercado; no desktop o Mercado já fica ao lado
      if (window.innerWidth < 1024) {
        setAba('mercado');
      }
    },
    []
  );

  const handleExportar = useCallback(() => {
    if (!estado) return;
    const json = exportarProgressoJson(estado);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `progresso-rodada-${estado.rodadaAtual}.json`;
    a.click();
    URL.revokeObjectURL(url);
    mostrarToast('Arquivo de progresso baixado!');
  }, [estado, mostrarToast]);

  const handleImportar = useCallback(
    (texto: string) => {
      if (!bootstrap) return { ok: false, erro: 'Dados ainda não carregados.' };
      const res = validarImportacaoEstado(texto, bootstrap);
      if (!res.ok) return { ok: false, erro: res.erro };
      setEstado(res.estado);
      setAba('escalacao');
      mostrarToast(`Progresso restaurado na Rodada ${res.estado.rodadaAtual}!`);
      return { ok: true };
    },
    [bootstrap, mostrarToast]
  );

  const handleReiniciar = useCallback(() => {
    if (!bootstrap) return;
    const novo = criarEstadoInicial(bootstrap);
    setEstado(novo);
    setRodadaResultadoAberta(null);
    setAba('escalacao');
    mostrarToast('Temporada reiniciada na Rodada 1!');
  }, [bootstrap, mostrarToast]);

  const handleSalvarEdicaoJogador = useCallback(
    async (
      idJogador: number,
      nomeExibicao: string,
      posicaoExibicao: PosicaoDetalhada
    ): Promise<{ ok: boolean; erro?: string }> => {
      try {
        const resp = await fetch(`/api/jogadores/${idJogador}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ nomeExibicao, posicaoExibicao }),
        });
        if (!resp.ok) {
          const err = (await resp.json().catch(() => ({}))) as { detail?: string };
          const msg = err.detail ?? `Erro HTTP ${resp.status}`;
          mostrarToast(msg, 'erro');
          return { ok: false, erro: msg };
        }
        const data = (await resp.json()) as { edicao: EdicaoJogador };
        const proximoMapa = { ...edicoesJogadores, [idJogador]: data.edicao };
        setEdicoesJogadores(proximoMapa);
        setBootstrap((prev) => (prev ? aplicarEdicoesNoBootstrap(prev, proximoMapa) : prev));
        mostrarToast(`${nomeExibicao} (${posicaoExibicao}) salvo no banco!`);
        return { ok: true };
      } catch {
        mostrarToast('Não foi possível conectar à API local do banco.', 'erro');
        setApiAdminConectada(false);
        return { ok: false, erro: 'Falha de conexão com a API local.' };
      }
    },
    [edicoesJogadores, mostrarToast]
  );

  const handleRestaurarEdicaoJogador = useCallback(
    async (idJogador: number): Promise<{ ok: boolean; erro?: string }> => {
      try {
        const resp = await fetch(`/api/jogadores/${idJogador}`, { method: 'DELETE' });
        if (!resp.ok) {
          const msg = `Erro HTTP ${resp.status}`;
          mostrarToast(msg, 'erro');
          return { ok: false, erro: msg };
        }
        const proximoMapa = { ...edicoesJogadores };
        delete proximoMapa[idJogador];
        setEdicoesJogadores(proximoMapa);
        setBootstrap((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            jogadores: prev.jogadores.map((j) => {
              if (j.id !== idJogador) return j;
              const nomeOrig = j.nomeOriginal ?? j.nome;
              const posOrig = j.posicaoOriginal ?? j.posicao;
              return {
                ...j,
                nome: nomeOrig,
                posicao: posOrig,
                posicaoDetalhada: posOrig,
              };
            }),
          };
        });
        mostrarToast('Nome e posição originais restaurados!');
        return { ok: true };
      } catch {
        mostrarToast('Não foi possível conectar à API local do banco.', 'erro');
        setApiAdminConectada(false);
        return { ok: false, erro: 'Falha de conexão com a API local.' };
      }
    },
    [edicoesJogadores, mostrarToast]
  );

  if (carregando) {
    return <LoadingSkeleton />;
  }

  if (erroCarga || !bootstrap || !estado) {
    return (
      <div className="min-h-screen varzea-bg flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl border border-rose-500/30 bg-slate-900/90 p-6 text-center space-y-4 shadow-2xl">
          <AlertCircle className="h-12 w-12 text-rose-400 mx-auto" />
          <h1 className="text-lg font-black text-white">Ops! Não conseguimos entrar em campo</h1>
          <p className="text-sm text-slate-300">
            {erroCarga ?? 'Ocorreu um erro ao carregar os dados do campeonato.'}
          </p>
          <button
            type="button"
            onClick={() => void carregarBootstrap()}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-black text-slate-950 hover:bg-emerald-400"
          >
            <RefreshCw className="h-4 w-4" />
            Tentar novamente
          </button>
        </div>
      </div>
    );
  }

  const temporadaEncerrada = estado.rodadaAtual > APP_CONFIG.season.totalRounds;
  const resumoSelecionado =
    rodadaResultadoAberta !== null
      ? estado.historicoRodadas.find((h) => h.rodada === rodadaResultadoAberta)
      : estado.historicoRodadas[estado.historicoRodadas.length - 1];

  const navItens: Array<{ id: AbaId; rotulo: string; icone: typeof Shield; esconderDesktop?: boolean }> = [
    { id: 'escalacao', rotulo: 'Escalação', icone: Shield },
    { id: 'mercado', rotulo: 'Mercado', icone: ShoppingBag, esconderDesktop: true },
    { id: 'jogos', rotulo: 'Jogos', icone: Calendar },
    ...(estado.historicoRodadas.length > 0
      ? [{ id: 'resultado' as const, rotulo: 'Resultado', icone: Trophy }]
      : []),
    { id: 'historico', rotulo: 'Histórico', icone: History },
    { id: 'editar', rotulo: 'Editar', icone: PencilLine },
    { id: 'regras', rotulo: 'Regras', icone: BookOpen },
  ];

  const fichaJog = fichaJogadorId !== null ? jogadoresPorId.get(fichaJogadorId) : undefined;
  const fichaTec = fichaTecnicoId !== null ? tecnicosPorId.get(fichaTecnicoId) : undefined;

  return (
    <div className="min-h-screen varzea-bg pb-20 lg:pb-10">
      {/* Header fixo */}
      <header className="sticky top-0 z-30 border-b border-emerald-500/15 bg-[#07130E]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-3 sm:px-6 py-2.5">
          <button
            type="button"
            onClick={() => setAba('escalacao')}
            className="text-left focus:outline-none"
          >
            <BrandMark />
          </button>

          {/* Navegação desktop */}
          <nav className="hidden lg:flex items-center gap-1 rounded-2xl bg-white/5 p-1">
            {navItens
              .filter((n) => !n.esconderDesktop)
              .map((item) => {
                const Icone = item.icone;
                const ativo = aba === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setAba(item.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition-colors ${
                      ativo
                        ? 'bg-emerald-500 text-slate-950 shadow-sm'
                        : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Icone className="h-4 w-4" />
                    {item.rotulo}
                  </button>
                );
              })}
          </nav>

          {/* Status rápido da rodada e patrimônio */}
          <div className="flex items-center gap-2 tabular-nums">
            <span className="rounded-xl bg-amber-400/15 px-2.5 py-1.5 text-xs font-black text-amber-300 ring-1 ring-amber-400/35">
              {temporadaEncerrada
                ? 'Fim 2026'
                : `R${estado.rodadaAtual}/${APP_CONFIG.season.totalRounds}`}
            </span>
            <span className="hidden sm:inline-flex rounded-xl bg-emerald-500/15 px-2.5 py-1.5 text-xs font-black text-emerald-300 ring-1 ring-emerald-400/30">
              {formatCurrency(patrimonio, true)}
            </span>
          </div>
        </div>
      </header>

      {/* Conteúdo principal (sem AnimatePresence mode="wait" bloqueante para evitar tela travada) */}
      <main className="mx-auto max-w-7xl px-3 sm:px-6 pt-4 sm:pt-6">
        {aba === 'escalacao' && (
          <div>
            {temporadaEncerrada ? (
                <div className="rounded-3xl border border-amber-400/35 bg-gradient-to-br from-emerald-950 to-slate-950 p-6 sm:p-8 text-center space-y-4">
                  <Trophy className="h-14 w-14 text-amber-300 mx-auto" />
                  <h1 className="text-2xl sm:text-3xl font-black text-white">
                    Temporada 2026 encerrada!
                  </h1>
                  <p className="text-sm text-slate-300 max-w-lg mx-auto">
                    Você completou todas as 38 rodadas com{' '}
                    <strong className="text-emerald-300">
                      {estado.historicoRodadas
                        .reduce((a, h) => a + h.pontosTotal, 0)
                        .toFixed(2)
                        .replace('.', ',')}{' '}
                      pontos
                    </strong>{' '}
                    e patrimônio final de{' '}
                    <strong className="text-amber-300">{formatCurrency(patrimonio)}</strong>.
                  </p>
                  <div className="flex flex-wrap justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => setAba('historico')}
                      className="rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-black text-slate-950 hover:bg-emerald-400"
                    >
                      Ver histórico completo
                    </button>
                    <button
                      type="button"
                      onClick={handleReiniciar}
                      className="rounded-xl bg-white/10 px-5 py-2.5 text-sm font-bold text-white hover:bg-white/15"
                    >
                      Jogar novamente
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                  <div className="lg:col-span-7">
                    <PitchView
                      rodadaAtual={estado.rodadaAtual}
                      confirmada={estado.confirmadaRodadaAtual}
                      carregandoAvanco={carregandoAvanco}
                      escalacao={estado.escalacaoAtual}
                      caixa={estado.caixa}
                      patrimonio={patrimonio}
                      custoTotal={custoTotal}
                      validacao={validacao}
                      kValorizacao={bootstrap.calibracao.kValorizacao}
                      clubesPorId={clubesPorId}
                      proximosConfrontos={proximosConfrontos}
                      jogadoresPorId={jogadoresPorId}
                      tecnicosPorId={tecnicosPorId}
                      precosJogadores={estado.precosJogadores}
                      precosTecnicos={estado.precosTecnicos}
                      clubesAtuaisJogadores={estado.clubesAtuaisJogadores}
                      clubesAtuaisTecnicos={estado.clubesAtuaisTecnicos}
                      onMudarFormacao={handleMudarFormacao}
                      onAbrirMercadoPosicao={handleAbrirMercadoPosicao}
                      onRemoverTitular={handleRemoverJogador}
                      onRemoverReserva={handleRemoverReserva}
                      onRemoverTecnico={handleRemoverTecnico}
                      onDropJogador={(id, destino) =>
                        handleEscalarJogador(id, destino === 'reserva')
                      }
                      onDropTecnico={handleEscalarTecnico}
                      onAbrirFichaJogador={setFichaJogadorId}
                      onAbrirFichaTecnico={setFichaTecnicoId}
                      onLimparTime={handleLimparTime}
                      onAutoEscalar={handleAutoEscalar}
                      onConfirmarEscalacao={handleConfirmarEscalacao}
                      onAvancarRodada={() => void handleAvancarRodada()}
                    />
                  </div>

                  {/* Mercado lateral no computador (permite clicar ou arrastar) */}
                  <div className="hidden lg:block lg:col-span-5 lg:sticky lg:top-20">
                    <MarketPanel
                      confirmada={estado.confirmadaRodadaAtual}
                      modoReserva={modoReserva}
                      filtroPosicao={filtroPosicao}
                      tetoPrecoInicial={tetoPrecoReserva}
                      caixa={estado.caixa}
                      escalacao={estado.escalacaoAtual}
                      kValorizacao={bootstrap.calibracao.kValorizacao}
                      clubes={bootstrap.clubes}
                      clubesPorId={clubesPorId}
                      proximosConfrontos={proximosConfrontos}
                      jogadores={bootstrap.jogadores}
                      tecnicos={bootstrap.tecnicos}
                      precosJogadores={estado.precosJogadores}
                      precosTecnicos={estado.precosTecnicos}
                      ultimasVariacoesJogadores={estado.ultimasVariacoesJogadores}
                      ultimasVariacoesTecnicos={estado.ultimasVariacoesTecnicos}
                      clubesAtuaisJogadores={estado.clubesAtuaisJogadores}
                      clubesAtuaisTecnicos={estado.clubesAtuaisTecnicos}
                      mediasReveladasJogadores={mediasReveladasJogadores}
                      mediasReveladasTecnicos={mediasReveladasTecnicos}
                      onMudarFiltroPosicao={setFiltroPosicao}
                      onMudarModoReserva={setModoReserva}
                      onEscalarJogador={handleEscalarJogador}
                      onRemoverJogador={handleRemoverJogador}
                      onEscalarTecnico={handleEscalarTecnico}
                      onRemoverTecnico={handleRemoverTecnico}
                      onAbrirFichaJogador={setFichaJogadorId}
                      onAbrirFichaTecnico={setFichaTecnicoId}
                    />
                  </div>
                </div>
              )}
          </div>
        )}

        {aba === 'mercado' && (
          <div>
            <MarketPanel
              confirmada={estado.confirmadaRodadaAtual}
              modoReserva={modoReserva}
              filtroPosicao={filtroPosicao}
              tetoPrecoInicial={tetoPrecoReserva}
              caixa={estado.caixa}
              escalacao={estado.escalacaoAtual}
              kValorizacao={bootstrap.calibracao.kValorizacao}
              clubes={bootstrap.clubes}
              clubesPorId={clubesPorId}
              proximosConfrontos={proximosConfrontos}
              jogadores={bootstrap.jogadores}
              tecnicos={bootstrap.tecnicos}
              precosJogadores={estado.precosJogadores}
              precosTecnicos={estado.precosTecnicos}
              ultimasVariacoesJogadores={estado.ultimasVariacoesJogadores}
              ultimasVariacoesTecnicos={estado.ultimasVariacoesTecnicos}
              clubesAtuaisJogadores={estado.clubesAtuaisJogadores}
              clubesAtuaisTecnicos={estado.clubesAtuaisTecnicos}
              mediasReveladasJogadores={mediasReveladasJogadores}
              mediasReveladasTecnicos={mediasReveladasTecnicos}
              onMudarFiltroPosicao={setFiltroPosicao}
              onMudarModoReserva={setModoReserva}
              onEscalarJogador={handleEscalarJogador}
              onRemoverJogador={handleRemoverJogador}
              onEscalarTecnico={handleEscalarTecnico}
              onRemoverTecnico={handleRemoverTecnico}
              onAbrirFichaJogador={setFichaJogadorId}
              onAbrirFichaTecnico={setFichaTecnicoId}
            />
          </div>
        )}

        {aba === 'jogos' && (
          <div>
            <MatchesTab
              rodadaAtual={estado.rodadaAtual}
              agenda={bootstrap.agenda}
              rodadasReveladas={estado.rodadasReveladas}
              clubesPorId={clubesPorId}
              classificacaoAtual={classificacaoAtual}
              tabelaFinal2025={bootstrap.tabelaFinal2025}
            />
          </div>
        )}

        {aba === 'resultado' && resumoSelecionado && (
          <div>
            <RoundResultView
              resumo={resumoSelecionado}
              historicoCompleto={estado.historicoRodadas}
              dadosRodada={estado.rodadasReveladas[resumoSelecionado.rodada]}
              usuariosReaisRodada={usuariosReaisPorRodada[resumoSelecionado.rodada]}
              clubesPorId={clubesPorId}
              jogadoresPorId={jogadoresPorId}
              tecnicosPorId={tecnicosPorId}
              ehRodadaRecente={
                resumoSelecionado.rodada ===
                estado.historicoRodadas[estado.historicoRodadas.length - 1]?.rodada
              }
              onIrProximaRodada={() => {
                setAba(temporadaEncerrada ? 'historico' : 'escalacao');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onAbrirFichaJogador={setFichaJogadorId}
            />
          </div>
        )}

        {aba === 'historico' && (
          <div>
            <HistoryTab
              historico={estado.historicoRodadas}
              patrimonioAtual={patrimonio}
              onVerRodada={(r) => {
                setRodadaResultadoAberta(r);
                setAba('resultado');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onExportar={handleExportar}
              onImportar={handleImportar}
              onReiniciar={handleReiniciar}
            />
          </div>
        )}

        {aba === 'editar' && (
          <div>
            <EditorJogadoresTab
              jogadores={bootstrap.jogadores}
              clubes={bootstrap.clubes}
              clubesPorId={clubesPorId}
              clubesAtuaisJogadores={estado.clubesAtuaisJogadores}
              edicoesSalvas={edicoesJogadores}
              apiConectada={apiAdminConectada}
              onSalvarEdicao={handleSalvarEdicaoJogador}
              onRestaurarEdicao={handleRestaurarEdicaoJogador}
              onReconectarApi={() => void carregarEdicoesApi()}
            />
          </div>
        )}

        {aba === 'regras' && (
          <div>
            <RulesTab
              fatorSerieB={bootstrap.calibracao.fatorSerieB}
              kValorizacao={bootstrap.calibracao.kValorizacao}
            />
          </div>
        )}
      </main>

      {/* Barra inferior mobile */}
      <nav className="fixed bottom-0 inset-x-0 z-30 lg:hidden border-t border-white/10 bg-[#07130E]/95 backdrop-blur-md">
        <div className="flex items-center justify-around px-1 py-1.5">
          {navItens.map((item) => {
            const Icone = item.icone;
            const ativo = aba === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setAba(item.id)}
                className={`flex flex-col items-center gap-0.5 rounded-xl px-2.5 py-1 text-[10px] font-extrabold transition-colors ${
                  ativo ? 'text-amber-300' : 'text-slate-400'
                }`}
              >
                <Icone className="h-4 w-4" />
                <span>{item.rotulo}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modal de Ficha do Jogador ou Técnico */}
      <AnimatePresence>
        {(fichaJog || fichaTec) && (
          <PlayerModal
            jogador={fichaJog}
            tecnico={fichaTec}
            clube={
              fichaJog
                ? clubesPorId.get(
                    estado.clubesAtuaisJogadores[fichaJog.id] ?? fichaJog.idClubeInicial
                  )
                : fichaTec
                  ? clubesPorId.get(
                      estado.clubesAtuaisTecnicos[fichaTec.id] ?? fichaTec.idClubeInicial
                    )
                  : undefined
            }
            proximoConfronto={
              fichaJog
                ? proximosConfrontos.get(
                    estado.clubesAtuaisJogadores[fichaJog.id] ?? fichaJog.idClubeInicial
                  )
                : fichaTec
                  ? proximosConfrontos.get(
                      estado.clubesAtuaisTecnicos[fichaTec.id] ?? fichaTec.idClubeInicial
                    )
                  : undefined
            }
            precoAtual={
              fichaJog
                ? (estado.precosJogadores[fichaJog.id] ?? fichaJog.precoInicial)
                : fichaTec
                  ? (estado.precosTecnicos[fichaTec.id] ?? fichaTec.precoInicial)
                  : 0
            }
            kValorizacao={bootstrap.calibracao.kValorizacao}
            rodadasReveladas={estado.rodadasReveladas}
            onClose={() => {
              setFichaJogadorId(null);
              setFichaTecnicoId(null);
            }}
          />
        )}
      </AnimatePresence>

      {/* Toast flutuante */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className={`fixed bottom-18 lg:bottom-6 right-4 z-50 rounded-2xl px-4 py-2.5 text-xs font-extrabold shadow-xl ring-1 ${
              toast.tipo === 'erro'
                ? 'bg-rose-950/95 text-rose-100 ring-rose-500/50'
                : 'bg-emerald-950/95 text-emerald-100 ring-emerald-400/50'
            }`}
          >
            {toast.texto}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
