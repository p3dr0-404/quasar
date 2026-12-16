// =====================================================================
//  GRAMÁTICAS LIVRES DE CONTEXTO GENÉRICAS (.glc) e GERAÇÃO DE CADEIAS
//
//  Formato de um arquivo .glc (uma notação BNF):
//
//    # comentário
//    <Frase>   ::= <Sujeito> ' ' <Verbo> '.'
//    <Sujeito> ::= 'o robô' | 'a gata'
//                | 'a IA'                 <- continuação começa com |
//    <Lista>   ::= <Item> | <Item> ', ' <Lista>
//    <Opcional>::= 'algo' | ε             <- ε (ou alternativa vazia) = cadeia vazia
//    <Longa>   ::= 'uma regra que '
//                  'continua na linha de baixo'  <- linha sem '|' continua a alternativa
//
//  Terminais ficam entre aspas simples ou duplas e aceitam \n, \t,
//  \', \" e \\. O primeiro não-terminal definido é o símbolo inicial.
//
//  A geração usa uma PILHA, igual ao Autômato de Pilha da construção
//  GLC → AP (Sipser, Lema 2.21), só que "ao contrário":
//    - no AP, quando o topo é um terminal, ele é COMPARADO com a
//      entrada; aqui ele é ESCRITO na saída;
//    - quando o topo é um não-terminal A, o AP escolhe de forma
//      não-determinística uma regra A → w e empilha w; aqui a escolha
//      é feita por sorteio.
//  Em todo momento:  (terminais já escritos) + (conteúdo da pilha)
//  é exatamente a forma sentencial da derivação MAIS À ESQUERDA.
// =====================================================================

import { ErroQuasar } from './erros.js';

/**
 * Lê o texto de uma gramática.
 * @returns {{gramatica: {inicial:string, regras: Map<string, {simbolos:{tipo:'N'|'T', valor:string}[]}[]>, alturaMin: Map<string,number>}, avisos: string[]}}
 */
export function lerGramatica(texto) {
  const regras = new Map();
  const usos = []; // [{nome, linha, coluna}] para checar não-terminais indefinidos
  let atual = null;
  let inicial = null;

  const linhas = texto.split('\n');
  linhas.forEach((linhaTxt, idx) => {
    const linha = idx + 1;
    const toks = tokenizarLinha(linhaTxt, linha);
    if (toks.length === 0) return;

    let resto;
    if (toks[0].tipo === 'N' && toks[1]?.tipo === '::=') {
      atual = toks[0].valor;
      if (!inicial) inicial = atual;
      if (!regras.has(atual)) regras.set(atual, []);
      resto = toks.slice(2);
      regras.get(atual).push({ simbolos: [] });
    } else if (toks[0].tipo === '|') {
      if (!atual) throw new ErroQuasar('gramática', "linha começa com '|' mas nenhuma regra foi aberta", toks[0]);
      resto = toks.slice(1);
      regras.get(atual).push({ simbolos: [] });
    } else if (atual) {
      // linha de continuação: os símbolos continuam a última alternativa
      resto = toks;
    } else {
      throw new ErroQuasar('gramática', "esperava '<Nome> ::= ...'", toks[0]);
    }

    const alternativas = regras.get(atual);
    for (const t of resto) {
      if (t.tipo === '|') alternativas.push({ simbolos: [] });
      else if (t.tipo === 'ε') { /* cadeia vazia: não adiciona símbolo */ }
      else if (t.tipo === '::=') throw new ErroQuasar('gramática', "'::=' inesperado", t);
      else {
        alternativas.at(-1).simbolos.push({ tipo: t.tipo, valor: t.valor });
        if (t.tipo === 'N') usos.push({ nome: t.valor, ...t });
      }
    }
  });

  if (!inicial) throw new ErroQuasar('gramática', 'a gramática está vazia');

  for (const u of usos) {
    if (!regras.has(u.nome)) throw new ErroQuasar('gramática', `o não-terminal <${u.nome}> é usado mas nunca definido`, u);
  }

  const avisos = [];

  // Símbolos inalcançáveis a partir do inicial (são "inúteis")
  const alcancaveis = new Set([inicial]);
  const fila = [inicial];
  while (fila.length) {
    for (const alt of regras.get(fila.shift())) {
      for (const s of alt.simbolos) {
        if (s.tipo === 'N' && !alcancaveis.has(s.valor)) { alcancaveis.add(s.valor); fila.push(s.valor); }
      }
    }
  }
  for (const nome of regras.keys()) if (!alcancaveis.has(nome)) avisos.push(`<${nome}> nunca é alcançado a partir de <${inicial}>`);

  // Altura mínima de árvore que cada não-terminal precisa para gerar
  // uma cadeia só de terminais. Calculada por ponto fixo.
  // Se ficar infinita, o não-terminal é IMPRODUTIVO (nunca termina).
  const alturaMin = new Map([...regras.keys()].map((n) => [n, Infinity]));
  let mudou = true;
  while (mudou) {
    mudou = false;
    for (const [nome, alts] of regras) {
      for (const alt of alts) {
        const h = 1 + Math.max(0, ...alt.simbolos.filter((s) => s.tipo === 'N').map((s) => alturaMin.get(s.valor)));
        if (h < alturaMin.get(nome)) { alturaMin.set(nome, h); mudou = true; }
      }
    }
  }
  const improdutivos = [...alturaMin].filter(([n, h]) => h === Infinity && alcancaveis.has(n)).map(([n]) => `<${n}>`);
  if (improdutivos.length) {
    throw new ErroQuasar('gramática', `não-terminais improdutivos (nunca geram uma cadeia só de terminais): ${improdutivos.join(', ')}`);
  }

  return { gramatica: { inicial, regras, alturaMin }, avisos };
}

