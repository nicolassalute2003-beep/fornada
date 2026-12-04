// Testes da cobrança PIX (servidor/pix/): função única criarCobrancaPix, adaptador do Asaas e troca de provedor.
// O Asaas de verdade não é chamado: um fetch falso registra o pedido e devolve a resposta que a documentação descreve.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { criarProvedorAsaas } from "../servidor/pix/asaas.mjs";
import { escolherProvedor } from "../servidor/pix/provedor.mjs";
import { criarCobrancaPix } from "../servidor/pix/cobranca.mjs";

const CONFIG = { chaveApi: "chave-de-teste-nao-real", ambiente: "sandbox", chavePix: "pix@doceria.exemplo", tokenWebhook: "token-webhook-teste" };

// fetch falso: guarda o último pedido e responde com status e corpo escolhidos.
function fetchFalso(status, corpo) {
  const chamadas = [];
  const f = async (url, opcoes) => { chamadas.push({ url, opcoes, corpo: JSON.parse(opcoes.body) }); return { ok: status < 300, status, json: async () => corpo }; };
  f.chamadas = chamadas;
  return f;
}

test("criarCobrancaPix(6000, pedido) no Asaas sandbox: URL, chave no cabeçalho e valor em reais", async () => {
  const f = fetchFalso(200, { id: "QRCODE_1", payload: "00020126...6304ABCD", encodedImage: "iVBORw0KGgo=" });
  const asaas = criarProvedorAsaas({ ...CONFIG, fetch: f });
  const r = await criarCobrancaPix(6000, { id: 7, descricao: "Bolo" }, asaas);
  assert.deepEqual(r, { provedor: "asaas", idProvedor: "QRCODE_1", copiaECola: "00020126...6304ABCD", qrImagem: "data:image/png;base64,iVBORw0KGgo=" });
  const c = f.chamadas[0];
  assert.equal(c.url, "https://api-sandbox.asaas.com/v3/pix/qrCodes/static");
  assert.equal(c.opcoes.headers.access_token, "chave-de-teste-nao-real");
  assert.deepEqual([c.corpo.addressKey, c.corpo.value, c.corpo.allowsMultiplePayments, c.corpo.externalReference], ["pix@doceria.exemplo", 60, false, "enc7"]);
});

test("produção usa o endereço de produção", async () => {
  const f = fetchFalso(200, { id: "Q", payload: "p" });
  await criarProvedorAsaas({ ...CONFIG, ambiente: "producao", fetch: f }).criarCobranca({ valor: 1999, referencia: "enc1" });
  assert.equal(f.chamadas[0].url, "https://api.asaas.com/v3/pix/qrCodes/static");
  assert.equal(f.chamadas[0].corpo.value, 19.99);
});

test("erro do Asaas vira mensagem clara, sem mostrar a chave", async () => {
  const asaas = criarProvedorAsaas({ ...CONFIG, fetch: fetchFalso(401, { errors: [{ description: "A chave de API informada não pertence a este ambiente" }] }) });
  await assert.rejects(criarCobrancaPix(6000, { id: 1 }, asaas), (e) => /Asaas recusou a cobrança: A chave de API/.test(e.message) && !/chave-de-teste/.test(e.message));
});

test("sem chave no .env, o erro diz o que falta", () => {
  assert.throws(() => criarProvedorAsaas({ ...CONFIG, chaveApi: "" }), /Falta ASAAS_API_KEY/);
  assert.throws(() => criarProvedorAsaas({ ...CONFIG, chavePix: "" }), /Falta ASAAS_CHAVE_PIX/);
  assert.throws(() => criarProvedorAsaas({ ...CONFIG, ambiente: "outro" }), /sandbox ou producao/);
});

test("aviso do Asaas: token certo e PAYMENT_RECEIVED → pago; token errado → recusado", () => {
  const asaas = criarProvedorAsaas(CONFIG);
  const corpo = JSON.stringify({ id: "evt_1", event: "PAYMENT_RECEIVED", payment: { id: "pay_1", pixQrCodeId: "QRCODE_1", value: 60 } });
  assert.deepEqual(asaas.lerAviso({ cabecalhos: { "asaas-access-token": "token-webhook-teste" }, corpo }),
    { ok: true, idEvento: "evt_1", idProvedor: "QRCODE_1", pago: true });
  assert.deepEqual(asaas.lerAviso({ cabecalhos: { "asaas-access-token": "outro" }, corpo }), { ok: false });
  const criado = JSON.stringify({ id: "evt_2", event: "PAYMENT_CREATED", payment: { id: "pay_1", pixQrCodeId: "QRCODE_1" } });
  assert.equal(asaas.lerAviso({ cabecalhos: { "asaas-access-token": "token-webhook-teste" }, corpo: criado }).pago, false);
});

test("trocar de provedor é só mudar PIX_PROVEDOR", () => {
  assert.equal(escolherProvedor("falso", { FORNADA_SEGREDO_WEBHOOK: "s" }).nome, "falso");
  assert.equal(escolherProvedor("asaas", { ASAAS_API_KEY: "k", ASAAS_CHAVE_PIX: "p", ASAAS_WEBHOOK_TOKEN: "t" }).nome, "asaas");
  assert.throws(() => escolherProvedor("mercadopago", {}), /Mercado Pago ainda não implementado/);
  assert.throws(() => escolherProvedor("outro", {}), /PIX_PROVEDOR desconhecido/);
});

test(".env fica fora do Git e o modelo .env.exemplo não tem segredo preenchido", () => {
  const ignorado = execFileSync("git", ["check-ignore", ".env"], { encoding: "utf8" }).trim();
  assert.equal(ignorado, ".env");
  assert.throws(() => execFileSync("git", ["check-ignore", ".env.exemplo"], { stdio: "pipe" })); // o modelo NÃO é ignorado
  const exemplo = fs.readFileSync(".env.exemplo", "utf8");
  for (const nome of ["ASAAS_API_KEY", "ASAAS_CHAVE_PIX", "ASAAS_WEBHOOK_TOKEN", "FORNADA_SEGREDO_TELEFONE"]) {
    assert.match(exemplo, new RegExp("^" + nome + "=$", "m"), nome + " precisa estar vazio no modelo");
  }
});
