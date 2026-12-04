// Servidor HTTP da Fornada (fases 4 e 5), sem framework: só node:http. Monta as rotas e chama as regras
// (encomendas.mjs, ofertas.mjs, desconto.mjs). Quem inicia de verdade é o iniciar.mjs (lê as variáveis de ambiente).
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { hashSenha, conferirSenha, criarSessao, lerSessao, apagarSessao, cookieSessao } from "./auth.mjs";
import { criarEncomenda, listarEncomendas, buscarEncomenda, receberAvisoPix, listarAvisos, registrarLembreteAberto } from "./encomendas.mjs";
import { calcularDesconto } from "./desconto.mjs";
import { registrarConsentimento, registrarSaida, criarOferta } from "./ofertas.mjs";

const PUBLICO = path.join(path.dirname(fileURLToPath(import.meta.url)), "publico");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8" };
const LIMITE_CORPO = 100 * 1024;

// Cabeçalhos de segurança em toda resposta: só carrega arquivos deste site e não deixa a página abrir dentro de outra.
const SEGURANCA = {
  "Content-Security-Policy": "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; form-action 'self'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer"
};

// opcoes: { db, provedor, segredoTelefone, seguro (HTTPS), demo (libera o botão "simular pagamento"), agora? }
export function criarServidor({ db, provedor, segredoTelefone, seguro = false, demo = false, agora = () => Date.now() }) {
  const tentativas = new Map(); // e-mail → { n, desde }: limita tentativas de login (10 a cada 15 min)

  function responder(res, status, dados, extra = {}) {
    res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...SEGURANCA, ...extra });
    res.end(JSON.stringify(dados));
  }

  // Lê o corpo do pedido (até 100 KB). Devolve o texto.
  function lerCorpo(req) {
    return new Promise((resolver, rejeitar) => {
      let tamanho = 0;
      const partes = [];
      req.on("data", (p) => { tamanho += p.length; if (tamanho > LIMITE_CORPO) { rejeitar(new Error("grande")); req.destroy(); } else partes.push(p); });
      req.on("end", () => resolver(Buffer.concat(partes).toString("utf8")));
      req.on("error", rejeitar);
    });
  }

  // Corpo JSON das rotas da API. Exigir "application/json" impede que outro site envie formulários em nome do dono.
  async function lerJson(req) {
    if (!/^application\/json/.test(req.headers["content-type"] || "")) throw Object.assign(new Error("tipo"), { status: 415 });
    try { return JSON.parse(await lerCorpo(req) || "{}"); } catch { throw Object.assign(new Error("json"), { status: 400 }); }
  }

  function servirArquivo(res, nome) {
    const arquivo = path.join(PUBLICO, nome);
    if (!arquivo.startsWith(PUBLICO + path.sep) || !fs.existsSync(arquivo)) return responder(res, 404, { erro: "não encontrado" });
    res.writeHead(200, { "Content-Type": TIPOS[path.extname(arquivo)] || "application/octet-stream", ...SEGURANCA });
    fs.createReadStream(arquivo).pipe(res);
  }

  const nomeLoja = (lojaId) => (db.prepare("SELECT nome FROM lojas WHERE id = ?").get(lojaId) || {}).nome || "";

  async function rotear(req, res) {
    const url = new URL(req.url, "http://localhost");
    const rota = req.method + " " + url.pathname;
    const agoraMs = agora();

    // ---------- Arquivos do painel ----------
    if (req.method === "GET" && (url.pathname === "/" || /^\/[\w-]+\.(html|js|css)$/.test(url.pathname))) {
      return servirArquivo(res, url.pathname === "/" ? "index.html" : url.pathname.slice(1));
    }

    // ---------- Aviso do provedor de PIX (webhook): sem login, conferido pela assinatura ----------
    if (rota === "POST /webhook/pix/" + provedor.nome) {
      let corpo;
      try { corpo = await lerCorpo(req); } catch { return responder(res, 413, { erro: "grande" }); }
      const r = receberAvisoPix(db, provedor, { cabecalhos: req.headers, corpo }, agoraMs);
      return responder(res, r.status, { ok: r.status === 200 });
    }

    // ---------- Conta e login ----------
    if (rota === "POST /api/conta") {
      const { loja, email, senha } = await lerJson(req);
      if (!String(loja || "").trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(email || "")) || String(senha || "").length < 8) {
        return responder(res, 400, { erro: "Preencha o nome da loja, um e-mail válido e uma senha com 8 ou mais caracteres." });
      }
      if (db.prepare("SELECT 1 FROM usuarios WHERE email = ?").get(String(email).toLowerCase())) return responder(res, 409, { erro: "Este e-mail já tem conta." });
      const lojaId = Number(db.prepare("INSERT INTO lojas (nome, provedor_pix, criado_em) VALUES (?, ?, ?)").run(String(loja).trim().slice(0, 80), provedor.nome, agoraMs).lastInsertRowid);
      const usuarioId = Number(db.prepare("INSERT INTO usuarios (loja_id, email, senha_hash) VALUES (?, ?, ?)").run(lojaId, String(email).toLowerCase(), hashSenha(senha)).lastInsertRowid);
      return responder(res, 201, { ok: true }, { "Set-Cookie": cookieSessao(criarSessao(db, usuarioId, agoraMs), seguro) });
    }
    if (rota === "POST /api/entrar") {
      const { email, senha } = await lerJson(req);
      const chave = String(email || "").toLowerCase();
      const t = tentativas.get(chave);
      if (t && t.n >= 10 && agoraMs - t.desde < 15 * 60 * 1000) return responder(res, 429, { erro: "Muitas tentativas. Espere 15 minutos." });
      const u = db.prepare("SELECT id, senha_hash FROM usuarios WHERE email = ?").get(chave);
      if (!u || !conferirSenha(senha, u.senha_hash)) {
        tentativas.set(chave, t && agoraMs - t.desde < 15 * 60 * 1000 ? { n: t.n + 1, desde: t.desde } : { n: 1, desde: agoraMs });
        return responder(res, 401, { erro: "E-mail ou senha errados." });
      }
      tentativas.delete(chave);
      return responder(res, 200, { ok: true }, { "Set-Cookie": cookieSessao(criarSessao(db, u.id, agoraMs), seguro) });
    }

    // ---------- Daqui para baixo, só com login ----------
    const sessao = lerSessao(db, req.headers.cookie, agoraMs);
    if (url.pathname.startsWith("/api/") && !sessao) return responder(res, 401, { erro: "Entre na sua conta." });
    const lojaId = sessao && sessao.lojaId;

    if (rota === "POST /api/sair") {
      apagarSessao(db, sessao.token);
      return responder(res, 200, { ok: true }, { "Set-Cookie": "sessao=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0" });
    }
    if (rota === "GET /api/eu") return responder(res, 200, { loja: nomeLoja(lojaId), demo });

    // Fase 4: encomendas, avisos e lembrete
    if (rota === "GET /api/encomendas") return responder(res, 200, { encomendas: listarEncomendas(db, lojaId) });
    if (rota === "POST /api/encomendas") {
      const r = await criarEncomenda(db, provedor, lojaId, await lerJson(req), agoraMs);
      return responder(res, r.ok ? 201 : 400, r);
    }
    let m;
    if ((m = rota.match(/^POST \/api\/encomendas\/(\d+)\/lembrete-aberto$/))) {
      const r = registrarLembreteAberto(db, lojaId, Number(m[1]), agoraMs);
      return responder(res, r.status, { ok: r.status === 200 });
    }
    if (rota === "GET /api/avisos") return responder(res, 200, { avisos: listarAvisos(db, lojaId, nomeLoja(lojaId)) });

    // Só na demonstração com o provedor falso: simula o pagamento do sinal (como se a cliente tivesse pago).
    if (demo && provedor.montarAvisoDeTeste && (m = rota.match(/^POST \/api\/demo\/pagar\/(\d+)$/))) {
      const e = buscarEncomenda(db, lojaId, Number(m[1]));
      if (!e) return responder(res, 404, { erro: "não encontrada" });
      const aviso = provedor.montarAvisoDeTeste(e.id_provedor, "demo-" + e.id + "-" + agoraMs);
      return responder(res, receberAvisoPix(db, provedor, aviso, agoraMs).status, { ok: true });
    }

    // Fase 5: desconto com teto, consentimento e ofertas
    if (rota === "POST /api/desconto") return responder(res, 200, calcularDesconto(await lerJson(req)));
    if (rota === "POST /api/consentimentos") {
      const { telefone, origem } = await lerJson(req);
      const r = registrarConsentimento(db, segredoTelefone, lojaId, telefone, origem, agoraMs);
      return responder(res, r.ok ? 200 : 400, r);
    }
    if (rota === "POST /api/consentimentos/sair") {
      const r = registrarSaida(db, segredoTelefone, lojaId, (await lerJson(req)).telefone, agoraMs);
      return responder(res, r.ok ? 200 : 400, r);
    }
    if (rota === "POST /api/ofertas") {
      const r = criarOferta(db, segredoTelefone, lojaId, nomeLoja(lojaId), await lerJson(req), agoraMs);
      return responder(res, r.ok ? 201 : 400, r);
    }

    return responder(res, 404, { erro: "não encontrado" });
  }

  return http.createServer((req, res) => {
    rotear(req, res).catch((erro) => {
      if (!res.headersSent) responder(res, erro.status || 500, { erro: erro.status ? "pedido inválido" : "erro no servidor" });
      if (!erro.status) console.error(erro);
    });
  });
}
