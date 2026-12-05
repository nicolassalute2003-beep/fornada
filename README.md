# Fornada — landing page do app de gestão para padarias e docerias

**Site:** https://nicolassalute2003-beep.github.io/fornada/

A Fornada é um app de gestão (em desenvolvimento) para padarias e docerias, com 4 partes:

1. **Financeiro (o destaque):** o lucro real de cada venda e de cada produto, depois da taxa do iFood (cerca de 26%), do PIX, da maquininha e do custo de produção.
2. **Administrativo:** encomendas, produção do dia, estoque de insumos, ficha técnica dos produtos (a base do custo no Financeiro), contas a pagar e fluxo de caixa.
3. **Atendimento com IA no WhatsApp:** responde as clientes, monta a encomenda, confere a vaga do dia e cobra o sinal por PIX.
4. **Motoboys:** uma IA própria para os entregadores, que passa o pedido e confirma retirada e entrega.

Este repositório é a **landing page**: mostra o que o app vai fazer (com números marcados como exemplo), tem uma demo de conversa que funciona no navegador e uma **lista de espera**, para validar o interesse antes de construir o produto.

## O que tem na página

- Topo com o lucro real como destaque e uma prévia do painel financeiro (lucro de uma venda no iFood, no PIX e no balcão, com números de exemplo).
- Painel do app com 4 abas (Financeiro, Encomendas e estoque, Atendimento, Motoboys), que funcionam por toque e pelo teclado (setas, Home, End). Na aba Atendimento, você faz o papel da cliente de uma doceria fictícia e fecha uma encomenda com botões de resposta rápida; na aba Motoboys, você faz o papel do motoboy próprio da padaria numa conversa com a IA de entregas (não vale para entregador do iFood).
- "Tudo em um só lugar": as 4 partes em cartões (o Financeiro é o maior), com o Administrativo detalhado nos 6 itens.
- "Faturar não é lucrar": o mesmo bolo no iFood e no balcão, com faturamento e lucro lado a lado (números de exemplo).
- Calculadora grátis do preço mínimo no iFood: custo + custos fixos ÷ (1 − taxas − margem), com as taxas editáveis.
- "Avisos para o dono": exemplos dos 4 avisos que o app vai dar (fechamento do dia, lucro por produto, sinal por PIX, desconto com teto).
- Dúvidas, convite final e formulário da lista de espera. A página não mostra preço nem plano: só a oferta da lista ("usa antes de todo mundo e ganha o primeiro mês grátis").
- Animações de entrada ao rolar, todas desligadas quando o sistema está com "reduzir movimento".

## Acessibilidade e qualidade

- Contraste AA (4,5:1 ou mais) em todos os textos; foco visível; navegação completa pelo teclado; link "Pular para o conteúdo".
- Botões e links com área de toque de pelo menos 44 px e 8 px de espaço entre eles.
- Formulário com erro escrito embaixo de cada campo, máscara de WhatsApp, checagem de DDD, campo-armadilha contra robôs (honeypot) e consentimento da LGPD.
- Sem rolagem lateral a partir de 320 px de largura.
- Honestidade: selo "Em desenvolvimento", etiqueta "Exemplo ilustrativo" em todo número e aviso no rodapé. Sem depoimentos, clientes ou parcerias inventadas.
- Lighthouse no celular: 99–100 em Desempenho e 100 em Acessibilidade, Boas práticas e SEO.
- Meta description, Open Graph (imagem de compartilhamento em `img/og.png`), favicon e `lang="pt-BR"`.

## O que mudou na reformulação "app completo" (dezembro de 2026)

- A página deixou de vender só a atendente de WhatsApp e passou a mostrar o app inteiro, com o Financeiro (lucro real) como promessa principal.
- Saíram os preços e planos (a página só mostra a oferta da lista), o "como funciona" com celular fixo e os cartões da atendente.
- Entraram o painel com abas, a grade "Tudo em um só lugar", o comparativo "Faturar não é lucrar" e a conversa dos motoboys.
- Desempenho: scripts com `defer` e o título do topo sem animação de entrada (aparece já na primeira pintura).

## Tecnologia

Só HTML, CSS e JavaScript puros: sem frameworks, sem bibliotecas e sem `npm install`. O Node.js é usado apenas para os testes e a verificação.

```
index.html            a página
css/style.css         visual (variáveis de design no :root), animações e regras de "reduzir movimento"
fonts/                fonte Fraunces (títulos) e sua licença
img/                  favicon, ícone do iPhone e imagem de compartilhamento
js/config.js          nome do produto, contato, oferta da lista de espera e endereço do formulário
js/preencher.js       preenche a página com o config: nome do produto, oferta, contato e ano
js/scroll.js          entradas ao rolar e barra fixa do celular (IntersectionObserver)
js/painel.js          abas do painel do app (clique, setas, Home e End)
js/cardapio.js        cardápio e regras da doceria fictícia da demo
js/motor.js           motor de encomendas: funções puras (total, sinal, agenda, resumo, conversa)
js/demo.js            interface do chat da demo
js/lista.js           formulário da lista de espera
js/preco-minimo.js    fórmula única do preço mínimo (calculadora e app)
js/calculadora.js     calculadora da landing
js/motor-entregas.js  conversa do agente de motoboys (funções puras) e js/demo-moto.js (interface)
app/                  app em versão de teste (fechamento do dia e lucro por produto)
tests/                testes (node --test)
scripts/check-site.mjs verificação estática da página
```

