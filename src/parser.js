// =====================================================================
//  ANALISADOR SINTÁTICO (parser descendente recursivo)
//
//  Cada não-terminal da gramática (gramaticas/quasar.bnf) virou uma
//  função com o mesmo nome. Para escolher a produção, cada função
//  olha só o PRÓXIMO token (a gramática é LL(1)).
//
//  Relação com Autômatos de Pilha:
//    a pilha de chamadas de funções do JavaScript faz o papel da
//    pilha do AP. Quando 'Sala' chama 'MembrosSala', que chama
//    'Objeto', que chama 'Gatilho'..., estamos empilhando
//    não-terminais; quando cada função retorna, desempilhamos.
//    É exatamente a construção GLC → AP do Sipser (Lema 2.21),
//    só que determinística, graças à propriedade LL(1).
//
//  Regras do tipo  X → Y X | ε  (repetição) foram escritas como
//  laços 'while'. É a mesma coisa que a recursão à direita, só que
//  sem gastar pilha à toa.
//
//  O resultado é uma AST (árvore sintática abstrata): uma versão
//  enxuta da árvore de derivação, sem os tokens de pontuação.
// =====================================================================

import { tokenizar } from './lexer.js';
import { ErroQuasar } from './erros.js';

export function analisar(fonte) {
  return new Parser(tokenizar(fonte)).Programa();
}

function descreverToken(t) {
  switch (t.tipo) {
    case 'ID': return `identificador '${t.valor}'`;
    case 'NUM': return `número ${t.valor}`;
    case 'STRING': return `texto "${t.valor.length > 20 ? t.valor.slice(0, 20) + '…' : t.valor}"`;
    case 'EOF': return 'fim do arquivo';
    default: return `'${t.tipo}'`;
  }
}

const descreverTipo = (tipo) =>
  ({ ID: 'um identificador', NUM: 'um número', STRING: 'um texto entre aspas', EOF: 'fim do arquivo' })[tipo] ?? `'${tipo}'`;

const EVENTOS = ['entrar', 'examinar', 'pegar', 'usar', 'falar'];
const OP_REL = ['==', '!=', '<', '<=', '>', '>='];

class Parser {
  constructor(tokens) {
    this.tokens = tokens;
    this.i = 0;
  }

  // ---------------- utilitários ----------------
  get atual() { return this.tokens[this.i]; }
  ve(...tipos) { return tipos.includes(this.atual.tipo); }

  /**
   * Onde apontar o erro: normalmente no token atual. Mas se faltou um
   * ';' ou o arquivo acabou, é mais útil apontar logo DEPOIS do token
   * anterior (onde o símbolo deveria estar).
   */
  posicaoDoErro(tipoEsperado) {
    const t = this.atual;
    const anterior = this.tokens[this.i - 1];
    if (anterior && (tipoEsperado === ';' || t.tipo === 'EOF')) {
      return { linha: anterior.linha, coluna: anterior.coluna + anterior.tam };
    }
    return t;
  }

  /** Consome um token do tipo esperado ou lança erro de sintaxe. */
  espera(tipo, contexto) {
    const t = this.atual;
    if (t.tipo !== tipo) {
      throw new ErroQuasar(
        'sintaxe',
        `esperava ${descreverTipo(tipo)}${contexto ? ` ${contexto}` : ''}, mas encontrei ${descreverToken(t)}`,
        this.posicaoDoErro(tipo),
      );
    }
    this.i++;
    return t;
  }

  erro(oQueEsperava) {
    const t = this.atual;
    throw new ErroQuasar('sintaxe', `esperava ${oQueEsperava}, mas encontrei ${descreverToken(t)}`, this.posicaoDoErro());
  }

  // ---------------- <Programa> ::= <Cabecalho> <Salas> ----------------
  Programa() {
    const jogo = this.Cabecalho();
    const salas = this.Salas();
    this.espera('EOF', 'depois da última sala');
    return { jogo, salas };
  }

  // <Cabecalho> ::= 'jogo' STRING '{' <Configs> '}'
  Cabecalho() {
    const ini = this.espera('jogo', 'no início do arquivo');
    const nome = this.espera('STRING', "depois de 'jogo'").valor;
    this.espera('{', 'para abrir o cabeçalho do jogo');
    const configs = this.Configs();
    this.espera('}', 'para fechar o cabeçalho do jogo');
    return { nome, configs, pos: pos(ini) };
  }

  // <Configs> ::= <Config> <Configs> | ε
  Configs() {
    const lista = [];
    while (this.ve('inicio', 'intro', 'var')) lista.push(this.Config());
    return lista;
  }

