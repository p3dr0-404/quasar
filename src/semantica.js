// =====================================================================
//  ANÁLISE SEMÂNTICA
//
//  O parser só garante que o programa pertence à linguagem gerada
//  pela GLC. Mas algumas regras NÃO podem ser expressas por uma
//  gramática livre de contexto, por exemplo:
//
//    "toda sala usada em 'saida norte -> X' precisa ter sido
//     declarada com 'sala X'"
//
//  Isso exige comparar dois pedaços arbitrariamente distantes do
//  texto e verificar que são IGUAIS — o mesmo tipo de restrição da
//  linguagem { ww | w ∈ Σ* }, que sabidamente não é livre de
//  contexto (prova pelo lema do bombeamento para LLCs).
//
//  Por isso, como em compiladores reais, essas checagens ficam numa
//  fase separada, feita sobre a árvore já construída pelo parser.
// =====================================================================

import { ErroQuasar } from './erros.js';
import { analisar } from './parser.js';

const EVENTOS_SALA = ['entrar'];
const EVENTOS_OBJETO = ['examinar', 'pegar', 'usar', 'falar'];

/**
 * Faz parse + análise semântica.
 * @returns {{mundo: object|null, erros: ErroQuasar[], avisos: ErroQuasar[]}}
 */
export function compilar(fonte) {
  let programa;
  try {
    programa = analisar(fonte);
  } catch (e) {
    if (e instanceof ErroQuasar) return { mundo: null, erros: [e], avisos: [] };
    throw e;
  }
  return verificar(programa);
}

