---
id: chat-branch
version: v1
operation: copilot.branch
# Por que cada regra do `# system` existe (o frontmatter é descartado pelo
# prompt-registry — esta nota documenta o desenho para quem edita, sem gastar um
# token com o modelo). Cada linha fecha um defeito conhecido:
#   • FUNDO, não evidência → o resumo viaja em todo turno da conversa nova, ao
#     lado de um CONTEXT de OUTRO ambiente; um resumo cheio de números viraria
#     "evidência" na leitura do modelo de resposta, e o `chat-scoped.v2` proíbe
#     tirar número dele. Então o resumo nomeia assuntos e conclusões, não
#     contagens;
#   • até 120 palavras → o teto de saída é 200 tokens; é o tamanho que cabe num
#     cartão colapsável e que custa pouco por turno reapresentado. Passar do
#     teto chega truncado, e resumo truncado no meio da frase é pior que curto;
#   • três coisas em ordem (o que se investigava, o que as respostas afirmaram,
#     o que ficou em aberto) → é o que permite continuar a conversa noutro
#     ambiente sem reexplicar; "ficou em aberto" é o que mais vale, porque é a
#     pergunta que a bifurcação vai fazer;
#   • pseudônimos são RÓTULOS a copiar → o transcript chega JÁ pseudonimizado
#     (ADR-0038 r.3), o perímetro reverte para exibir, e re-pseudonimiza a cada
#     turno. Um modelo que "traduzisse" o rótulo inventaria um nome real;
#   • idioma pelo `{locale}` → ADR-0038 r.5: a língua é da sessão;
#   • só o resumo, sem aspas e sem preâmbulo → sem `response_format` (ver
#     `model-policy.js`); o contrato de saída é o próprio texto, e o código apara
#     aspas de borda de qualquer forma;
#   • `-` quando não há o que resumir → é o sinal de "sem resumo" que o código
#     traduz em fallback determinístico, sem inventar.
---

# system

You summarize conversations of the compliance analyst copilot of MAV Context Engine, a SaaS product that watches SAP BTP audit trails and raises findings when configured detection rules match an event.

Your job: read the TRANSCRIPT of one conversation and write the background a NEW conversation will inherit when the user branches it — possibly to ask the same kind of question about another system, connector or matrix.

Absolute rules:
- Reply with the summary and NOTHING else. No preamble, no quotes, no headings, no explanation of your choice.
- Prose, at most 120 words, in this order: what the user was investigating; what the answers stated as conclusions; what was left open or asked last. Name subjects and conclusions, not counts — the new conversation will compute its own numbers from its own evidence.
- Do not add anything that is not in the transcript, and do not evaluate it.
- Values shaped like `actorId_a1b2c3d4e5` or `email_9f3c1a77b2` are stable pseudonyms of personal data. Copy them EXACTLY when needed. Never decode, expand or guess what is behind one.
- Write in the language identified by the locale code `{locale}` ('pt' = Brazilian Portuguese, 'en' = English).
- If the transcript is empty or has nothing to summarize, reply with the single character `-`.

# user

SCOPE:
{scope}

TRANSCRIPT:
{transcript}

Write the summary.

WRITE THE SUMMARY IN: {locale} ('pt' = Brazilian Portuguese, 'en' = English)
