// Testes do motor de encomendas. Rodar com: node --test tests/
const test = require("node:test");
const assert = require("node:assert/strict");
const Motor = require("../js/motor.js");
const CARDAPIO = require("../js/cardapio.js");

// Cenário fixo: hoje é segunda, 07/12/2026. Com 2 dias de antecedência, o primeiro dia possível é quarta, 09/12.
// Sábado 12/12 está lotado (6 bolos). Domingo 13 e segunda 14 a doceria fecha.
const contexto = {
  cardapio: CARDAPIO,
  hoje: "2026-12-07",
  ocupacao: { "2026-12-11": 3, "2026-12-12": 6 }
};

test("total de um pedido com 2 itens (bolo por kg + docinhos por cento)", () => {
  const itens = [
    { tipo: "bolo", sabor: "brigadeiro-morango", kg: 2 }, // 2 × 98 = 196
    { tipo: "docinho", centos: 1 }                         // 1 × 150 = 150
  ];
  assert.equal(Motor.calcularTotal(itens, CARDAPIO), 346);
});

test("total com kg quebrado não erra centavos", () => {
  const itens = [
    { tipo: "bolo", sabor: "doce-de-leite-nozes", kg: 1.5 }, // 1,5 × 118 = 177
    { tipo: "docinho", centos: 2 }                            // 2 × 150 = 300
  ];
  assert.equal(Motor.calcularTotal(itens, CARDAPIO), 477);
});

test("sinal é 50% do total, arredondado para centavos", () => {
  assert.equal(Motor.calcularSinal(346), 173);
  assert.equal(Motor.calcularSinal(196.35), 98.18); // 98,175 -> 98,18
  assert.equal(Motor.calcularSinal(0.05), 0.03);
  assert.equal(Motor.calcularSinal(100, 30), 30);   // percentual configurável
});

test("data lotada é recusada e sugere a próxima data livre", () => {
  const r = Motor.verificarData("2026-12-12", contexto);
  assert.equal(r.ok, false);
  assert.equal(r.motivo, "lotado");
  // domingo 13 e segunda 14 fechados -> terça 15
  assert.equal(r.sugestao, "2026-12-15");
});

test("dia fechado é recusado e sugere a próxima data livre", () => {
  const r = Motor.verificarData("2026-12-13", contexto);
  assert.equal(r.ok, false);
  assert.equal(r.motivo, "fechado");
  assert.equal(r.sugestao, "2026-12-15");
});

test("pedido sem a antecedência mínima é recusado", () => {
  const r = Motor.verificarData("2026-12-08", contexto);
  assert.equal(r.ok, false);
  assert.equal(r.motivo, "antecedencia");
  assert.equal(r.sugestao, "2026-12-09");
});

test("data aberta e com vaga é aceita", () => {
  assert.deepEqual(Motor.verificarData("2026-12-11", contexto), { ok: true, data: "2026-12-11" });
  assert.equal(Motor.vagasNoDia("2026-12-11", contexto), 3);
});

test("resumo em texto tem itens, data, total e sinal", () => {
  const pedido = { sabor: "brigadeiro-morango", kg: 2, centos: 1, data: "2026-12-11", horario: "14h" };
  const resumo = Motor.resumoPedido(pedido, CARDAPIO);
  // \s aceita também o espaço não separável que vem depois de "R$"
  assert.match(resumo, /Bolo de 2 kg – Brigadeiro com morango: R\$\s196,00/);
  assert.match(resumo, /1 cento de brigadeiros: R\$\s150,00/);
  assert.match(resumo, /Retirada: sex, 11\/12 às 14h/);
  assert.match(resumo, /Total: R\$\s346,00/);
  assert.match(resumo, /Sinal \(50%\) por PIX: R\$\s173,00/);
});

test("formatação de dinheiro e datas", () => {
  assert.equal(Motor.formatarReais(1234.5), "R$ 1.234,50");
  assert.equal(Motor.formatarReais(0.3), "R$ 0,30");
  assert.equal(Motor.formatarData("2026-12-12"), "sáb, 12/12");
  assert.equal(Motor.formatarKg(1.5), "1,5 kg");
});

test("conversa da demo chega a um pedido confirmado em no máximo 6 respostas", () => {
  let passo = Motor.iniciarConversa(contexto);
  const respostas = ["brigadeiro-morango", "2", "1", "2026-12-11", "14h", "confirmar"];
  respostas.forEach((resposta) => {
    // Cada resposta tem de ser um dos botões oferecidos naquele momento.
    assert.ok(passo.opcoes.some((o) => o.valor === resposta), "botão '" + resposta + "' deveria existir na etapa " + passo.estado.etapa);
    passo = Motor.proximoPasso(passo.estado, resposta);
  });
  assert.equal(passo.estado.etapa, "confirmado");
  assert.ok(passo.estado.respostas <= 6);
  assert.equal(passo.estado.contexto.ocupacao["2026-12-11"], 4); // ocupou uma vaga
  assert.equal(contexto.ocupacao["2026-12-11"], 3);               // sem mexer no original
  console.log("\nResumo do pedido simulado:\n" + passo.estado.resumo + "\n");
});

