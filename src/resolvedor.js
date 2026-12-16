// =====================================================================
//  RESOLVEDOR AUTOMÁTICO
//
//  Procura uma sequência de comandos que vence o jogo, usando busca
//  em largura (BFS) sobre os estados do jogo. É parecido com a
//  simulação de um AFN: mantemos um conjunto de "configurações"
//  (estados do jogo) e expandimos todas as escolhas possíveis.
//
//  Serve para testar se uma aventura (escrita à mão ou gerada pela
//  GLC de aventuras) pode realmente ser vencida.
// =====================================================================

import { Jogo } from './interpretador.js';

/**
 * @returns {{caminho: string[]|null, estadosVisitados: number}}
 */
export function resolver(mundo, { semente = 1, maxEstados = 50000 } = {}) {
  const inicial = new Jogo(mundo, { semente });
  inicial.iniciar();
  if (inicial.estado.fim?.tipo === 'vitoria') return { caminho: [], estadosVisitados: 1 };

  const chave = (jogo) => JSON.stringify(jogo.estado);
  const visitados = new Set([chave(inicial)]);
  const fila = [{ jogo: inicial, caminho: [] }];

  while (fila.length && visitados.size < maxEstados) {
    const { jogo, caminho } = fila.shift();
    for (const comando of comandosPossiveis(jogo)) {
      const filho = jogo.clonar();
      filho.executar(comando);
      if (filho.estado.fim?.tipo === 'vitoria') {
        return { caminho: [...caminho, comando], estadosVisitados: visitados.size };
      }
      if (filho.terminado) continue; // derrota: descarta
      const k = chave(filho);
      if (visitados.has(k)) continue;
      visitados.add(k);
      fila.push({ jogo: filho, caminho: [...caminho, comando] });
    }
  }
  return { caminho: null, estadosVisitados: visitados.size };
}

/** Lista os comandos que podem mudar alguma coisa no estado atual. */
function comandosPossiveis(jogo) {
  const cmds = [];
  const sala = jogo.mundo.salas.get(jogo.estado.sala);
  for (const s of sala.saidas) cmds.push(`ir ${s.direcao}`);
  const aoAlcance = [...jogo.objetosVisiveisNaSala(), ...jogo.objetosEm('@inventario')];
  for (const o of aoAlcance) {
    const g = o.gatilhosPorEvento;
    if ((o.pegavel && jogo.estado.local[o.id] !== '@inventario') || g.pegar) cmds.push(`pegar ${o.id}`);
    if (g.examinar) cmds.push(`examinar ${o.id}`);
    if (g.usar) cmds.push(`usar ${o.id}`);
    if (g.falar) cmds.push(`falar ${o.id}`);
  }
  return cmds;
}
