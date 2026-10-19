ANEXO — PLAN_CTX_VALIDACAO_MOTOR_RUNTIME

OBJETIVO DO PLAN
Validar o motor de regras com eventos reais provocados pelo operador no BTP e no
Cloud Foundry: 3 regras AUDITLOG e 3 CF_EVENTS numa matriz dedicada ligada a
e-mail, conferidas por uma sonda versionada com oráculo. Este anexo guarda a
EVIDÊNCIA — da análise que escolheu e provou as regras e, depois, de cada
execução. O que for defeito de produto vira DT nos registries (docs/debt/); a
correção não vive aqui nem no PLAN.

COMO REPRODUZIR
Os scripts (.js.txt) fazem require por caminho ABSOLUTO do checkout em que
rodaram. Copie para uma pasta FORA do repositório, renomeie para .js, ajuste a
constante do caminho do repositório no topo e rode `node <arquivo>`. Nenhum
deles escreve no repositório nem contata o DEV. Cada saída listada abaixo é a
saída literal do script ao lado.

ÍNDICE

analise-previa.txt
    Texto literal dos agentes de leitura antes da redação do PLAN: a seleção das
    6 regras (critério, reservas, o que ficou fora), a prova local de cada regra
    e as 10 suspeitas. Fonte das §1.4 e §3.2 do PLAN.

provas-regras/ — prova local de cada regra selecionada
    access-principal-grant/
        pure.js.txt → pure.out.txt              normalize + compile + explain reais, payload e mutações
        integ.js.txt → integ.out.json.txt       cds.test: installContentPack, matriz USER, classifyPending real
    user-deleted/
        prova.js.txt → saida.txt, saida-completa.txt
    mass-user-delete/
        puro.js.txt → puro.out.txt              predicado e aritmética da janela
        motor.js.txt → motor.out.txt            classifyPending real sobre Events do normalize real
    access-principal-grant-self-cf/
        prova.js.txt → saida.txt
    mass-cf-cleanup/
        prova.js.txt → saida.txt
    audit-svc-deactivated-cf/
        prova.js.txt → saida.txt
        prova-janela.js.txt → saida-janela.txt

suspeitas/ — reprodução de cada suspeita da §1.4 do PLAN
    O 1º cético rodou em todas; a contraprova independente, por outro caminho,
    só nas que sobreviveram ao 1º: S1, S3, S4, S5, S6, S7 e P2. As refutadas no
    1º cético (S2, S8, P1) não têm contraprova. A S2 (dryRunRule lê a última
    RuleVersion — desenho declarado) foi refutada só por leitura de código, sem
    script: o raciocínio está em analise-previa.txt, seção S2. Saídas que não
    foram gravadas em arquivo estão transcritas literalmente no analise-previa.txt.

    S1 dryRunMatrix com estado de agregação compartilhado entre regras
        cetico-S1/sonda-s1.js.txt → saida-s1.json.txt
        contraprova-S1/sonda-cp.js.txt → saida-cp.json.txt
    S3 falha de entrega desfeita pelo rollback do worker
        cetico-S3/sonda.js.txt → saida.txt
        contraprova-S3/sonda2.js.txt → out.txt
    S4 erro de transporte SMTP vira ACCEPTED_NO_ID (entregue)
        cetico-S4/repro.js.txt                  (saída em analise-previa.txt)
        contraprova-S4/repro2.js.txt, repro3.js.txt (idem)
    S5 NOTIFY_MAIL_TIMEOUT_MS inerte
        cetico-S5/repro.js.txt                  (saída em analise-previa.txt)
        contraprova-S5/repro2.js.txt            (idem)
    S6 tabela removida citada no runbook do DEV
        cetico-S6/tabelas.js.txt                (saída em analise-previa.txt)
        contraprova-S6/hdb.js.txt               (idem)
    S7 âncoras da regex de cred-dest-secret-change
        cetico-S7/repro.js.txt → out.txt;  javahash.js.txt → out-javahash.txt
        contraprova-S7/repro.js.txt → out.txt;  fix.js.txt → out-fix.txt
    S8 grafia xsrolecollections (refutada)
        cetico-S8/medir.js.txt → saida.txt;  sys.js.txt, ctx.js.txt (auxiliares)
    P1 .with no serve da sonda (refutada para cwd = raiz do app)
        cetico-P1/serve-probe.js.txt            (saída em analise-previa.txt)
    P2 antecipar o SCAN pelo scheduledAt (confirmada, com pré-condições)
        cetico-P2/probe.js.txt                  (saída em analise-previa.txt)
        contraprova-P2/probe-loop.js.txt → out.txt

O QUE ENTRA DEPOIS (execução do PROMPT)
execucao-<AAAA-MM-DD>/ por execução: foto-antes.txt, portoes-g1-g2.txt,
conferir-<rodada>.txt, simular.txt, email.txt (com as palavras do operador),
foto-depois.txt — saídas literais de scripts/probe-motor-runtime.js, listadas
aqui quando existirem. Na publicação, este README e as saídas citadas pelas
DTs viram .md.
