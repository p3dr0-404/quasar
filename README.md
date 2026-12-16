# Quasar: uma DSL para aventuras de texto

**Projeto 2 de Linguagens Formais e Computabilidade: Gramáticas Livres de Contexto e Autômatos de Pilha**

Quasar é uma pequena linguagem de programação (DSL) para escrever jogos de aventura em texto, com salas, objetos, variáveis, condições, combate com dados e finais de vitória ou derrota. O projeto tem:

1. **a gramática livre de contexto da linguagem** ([`gramaticas/quasar.bnf`](gramaticas/quasar.bnf));
2. **um analisador léxico e um parser descendente recursivo escritos à mão**, em que cada não-terminal da gramática virou uma função;
3. **uma análise semântica** para as regras que uma GLC *não consegue* expressar;
4. **um interpretador** que roda o jogo no terminal;
5. **um gerador de cadeias para qualquer GLC** (formato `.glc`), que mostra a derivação mais à esquerda e a árvore de derivação;
6. **uma GLC que gera aventuras inteiras** ([`gramaticas/aventura.glc`](gramaticas/aventura.glc)). Cada cadeia gerada é um programa Quasar, que é validado pelo parser e pode ser jogado;
7. **um resolvedor automático**, que prova que uma aventura pode ser vencida.

---

## Interface gráfica

Esta edição abre na aventura gerada com a semente 41 da gramática. O primeiro cenário tem um robô enfermeiro e uma caixa de suprimentos. Clique diretamente nas ilustrações para interagir. Examine a caixa para revelar o chip. Para voltar à aventura original, abra os ajustes no cabeçalho, escolha **Estação Kepler-9** e clique em **Nova partida**.

Dê **dois cliques em `quasar.html`** para jogar no navegador. As ilustrações, o código e as gramáticas estão embutidos. O jogo funciona sem Node.js e sem internet.

- **Jogar** permite explorar a estação pelos círculos na cena ou pelos botões de ação. Use as setas ou clique em uma sala vizinha no mapa. As portas obedecem às condições definidas no roteiro. Para usar um item, clique nele no inventário. O painel exibe vida e oxigênio quando o programa declara essas variáveis.
- **Editor de código:** escreva ou abra um `.qsr`. Os erros léxicos, sintáticos e semânticos aparecem enquanto você digita, com linha e coluna (clique no erro para ir até a linha). Também dá para ver a lista de **tokens do léxico**. O botão *Jogar este código* roda o seu programa.
- **Gramáticas e derivações:** escolha ou edite uma GLC e clique em *Gerar*. A aba mostra a cadeia, a **derivação mais à esquerda passo a passo**, a **pilha** do autômato e a **árvore de derivação crescendo** a cada passo (botão *Animar*). Com a gramática de aventuras, dá para jogar a aventura gerada ou abri-la no editor.

### Controles

O ícone de relógio ao lado do campo de comandos abre o histórico. As setas ↑ e ↓ recuperam os comandos digitados. Use o botão `{ }` para inspecionar as variáveis. O ícone de ajustes no cabeçalho permite escolher uma aventura, definir a semente e clicar em **Resolver sozinho**. Iniciar uma nova partida ou a solução automática substitui o progresso atual. O alto-falante ativa efeitos sonoros opcionais.

As cinco salas da aventura original e o final de vitória usam as ilustrações de `web/salas.png`. A lógica das ações, dos dados e das condições permanece em `src/interpretador.js`.

### Cenários das aventuras geradas

Em **Gramáticas**, selecione **Gerador de aventuras Quasar**, defina a semente, clique em **Gerar** e depois em **Jogar esta aventura**. Experimente a semente 7 com profundidade 12 para visitar um observatório congelado, um laboratório inundado, um depósito congelado e o hangar de fuga. A semente 4 começa com duas estufas em condições diferentes.

