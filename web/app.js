// =====================================================================
//  Interface gráfica do Quasar (roda no navegador)
//
//  Este arquivo só cuida da tela. Toda a parte de linguagens formais
//  (léxico, parser, semântica, interpretador, gerador de GLC) é o
//  MESMO código de src/ usado pela linha de comando.
//  O script scripts/build-web.js junta tudo em um único quasar.html.
// =====================================================================

import { compilar } from '../src/semantica.js';
import { Jogo } from '../src/interpretador.js';
import { resolver } from '../src/resolvedor.js';
import { tokenizar, PALAVRAS_CHAVE } from '../src/lexer.js';
import { lerGramatica, gerar } from '../src/glc.js';
import { ErroQuasar } from '../src/erros.js';
import { ARQUIVOS } from './arquivos.js';
import { icone } from './icones.js';
import { planejarCenarios, iconeObjeto } from './cenarios.js';
import { composicao, miniatura, posicionar } from './figuras.js';
import { normalizar } from '../src/texto.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...filhos) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  for (const f of filhos) e.append(f);
  return e;
};
const formatarValor = (v) => (v === true ? 'verdadeiro' : v === false ? 'falso' : typeof v === 'string' ? `"${v}"` : String(v));

// =====================================================================
//  ABAS
// =====================================================================
const abas = ['jogar', 'editor', 'gramaticas'];
function mostrarAba(nome) {
  for (const a of abas) {
    $(`tab-${a}`).setAttribute('aria-selected', String(a === nome));
    $(`aba-${a}`).hidden = a !== nome;
  }
  if (nome !== 'jogar') pararReproducao();
  if (nome !== 'gramaticas') pararAnimacao();
  window.scrollTo(0,0);
}
abas.forEach((a, i) => {
  const botao = $(`tab-${a}`);
  botao.addEventListener('click', () => mostrarAba(a));
  botao.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const prox = abas[(i + (e.key === 'ArrowRight' ? 1 : abas.length - 1)) % abas.length];
    mostrarAba(prox);
    $(`tab-${prox}`).focus();
  });
});

// =====================================================================
//  JOGAR
// =====================================================================
const consoleEl = $('console');
let jogo = null;
let cenarios = new Map();
let fonteDoJogo = '';
let aventuraGerada = null;
let varsAnteriores = {};
let historico = [];
let posHistorico = 0;
let reproducao = null; // intervalo do "Resolver sozinho"

function linhaConsole(texto, classe = '') {
  consoleEl.append(el('p', { class: classe }, texto));
}

function escrever(linhas) {
  for (const l of linhas) {
    if (/^== .* ==$/.test(l)) linhaConsole(l.slice(3, -3), 'sala-titulo');
    else if (l === '*** VOCÊ VENCEU! ***') linhaConsole('Você venceu!', 'vitoria');
    else if (l === '*** FIM DE JOGO ***') linhaConsole('Fim de jogo', 'derrota');
    else if (/^(Saídas:|Você vê aqui:|Não há saídas)/.test(l)) linhaConsole(l, 'meta');
    else linhaConsole(l);
  }
  consoleEl.scrollTop = consoleEl.scrollHeight;
}

function textoDaFonte(valor) {
  if (valor === 'editor') return $('ed-codigo').value;
  if (valor === 'gerada') return aventuraGerada ?? '';
  return ARQUIVOS['estacao-kepler.qsr'];
}

function novaPartida() {
  pararReproducao();
  $('opcoes').close('iniciar');
  mostrarAba('jogar');
  visitadas.clear();
  cmdAtual = '';
  historico = [];
  posHistorico = 0;
  $('jogo-entrada').value = '';
  const fonte = textoDaFonte($('jogo-fonte').value);
  const { mundo, erros } = compilar(fonte);
  consoleEl.replaceChildren();
  if (!mundo) {
    jogo = null;
    linhaConsole('Este código tem erros e não pode ser jogado ainda:', 'erro');
    for (const e of erros) linhaConsole(e.formatar(fonte), 'erro');
    linhaConsole('Corrija na aba Editor de código e clique em Jogar este código.', 'dica');
    atualizarPainel();
    return null;
  }
  fonteDoJogo = fonte;
  const semente = Number($('jogo-semente').value) || 0;
  jogo = new Jogo(mundo, { semente });
  cenarios = planejarCenarios(mundo.salas);
  varsAnteriores = {};
  linhaConsole(mundo.nome, 'sala-titulo');
  executarNoJogo(() => jogo.iniciar());
  maximos = { ...jogo.estado.vars };
  mostrarMedidores();
  return mundo;
}

function executarNoJogo(acao) {
  try {
    const linhas=acao();
    escrever(linhas);
    narrar(linhas);
  } catch (e) {
    if (!(e instanceof ErroQuasar)) throw e;
    linhaConsole(e.formatar(fonteDoJogo), 'erro');
    mensagem(e.formatar(fonteDoJogo),'erro');
    consoleEl.scrollTop = consoleEl.scrollHeight;
  }
  atualizarPainel();
}

function enviarComando(cmd) {
  if (!jogo || !cmd.trim()) return;
  if (jogo.terminado) return;
  cmdAtual=cmd.trim();
  efeito();
  linhaConsole(cmd, 'comando');
  if (/^\s*(sair|quit|q)\s*$/i.test(cmd)) {
    linhaConsole('Para recomeçar, use o botão Nova partida.', 'dica');
    mensagem('Para recomeçar, use o botão Nova partida.');
    return;
  }
  executarNoJogo(() => jogo.executar(cmd));
}

$('jogo-form').addEventListener('submit', (e) => {
  e.preventDefault();
  pararReproducao();
  const entrada = $('jogo-entrada');
  const cmd = entrada.value;
  if (cmd.trim()) { historico.push(cmd); posHistorico = historico.length; }
  entrada.value = '';
  enviarComando(cmd);
});

$('jogo-entrada').addEventListener('keydown', (e) => {
  if (e.key === 'ArrowUp' && posHistorico > 0) {
    e.preventDefault();
    e.target.value = historico[--posHistorico];
  } else if (e.key === 'ArrowDown' && posHistorico < historico.length) {
    e.preventDefault();
    posHistorico++;
    e.target.value = historico[posHistorico] ?? '';
  }
});

