// Testes da conversa de exemplo do agente de IA para motoboys (js/motor-entregas.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const M = require("../js/motor-entregas.js");

// Responde uma sequência e junta todas as mensagens.
function conversar(respostas) {
  let p = M.iniciarConversa({ doceria: "Doceria Teste" });
  const todas = [...p.mensagens];
  for (const r of respostas) {
    const valido = p.opcoes.some((o) => o.valor === r);
    assert.ok(valido, `"${r}" deveria ser uma opção na etapa ${p.estado.etapa}`);
    p = M.proximoPasso(p.estado, r);
    todas.push(...p.mensagens);
  }
  return { final: p, todas };
}

test("caminho completo: aceita, chega, retira e entrega", () => {
  const { final, todas } = conversar(["aceitar", "cheguei", "retirei", "entreguei"]);
  assert.equal(final.estado.etapa, "fim");
  const avisos = todas.filter((m) => m.de === "loja").map((m) => m.texto);
  assert.deepEqual(avisos, [
    "Pedido 127: motoboy aceitou a entrega.",
    "Pedido 127 saiu para entrega às 14:23.",
    "Pedido 127 entregue às 14:37, 14 min depois da retirada."
  ]);
  console.log("Avisos para o dono:\n  " + avisos.join("\n  "));
});

test("a IA passa endereço e observação quando o pedido fica pronto", () => {
  const { todas } = conversar(["aceitar"]);
  const pronto = todas.find((m) => /pronto\. Pode vir buscar/.test(m.texto));
  assert.match(pronto.texto, /Av\. Brasil, 45, ap\. 12/);
  assert.match(pronto.texto, /caixa frágil/);
  assert.equal(M.hora(pronto.minuto), "14:20");
});

test("atraso antes da retirada avisa o dono e empurra o relógio", () => {
  const { todas } = conversar(["aceitar", "atrasar", "10", "cheguei", "retirei"]);
  assert.ok(todas.some((m) => m.de === "loja" && m.texto === "Pedido 127: motoboy vai chegar 10 min atrasado para a retirada."));
  assert.ok(todas.some((m) => m.de === "loja" && /saiu para entrega às 14:33/.test(m.texto)));
});

test("atraso no caminho tem aviso próprio", () => {
  const { todas } = conversar(["aceitar", "cheguei", "retirei", "atrasar", "20"]);
  assert.ok(todas.some((m) => m.texto === "Pedido 127: a entrega vai atrasar 20 min."));
});

test("dúvida de endereço: a IA informa e pode chamar a loja", () => {
  const { final, todas } = conversar(["aceitar", "cheguei", "retirei", "endereco", "chamar-loja"]);
  assert.ok(todas.some((m) => /Referência: portão azul/.test(m.texto)));
  assert.ok(todas.some((m) => m.de === "loja" && /pediu ajuda com o endereço/.test(m.texto)));
  assert.equal(final.estado.etapa, "a-caminho");
});

test("recusa: oferece a outro motoboy e encerra", () => {
  const { final, todas } = conversar(["recusar"]);
  assert.equal(final.estado.etapa, "fim");
  assert.ok(todas.some((m) => m.de === "loja" && /Oferecido ao próximo/.test(m.texto)));
});

test("resposta fora de hora não muda a etapa", () => {
  const p = M.iniciarConversa({ doceria: "X" });
  const q = M.proximoPasso(p.estado, "entreguei");
  assert.equal(q.estado.etapa, "oferta");
  assert.deepEqual(q.opcoes, p.opcoes);
});

test("a IA não tem nome próprio e não fala do entregador do iFood como dela", () => {
  const { todas } = conversar(["aceitar", "cheguei", "retirei", "endereco", "achei", "entreguei"]);
  for (const m of todas) {
    assert.doesNotMatch(m.texto, /(Eu sou a|Me chamo|Meu nome é)/);
    assert.doesNotMatch(m.texto, /iFood/);
  }
});
