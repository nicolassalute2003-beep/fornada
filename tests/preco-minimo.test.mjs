// Testes da fórmula do preço mínimo e do teto de desconto (js/preco-minimo.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const P = require("../js/preco-minimo.js");

// Taxa do canal iFood de exemplo: comissão 23% + pagamento online 3,2% = 26,2% (2620 pontos-base).
const IFOOD = 2300 + 320;

test("preço mínimo sem margem cobre custo, custos fixos e taxa", () => {
  const r = P.calcular({ custo: 920, custosFixos: 80, taxaCanal: IFOOD, margem: 0 });
  assert.deepEqual(r, { ok: true, preco: 1356 }); // 10,00 ÷ 0,738 = 13,5501… → R$ 13,56
});

test("preço mínimo com margem de 30%", () => {
  const r = P.calcular({ custo: 920, custosFixos: 80, taxaCanal: IFOOD, margem: 3000 });
  assert.deepEqual(r, { ok: true, preco: 2284 }); // 10,00 ÷ 0,438 = 22,8310… → R$ 22,84
  const d = P.detalhar(r.preco, { custo: 920, custosFixos: 80, taxaCanal: IFOOD });
  assert.ok(d.sobra * 10000 >= r.preco * 3000, "a sobra precisa garantir pelo menos 30%");
});

test("sem custos fixos: exemplo da fase 3 (R$ 9,20 no iFood)", () => {
  assert.equal(P.calcular({ custo: 920, taxaCanal: IFOOD, margem: 0 }).preco, 1247); // 12,466… → R$ 12,47
});

test("taxa + margem de 100% ou mais não tem preço possível", () => {
  assert.deepEqual(P.calcular({ custo: 920, custosFixos: 0, taxaCanal: IFOOD, margem: 7500 }), { ok: false, motivo: "sem-preco" });
});

test("valores inválidos não viram número", () => {
  assert.equal(P.calcular({ custo: NaN, custosFixos: 0, taxaCanal: IFOOD, margem: 0 }).motivo, "invalido");
  assert.equal(P.calcular({ custo: -100, custosFixos: 0, taxaCanal: IFOOD, margem: 0 }).motivo, "invalido");
  assert.ok(Number.isNaN(P.lerReais("")));
  assert.ok(Number.isNaN(P.lerReais("abc")));
  assert.ok(Number.isNaN(P.lerPercentual("120")));
});

test("leitura de campos no formato brasileiro", () => {
  assert.equal(P.lerReais("9,20"), 920);
  assert.equal(P.lerReais("R$ 1,5"), 150);
  assert.equal(P.lerPercentual("3,2"), 320);
  assert.equal(P.lerPercentual("23%"), 2300);
});

test("teto de desconto: bolo de R$ 18,00 no PIX, margem mínima de 35%", () => {
  const sem = P.descontoMaximo(1800, { custo: 900, custosFixos: 0, taxaCanal: 0, margem: 3500 });
  assert.equal(sem.precoMinimo, 1385); // 9,00 ÷ 0,65 = 13,846… → R$ 13,85
  assert.equal(sem.desconto, 415);
  const com = P.descontoMaximo(1800, { custo: 900, custosFixos: 100, taxaCanal: 0, margem: 3500 });
  assert.equal(com.precoMinimo, 1539); // 10,00 ÷ 0,65 = 15,384… → R$ 15,39
  assert.equal(com.desconto, 261);
  assert.equal(com.descontoBp, 1450); // 14,5%
});

test("teto de desconto nunca fica negativo", () => {
  const r = P.descontoMaximo(1000, { custo: 900, custosFixos: 0, taxaCanal: IFOOD, margem: 3000 });
  assert.equal(r.desconto, 0);
});

test("o preço mínimo sempre garante a margem, em muitos casos", () => {
  for (let custo = 50; custo <= 5000; custo += 37) {
    for (const margem of [0, 1000, 2500, 4000]) {
      const r = P.calcular({ custo, custosFixos: 30, taxaCanal: IFOOD, margem });
      const d = P.detalhar(r.preco, { custo, custosFixos: 30, taxaCanal: IFOOD });
      assert.ok(d.sobra * 10000 >= r.preco * margem, `custo ${custo}, margem ${margem}`);
      // e segue a fórmula exata arredondada para cima (no máximo 1 centavo a mais, pelo arredondamento da taxa)
      const exato = Math.ceil(((custo + 30) * 10000) / (10000 - IFOOD - margem) - 1e-9);
      assert.ok(r.preco === exato || r.preco === exato + 1, `custo ${custo}, margem ${margem}: ${r.preco} × ${exato}`);
    }
  }
});

test("formatação em reais e porcentagem", () => {
  assert.equal(P.formatarReais(1539), "R$ 15,39");
  assert.equal(P.formatarReais(123456), "R$ 1.234,56");
  assert.equal(P.formatarPercentual(2620), "26,2%");
});
