# Fornada — landing page com demo de encomendas

**Site:** https://nicolassalute2003-beep.github.io/fornada/

A Fornada é um SaaS (em construção) para docerias e confeitarias:

1. **Atendente de IA no WhatsApp para encomendas.** Mostra o cardápio, monta o pedido (sabor, peso em kg ou cento, data), confere a capacidade de produção do dia, calcula o total e o sinal de 50% por PIX, manda lembrete e passa a conversa para uma pessoa quando precisa. Inclui um painel de produção do dia.
2. **Fornada Lucro.** Mostra o lucro e a margem de cada venda, cruzando o relatório do iFood, as vendas diretas (PIX, maquininha, dinheiro), as taxas e a ficha técnica.

Este repositório é a **fase 1**: uma landing page estática com uma **demo de encomenda** que funciona no navegador e uma **lista de espera**, para validar o interesse antes de construir o produto.

## O que tem na página

- Hero com o chat da demo: você faz o papel da cliente de uma doceria fictícia e fecha uma encomenda com botões de resposta rápida (sabor, kg, docinhos, data com checagem de vaga, foto de referência simulada, total e sinal).
- Faixa de exemplos rolando, antes × depois, os diferenciais da atendente, "como funciona" com celular fixo que troca de tela conforme a rolagem, planos, dúvidas, convite final e formulário da lista de espera.
- Animações de entrada ao rolar, todas desligadas quando o sistema está com "reduzir movimento".

## Tecnologia

Só HTML, CSS e JavaScript puros: sem frameworks, sem bibliotecas e sem `npm install`. O Node.js é usado apenas para os testes e a verificação.

```
index.html            a página
css/style.css         visual, animações e regras de "reduzir movimento"
js/config.js          preços dos planos, vagas de Fundadora e endereço da lista de espera (único lugar com preços)
js/precos.js          monta os cartões de planos a partir do config
js/scroll.js          entradas ao rolar, celular sticky e faixa rolando (IntersectionObserver)
js/cardapio.js        cardápio e regras da doceria fictícia da demo
js/motor.js           motor de encomendas: funções puras (total, sinal, agenda, resumo, conversa)
js/demo.js            interface do chat da demo
js/lista.js           formulário da lista de espera
tests/motor.test.js   testes do motor
scripts/check-site.mjs verificação estática da página
docs/                 spec e pesquisas que embasam o produto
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

O formulário envia para o endereço em `listaEsperaEndpoint` (`js/config.js`). Para ligar o envio, crie um formulário grátis no [Formspree](https://formspree.io), copie o endereço (`https://formspree.io/f/...`) e cole nesse campo. Enquanto o campo estiver vazio, o formulário avisa que o envio ainda não está ligado.

## Próximos passos (fora desta fase)

1. **Validar com 5 a 10 docerias com loja**: quantas encomendas recebem por semana, quantas dão problema por mês e quanto pagariam. Os preços atuais são hipóteses.
2. **Fase 2 do produto**, só se a lista de espera passar de cerca de 20 interessadas: spec do agente real (WhatsApp + IA, com áudio, passagem para humano, foto de referência, PIX confirmado e limite diário).
3. **Fornada Lucro**: depende de um relatório real exportado do Portal do Parceiro iFood (com os dados de clientes apagados). A escolha entre Python e JavaScript ainda está em aberto.

---

Projeto de portfólio de Nicolas. A doceria da demo é fictícia.