  // <Config> ::= 'inicio' ':' ID ';' | 'intro' STRING ';' | 'var' ID '=' <Expr> ';'
  Config() {
    const t = this.atual;
    if (this.ve('inicio')) {
      this.i++;
      this.espera(':', "depois de 'inicio'");
      const sala = this.espera('ID', 'com o nome da sala inicial');
      this.espera(';', 'no fim da configuração');
      return { tipo: 'inicio', sala: sala.valor, pos: pos(sala) };
    }
    if (this.ve('intro')) {
      this.i++;
      const texto = this.espera('STRING', "depois de 'intro'").valor;
      this.espera(';', 'no fim da configuração');
      return { tipo: 'intro', texto, pos: pos(t) };
    }
    this.espera('var');
    const nome = this.espera('ID', "com o nome da variável depois de 'var'");
    this.espera('=', 'na declaração da variável');
    const valor = this.Expr();
    this.espera(';', 'no fim da declaração da variável');
    return { tipo: 'var', nome: nome.valor, valor, pos: pos(nome) };
  }

  // <Salas> ::= <Sala> <Salas> | ε
  Salas() {
    const lista = [];
    while (!this.ve('EOF')) {
      if (!this.ve('sala')) this.erro("'sala'");
      lista.push(this.Sala());
    }
    return lista;
  }

  // <Sala> ::= 'sala' ID STRING '{' <MembrosSala> '}'
  Sala() {
    this.espera('sala');
    const id = this.espera('ID', "com o identificador da sala depois de 'sala'");
    const titulo = this.espera('STRING', 'com o título da sala').valor;
    this.espera('{', 'para abrir a sala');
    const sala = { id: id.valor, titulo, descricoes: [], saidas: [], objetos: [], gatilhos: [], pos: pos(id) };
    this.MembrosSala(sala);
    this.espera('}', `para fechar a sala '${id.valor}'`);
    return sala;
  }

  // <MembrosSala> ::= <MembroSala> <MembrosSala> | ε
  MembrosSala(sala) {
    while (!this.ve('}', 'EOF')) this.MembroSala(sala);
  }

  // <MembroSala> ::= 'descricao' STRING ';' | <Saida> | <Objeto> | <Gatilho>
  MembroSala(sala) {
    if (this.ve('descricao')) {
      this.i++;
      sala.descricoes.push(this.espera('STRING', "depois de 'descricao'").valor);
      this.espera(';', 'no fim da descrição');
    } else if (this.ve('saida')) {
      sala.saidas.push(this.Saida());
    } else if (this.ve('objeto')) {
      sala.objetos.push(this.Objeto());
    } else if (this.ve('ao')) {
      sala.gatilhos.push(this.Gatilho());
    } else {
      this.erro("'descricao', 'saida', 'objeto', 'ao' ou '}'");
    }
  }

  // <Saida> ::= 'saida' ID '->' ID <Guarda> ';'
  Saida() {
    this.espera('saida');
    const direcao = this.espera('ID', "com a direção depois de 'saida'");
    this.espera('->', 'entre a direção e a sala de destino');
    const destino = this.espera('ID', "com a sala de destino depois de '->'");
    const { condicao, bloqueio } = this.Guarda();
    this.espera(';', 'no fim da saída');
    return { direcao: direcao.valor, destino: destino.valor, condicao, bloqueio, pos: pos(direcao), posDestino: pos(destino) };
  }

  // <Guarda> ::= 'se' <Expr> <Bloqueio> | ε
  Guarda() {
    if (!this.ve('se')) return { condicao: null, bloqueio: null };
    this.i++;
    const condicao = this.Expr();
    const bloqueio = this.Bloqueio();
    return { condicao, bloqueio };
  }

  // <Bloqueio> ::= 'senao' STRING | ε
  Bloqueio() {
    if (!this.ve('senao')) return null;
    this.i++;
    return this.espera('STRING', "com a mensagem de bloqueio depois de 'senao'").valor;
  }

  // <Objeto> ::= 'objeto' ID STRING '{' <MembrosObj> '}'
  Objeto() {
    this.espera('objeto');
    const id = this.espera('ID', "com o identificador do objeto depois de 'objeto'");
    const nome = this.espera('STRING', 'com o nome do objeto').valor;
    this.espera('{', 'para abrir o objeto');
    const obj = { id: id.valor, nome, descricao: null, pegavel: false, oculto: false, gatilhos: [], pos: pos(id) };
    this.MembrosObj(obj);
    this.espera('}', `para fechar o objeto '${id.valor}'`);
    return obj;
  }