function tokenizarLinha(txt, linha) {
  const toks = [];
  let i = 0;
  while (i < txt.length) {
    const c = txt[i];
    const coluna = i + 1;
    if (/\s/.test(c)) { i++; continue; }
    if (c === '#') break;
    if (txt.startsWith('::=', i)) { toks.push({ tipo: '::=', linha, coluna }); i += 3; continue; }
    if (c === '|') { toks.push({ tipo: '|', linha, coluna }); i++; continue; }
    if (c === 'ε') { toks.push({ tipo: 'ε', linha, coluna }); i++; continue; }
    if (c === '<') {
      const fim = txt.indexOf('>', i);
      if (fim < 0) throw new ErroQuasar('gramática', "faltou '>' para fechar o não-terminal", { linha, coluna });
      const nome = txt.slice(i + 1, fim).trim();
      if (!nome) throw new ErroQuasar('gramática', 'não-terminal sem nome', { linha, coluna });
      toks.push({ tipo: 'N', valor: nome, linha, coluna });
      i = fim + 1;
      continue;
    }
    if (c === "'" || c === '"') {
      let valor = '';
      i++;
      for (;;) {
        if (i >= txt.length) throw new ErroQuasar('gramática', `terminal sem aspas de fechamento (${c})`, { linha, coluna });
        const ch = txt[i++];
        if (ch === c) break;
        if (ch === '\\') {
          const esc = txt[i++];
          valor += { n: '\n', t: '\t' }[esc] ?? esc;
        } else valor += ch;
      }
      toks.push({ tipo: 'T', valor, linha, coluna });
      continue;
    }
    throw new ErroQuasar('gramática', `caractere inesperado '${c}' (terminais devem ficar entre aspas)`, { linha, coluna });
  }
  return toks;
}

