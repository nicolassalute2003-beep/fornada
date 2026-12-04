// Testes do fechamento do dia (app/js/fechamento.js) e do resumo em 3 linhas, com as amostras fictícias.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import { montarXlsx } from "./leitores.test.mjs";

const require = createRequire(import.meta.url);
const F = require("../app/js/fechamento.js");
const R = require("../app/js/resumo.js");
const M = require("../app/js/mapeamento.js");
const { lerCsv } = require("../app/js/ler-csv.js");
const { lerOfx } = require("../app/js/ler-ofx.js");
const { lerXlsx } = require("../app/js/ler-xlsx.js");
const amostra = (nome) => fs.readFileSync(new URL("../app/amostras-ficticias/" + nome, import.meta.url), "utf8");

// Taxas de exemplo: débito 1,99%, crédito 4,98%, PIX na maquininha 0,49%, PIX na chave 0%, iFood 23% + 3,2%.
const taxas = { debitoBp: 199, creditoBp: 498, pixMaquininhaBp: 49, pixChaveBp: 0, ifoodBp: 2620 };

const maquininha = () => { const t = lerCsv(amostra("maquininha.csv")); return M.aplicar(t, M.sugerir(t.cabecalho), "maquininha").lancamentos; };
const banco = () => M.aplicar(lerOfx(amostra("extrato.ofx")), { data: 0, valor: 1, descricao: 2 }, "banco").lancamentos;
const canal = (dia, id) => dia.canais.find((c) => c.id === id);

test("critério 1: maquininha fictícia → bruto, taxa por forma e líquido", () => {
  const dia = F.calcularDia({ maquininha: maquininha() }, taxas);
  assert.deepEqual([canal(dia, "debito").bruto, canal(dia, "debito").taxa], [7000, 140]);         // 0,37 + 0,84 + 0,19
  assert.deepEqual([canal(dia, "credito").bruto, canal(dia, "credito").taxa], [15500, 772]);      // 5,98 + 1,74
  assert.deepEqual([canal(dia, "pix-maquininha").bruto, canal(dia, "pix-maquininha").taxa], [2200, 11]);
  assert.deepEqual([dia.bruto, dia.taxas, dia.liquido], [24700, 923, 23777]);
  console.log("  maquininha fictícia: bruto 247,00 · taxas 9,23 · líquido 237,77");
});

test("critério 2: no extrato, só o PIX recebido conta como venda (repasses ficam fora)", () => {
  const dia = F.calcularDia({ banco: banco() }, taxas);
  assert.equal(dia.canais.length, 1);
  assert.equal(canal(dia, "pix").bruto, 7500);   // 45,00 + 30,00
  assert.deepEqual(dia.foraDaConta, { "repasse-ifood": 38000, "repasse-maquininha": 21000, "transferencia-propria": 50000 });
});

test("se o arquivo traz o líquido, a taxa é a real do arquivo", () => {
  const dia = F.calcularDia({ maquininha: [{ forma: "credito", valor: 10000, liquido: 9500 }] }, taxas);
  assert.deepEqual([canal(dia, "credito").taxa, canal(dia, "credito").origem], [500, "arquivo"]);
});

test("critério 4: iFood lançado à mão é estimado e muda com a comissão", () => {
  const dia = F.calcularDia({ manuais: { ifood: 10000 } }, taxas);
  assert.deepEqual([canal(dia, "ifood").taxa, canal(dia, "ifood").origem, dia.temEstimado], [2620, "estimado", true]);
  const basico = F.calcularDia({ manuais: { ifood: 10000 } }, Object.assign({}, taxas, { ifoodBp: 1520 }));
  assert.equal(canal(basico, "ifood").liquido, 8480);
});

test("depois da conferência do mês, o iFood do dia aparece como conferido, com o estimado ao lado", () => {
  const dia = F.calcularDia({ manuais: { ifood: 10000 } }, Object.assign({}, taxas, { ifoodConferido: { taxaReal: 8250, brutoReal: 30000 } }));
  assert.deepEqual([canal(dia, "ifood").taxa, canal(dia, "ifood").taxaEstimada, canal(dia, "ifood").origem, dia.temEstimado],
    [2750, 2620, "conferido", false]);
  // Mês de um dia só: a taxa conferida do dia é exatamente a do relatório (sem erro de 1 centavo do arredondamento)
  const unico = F.calcularDia({ manuais: { ifood: 42000 } }, Object.assign({}, taxas, { ifoodConferido: { taxaReal: 12000, brutoReal: 42000 } }));
  assert.equal(canal(unico, "ifood").taxa, 12000);
});

test("critério 5: resumo com exatamente 3 linhas, citando bruto, taxas, líquido e o canal que mais cobrou", () => {
  const dia = F.calcularDia({ maquininha: maquininha(), banco: banco(), manuais: { dinheiro: 15000, ifood: 42000 } }, taxas);
  const linhas = R.tresLinhas(dia);
  assert.equal(linhas.length, 3);
  assert.match(linhas[0], /R\$\s892,00/);                     // maquininha 247 + PIX 75 + dinheiro 150 + iFood 420
  assert.match(linhas[1], /iFood \(R\$\s110,04, estimado/);
  assert.match(linhas[1], new RegExp("R\\$\\s" + (dia.taxas / 100).toFixed(2).replace(".", ",")));
  assert.match(linhas[2], new RegExp((dia.liquido / 100).toFixed(2).replace(".", ",")));
  console.log("  resumo:\n    " + linhas.join("\n    "));
});

test("resumo sem nenhuma taxa", () => {
  const linhas = R.tresLinhas(F.calcularDia({ manuais: { dinheiro: 5000 } }, taxas));
  assert.equal(linhas[1], "Nenhuma venda pagou taxa hoje.");
});

test("critério 6: conferência do mês do iFood com um .xlsx fictício", async () => {
  const xlsx = montarXlsx([["Data do pedido", "Valor bruto", "Valor líquido"], ["01/11/2026", 100, 72], ["02/11/2026", 200, 145.5]]);
  const t = await lerXlsx(xlsx);
  const mapa = M.sugerir(t.cabecalho);
  assert.ok(M.completo(mapa, "ifood-mes"));
  const { lancamentos } = M.aplicar(t, mapa, "ifood-mes");
  const c = F.conferirIfoodMes(lancamentos, [{ data: "2026-11-01", bruto: 10000, taxa: 2620 }, { data: "2026-11-02", bruto: 20000, taxa: 5240 }]);
  assert.deepEqual([c.brutoReal, c.repasse, c.taxaReal, c.taxaEstimada, c.diferenca], [30000, 21750, 8250, 7860, 390]);
  assert.equal(c.taxaRealBp, 2750);
});

test("critério 7: o que é guardado não tem nome, telefone, CPF nem endereço", () => {
  const dia = { maquininha: maquininha(), banco: banco() };
  const salvo = JSON.stringify(dia);
  assert.doesNotMatch(salvo, /CLIENTE|EXEMPLO|PIX RECEBIDO|descricao|nome|telefone|cpf|endereco/i);
  dia.maquininha.concat(dia.banco).forEach((l) => assert.ok(Object.keys(l).every((k) => ["data", "valor", "forma", "liquido", "classe"].includes(k))));
});

test("nenhuma taxa escrita no código do fechamento", () => {
  const codigo = fs.readFileSync(new URL("../app/js/fechamento.js", import.meta.url), "utf8").replace(/\/\/.*$/gm, "");
  assert.doesNotMatch(codigo, /\d+([.,]\d+)?\s*%|\b(199|498|49|2620|2300|320)\b|\b(1|4|0)[.,](99|98|49)\b/);
});
