# ONDA 6 — ETAPA 7: declarações backend

As 35 declarações backend do PLAN §4.5.1–§4.5.6 foram conferidas em 84 âncoras vivas e alinhadas ao contrato atual.

O [registro por ID](onda6-etapa7-declaracoes.json) traz `arquivo:linha`, trecho e comando de conferência para cada alvo; `node .../onda6-etapa7-conferir.cjs` saiu 0 e atualizou o roster somente depois de achar todas as âncoras. O item A77 alterou a ADR-0028 ainda **Proposta**, registrando que a ADR-0035 aceita acrescentou estado à regra de agregação; o corpo aceito da ADR-0035 permaneceu intacto. A103 entrou como F25 na tabela do PROMPT ativo de afinidade, sem executar essa frente.

`node --check` saiu 0 para os JS alcançados. `node test/lib/test-ia-conversa.js` saiu 0 (82 casos), cobrindo a asserção de `model_name` em todas as operações do mapa `porTeto`; `npm.cmd run lint` saiu 0. As cinco operações `GENERATION` do registry têm filtro estrito; `ai.ping` está fora. O CSN foi compilado com o comando da linha de base, `npx.cmd cds compile db/schema.cds --to csn` via `cmd.exe`, exit 0 e SHA-256 `752870cb15cc08ead045896fd57b63bbb0bab6668a566a05c838d418ef15761f`, igual ao original.

O lint intermediário apontou apenas a âncora de `JANITOR_GRACE_MINUTES` deslocada pelo comentário novo em `janitor.js`; `docs/runtime/ENVIRONMENT_PARAMS.md` foi re-medido para a linha 71 e o lint voltou a sair 0. Não houve mudança de entidade, shape, action ou lógica de produto; A141 atualizou o WARN para o fallback real de plano desconhecido.
