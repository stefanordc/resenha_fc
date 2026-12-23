import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { APP_CONFIG } from '../config/appConfig';
import type { Clube, PosicaoDetalhada } from '../engine';

export function BrandMark({ compact = false }: { compact?: boolean }) {
  const { logo, name, tagline } = APP_CONFIG;
  return (
    <div className="flex items-center gap-2.5 select-none">
      <motion.div
        whileHover={{ rotate: -4, scale: 1.05 }}
        transition={{ type: 'spring', stiffness: 360, damping: 20 }}
        className="relative flex h-10 w-10 shrink-0 items-center justify-center"
        aria-label={logo.ariaLabel}
      >
        <svg viewBox="0 0 48 48" className="h-10 w-10 drop-shadow-md" aria-hidden="true">
          <defs>
            <linearGradient id="brandShieldGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={logo.primaryColor} />
              <stop offset="100%" stopColor="#0D5E2F" />
            </linearGradient>
          </defs>
          <path
            d="M24 3 L42 10 V24 C42 34.5 34.5 41.5 24 45 C13.5 41.5 6 34.5 6 24 V10 Z"
            fill="url(#brandShieldGrad)"
            stroke={logo.accentColor}
            strokeWidth="2.5"
          />
          <path d="M12 16 L36 16" stroke={logo.accentColor} strokeWidth="2" opacity="0.85" />
          <text
            x="24"
            y="32"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="15"
            fontWeight="900"
            fontFamily="system-ui, sans-serif"
            letterSpacing="-0.5"
          >
            {logo.initials}
          </text>
        </svg>
      </motion.div>
      <div className="leading-tight">
        <div className="text-base sm:text-lg font-black tracking-tight text-white">
          {name}
        </div>
        {!compact && (
          <div className="hidden sm:block text-[11px] font-medium text-emerald-300/80">
            {tagline}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Escudo do clube vindo da tabela `clubes` (`url_escudo`), com fallback seguro caso a imagem falhe.
 */
export function ClubBadge({
  clube,
  size = 'md',
}: {
  clube?: Clube;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}) {
  const [imgErro, setImgErro] = useState(false);

  useEffect(() => {
    setImgErro(false);
  }, [clube?.urlEscudo]);

  const dims =
    size === 'xs'
      ? 'h-5 w-5 text-[8px]'
      : size === 'sm'
        ? 'h-7 w-7 text-[9px]'
        : size === 'lg'
          ? 'h-11 w-11 text-xs'
          : 'h-8 w-8 text-[10px]';

  if (clube?.urlEscudo && !imgErro) {
    return (
      <span
        title={clube.nome}
        className={`relative inline-flex shrink-0 items-center justify-center rounded-lg bg-white/95 p-0.5 shadow-sm ring-1 ring-white/20 overflow-hidden select-none ${dims}`}
      >
        <img
          src={clube.urlEscudo}
          alt={clube.nome}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgErro(true)}
          className="h-full w-full object-contain"
        />
      </span>
    );
  }

  const primary = clube?.corPrimaria ?? '#16A34A';
  const secondary = clube?.corSecundaria ?? '#F8FAFC';
  const sigla = clube?.sigla ?? '---';

  return (
    <span
      title={clube?.nome}
      className={`relative inline-flex shrink-0 items-center justify-center rounded-lg font-black tracking-tighter shadow-sm ring-1 ring-white/20 overflow-hidden select-none ${dims}`}
      style={{
        background: `linear-gradient(135deg, ${primary} 55%, ${secondary} 55%)`,
      }}
    >
      <span className="rounded px-0.5 py-px bg-black/55 text-white leading-none backdrop-blur-[1px]">
        {sigla}
      </span>
    </span>
  );
}

function iniciaisNome(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return '?';
  if (partes.length === 1) return partes[0]!.slice(0, 2).toUpperCase();
  return `${partes[0]![0] ?? ''}${partes[partes.length - 1]![0] ?? ''}`.toUpperCase();
}

/**
 * Foto do jogador ou técnico vinda da tabela `jogadores` (`url_foto`), com escudo do clube opcional no canto.
 */
export function PersonAvatar({
  nome,
  urlFoto,
  clube,
  size = 'md',
}: {
  nome: string;
  urlFoto?: string | null;
  clube?: Clube;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}) {
  const [imgErro, setImgErro] = useState(false);

  useEffect(() => {
    setImgErro(false);
  }, [urlFoto]);

  const boxDims =
    size === 'sm'
      ? 'h-8 w-8 text-[10px]'
      : size === 'lg'
        ? 'h-12 w-12 text-xs'
        : size === 'xl'
          ? 'h-16 w-16 text-base'
          : 'h-10 w-10 text-xs';

  const shieldDims =
    size === 'sm'
      ? 'h-4 w-4'
      : size === 'xl'
        ? 'h-6 w-6'
        : 'h-4.5 w-4.5';

  return (
    <div className="relative inline-flex shrink-0 select-none">
      <div
        className={`flex items-center justify-center rounded-full bg-slate-800 ring-2 ring-white/20 overflow-hidden shadow-md ${boxDims}`}
      >
        {urlFoto && !imgErro ? (
          <img
            src={urlFoto}
            alt={nome}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgErro(true)}
            className="h-full w-full object-cover object-top bg-slate-800"
          />
        ) : (
          <span className="font-black text-emerald-200 tracking-tight">
            {iniciaisNome(nome)}
          </span>
        )}
      </div>

      {clube?.urlEscudo && (
        <span
          title={clube.nome}
          className={`absolute -bottom-0.5 -right-1 flex items-center justify-center rounded-full bg-white p-0.5 shadow ring-1 ring-slate-900 ${shieldDims}`}
        >
          <img
            src={clube.urlEscudo}
            alt={clube.nome}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="h-full w-full object-contain"
          />
        </span>
      )}
    </div>
  );
}

const POS_STYLES: Record<PosicaoDetalhada | 'TEC', string> = {
  GOL: 'bg-amber-500/20 text-amber-300 ring-amber-400/40',
  DEF: 'bg-sky-500/20 text-sky-300 ring-sky-400/40',
  LAT: 'bg-cyan-500/20 text-cyan-300 ring-cyan-400/40',
  ZAG: 'bg-indigo-500/20 text-indigo-300 ring-indigo-400/40',
  MEI: 'bg-emerald-500/20 text-emerald-300 ring-emerald-400/40',
  ATA: 'bg-orange-500/20 text-orange-300 ring-orange-400/40',
  TEC: 'bg-purple-500/20 text-purple-300 ring-purple-400/40',
};

export function PosicaoBadge({ pos }: { pos: PosicaoDetalhada | 'TEC' }) {
  return (
    <span
      className={`inline-flex items-center justify-center rounded-md px-1.5 py-0.5 text-[10px] font-extrabold tracking-wide ring-1 ${POS_STYLES[pos]}`}
    >
      {pos}
    </span>
  );
}

export function VariacaoBadge({ valor }: { valor: number }) {
  if (Math.abs(valor) < 0.005) {
    return (
      <span className="inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-semibold text-slate-400 bg-slate-800/70 tabular-nums">
        0,00
      </span>
    );
  }
  const positivo = valor > 0;
  return (
    <span
      className={`inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
        positivo
          ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/30'
          : 'bg-rose-500/20 text-rose-300 ring-1 ring-rose-400/30'
      }`}
    >
      {positivo ? '▲ +' : '▼ '}
      {valor.toFixed(2).replace('.', ',')}
    </span>
  );
}
