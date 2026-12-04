// Fase 4: encomenda com sinal por PIX. Funções que recebem o banco (db) e o provedor, sem nada de HTTP,
// para os testes chamarem direto.
import { linkWame, textoLembreteSinal, normalizarTelefone, dataBr } from "./lembrete.mjs";
import { criarCobrancaPix } from "./pix/cobranca.mjs";

const BASE = 10000;
const HORA = 60 * 60 * 1000;

// Confere os dados da encomenda digitados no painel. Devolve { ok, dados } ou { ok: false, erros: [...] }.
export function validarEncomenda(e) {
  const erros = [];
  const total = Number(e.total), pct = Number(e.sinalPctBp), prazo = Number(e.prazoHoras);
  if (!String(e.descricao || "").trim()) erros.push("descricao");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(e.retirada || ""))) erros.push("retirada");
  if (!Number.isInteger(total) || total <= 0) erros.push("total");
  if (!Number.isInteger(pct) || pct <= 0 || pct > BASE) erros.push("sinalPctBp");
  if (!Number.isInteger(prazo) || prazo < 1 || prazo > 168) erros.push("prazoHoras");
  const telefone = e.telefone ? normalizarTelefone(e.telefone) : null;
  if (e.telefone && !telefone) erros.push("telefone");
  if (e.aceiteAvisos && !telefone) erros.push("telefone");
  if (erros.length) return { ok: false, erros: [...new Set(erros)] };
  return { ok: true, dados: { descricao: String(e.descricao).trim().slice(0, 300), retirada: e.retirada, total, pct, prazo, telefone, aceite: !!e.aceiteAvisos } };
}

