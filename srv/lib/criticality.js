'use strict';

/**
 * criticality.js — a ordem do enum `Criticality`, em UMA sede.
 *
 * O enum vive em `db/schema.cds` (`type Criticality`), e CDS não se importa de
 * JavaScript: alguém tem de reescrever a ordem em código. O defeito não é a
 * reescrita — é reescrevê-la em QUATRO lugares, como estava: o exportador de
 * evidência, o renderer de e-mail, o planner de análise e a lista invertida de
 * severidade. Quatro cópias divergem em silêncio, e a divergência aqui não
 * quebra nada visível: ela só troca a ordem da tabela do e-mail, ou anuncia o
 * achado mais brando como manchete.
 *
 * Por isso a ordem inversa é DERIVADA, não redigitada: não existe estado em que
 * as duas discordem.
 */

/**
 * Ordem CRESCENTE de gravidade — a mesma sequência em que o enum é declarado em
 * `db/schema.cds`. É a ordem de EXIBIÇÃO (ADR-0025 decisão 2: o leitor desce a
 * lista e a gravidade sobe) e o eixo do filtro por PISO do exportador.
 */
const ORDEM = Object.freeze(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);

/**
 * Ordem DECRESCENTE — existe só para achar o mais grave presente (o que vai no
 * assunto do e-mail). Derivada de `ORDEM` de propósito: usar uma no lugar da
 * outra inverte a tabela ou anuncia o achado errado, e duas listas digitadas à
 * mão tornam esse erro possível.
 */
const ORDEM_SEVERIDADE = Object.freeze([...ORDEM].reverse());

module.exports = { ORDEM, ORDEM_SEVERIDADE };
