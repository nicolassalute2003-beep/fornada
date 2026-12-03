# Fornada — landing page com demo de encomendas

**Site:** https://nicolassalute2003-beep.github.io/fornada/

A Fornada é um SaaS (em construção) para docerias e confeitarias:

1. **Atendente de IA no WhatsApp para encomendas.** Mostra o cardápio, monta o pedido (sabor, peso em kg ou cento, data), confere a capacidade de produção do dia, calcula o total e o sinal de 50% por PIX, manda lembrete e passa a conversa para uma pessoa quando precisa. Inclui um painel de produção do dia.
2. **Fornada Lucro.** Mostra o lucro e a margem de cada venda, cruzando o relatório do iFood, as vendas diretas (PIX, maquininha, dinheiro), as taxas e a ficha técnica.

Este repositório é a **fase 1**: uma landing page estática com uma **demo de encomenda** que funciona no navegador e uma **lista de espera**, para validar o interesse antes de construir o produto.

## O que tem na página

- Hero com o chat da demo: você faz o papel da cliente de uma doceria fictícia e fecha uma encomenda com botões de resposta rápida (sabor, kg, docinhos, data com checagem de vaga e horário de retirada). A conversa termina num cartão de "pedido anotado" com total e sinal no PIX.
- Topo com o lucro real como destaque e uma prévia do painel financeiro (lucro de uma venda no iFood, no PIX e no balcão, com números de exemplo).
- Painel do app com 4 abas (Financeiro, Encomendas e estoque, Atendimento com a demo da conversa, Motoboys), que funcionam por toque e pelo teclado (setas, Home, End).
- "Tudo em um só lugar": as 4 partes em cartões (o Financeiro é o maior), com o Administrativo detalhado nos 6 itens.
- "Faturar não é lucrar": o mesmo bolo no iFood e no balcão, com faturamento e lucro lado a lado (números de exemplo).
- Dúvidas, convite final e formulário da lista de espera. A página não mostra preço nem plano: só a oferta da lista ("usa antes de todo mundo e ganha o primeiro mês grátis").
- Animações de entrada ao rolar, todas desligadas quando o sistema está com "reduzir movimento".

## Acessibilidade e qualidade

- Contraste AA (4,5:1 ou mais) em todos os textos; foco visível; navegação completa pelo teclado; link "Pular para o conteúdo".
- Botões e links com área de toque de pelo menos 44 px e 8 px de espaço entre eles.
- Formulário com erro escrito embaixo de cada campo, máscara de WhatsApp, checagem de DDD, campo-armadilha contra robôs (honeypot) e consentimento da LGPD.
- Sem rolagem lateral a partir de 375 px de largura.
- Meta description, Open Graph (imagem de compartilhamento em `img/og.png`), favicon e `lang="pt-BR"`.

## O que mudou na revisão de design (dezembro de 2026)

- **Bloqueantes:** contraste dos botões e textos, foco visível, pausa da faixa, celular fixo funcionando também no celular, erros por campo no formulário, consentimento LGPD, metas de compartilhamento e favicon.
- **Melhorias:** escala única de espaçamento, tamanhos de fonte, raios e sombras (variáveis CSS); títulos com a fonte Fraunces guardada no próprio projeto (`fonts/`, licença OFL); logo e ícones em SVG; telas do "como funciona" com cara de WhatsApp (horário e tiques de lida); horário nas mensagens da demo; botão de trocar sabor e de recomeçar; nome do produto e contato centralizados no `js/config.js`.
- **Detalhes:** rodapé com ano e aviso de privacidade; no computador, o segundo botão do topo leva a "Como funciona" (a demo já está ao lado); `.gitattributes` para as quebras de linha; limpeza de comentários e código sem uso.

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
tests/motor.test.js   testes do motor
scripts/check-site.mjs verificação estática da página
```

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

1. **Validar com 5 a 10 docerias com loja**: quantas encomendas recebem por semana, quantas dão problema por mês e quanto pagariam. Os preços atuais são hipóteses.
2. **Fase 2 do produto**, só se a lista de espera passar de cerca de 20 interessadas: spec do agente real (WhatsApp + IA, com áudio, passagem para humano, foto de referência, PIX confirmado e limite diário).
3. **Fornada Lucro**: depende de um relatório real exportado do Portal do Parceiro iFood (com os dados de clientes apagados). A escolha entre Python e JavaScript ainda está em aberto.

---

Projeto de portfólio de Nicolas. A doceria da demo é fictícia.