// Registra a encomenda e cria a cobrança do sinal no provedor da loja.
export async function criarEncomenda(db, provedor, lojaId, entrada, agora = Date.now()) {
  const v = validarEncomenda(entrada);
  if (!v.ok) return v;
  const d = v.dados;
  const sinal = Math.round(d.total * d.pct / BASE);
  const r = db.prepare(`INSERT INTO encomendas (loja_id, descricao, retirada, total, sinal_pct_bp, sinal, prazo_horas,
      telefone, aceite_avisos_em, aceite_origem, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(lojaId, d.descricao, d.retirada, d.total, d.pct, sinal, d.prazo, d.telefone,
      d.aceite ? agora : null, d.aceite ? "painel: dono marcou que a cliente aceitou" : null, agora);
  const id = Number(r.lastInsertRowid);
  const cobranca = await criarCobrancaPix(sinal, { id, descricao: d.descricao }, provedor);
  db.prepare(`INSERT INTO cobrancas (encomenda_id, provedor, id_provedor, valor, copia_e_cola, qr_imagem, criado_em)
    VALUES (?, ?, ?, ?, ?, ?, ?)`).run(id, cobranca.provedor, cobranca.idProvedor, sinal, cobranca.copiaECola, cobranca.qrImagem || null, agora);
  return { ok: true, encomenda: buscarEncomenda(db, lojaId, id) };
}

export function buscarEncomenda(db, lojaId, id) {
  return db.prepare(`SELECT e.*, c.copia_e_cola, c.qr_imagem, c.id_provedor FROM encomendas e
    LEFT JOIN cobrancas c ON c.encomenda_id = e.id WHERE e.loja_id = ? AND e.id = ?`).get(lojaId, id) || null;
}

export function listarEncomendas(db, lojaId) {
  return db.prepare(`SELECT e.*, c.copia_e_cola FROM encomendas e LEFT JOIN cobrancas c ON c.encomenda_id = e.id
    WHERE e.loja_id = ? ORDER BY e.retirada, e.id`).all(lojaId);
}

// Aviso de pagamento do provedor (webhook). Devolve o código HTTP: 401 assinatura ruim, 200 aceito (mesmo repetido).
export function receberAvisoPix(db, provedor, { cabecalhos, corpo }, agora = Date.now()) {
  const aviso = provedor.lerAviso({ cabecalhos, corpo });
  if (!aviso.ok) return { status: 401 };
  // Idempotência: se já recebemos este aviso, responde 200 e não mexe em nada.
  const novo = db.prepare("INSERT OR IGNORE INTO eventos_pix (provedor, id_evento, recebido_em) VALUES (?, ?, ?)")
    .run(provedor.nome, aviso.idEvento, agora).changes === 1;
  if (!novo) return { status: 200, repetido: true };
  if (aviso.pago) {
    db.prepare(`UPDATE encomendas SET status_sinal = 'pago', pago_em = ? WHERE status_sinal = 'pendente' AND id =
      (SELECT encomenda_id FROM cobrancas WHERE provedor = ? AND id_provedor = ?)`).run(agora, provedor.nome, aviso.idProvedor);
  }
  return { status: 200, repetido: false };
}

// Vigia (roda a cada 15 min): sinal vencido e não pago vira aviso para o dono, uma única vez por encomenda.
export function vigiarSinais(db, agora = Date.now()) {
  const vencidas = db.prepare(`SELECT e.* FROM encomendas e WHERE e.status_sinal = 'pendente'
    AND e.criado_em + e.prazo_horas * ${HORA} <= ?
    AND NOT EXISTS (SELECT 1 FROM avisos a WHERE a.encomenda_id = e.id AND a.tipo = 'sinal-vencido')`).all(agora);
  const inserir = db.prepare("INSERT OR IGNORE INTO avisos (loja_id, encomenda_id, tipo, texto, criado_em) VALUES (?, ?, 'sinal-vencido', ?, ?)");
  vencidas.forEach((e) => inserir.run(e.loja_id, e.id, "Encomenda " + e.id + " (retirada " + dataBr(e.retirada) + "): o sinal não foi pago em " + e.prazo_horas + " h.", agora));
  return vencidas.length;
}

// Avisos da loja para o painel. O lembrete pronto só aparece com aceite da cliente e se ainda não foi aberto.
export function listarAvisos(db, lojaId, nomeLoja) {
  return db.prepare(`SELECT a.*, e.telefone, e.aceite_avisos_em, e.sinal, e.retirada, e.status_sinal,
      (SELECT 1 FROM mensagens m WHERE m.encomenda_id = a.encomenda_id AND m.tipo = 'lembrete-sinal') AS lembrete_aberto
    FROM avisos a LEFT JOIN encomendas e ON e.id = a.encomenda_id WHERE a.loja_id = ? ORDER BY a.criado_em DESC`).all(lojaId)
    .map((a) => {
      const podeLembrar = a.tipo === "sinal-vencido" && a.aceite_avisos_em && !a.lembrete_aberto && a.status_sinal === "pendente";
      return {
        id: a.id, encomendaId: a.encomenda_id, tipo: a.tipo, texto: a.texto, criadoEm: a.criado_em,
        lembrete: podeLembrar ? linkWame(a.telefone, textoLembreteSinal({ loja: nomeLoja, encomenda: { id: a.encomenda_id, retirada: a.retirada, sinal: a.sinal } })) : null,
        lembreteAberto: !!a.lembrete_aberto
      };
    });
}

// O dono tocou no link do lembrete: registra uma vez (a segunda tentativa é recusada).
export function registrarLembreteAberto(db, lojaId, encomendaId, agora = Date.now()) {
  const e = db.prepare("SELECT id, aceite_avisos_em FROM encomendas WHERE loja_id = ? AND id = ?").get(lojaId, encomendaId);
  if (!e) return { status: 404 };
  if (!e.aceite_avisos_em) return { status: 403 };
  const r = db.prepare("INSERT OR IGNORE INTO mensagens (loja_id, encomenda_id, tipo, aberta_em) VALUES (?, ?, 'lembrete-sinal', ?)").run(lojaId, encomendaId, agora);
  return { status: r.changes === 1 ? 200 : 409 };
}
