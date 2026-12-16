// Recortes das folhas de sprites. Cada caixa delimita a silhueta no PNG
// original. O último valor indica a altura em relação à cena.
import { normalizar } from '../src/texto.js';

const folhas = {
  personagens:[1254,1254,[
    ['robô enfermeiro',37,4,296,356,47],
    ['androide quebrado',324,73,602,352,41],
    ['tripulante ferido',634,27,960,356,38],
    ['gato da nave',1012,44,1218,353,30],
    ['holograma do capitão',43,360,276,784,57],
    ['robô de segurança',318,366,615,766,62],
    ['criatura alienígena',638,478,955,746,40],
    ['pirata espacial',987,361,1216,776,60],
    ['drone de combate',10,877,319,1172,40],
    ['mercenário entediado',359,776,578,1245,61],
    ['androide guardião',683,768,871,1246,61],
    ['alienígena diplomata',951,776,1222,1245,62]
  ]],
  maquinario:[1448,1086,[
    ['estação médica',82,7,301,346,49],
    ['cápsula de regeneração',442,0,650,347,55],
    ['armário amassado',816,0,990,345,55],
    ['caixa de suprimentos',1119,91,1426,304,27],
    ['mochila abandonada',47,375,321,678,34],
    ['gaveta emperrada',411,363,692,694,40],
    ['painel com teclado',814,365,1007,698,45],
    ['cofre de pressão',1138,366,1411,695,45],
    ['terminal de segurança',80,719,293,1063,54],
    ['cápsula de fuga',382,730,704,1062,56],
    ['transmissor de emergência',806,719,1014,1064,51],
    ['botão de reinício do reator',1170,725,1366,1065,40]
  ]],
  itens:[1254,1254,[
    ['cartão magnético',20,53,310,294,15],
    ['chip de identificação',338,58,613,288,14],
    ['chave criptográfica',642,23,921,303,17],
    ['crachá do comandante',957,4,1248,311,17],
    ['token de acesso',28,338,295,610,14],
    ['pistola de plasma',304,314,633,604,20],
    ['chave inglesa',639,314,942,619,22],
    ['bastão de choque',964,329,1246,610,22],
    ['cortador a laser',9,646,313,929,20],
    ['extintor pesado',366,604,570,945,29],
    ['tablet rachado',637,629,913,924,19],
    ['bilhete amassado',955,623,1247,933,16],
    ['gravação de voz',49,938,262,1248,18],
    ['diário de bordo',337,945,602,1254,19],
    ['suporte de carga',622,1003,943,1209,20],
    ['suporte de leitura',945,981,1249,1210,19]
  ]]
};

const catalogo=new Map();
for (const [folha,[largura,altura,lista]] of Object.entries(folhas)) {
  for(const [nome,x,y,direita,base,h] of lista){
    const w=direita-x, a=base-y;
    catalogo.set(normalizar(nome),{
      folha,h,proporcao:w/a,
      tamanho:(100*largura/w)+'% '+(100*altura/a)+'%',
      posicao:(100*x/(largura-w))+'% '+(100*y/(altura-a))+'%'
    });
  }
}

export function figura(nome){
  return catalogo.get(normalizar(nome).trim());
}

export function sprite(ficha){
  const img=document.createElement('i');
  img.className='figura '+ficha.folha;
  img.setAttribute('aria-hidden','true');
  img.style.backgroundPosition=ficha.posicao;
  img.style.backgroundSize=ficha.tamanho;
  img.style.aspectRatio=String(ficha.proporcao);
  return img;
}

export function miniatura(o){
  const ficha=figura(o.nome);
  if(!ficha) return null;
  const img=sprite(ficha);
  img.style[ficha.proporcao>1?'width':'height']='88%';
  return img;
}

