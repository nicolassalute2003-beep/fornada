// Testes da fase 4 (servidor/): encomenda com sinal por PIX, aviso do provedor, vigia e lembrete wa.me.
// Tudo com banco em memória e provedor falso: nenhum dinheiro, nenhuma conta externa.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { abrirBanco } from "../servidor/banco.mjs";
import { criarProvedorFalso } from "../servidor/pix/falso.mjs";
import { criarEncomenda, receberAvisoPix, vigiarSinais, listarAvisos, registrarLembreteAberto } from "../servidor/encomendas.mjs";
import { linkWame, normalizarTelefone } from "../servidor/lembrete.mjs";
import { hashSenha, conferirSenha } from "../servidor/auth.mjs";

const HORA = 3600 * 1000;
const T0 = Date.UTC(2026, 11, 4, 12, 0);

function preparar() {
  const db = abrirBanco(":memory:");
  db.prepare("INSERT INTO lojas (id, nome, criado_em) VALUES (1, 'Doceria Dona Glacê', 0)").run();
  return { db, provedor: criarProvedorFalso({ segredo: "segredo-de-teste" }) };
}
const encomenda = (extra) => Object.assign({ descricao: "Bolo de chocolate 2 kg", retirada: "2026-12-06", total: 12000, sinalPctBp: 5000, prazoHoras: 24 }, extra);

test("critério 1: sinal de 50% de R$ 120,00 cria cobrança de R$ 60,00 com copia e cola", async () => {
  const { db, provedor } = preparar();
  const r = await criarEncomenda(db, provedor, 1, encomenda(), T0);
  assert.ok(r.ok);
  assert.equal(r.encomenda.sinal, 6000);
  assert.match(r.encomenda.copia_e_cola, /^PIX-DE-TESTE\|.+\|6000$/);
  assert.equal(r.encomenda.status_sinal, "pendente");
});

test("dados inválidos da encomenda são recusados", async () => {
  const { db, provedor } = preparar();
  const r = await criarEncomenda(db, provedor, 1, encomenda({ total: -5, retirada: "amanhã", aceiteAvisos: true }), T0);
  assert.deepEqual(r.erros, ["retirada", "total", "telefone"]);
});

test("critério 2: aviso de pagamento marca 'sinal pago'; o mesmo aviso de novo não muda nada", async () => {
  const { db, provedor } = preparar();
  const { encomenda: e } = await criarEncomenda(db, provedor, 1, encomenda(), T0);
  const aviso = provedor.montarAvisoDeTeste(e.id_provedor, "evt-1");
  assert.deepEqual(receberAvisoPix(db, provedor, aviso, T0 + 1000), { status: 200, repetido: false });
  const pago = db.prepare("SELECT status_sinal, pago_em FROM encomendas WHERE id = ?").get(e.id);
  assert.deepEqual({ ...pago }, { status_sinal: "pago", pago_em: T0 + 1000 });
  assert.deepEqual(receberAvisoPix(db, provedor, aviso, T0 + 9000), { status: 200, repetido: true });
  assert.equal(db.prepare("SELECT pago_em FROM encomendas WHERE id = ?").get(e.id).pago_em, T0 + 1000);
});

test("critério 3: aviso com assinatura inválida é recusado (401) e não muda nada", async () => {
  const { db, provedor } = preparar();
  const { encomenda: e } = await criarEncomenda(db, provedor, 1, encomenda(), T0);
  const aviso = provedor.montarAvisoDeTeste(e.id_provedor, "evt-1");
  assert.equal(receberAvisoPix(db, provedor, { corpo: aviso.corpo, cabecalhos: { "x-assinatura": "0".repeat(64) } }).status, 401);
  assert.equal(receberAvisoPix(db, provedor, { corpo: aviso.corpo.replace("pago", "PAGO"), cabecalhos: aviso.cabecalhos }).status, 401);
  assert.equal(db.prepare("SELECT status_sinal FROM encomendas WHERE id = ?").get(e.id).status_sinal, "pendente");
  assert.equal(db.prepare("SELECT COUNT(*) n FROM eventos_pix").get().n, 0);
});

