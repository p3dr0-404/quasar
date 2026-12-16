// Catálogo da interface. Não consome o sorteio do gerador nem os dados da partida.
import { normalizar } from '../src/texto.js';

// Para cada sala: nome, arquivo, quadro, ícone e três posições de interação.
// As coordenadas correspondem a pontos de interesse da ilustração, em %.
const catalogo = [
  ['Laboratório', 'a', 0, 'laboratorio', [[25,45],[77,53],[53,40]]],
  ['Corredor', 'a', 1, 'corredor', [[16,46],[82,52],[54,46]]],
  ['Depósito', 'a', 2, 'caixa', [[21,50],[86,61],[55,50]]],
  ['Refeitório', 'a', 3, 'copo', [[22,60],[74,61],[50,44]]],
  ['Observatório', 'a', 4, 'telescopio', [[22,51],[81,62],[51,45]]],
  ['Alojamento', 'a', 5, 'cama', [[26,45],[82,60],[59,47]]],
  ['Enfermaria', 'b', 0, 'kit', [[22,59],[85,48],[49,44]]],
  ['Estufa', 'b', 1, 'folha', [[18,50],[81,52],[47,49]]],
  ['Sala de Máquinas', 'b', 2, 'maquinas', [[27,55],[81,45],[53,55]]],
  ['Cozinha', 'b', 3, 'panela', [[18,58],[83,51],[53,57]]],
  ['Biblioteca', 'b', 4, 'livro', [[23,47],[83,45],[49,62]]],
  ['Módulo de Comunicação', 'b', 5, 'satelite', [[60,58]]],
  ['Sala do Reator', 'finais', 0, 'reator', [[50,43]]],
  ['Ponte de Comando', 'finais', 1, 'ponte', [[50,55]]],
  ['Hangar de Fuga', 'finais', 2, 'capsula_fuga', [[74,49]]],
].map(([nome,atlas,quadro,icone,pontos])=>({nome,atlas,quadro,icone,pontos,base:normalizar(nome)}));

function clima(titulo) {
  if (titulo.endsWith('em chamas')) return 'fogo';
  if (/congelad[oa]$/.test(titulo)) return 'gelo';
  if (/inundad[oa]$/.test(titulo)) return 'agua';
  if (/escur[oa]$/.test(titulo)) return 'escuro';
  if (/abandonad[oa]$/.test(titulo)) return 'abandono';
  if (/silencios[oa]$/.test(titulo)) return 'silencio';
  return 'normal';
}

export function planejarCenarios(salas) {
  const contagem = new Map(), resultado = new Map();
  for (const [id,sala] of salas) {
    const titulo = normalizar(sala.titulo).trim();
    const tipo = catalogo.find(t=>titulo===t.base || titulo.startsWith(t.base+' '));
    if (!tipo) continue;
    // A GLC pode sortear três vezes até mesmo o título completo.
    // O enquadramento depende da ordem de declaração, nunca da ordem de visita.
    const repeticao=contagem.get(tipo.base) || 0;
    contagem.set(tipo.base,repeticao+1);
    const camera=repeticao%3;
    const coords=new Map();
    sala.objetos.forEach((o,i)=>{
      let indice=i;
      if(sala.objetos.length===1 && tipo.pontos.length>2) indice=2;
      if(!tipo.pontos[indice]) return;
      const [x,y]=tipo.pontos[indice];
      const px=camera===1 ? 100-x : camera===2 ? 50+(x-50)*1.15 : x;
      coords.set(o.id,[px,camera===2 ? 50+(y-50)*1.15 : y]);
    });
    const coluna=tipo.atlas==='finais'?50:(tipo.quadro%2 ? 99.4 : .6);
    const linha=tipo.atlas==='finais'?tipo.quadro:Math.floor(tipo.quadro/2);
    resultado.set(id,{
      nome:tipo.nome,icone:tipo.icone,atlas:tipo.atlas,quadro:tipo.quadro,
      posicao:coluna+'% '+[.6,50,99.4][linha]+'%',camera,clima:clima(titulo),coords
    });
  }
  return resultado;
}

export function iconeObjeto(o) {
  switch(o.id) {
    case 'medico': return o.nome.includes('robô')?'robo':'kit';
    case 'chave': return o.nome.includes('chip')?'chip':'cartao';
    case 'recipiente': return o.nome.includes('mochila')?'mochila':'caixa';
    case 'ferramenta': return 'chave_inglesa';
    case 'nota': return 'diario';
    case 'npc': return o.nome.includes('gato')?'laika':'falar';
    case 'obstaculo': return o.gatilhosPorEvento.falar?'falar':/teclado|cofre|terminal/.test(o.nome)?'teclado':'robo';
    case 'final': return o.nome.includes('cápsula')?'capsula_fuga':o.nome.includes('reator')?'reator':'satelite';
    default: return o.id;
  }
}
