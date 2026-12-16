// Testes do léxico, do parser e da análise semântica.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { tokenizar } from '../src/lexer.js';
import { analisar } from '../src/parser.js';
import { compilar } from '../src/semantica.js';
import { ErroQuasar } from '../src/erros.js';

const exemplo = readFileSync(new URL('../exemplos/estacao-kepler.qsr', import.meta.url), 'utf8');

// Monta um programa mínimo em volta de um corpo de sala
const programa = (corpoSala, cabecalho = 'inicio: s;') => `jogo "T" { ${cabecalho} }\nsala s "S" {\n${corpoSala}\n}`;

function erroDe(fn) {
  try { fn(); } catch (e) { if (e instanceof ErroQuasar) return e; throw e; }
  assert.fail('esperava um ErroQuasar');
}

// ---------------- léxico ----------------
test('léxico: tipos de token e posições', () => {
  const toks = tokenizar('sala ponte "Ponte" { saida n -> x; } # comentário\n42');
  assert.deepEqual(toks.map((t) => t.tipo), ['sala', 'ID', 'STRING', '{', 'saida', 'ID', '->', 'ID', ';', '}', 'NUM', 'EOF']);
  assert.equal(toks[10].linha, 2);
  assert.equal(toks[10].valor, 42);
});

test('léxico: palavras-chave aceitam acento, identificadores não mudam', () => {
  const toks = tokenizar('descrição senão não início ação');
  assert.deepEqual(toks.map((t) => t.tipo), ['descricao', 'senao', 'nao', 'inicio', 'ID', 'EOF']);
  assert.equal(toks[4].valor, 'ação');
});

test('léxico: escapes em textos e erros', () => {
  assert.equal(tokenizar('"a\\"b\\nc"')[0].valor, 'a"b\nc');
  assert.equal(erroDe(() => tokenizar('"aberto')).fase, 'léxico');
  assert.match(erroDe(() => tokenizar('x @ y')).message, /caractere inesperado '@'/);
  assert.match(erroDe(() => tokenizar('12abc')).message, /número mal formado/);
});

// ---------------- parser ----------------
test('parser: o exemplo completo é aceito', () => {
  const ast = analisar(exemplo);
  assert.equal(ast.jogo.nome, 'Estação Kepler-9');
  assert.equal(ast.salas.length, 5);
});

test('parser: precedência e associatividade vêm da gramática', () => {
  const expr = (src) => analisar(programa(`ao entrar { dizer ${src}; }`)).salas[0].gatilhos[0].corpo[0].expr;
  // 1 + 2 * 3  ==  1 + (2 * 3)
  const e1 = expr('1 + 2 * 3');
  assert.equal(e1.op, '+');
  assert.equal(e1.dir.op, '*');
  // 10 - 3 - 2  ==  (10 - 3) - 2   (associa à esquerda)
  const e2 = expr('10 - 3 - 2');
  assert.equal(e2.op, '-');
  assert.equal(e2.esq.op, '-');
  // nao a e b ou c  ==  ((nao a) e b) ou c
  const e3 = expr('nao verdadeiro e falso ou verdadeiro');
  assert.equal(e3.op, 'ou');
  assert.equal(e3.esq.op, 'e');
  assert.equal(e3.esq.esq.tipo, 'nao');
});

test('parser: "senao se" encadeado', () => {
  const se = analisar(programa('ao entrar { se 1 > 2 { dizer "a"; } senao se 2 > 1 { dizer "b"; } senao { dizer "c"; } }'))
    .salas[0].gatilhos[0].corpo[0];
  assert.equal(se.tipo, 'se');
  assert.equal(se.senao[0].tipo, 'se');
  assert.equal(se.senao[0].senao[0].tipo, 'dizer');
});

test('parser: chaves obrigatórias evitam o "dangling else"', () => {
  const e = erroDe(() => analisar(programa('ao entrar { se verdadeiro se falso { dizer "x"; } senao { dizer "y"; } }')));
  assert.equal(e.fase, 'sintaxe');
  assert.match(e.message, /esperava '\{'/);
});

test('parser: erro de ";" faltando aponta logo depois do token anterior', () => {
  const fonte = 'jogo "T" { inicio: s; }\nsala s "S" {\n  descricao "sem ponto e vírgula"\n}';
  const e = erroDe(() => analisar(fonte));
  assert.equal(e.linha, 3);
  assert.equal(e.coluna, 34);
  assert.match(e.message, /esperava ';'/);
});

test('parser: chave não fechada é detectada no fim do arquivo', () => {
  const e = erroDe(() => analisar('jogo "T" { inicio: s; }\nsala s "S" {\n  ao entrar { dizer "oi"; \n}'));
  assert.match(e.message, /esperava '\}'.*fim do arquivo/);
});

// ---------------- semântica ----------------
test('semântica: o exemplo não tem erros nem avisos', () => {
  const { erros, avisos, mundo } = compilar(exemplo);
  assert.deepEqual(erros, []);
  assert.deepEqual(avisos, []);
  assert.equal(mundo.salas.size, 5);
});

test('semântica: referências inexistentes', () => {
  const { erros } = compilar(programa('saida n -> nada;\nao entrar { x = 1; dar fantasma; ir lugar_nenhum; }'));
  const msgs = erros.map((e) => e.message).join('\n');
  assert.match(msgs, /a sala 'nada' não existe/);
  assert.match(msgs, /a variável 'x' não foi declarada/);
  assert.match(msgs, /o objeto 'fantasma' não existe/);
  assert.match(msgs, /a sala 'lugar_nenhum' não existe/);
});

test('semântica: duplicatas, inicio inválido e evento no lugar errado', () => {
  const r1 = compilar('jogo "T" { inicio: x; }\nsala s "S" { }\nsala s "S2" { }');
  const m1 = r1.erros.map((e) => e.message).join('\n');
  assert.match(m1, /sala 's' foi declarada duas vezes/);
  assert.match(m1, /sala inicial 'x' não existe/);

  const r2 = compilar(programa('ao usar { dizer "x"; }'));
  assert.match(r2.erros[0].message, /'ao usar' não pode ser usado em uma sala/);

  const r3 = compilar(programa('objeto o "o" { ao examinar { } ao examinar { } }'));
  assert.match(r3.erros[0].message, /'ao examinar' aparece duas vezes/);
});

test('semântica: avisos de sala inalcançável e jogo sem vitória', () => {
  const { erros, avisos } = compilar('jogo "T" { inicio: a; }\nsala a "A" { }\nsala b "B" { }');
  assert.deepEqual(erros, []);
  const msgs = avisos.map((a) => a.message).join('\n');
  assert.match(msgs, /'b' nunca pode ser alcançada/);
  assert.match(msgs, /nenhum comando 'vitoria'/);
});
