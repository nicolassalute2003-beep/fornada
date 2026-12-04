// Testes da fase 5 (servidor/): desconto com teto, brinde, consentimento, SAIR e 1 oferta a cada 30 dias.
import { test } from "node:test";
import assert from "node:assert/strict";
import { abrirBanco } from "../servidor/banco.mjs";
import { calcularDesconto, avaliarBrinde } from "../servidor/desconto.mjs";
import { registrarConsentimento, registrarSaida, podeOfertar, criarOferta } from "../servidor/ofertas.mjs";

const DIA = 24 * 3600 * 1000;
const SEGREDO = "segredo-de-teste";
const bolo = { preco: 1800, custo: 900, custosFixos: 0, taxaCanalBp: 0, margemBp: 3500, canal: "pix" };

test("critério 1: R$ 18,00, custo R$ 9,00, PIX 0%, margem 35% → mínimo R$ 13,85 e teto R$ 4,15; pedir 30% trava no teto", () => {
  const d = calcularDesconto(bolo);
  assert.deepEqual([d.precoMinimo, d.teto, Math.round(d.tetoBp / 100)], [1385, 415, 23]);
  const pedido = calcularDesconto({ ...bolo, pedidoBp: 3000 });
  assert.deepEqual([pedido.aplicado, pedido.travado, pedido.precoFinal], [415, true, 1385]);
  const pequeno = calcularDesconto({ ...bolo, pedidoBp: 1000 });
  assert.deepEqual([pequeno.aplicado, pequeno.travado], [180, false]);
});

test("critério 1b: com R$ 1,00 de embalagem → mínimo R$ 15,39 e teto R$ 2,61 (14,5%)", () => {
  const d = calcularDesconto({ ...bolo, custosFixos: 100 });
  assert.deepEqual([d.precoMinimo, d.teto, d.tetoBp], [1539, 261, 1450]);
});

test("critério 2: iFood é recusado", () => {
  assert.deepEqual(calcularDesconto({ ...bolo, canal: "ifood" }), { ok: false, motivo: "ifood", mensagem: "desconto só nos canais da sua padaria" });
});

test("critério 6: brinde mais caro que a folga de margem é recusado", () => {
  // folga = 18,00 − 0 − 9,00 − 1,00 − 6,30 (35%) = 1,70
  assert.deepEqual(avaliarBrinde({ ...bolo, custosFixos: 100, custoBrinde: 170 }), { ok: true, folga: 170 });
  assert.equal(avaliarBrinde({ ...bolo, custosFixos: 100, custoBrinde: 171 }).ok, false);
});

function preparar() {
  const db = abrirBanco(":memory:");
  db.prepare("INSERT INTO lojas (id, nome, criado_em) VALUES (1, 'Doceria Dona Glacê', 0)").run();
  return db;
}
const oferta = (extra) => ({ ...bolo, telefone: "15 99999-0000", produto: "bolo de pote", ...extra });

test("critério 3: sem consentimento de promoção, não há link de oferta", () => {
  const db = preparar();
  assert.deepEqual(criarOferta(db, SEGREDO, 1, "Doceria Dona Glacê", oferta(), 0), { ok: false, motivo: "sem-consentimento" });
});

test("critério 4: toda oferta tem SAIR; depois de marcar SAIR, o próximo link não é gerado", () => {
  const db = preparar();
  registrarConsentimento(db, SEGREDO, 1, "15999990000", "balcão: cliente aceitou no cadastro", 0);
  const r = criarOferta(db, SEGREDO, 1, "Doceria Dona Glacê", oferta(), 0);
  assert.ok(r.ok);
  assert.match(r.texto, /Responda SAIR/);
  assert.match(decodeURIComponent(r.link), /Responda SAIR/);
  registrarSaida(db, SEGREDO, 1, "(15) 99999-0000", DIA);
  assert.deepEqual(podeOfertar(db, SEGREDO, 1, "15999990000", 40 * DIA), { ok: false, motivo: "saiu" });
});

test("critério 5: oferta em 01/12 → recusada em 30/12 (29 dias) e liberada em 31/12 (30 dias), mesmo para outro produto", () => {
  const db = preparar();
  const d1 = Date.UTC(2026, 11, 1, 10);
  registrarConsentimento(db, SEGREDO, 1, "15999990000", "WhatsApp: cliente pediu ofertas", d1 - DIA);
  assert.ok(criarOferta(db, SEGREDO, 1, "Doceria Dona Glacê", oferta(), d1).ok);
  const em30dez = criarOferta(db, SEGREDO, 1, "Doceria Dona Glacê", oferta({ produto: "torta de limão" }), Date.UTC(2026, 11, 30, 10));
  assert.equal(em30dez.motivo, "intervalo");
  assert.equal(em30dez.liberaEm, Date.UTC(2026, 11, 31, 10));
  assert.ok(criarOferta(db, SEGREDO, 1, "Doceria Dona Glacê", oferta({ produto: "torta de limão" }), Date.UTC(2026, 11, 31, 10)).ok);
});

test("o telefone não é guardado no banco, só o hash", () => {
  const db = preparar();
  registrarConsentimento(db, SEGREDO, 1, "15999990000", "balcão", 0);
  criarOferta(db, SEGREDO, 1, "Doceria Dona Glacê", oferta(), 0);
  const tudo = JSON.stringify([db.prepare("SELECT * FROM consentimentos").all(), db.prepare("SELECT * FROM ofertas").all()]);
  assert.doesNotMatch(tudo, /99999|15999990000/);
});

test("oferta no iFood ou sem margem não é criada nem conta para os 30 dias", () => {
  const db = preparar();
  registrarConsentimento(db, SEGREDO, 1, "15999990000", "balcão", 0);
  assert.equal(criarOferta(db, SEGREDO, 1, "Doceria Dona Glacê", oferta({ canal: "ifood" }), 0).motivo, "ifood");
  assert.equal(criarOferta(db, SEGREDO, 1, "Doceria Dona Glacê", oferta({ custo: 1500 }), 0).motivo, "sem-margem");
  assert.ok(criarOferta(db, SEGREDO, 1, "Doceria Dona Glacê", oferta(), 0).ok);
});
