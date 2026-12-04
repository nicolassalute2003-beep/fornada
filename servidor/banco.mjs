// Banco de dados do servidor (SQLite que já vem no Node: node:sqlite). Um arquivo só, ou ":memory:" nos testes.
// Dinheiro em centavos; horários em milissegundos desde 1970 (Date.now()), para comparar com contas simples.
import { DatabaseSync } from "node:sqlite";

const TABELAS = `
  -- Uma loja por conta. provedor_pix: qual adaptador de PIX usar; taxa_pix_bp: taxa do provedor (configurável).
  CREATE TABLE IF NOT EXISTS lojas (
    id INTEGER PRIMARY KEY, nome TEXT NOT NULL, provedor_pix TEXT NOT NULL DEFAULT 'falso',
    taxa_pix_bp INTEGER NOT NULL DEFAULT 0, criado_em INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS usuarios (
    id INTEGER PRIMARY KEY, loja_id INTEGER NOT NULL REFERENCES lojas(id),
    email TEXT NOT NULL UNIQUE, senha_hash TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessoes (
    token_hash TEXT PRIMARY KEY, usuario_id INTEGER NOT NULL REFERENCES usuarios(id), expira_em INTEGER NOT NULL
  );
  -- Encomenda com sinal. O telefone é guardado porque o lembrete precisa dele; o aceite fica com data e origem.
  CREATE TABLE IF NOT EXISTS encomendas (
    id INTEGER PRIMARY KEY, loja_id INTEGER NOT NULL REFERENCES lojas(id),
    descricao TEXT NOT NULL, retirada TEXT NOT NULL, total INTEGER NOT NULL, sinal_pct_bp INTEGER NOT NULL,
    sinal INTEGER NOT NULL, prazo_horas INTEGER NOT NULL, telefone TEXT,
    aceite_avisos_em INTEGER, aceite_origem TEXT,
    status_sinal TEXT NOT NULL DEFAULT 'pendente', pago_em INTEGER, criado_em INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS cobrancas (
    id INTEGER PRIMARY KEY, encomenda_id INTEGER NOT NULL UNIQUE REFERENCES encomendas(id),
    provedor TEXT NOT NULL, id_provedor TEXT NOT NULL, valor INTEGER NOT NULL,
    copia_e_cola TEXT NOT NULL, qr_imagem TEXT, criado_em INTEGER NOT NULL,
    UNIQUE (provedor, id_provedor)
  );
  -- Cada aviso do provedor é guardado pelo id dele: o mesmo aviso duas vezes não marca duas vezes.
  CREATE TABLE IF NOT EXISTS eventos_pix (
    provedor TEXT NOT NULL, id_evento TEXT NOT NULL, recebido_em INTEGER NOT NULL, PRIMARY KEY (provedor, id_evento)
  );
  CREATE TABLE IF NOT EXISTS avisos (
    id INTEGER PRIMARY KEY, loja_id INTEGER NOT NULL, encomenda_id INTEGER, tipo TEXT NOT NULL,
    texto TEXT NOT NULL, criado_em INTEGER NOT NULL, lido_em INTEGER, UNIQUE (encomenda_id, tipo)
  );
  -- Mensagens que o dono abriu no WhatsApp pelo link wa.me (uma por encomenda e tipo).
  CREATE TABLE IF NOT EXISTS mensagens (
    id INTEGER PRIMARY KEY, loja_id INTEGER NOT NULL, encomenda_id INTEGER, tipo TEXT NOT NULL,
    aberta_em INTEGER NOT NULL, UNIQUE (encomenda_id, tipo)
  );
  -- Fase 5: consentimento de promoção e ofertas, pelo telefone "embaralhado" (hash), nunca o número.
  CREATE TABLE IF NOT EXISTS consentimentos (
    loja_id INTEGER NOT NULL, telefone_hash TEXT NOT NULL, aceito_em INTEGER NOT NULL, origem TEXT NOT NULL,
    saiu_em INTEGER, PRIMARY KEY (loja_id, telefone_hash)
  );
  CREATE TABLE IF NOT EXISTS ofertas (
    id INTEGER PRIMARY KEY, loja_id INTEGER NOT NULL, telefone_hash TEXT NOT NULL, produto TEXT NOT NULL,
    preco INTEGER NOT NULL, desconto INTEGER NOT NULL, criado_em INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS ofertas_cliente ON ofertas (loja_id, telefone_hash, criado_em);
`;

// Abre (ou cria) o banco e as tabelas. Devolve o objeto do node:sqlite.
export function abrirBanco(caminho = ":memory:") {
  const db = new DatabaseSync(caminho);
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec(TABELAS);
  return db;
}