Os arquivos `web/modulos-a.png`, `web/modulos-b.png` e `web/finais.png` contêm as 15 ilustrações geradas com IA para os 11 ambientes comuns e 4 ambientes finais. A interface identifica cada tipo de sala pelo começo do título e usa o adjetivo para definir a iluminação e os efeitos. Quando o mesmo tipo aparece mais de uma vez, o enquadramento varia pela ordem das salas no roteiro. Retornar a uma sala, usar o resolvedor ou abrir o mesmo código no editor preserva o cenário. A seleção visual independe do sorteio dos dados.

As salas geradas usam 38 figuras interativas. As imagens de personagens, equipamentos e objetos pequenos foram geradas com IA e estão em `web/personagens.png`, `web/maquinario.png` e `web/itens.png`. O arquivo `web/figuras.js` associa os nomes aos recortes e posiciona cada figura na sala. O interpretador controla quais objetos ficam visíveis. Os itens recolhidos aparecem no inventário. O botão de cada objeto continua disponível na lista de ações, inclusive em telas pequenas.

Nomes personalizados sem correspondência no catálogo usam os marcadores tradicionais. Salas com títulos desconhecidos usam o fundo orbital. Para adicionar ambientes, consulte `web/cenarios.js` e `web/cenarios.css`.

O `quasar.html` usa **o mesmo código de `src/`** que a linha de comando. O script `scripts/build-web.js` junta `src/`, `web/`, o exemplo e as gramáticas em um HTML. Para reconstruí-lo após editar os arquivos, execute o comando abaixo.

```bash
npm run build:web
```

## Como rodar pela linha de comando

Basta ter o **Node.js 18 ou mais novo**. Não há dependências para instalar.

```bash
cd quasar

# jogar a aventura de exemplo
node src/cli.js jogar exemplos/estacao-kepler.qsr

# gerar uma aventura nova com a GLC de aventuras e jogar
node src/cli.js nova-aventura --jogar

# rodar os testes
npm test
```

### Todos os comandos

| Comando | O que faz |
|---|---|
| `jogar <arq.qsr> [--semente N]` | Joga uma aventura. A semente fixa os resultados de `sorteio`. |
| `verificar <arq.qsr>` | Só faz a análise léxica, sintática e semântica e mostra os erros. |
| `tokens <arq.qsr>` | Mostra a saída do analisador léxico (a sequência de tokens). |
| `resolver <arq.qsr> [--semente N]` | Busca em largura por uma sequência de comandos que vence o jogo. |
| `gerar <gram.glc> [--quantidade K] [--semente N] [--derivacao] [--arvore] [--max-profundidade D]` | Gera cadeias com qualquer GLC. |
| `nova-aventura [--semente N] [--saida arq.qsr] [--jogar] [--derivacao] [--arvore]` | Gera uma aventura com `gramaticas/aventura.glc`. |

Dentro do jogo os comandos são: `olhar`, `ir norte` (ou só `norte` / `n`), `examinar X` (`x X`), `pegar X`, `usar X` (também `atacar X`, `abrir X`...), `falar X`, `inventario` (`i`), `ajuda` e `sair`.

---

## A linguagem em 30 segundos

```
jogo "Estação Kepler-9" {
    inicio: criogenia;
    var vida = 3;
    var robo_desativado = falso;
}

sala corredor "Corredor Principal" {
    descricao "Faíscas saem dos painéis.";
    saida sul   -> criogenia;
    saida norte -> ponte se robo_desativado senao "Um robô bloqueia a passagem!";

    objeto robo "robô de segurança" {
        ao falar { dizer "INTRUSO DETECTADO."; }
    }
}

sala laboratorio "Laboratório" {
    objeto chave_inglesa "chave inglesa" {
        pegavel;
        ao usar {
            se em corredor e nao robo_desativado {
                se sorteio(6) >= 3 {
                    robo_desativado = verdadeiro;
                    dizer "CRAC! O robô desaba.";
                } senao {
                    vida = vida - 1;
                    dizer "O robô te acerta! Vida: " + vida;
                    se vida <= 0 { derrota "Fim da linha."; }
                }
            }
        }
    }
}
```

