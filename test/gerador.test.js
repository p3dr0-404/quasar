// Testes das gramáticas .glc, do gerador e da GLC de aventuras.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { lerGramatica, gerar } from '../src/glc.js';
import { compilar } from '../src/semantica.js';
import { resolver } from '../src/resolvedor.js';

const ler = (arq) => lerGramatica(readFileSync(new URL(`../gramaticas/${arq}`, import.meta.url), 'utf8')).gramatica;

test('glc: leitura com alternativas, continuação e ε', () => {
  const { gramatica } = lerGramatica(`
    # comentário
    <S> ::= 'a' <S> 'b'
          | ε
    <X> ::= 'uma regra '
            'em duas linhas'
  `);
  assert.equal(gramatica.inicial, 'S');
  assert.equal(gramatica.regras.get('S').length, 2);
  assert.equal(gramatica.regras.get('S')[1].simbolos.length, 0);
  assert.deepEqual(gramatica.regras.get('X')[0].simbolos.map((s) => s.valor), ['uma regra ', 'em duas linhas']);
});

test('glc: detecta não-terminal indefinido, improdutivo e inalcançável', () => {
  assert.throws(() => lerGramatica("<S> ::= <A> 'x'"), /<A> é usado mas nunca definido/);
  assert.throws(() => lerGramatica("<S> ::= 'a' <S>"), /improdutivos.*<S>/);
  const { avisos } = lerGramatica("<S> ::= 'a'\n<Z> ::= 'z'");
  assert.match(avisos[0], /<Z> nunca é alcançado/);
});

test('gerador: toda cadeia de <S> → a<S>b | ε é da forma aⁿbⁿ', () => {
  const g = ler('exemplos/anbn.glc');
  for (let semente = 0; semente < 200; semente++) {
    const { cadeia } = gerar(g, { semente, maxProfundidade: 10 });
    assert.match(cadeia, /^(a*)(b*)$/);
    const n = cadeia.length / 2;
    assert.equal(cadeia, 'a'.repeat(n) + 'b'.repeat(n));
  }
});

test('gerador: expressões geradas têm parênteses balanceados', () => {
  const g = ler('exemplos/expressoes.glc');
  for (let semente = 0; semente < 200; semente++) {
    let nivel = 0;
    for (const c of gerar(g, { semente, maxProfundidade: 6 }).cadeia) {
      nivel += c === '(' ? 1 : c === ')' ? -1 : 0;
      assert.ok(nivel >= 0);
    }
    assert.equal(nivel, 0);
  }
});

test('gerador: a derivação mais à esquerda termina na cadeia gerada', () => {
  const g = ler('exemplos/fabula.glc');
  const { cadeia, passos } = gerar(g, { semente: 3, registrarDerivacao: true });
  assert.equal(passos[0], '[<Fabula>]');
  assert.equal(passos.at(-1), cadeia);
  // em cada passo, o não-terminal substituído é sempre o mais à esquerda
  for (const p of passos.slice(0, -1)) assert.equal(p.indexOf('<'), p.indexOf('[<') + 1);
});

test('gerador: mesma semente, mesma cadeia', () => {
  const g = ler('exemplos/fabula.glc');
  assert.equal(gerar(g, { semente: 99 }).cadeia, gerar(g, { semente: 99 }).cadeia);
});

test('aventuras geradas: todas são programas Quasar válidos e vencíveis', () => {
  const g = ler('aventura.glc');
  const obstaculos = new Set();
  for (let semente = 1; semente <= 150; semente++) {
    const { cadeia } = gerar(g, { semente, maxProfundidade: 12 });
    const { mundo, erros } = compilar(cadeia);
    assert.deepEqual(erros.map((e) => e.message), [], `semente ${semente}`);
    const { caminho } = resolver(mundo, { semente });
    assert.ok(caminho, `aventura da semente ${semente} não tem solução`);
    obstaculos.add(mundo.objetos.get('obstaculo').gatilhosPorEvento.falar ? 'negociacao' : cadeia.includes('sorteio') ? 'combate' : 'enigma');
  }
  // as três variantes de desafio aparecem
  assert.deepEqual([...obstaculos].sort(), ['combate', 'enigma', 'negociacao']);
});