const visitadas = new Set();
let maximos = {}, cmdAtual = '', somAtivo = false, audio;
let fonteAnterior = 'exemplo', sementeAnterior = '';
const estadoSom=()=>{
  $('som').replaceChildren(icone(somAtivo?'som':'mudo',20));
  $('som').title=somAtivo?'Desativar som':'Ativar som';
  $('som').setAttribute('aria-label',$('som').title);
};
function efeito(f=392) {
  if (!somAtivo) return;
  try {
    audio ??= new AudioContext();
    audio.resume();
    const o=audio.createOscillator(), g=audio.createGain(), t=audio.currentTime;
    o.type='sine';
    o.frequency.setValueAtTime(f,t);
    o.frequency.setValueAtTime(f*1.5,t+.055);
    g.gain.setValueAtTime(.05,t);
    g.gain.exponentialRampToValueAtTime(.0001,t+.21);
    o.connect(g).connect(audio.destination); o.start(); o.stop(t+.22);
  } catch { somAtivo=false; estadoSom(); }
}
document.querySelectorAll('[data-ico]').forEach(b=>b.prepend(icone(b.dataset.ico,20)));
document.querySelectorAll('[data-fechar]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
document.querySelectorAll('dialog').forEach(d=>d.addEventListener('click',e=>{
  const r=d.getBoundingClientRect();
  if (e.target===d&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)) d.close();
}));
function janela(titulo,...conteudo){
  pararReproducao();
  $('titulo-modal').textContent=titulo;
  $('corpo-modal').replaceChildren(...conteudo);
  $('janela').showModal();
}
estadoSom();
$('som').onclick=()=>{somAtivo=!somAtivo;estadoSom();efeito()};
$('historico').onclick=()=>{
  pararReproducao();
  $('registro').showModal();
  consoleEl.scrollTop=consoleEl.scrollHeight;
};
$('variaveis').onclick=()=>$('estado').showModal();
$('config').onclick=()=>{
  fonteAnterior=$('jogo-fonte').value;
  sementeAnterior=$('jogo-semente').value;
  $('opcoes').showModal();
};
$('opcoes').onclose=()=>{
  if ($('opcoes').returnValue!=='iniciar'){
    $('jogo-fonte').value=fonteAnterior;
    $('jogo-semente').value=sementeAnterior;
  }
  $('opcoes').returnValue='';
};
$('nova').onclick=()=>{
  if(!jogo||jogo.terminado||!cmdAtual) return $('config').click();
  janela('Iniciar nova partida?', el('p',{},'O progresso da partida atual será perdido. O código do editor será preservado.'),
    el('div',{class:'linha'},el('button',{class:'botao',onclick:()=>{$('janela').close();$('config').click()}},'Opções'),
    el('button',{class:'botao botao-principal',onclick:()=>{$('janela').close();novaPartida()}},'Reiniciar')));
};
$('ajuda').onclick=()=>janela('Como jogar',
  el('p',{},eKepler()?'Na Estação Kepler-9, encontre o chip de navegação e alcance a cápsula de fuga antes que o oxigênio acabe.':'Explore os ambientes, procure uma forma de abrir a passagem e converse com os personagens. Alguns objetos estão escondidos dentro de outros.'),
  el('h3',{},'Exploração'),el('p',{},'Clique diretamente nos objetos e personagens ou use as ações da sala. Selecione itens do inventário para usá-los. As setas levam à sala vizinha. O mapa também permite percorrer as saídas disponíveis.'),
  el('h3',{},'Terminal'),el('p',{},'Experimente “olhar”, “examinar capsula”, “usar armario”, “ir norte” ou “ajuda”. Use ↑ e ↓ para repetir comandos, ou abra o histórico pelo ícone de relógio.'),
  el('h3',{},'Opções e código'),el('p',{},'No botão de ajustes, você pode mudar a semente dos dados e assistir à solução automática. O botão { } mostra as variáveis em tempo real. Em Editor, personalize o jogo. Em Gramáticas, gere novas aventuras.'),
  el('button',{class:'botao botao-principal',onclick:()=>{$('janela').close();$('config').click()}},'Opções da partida'));
