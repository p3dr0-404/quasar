import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gerar, lerGramatica } from '../src/glc.js';
import { compilar } from '../src/semantica.js';
import { planejarCenarios } from '../web/cenarios.js';
import { composicao } from '../web/figuras.js';

test('Todos os personagens e objetos da gramática têm figura e área de interação',()=>{
 const {gramatica}=lerGramatica(readFileSync(new URL('../gramaticas/aventura.glc',import.meta.url),'utf8'));
 const nomes=new Set();
 let integradas=0;
 for(let semente=1;semente<=1000;semente++){
   const {cadeia}=gerar(gramatica,{semente,maxProfundidade:12});
   const {mundo}=compilar(cadeia);
   const cenarios=planejarCenarios(mundo.salas);
   for(const [id,sala] of mundo.salas){
     const faixas=[];
     for(const obj of sala.objetos){
       const c=composicao(cenarios.get(id),obj);
       assert.ok(c,'Falta uma figura para '+obj.nome);
       if(c.integrada)integradas++;
       assert.ok(c.y<=100 && c.y-c.h>1);
       // Proporção estreita usada no celular.
       const r=c.largura/1.87/2;
       assert.ok(c.x-r>=0 && c.x+r<=100);
       for(const [esq,dir] of faixas)
         assert.ok(c.x-r>esq || c.x+r<dir,'interação oculta em '+semente+' '+obj.nome);
       faixas.push([c.x-r,c.x+r]);
       nomes.add(obj.nome);
     }
   }
 }
 assert.equal(nomes.size,38);
 assert.ok(integradas>0);
});
