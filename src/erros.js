// Erro único usado por todas as fases (léxico, sintaxe, semântica, execução).
// Guarda a posição no código-fonte para mostrar uma mensagem amigável.

export class ErroQuasar extends Error {
  /**
   * @param {string} fase    'léxico' | 'sintaxe' | 'semântica' | 'execução' | 'gramática'
   * @param {string} mensagem
   * @param {{linha:number, coluna:number}=} pos
   */
  constructor(fase, mensagem, pos) {
    super(mensagem);
    this.fase = fase;
    this.linha = pos?.linha;
    this.coluna = pos?.coluna;
  }

  /**
   * Formata o erro mostrando a linha do código e uma seta (^) na coluna.
   * @param {string=} fonte   código-fonte completo
   * @param {string=} arquivo nome do arquivo (só para exibir)
   */
  formatar(fonte, arquivo) {
    const onde = this.linha
      ? `${arquivo ?? ''}${arquivo ? ':' : ''}${this.linha}:${this.coluna}`
      : arquivo ?? '';
    let txt = `Erro de ${this.fase}${onde ? ` em ${onde}` : ''}: ${this.message}`;
    if (fonte && this.linha) {
      const linhaTxt = fonte.split('\n')[this.linha - 1] ?? '';
      const num = String(this.linha);
      txt += `\n  ${num} | ${linhaTxt}\n  ${' '.repeat(num.length)} | ${' '.repeat(Math.max(0, this.coluna - 1))}^`;
    }
    return txt;
  }
}