test("critério 4: prazo vencido sem aceite → só aviso ao dono; com aceite → lembrete uma única vez", async () => {
  const { db, provedor } = preparar();
  const sem = (await criarEncomenda(db, provedor, 1, encomenda(), T0)).encomenda;
  const com = (await criarEncomenda(db, provedor, 1, encomenda({ telefone: "(15) 99999-0000", aceiteAvisos: true }), T0)).encomenda;
  assert.equal(vigiarSinais(db, T0 + 23 * HORA), 0);          // ainda no prazo
  assert.equal(vigiarSinais(db, T0 + 24 * HORA), 2);          // venceu
  assert.equal(vigiarSinais(db, T0 + 25 * HORA), 0);          // não avisa de novo
  const avisos = listarAvisos(db, 1, "Doceria Dona Glacê");
  assert.equal(avisos.find((a) => a.encomendaId === sem.id).lembrete, null);
  const link = avisos.find((a) => a.encomendaId === com.id).lembrete;
  assert.match(link, /^https:\/\/wa\.me\/5515999990000\?text=/);
  assert.equal(registrarLembreteAberto(db, 1, com.id, T0 + 26 * HORA).status, 200);
  assert.equal(registrarLembreteAberto(db, 1, com.id, T0 + 27 * HORA).status, 409);
  assert.equal(registrarLembreteAberto(db, 1, sem.id, T0 + 27 * HORA).status, 403);
  assert.equal(listarAvisos(db, 1, "Doceria Dona Glacê").find((a) => a.encomendaId === com.id).lembrete, null);
});

test("sinal pago antes do prazo não gera aviso", async () => {
  const { db, provedor } = preparar();
  const { encomenda: e } = await criarEncomenda(db, provedor, 1, encomenda(), T0);
  receberAvisoPix(db, provedor, provedor.montarAvisoDeTeste(e.id_provedor, "evt-9"), T0 + HORA);
  assert.equal(vigiarSinais(db, T0 + 48 * HORA), 0);
});

test("critério 5: o link do lembrete é wa.me com o texto codificado (número, sinal e padaria)", () => {
  assert.equal(normalizarTelefone("15 99999-0000"), "5515999990000");
  assert.equal(normalizarTelefone("123"), null);
  const link = linkWame("15999990000", "Oi! Encomenda nº 7: sinal de R$ 60,00 · Doceria Dona Glacê");
  const texto = decodeURIComponent(link.split("?text=")[1]);
  assert.match(texto, /nº 7/);
  assert.match(texto, /R\$ 60,00/);
  assert.match(texto, /Doceria Dona Glacê/);
  // Nenhuma chamada a API de WhatsApp no código do servidor
  const codigo = fs.readdirSync("servidor", { recursive: true }).filter((f) => f.endsWith(".mjs") || f.endsWith(".js"))
    .map((f) => fs.readFileSync(path.join("servidor", f), "utf8")).join("\n");
  assert.doesNotMatch(codigo, /graph\.facebook\.com|z-api|api\.whatsapp|evolution-api|baileys/i);
});

test("critério 7: nenhuma chave, token ou senha escrita no código", () => {
  const arquivos = fs.readdirSync("servidor", { recursive: true }).filter((f) => /\.(m?js|json|html)$/.test(f));
  const suspeitos = /(api[_-]?key|secret|token|senha|password)\s*[:=]\s*["'][A-Za-z0-9_\-]{12,}["']|sk_live_|APP_USR-|\$aact_/i;
  for (const f of arquivos) assert.doesNotMatch(fs.readFileSync(path.join("servidor", f), "utf8"), suspeitos, f);
});

test("senha guardada só como hash scrypt", () => {
  const h = hashSenha("bolo-de-cenoura");
  assert.match(h, /^scrypt\$/);
  assert.doesNotMatch(h, /cenoura/);
  assert.ok(conferirSenha("bolo-de-cenoura", h));
  assert.ok(!conferirSenha("bolo-de-fuba", h));
});