- **Salas** têm descrições, saídas (que podem ter uma condição), objetos e o evento `ao entrar`.
- **Objetos** podem ser `pegavel` e `oculto`, e reagem aos eventos `ao examinar`, `ao pegar`, `ao usar` e `ao falar`.
- **Comandos:** `dizer`, atribuição, `se ... senao se ... senao`, `ir`, `dar`, `remover`, `revelar`, `vitoria` e `derrota`.
- **Expressões:** números inteiros, textos, `verdadeiro`/`falso`, `+ - * / %`, `== != < <= > >=`, `e`, `ou`, `nao`, `tem objeto`, `em sala` e `sorteio(n)` (dado de n faces).
- As palavras-chave aceitam acento: `descrição`, `senão`, `não`, `início`...

A gramática completa está em [`gramaticas/quasar.bnf`](gramaticas/quasar.bnf).

---

## Arquitetura

```
 texto do programa (.qsr)
        │
        ▼
 ┌──────────────┐   tokens   ┌──────────────┐    AST     ┌──────────────┐  mundo   ┌───────────────┐
 │ lexer.js     │──────────▶│ parser.js    │──────────▶│ semantica.js │────────▶│interpretador.js│──▶ jogo no terminal
 │ (regular/AFD)│            │ (GLC / AP)   │            │ (sensível ao │          │               │──▶ resolvedor.js
 └──────────────┘            └──────────────┘            │  contexto)   │          └───────────────┘
                                                         └──────────────┘
                                   ▲
                                   │ a cadeia gerada é um programa .qsr
 ┌──────────────┐  derivação  ┌────┴─────────┐
 │aventura.glc  │───────────▶│ glc.js       │
 │ (outra GLC)  │             │ (gerador c/  │
 └──────────────┘             │   pilha)     │
                              └──────────────┘
```

| Arquivo | Papel |
|---|---|
| `src/lexer.js` | Analisador léxico: texto → tokens |
| `src/parser.js` | Parser descendente recursivo: tokens → AST |
| `src/semantica.js` | Tabelas de símbolos e checagens que a GLC não faz |
| `src/interpretador.js` | Motor do jogo (sem entrada/saída, então dá para testar) |
| `src/resolvedor.js` | Busca em largura por uma solução |
| `src/glc.js` | Leitura de arquivos `.glc`, geração de cadeias, derivação e árvore |
| `src/cli.js` | Linha de comando |
| `web/` | Interface gráfica (HTML, CSS e `app.js`) |
| `scripts/build-web.js` | Junta tudo em `quasar.html` |
| `quasar.html` | **A interface gráfica pronta: é só abrir no navegador** |
| `gramaticas/quasar.bnf` | **A GLC da linguagem Quasar** |
| `gramaticas/aventura.glc` | GLC que gera aventuras |
| `gramaticas/exemplos/*.glc` | GLCs pequenas para demonstração (aⁿbⁿ, expressões, fábula) |
| `exemplos/estacao-kepler.qsr` | Aventura de exemplo completa |
| `exemplos/erros/*.qsr` | Programas com erros de propósito |
| `test/*.test.js` | 29 testes automáticos (`npm test`) |

---

## Onde estão os conceitos de LFC

### 1. O léxico é regular; a sintaxe não é

Os tokens (identificadores, números, textos, símbolos) formam **linguagens regulares**. O `lexer.js` lê um caractere por vez e decide o que fazer só pelo caractere atual, como um **AFD**. Ele não precisa de memória.

