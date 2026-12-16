#!/usr/bin/env node
// =====================================================================
//  Linha de comando do Quasar
//
//    quasar jogar <arquivo.qsr> [--semente N]
//    quasar verificar <arquivo.qsr>
//    quasar tokens <arquivo.qsr>
//    quasar resolver <arquivo.qsr> [--semente N]
//    quasar gerar <gramatica.glc> [--quantidade K] [--semente N]
//                 [--derivacao] [--arvore] [--max-profundidade D]
//    quasar nova-aventura [--semente N] [--saida arq.qsr] [--jogar]
//                         [--derivacao] [--arvore]
// =====================================================================

import { readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { tokenizar } from './lexer.js';
import { compilar } from './semantica.js';
import { Jogo } from './interpretador.js';
import { resolver } from './resolvedor.js';
import { lerGramatica, gerar, desenharArvore } from './glc.js';
import { ErroQuasar } from './erros.js';
import { quebrarLinhas } from './texto.js';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GRAMATICA_AVENTURAS = path.join(RAIZ, 'gramaticas', 'aventura.glc');

// ---------------- argumentos ----------------
const argv = process.argv.slice(2);
const comando = argv[0];
const posicionais = [];
const opcoes = {};
for (let i = 1; i < argv.length; i++) {
  const a = argv[i];
  if (a.startsWith('--')) {
    const nome = a.slice(2);
    const prox = argv[i + 1];
    if (prox !== undefined && !prox.startsWith('--')) { opcoes[nome] = prox; i++; } else opcoes[nome] = true;
  } else posicionais.push(a);
}
const opcaoNumero = (nome, padrao) => (opcoes[nome] === undefined ? padrao : Number(opcoes[nome]));

function lerArquivo(arq) {
  if (!arq) sair('informe o arquivo. Veja: quasar ajuda');
  try { return readFileSync(arq, 'utf8'); } catch { sair(`não consegui ler o arquivo '${arq}'`); }
}

function sair(msg, codigo = 1) {
  console.error(`quasar: ${msg}`);
  process.exit(codigo);
}

/** Compila e mostra erros/avisos. Encerra se houver erro. */
function compilarOuSair(fonte, arquivo, { mostrarAvisos = true } = {}) {
  const { mundo, erros, avisos } = compilar(fonte);
  for (const e of erros) console.error(e.formatar(fonte, arquivo) + '\n');
  if (mostrarAvisos) for (const a of avisos) console.error(a.formatar(fonte, arquivo) + '\n');
  if (erros.length) sair(`${erros.length} erro(s) encontrado(s).`);
  return mundo;
}

const imprimir = (linhas) => { for (const l of linhas) console.log(quebrarLinhas(l)); };

// ---------------- comandos ----------------

async function jogar(mundo, fonte, arquivo) {
  const semente = opcaoNumero('semente', Date.now());
  const jogo = new Jogo(mundo, { semente });
  console.log(`\n*** ${mundo.nome} ***\n`);
  imprimir(jogo.iniciar());

  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
  const linhas = rl[Symbol.asyncIterator]();
  while (!jogo.terminado) {
    process.stdout.write('\n> ');
    const { value: entrada, done } = await linhas.next();
    if (done) break;
    if (!process.stdin.isTTY) console.log(entrada); // ecoa quando a entrada vem de um arquivo
    if (/^\s*(sair|quit|q)\s*$/i.test(entrada)) break;
    try {
      imprimir(jogo.executar(entrada));
    } catch (e) {
      if (!(e instanceof ErroQuasar)) throw e;
      console.error(e.formatar(fonte, arquivo));
    }
  }
  rl.close();
  console.log('\nAté a próxima, tripulante.');
}

function mostrarTokens(fonte, arquivo) {
  try {
    for (const t of tokenizar(fonte)) {
      const valor = t.tipo === 'STRING' ? JSON.stringify(t.valor) : t.valor ?? '';
      console.log(`${String(t.linha).padStart(4)}:${String(t.coluna).padEnd(4)} ${t.tipo.padEnd(10)} ${t.tipo === valor ? '' : valor}`);
    }
  } catch (e) {
    if (!(e instanceof ErroQuasar)) throw e;
    sair(e.formatar(fonte, arquivo));
  }
}

function rodarResolvedor(mundo) {
  const semente = opcaoNumero('semente', 1);
  const { caminho, estadosVisitados } = resolver(mundo, { semente });
  if (!caminho) {
    console.log(`Nenhuma solução encontrada (${estadosVisitados} estados explorados).`);
    process.exitCode = 2;
    return;
  }
  console.log(`Solução com ${caminho.length} comandos (semente ${semente}, ${estadosVisitados} estados explorados):`);
  caminho.forEach((c, i) => console.log(`  ${String(i + 1).padStart(2)}. ${c}`));
}

function carregarGramatica(arq) {
  const texto = lerArquivo(arq);
  try {
    const { gramatica, avisos } = lerGramatica(texto);
    for (const a of avisos) console.error(`aviso: ${a}`);
    return gramatica;
  } catch (e) {
    if (!(e instanceof ErroQuasar)) throw e;
    sair(e.formatar(texto, arq));
  }
}

function gerarCadeias() {
  const gramatica = carregarGramatica(posicionais[0]);
  const quantidade = opcaoNumero('quantidade', 1);
  let semente = opcaoNumero('semente', Date.now() % 1e9);
  for (let k = 0; k < quantidade; k++) {
    const r = gerar(gramatica, { semente: semente + k, maxProfundidade: opcaoNumero('max-profundidade', 8), registrarDerivacao: !!opcoes.derivacao });
    if (quantidade > 1) console.log(`--- cadeia ${k + 1} (semente ${semente + k}) ---`);
    if (opcoes.derivacao) mostrarDerivacao(r.passos);
    if (opcoes.arvore) console.log(desenharArvore(r.arvore) + '\n');
    console.log(r.cadeia);
  }
}

function mostrarDerivacao(passos) {
  console.log('Derivação mais à esquerda ([<X>] = não-terminal que será substituído no próximo passo):');
  passos.forEach((p, i) => console.log(`${String(i).padStart(4)}. ${p}`));
  console.log();
}

async function novaAventura() {
  const gramatica = carregarGramatica(opcoes.gramatica ?? GRAMATICA_AVENTURAS);
  const semente = opcaoNumero('semente', Date.now() % 1e9);
  const r = gerar(gramatica, { semente, maxProfundidade: 12, registrarDerivacao: !!opcoes.derivacao });
  if (opcoes.derivacao) mostrarDerivacao(r.passos);
  if (opcoes.arvore) console.log(desenharArvore(r.arvore, { terminais: false }) + '\n');

  const nome = `aventura gerada (semente ${semente})`;
  // A cadeia gerada pela GLC de aventuras é um PROGRAMA Quasar:
  // passamos ela pelo mesmo parser + análise semântica.
  const mundo = compilarOuSair(r.cadeia, nome);
  console.error(`Aventura gerada com a semente ${semente} e validada pelo parser.`);

  if (opcoes.saida) {
    writeFileSync(opcoes.saida, r.cadeia);
    console.error(`Salva em ${opcoes.saida}`);
  }
  if (opcoes.jogar) return jogar(mundo, r.cadeia, nome);
  if (!opcoes.saida) console.log(r.cadeia);
}

function ajuda() {
  console.log(`Quasar — uma DSL para aventuras de texto

Uso:
  quasar jogar <arquivo.qsr> [--semente N]      joga uma aventura
  quasar verificar <arquivo.qsr>                só checa sintaxe e semântica
  quasar tokens <arquivo.qsr>                   mostra a saída do analisador léxico
  quasar resolver <arquivo.qsr> [--semente N]   procura automaticamente uma solução

  quasar gerar <gramatica.glc>                  gera cadeias com uma GLC qualquer
        [--quantidade K] [--semente N] [--max-profundidade D]
        [--derivacao]   mostra cada passo da derivação mais à esquerda
        [--arvore]      mostra a árvore de derivação

  quasar nova-aventura                          gera uma aventura com gramaticas/aventura.glc
        [--semente N] [--saida arq.qsr] [--jogar] [--derivacao] [--arvore]`);
}

// ---------------- despacho ----------------
switch (comando) {
  case 'jogar': {
    const fonte = lerArquivo(posicionais[0]);
    await jogar(compilarOuSair(fonte, posicionais[0]), fonte, posicionais[0]);
    break;
  }
  case 'verificar': {
    const fonte = lerArquivo(posicionais[0]);
    const mundo = compilarOuSair(fonte, posicionais[0]);
    console.log(`OK: '${mundo.nome}' — ${mundo.salas.size} salas, ${mundo.objetos.size} objetos, ${mundo.vars.length} variáveis.`);
    break;
  }
  case 'tokens': {
    const fonte = lerArquivo(posicionais[0]);
    mostrarTokens(fonte, posicionais[0]);
    break;
  }
  case 'resolver': {
    const fonte = lerArquivo(posicionais[0]);
    rodarResolvedor(compilarOuSair(fonte, posicionais[0], { mostrarAvisos: false }));
    break;
  }
  case 'gerar': gerarCadeias(); break;
  case 'nova-aventura': await novaAventura(); break;
  case undefined: case 'ajuda': case '--help': case '-h': ajuda(); break;
  default: sair(`comando desconhecido '${comando}'. Veja: quasar ajuda`);
}