// Marcas de chão: equipamento esquerdo, equipamento direito, personagem.
// O ponto de apoio é a base dos pés ou do equipamento, não o centro da imagem.
const piso={
  'Laboratório':[[24,87],[79,64],[45,78]],
  'Corredor':[[26,83],[74,84],[54,78]],
  'Depósito':[[31,89],[72,89],[49,79]],
  'Refeitório':[[21,63],[79,82],[50,83]],
  'Observatório':[[34,89],[75,90],[49,84]],
  'Alojamento':[[32,87],[70,88],[53,80]],
  'Enfermaria':[[27,91],[71,85],[51,78]],
  'Estufa':[[30,91],[69,91],[50,81]],
  'Sala de Máquinas':[[22,83],[78,90],[50,80]],
  'Cozinha':[[21,73],[84,65],[55,92]],
  'Biblioteca':[[24,93],[69,94],[50,88]],
  'Módulo de Comunicação':[[51,93]],
  'Sala do Reator':[[54,85]],
  'Ponte de Comando':[[56,91]],
  'Hangar de Fuga':[[37,84]]
};

export function composicao(cenario,o){
  const ficha=figura(o.nome);
  if(!ficha||!cenario)return null;
  const pontos=piso[cenario.nome];
  let p;
  if(o.id==='medico'||o.id==='ferramenta')p=pontos[0];
  if(o.id==='nota'||o.id==='recipiente')p=pontos[1];
  if(o.id==='npc'||o.id==='obstaculo')p=pontos[2];
  if(o.id==='final')p=pontos[0];
  if(o.id==='chave')p=cenario.coords.has('recipiente')?[51,88]:pontos[1];
  if(!p)return null;
  let [x,y]=p;
  if(o.id==='recipiente'&&cenario.nome==='Laboratório')y=89;
  if(o.id==='medico'&&cenario.nome==='Refeitório'){x=30;y=88}
  if(cenario.nome==='Cozinha'&&o.id==='medico'){x=42;y=94}
  if(cenario.nome==='Cozinha'&&o.id==='chave'&&cenario.coords.has('recipiente'))x=62;
  if(cenario.nome==='Cozinha'&&o.id==='recipiente')y=71;
  if(cenario.camera===2)y=Math.min(94,y+(y-50)*.15);
  if(cenario.camera===1)x=100-x;
  // A cápsula do hangar já integra o cenário. Use sua própria superfície
  // como alvo de interação para evitar duas naves sobrepostas.
  const integrada=cenario.nome==='Hangar de Fuga'&&o.nome==='cápsula de fuga';
  if(integrada){x=71;y=78}
  const suporte=ficha.folha==='itens'?figura(o.id==='ferramenta'?'suporte de carga':'suporte de leitura'):null;
  const voa=o.nome==='drone de combate';
  if(voa)y-=13;
  const h=ficha.h+(suporte?suporte.h*.80:0);
  const largura=Math.max(ficha.proporcao*ficha.h,suporte?suporte.proporcao*suporte.h:0);
  return {ficha,x,y,h,largura,suporte,voa,integrada};
}

export function posicionar(botao,c,o,estado){
  const {ficha,x,y,h,largura,suporte,voa,integrada}=c;
  botao.classList.add('ilustrado');
  botao.dataset.objeto=o.id;
  botao.style.left=x+'%';
  botao.style.top='auto';
  botao.style.bottom=(100-y)+'%';
  botao.style.height=h+'%';
  botao.style.aspectRatio=String(largura/h);
  botao.classList.toggle('esquerda',x<27);
  botao.classList.toggle('direita',x>73);
  if(integrada){botao.classList.add('integrada');return}
  if(suporte){
    const base=sprite(suporte);
    base.classList.add('suporte');
    base.style.height=100*suporte.h/h+'%';
    botao.prepend(base);
  }
  const img=sprite(ficha);
  img.classList.add('principal');
  img.style.height=100*ficha.h/h+'%';
  if(suporte) img.style.bottom=100*suporte.h*.80/h+'%';
  if(voa)img.classList.add('flutuante');
  if(o.nome==='holograma do capitão')img.classList.add('holograma');
  if(o.id==='obstaculo'&&estado.vars.obstaculo_vencido){
    botao.classList.add('liberado');
    if(ficha.folha==='personagens')botao.style.left=x<50?'23%':'77%';
  }
  botao.append(img);
}
