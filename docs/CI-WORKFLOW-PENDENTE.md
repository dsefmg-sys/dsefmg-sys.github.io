# CI pendente — workflow pronto, falta permissão para gravar

## Estado

O CI **ainda não está ativo**: em 01/01/2027 a tentativa de gravar
`.github/workflows/ci.yml` retornou `403 Resource not accessible by
integration`. O app do Muse no GitHub não tem a permissão **Workflows**
(necessária para criar/alterar arquivos em `.github/workflows/`); os demais
arquivos desta padronização (Dependabot, docs) gravaram normalmente.

## Como ativar (escolha uma)

1. **Conceder a permissão ao app** (recomendado, resolve para todos os
   repos): GitHub → Settings → Applications → Muse → permissões do
   repositório → **Workflows: Read and write** → salvar. Depois peça ao
   Muse para gravar o `ci.yml` abaixo e apagar este arquivo.
2. **Criar pela interface**: GitHub → repositório → Add file → Create new
   file → nome `.github/workflows/ci.yml` → cole o conteúdo abaixo →
   commit na branch `chore/padronizacao-fase2` (ou direto na `main`).
   Depois apague este arquivo.

## Conteúdo exato de `.github/workflows/ci.yml`

```yaml
name: CI

on:
  push:
    branches: [main]
    paths-ignore:
      - "docs/**"
      - "**/*.md"
  pull_request:
    paths-ignore:
      - "docs/**"
      - "**/*.md"

permissions:
  contents: read

concurrency:
  group: ci-${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true

jobs:
  ci:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - name: Gitleaks (segredos)
        uses: gitleaks/gitleaks-action@v2
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
```

## Desenho (Fase 2, orçamento US$ 0)

1 job só, push na `main` + pull request, `concurrency` cancelando a
execução anterior, timeout de 10 minutos, `paths-ignore` para `docs/**`
e `*.md`. Repositório público: Actions ilimitado nos runners padrão.
