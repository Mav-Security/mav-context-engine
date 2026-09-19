'use strict';

/** Tira cerca de markdown e sobras de texto em volta do JSON. */
function extrairJson(bruto) {
  const texto = String(bruto || '').trim();
  if (!texto) return null;
  const semCerca = texto.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  const alvo = semCerca.startsWith('{') ? semCerca : (() => {
    const i = semCerca.indexOf('{');
    const j = semCerca.lastIndexOf('}');
    return i >= 0 && j > i ? semCerca.slice(i, j + 1) : null;
  })();
  if (!alvo) return null;
  try {
    const o = JSON.parse(alvo);
    return (o && typeof o === 'object' && !Array.isArray(o)) ? o : null;
  } catch {
    return null;
  }
}


module.exports = { extrairJson };