export function verificar(programa) {
  const erros = [];
  const avisos = [];
  const erro = (msg, pos) => erros.push(new ErroQuasar('semântica', msg, pos));
  const aviso = (msg, pos) => avisos.push(new ErroQuasar('aviso', msg, pos));

  // ---------- 1. Tabelas de símbolos ----------
  const salas = new Map();
  const objetos = new Map();
  const vars = new Map();

  for (const s of programa.salas) {
    if (salas.has(s.id)) erro(`a sala '${s.id}' foi declarada duas vezes`, s.pos);
    salas.set(s.id, s);
    for (const o of s.objetos) {
      if (objetos.has(o.id)) erro(`o objeto '${o.id}' foi declarado duas vezes`, o.pos);
      objetos.set(o.id, { ...o, salaInicial: s.id });
    }
  }

  let inicio = null;
  let intro = null;
  for (const c of programa.jogo.configs) {
    if (c.tipo === 'inicio') {
      if (inicio) erro("'inicio' foi definido mais de uma vez", c.pos);
      inicio = c;
    } else if (c.tipo === 'intro') {
      if (intro !== null) erro("'intro' foi definido mais de uma vez", c.pos);
      intro = c.texto;
    } else if (c.tipo === 'var') {
      if (vars.has(c.nome)) erro(`a variável '${c.nome}' foi declarada duas vezes`, c.pos);
      vars.set(c.nome, c);
    }
  }

  if (!inicio) erro("o jogo não define a sala inicial (use 'inicio: nome_da_sala;' no cabeçalho)", programa.jogo.pos);
  else if (!salas.has(inicio.sala)) erro(`a sala inicial '${inicio.sala}' não existe`, inicio.pos);
  if (programa.salas.length === 0) erro('o jogo não tem nenhuma sala', programa.jogo.pos);

  // ---------- 2. Referências em expressões e comandos ----------
  const checarSala = (id, pos) => { if (!salas.has(id)) erro(`a sala '${id}' não existe`, pos); };
  const checarObjeto = (id, pos) => { if (!objetos.has(id)) erro(`o objeto '${id}' não existe`, pos); };

  function checarExpr(e, varsVisiveis) {
    switch (e.tipo) {
      case 'var':
        if (!varsVisiveis.has(e.nome)) erro(`a variável '${e.nome}' não foi declarada (declare com 'var ${e.nome} = ...;' no cabeçalho)`, e.pos);
        break;
      case 'tem': checarObjeto(e.alvo, e.pos); break;
      case 'em': checarSala(e.alvo, e.pos); break;
      case 'bin': checarExpr(e.esq, varsVisiveis); checarExpr(e.dir, varsVisiveis); break;
      case 'nao': case 'neg': case 'sorteio': checarExpr(e.expr, varsVisiveis); break;
    }
  }

  let temVitoria = false;
  const destinosIr = []; // [{de: salaId, para: salaId}]

  function checarComandos(cmds, salaOrigem) {
    for (const c of cmds) {
      switch (c.tipo) {
        case 'dizer': checarExpr(c.expr, vars); break;
        case 'atribuir':
          if (!vars.has(c.nome)) erro(`a variável '${c.nome}' não foi declarada (declare com 'var ${c.nome} = ...;' no cabeçalho)`, c.pos);
          checarExpr(c.expr, vars);
          break;
        case 'se':
          checarExpr(c.cond, vars);
          checarComandos(c.entao, salaOrigem);
          if (c.senao) checarComandos(c.senao, salaOrigem);
          break;
        case 'ir':
          checarSala(c.alvo, c.pos);
          destinosIr.push({ de: salaOrigem, para: c.alvo });
          break;
        case 'dar': case 'remover': case 'revelar': checarObjeto(c.alvo, c.pos); break;
        case 'vitoria': temVitoria = true; break;
      }
    }
  }

  function indexarGatilhos(lista, permitidos, dono) {
    const mapa = {};
    for (const g of lista) {
      if (!permitidos.includes(g.evento)) {
        erro(`o evento 'ao ${g.evento}' não pode ser usado em ${dono} (permitidos: ${permitidos.join(', ')})`, g.pos);
      }
      if (mapa[g.evento]) erro(`'ao ${g.evento}' aparece duas vezes em ${dono}`, g.pos);
      mapa[g.evento] = g.corpo;
    }
    return mapa;
  }

  // valores iniciais das variáveis só podem usar variáveis declaradas antes
  const declaradasAntes = new Map();
  for (const c of programa.jogo.configs) {
    if (c.tipo !== 'var') continue;
    checarExpr(c.valor, declaradasAntes);
    declaradasAntes.set(c.nome, c);
  }

  for (const s of programa.salas) {
    const direcoes = new Set();
    for (const sd of s.saidas) {
      if (direcoes.has(sd.direcao)) erro(`a sala '${s.id}' tem duas saídas na direção '${sd.direcao}'`, sd.pos);
      direcoes.add(sd.direcao);
      checarSala(sd.destino, sd.posDestino);
      if (sd.condicao) checarExpr(sd.condicao, vars);
    }
    s.gatilhosPorEvento = indexarGatilhos(s.gatilhos, EVENTOS_SALA, `uma sala ('${s.id}')`);
    for (const g of s.gatilhos) checarComandos(g.corpo, s.id);

    for (const o of s.objetos) {
      const obj = objetos.get(o.id);
      obj.gatilhosPorEvento = indexarGatilhos(o.gatilhos, EVENTOS_OBJETO, `um objeto ('${o.id}')`);
      for (const g of o.gatilhos) checarComandos(g.corpo, s.id);
    }
  }

  // ---------- 3. Avisos (não impedem o jogo de rodar) ----------
  if (!temVitoria && erros.length === 0) {
    aviso("nenhum comando 'vitoria' foi encontrado: o jogo não pode ser vencido", programa.jogo.pos);
  }

  // Salas inalcançáveis: busca em largura no grafo de salas
  if (inicio && salas.has(inicio.sala)) {
    const vizinhos = new Map([...salas.keys()].map((id) => [id, []]));
    for (const s of programa.salas) for (const sd of s.saidas) if (salas.has(sd.destino)) vizinhos.get(s.id).push(sd.destino);
    for (const { de, para } of destinosIr) if (salas.has(para)) vizinhos.get(de).push(para);
    const visitadas = new Set([inicio.sala]);
    const fila = [inicio.sala];
    while (fila.length) for (const v of vizinhos.get(fila.shift())) if (!visitadas.has(v)) { visitadas.add(v); fila.push(v); }
    for (const s of programa.salas) {
      if (!visitadas.has(s.id)) aviso(`a sala '${s.id}' nunca pode ser alcançada a partir de '${inicio.sala}'`, s.pos);
    }
  }

  const mundo = erros.length
    ? null
    : { nome: programa.jogo.nome, intro, inicio: inicio.sala, vars: [...vars.values()], salas, objetos };
  return { mundo, erros, avisos };
}