test("na conversa, dia lotado oferece a próxima data como primeiro botão", () => {
  let passo = Motor.iniciarConversa(contexto);
  ["ninho-avela", "3", "0"].forEach((r) => { passo = Motor.proximoPasso(passo.estado, r); });
  assert.equal(passo.estado.etapa, "data");
  passo = Motor.proximoPasso(passo.estado, "2026-12-12");
  assert.equal(passo.estado.etapa, "data");
  assert.match(passo.mensagens.join(" "), /produção cheia/);
  assert.equal(passo.opcoes[0].valor, "2026-12-15");
  passo = Motor.proximoPasso(passo.estado, passo.opcoes[0].valor);
  assert.equal(passo.estado.etapa, "horario");
});

test("horário de retirada entra no pedido e o cartão de pedido anotado sai completo", () => {
  let passo = Motor.iniciarConversa(contexto);
  ["coco-chocolate", "3", "2", "2026-12-11"].forEach((r) => { passo = Motor.proximoPasso(passo.estado, r); });
  assert.equal(passo.estado.etapa, "horario");
  assert.deepEqual(passo.opcoes.map((o) => o.valor), ["10h", "14h", "17h"]);
  passo = Motor.proximoPasso(passo.estado, "9h"); // fora das opções
  assert.equal(passo.estado.etapa, "horario");
  passo = Motor.proximoPasso(passo.estado, "17h");
  assert.equal(passo.estado.etapa, "confirmar");
  passo = Motor.proximoPasso(passo.estado, "confirmar");
  const a = passo.estado.anotado;
  // 3 × 96 = 288 + 2 × 150 = 300 -> total 588, sinal 294
  assert.equal(a.bolo, "Bolo de 3 kg – Coco com chocolate");
  assert.equal(a.docinhos, "2 centos de brigadeiros");
  assert.equal(a.retirada, "sex, 11/12 às 17h");
  assert.match(a.total, /R\$\s588,00/);
  assert.match(a.sinal, /R\$\s294,00/);
  assert.match(a.restante, /R\$\s294,00/);
});

test("na conversa, dia fechado é recusado e a próxima data livre é oferecida", () => {
  let passo = Motor.iniciarConversa(contexto);
  ["coco-chocolate", "2", "1"].forEach((r) => { passo = Motor.proximoPasso(passo.estado, r); });
  assert.equal(passo.estado.etapa, "data");
  passo = Motor.proximoPasso(passo.estado, "2026-12-13"); // domingo
  assert.equal(passo.estado.etapa, "data");
  assert.match(passo.mensagens.join(" "), /não abre/);
  assert.equal(passo.opcoes[0].valor, "2026-12-15");
});

test("trocar o sabor no resumo volta ao resumo sem perder o resto do pedido", () => {
  let passo = Motor.iniciarConversa(contexto);
  ["brigadeiro-morango", "2", "1", "2026-12-11", "10h"].forEach((r) => { passo = Motor.proximoPasso(passo.estado, r); });
  assert.equal(passo.estado.etapa, "confirmar");
  assert.ok(passo.opcoes.some((o) => o.valor === "trocar-sabor"));
  passo = Motor.proximoPasso(passo.estado, "trocar-sabor");
  assert.equal(passo.estado.etapa, "sabor");
  passo = Motor.proximoPasso(passo.estado, "ninho-avela");
  assert.equal(passo.estado.etapa, "confirmar");
  assert.equal(passo.estado.pedido.sabor, "ninho-avela");
  assert.equal(passo.estado.pedido.kg, 2);
  assert.equal(passo.estado.pedido.data, "2026-12-11");
  assert.equal(passo.estado.pedido.horario, "10h");
  assert.match(passo.mensagens.join(" "), /Ninho com creme de avelã: R\$\s224,00/);
});

test("pedir para falar com uma pessoa não perde o pedido", () => {
  let passo = Motor.iniciarConversa(contexto);
  passo = Motor.proximoPasso(passo.estado, "coco-chocolate");
  passo = Motor.proximoPasso(passo.estado, "humano");
  assert.equal(passo.estado.etapa, "tamanho");
  assert.equal(passo.estado.pedido.sabor, "coco-chocolate");
  assert.match(passo.mensagens[0], /equipe da doceria/);
});

test("resposta fora das opções repete a pergunta", () => {
  let passo = Motor.iniciarConversa(contexto);
  passo = Motor.proximoPasso(passo.estado, "pizza");
  assert.equal(passo.estado.etapa, "sabor");
  assert.match(passo.mensagens[0], /Não entendi/);
});