## App (versão de teste, em `app/`)

Ainda sem link na landing e fora do Google (`noindex`). Roda só no navegador: os arquivos são lidos no aparelho e os dados ficam no `localStorage`.

- `app/fechamento.html`: fechamento do dia. Lê CSV, OFX e XLSX (leitor próprio, sem biblioteca), pergunta as colunas uma vez por tipo de arquivo, conta só o PIX recebido do extrato como venda e mostra o iFood como **estimado** no dia e **conferido** quando chega o relatório do mês. Use "Usar arquivos de exemplo" (arquivos inventados em `app/amostras-ficticias/`). Também reconhece o **relatório de liberações do Mercado Pago** (colunas da documentação oficial): conta só as linhas de venda (`release` + `payment`), usa a data da venda (`TRANSACTION_DATE`) e deixa de fora saldo, saque e devolução. Exemplo inventado: `app/amostras-ficticias/mercadopago-liberacoes.csv`.
- `app/index.html`: lucro real por produto no iFood e no balcão, com avisos de prejuízo e de margem baixa.

## Servidor (versão de teste, em `servidor/`)

Encomenda com sinal por PIX e desconto com teto (fases 4 e 5). Usa só o Node (`node:http` e o SQLite embutido `node:sqlite`, Node 22.5 ou mais novo), sem pacotes. Ainda não está publicado em lugar nenhum: o GitHub Pages só mostra páginas, não roda servidor.

- Sinal: o dono registra a encomenda, o servidor gera o PIX do sinal (por enquanto num **provedor de mentira**), recebe o aviso de pagamento assinado e, se o prazo vencer, avisa o dono. Com o aceite da cliente, deixa pronto um lembrete que abre no WhatsApp da padaria (link wa.me, sem API do WhatsApp).
- Desconto: calcula o maior desconto que respeita a margem, nunca no iFood. A oferta só sai para quem aceitou receber, no máximo 1 vez a cada 30 dias, sempre com "Responda SAIR". O telefone das ofertas não é guardado (só um código embaralhado).

Para testar no computador:

```
node servidor/iniciar.mjs
```

Depois abra http://localhost:8080, crie uma conta e use o botão "Simular pagamento (teste)". O banco fica em `servidor/dados/`, fora do Git.

**PIX de verdade (Asaas, começando pelo sandbox):** toda cobrança passa pela função única `criarCobrancaPix(valor, pedido)` (`servidor/pix/cobranca.mjs`). Quem decide o provedor é a linha `PIX_PROVEDOR` do arquivo `.env`:

1. Copie `.env.exemplo` com o nome `.env` (fica fora do Git).
2. Crie a conta no sandbox do Asaas, gere a chave de API e cadastre uma chave PIX.
3. No `.env`, preencha `PIX_PROVEDOR=asaas`, `ASAAS_API_KEY`, `ASAAS_CHAVE_PIX` e invente um `ASAAS_WEBHOOK_TOKEN`.
4. Rode `node servidor/iniciar.mjs`. Sem alguma chave, ele para e diz qual falta.

Para trocar pelo Mercado Pago depois, basta escrever `servidor/pix/mercadopago.mjs` (as notas estão no arquivo) e mudar `PIX_PROVEDOR`. O adaptador do Asaas foi escrito pela documentação e testado com respostas simuladas; o primeiro teste no sandbox de verdade ainda falta (os pontos a conferir estão marcados com CONFERIR no código).

## Como rodar

1. Baixe ou clone o repositório.
2. Abra o `index.html` no navegador (dois cliques). Não precisa de servidor.

Para conferir (precisa do [Node.js](https://nodejs.org) 20 ou mais novo):

```
node --test tests/
node scripts/check-site.mjs
```

## Lista de espera

O formulário envia para o endereço em `listaEsperaEndpoint` (`js/config.js`). Para ligar o envio, crie um formulário grátis no [Formspree](https://formspree.io), copie o endereço (`https://formspree.io/f/...`) e cole nesse campo. Enquanto o campo estiver vazio, o formulário avisa que as inscrições ainda não abriram.

O contato do rodapé (`contato` no mesmo arquivo) só aparece se for preenchido. Se trocar o nome do produto em `produto`, troque também o `<title>` e as metas `og:` do `index.html`, que não passam por JavaScript; o `check-site.mjs` avisa quando ficam diferentes.

## Próximos passos (fora desta fase)

1. **Validar com 5 a 10 padarias e docerias**: o que mais querem resolver primeiro (a lista de espera já pergunta) e quanto pagariam. O valor ainda não foi definido.
2. **Financeiro primeiro**: o fechamento do dia e o lucro por produto já existem em versão de teste; falta testar com arquivos reais (maquininha, banco e relatório do iFood, com os dados de clientes apagados).
3. **Atendimento e motoboys** depois, só se a lista de espera mostrar interesse.

---

Projeto de portfólio de Nicolas. A doceria da demo é fictícia.
