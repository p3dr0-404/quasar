import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gerar, lerGramatica } from '../src/glc.js';
import { compilar } from '../src/semantica.js';
import { planejarCenarios } from '../web/cenarios.js';

const fonte=readFileSync(new URL('../gramaticas/aventura.glc',import.meta.url),'utf8');
const { gramatica }=lerGramatica(fonte);

test('cenários: todas as salas da GLC têm ilustração e posições estáveis para as interações',()=>{
  const quadros=new Set(), climas=new Set(), finais=new Set();
  for(let semente=0;semente<1000;semente++){
    const {cadeia}=gerar(gramatica,{semente,maxProfundidade:12});
    const {mundo}=compilar(cadeia);
    const mapa=planejarCenarios(mundo.salas);
    assert.equal(mapa.size,4,'semente '+semente);
    assert.deepEqual(mapa,planejarCenarios(compilar(cadeia).mundo.salas));
    const vistos=new Set();
    for(const [id,c] of mapa){
      assert.ok(c.coords.size===mundo.salas.get(id).objetos.length);
      for(const [x,y] of c.coords.values()) assert.ok(x>=8&&x<=92&&y>=25&&y<=67);
      const quadro=c.atlas+' '+c.posicao;
      quadros.add(quadro);
      if(id==='s4') finais.add(quadro);
      climas.add(c.clima);
      vistos.add(quadro+' '+c.camera);
    }
    assert.equal(vistos.size,4,'imagens repetidas na semente '+semente);
  }
  assert.equal(quadros.size,15);
  assert.equal(finais.size,4);
  assert.equal(climas.size,7);
});

test('cenários: três títulos idênticos recebem enquadramentos diferentes',()=>{
  const salas=new Map(['s1','s2','s3'].map(id=>[id,{titulo:'Estufa Congelada',objetos:[]}]));
  const lista=[...planejarCenarios(salas).values()];
  assert.deepEqual(lista.map(c=>c.camera),[0,1,2]);
  assert.ok(lista.every(c=>c.clima==='gelo'&&c.nome==='Estufa'));
});
