// Login do dono: e-mail + senha. A senha nunca é guardada: guardamos um "hash" (resultado embaralhado de mão única)
// feito com scrypt, que é lento de propósito para dificultar quem tentar adivinhar. A sessão é um código aleatório
// num cookie; no banco fica só o hash dele, então quem ler o banco não consegue entrar como o dono.
import crypto from "node:crypto";

const DURACAO_SESSAO = 30 * 24 * 60 * 60 * 1000; // 30 dias

export function hashSenha(senha) {
  const sal = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(senha), sal, 64);
  return "scrypt$" + sal.toString("base64") + "$" + hash.toString("base64");
}

export function conferirSenha(senha, guardado) {
  const [tipo, sal, hash] = String(guardado).split("$");
  if (tipo !== "scrypt" || !sal || !hash) return false;
  const esperado = Buffer.from(hash, "base64");
  const calculado = crypto.scryptSync(String(senha), Buffer.from(sal, "base64"), esperado.length);
  return crypto.timingSafeEqual(esperado, calculado); // compara sem vazar pelo tempo de resposta
}

const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");

// Cria a sessão e devolve o token (vai no cookie). agora: injetado nos testes.
export function criarSessao(db, usuarioId, agora = Date.now()) {
  const token = crypto.randomBytes(32).toString("base64url");
  db.prepare("INSERT INTO sessoes (token_hash, usuario_id, expira_em) VALUES (?, ?, ?)").run(hashToken(token), usuarioId, agora + DURACAO_SESSAO);
  return token;
}

// Lê o cookie "sessao" e devolve { usuarioId, lojaId } ou null.
export function lerSessao(db, cabecalhoCookie, agora = Date.now()) {
  const m = String(cabecalhoCookie || "").match(/(?:^|;\s*)sessao=([A-Za-z0-9_-]+)/);
  if (!m) return null;
  const linha = db.prepare(`SELECT s.usuario_id AS usuarioId, u.loja_id AS lojaId, s.expira_em AS expira
    FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id WHERE s.token_hash = ?`).get(hashToken(m[1]));
  if (!linha || linha.expira < agora) return null;
  return { usuarioId: linha.usuarioId, lojaId: linha.lojaId, token: m[1] };
}

export function apagarSessao(db, token) {
  db.prepare("DELETE FROM sessoes WHERE token_hash = ?").run(hashToken(token));
}

// Cookie que o JavaScript da página não consegue ler (HttpOnly) e que só vai para este site (SameSite=Strict).
export function cookieSessao(token, seguro) {
  return "sessao=" + token + "; HttpOnly; SameSite=Strict; Path=/; Max-Age=" + DURACAO_SESSAO / 1000 + (seguro ? "; Secure" : "");
}
