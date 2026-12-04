// Teste do servidor HTTP de ponta a ponta (porta aleatória, banco em memória, PIX falso).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { abrirBanco } from "../servidor/banco.mjs";
import { criarProvedorFalso } from "../servidor/pix/falso.mjs";
import { criarServidor } from "../servidor/servidor.mjs";

let servidor, base, provedor, db;
before(async () => {
  db = abrirBanco(":memory:");
  provedor = criarProvedorFalso({ segredo: "segredo-http" });
  servidor = criarServidor({ db, provedor, segredoTelefone: "tel", demo: true });
  await new Promise((r) => servidor.listen(0, r));
  base = "http://localhost:" + servidor.address().port;
});
after(() => servidor.close());

const json = (metodo, caminho, corpo, cookie) => fetch(base + caminho, {
  method: metodo, headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) },
  body: corpo === undefined ? undefined : JSON.stringify(corpo)
});

test("fluxo: criar conta, encomenda, pagamento pelo webhook e avisos", async () => {
  const conta = await json("POST", "/api/conta", { loja: "Doceria Dona Glacê", email: "dono@exemplo.com", senha: "senha-forte-1" });
  assert.equal(conta.status, 201);
  const cookie = conta.headers.get("set-cookie").split(";")[0];
  assert.match(conta.headers.get("set-cookie"), /HttpOnly; SameSite=Strict/);

  assert.equal((await (await json("GET", "/api/eu", undefined, cookie)).json()).loja, "Doceria Dona Glacê");
  const criada = await json("POST", "/api/encomendas", { descricao: "Bolo", retirada: "2026-12-06", total: 12000, sinalPctBp: 5000, prazoHoras: 24 }, cookie);
  assert.equal(criada.status, 201);
  const enc = (await criada.json()).encomenda;
  assert.equal(enc.sinal, 6000);

  const aviso = provedor.montarAvisoDeTeste(enc.id_provedor, "evt-http-1");
  const webhook = await fetch(base + "/webhook/pix/falso", { method: "POST", headers: aviso.cabecalhos, body: aviso.corpo });
  assert.equal(webhook.status, 200);
  const falso = await fetch(base + "/webhook/pix/falso", { method: "POST", headers: { "x-assinatura": "abc" }, body: aviso.corpo });
  assert.equal(falso.status, 401);
  const lista = await (await json("GET", "/api/encomendas", undefined, cookie)).json();
  assert.equal(lista.encomendas[0].status_sinal, "pago");
});

test("sem login a API responde 401; sem JSON responde 415; e-mail repetido 409", async () => {
  assert.equal((await json("GET", "/api/encomendas")).status, 401);
  const form = await fetch(base + "/api/conta", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "loja=x" });
  assert.equal(form.status, 415);
  await json("POST", "/api/conta", { loja: "Loja B", email: "b@exemplo.com", senha: "senha-forte-1" });
  assert.equal((await json("POST", "/api/conta", { loja: "Loja B", email: "b@exemplo.com", senha: "senha-forte-1" })).status, 409);
});

test("uma loja não vê as encomendas da outra", async () => {
  const a = (await json("POST", "/api/conta", { loja: "Loja A", email: "a@exemplo.com", senha: "senha-forte-1" })).headers.get("set-cookie").split(";")[0];
  const c = (await json("POST", "/api/conta", { loja: "Loja C", email: "c@exemplo.com", senha: "senha-forte-1" })).headers.get("set-cookie").split(";")[0];
  await json("POST", "/api/encomendas", { descricao: "Torta da A", retirada: "2026-12-06", total: 5000, sinalPctBp: 5000, prazoHoras: 24 }, a);
  const daC = await (await json("GET", "/api/encomendas", undefined, c)).json();
  assert.equal(daC.encomendas.length, 0);
});

test("login: senha errada 401 e bloqueio depois de 10 tentativas", async () => {
  await json("POST", "/api/conta", { loja: "Loja D", email: "d@exemplo.com", senha: "senha-forte-1" });
  assert.equal((await json("POST", "/api/entrar", { email: "d@exemplo.com", senha: "senha-forte-1" })).status, 200);
  for (let i = 0; i < 10; i++) assert.equal((await json("POST", "/api/entrar", { email: "d@exemplo.com", senha: "errada" })).status, 401);
  assert.equal((await json("POST", "/api/entrar", { email: "d@exemplo.com", senha: "senha-forte-1" })).status, 429);
});

test("painel e cabeçalhos de segurança", async () => {
  const r = await fetch(base + "/");
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-security-policy"), /default-src 'self'/);
  assert.equal((await fetch(base + "/../banco.mjs")).status, 404);
});