$('foco').onclick=()=>{
  const ativo=$('aba-jogar').classList.toggle('ampliado');
  $('foco').title=ativo?'Restaurar painel':'Ampliar cena';
  $('foco').setAttribute('aria-label',$('foco').title);
};
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!document.querySelector('dialog[open]')&&$('aba-jogar').classList.contains('ampliado'))$('foco').click();
});
function mensagem(texto,classe=''){
  $('mensagem').replaceChildren(el('p',{class:classe},texto));
  $('mensagem').scrollTop=0;
}
function narrar(linhas){
  // O histórico preserva a saída completa. O quadro de narração evita repetir os controles da tela.
  const corpo=linhas.filter(l=>l&&!/^(== .* ==$|Saídas:|Você vê aqui:|Não há saídas|\*\*\* )/.test(l));
  if(!cmdAtual&&fonteDoJogo===ARQUIVOS['estacao-kepler.qsr'])
    corpo[0]=corpo[0]?.split('\n')[0]||'';
  const gerada=!cmdAtual && fonteDoJogo===aventuraGerada;
  if(gerada && corpo.length)corpo[0]=corpo[0].replace('\nDigite ajuda para ver os comandos.','');
  const texto=corpo.join(gerada||(!cmdAtual&&fonteDoJogo===ARQUIVOS['estacao-kepler.qsr'])?' ':'\n');
  mensagem(texto||(!cmdAtual?'Explore os objetos e as saídas da sala.':'Comando executado.'));
  if (cmdAtual&&!jogo.terminado) $('mensagem').prepend(el('span',{class:'ultimo'},icone('terminal',15),cmdAtual));
  if (jogo.terminado){
    const v=jogo.estado.fim.tipo==='vitoria';
    $('mensagem').prepend(el('strong',{class:v?'vitoria':'derrota'},icone(v?'vencer':'sinais',22),v?'Você venceu!':'Fim de jogo'));
  }
}
function acionar(cmd){
  pararReproducao();
  $('janela').close();
  enviarComando(cmd);
  if ($('mensagem').getBoundingClientRect().bottom<0||$('mensagem').getBoundingClientRect().top>innerHeight-60)
    $('mensagem').scrollIntoView({block:'center'});
}
const inicial=s=>s.charAt(0).toLocaleUpperCase('pt-BR')+s.slice(1);
const nomesCurtos={capsula:'Cápsula criogênica',laika:'Laika',iris:'IRIS',diario:'Diário da Dra. Ayumi'};
const nomeCurto=o=>eKepler()&&Object.hasOwn(nomesCurtos,o.id)?nomesCurtos[o.id]:inicial(o.nome);
function eKepler(){
  return jogo&&['criogenia','corredor','laboratorio','ponte','hangar'].every(k=>jogo.mundo.salas.has(k));
}
function visualizarObjeto(o,tamanho) {
  if(!eKepler()){
    const img=miniatura(o);
    if(img) return el('span',{class:'retrato'},img);
  }
  return icone(iconeObjeto(o),tamanho);
}
function acoes(o,inv){
  const gat=o.gatilhosPorEvento;
  const verbos=['examinar'];
  if(!inv&&(o.pegavel||gat.pegar))verbos.push('pegar');
  if(gat.usar)verbos.push('usar');
  if(gat.falar)verbos.push('falar');
  return el('div',{class:'objeto-acoes'},...verbos.map(v=>el('button',{type:'button','aria-label':inicial(v)+' '+o.nome,onclick:()=>acionar(v+' '+o.id)},icone(v,15),inicial(v))));
}
function selecionar(o,inv=false){
  if(!inv&&!o.pegavel&&!['pegar','usar','falar'].some(k=>o.gatilhosPorEvento[k]))return acionar('examinar '+o.id);
  janela(nomeCurto(o),el('div',{class:'detalhe-item'},visualizarObjeto(o,38),el('div',{},el('p',{},inv?'No inventário':'Na sala'),acoes(o,inv))));
}
function mostrarMedidores(){
  const caixa=$('medidores');
  caixa.replaceChildren();
  const vars=jogo.estado.vars;
  const vitais=['vida','oxigenio'].filter(k=>Number.isFinite(vars[k]));
  $('nome-status').textContent=vitais.length?'Sinais vitais':'Estado da missão';
  for (const k of vitais){
    const n=vars[k],max=Math.max(maximos[k]||0,n,1);
    const medida=el('div',{class:'medida '+k+(n/max<=.34?' critico':'')},
      el('div',{class:'linha'},icone(k,18),k==='vida'?'Vida':'Oxigênio',el('b',{},String(n),el('small',{},' / '+max))));
    const barra=el('div',{class:'segmentos'});
    if(max<=20&&Number.isInteger(max)){
      for(let i=0;i<max;i++)barra.append(el('i',{class:i<n?'cheio':''}));
    }else{
      barra.append(el('i',{class:'cheio',style:'flex:none;width:'+Math.max(0,100*n/max)+'%'}));
      barra.style.background='var(--linha)';
    }
    medida.append(barra);caixa.append(medida);
  }
  if(!vitais.length)caixa.append(el('p',{class:'vazio'},Object.keys(vars).length+' variáveis • '+visitadas.size+' salas visitadas'));
}
const posicoes={
  capsula:[20,43],armario:[89,49],lanterna:[33,61],robo:[50,44],
  laika:[87,65],diario:[67,72],kit:[48,72],chave_inglesa:[22,54],
  iris:[50,40],painel:[13,55],teclado:[86,55],chip:[24,62],capsula_fuga:[55,48]
};
const salasKepler=['criogenia','corredor','laboratorio','ponte','hangar'];
const titulosMapa={ponte:'Ponte',hangar:'Hangar',laboratorio:'Laboratório',criogenia:'Criogenia',corredor:'Corredor'};
const vetores={norte:[0,-1,0],sul:[0,1,180],oeste:[-1,0,-90],leste:[1,0,90]};
function mapa(sala){
  const salas=jogo.mundo.salas, grade=$('mapa'), padrao=eKepler(), visitou=visitadas.size;
  $('progresso').textContent=visitou+' / '+salas.size;
  $('mapa-titulo').textContent=padrao?'Mapa da estação':'Mapa da aventura';
  const locais=new Map([[jogo.mundo.inicio,[0,0]]]), ocupados=new Set(['0,0']);
  // Projeta as direções cardeais em uma grade. Salas de mundos livres podem usar outras direções.
  for(const [id,[x,y]] of locais){
    for(const s of salas.get(id).saidas){
      if(locais.has(s.destino))continue;
      const [dx,dy]=vetores[normalizar(s.direcao)]||[1,0];
      let u=x+dx,v=y+dy;
      while(ocupados.has(u+','+v))u++;
      locais.set(s.destino,[u,v]);ocupados.add(u+','+v);
    }
  }
  let livre=0;
  for(const id of salas.keys()){
    if(locais.has(id))continue;
    while(ocupados.has(livre+',0'))livre++;
    locais.set(id,[livre++,0]);
  }
  const xs=[...locais.values()].map(v=>v[0]),ys=[...locais.values()].map(v=>v[1]);
  const minX=Math.min(...xs),minY=Math.min(...ys);
  const cols=Math.max(...xs)-minX+1,rows=Math.max(...ys)-minY+1;
  const canvas=el('div',{class:'esquema'});
  if (!padrao && cols<=2 && cenarios.size) canvas.classList.add('rotulos-completos');
  canvas.style.width='max(100%, '+cols*77+'px)';
  canvas.style.height='max(100%, '+rows*63+'px)';
  const coord=id=>[(locais.get(id)[0]-minX+.5)/cols*100,(locais.get(id)[1]-minY+.5)/rows*100];
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  canvas.append(svg);
  for(const [id,alvo] of salas){
    const [x,y]=coord(id);
    const saida=sala.saidas.find(s=>s.destino===id);
    const atual=id===jogo.estado.sala;
    for(const s of alvo.saidas){
      const [a,b]=coord(s.destino);
      const l=document.createElementNS(svg.namespaceURI,'line');
      for(const [k,v] of Object.entries({x1:x,y1:y,x2:a,y2:b}))l.setAttribute(k,v+'%');
      if(visitadas.has(id)&&visitadas.has(s.destino))l.classList.add('feito');
      svg.append(l);
    }
    const nome=padrao&&Object.hasOwn(titulosMapa,id)?titulosMapa[id]:alvo.titulo;
    const rot=atual?'Você está aqui':saida?'Ir para '+alvo.titulo+' ('+saida.direcao+')':'Sem passagem direta até '+alvo.titulo;
    const simbolo=padrao?(id==='hangar'?'capsula_fuga':id):cenarios.get(id)?.icone??id;
    const no=el('button',{class:'no-mapa '+(atual?'atual':visitadas.has(id)?'visitada':''),title:rot,'aria-label':rot,style:'left:'+x+'%;top:'+y+'%'},icone(simbolo,18),el('span',{},nome));
    no.disabled=!saida||jogo.terminado;
    if(saida)no.onclick=()=>acionar('ir '+saida.direcao);
    canvas.append(no);
  }
  grade.replaceChildren(canvas);
  const ativo=canvas.querySelector('.atual');
  grade.scrollTop=ativo.offsetTop-grade.clientHeight/2;
  grade.scrollLeft=ativo.offsetLeft-grade.clientWidth/2;
}
function desenharCena(sala,objetos){
  const padrao=eKepler(), fim=jogo.estado.fim;
  const idx=salasKepler.indexOf(jogo.estado.sala);
  const n=fim?.tipo==='vitoria'?5:padrao&&idx>=0?idx:5;
  const arte=$('arte');
  const cenario=padrao?null:cenarios.get(jogo.estado.sala);
  const titulo=$('painel-sala').parentElement;
  if(cenario) $('mensagem').before(titulo);
  else $('cena').append(titulo);
  arte.dataset.atlas=cenario?.atlas??'kepler';
  arte.dataset.camera=cenario?.camera??0;
  arte.dataset.clima=cenario?.clima??'normal';
  arte.style.backgroundPosition=cenario?.posicao??((n%2?'99.65%':'0.35%')+' '+[.45,50,99.6][Math.floor(n/2)]+'%');
  arte.classList.toggle('falha',fim?.tipo==='derrota');
  arte.classList.toggle('orbita',!padrao&&!cenario&&!fim);
  $('nome-jogo').textContent=jogo.mundo.nome;
  document.title='Quasar · '+jogo.mundo.nome;
  $('painel-sala').textContent=fim?.tipo==='vitoria'&&padrao?'Rumo à Terra':sala.titulo;
  $('pontos').replaceChildren();$('painel-saidas').replaceChildren();
  if(fim)return;
  objetos.forEach((o,i)=>{
    const [x,y]=padrao&&Object.hasOwn(posicoes,o.id)?posicoes[o.id]:cenario?.coords.get(o.id)??[12+76*((i%6+.5)/Math.min(6,objetos.length)),38+20*Math.floor(i/6)];
    if(y>67&&!padrao)return;
    const ponto=el('button',{class:'ponto',style:'left:'+x+'%;top:'+y+'%','aria-label':nomeCurto(o),onclick:()=>selecionar(o)},el('span',{},nomeCurto(o)));
    const figura=composicao(cenario,o);
    if(figura){
      ponto.classList.add('marcador');
      posicionar(ponto,figura,o,jogo.estado);
    }else if(cenario){
      ponto.classList.add('marcador');
      ponto.prepend(icone(iconeObjeto(o),17));
    }
    if(!figura&&x>75)ponto.classList.add('direita');
    if(!figura&&x<25)ponto.classList.add('esquerda');
    $('pontos').append(ponto);
  });
  for(const s of sala.saidas){
    const ang=vetores[normalizar(s.direcao)]?.[2]??90;
    const b=el('button',{class:'saida',title:'Ir para '+jogo.mundo.salas.get(s.destino).titulo,onclick:()=>acionar('ir '+s.direcao)},icone('seta',15),inicial(s.direcao));
    b.firstChild.style.transform='rotate('+ang+'deg)';
    $('painel-saidas').append(b);
  }
  $('painel-saidas').className=padrao&&idx===0?'porta':'';
}
function atualizarPainel(){
  $('jogo-entrada').disabled=$('jogo-form').querySelector('.enviar').disabled=!jogo||jogo.terminado;
  if(!jogo){
    $('painel-sala').textContent='Sem partida';
    $('nome-jogo').textContent='Quasar';
    $('interacoes').hidden=false;
    $('interacoes').querySelector('h2').hidden=true;
    for(const id of ['painel-saidas','pontos','painel-objetos','painel-inventario','painel-vars','medidores','mapa','progresso','quantidade'])$(id).replaceChildren();
    mensagem(Array.from(consoleEl.children, linha=>linha.textContent).join('\n'),'erro');
    $('painel-objetos').append(el('button',{class:'botao',onclick:()=>mostrarAba('editor')},'Corrigir no editor'));
    return;
  }
  const est=jogo.estado,sala=jogo.mundo.salas.get(est.sala),objetos=jogo.objetosVisiveisNaSala(),inv=jogo.objetosEm('@inventario');
  visitadas.add(est.sala);
  desenharCena(sala,objetos);
  mapa(sala);mostrarMedidores();
  $('interacoes').hidden=!objetos.length&&!jogo.terminado;
  $('interacoes').querySelector('h2').hidden=jogo.terminado;
  const lista=$('painel-objetos');
  lista.replaceChildren();
  if(jogo.terminado){
    lista.append(el('button',{class:'botao botao-principal',onclick:novaPartida},icone('novo'),'Jogar novamente'));
  }else{
    for(const o of objetos)lista.append(el('div',{class:'objeto'},
      el('button',{class:'miniatura','aria-label':'Interagir com '+o.nome,onclick:()=>selecionar(o)},visualizarObjeto(o,24)),
      el('div',{class:'objeto-info'},el('span',{class:'objeto-nome',title:o.nome},nomeCurto(o)),acoes(o,false))));
  }
  $('quantidade').textContent=inv.length;
  const bolsa=$('painel-inventario');
  bolsa.replaceChildren(...inv.map(o=>{
    const item=el('button',{class:'item',title:o.nome,'aria-label':o.nome,onclick:()=>selecionar(o,true)},visualizarObjeto(o,25));
    item.disabled=jogo.terminado;return item;
  }));
  for(let i=inv.length;i<5;i++)bolsa.append(el('span',{class:'item livre'},icone('mais',16)));
  const linhas=Object.entries(est.vars).map(([nome,valor])=>
    el('tr',{class:nome in varsAnteriores&&varsAnteriores[nome]!==valor?'mudou':''},el('td',{},nome),el('td',{},formatarValor(valor))));
  $('painel-vars').replaceChildren(...linhas);
  if(!linhas.length)$('painel-vars').append(el('tr',{},el('td',{class:'vazio'},'Nenhuma variável declarada.')));
  varsAnteriores={...est.vars};
}
$('jogo-reiniciar').onclick=()=>novaPartida();
$('parar').onclick=()=>pararReproducao();

