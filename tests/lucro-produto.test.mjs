// Testes do lucro real por produto (app/js/lucro-produto.js), com os casos da spec docs/spec-fornada-lucro.md.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const L = require("../app/js/lucro-produto.js");

// Plano Entrega de exemplo: comissão 23% + pagamento online 3,2%; balcão no PIX 0%; margem mínima 30%.
const config = { comissaoBp: 2300, onlineBp: 320, taxaBalcaoBp: 0, margemMinBp: 3000 };
const produto = (extra) => Object.assign({ nome: "Torta", precoIfood: 1200, precoBalcao: null, custo: 920, custosFixos: 0 }, extra);

test("critério 1: R$ 12,00 no iFood com custo R$ 9,20 dá prejuízo de R$ 0,34", () => {
  const c = L.analisar(produto(), config).canais.ifood;
  assert.equal(c.recebe, 886);
  assert.equal(c.resultado, -34);
  assert.equal(c.aviso, "prejuizo");
  assert.equal(c.precoSemPrejuizo.preco, 1247);
});

test("critério 1b: com custos fixos de R$ 0,80, o prejuízo vai a R$ 1,14", () => {
  const c = L.analisar(produto({ custosFixos: 80 }), config).canais.ifood;
  assert.equal(c.resultado, -114);
  assert.equal(c.precoSemPrejuizo.preco, 1356);
});

test("critério 2: margem de 25% com mínimo de 30% avisa; com 35% não avisa", () => {
  // Balcão a R$ 10,00, taxa 0%: custo R$ 7,50 → margem 25%; custo R$ 6,50 → 35%.
  const cfg = Object.assign({}, config);
  assert.equal(L.analisar(produto({ precoIfood: null, precoBalcao: 1000, custo: 750 }), cfg).canais.balcao.aviso, "abaixo");
  assert.equal(L.analisar(produto({ precoIfood: null, precoBalcao: 1000, custo: 650 }), cfg).canais.balcao.aviso, "ok");
});

test("critério 3: trocar o plano muda o resultado sem mudar o código", () => {
  const entrega = L.analisar(produto(), config).canais.ifood.resultado;
  const basico = L.analisar(produto(), Object.assign({}, config, { comissaoBp: 1200 })).canais.ifood.resultado;
  assert.ok(basico > entrega);
  assert.equal(basico, 1200 - Math.round(1200 * 1520 / 10000) - 920); // 12% + 3,2%
});

test("critério 4: nenhuma taxa escrita no código do cálculo", () => {
  const codigo = fs.readFileSync(new URL("../app/js/lucro-produto.js", import.meta.url), "utf8").replace(/\/\/.*$/gm, "");
  assert.doesNotMatch(codigo, /\d+([.,]\d+)?\s*%|\b(12|23|26|320|2300|1200|2620)\b|\b3[.,][25]\b/);
});

test("critério 5: lista do pior para o melhor resultado", () => {
  const lista = L.analisarTodos([
    produto({ nome: "Bom", precoIfood: 3000, custo: 900 }),
    produto({ nome: "Prejuízo", precoIfood: 1200, custo: 920 }),
    produto({ nome: "Apertado", precoIfood: 2000, custo: 1100 })
  ], config);
  assert.deepEqual(lista.map((a) => a.produto.nome), ["Prejuízo", "Apertado", "Bom"]);
  assert.deepEqual(lista.map((a) => a.pior.aviso), ["prejuizo", "abaixo", "ok"]);
});

test("o preço com margem garante a margem mínima", () => {
  const c = L.analisar(produto({ custosFixos: 80 }), config).canais.ifood;
  assert.equal(c.precoComMargem.preco, 2284);
});

test("leitura do formulário de produto", () => {
  assert.deepEqual(L.lerProduto({ nome: " Torta ", precoIfood: "12,00", precoBalcao: "", custo: "9,20", custosFixos: "" }),
    { ok: true, produto: { nome: "Torta", precoIfood: 1200, precoBalcao: null, custo: 920, custosFixos: 0 } });
  assert.deepEqual(L.lerProduto({ nome: "", precoIfood: "", precoBalcao: "", custo: "x" }).erros, ["nome", "precoIfood", "precoBalcao", "custo"]);
});
