# Biblioteca regulatória — conteúdo do produto

O acervo normativo que fundamenta a **narrativa de evidência** da camada de IA. Ele é conteúdo do produto — curado, versionado neste repositório e igual para todos os assinantes —, jamais dado de tenant ([ADR-0012](../../docs/architecture/adr/ADR-0012-grounding-gerenciado-vs-corpus.md), decisões 1 a 3).

O que vive aqui vira, pelo gerador, o manifesto `content/regulatory-library.v1.json`; o manifesto vira uma coleção no vector store gerenciado do Orchestration; e o modelo cita **por identificador**, nunca por paráfrase — o texto exibido ao usuário é sempre o trecho deste diretório, entregue pelo perímetro.

## O que entra, e como

**Transcrito da fonte oficial, nunca resumido e nunca de memória.** O texto normativo é copiado da publicação do órgão emissor. Se a fonte não puder ser lida no ato, o documento **não é criado** — a biblioteca pode nascer menor; não pode nascer inventada. Interpretação, síntese e aplicação ao caso são trabalho do modelo na hora da narrativa; a biblioteca guarda a norma como ela é.

**Um arquivo por documento e idioma:** `<id>.<lang>.md`, com `id` em `kebab-case` (`[a-z0-9-]+`) e `lang` ∈ {`pt`, `en`}. O português é o canônico. Onde não existe tradução oficial para o inglês, a tradução é do produto e declara `translation: unofficial` — a ficha técnica de IA publica essa distinção.

**Frontmatter obrigatório** (o gerador falha alto sem qualquer um deles):

| Campo | O que é |
|---|---|
| `id` | identificador do documento, igual nos dois idiomas |
| `ref` | a citação curta que a tela mostra — `LGPD` , `Circular SUSEP 638/2021` |
| `title` | título do documento |
| `jurisdiction` | `BR` |
| `issuer` | órgão emissor |
| `lang` | `pt` ou `en` |
| `sourceUrl` | URL **oficial** de onde o texto foi transcrito |
| `version` | data ou número da versão da norma transcrita |
| `effectiveFrom` | início de vigência |
| `translation` | `n/a` (idioma original), `official` ou `unofficial` |
| `currencyCheckedAt` | data em que a vigência foi conferida, e por qual meio — ver abaixo |

**Corpo em seções `##` curtas.** Cada seção vira um chunk (teto de 1.200 caracteres; seção maior é dividida pelo gerador em partes, com o `n` correndo pelo documento inteiro). O título da seção é o rótulo do dispositivo (`Art. 46`, `Item 6`) — é ele que compõe a referência exibida na citação, junto do `ref` do documento.

## Vigência é responsabilidade editorial contínua

A ADR-0012 aceita esse custo explicitamente. A regra prática: **norma alterada ou revogada não fica na biblioteca em silêncio.** A cada rodada de curadoria, cada documento é reconferido na fonte oficial e o campo `currencyCheckedAt` registra a data e o meio. Onde a conferência não alcançou uma verificação independente contra normas posteriores, isso é dito no próprio campo — e não vira promessa tácita.

**Versão nova da biblioteca é coleção nova.** Editar um documento publicado sem subir a versão do manifesto é reprovado pelo `--check`, porque o hash muda. Subir a versão faz nascer uma coleção nova no vector store; a antiga expira.

## Temas cobertos hoje

O recorte inicial cobre os cinco temas que o catálogo de regras do produto já detecta.

| Tema | Documento | Seções |
|---|---|---|
| Dado pessoal | `lgpd-seguranca` | Art. 6º, Art. 46, Art. 47, Art. 49 |
| Retenção | `lgpd-seguranca`, `marco-civil-registros`, `susep-638-ciberseguranca` | Art. 16 · Art. 13, Art. 15 · Art. 15 |
| Trilha de auditoria | `lgpd-seguranca`, `marco-civil-registros`, `nbc-ta-500-evidencia` | Art. 37 · Art. 10, Art. 13, Art. 15 · Item 5, Item 6, Itens 7 a 9, Item 11 |
| Acesso privilegiado | `susep-638-ciberseguranca`, `marco-civil-registros` | Art. 2º, Art. 6º · Art. 10 |
| Autenticação | `susep-638-ciberseguranca`, `lgpd-seguranca` | Art. 5º, Art. 6º, Art. 7º · Art. 46, Art. 49 |

## Como regerar

```bash
npm run gen:reglib          # regrava content/regulatory-library.v1.json
node scripts/gen-reglib-manifest.js --check       # o manifesto confere com o diretório?
node scripts/gen-reglib-manifest.js --self-test   # o gerador se prova
```

O `--check` roda na cadeia `npm run lint`. Manifesto defasado reprova a cadeia inteira — é o que impede a biblioteca de divergir do que foi ingerido.
