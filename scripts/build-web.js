#!/usr/bin/env node
// =====================================================================
//  Gera o arquivo quasar.html (interface gráfica em um arquivo só).
//
//  Navegadores não deixam abrir módulos JavaScript separados direto
//  do disco (file://). Por isso este script junta tudo num HTML:
//    - os módulos de src/ (o mesmo código da linha de comando)
//    - web/app.js, web/estilo.css e web/index.html
//    - a aventura de exemplo e as gramáticas .glc
//
//  Uso:  node scripts/build-web.js      (ou: npm run build:web)
//  Rode de novo sempre que mudar algo em src/, web/, exemplos/ ou gramaticas/.
// =====================================================================

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ler = (rel) => readFileSync(path.join(RAIZ, rel), 'utf8');

// Arquivos de dados embutidos na página
const ARQUIVOS = {
  'estacao-kepler.qsr': ler('exemplos/estacao-kepler.qsr'),
  'aventura.glc': ler('gramaticas/aventura.glc'),
  'exemplos/anbn.glc': ler('gramaticas/exemplos/anbn.glc'),
  'exemplos/expressoes.glc': ler('gramaticas/exemplos/expressoes.glc'),
  'exemplos/fabula.glc': ler('gramaticas/exemplos/fabula.glc'),
};

// ---------------- mini "empacotador" de módulos ----------------
// Cada módulo vira uma função; 'import {a, b} from "./x.js"' vira
// 'const {a, b} = __req("x")', e os 'export' viram um objeto de retorno.
const modulos = new Map();

function incluir(rel) {
  if (modulos.has(rel)) return;
  modulos.set(rel, null); // marca para evitar ciclos
  let codigo = ler(rel);
  const exportados = [];

  codigo = codigo.replace(/^import\s*\{([^}]*)\}\s*from\s*['"](.+?)['"];?\s*$/gm, (_, nomes, origem) => {
    const alvo = path.posix.normalize(path.posix.join(path.posix.dirname(rel), origem));
    if (alvo !== 'web/arquivos.js') incluir(alvo);
    return `const {${nomes.replace(/\s+as\s+/g, ': ')}} = __req(${JSON.stringify(alvo)});`;
  });
  if (/^import\s/m.test(codigo)) throw new Error(`${rel}: forma de import não suportada pelo build`);

  codigo = codigo.replace(/^export\s+(async\s+function|function|class|const|let)\s+([\w$]+)/gm, (_, tipo, nome) => {
    exportados.push(nome);
    return `${tipo} ${nome}`;
  });
  if (/^export\s/m.test(codigo)) throw new Error(`${rel}: forma de export não suportada pelo build`);

  modulos.set(rel, `${codigo}\nreturn { ${exportados.join(', ')} };`);
}

incluir('web/app.js');

const seguro = (s) => s.replace(/<\/(script)/gi, '<\\/$1');
let js = '"use strict";\n(() => {\n';
js += 'const __fabricas = {}, __cache = {};\n';
js += 'const __req = (p) => __cache[p] ?? (__cache[p] = __fabricas[p]());\n';
js += `__fabricas["web/arquivos.js"] = () => ({ ARQUIVOS: ${JSON.stringify(ARQUIVOS)} });\n`;
for (const [rel, codigo] of modulos) {
  js += `\n// ===== ${rel} =====\n__fabricas[${JSON.stringify(rel)}] = () => {\n${codigo}\n};\n`;
}
js += '\n__req("web/app.js");\n})();\n';

const estilo=ler('web/ferramentas.css')+ler('web/estilo.css')+ler('web/cenarios.css')+ler('web/figuras.css');
const incorporado=estilo.replace(/url\(([\w-]+\.png)\)/g, (_,nome) => {
  const dados=readFileSync(path.join(RAIZ,'web',nome)).toString('base64');
  return 'url(data:image/png;base64,'+dados+')';
});
const html = ler('web/index.html')
  .replace('/*ESTILO*/', () => incorporado)
  .replace('/*SCRIPT*/', () => seguro(js));

writeFileSync(path.join(RAIZ, 'quasar.html'), html);
console.log(`quasar.html gerado (${(html.length / 1024).toFixed(0)} KB, ${modulos.size} módulos).`);