Já a estrutura do programa **não é regular**. Os blocos `{ ... }` podem ser aninhados em qualquer profundidade (sala → objeto → `ao usar` → `se` → `se` ...). Se trocarmos `{` por `a` e `}` por `b`, os blocos bem formados contêm a linguagem **{ aⁿbⁿ | n ≥ 0 }**, e o lema do bombeamento mostra que ela não é regular: um AFD com *p* estados não consegue "contar" *p* chaves abertas. Por isso precisamos de uma **Gramática Livre de Contexto**, e com ela de uma **pilha**. Veja `gramaticas/exemplos/anbn.glc`.

### 2. O parser é um Autômato de Pilha

O Sipser (Seção 2.2, Lema 2.21) mostra como transformar qualquer GLC num AP: empilha-se o símbolo inicial e, a cada passo,
- se o topo é um **não-terminal** A, ele é trocado pelo lado direito de alguma regra A → w;
- se o topo é um **terminal**, ele é comparado com o próximo símbolo da entrada.

O parser descendente recursivo faz exatamente isso, com a **pilha de chamadas de funções** no papel da pilha do AP. Chamar `Sala()`, que chama `Objeto()`, que chama `Gatilho()`, é empilhar não-terminais; o `return` desempilha; `espera(';')` compara um terminal com a entrada.

A diferença é que o AP da construção do Sipser é **não-determinístico**: ele "adivinha" qual regra usar. A gramática do Quasar foi escrita para ser **LL(1)**: olhando só o próximo token, sempre existe uma única regra possível (por exemplo, `<MembroSala>` começa com `descricao`, `saida`, `objeto` ou `ao`, todos diferentes). Por isso o nosso AP é **determinístico** e roda em tempo linear.

### 3. Ambiguidade e como a gramática a evita

- **Precedência de operadores:** a gramática "ingênua" `E → E + E | E * E | num` é ambígua (`1 + 2 * 3` teria duas árvores). Em Quasar, cada nível de precedência é um não-terminal diferente (`<Ou>`, `<E>`, `<Nao>`, `<Comparacao>`, `<Soma>`, `<Termo>`, `<Unario>`, `<Primario>`), e assim só existe **uma** árvore de derivação. Veja `gramaticas/exemplos/expressoes.glc` e o teste `precedência e associatividade vêm da gramática`.
- **Dangling else:** em `se a se b X senao Y`, a qual `se` pertence o `senao`? Para não ter essa ambiguidade, Quasar exige chaves em todo bloco de `se`/`senao`. Veja `exemplos/erros/ambiguidade-else.qsr`.

### 4. Recursão à esquerda × à direita

Um parser descendente recursivo entra em laço infinito com regras recursivas à esquerda, como `<Soma> ::= <Soma> '+' <Termo>`. A gramática do Quasar usa a forma equivalente **recursiva à direita** (`<Soma> ::= <Termo> <SomaResto>`). No código, essas regras de repetição viram laços `while`, e a árvore é montada associando à esquerda, para que `10 - 3 - 2` seja `(10 - 3) - 2`.

### 5. O que uma GLC **não** consegue verificar

A regra "toda sala usada em `saida norte -> X` precisa ter sido declarada com `sala X`" exige comparar dois trechos arbitrariamente distantes do texto e conferir que são **iguais**. É o mesmo tipo de restrição da linguagem **{ ww }**, que **não é livre de contexto** (prova pelo lema do bombeamento para LLCs). O mesmo vale para "variável declarada antes do uso" e "nomes não repetidos".

Por isso, como em compiladores de verdade, essas checagens ficam numa fase separada (`semantica.js`), que roda depois do parser sobre a árvore já construída. Veja `exemplos/erros/semantica-referencias.qsr`: o programa pertence à linguagem da GLC (o parser aceita), mas está semanticamente errado.

### 6. Gerar cadeias também é usar uma pilha

O gerador (`glc.js`) roda o **mesmo AP da construção GLC → AP, só que ao contrário**:

| AP reconhecedor (Sipser) | Gerador do Quasar |
|---|---|
| topo terminal: **compara** com a entrada | topo terminal: **escreve** na saída |
| topo não-terminal: **escolhe** uma regra (não-determinismo) | topo não-terminal: **sorteia** uma regra |

