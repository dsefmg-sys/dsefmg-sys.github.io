# Ruleset da `main` — pronto para aplicar (ainda NÃO aplicado)

## Estado

O ruleset **não foi aplicado** por esta automação: o conector GitHub (MCP)
usado pelo Muse não expõe ferramenta de rulesets/branch protection
(conferido no catálogo de ferramentas em 01/01/2027). Este arquivo deixa o
comando pronto para o dono rodar uma vez, na própria máquina, com o
`gh` autenticado como dono do repositório. Nada aqui exige PR.

## O que o ruleset faz

- Bloqueia **force-push** (`non_fast_forward`) na `main`.
- Bloqueia **deleção** da `main` (`deletion`).
- **Não** exige pull request, aprovação nem status check — o dono é solo e
  continua podendo commitar direto na `main`.
- Repositório público: ruleset é grátis.

## Aplicar (uma vez)

Pré-requisito: `gh auth status` mostrando a conta dona (`dsefmg-sys`).

```bash
gh api -X POST repos/dsefmg-sys/dsefmg-sys.github.io/rulesets --input - <<'JSON'
{
  "name": "main-protegida",
  "target": "branch",
  "enforcement": "active",
  "conditions": {
    "ref_name": {
      "include": ["refs/heads/main"],
      "exclude": []
    }
  },
  "rules": [
    { "type": "deletion" },
    { "type": "non_fast_forward" }
  ]
}
JSON
```

Se responder que já existe um ruleset com esse nome, ele já foi aplicado —
confira antes de criar outro (evita duplicar).

## Conferir

```bash
gh api repos/dsefmg-sys/dsefmg-sys.github.io/rulesets
```

Esperado: um item `main-protegida`, `enforcement: "active"`, com as regras
`deletion` e `non_fast_forward` — e nenhuma regra `pull_request`.

Alternativa sem terminal: GitHub → repositório → Settings → Rules →
Rulesets → New branch ruleset, alvo `main`, marcando só
"Restrict deletions" e "Block force pushes".

## Desfazer (se um dia precisar)

```bash
gh api repos/dsefmg-sys/dsefmg-sys.github.io/rulesets          # pegue o "id" do main-protegida
gh api -X DELETE repos/dsefmg-sys/dsefmg-sys.github.io/rulesets/<id>
```
