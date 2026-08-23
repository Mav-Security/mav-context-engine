# ADR-0009 — Extração com artefato dual e retenção por tier

Cada extração produz dois artefatos da mesma execução — planilha classificada ao auditor e NDJSON bruto à máquina — retenção própria por tier e registry-first.

## Contexto

A extração serve a dois consumidores com necessidades opostas: o **humano** (auditor/operador), que precisa de planilha abrível, classificada e de vida curta; e o **pilar Analyze**, cujo insumo é o evento bruto íntegro, em volume, com vida longa. Um único artefato não atende os dois: planilha truncada/estilizada não é fonte íntegra de treino, e NDJSON não é evidência que um auditor abre. O padrão dual traz duas armadilhas próprias: upload antes do registro deixa bytes órfãos no armazenamento, e retenção única mata o artefato de vida longa antes de ele existir em volume.

## Decisão

1. **Toda execução de extração materializa dois artefatos** sob o mesmo prefixo de tenant: XLSX classificado (`EVIDENCE_XLSX`, tier **evidência**) e NDJSON gzip bruto normalizado (`CORPUS_NDJSON`, tier **bruto**).
2. **Retenção por tier**, com `expiresAt` **obrigatório em todo objeto**, calculado pelo tipo: evidência = retenção curta (default de plataforma); bruto = knob próprio do tenant, opt-in, contabilizado em quota e metering.
3. **Registry-first:** o objeto é catalogado no `ObjectRegistry` **antes do primeiro byte**; falha de registro **aborta o job**; sweep de reconciliação remove órfãos preservando jobs vivos.
4. **Histórico real por execução**: cada extração é uma linha de `Extractions` com chaves próprias — **nada sobrescreve nada** (política de unicidade vive no service, não na chave — ADR-0016).
5. Acima do teto de linhas, o XLSX sai particionado; acima do teto absoluto, é omitido com motivo tipado — **o NDJSON bruto sempre existe**.

## Alternativas rejeitadas

### Só planilha (extração "para humanos")

- **Descrição:** materializar apenas o XLSX.
- **Motivo da rejeição:** mata o pilar Analyze na raiz — planilha truncada/formatada não é fonte íntegra para treino nem para reprocessamento.

### Só bruto (extração "para máquinas")

- **Descrição:** materializar apenas o NDJSON.
- **Motivo da rejeição:** o caso de uso nº 1 (evidência de auditoria que o cliente abre) morre; converter sob demanda recriaria o pipeline de classificação fora do lugar.

### Retenção única para os dois artefatos

- **Descrição:** um `expiresAt` por execução.
- **Motivo da rejeição:** com a retenção da evidência, o artefato bruto expira antes de existir em volume; com a do bruto, a evidência sensível fica exposta por meses sem necessidade.

## Consequências

### Positivas

- Evidência e artefato bruto nascem do mesmo ciclo — sem pipeline de dados paralelo.
- Custo de storage controlável por tenant (quota + tier + metering).

### Negativas e custos aceitos

- Dobro de objetos por execução e ciclo de vida mais complexo (dois tiers, janitor + expurgo como únicos apagadores) — coberto por testes dedicados de tier e reconciliação.
- O tier bruto é opt-in: sem adesão do tenant, o aprendizado de máquina do pilar Analyze não tem volume — custo aceito, com a adesão tratada como cadência própria do pilar.

## Status

Aceita — 2026-08-06. *(Proveniência: PLAN master P11/§2.2/L2/L6; materializada pela frente F0.)*

- **2026-08-21** — Normalização editorial para a forma "ADR é princípio" (AGENTS.md 12c): estado de projeto, datas, medições, âncoras de código e referências a artefatos de processo saíram do corpo — passam a viver nos PLANs que materializam a decisão. **Nenhuma definição funcional mudou**: decisão, alternativas e consequências permanecem as mesmas.

## Observações

- **2026-08-19** — A F6b (`PLAN_CTX_ARQUIVO_RETENCAO`) dá ao `ObjectRegistry` um **segundo produtor**, sem alterar nenhuma decisão desta ADR. O artefato dual continua sendo o que uma *extração* produz; o novo `ARCHIVE_NDJSON` nasce do arquivamento **contínuo**, não de um pedido, e por isso tem `extraction` **nulo** (o registro ganhou `source`, `windowFrom`, `windowTo` e `recordCount` para identificá-lo). Três pontos desta ADR seguem valendo tal e qual, e é por isso que o arquivo entrou no ledger existente em vez de um paralelo: **registry-first** (catalogar antes do primeiro byte), **`expiresAt` obrigatório em todo objeto** — daí `ARCHIVE_RETENTION_DAYS` ser um tier (365 d; FREE 90 d) e nunca um "desligado" — e **o janitor como único apagador de bytes**. A única fronteira nova: objeto gravado no bucket **do próprio cliente** (modo avançado, Destination `MAV.connectorType=ARCHIVE`) é registrado, medido e vencido, mas **não** apagado por nós — deletá-lo exigiria custodiar a credencial do cliente, que o produto não guarda. Detalhes em [04_Extracao_e_Evidencia.md §12](../../api/04_Extracao_e_Evidencia.md).