function pararReproducao() {
  $('replay').hidden=true;
  if (!reproducao) return;
  clearInterval(reproducao);
  reproducao = null;
  $('jogo-resolver').textContent = 'Resolver sozinho';
}

$('jogo-resolver').addEventListener('click', () => {
  if (reproducao) { $('opcoes').close(); return pararReproducao(); }
  const mundo = novaPartida();
  if (!mundo) return;
  const semente = Number($('jogo-semente').value) || 0;
  const { caminho, estadosVisitados } = resolver(mundo, { semente });
  if (!caminho) {
    mensagem('O resolvedor explorou '+estadosVisitados+' estados e não encontrou uma solução.','erro');
    linhaConsole(`O resolvedor explorou ${estadosVisitados} estados e não encontrou um jeito de vencer.`, 'erro');
    return;
  }
  linhaConsole(`O resolvedor explorou ${estadosVisitados} estados do jogo e achou uma solução com ${caminho.length} comandos. Assistindo...`, 'dica');
  let i = 0;
  $('replay').hidden=false;
  $('replay').firstChild.textContent='Solução automática • '+caminho.length+' comandos';
  $('jogo-resolver').textContent = 'Parar';
  reproducao = setInterval(() => {
    if (i >= caminho.length || !jogo || jogo.terminado) return pararReproducao();
    enviarComando(caminho[i++]);
    $('replay').firstChild.textContent='Solução automática • '+i+' / '+caminho.length;
    if (i===caminho.length || jogo.terminado) pararReproducao();
  }, 1100);
});

