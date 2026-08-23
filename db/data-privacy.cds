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