Em qualquer momento, *(terminais já escritos) + (conteúdo da pilha)* é exatamente a **forma sentencial da derivação mais à esquerda**. É isso que a opção `--derivacao` imprime:

```
$ node src/cli.js gerar gramaticas/exemplos/expressoes.glc --semente 5 --max-profundidade 4 --derivacao
   0. [<E>]
   1. [<E>] + <T>
   2. [<E>] + <T> + <T>
   3. [<T>] + <T> + <T>
   4. [<T>] * <F> + <T> + <T>
   ...
  21. x * y + (3) + (2)
```

Outros conceitos que aparecem no gerador:
- **Não-terminais improdutivos** (que nunca geram uma cadeia só de terminais, como em `<S> ::= 'a' <S>`) são detectados com um cálculo de ponto fixo e causam erro.
- **Não-terminais inalcançáveis** a partir do símbolo inicial geram um aviso.
- Para a geração não entrar em recursão infinita, a partir de uma profundidade máxima o gerador só escolhe as regras com a **menor altura de árvore** possível (calculada no mesmo ponto fixo).

### 7. Uma GLC que escreve programas para outra GLC

`gramaticas/aventura.glc` gera texto que pertence à linguagem de `gramaticas/quasar.bnf`. O comando `nova-aventura` gera uma cadeia, passa pelo parser e pela análise semântica e, se estiver tudo certo, deixa jogar. O teste `aventuras geradas: todas são programas Quasar válidos e vencíveis` gera 150 aventuras e confere que todas compilam e têm solução.

A gramática de aventuras também resolve a **concordância de gênero** ("Estufa Escur**a**", nunca "Estufa Escur**o**"). Isso é possível numa GLC porque o gênero tem só dois valores: basta duplicar os não-terminais (`<TipoSalaM> <AdjetivoM>` | `<TipoSalaF> <AdjetivoF>`).

A limitação da seção 5 aparece aqui de novo. Como uma GLC não consegue repetir igualzinho, mais adiante, um nome sorteado antes (isso seria gerar { ww }), a gramática de aventuras usa **identificadores fixos** (`s1`..`s4`, `chave`, `ferramenta`, `obstaculo`) e **direções fixas** (a volta de `norte` precisa ser `sul`). Só os textos exibidos ao jogador são sorteados.

---

## Roteiro de demonstração (o que mostrar no vídeo)

São só sugestões de *o que mostrar*. A explicação é de vocês.

1. Abrir `quasar.html` e jogar um pouco (combate, porta trancada, objeto oculto). Mostrar as variáveis mudando no painel.
2. Abrir `gramaticas/quasar.bnf` ao lado de `src/parser.js` e mostrar que cada não-terminal virou uma função.
3. `node src/cli.js tokens exemplos/estacao-kepler.qsr | head -30`: a parte regular.
4. `node src/cli.js verificar exemplos/erros/<arquivo>.qsr` para cada tipo de erro: léxico, sintaxe, semântica e o dangling else.
5. Na aba *Gramáticas e derivações*, escolher *Expressões aritméticas* e clicar em *Animar*: a pilha e a árvore crescem passo a passo. Pelo terminal: `node src/cli.js gerar gramaticas/exemplos/expressoes.glc --semente 5 --max-profundidade 4 --derivacao --arvore`
6. `node src/cli.js gerar gramaticas/exemplos/fabula.glc --quantidade 3`
7. `node src/cli.js nova-aventura --semente 2 --arvore` e depois `node src/cli.js nova-aventura --semente 2 --jogar`
8. `node src/cli.js resolver exemplos/estacao-kepler.qsr --semente 7`
9. `npm test`

---

## Uso de ferramentas baseadas em LLMs

> *(Seção para o grupo preencher: quais ferramentas foram usadas, em quais partes e como o código gerado foi revisado e entendido. O enunciado pede que isso também seja explicado no vídeo.)*