// =====================================================================
//  EDITOR
// =====================================================================
const codigo = $('ed-codigo');
let vistaResultado = 'erros';
let ultimaAnalise = { erros: [], avisos: [] };

function atualizarCalha(textarea, calha, linhasComErro = new Set()) {
  const n = textarea.value.split('\n').length;
  calha.replaceChildren(
    ...Array.from({ length: n }, (_, i) => el('span', { class: linhasComErro.has(i + 1) ? 'com-erro' : '' }, `${i + 1}\n`)),
  );
  calha.scrollTop = textarea.scrollTop;
}

function irParaLinha(textarea, linha, coluna = 1) {
  const linhas = textarea.value.split('\n');
  let pos = 0;
  for (let i = 0; i < linha - 1 && i < linhas.length; i++) pos += linhas[i].length + 1;
  const inicio = pos + Math.max(0, coluna - 1);
  textarea.focus();
  textarea.setSelectionRange(inicio, pos + (linhas[linha - 1]?.length ?? 0));
  const alturaLinha = 21;
  textarea.scrollTop = Math.max(0, (linha - 4) * alturaLinha);
}

function analisarEditor() {
  const fonte = codigo.value;
  const { mundo, erros, avisos } = compilar(fonte);
  ultimaAnalise = { erros, avisos, mundo };
  const status = $('ed-status');
  if (erros.length) {
    status.className = 'status empurra falha';
    status.textContent = `${erros.length} ${erros.length === 1 ? 'erro' : 'erros'}`;
  } else {
    status.className = 'status empurra ok';
    status.textContent = `Sem erros: ${mundo.salas.size} salas, ${mundo.objetos.size} objetos, ${mundo.vars.length} variáveis`;
  }
  atualizarCalha(codigo, $('ed-calha'), new Set(erros.map((e) => e.linha).filter(Boolean)));
  mostrarResultado();
}

function mostrarResultado() {
  const caixa = $('ed-resultado');
  if (vistaResultado === 'tokens') {
    let tokens;
    try {
      tokens = tokenizar(codigo.value);
    } catch (e) {
      if (!(e instanceof ErroQuasar)) throw e;
      caixa.replaceChildren(el('p', { class: 'status falha' }, `O léxico parou na linha ${e.linha}: ${e.message}`));
      return;
    }
    const tabela = el('table', { class: 'tabela-tokens' },
      el('thead', {}, el('tr', {}, el('th', {}, 'Posição'), el('th', {}, 'Tipo'), el('th', {}, 'Valor'))));
    const corpo = el('tbody');
    for (const t of tokens) {
      const valor = t.tipo === 'STRING' ? JSON.stringify(t.valor) : t.tipo === t.valor || t.valor === null ? '' : String(t.valor);
      corpo.append(el('tr', {}, el('td', {}, `${t.linha}:${t.coluna}`), el('td', {}, t.tipo), el('td', {}, valor)));
    }
    tabela.append(corpo);
    caixa.replaceChildren(el('p', { class: 'vazio' }, `${tokens.length} tokens. É a parte regular da linguagem: cada tipo de token é reconhecido por um autômato finito.`), tabela);
    return;
  }

  const { erros, avisos } = ultimaAnalise;
  if (!erros.length && !avisos.length) {
    caixa.replaceChildren(el('p', { class: 'status ok' }, 'O programa pertence à linguagem da gramática e passou na análise semântica.'));
    return;
  }
  const lista = el('ul', { class: 'lista-erros' });
  for (const e of [...erros, ...avisos]) {
    const fase = e.fase === 'aviso' ? 'Aviso' : `Erro de ${e.fase}`;
    const onde = e.linha ? `${fase}, linha ${e.linha}, coluna ${e.coluna}` : fase;
    const trecho = e.linha ? codigo.value.split('\n')[e.linha - 1] : '';
    const marca = e.linha ? `${trecho}\n${' '.repeat(Math.max(0, e.coluna - 1))}^` : '';
    const botao = el('button', { type: 'button', onclick: () => e.linha && irParaLinha(codigo, e.linha, e.coluna) },
      el('span', { class: 'onde' }, onde), e.message);
    if (marca) botao.append(el('pre', {}, marca));
    lista.append(el('li', { class: e.fase === 'aviso' ? 'aviso' : '' }, botao));
  }
  caixa.replaceChildren(lista);
}

