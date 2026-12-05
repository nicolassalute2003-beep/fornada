// Testes das encomendas e ofertas que rodam no navegador (app/js/encomendas.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const E = require("../app/js/encomendas.js");

test("CRC16 do PIX: valor de referência do padrão CCITT-FALSE", () => {
  assert.equal(E.crc16("123456789"), "29B1");
});

test("CRC16 do PIX: exemplo do manual do BR Code do Banco Central termina em 1D3D", () => {
  const corpo = "00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-426655440000" +
    "5204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304";
  assert.equal(E.crc16(corpo), "1D3D");
});

test("copia e cola: campos na ordem do padrão, valor com ponto e CRC que confere", () => {
  const pix = E.pixCopiaECola({ tipo: "email", chave: "Doceria@Exemplo.com", nome: "Doceria Dona Glacê", cidade: "São Paulo" }, 6000, "ENC 12");
  assert.ok(pix.startsWith("000201"));
  assert.ok(pix.includes("0014br.gov.bcb.pix0119doceria@exemplo.com"));
  assert.ok(pix.includes("540560.00"));
  assert.ok(pix.includes("5918DOCERIA DONA GLACE"));
  assert.ok(pix.includes("6009SAO PAULO"));
  assert.ok(pix.includes("62090505ENC12"));
  assert.equal(pix.slice(-4), E.crc16(pix.slice(0, -4)));
});

test("copia e cola: recusa chave inválida ou valor zero", () => {
  const r = { tipo: "cpf", chave: "123", nome: "Loja", cidade: "Sorocaba" };
  assert.equal(E.pixCopiaECola(r, 1000, "1"), null);
  assert.equal(E.pixCopiaECola({ ...r, chave: "123.456.789-01" }, 0, "1"), null);
});

test("chaves: cada tipo no formato que o PIX espera", () => {
  assert.equal(E.normalizarChave("cpf", "123.456.789-01"), "12345678901");
  assert.equal(E.normalizarChave("cnpj", "12.345.678/0001-90"), "12345678000190");
  assert.equal(E.normalizarChave("celular", "(15) 99999-8888"), "+5515999998888");
  assert.equal(E.normalizarChave("email", "a@b"), null);
  assert.equal(E.normalizarChave("aleatoria", "123e4567-e12b-12d1-a456-426655440000"), "123e4567-e12b-12d1-a456-426655440000");
});

test("encomenda: sinal de 50% sobre R$ 120,00 é R$ 60,00", () => {
  const r = E.lerEncomenda({ descricao: "100 docinhos", retirada: "2026-12-12", total: "120,00", pct: "50", prazo: "24", telefone: "(15) 99999-8888" });
  assert.equal(r.ok, true);
  assert.equal(r.dados.sinal, 6000);
  assert.equal(r.dados.telefone, "5515999998888");
});

test("encomenda: campos errados voltam marcados", () => {
  const r = E.lerEncomenda({ descricao: "", retirada: "12/12", total: "-5", pct: "150", prazo: "0", telefone: "123" });
  assert.deepEqual(r.erros, ["descricao", "retirada", "total", "pct", "prazo", "telefone"]);
});

test("situação: pendente, vencido depois do prazo, pago e entregue", () => {
  const enc = { criadoEm: 0, prazoHoras: 24 };
  assert.equal(E.situacao(enc, 23 * 3600e3), "pendente");
  assert.equal(E.situacao(enc, 25 * 3600e3), "vencido");
  assert.equal(E.situacao({ ...enc, pagoEm: 1 }, 25 * 3600e3), "pago");
  assert.equal(E.situacao({ ...enc, pagoEm: 1, entregueEm: 2 }, 25 * 3600e3), "entregue");
});

test("desconto: trava no teto, nunca no iFood (mesmos números do servidor)", () => {
  const base = { preco: 1800, custo: 720, custosFixos: 60, margemBp: 3500, canal: "balcao" };
  assert.deepEqual(E.calcularDesconto({ ...base, pedidoBp: 3000 }), { ok: true, teto: 600, precoMinimo: 1200, aplicado: 540, travado: false, precoFinal: 1260 });
  assert.equal(E.calcularDesconto({ ...base, pedidoBp: 8000 }).aplicado, 600);
  assert.equal(E.calcularDesconto({ ...base, canal: "ifood" }).motivo, "ifood");
});

test("ofertas: só com aceite, nunca depois do SAIR e no máximo 1 a cada 30 dias", () => {
  const dia = 24 * 3600e3;
  const tel = "5515988887777";
  assert.equal(E.podeOfertar({}, [], tel, 0).motivo, "sem-consentimento");
  assert.equal(E.podeOfertar({ [tel]: { aceitoEm: 0, saiuEm: 5 } }, [], tel, 10).motivo, "saiu");
  const clientes = { [tel]: { aceitoEm: 0 } };
  assert.equal(E.podeOfertar(clientes, [], "(15) 98888-7777", 0).ok, true);
  const r = E.podeOfertar(clientes, [{ telefone: tel, em: 0 }], tel, 29 * dia);
  assert.equal(r.motivo, "intervalo");
  assert.equal(r.liberaEm, 30 * dia);
  assert.equal(E.podeOfertar(clientes, [{ telefone: tel, em: 0 }], tel, 30 * dia).ok, true);
});

test("mensagem do sinal leva o código PIX e o link do WhatsApp sai com o texto", () => {
  const enc = { numero: 3, cliente: "Ana Souza", descricao: "Bolo 2 kg", retirada: "2026-12-12", total: 24000, sinal: 12000 };
  const t = E.textoPedidoSinal("Doceria Teste", enc, "000201XYZ");
  assert.match(t, /Oi, Ana!/);
  assert.match(t, /R\$ 120,00/);
  assert.ok(t.endsWith("000201XYZ"));
  assert.ok(E.linkWame("15999998888", t).startsWith("https://wa.me/5515999998888?text=Oi%2C%20Ana!"));
});
