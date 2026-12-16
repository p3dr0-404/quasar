// Pequenas funções de texto usadas em vários módulos.

/** Remove acentos e passa para minúsculas: "Cartão" -> "cartao". */
export function normalizar(s) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Quebra um parágrafo em linhas de no máximo `largura` caracteres. */
export function quebrarLinhas(texto, largura = 78) {
  const saida = [];
  for (const paragrafo of texto.split('\n')) {
    if (paragrafo.length <= largura) { saida.push(paragrafo); continue; }
    let linha = '';
    for (const palavra of paragrafo.split(/ +/)) {
      if (linha && linha.length + 1 + palavra.length > largura) {
        saida.push(linha);
        linha = palavra;
      } else {
        linha = linha ? `${linha} ${palavra}` : palavra;
      }
    }
    saida.push(linha);
  }
  return saida.join('\n');
}

/** Junta uma lista em português: ["a","b","c"] -> "a, b e c". */
export function listar(itens) {
  if (itens.length <= 1) return itens.join('');
  return `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}`;
}
