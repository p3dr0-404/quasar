// =====================================================================
//  INTERPRETADOR / MOTOR DO JOGO
//
//  Recebe o "mundo" já validado (salas, objetos, variáveis) e
//  executa o jogo. Não faz entrada/saída diretamente: cada chamada a
//  executar("pegar cartao") devolve um array de linhas de texto.
//  Assim o motor pode ser usado pelo terminal (cli.js), pelos testes
//  e pelo resolvedor automático sem mudar nada.
// =====================================================================

import { ErroQuasar } from './erros.js';
import { normalizar, listar } from './texto.js';

const INV = '@inventario';

// Gerador de números pseudoaleatórios com semente (mulberry32).
// Com a mesma semente, os sorteios se repetem — bom para testes.
function proximoAleatorio(estado) {
  let t = (estado.rng = (estado.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// Sinal interno usado para interromper a execução quando o jogo acaba.
class FimDeJogo {}

const PALAVRAS_IGNORADAS = new Set(['o', 'a', 'os', 'as', 'um', 'uma', 'no', 'na', 'nos', 'nas', 'de', 'do', 'da', 'dos', 'das', 'com', 'para', 'pra', 'pro', 'em', 'ao', 'meu', 'minha']);
const ATALHOS_DIRECAO = { n: 'norte', s: 'sul', l: 'leste', o: 'oeste', c: 'cima', b: 'baixo' };
const VERBOS = {
  olhar: ['olhar', 'olha', 'l'],
  ir: ['ir', 'va', 'vai', 'andar', 'anda', 'seguir', 'mover'],
  pegar: ['pegar', 'pega', 'apanhar', 'coletar', 'recolher'],
  examinar: ['examinar', 'examina', 'x', 'ver', 'inspecionar', 'investigar', 'ler'],
  // atacar/abrir/consertar viram "usar": o evento 'ao usar' do objeto decide o que acontece
  usar: ['usar', 'usa', 'use', 'ativar', 'acionar', 'ligar', 'atacar', 'ataca', 'lutar', 'golpear', 'abrir', 'consertar', 'apertar'],
  falar: ['falar', 'fala', 'conversar', 'conversa'],
  inventario: ['inventario', 'i', 'inv', 'mochila'],
  ajuda: ['ajuda', 'help', '?', 'h'],
};
const VERBO_DE = new Map(Object.entries(VERBOS).flatMap(([v, ps]) => ps.map((p) => [p, v])));

export const AJUDA = [
  'Comandos:',
  '  olhar                 descreve o lugar onde você está',
  '  ir <direção>          anda numa direção (ou só digite a direção: norte, n, ...)',
  '  examinar <objeto>     olha um objeto de perto (atalho: x)',
  '  pegar <objeto>        coloca um objeto no inventário',
  '  usar <objeto>         usa um objeto (também: atacar, abrir, apertar...)',
  '  falar <alguém>        conversa com um personagem',
  '  inventario            mostra o que você carrega (atalho: i)',
  '  ajuda                 mostra esta lista',
  '  sair                  encerra o jogo',
];

export class Jogo {
  /**
   * @param {object} mundo   resultado de compilar(fonte).mundo
   * @param {{semente?:number, estado?:object}} opcoes
   */
  constructor(mundo, { semente = Date.now(), estado = null } = {}) {
    this.mundo = mundo;
    this.saida = [];
    this.profundidadeIr = 0;
    this.estado = estado ?? {
      sala: mundo.inicio,
      vars: {},
      local: Object.fromEntries([...mundo.objetos.values()].map((o) => [o.id, o.salaInicial])),
      revelados: {},
      rng: semente >>> 0,
      fim: null,
    };
  }

  /** Cópia independente do jogo (usada pelo resolvedor). */
  clonar() {
    return new Jogo(this.mundo, { estado: structuredClone(this.estado) });
  }

  get terminado() { return this.estado.fim !== null; }

  // ---------------- API pública ----------------

  /** Começa o jogo: intro, valores iniciais e descrição da primeira sala. */
  iniciar() {
    return this.rodar(() => {
      for (const v of this.mundo.vars) this.estado.vars[v.nome] = this.avaliar(v.valor);
      if (this.mundo.intro) this.dizer(this.mundo.intro, '');
      this.entrarNaSala(this.mundo.inicio);
    });
  }

  /** Executa um comando digitado pelo jogador. Devolve as linhas de resposta. */
  executar(linha) {
    if (this.terminado) return ['O jogo já terminou.'];
    return this.rodar(() => this.interpretarComandoDoJogador(linha));
  }

  rodar(acao) {
    this.saida = [];
    try {
      acao();
    } catch (e) {
      if (!(e instanceof FimDeJogo)) throw e;
    }
    return this.saida;
  }

  // ---------------- comandos do jogador ----------------

  interpretarComandoDoJogador(linha) {
    const palavras = normalizar(linha).replace(/[.,!]/g, ' ').split(/\s+/).filter(Boolean);
    if (palavras.length === 0) return;
    const [primeira, ...resto] = palavras;
    const verbo = VERBO_DE.get(primeira);
    const args = resto.filter((p) => !PALAVRAS_IGNORADAS.has(p));

    // Só a direção ("norte", "n"). 'l' vale como "leste" se houver saída leste.
    const saidaDireta = resto.length === 0 ? this.saidaPara(primeira) : null;
    if (saidaDireta && (!verbo || primeira === 'l')) return this.andar(saidaDireta);
    if (!verbo) return this.dizer('Não entendi. Digite "ajuda" para ver os comandos.');

    switch (verbo) {
      case 'ajuda': return AJUDA.forEach((l) => this.dizer(l));
      case 'olhar':
        if (args.length) return this.examinar(args);
        return this.descreverSala();
      case 'inventario': return this.mostrarInventario();
      case 'ir': {
        // a direção é a última palavra: "ir para o norte" -> "norte"
        const direcao = resto.at(-1);
        if (!direcao) return this.dizer('Ir para onde?');
        const saida = this.saidaPara(direcao);
        if (!saida) return this.dizer(`Não há saída para '${direcao}' aqui.`);
        return this.andar(saida);
      }
      case 'examinar': return this.examinar(args);
      case 'pegar': return this.pegar(args);
      case 'usar': return this.acaoSimples(args, 'usar', 'Nada acontece.');
      case 'falar': return this.acaoSimples(args, 'falar', (o) => `${capitalizar(o.nome)} não responde.`);
    }
  }

  saidaPara(palavra) {
    const sala = this.mundo.salas.get(this.estado.sala);
    const alvo = ATALHOS_DIRECAO[palavra] ?? palavra;
    return sala.saidas.find((s) => normalizar(s.direcao) === alvo || normalizar(s.direcao) === palavra);
  }

  andar(saida) {
    if (saida.condicao && !this.avaliarCondicao(saida.condicao)) {
      return this.dizer(saida.bloqueio ?? 'O caminho está bloqueado.');
    }
    this.entrarNaSala(saida.destino);
  }

  examinar(args) {
    if (!args.length) return this.dizer('Examinar o quê?');
    const obj = this.resolverObjeto(args);
    if (!obj) return;
    const gatilho = obj.gatilhosPorEvento.examinar;
    if (obj.descricao) this.dizer(obj.descricao);
    else if (!gatilho) this.dizer(`Nada de especial em ${obj.nome}.`);
    if (gatilho) this.executarBloco(gatilho);
  }

  pegar(args) {
    if (!args.length) return this.dizer('Pegar o quê?');
    const obj = this.resolverObjeto(args);
    if (!obj) return;
    if (this.estado.local[obj.id] === INV) return this.dizer(`Você já está com ${obj.nome}.`);
    const gatilho = obj.gatilhosPorEvento.pegar;
    if (obj.pegavel) {
      this.estado.local[obj.id] = INV;
      this.dizer(`Você pegou: ${obj.nome}.`);
    } else if (!gatilho) {
      return this.dizer(`Não dá para pegar ${obj.nome}.`);
    }
    if (gatilho) this.executarBloco(gatilho);
  }

  acaoSimples(args, evento, padrao) {
    if (!args.length) return this.dizer(`${capitalizar(evento)} o quê?`);
    const obj = this.resolverObjeto(args);
    if (!obj) return;
    const gatilho = obj.gatilhosPorEvento[evento];
    if (gatilho) this.executarBloco(gatilho);
    else this.dizer(typeof padrao === 'function' ? padrao(obj) : padrao);
  }

  mostrarInventario() {
    const itens = this.objetosEm(INV).map((o) => o.nome);
    this.dizer(itens.length ? `Você carrega: ${listar(itens)}.` : 'Você não carrega nada.');
  }

  /** Encontra o objeto que o jogador quis dizer entre os que estão ao alcance. */
  resolverObjeto(args) {
    const aoAlcance = [...this.objetosVisiveisNaSala(), ...this.objetosEm(INV)];
    const junto = args.join('_');
    const exato = aoAlcance.filter((o) => normalizar(o.id) === junto);
    if (exato.length === 1) return exato[0];
    const candidatos = aoAlcance.filter((o) => {
      const palavrasNome = new Set([...normalizar(o.nome).split(/\W+/), ...normalizar(o.id).split('_')]);
      return args.every((a) => palavrasNome.has(a));
    });
    if (candidatos.length === 1) return candidatos[0];
    if (candidatos.length > 1) {
      this.dizer(`Qual deles? ${listar(candidatos.map((o) => o.nome))}.`);
      return null;
    }
    this.dizer(`Você não vê nenhum "${args.join(' ')}" por aqui.`);
    return null;
  }

  objetosEm(lugar) {
    return [...this.mundo.objetos.values()].filter((o) => this.estado.local[o.id] === lugar);
  }

  objetosVisiveisNaSala() {
    return this.objetosEm(this.estado.sala).filter((o) => !o.oculto || this.estado.revelados[o.id]);
  }

  // ---------------- salas ----------------

  entrarNaSala(id) {
    if (++this.profundidadeIr > 50) {
      throw new ErroQuasar('execução', `laço infinito de 'ir' detectado ao entrar em '${id}'`);
    }
    try {
      this.estado.sala = id;
      this.descreverSala();
      const gatilho = this.mundo.salas.get(id).gatilhosPorEvento.entrar;
      if (gatilho) this.executarBloco(gatilho);
    } finally {
      this.profundidadeIr--;
    }
  }

  descreverSala() {
    const sala = this.mundo.salas.get(this.estado.sala);
    this.dizer(`== ${sala.titulo} ==`);
    for (const d of sala.descricoes) this.dizer(d);
    const objs = this.objetosVisiveisNaSala().map((o) => o.nome);
    if (objs.length) this.dizer(`Você vê aqui: ${listar(objs)}.`);
    const saidas = sala.saidas.map((s) => s.direcao);
    this.dizer(saidas.length ? `Saídas: ${saidas.join(', ')}.` : 'Não há saídas visíveis.');
  }

  // ---------------- comandos do script ----------------

  executarBloco(comandos) {
    for (const c of comandos) this.executarComando(c);
  }

  executarComando(c) {
    const est = this.estado;
    switch (c.tipo) {
      case 'dizer': return this.dizer(formatar(this.avaliar(c.expr)));
      case 'atribuir': est.vars[c.nome] = this.avaliar(c.expr); return;
      case 'se':
        if (this.avaliarCondicao(c.cond)) this.executarBloco(c.entao);
        else if (c.senao) this.executarBloco(c.senao);
        return;
      case 'ir': return this.entrarNaSala(c.alvo);
      case 'dar': est.local[c.alvo] = INV; est.revelados[c.alvo] = true; return;
      case 'remover': est.local[c.alvo] = null; return;
      case 'revelar': est.revelados[c.alvo] = true; return;
      case 'vitoria':
      case 'derrota':
        this.dizer(c.msg);
        this.dizer(c.tipo === 'vitoria' ? '*** VOCÊ VENCEU! ***' : '*** FIM DE JOGO ***');
        est.fim = { tipo: c.tipo, msg: c.msg };
        throw new FimDeJogo();
    }
  }

  // ---------------- expressões ----------------

  avaliarCondicao(expr) {
    const v = this.avaliar(expr);
    if (typeof v !== 'boolean') {
      throw new ErroQuasar('execução', `a condição deveria ser verdadeiro/falso, mas deu ${descreverValor(v)}`, expr.pos);
    }
    return v;
  }

  avaliar(e) {
    const est = this.estado;
    switch (e.tipo) {
      case 'num': case 'str': case 'bool': return e.valor;
      case 'var': return est.vars[e.nome];
      case 'tem': return est.local[e.alvo] === INV;
      case 'em': return est.sala === e.alvo;
      case 'sorteio': {
        const n = this.avaliar(e.expr);
        if (typeof n !== 'number' || n < 1) throw new ErroQuasar('execução', `sorteio precisa de um número >= 1, mas recebeu ${descreverValor(n)}`, e.pos);
        return 1 + Math.floor(proximoAleatorio(est) * n);
      }
      case 'neg': return -this.numero(this.avaliar(e.expr), '-', e.pos);
      case 'nao': return !this.booleano(this.avaliar(e.expr), 'nao', e.pos);
      case 'bin': return this.avaliarBinaria(e);
    }
    throw new Error(`expressão desconhecida: ${e.tipo}`);
  }

  avaliarBinaria(e) {
    // 'e' e 'ou' são de curto-circuito
    if (e.op === 'e') return this.booleano(this.avaliar(e.esq), 'e', e.pos) && this.booleano(this.avaliar(e.dir), 'e', e.pos);
    if (e.op === 'ou') return this.booleano(this.avaliar(e.esq), 'ou', e.pos) || this.booleano(this.avaliar(e.dir), 'ou', e.pos);

    const a = this.avaliar(e.esq);
    const b = this.avaliar(e.dir);
    switch (e.op) {
      case '==': return a === b;
      case '!=': return a !== b;
      case '+':
        if (typeof a === 'string' || typeof b === 'string') return formatar(a) + formatar(b);
        return this.numero(a, '+', e.pos) + this.numero(b, '+', e.pos);
    }
    const x = this.numero(a, e.op, e.pos);
    const y = this.numero(b, e.op, e.pos);
    switch (e.op) {
      case '-': return x - y;
      case '*': return x * y;
      case '/': case '%':
        if (y === 0) throw new ErroQuasar('execução', 'divisão por zero', e.pos);
        return e.op === '/' ? Math.trunc(x / y) : x % y;
      case '<': return x < y;
      case '<=': return x <= y;
      case '>': return x > y;
      case '>=': return x >= y;
    }
  }

  numero(v, op, pos) {
    if (typeof v !== 'number') throw new ErroQuasar('execução', `o operador '${op}' precisa de números, mas recebeu ${descreverValor(v)}`, pos);
    return v;
  }

  booleano(v, op, pos) {
    if (typeof v !== 'boolean') throw new ErroQuasar('execução', `o operador '${op}' precisa de verdadeiro/falso, mas recebeu ${descreverValor(v)}`, pos);
    return v;
  }

  dizer(...linhas) { this.saida.push(...linhas); }
}

function formatar(v) {
  if (v === true) return 'verdadeiro';
  if (v === false) return 'falso';
  return String(v);
}

function descreverValor(v) {
  if (typeof v === 'string') return `o texto "${v}"`;
  if (typeof v === 'number') return `o número ${v}`;
  return formatar(v);
}

const capitalizar = (s) => s.charAt(0).toUpperCase() + s.slice(1);