  // <MembrosObj> ::= <MembroObj> <MembrosObj> | ε
  MembrosObj(obj) {
    while (!this.ve('}', 'EOF')) this.MembroObj(obj);
  }

  // <MembroObj> ::= 'descricao' STRING ';' | 'pegavel' ';' | 'oculto' ';' | <Gatilho>
  MembroObj(obj) {
    if (this.ve('descricao')) {
      this.i++;
      obj.descricao = this.espera('STRING', "depois de 'descricao'").valor;
      this.espera(';', 'no fim da descrição');
    } else if (this.ve('pegavel')) {
      this.i++;
      obj.pegavel = true;
      this.espera(';', "depois de 'pegavel'");
    } else if (this.ve('oculto')) {
      this.i++;
      obj.oculto = true;
      this.espera(';', "depois de 'oculto'");
    } else if (this.ve('ao')) {
      obj.gatilhos.push(this.Gatilho());
    } else {
      this.erro("'descricao', 'pegavel', 'oculto', 'ao' ou '}'");
    }
  }

  // <Gatilho> ::= 'ao' <Evento> <Bloco>
  Gatilho() {
    const ao = this.espera('ao');
    const evento = this.Evento();
    const corpo = this.Bloco();
    return { evento, corpo, pos: pos(ao) };
  }

  // <Evento> ::= 'entrar' | 'examinar' | 'pegar' | 'usar' | 'falar'
  Evento() {
    if (!this.ve(...EVENTOS)) this.erro(`um evento depois de 'ao' (${EVENTOS.join(', ')})`);
    return this.tokens[this.i++].tipo;
  }

  // <Bloco> ::= '{' <Comandos> '}'
  Bloco() {
    this.espera('{', 'para abrir o bloco de comandos');
    const comandos = this.Comandos();
    this.espera('}', 'para fechar o bloco de comandos');
    return comandos;
  }

  // <Comandos> ::= <Comando> <Comandos> | ε
  Comandos() {
    const lista = [];
    while (!this.ve('}', 'EOF')) lista.push(this.Comando());
    return lista;
  }

  // <Comando> ::= 'dizer' <Expr> ';' | ID '=' <Expr> ';' | <Se> | 'ir' ID ';'
  //             | 'dar' ID ';' | 'remover' ID ';' | 'revelar' ID ';'
  //             | 'vitoria' STRING ';' | 'derrota' STRING ';'
  Comando() {
    const t = this.atual;
    switch (t.tipo) {
      case 'dizer': {
        this.i++;
        const expr = this.Expr();
        this.espera(';', 'no fim do comando dizer');
        return { tipo: 'dizer', expr, pos: pos(t) };
      }
      case 'ID': {
        this.i++;
        this.espera('=', `depois de '${t.valor}' (um comando que começa com um nome deve ser uma atribuição)`);
        const expr = this.Expr();
        this.espera(';', 'no fim da atribuição');
        return { tipo: 'atribuir', nome: t.valor, expr, pos: pos(t) };
      }
      case 'se':
        return this.Se();
      case 'ir': case 'dar': case 'remover': case 'revelar': {
        this.i++;
        const alvo = this.espera('ID', `depois de '${t.tipo}'`);
        this.espera(';', `no fim do comando ${t.tipo}`);
        return { tipo: t.tipo, alvo: alvo.valor, pos: pos(alvo) };
      }
      case 'vitoria': case 'derrota': {
        this.i++;
        const msg = this.espera('STRING', `com a mensagem depois de '${t.tipo}'`).valor;
        this.espera(';', `no fim do comando ${t.tipo}`);
        return { tipo: t.tipo, msg, pos: pos(t) };
      }
      default:
        this.erro("um comando (dizer, se, ir, dar, remover, revelar, vitoria, derrota ou atribuição) ou '}'");
    }
  }

  // <Se> ::= 'se' <Expr> <Bloco> <Senao>
  Se() {
    const t = this.espera('se');
    const cond = this.Expr();
    const entao = this.Bloco();
    const senao = this.Senao();
    return { tipo: 'se', cond, entao, senao, pos: pos(t) };
  }

  // <Senao> ::= 'senao' <Bloco> | 'senao' <Se> | ε
  //   (as duas primeiras alternativas começam com 'senao'; olhamos o
  //    token seguinte para decidir — '{' ou 'se')
  Senao() {
    if (!this.ve('senao')) return null;
    this.i++;
    if (this.ve('se')) return [this.Se()];
    if (this.ve('{')) return this.Bloco();
    this.erro("'{' ou 'se' depois de 'senao'");
  }

