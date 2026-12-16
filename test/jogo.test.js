// Testes do interpretador (motor do jogo) e do resolvedor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { compilar } from '../src/semantica.js';
import { Jogo } from '../src/interpretador.js';
import { resolver } from '../src/resolvedor.js';
import { ErroQuasar } from '../src/erros.js';

const exemplo = compilar(readFileSync(new URL('../exemplos/estacao-kepler.qsr', import.meta.url), 'utf8')).mundo;

function mundo(fonte) {
  const r = compilar(fonte);
  assert.deepEqual(r.erros, [], r.erros.map((e) => e.message).join('\n'));
  return r.mundo;
}

function jogar(m, comandos, semente = 1) {
  const jogo = new Jogo(m, { semente });
  const saida = [...jogo.iniciar()];
  for (const c of comandos) saida.push(...jogo.executar(c));
  return { jogo, texto: saida.join('\n') };
}

test('jogo: a solução do exemplo vence o jogo', () => {
  const { jogo, texto } = jogar(exemplo, [
    'usar armario', 'n', 'leste', 'pegar chave inglesa', 'examinar diario', 'oeste',
    'usar chave', 'usar chave', 'usar chave', 'n', 'usar teclado', 'examinar painel',
    'pegar chip', 's', 'o', 'usar capsula',
  ], 7);
  assert.equal(jogo.estado.fim?.tipo, 'vitoria', texto);
  assert.match(texto, /VOCÊ VENCEU/);
});

test('jogo: saídas com condição mostram a mensagem de bloqueio', () => {
  const { jogo, texto } = jogar(exemplo, ['n', 'leste', 'norte', 'oeste']);
  assert.match(texto, /pede um cartão de acesso/);
  assert.match(texto, /robô de segurança bloqueia/);
  assert.match(texto, /selada pela IA/);
  assert.equal(jogo.estado.sala, 'corredor');
});

test('jogo: objetos ocultos só aparecem depois de revelados', () => {
  const j = new Jogo(exemplo, { semente: 1 });
  j.iniciar();
  assert.match(j.executar('pegar lanterna').join('\n'), /não vê nenhum "lanterna"/);
  j.executar('examinar capsula');
  assert.match(j.executar('pegar lanterna').join('\n'), /Você pegou: lanterna/);
  assert.match(j.executar('inventario').join('\n'), /lanterna/);
});

test('jogo: variáveis, expressões e "senao se"', () => {
  const m = mundo(`jogo "T" { inicio: s; var n = 7; var nome = "Ana"; }
    sala s "S" {
      objeto botao "botão" {
        ao usar {
          n = n * 2 - 4 / 2 % 3;
          dizer nome + " tem " + n + " pontos: " + (n > 10 e nao falso);
          se n < 5 { dizer "pouco"; } senao se n < 20 { dizer "médio"; } senao { dizer "muito"; }
        }
      }
    }`);
  const { texto } = jogar(m, ['usar botao']);
  assert.match(texto, /Ana tem 12 pontos: verdadeiro/);
  assert.match(texto, /médio/);
});

test('jogo: erros de tipo em tempo de execução', () => {
  const m = mundo(`jogo "T" { inicio: s; var t = "texto"; }
    sala s "S" { objeto b "b" { ao usar { dizer t - 1; } } objeto c "c" { ao usar { se t { } } } }`);
  const j = new Jogo(m, { semente: 1 });
  j.iniciar();
  assert.throws(() => j.executar('usar b'), (e) => e instanceof ErroQuasar && /precisa de números/.test(e.message));
  assert.throws(() => j.executar('usar c'), (e) => e instanceof ErroQuasar && /deveria ser verdadeiro\/falso/.test(e.message));
});

test('jogo: sorteio é reprodutível com a mesma semente', () => {
  const m = mundo(`jogo "T" { inicio: s; }
    sala s "S" { objeto d "dado" { ao usar { dizer sorteio(20); } } }`);
  const a = jogar(m, ['usar dado', 'usar dado', 'usar dado'], 42).texto;
  const b = jogar(m, ['usar dado', 'usar dado', 'usar dado'], 42).texto;
  assert.equal(a, b);
});

test('jogo: laço infinito de "ir" é detectado', () => {
  const m = mundo(`jogo "T" { inicio: a; }
    sala a "A" { saida n -> b; }
    sala b "B" { ao entrar { ir c; } }
    sala c "C" { ao entrar { ir b; } }`);
  const j = new Jogo(m, { semente: 1 });
  j.iniciar();
  assert.throws(() => j.executar('n'), /laço infinito/);
});

test('jogo: derrota encerra o jogo', () => {
  const m = mundo(`jogo "T" { inicio: s; }
    sala s "S" { objeto b "botão" { ao usar { derrota "Boom."; dizer "nunca aparece"; } } }`);
  const { jogo, texto } = jogar(m, ['usar botao', 'olhar']);
  assert.equal(jogo.estado.fim.tipo, 'derrota');
  assert.doesNotMatch(texto, /nunca aparece/);
  assert.match(texto, /O jogo já terminou/);
});

test('resolvedor: encontra solução para o exemplo', () => {
  const { caminho } = resolver(exemplo, { semente: 7 });
  assert.ok(caminho, 'deveria achar uma solução');
  const { jogo } = jogar(exemplo, caminho, 7);
  assert.equal(jogo.estado.fim?.tipo, 'vitoria');
});