// Gerador pseudoaleatório com semente (mulberry32)
function criarAleatorio(semente) {
  let s = semente >>> 0;
  return () => {
    let t = (s = (s + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Gera uma cadeia aleatória da linguagem da gramática.
 *
 * @param {object} gramatica   resultado de lerGramatica().gramatica
 * @param {{semente?:number, maxProfundidade?:number, registrarDerivacao?:boolean}} opcoes
 *   maxProfundidade: a partir dessa profundidade da árvore, só são
 *   escolhidas as regras que terminam mais rápido (evita recursão infinita).
 * @returns {{cadeia:string, arvore:object, passos:string[], passosDetalhados:object[]}}
 *   passos:           formas sentenciais em texto (para o terminal)
 *   passosDetalhados: o mesmo, mas separado em {emitido, pilha} (para a interface gráfica)
 *   arvore:           cada nó não-terminal guarda em 'passo' em qual passo foi expandido
 */
export function gerar(gramatica, { semente = 1, maxProfundidade = 12, registrarDerivacao = false } = {}) {
  const aleatorio = criarAleatorio(semente);
  const { regras, alturaMin } = gramatica;
  const alturaDaRegra = (alt) => 1 + Math.max(0, ...alt.simbolos.filter((s) => s.tipo === 'N').map((s) => alturaMin.get(s.valor)));

  const raiz = { tipo: 'N', valor: gramatica.inicial, filhos: [], profundidade: 0 };
  const pilha = [raiz]; // topo = fim do array
  let cadeia = '';
  const passos = [];
  const passosDetalhados = [];
  let expansoes = 0;

  // Forma sentencial = terminais já escritos + pilha lida do topo para a base.
  // O topo (o não-terminal mais à esquerda, que vai ser expandido) aparece entre [ ].
  const formaSentencial = () =>
    visivel(cadeia) +
    pilha
      .slice()
      .reverse()
      .map((n, k) => (n.tipo === 'N' ? (k === 0 ? `[<${n.valor}>]` : `<${n.valor}>`) : visivel(n.valor)))
      .join('');

  while (pilha.length) {
    if (pilha.at(-1).tipo === 'T') {
      cadeia += pilha.pop().valor; // AP: "consumir" o terminal  ->  aqui: escrever
      continue;
    }
    if (registrarDerivacao) {
      passos.push(formaSentencial());
      passosDetalhados.push({ emitido: cadeia, pilha: pilha.slice().reverse().map((n) => ({ tipo: n.tipo, valor: n.valor })) });
    }
    const no = pilha.pop();
    no.passo = expansoes++;

    // AP: escolha não-determinística da regra  ->  aqui: sorteio
    let alternativas = regras.get(no.valor);
    if (no.profundidade >= maxProfundidade) {
      const menor = Math.min(...alternativas.map(alturaDaRegra));
      alternativas = alternativas.filter((a) => alturaDaRegra(a) === menor);
    }
    const escolhida = alternativas[Math.floor(aleatorio() * alternativas.length)];
    no.filhos = escolhida.simbolos.map((s) => ({ ...s, filhos: [], profundidade: no.profundidade + 1 }));
    if (no.filhos.length === 0) no.filhos.push({ tipo: 'ε', valor: 'ε', filhos: [] });
    for (let k = escolhida.simbolos.length - 1; k >= 0; k--) pilha.push(no.filhos[k]); // empilha ao contrário
  }
  if (registrarDerivacao) {
    passos.push(visivel(cadeia));
    passosDetalhados.push({ emitido: cadeia, pilha: [] });
  }
  return { cadeia, arvore: raiz, passos, passosDetalhados };
}

const visivel = (s) => s.replace(/\n/g, '⏎');

/**
 * Desenha a árvore de derivação em ASCII.
 * @param {{terminais?: boolean, larguraTerminal?: number}} opcoes
 *    terminais=false esconde as folhas (útil para árvores enormes)
 */
export function desenharArvore(no, { terminais = true, larguraTerminal = 40 } = {}) {
  const linhas = [];
  const rotulo = (n) => {
    if (n.tipo === 'N') return `<${n.valor}>`;
    if (n.tipo === 'ε') return 'ε';
    const s = JSON.stringify(n.valor);
    return s.length > larguraTerminal ? s.slice(0, larguraTerminal - 2) + '…"' : s;
  };
  const visitar = (n, prefixo, ultimo, raiz) => {
    linhas.push(raiz ? rotulo(n) : `${prefixo}${ultimo ? '└── ' : '├── '}${rotulo(n)}`);
    const filhos = terminais ? n.filhos : n.filhos.filter((f) => f.tipo === 'N');
    const novoPrefixo = raiz ? '' : prefixo + (ultimo ? '    ' : '│   ');
    filhos.forEach((f, i) => visitar(f, novoPrefixo, i === filhos.length - 1, false));
  };
  visitar(no, '', true, true);
  return linhas.join('\n');
}
