// Fase 5: ofertas para clientes. Regras (decisões do Nicolas, 04/12/2026):
// - só para quem aceitou receber promoção (consentimento com data e origem), sempre com "SAIR";
// - no máximo 1 oferta a cada 30 dias por cliente, valendo para qualquer produto;
// - enviada do número da padaria pelo link wa.me (sem API do WhatsApp no MVP).
// O telefone não é guardado: vira um hash HMAC com um segredo do servidor (FORNADA_SEGREDO_TELEFONE).
import crypto from "node:crypto";
import { normalizarTelefone, linkWame, textoOferta } from "./lembrete.mjs";
import { calcularDesconto } from "./desconto.mjs";

export const INTERVALO_DIAS = 30;
const DIA = 24 * 60 * 60 * 1000;

export function hashTelefone(segredo, lojaId, telefone) {
  const numero = normalizarTelefone(telefone);
  if (!numero) return null;
  return crypto.createHmac("sha256", segredo).update(lojaId + ":" + numero).digest("hex");
}

export function registrarConsentimento(db, segredo, lojaId, telefone, origem, agora = Date.now()) {
  const h = hashTelefone(segredo, lojaId, telefone);
  if (!h || !String(origem || "").trim()) return { ok: false };
  db.prepare(`INSERT INTO consentimentos (loja_id, telefone_hash, aceito_em, origem, saiu_em) VALUES (?, ?, ?, ?, NULL)
    ON CONFLICT (loja_id, telefone_hash) DO UPDATE SET aceito_em = excluded.aceito_em, origem = excluded.origem, saiu_em = NULL`)
    .run(lojaId, h, agora, String(origem).trim().slice(0, 200));
  return { ok: true };
}

// A cliente respondeu SAIR no WhatsApp da padaria; o dono marca no painel. Vale na hora.
export function registrarSaida(db, segredo, lojaId, telefone, agora = Date.now()) {
  const h = hashTelefone(segredo, lojaId, telefone);
  if (!h) return { ok: false };
  db.prepare(`INSERT INTO consentimentos (loja_id, telefone_hash, aceito_em, origem, saiu_em) VALUES (?, ?, ?, 'saiu sem aceite', ?)
    ON CONFLICT (loja_id, telefone_hash) DO UPDATE SET saiu_em = excluded.saiu_em`).run(lojaId, h, agora, agora);
  return { ok: true };
}

// Pode mandar oferta para esta cliente agora? Devolve { ok } ou { ok: false, motivo, liberaEm? }.
export function podeOfertar(db, segredo, lojaId, telefone, agora = Date.now()) {
  const h = hashTelefone(segredo, lojaId, telefone);
  if (!h) return { ok: false, motivo: "telefone" };
  const c = db.prepare("SELECT aceito_em, saiu_em FROM consentimentos WHERE loja_id = ? AND telefone_hash = ?").get(lojaId, h);
  if (!c || c.saiu_em) return { ok: false, motivo: c && c.saiu_em ? "saiu" : "sem-consentimento" };
  const ultima = db.prepare("SELECT MAX(criado_em) AS em FROM ofertas WHERE loja_id = ? AND telefone_hash = ?").get(lojaId, h).em;
  if (ultima !== null && agora - ultima < INTERVALO_DIAS * DIA) {
    return { ok: false, motivo: "intervalo", liberaEm: ultima + INTERVALO_DIAS * DIA };
  }
  return { ok: true, hash: h };
}

// Gera a oferta: confere as regras, trava o desconto no teto, registra e devolve o link wa.me.
export function criarOferta(db, segredo, lojaId, nomeLoja, entrada, agora = Date.now()) {
  const pode = podeOfertar(db, segredo, lojaId, entrada.telefone, agora);
  if (!pode.ok) return pode;
  const d = calcularDesconto(entrada);
  if (!d.ok) return d;
  if (d.aplicado <= 0) return { ok: false, motivo: "sem-margem" };
  const produto = String(entrada.produto || "").trim().slice(0, 80);
  if (!produto) return { ok: false, motivo: "produto" };
  db.prepare("INSERT INTO ofertas (loja_id, telefone_hash, produto, preco, desconto, criado_em) VALUES (?, ?, ?, ?, ?, ?)")
    .run(lojaId, pode.hash, produto, entrada.preco, d.aplicado, agora);
  const texto = textoOferta({ loja: nomeLoja, produto, precoNovo: d.precoFinal, precoAntigo: entrada.preco });
  return { ok: true, desconto: d, texto, link: linkWame(entrada.telefone, texto) };
}
