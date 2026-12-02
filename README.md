# Manuais do e-SUS APS

Site que junta os manuais oficiais do e-SUS APS (Ministério da Saúde) em PDF,
organizados por assunto e prontos para imprimir.

- **Site:** https://esus-aps-manuais.vercel.app
- **Fonte:** https://sisaps.saude.gov.br/sistemas/esusaps/docs/manual/

## Como funciona

1. O robô do GitHub Actions (`.github/workflows/update.yml`) abre o site oficial,
   percorre todos os manuais na ordem do menu lateral e imprime cada página em PDF (Chrome headless).
2. Monta o pacote `manuais-e-SUS-APS.zip` e publica na release `latest` deste repositório.
3. A Vercel, a cada deploy, baixa esse pacote, extrai os PDFs e serve o site com eles.

Roda automaticamente toda segunda-feira e também pelo botão **Run workflow** na aba Actions.

## Estrutura

    site/            interface (HTML/CSS/JS puro)
    tools/           gerador (gen.mjs), CSS de impressão, empacotador (pack.mjs)
    scripts/build.mjs  build da Vercel: baixa a release e monta o site
    .github/workflows/update.yml

## Rodar localmente

    npm ci --prefix tools
    node tools/gen.mjs build/out          # baixa e gera os PDFs (~15 min)
    node tools/pack.mjs build/out build/dist
    node scripts/build.mjs                # monta site/ a partir da release
    npx serve site

Uso pessoal/educacional. Todo o conteúdo é do Ministério da Saúde.
