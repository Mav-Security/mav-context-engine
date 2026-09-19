# Onda 6 — etapa 10: publicação da evidência

Publicação navegável das evidências acumuladas, dos rosters e das mutações da onda final.

## Resultado

- A [navegação das ondas 0–6](onda6-evidencias-ondas-0-a-6.md) liga cada etapa às saídas integrais, aos vereditos observados e ao hash original do CSN.
- O [roster de execução](onda6-roster-execucao.md) cobre 20 normas, 72 declarações e as 10 mutações efetivamente executadas, com mutante reprovado e controle restaurado aprovado.
- Os arquivos brutos permaneceram no anexo; resultados ausentes não foram inferidos de previsões do PLAN.
- A armadilha de captura de stdout em UTF-16LE no Windows PowerShell foi comprovada pelos dois logs da etapa 8, corrigida nos artefatos e registrada em [pitfalls §7.6](../../../standards/pitfalls.md#76-redirecionamento-do-windows-powershell-pode-gravar-stdout-em-utf-16le).

## Validação

`npm.cmd run gen:index` e `npm.cmd run lint:docs` foram executados após a publicação. A [saída integral final de lint documental](onda6-etapa10-lint-docs.txt) registra `exit=0`.