  // ======================= EXPRESSÕES =======================
  // <Expr> ::= <Ou>
  Expr() { return this.Ou(); }

  // <Ou> ::= <E> <OuResto>      <OuResto> ::= 'ou' <E> <OuResto> | ε
  // A gramática é recursiva à direita, mas montamos a árvore
  // associando à esquerda:  a ou b ou c  =  (a ou b) ou c
  Ou() {
    let esq = this.E();
    while (this.ve('ou')) {
      const op = this.tokens[this.i++];
      esq = { tipo: 'bin', op: 'ou', esq, dir: this.E(), pos: pos(op) };
    }
    return esq;
  }

  // <E> ::= <Nao> <EResto>      <EResto> ::= 'e' <Nao> <EResto> | ε
  E() {
    let esq = this.Nao();
    while (this.ve('e')) {
      const op = this.tokens[this.i++];
      esq = { tipo: 'bin', op: 'e', esq, dir: this.Nao(), pos: pos(op) };
    }
    return esq;
  }

  // <Nao> ::= 'nao' <Nao> | <Comparacao>
  Nao() {
    if (this.ve('nao')) {
      const t = this.tokens[this.i++];
      return { tipo: 'nao', expr: this.Nao(), pos: pos(t) };
    }
    return this.Comparacao();
  }

  // <Comparacao> ::= <Soma> <CompResto>     <CompResto> ::= <OpRel> <Soma> | ε
  Comparacao() {
    const esq = this.Soma();
    if (this.ve(...OP_REL)) {
      const op = this.tokens[this.i++];
      return { tipo: 'bin', op: op.tipo, esq, dir: this.Soma(), pos: pos(op) };
    }
    return esq;
  }

  // <Soma> ::= <Termo> <SomaResto>   <SomaResto> ::= ('+'|'-') <Termo> <SomaResto> | ε
  Soma() {
    let esq = this.Termo();
    while (this.ve('+', '-')) {
      const op = this.tokens[this.i++];
      esq = { tipo: 'bin', op: op.tipo, esq, dir: this.Termo(), pos: pos(op) };
    }
    return esq;
  }

  // <Termo> ::= <Unario> <TermoResto>  <TermoResto> ::= ('*'|'/'|'%') <Unario> <TermoResto> | ε
  Termo() {
    let esq = this.Unario();
    while (this.ve('*', '/', '%')) {
      const op = this.tokens[this.i++];
      esq = { tipo: 'bin', op: op.tipo, esq, dir: this.Unario(), pos: pos(op) };
    }
    return esq;
  }

  // <Unario> ::= '-' <Unario> | <Primario>
  Unario() {
    if (this.ve('-')) {
      const t = this.tokens[this.i++];
      return { tipo: 'neg', expr: this.Unario(), pos: pos(t) };
    }
    return this.Primario();
  }

  // <Primario> ::= NUM | STRING | 'verdadeiro' | 'falso' | ID | 'tem' ID
  //              | 'em' ID | 'sorteio' '(' <Expr> ')' | '(' <Expr> ')'
  Primario() {
    const t = this.atual;
    switch (t.tipo) {
      case 'NUM': this.i++; return { tipo: 'num', valor: t.valor, pos: pos(t) };
      case 'STRING': this.i++; return { tipo: 'str', valor: t.valor, pos: pos(t) };
      case 'verdadeiro': this.i++; return { tipo: 'bool', valor: true, pos: pos(t) };
      case 'falso': this.i++; return { tipo: 'bool', valor: false, pos: pos(t) };
      case 'ID': this.i++; return { tipo: 'var', nome: t.valor, pos: pos(t) };
      case 'tem': case 'em': {
        this.i++;
        const alvo = this.espera('ID', `depois de '${t.tipo}'`);
        return { tipo: t.tipo, alvo: alvo.valor, pos: pos(alvo) };
      }
      case 'sorteio': {
        this.i++;
        this.espera('(', "depois de 'sorteio'");
        const expr = this.Expr();
        this.espera(')', 'para fechar o sorteio');
        return { tipo: 'sorteio', expr, pos: pos(t) };
      }
      case '(': {
        this.i++;
        const expr = this.Expr();
        this.espera(')', 'para fechar o parêntese');
        return expr;
      }
      default:
        this.erro('uma expressão (número, texto, variável, verdadeiro/falso, tem, em, sorteio ou parênteses)');
    }
  }
}

const pos = (t) => ({ linha: t.linha, coluna: t.coluna });
