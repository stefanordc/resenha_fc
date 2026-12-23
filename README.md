# Fantasy Brasileirão 2026 (Série A)

Projeto independente (repositório e site próprios), construído com **React, TypeScript, Vite, Tailwind CSS e Framer Motion**, pronto para publicação na Vercel.

- Marca, moeda, logo e parâmetros de pontuação/valorização ficam concentrados exclusivamente em `src/config/appConfig.ts`.
- Acesso ao banco MotherDuck é **100% somente leitura** via script offline (`scripts/exportar_dados.py`, lendo `.env` local); nenhum token ou credencial vai para o navegador ou repositório.
- Sistema **sem spoiler**: `public/data/bootstrap.json` contém apenas agenda, clubes, histórico pré-2026 e preços iniciais; cada `public/data/rodadas/rodada-XX.json` só é buscado após confirmar a escalação daquela rodada.

## Como rodar no Linux (bash)

```bash
cd resenha_fc
npm install

# Terminal 1 — servidor web (http://127.0.0.1:5173/)
npm run dev

# Terminal 2 — API local para salvar edições na tabela `resenha_fc_jogadores` do MotherDuck
npm run api
```

Abra no navegador: `http://127.0.0.1:5173/` (ou `http://localhost:5173/`).

## Comandos úteis

```bash
# Rodar testes automatizados (pontuação, preços, reservas, anti-spoiler)
npm test

# Simular as 38 rodadas de 2026 e conferir calibração de preços
npm run simular:precos

# Re-exportar os dados do MotherDuck (somente leitura, usa .env local com MOTHERDUCK_TOKEN)
npm run sync:db

# Gerar build de produção (pronto para Vercel)
npm run build
```

## Publicação na Vercel (site próprio)

1. Crie um repositório Git separado para a pasta `resenha_fc`.
2. Importe esse repositório na Vercel:
   - **Framework Preset:** Vite
   - **Root Directory:** `./`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Não é necessário configurar variáveis de ambiente na Vercel (os dados pré-processados estão em `public/data/` e o token do MotherDuck fica só na sua máquina).
