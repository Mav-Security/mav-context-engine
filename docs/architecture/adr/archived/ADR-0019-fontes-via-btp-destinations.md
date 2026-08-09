# ADR-0019 — Cadastro de sistema-fonte exclusivamente via BTP Destinations

Conexão de sistema-fonte vive só na BTP Destination (Additional Properties `MAV.*`); o produto não tem tela/CRUD de conexão — `Sources` guarda ponteiro + estado.

## Contexto

O produto lê sistemas-fonte (Audit Log, S/4, CPI, IAS change logs, …) e precisa saber, por fonte: endereço, autenticação, tipo de conector e parâmetros de leitura. O BTP já resolve conexão como serviço de plataforma — o **Destination Service** guarda URL/credencial com rotação, propriedades adicionais tipadas e uma tela de administração no cockpit que o cliente/operador já conhece.

A referência (Sentinel) construiu uma **segunda tela** de cadastro de destino dentro do produto, além da tela de destinations do BTP: duas superfícies com propósito quase idêntico, credencial duplicada em tabela própria (custódia e rotação por conta do produto) e drift permanente entre o que o cockpit mostra e o que o produto usa. O operador determinou (2026-08-07, frente F2) eliminar essa duplicação no greenfield.

A restrição de fronteira já existente: o produto **nunca escreve** em sistema conectado (Plano B, master P12) — a conexão é sempre de leitura, o que torna a destination padrão do BTP suficiente como contrato.

## Decisão

Adotamos a **BTP Destination como registro único e exclusivo de sistema-fonte**:

1. **Toda conexão** (URL, autenticação, tipo, parâmetros do conector) vive numa destination do subaccount do **provider**, administrada pela tela padrão do BTP cockpit. O produto **não tem** tela, entidade ou API de CRUD de conexão.
2. Metadados que o produto precisa entram como **Additional Properties com prefixo `MAV.`** — contrato versionado na doc de API do produto. Mínimo v1: `MAV.connectorType` = `AUDITLOG | S4_PRIVATE | CPI | IAS_CHANGELOG | EVENT_MESH` (valores novos exigem atualização do contrato). Propriedades específicas de conector usam o mesmo prefixo (ex.: `MAV.apiPathOverride`).
3. A entidade `Sources` do tenant guarda **apenas o ponteiro** (`destinationName`, UNIQUE) **e estado de produto** (cadência de varredura, `enabled`, e — quando as frentes donas os criarem — watermark e orçamento). Nenhum campo de conexão é persistido no banco do produto.
4. **Resolução em runtime:** quem lê a destination (Destination Service API) é o conector, no momento de conectar (frente F4+). A UI (F7) **lista** destinations filtradas por `MAV.connectorType` para o usuário escolher — nunca as edita.
5. **Escopo:** vale para sistemas-FONTE (leitura). Não vale para canais de saída do produto (e-mail/ANS — ADR-0006) nem para os serviços internos do BTP consumidos por binding (XSUAA, HANA, ALS).

## Alternativas rejeitadas

### Tela/entidade de conexão própria no produto (modelo da referência)

- **Descrição:** entidade `Destinations` no tenant + tela de cadastro com URL/usuário/segredo, como no Sentinel.
- **Motivo da rejeição:** duplica uma superfície que o BTP já entrega com rotação, criptografia e RBAC próprios; o produto vira custodiante de credencial sem necessidade (superfície de ataque + LGPD); o histórico da referência mostra drift entre as duas telas — exatamente o defeito que o operador mandou eliminar.

### Híbrido: destination BTP para credencial + espelho dos metadados em tabela do produto

- **Descrição:** credencial na destination; `connectorType` e parâmetros copiados para colunas de `Sources` no cadastro.
- **Motivo da rejeição:** o espelho dessincroniza no primeiro edit feito só no cockpit (fonte de verdade ambígua); força tela de "recadastro" no produto para manter as colunas — a segunda tela volta pela porta dos fundos. Ler `MAV.*` em runtime custa uma chamada que o conector já faz de qualquer forma para obter a credencial.

### Destinations no subaccount do CONSUMIDOR (cliente)

- **Descrição:** cada cliente cadastra destinations no próprio subaccount; o produto as consome cross-subaccount.
- **Motivo da rejeição:** consumo de destination de outro subaccount exige infraestrutura de confiança adicional por cliente (instância/binding no subaccount dele) que o modelo SaaS por assinatura não pressupõe; o onboarding sairia do cockpit do provider (onde a MAV opera o serviço gerenciado) para N cockpits de clientes. Reavaliável em ADR futuro se um cliente exigir custódia própria da credencial (ex.: Cloud Connector on-premise do cliente).

## Consequências

### Positivas

- Uma única superfície de cadastro (cockpit BTP) — zero drift, zero tela duplicada, credencial nunca no banco do produto.
- Rotação/troca de credencial sem tocar o produto: editar a destination basta.
- `Sources` enxuta (ponteiro + estado), aderente ao minimalismo de schema (F2/P1) e ao clean core.

### Negativas e custos aceitos

- Destination mal cadastrada (sem `MAV.*`, tipo errado) só é detectada quando o conector lê (F4) — mitigado por contrato documentado + validação na conexão + filtro da UI (risco R8 do PLAN da F2).
- O produto depende do formato de Additional Properties (string plana, sem schema imposto pelo BTP) — o contrato `MAV.*` é disciplina nossa, verificada por teste do conector.
- Operações de fonte exigem acesso ao cockpit do provider (role de administração de destinations) — cadastro não é self-service do cliente final até existir decisão em contrário.

## Status

Substituída por [ADR-0023](../ADR-0023-destinations-de-fonte-na-subaccount-do-tenant.md) — arquivada em 2026-08-08. *(Aceita originalmente em 2026-08-07. O contrato `MAV.*` e a proibição de tela/CRUD de conexão continuam vigentes no sucessor; o que muda é a LOCALIZAÇÃO da destination — subaccount do assinante, resolução tenant-aware.)*

O conteúdo acima permanece intacto como registro histórico (regras no [README.md](../README.md) do diretório ativo).
