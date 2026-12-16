// =====================================================================
//  ANALISADOR LÉXICO
//
//  Transforma o texto do programa em uma sequência de tokens.
//  Cada tipo de token (ID, NUM, STRING, símbolos) forma uma
//  LINGUAGEM REGULAR, então o léxico se comporta como um AFD:
//  lê um caractere por vez e decide o próximo "estado" só com base
//  no caractere atual — sem pilha nenhuma.
//
//  A pilha só aparece no parser (parser.js), porque é lá que
//  precisamos casar '{' com '}', 'se' com 'senao' etc.
// =====================================================================

import { ErroQuasar } from './erros.js';
import { normalizar } from './texto.js';

export const PALAVRAS_CHAVE = new Set([
  'jogo', 'inicio', 'intro', 'var',
  'sala', 'descricao', 'saida', 'objeto', 'pegavel', 'oculto',
  'ao', 'entrar', 'examinar', 'pegar', 'usar', 'falar',
  'dizer', 'ir', 'dar', 'remover', 'revelar', 'vitoria', 'derrota',
  'se', 'senao', 'e', 'ou', 'nao',
  'verdadeiro', 'falso', 'tem', 'em', 'sorteio',
]);

// Símbolos de dois caracteres vêm primeiro para "->" não virar "-" e ">".
const SIMBOLOS_2 = ['->', '==', '!=', '<=', '>='];
const SIMBOLOS_1 = ['{', '}', '(', ')', ';', ':', '=', '<', '>', '+', '-', '*', '/', '%'];

const ehLetra = (c) => /[\p{L}_]/u.test(c);
const ehDigito = (c) => c >= '0' && c <= '9';

/**
 * @typedef {{tipo:string, valor:any, linha:number, coluna:number}} Token
 *   tipo: 'ID' | 'NUM' | 'STRING' | 'EOF' | uma palavra-chave | um símbolo
 */

/** @returns {Token[]} */
export function tokenizar(fonte) {
  const tokens = [];
  let i = 0;
  let linha = 1;
  let coluna = 1;

  const avancar = () => {
    const c = fonte[i++];
    if (c === '\n') { linha++; coluna = 1; } else { coluna++; }
    return c;
  };

  while (i < fonte.length) {
    const c = fonte[i];
    const inicioToken = i;
    const pos = { linha, coluna };
    // 'tam' = quantos caracteres o token ocupa (usado nas mensagens de erro)
    const tam = () => i - inicioToken;

    // --- espaços em branco ---
    if (/\s/.test(c)) { avancar(); continue; }

    // --- comentários: '#' ou '//' até o fim da linha ---
    if (c === '#' || (c === '/' && fonte[i + 1] === '/')) {
      while (i < fonte.length && fonte[i] !== '\n') avancar();
      continue;
    }

    // --- identificadores e palavras-chave:  letra (letra|dígito|_)* ---
    if (ehLetra(c)) {
      let lexema = '';
      while (i < fonte.length && (ehLetra(fonte[i]) || ehDigito(fonte[i]))) lexema += avancar();
      const semAcento = normalizar(lexema);
      if (PALAVRAS_CHAVE.has(semAcento)) {
        tokens.push({ tipo: semAcento, valor: semAcento, ...pos, tam: tam() });
      } else {
        tokens.push({ tipo: 'ID', valor: lexema, ...pos, tam: tam() });
      }
      continue;
    }

    // --- números inteiros:  dígito+ ---
    if (ehDigito(c)) {
      let lexema = '';
      while (i < fonte.length && ehDigito(fonte[i])) lexema += avancar();
      if (i < fonte.length && ehLetra(fonte[i])) {
        throw new ErroQuasar('léxico', `número mal formado: '${lexema}${fonte[i]}...'`, pos);
      }
      tokens.push({ tipo: 'NUM', valor: Number(lexema), ...pos, tam: tam() });
      continue;
    }

    // --- textos entre aspas duplas ---
    if (c === '"') {
      avancar(); // abre aspas
      let valor = '';
      for (;;) {
        if (i >= fonte.length || fonte[i] === '\n') {
          throw new ErroQuasar('léxico', 'texto sem aspas de fechamento', pos);
        }
        const ch = avancar();
        if (ch === '"') break;
        if (ch === '\\') {
          const esc = avancar();
          if (esc === 'n') valor += '\n';
          else if (esc === '"' || esc === '\\') valor += esc;
          else throw new ErroQuasar('léxico', `sequência de escape desconhecida: \\${esc}`, { linha, coluna: coluna - 2 });
        } else {
          valor += ch;
        }
      }
      tokens.push({ tipo: 'STRING', valor, ...pos, tam: tam() });
      continue;
    }

    // --- símbolos ---
    const dois = fonte.slice(i, i + 2);
    if (SIMBOLOS_2.includes(dois)) {
      avancar(); avancar();
      tokens.push({ tipo: dois, valor: dois, ...pos, tam: 2 });
      continue;
    }
    if (SIMBOLOS_1.includes(c)) {
      avancar();
      tokens.push({ tipo: c, valor: c, ...pos, tam: 1 });
      continue;
    }

    throw new ErroQuasar('léxico', `caractere inesperado '${c}'`, pos);
  }

  tokens.push({ tipo: 'EOF', valor: null, linha, coluna, tam: 0 });
  return tokens;
}