let temporizadorEditor;
codigo.addEventListener('input', () => {
  atualizarCalha(codigo, $('ed-calha'));
  clearTimeout(temporizadorEditor);
  temporizadorEditor = setTimeout(analisarEditor, 350);
});
codigo.addEventListener('scroll', () => { $('ed-calha').scrollTop = codigo.scrollTop; });
codigo.addEventListener('keydown', (e) => {
  if (e.key !== 'Tab') return;
  e.preventDefault();
  const { selectionStart: a, selectionEnd: b } = codigo;
  codigo.setRangeText('    ', a, b, 'end');
  codigo.dispatchEvent(new Event('input'));
});

for (const b of document.querySelectorAll('.alternador button')) {
  b.addEventListener('click', () => {
    vistaResultado = b.dataset.vista;
    for (const o of document.querySelectorAll('.alternador button')) o.setAttribute('aria-pressed', String(o === b));
    mostrarResultado();
  });
}

$('ed-jogar').addEventListener('click', () => {
  analisarEditor();
  if (ultimaAnalise.erros.length) {
    vistaResultado = 'erros';
    mostrarResultado();
    return;
  }
  $('jogo-fonte').value = 'editor';
  mostrarAba('jogar');
  novaPartida();
});

$('ed-exemplo').addEventListener('click', () => {
  if (codigo.value !== ARQUIVOS['estacao-kepler.qsr'] && !confirmarTroca()) return;
  definirCodigoEditor(ARQUIVOS['estacao-kepler.qsr']);
});

function confirmarTroca() {
  // pergunta simples, sem janela do navegador: o próprio botão pede um segundo clique
  const b = $('ed-exemplo');
  if (b.dataset.confirmar) { delete b.dataset.confirmar; b.textContent = 'Voltar ao exemplo'; return true; }
  b.dataset.confirmar = '1';
  b.textContent = 'Clique de novo para descartar as alterações';
  setTimeout(() => { delete b.dataset.confirmar; b.textContent = 'Voltar ao exemplo'; }, 3500);
  return false;
}

function definirCodigoEditor(texto) {
  codigo.value = texto; pintarEditor();
  codigo.scrollTop = 0;
  analisarEditor();
}

$('ed-abrir').addEventListener('click', () => $('ed-arquivo').click());
$('ed-arquivo').addEventListener('change', async (e) => {
  const arq = e.target.files[0];
  if (arq) definirCodigoEditor(await arq.text());
  e.target.value = '';
});

// Dentro de uma moldura (ex.: visualização no claude.ai) o navegador bloqueia
// downloads; nesse caso só o botão Copiar código fica visível.
if (window.self !== window.top) $('ed-salvar').hidden = true;

$('ed-copiar').addEventListener('click', async () => {
  const b = $('ed-copiar');
  try {
    await navigator.clipboard.writeText(codigo.value);
    b.textContent = 'Código copiado';
  } catch {
    codigo.focus();
    codigo.select();
    b.textContent = 'Selecionado: use Ctrl+C';
  }
  setTimeout(() => { b.textContent = 'Copiar código'; }, 2500);
});

