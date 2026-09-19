# Onda 6: contrato divergente na revalidação

A revalidação de N11/B18 e N17/B122 em 2026-09-14 confirmou que o roteiro precisa incluir consolidações e ajustar a direção de delegação antes das etapas normativas.

## Estado da execução

Origem: [PROMPT NORMA_E_PROSA](../../done/PROMPT_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO_NORMA_E_PROSA.md), ETAPA 0; decisões: [PLAN §4.4](../../done/PLAN_CTX_AJUSTES_REVISAO_MODULOS_DE_MAIOR_RISCO.md#44-endurecimento-de-norma). ETAPA 0 não concluída; ETAPAs 1–12 não iniciadas. Nenhum arquivo de produto foi alterado por esta execução e nenhuma dívida técnica nova foi aberta.

## N11/B18 — contrato real de erros

Fontes no repositório shell: `apps/shared/base-controller-core.js`, `fail` (linha 444); `apps/shared/api-error.js`, `handle` (linha 84). A prova carrega os módulos AMD reais e fornece a mesma tradução e o mesmo erro aos dois caminhos. Saída observada:

| Entrada | Core.fail: mensagem / details | ApiError.handle: mensagem / details |
|---|---|---|
| message = Failed to fetch, sem status | i18n:errGenericText / Failed to fetch | Failed to fetch / ausente |
| status = 403, code = permission_denied | Sem permissão / permission_denied | Sem permissão / ausente |
| status = 409, code = state_conflict | Estado alterado / state_conflict | Estado alterado / ausente |

Exit da prova: **0**. A prova observa a divergência; não representa aprovação da implementação. O Core usa `ApiError._unwrap`, mas mantém seu próprio corpo de apresentação/reação. Delegar ao `handle` atual perderia defesas existentes. N11 prescreve a sede única; a ETAPA 6 do PROMPT entrega normas e exemplos e não contém essa consolidação de código.

### Reprodução

Na raiz do backend, PowerShell:

```powershell
$OutputEncoding = [System.Text.UTF8Encoding]::new($false)
@'
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve('../mav-context-engine-shell');
const dialogs=[];
const toast={show(){}};
const box={
  warning(m,o){dialogs.push({kind:'warning',message:m,details:o.details??null});},
  information(m,o){dialogs.push({kind:'information',message:m,details:o.details??null});},
  error(m,o){dialogs.push({kind:'error',message:m,details:o.details??null});}
};
function load(file,deps){
  let result;
  vm.runInNewContext(fs.readFileSync(path.join(root,file),'utf8'),{
    sap:{ui:{define(names,factory){result=factory(...names.map(n=>deps[n]));}}},
    window:{}
  },{filename:file});
  return result;
}
const api=load('apps/shared/api-error.js',{
  'sap/m/MessageBox':box,'sap/m/MessageToast':toast
});
api.init({getText:k=>'i18n:'+k});
const core=load('apps/shared/base-controller-core.js',{
  'sap/m/MessageBox':box,'sap/m/MessageToast':toast,'./api-error':api
});
const receiver={t:k=>'i18n:'+k};
const results=[];
for(const input of [
  {message:'Failed to fetch'},
  {status:403,code:'permission_denied',message:'Sem permissão'},
  {status:409,code:'state_conflict',message:'Estado alterado'}
]){
  dialogs.length=0;
  core.fail.call(receiver,input);
  const fail=dialogs[0];
  dialogs.length=0;
  api.handle(input);
  results.push({input,Core_fail:fail,ApiError_handle:dialogs[0]});
}
process.stdout.write(JSON.stringify(results,null,2)+'\n');
'@ | node -
```

## N17/B122 — direção de dependência

O factory AMD do Core recebe `./api-error`. `Core.toast` (linha 143) e `ApiError.ok` (linha 143) chamam `MessageToast.show` diretamente. A redação de N17 exige que `ApiError.ok` delegue ao helper do Core. Implementar essa importação inversa cria o ciclo Core → ApiError → Core. A direção precisa ser definida no PLAN antes de ser implementada; comentário sozinho não fecha a sede única.

## Proposta concreta para decisão

1. Acrescente à etapa de consolidação do shell, antes das normas, a unificação de N11: mova para `ApiError.handle` as defesas de `Core.fail`; o Core delega passando sua função de tradução. Preserve mensagem do servidor com status, fallback traduzido para erro sem status, mensagem técnica/code em details, retorno desembrulhado, guard de sessão e callback onConflict. Preserve chamadas existentes dos apps e a tradução pelo bundle do ApiError quando não houver tradutor recebido.
2. Para N17, use `ApiError.ok` como sede do toast; faça `Core.toast` delegar a ele. Atualize o PLAN/PROMPT para essa direção, mantendo o grafo sem ciclo.
3. Acrescente provas nos testes existentes para os dois pontos de entrada: 401 com/sem session-guard; 403/409/410 com details; rede sem status; traduções PT/EN; retorno; onConflict executado uma vez; sucesso emitindo um toast. Faça mutações em cópia isolada que removam fallback/details, callback e delegação, exigindo falha nos casos nomeados.
4. Revalide a ETAPA 0, grave o baseline antes de mudar código e retome as etapas sequenciais. A proposta não abre dívida nem altera entidade, fronteira transacional ou contrato de API do backend.

## Critério de parada aplicado

O operador determinou parada em contrato divergente e quando continuar exige reavaliação do PLAN/PROMPT. O PROMPT incorpora esse critério em Aplicação da autorização do operador nesta entrega. F-NP-02/F-NP-03 exigem a decisão acima; deslocamento de linhas, ajuste editorial e correções rotineiras no escopo continuam sem pedir confirmação.
