// ══════════════════════════════════════════════════════════════════
// db/data-privacy.cds — anotações de dados pessoais (ADR-0018).
//
// Arquivo separado do schema por prescrição do próprio plugin
// (@cap-js/audit-logging, README §"Add annotations"): o modelo descreve
// o domínio; este arquivo descreve o que nele é dado pessoal, alimentando
// a trilha oficial no SAP Audit Log Service (plano premium).
//
// Nenhuma integração manual com a API do ALS existe no projeto — se algum
// dia aparecer código chamando o endpoint do audit log à mão, é regressão
// deste ADR.
// ══════════════════════════════════════════════════════════════════
using { mav.context as db } from './schema';

/**
 * `Events` carrega o identificador de quem executou a ação observada no
 * sistema-fonte (`actorId`: usuário SAP, e-mail ou id técnico).
 *
 * Por que `DataSubject` e não `Other` (medido, não suposto): `Other` pressupõe
 * uma **associação** navegável até uma entidade `DataSubject`; o produto não
 * mantém cadastro de pessoas — o titular chega como identificador dentro do
 * próprio evento. Com `Other`, o plugin registra o acesso mas descarta o
 * titular ("Skipping data-subject enrichment"), e uma trilha sem titular não
 * responde à pergunta que a auditoria existe para responder. Declarando o
 * evento como portador do titular (papel `Actor`, id em `actorId`), o registro
 * no ALS sai completo. Se um dia existir entidade de identidade no modelo,
 * inverter para `Other` + associação é o caminho correto.
 *
 * `normalized` é o JSON plano que o mapper produz na ingestão. Ele carrega, por
 * decisão de vocabulário ([ADR-0034] regra 4), chaves que identificam pessoas —
 * quem registrou a mudança, em nome de quem, quem foi o alvo, o principal
 * citado no evento de segurança, o IP e os blocos de detalhe crus. A lista
 * dessas chaves NÃO se repete aqui: ela é derivada do catálogo
 * (`catalogFields()` em `srv/lib/rule-attributes.js`, campo `personalData`), e
 * a suíte falha se uma chave marcada como pessoal existir sem esta anotação —
 * duas listas manuais divergiriam no primeiro campo novo.
 */
annotate db.Events with @PersonalData: {
  DataSubjectRole: 'Actor',
  EntitySemantics: 'DataSubject'
} {
  actorId    @PersonalData: { FieldSemantics: 'DataSubjectID', IsPotentiallyPersonal };
  normalized @PersonalData: { IsPotentiallyPersonal };
};

/**
 * As entidades da IA carregam o titular como identificador, como `Events`: o
 * produto não tem entidade de pessoa. Conversa e registro de geração são do usuário
 * que os criou (`createdBy`); a mensagem chega a ele pela conversa (`Other` com a
 * associação navegável — a forma do README do plugin). Texto livre é potencialmente
 * pessoal — pergunta de usuário, evidência colada num prompt e os rótulos de
 * cadastro que o plano gravado carrega —, e não sensível: o produto não pede
 * categoria sensível de dado, e marcar sensível sem ser encheria a trilha de leitura.
 *
 * Efeito medido na trilha: ZERO eventos. O plugin registra leitura só de campo
 * sensível e modificação só quando o alvo é entidade de um serviço; a IA grava
 * direto nas entidades do banco. A prova em runtime é a anotação no modelo servido
 * mais essa medição (TC-IAGP-26 e TC-IAGP-27) — PLAN_CTX_IA_ADOCAO_GOLDEN_PATH §3.8.
 */
annotate db.AiConversations with @PersonalData: {
  DataSubjectRole: 'User',
  EntitySemantics: 'DataSubject'
} {
  createdBy     @PersonalData: { FieldSemantics: 'DataSubjectID' };
  title         @PersonalData: { IsPotentiallyPersonal };
  branchContext @PersonalData: { IsPotentiallyPersonal };
};

annotate db.AiMessages with @PersonalData: { EntitySemantics: 'Other' } {
  conversation @PersonalData: { FieldSemantics: 'DataSubjectID' };
  content      @PersonalData: { IsPotentiallyPersonal };
};

annotate db.AiTraces with @PersonalData: {
  DataSubjectRole: 'User',
  EntitySemantics: 'DataSubject'
} {
  createdBy @PersonalData: { FieldSemantics: 'DataSubjectID' };
  output    @PersonalData: { IsPotentiallyPersonal };
  plan      @PersonalData: { IsPotentiallyPersonal };
};
