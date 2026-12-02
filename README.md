# Manuais do e-SUS APS

Todos os manuais oficiais do e-SUS APS em PDF, organizados por assunto e prontos para imprimir.

**Site:** https://esus-aps-manuais.vercel.app
**Fonte:** https://sisaps.saude.gov.br/sistemas/esusaps/docs/manual/

## Como funciona

1. O GitHub Actions (`.github/workflows/update.yml`) abre o site oficial, percorre os manuais na ordem do menu e imprime cada página em PDF com o Chrome headless.
2. Monta `manuais-e-SUS-APS.zip`, o `index.json` e a capa, e publica tudo na release `latest`.
3. Um commit em `site/version.json` avisa a Vercel, que baixa a release e publica o site novo.

Roda toda segunda-feira às 3h (Brasília) e também pelo botão **Atualizar** no site.
Como o pacote é regerado a partir da fonte oficial, o site sempre reflete a versão mais recente dos manuais.

## Estrutura

    site/                 interface (HTML, CSS, JS puro, sem build)
    api/atualizar.js      status e disparo da atualização (Vercel Function)
    scripts/build.mjs     build da Vercel: baixa a release e monta o site
    tools/gen.mjs         crawler + renderizador dos PDFs
    tools/pack.mjs        index.json, zip e capa
    .github/workflows/    pipeline semanal

## Rodando localmente

    npm ci
    npm ci --prefix tools
    node tools/gen.mjs build/out          # ~6 min, 76 documentos
    node tools/pack.mjs build/out build/dist
    node scripts/build.mjs
    npx serve site

Conteúdo do Ministério da Saúde. Este projeto apenas reorganiza os arquivos para facilitar a impressão.