$('ed-salvar').addEventListener('click', () => {
  const blob = new Blob([codigo.value], { type: 'text/plain;charset=utf-8' });
  const a = el('a', { href: URL.createObjectURL(blob), download: 'aventura.qsr' });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

// =====================================================================
//  GRAMÁTICAS E DERIVAÇÕES
// =====================================================================
const grCodigo = $('gr-codigo');
const PROFUNDIDADE_PADRAO = { 'exemplos/expressoes.glc': 4, 'exemplos/anbn.glc': 6, 'exemplos/fabula.glc': 8, 'aventura.glc': 12 };
let geracao = null; // { r, itens, passoPorNo, ... }
let animacao = null;

function carregarGramatica() {
  const nome = $('gr-escolha').value;
  grCodigo.value = ARQUIVOS[nome]; pintarRegras();
  grCodigo.scrollTop = 0;
  $('gr-profundidade').value = PROFUNDIDADE_PADRAO[nome] ?? 8;
  atualizarCalha(grCodigo, $('gr-calha'));
}

$('gr-escolha').addEventListener('change', () => { carregarGramatica(); gerarCadeia(); });
grCodigo.addEventListener('input', () => atualizarCalha(grCodigo, $('gr-calha')));
grCodigo.addEventListener('scroll', () => { $('gr-calha').scrollTop = grCodigo.scrollTop; });
$('gr-gerar').addEventListener('click', () => gerarCadeia());
$('gr-outra').addEventListener('click', () => {
  $('gr-semente').value = (Number($('gr-semente').value) || 0) + 1;
  gerarCadeia();
});

function gerarCadeia() {
  pararAnimacao();
  const status = $('gr-status');
  let gramatica;
  try {
    const lida = lerGramatica(grCodigo.value);
    gramatica = lida.gramatica;
    status.className = 'status empurra';
    status.textContent = lida.avisos.length ? `Aviso: ${lida.avisos.join('; ')}` : '';
  } catch (e) {
    if (!(e instanceof ErroQuasar)) throw e;
    status.className = 'status empurra falha';
    status.textContent = e.linha ? `Linha ${e.linha}: ${e.message}` : e.message;
    if (e.linha) irParaLinha(grCodigo, e.linha, e.coluna);
    atualizarCalha(grCodigo, $('gr-calha'), new Set(e.linha ? [e.linha] : []));
    return;
  }
  atualizarCalha(grCodigo, $('gr-calha'));

  const r = gerar(gramatica, {
    semente: Number($('gr-semente').value) || 0,
    maxProfundidade: Math.max(1, Number($('gr-profundidade').value) || 8),
    registrarDerivacao: true,
  });

  const cadeiaEl = $('gr-cadeia');
  cadeiaEl.classList.toggle('vazia', r.cadeia === '');
  cadeiaEl.textContent = r.cadeia === '' ? 'ε (a cadeia vazia)' : r.cadeia;
  $('gr-tamanho').textContent = `${r.cadeia.length} caracteres, ${r.passosDetalhados.length - 1} passos de derivação`;

  // A cadeia gerada é um programa Quasar? (é o caso da gramática de aventuras)
  const ehQuasar = /^\s*jogo\b/.test(r.cadeia) && compilar(r.cadeia).erros.length === 0;
  $('gr-acoes').hidden = !ehQuasar;

  const passoPorNo = new Map();
  (function indexar(n) {
    if (n.tipo === 'N') passoPorNo.set(n.passo, n);
    n.filhos.forEach(indexar);
  })(r.arvore);

  let total = 0;
  (function contar(n) { total++; n.filhos.forEach(contar); })(r.arvore);
  $('gr-terminais').checked = total <= 200;

  geracao = { r, passoPorNo };
  const slider = $('gr-passo');
  slider.max = String(r.passosDetalhados.length - 1);
  desenharArvore();
  irParaPasso(r.passosDetalhados.length - 1);
}

const mostrarTexto = (s) => s.replace(/\n/g, '⏎').replace(/\t/g, '⇥');
const rotuloTerminal = (s, max = 14) => {
  const v = mostrarTexto(s).replace(/ /g, '␣');
  return v.length > max ? v.slice(0, max - 1) + '…' : v;
};

function irParaPasso(i) {
  if (!geracao) return;
  const passos = geracao.r.passosDetalhados;
  i = Math.max(0, Math.min(passos.length - 1, i));
  geracao.passo = i;
  $('gr-passo').value = String(i);
  $('gr-contador').textContent = `passo ${i} de ${passos.length - 1}`;

  const { emitido, pilha } = passos[i];

  // forma sentencial = terminais já escritos + pilha (do topo para a base)
  const forma = $('gr-forma');
  forma.replaceChildren();
  const LIMITE = 600;
  const emit = mostrarTexto(emitido);
  forma.append(el('span', { class: 'emitido' }, emit.length > LIMITE ? '…' + emit.slice(-LIMITE) : emit));
  pilha.slice(0, 200).forEach((s, k) => {
    if (s.tipo === 'N') forma.append(el('span', { class: `nt${k === 0 ? ' topo' : ''}` }, s.valor));
    else forma.append(el('span', { class: 't-pilha' }, mostrarTexto(s.valor)));
  });
  if (pilha.length > 200) forma.append(el('span', { class: 't-pilha' }, ` … (+${pilha.length - 200} símbolos)`));
  if (!emitido && !pilha.length) forma.append(el('span', { class: 't-pilha' }, 'ε'));

  // regra aplicada neste passo
  const regra = $('gr-regra');
  const no = geracao.passoPorNo.get(i);
  if (no) {
    const lado = no.filhos.map((f) => (f.tipo === 'N' ? `<${f.valor}>` : f.tipo === 'ε' ? 'ε' : `'${rotuloTerminal(f.valor, 30)}'`)).join(' ');
    regra.replaceChildren('Próximo passo: ', el('strong', {}, `<${no.valor}>`), ` → ${lado}`);
  } else {
    regra.textContent = 'Derivação completa: só restaram terminais.';
  }

  // pilha do autômato
  const lista = $('gr-pilha');
  lista.replaceChildren(
    ...pilha.slice(0, 60).map((s, k) =>
      el('li', { class: `${k === 0 ? 'topo' : ''} ${s.tipo === 'T' ? 't' : ''}`, title: s.tipo === 'N' ? `<${s.valor}>` : s.valor },
        s.tipo === 'N' ? `<${s.valor}>` : `'${rotuloTerminal(s.valor, 16)}'`)),
  );
  if (pilha.length > 60) lista.append(el('li', {}, `… mais ${pilha.length - 60}`));
  if (!pilha.length) lista.append(el('li', {}, 'vazia: aceita'));

  atualizarArvore(i);
}

// ---------------- árvore de derivação em SVG ----------------
const SVG = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs = {}) => {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
};

function desenharArvore() {
  const comTerminais = $('gr-terminais').checked;
  const LARG_CHAR = 7.3;
  const ALTURA_NIVEL = 54;
  const ESPACO = 12;
  const itens = [];
  let cursor = 10;
  let profMax = 0;

  function rotulo(n) {
    if (n.tipo === 'N') return n.valor;
    if (n.tipo === 'ε') return 'ε';
    return rotuloTerminal(n.valor);
  }

  function posicionar(n, prof, pai) {
    const texto = rotulo(n);
    const largura = texto.length * LARG_CHAR + (n.tipo === 'N' ? 16 : 6);
    const item = { n, pai, prof, texto, largura, filhos: [] };
    profMax = Math.max(profMax, prof);
    const filhos = comTerminais ? n.filhos : n.filhos.filter((f) => f.tipo === 'N');
    if (!filhos.length) {
      item.x = cursor + largura / 2;
      cursor += largura + ESPACO;
    } else {
      item.filhos = filhos.map((f) => posicionar(f, prof + 1, item));
      item.x = (item.filhos[0].x + item.filhos.at(-1).x) / 2;
      // garante espaço para o rótulo do próprio nó
      cursor = Math.max(cursor, item.x + largura / 2 + ESPACO);
    }
    item.y = 20 + prof * ALTURA_NIVEL;
    itens.push(item);
    return item;
  }
  posicionar(geracao.r.arvore, 0, null);

  const svg = svgEl('svg', { class: 'arvore', width: Math.max(cursor + 10, 200), height: 40 + profMax * ALTURA_NIVEL, role: 'img', 'aria-label': 'Árvore de derivação' });
  const arestas = svgEl('g');
  const nos = svgEl('g');
  for (const it of itens) {
    if (it.pai) {
      it.aresta = svgEl('line', { class: 'aresta', x1: it.pai.x, y1: it.pai.y + 11, x2: it.x, y2: it.y - 11 });
      arestas.append(it.aresta);
    }
    const tipo = it.n.tipo === 'N' ? '' : it.n.tipo === 'ε' ? 'terminal epsilon' : 'terminal';
    it.g = svgEl('g', { class: `no ${tipo}` });
    if (it.n.tipo === 'N') it.g.append(svgEl('rect', { x: it.x - it.largura / 2, y: it.y - 11, width: it.largura, height: 22, rx: 2 }));
    const t = svgEl('text', { x: it.x, y: it.y });
    t.textContent = it.texto;
    it.g.append(t);
    if (it.n.tipo === 'T') {
      const titulo = svgEl('title');
      titulo.textContent = it.n.valor;
      it.g.append(titulo);
    }
    nos.append(it.g);
  }
  svg.append(arestas, nos);
  $('gr-arvore').replaceChildren(svg);
  geracao.itens = itens;
}

function atualizarArvore(i) {
  if (!geracao.itens) return;
  let atual = null;
  for (const it of geracao.itens) {
    const visivel = !it.pai || it.pai.n.passo < i;
    it.g.classList.toggle('oculto', !visivel);
    it.aresta?.classList.toggle('oculto', !visivel);
    if (it.n.tipo === 'N') {
      it.g.classList.toggle('atual', it.n.passo === i);
      it.g.classList.toggle('pendente', it.n.passo > i);
      if (it.n.passo === i) atual = it;
    }
  }
  // durante a animação, acompanha o nó que está sendo expandido
  if (atual && animacao) {
    const caixa = $('gr-arvore');
    caixa.scrollLeft = Math.max(0, atual.x - caixa.clientWidth / 2);
    caixa.scrollTop = Math.max(0, atual.y - caixa.clientHeight / 2);
  }
}

$('gr-terminais').addEventListener('change', () => {
  if (!geracao) return;
  desenharArvore();
  atualizarArvore(geracao.passo);
});

$('gr-passo').addEventListener('input', (e) => { pararAnimacao(); irParaPasso(Number(e.target.value)); });
$('gr-inicio').addEventListener('click', () => { pararAnimacao(); irParaPasso(0); });
$('gr-anterior').addEventListener('click', () => { pararAnimacao(); irParaPasso(geracao.passo - 1); });
$('gr-proximo').addEventListener('click', () => { pararAnimacao(); irParaPasso(geracao.passo + 1); });
$('gr-fim').addEventListener('click', () => { pararAnimacao(); irParaPasso(Infinity); });

function pararAnimacao() {
  if (!animacao) return;
  clearInterval(animacao);
  animacao = null;
  $('gr-tocar').textContent = 'Animar';
}

$('gr-tocar').addEventListener('click', () => {
  if (!geracao) return;
  if (animacao) return pararAnimacao();
  const ultimo = geracao.r.passosDetalhados.length - 1;
  if (geracao.passo >= ultimo) irParaPasso(0);
  const intervalo = ultimo > 150 ? 90 : ultimo > 60 ? 220 : 550;
  $('gr-tocar').textContent = 'Pausar';
  animacao = setInterval(() => {
    if (geracao.passo >= ultimo) return pararAnimacao();
    irParaPasso(geracao.passo + 1);
  }, intervalo);
});

function jogarGerada() {
  aventuraGerada = geracao.r.cadeia;
  const opcao = $('jogo-fonte').querySelector('option[value="gerada"]');
  opcao.disabled = false;
  opcao.textContent = `Aventura gerada (semente ${$('gr-semente').value})`;
  $('jogo-fonte').value = 'gerada';
  mostrarAba('jogar');
  novaPartida();
}
$('gr-jogar').addEventListener('click', jogarGerada);

$('gr-editor').addEventListener('click', () => {
  definirCodigoEditor(geracao.r.cadeia);
  mostrarAba('editor');
});

// =====================================================================
// Uma camada somente visual. A validação continua a usar o analisador original.
function destacar(campo, glc = false) {
  campo.setAttribute('wrap','off');
  const camada=el('pre',{class:'codigo','aria-hidden':'true'});
  const grupo=el('div',{class:'camadas'});
  campo.replaceWith(grupo);
  grupo.append(camada,campo);
  function sincronizar(){
    camada.scrollTop=campo.scrollTop;
    camada.scrollLeft=campo.scrollLeft;
  }
  function pintar(){
    const padrao=glc
      ? /#[^\n]*|'(?:\\.|[^\\'\n])*'?|<[^<>\n]+>|::=/gu
      : /#[^\n]*|\/\/[^\n]*|"(?:\\.|[^\\"\n])*"?|[\p{L}_][\p{L}\d_]*|\d+/gu;
    let inicio=0;
    const f=document.createDocumentFragment();
    for(const m of campo.value.matchAll(padrao)){
      const t=m[0], c=t[0];
      const tipo=c==='#'||t.startsWith('//')?'com':c==="'"||c==='"'?'txt':c==='<'?'nt':
        /^\d/.test(t)?'num':t==='::='||PALAVRAS_CHAVE.has(normalizar(t))?'kw':'';
      if(!tipo)continue;
      f.append(campo.value.slice(inicio,m.index),el('span',{class:tipo},t));
      inicio=m.index+t.length;
    }
    f.append(campo.value.slice(inicio)+'\n');
    camada.replaceChildren(f);
    sincronizar();
  }
  campo.addEventListener('input',pintar);
  campo.addEventListener('scroll',sincronizar);
  return pintar;
}
const pintarEditor=destacar(codigo);
const pintarRegras=destacar(grCodigo,true);
const larguraBaixa=matchMedia('(max-width: 600px)');
function ajustarEntrada(){
  $('jogo-entrada').placeholder=larguraBaixa.matches?'Digite um comando…':'Digite um comando ou clique na cena…';
}
larguraBaixa.addEventListener('change',ajustarEntrada);
ajustarEntrada();

//  INÍCIO
// =====================================================================
$('jogo-semente').value = String(Date.now() % 100000);
definirCodigoEditor(ARQUIVOS['estacao-kepler.qsr']);
$('gr-escolha').value='aventura.glc';
$('gr-semente').value='41';
carregarGramatica();
gerarCadeia();
jogarGerada();



