// Inicia o servidor. Configuração só por variáveis de ambiente (nunca escrita no código):
//   PORTA                       porta (padrão 8080)
//   FORNADA_BANCO               arquivo do banco SQLite (padrão servidor/dados/fornada.db, fora do Git)
//   FORNADA_SEGREDO_WEBHOOK     segredo combinado com o provedor de PIX
//   FORNADA_SEGREDO_TELEFONE    segredo para embaralhar telefones das ofertas
//   FORNADA_PRODUCAO=1          exige os segredos, liga o cookie "Secure" (HTTPS) e desliga a demonstração
// Em teste no computador, sem os segredos, ele cria segredos aleatórios só para aquela execução.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { abrirBanco } from "./banco.mjs";
import { escolherProvedor } from "./pix/provedor.mjs";
import { criarServidor } from "./servidor.mjs";
import { vigiarSinais } from "./encomendas.mjs";

const aqui = path.dirname(fileURLToPath(import.meta.url));
const producao = process.env.FORNADA_PRODUCAO === "1";

function segredo(nome) {
  if (process.env[nome]) return process.env[nome];
  if (producao) { console.error("Falta a variável " + nome + "."); process.exit(1); }
  console.warn("Aviso: " + nome + " não definida; usando um segredo aleatório só nesta execução.");
  return crypto.randomBytes(32).toString("hex");
}

const caminhoBanco = process.env.FORNADA_BANCO || path.join(aqui, "dados", "fornada.db");
fs.mkdirSync(path.dirname(caminhoBanco), { recursive: true });
const db = abrirBanco(caminhoBanco);
// Provedor de PIX: "falso" no computador. Em produção, o falso é recusado (não cobraria ninguém de verdade).
const nomeProvedor = process.env.FORNADA_PROVEDOR || "falso";
if (producao && nomeProvedor === "falso") { console.error("Em produção, defina FORNADA_PROVEDOR com um provedor de PIX real."); process.exit(1); }
const provedor = escolherProvedor(nomeProvedor, { segredo: segredo("FORNADA_SEGREDO_WEBHOOK") });
const servidor = criarServidor({ db, provedor, segredoTelefone: segredo("FORNADA_SEGREDO_TELEFONE"), seguro: producao, demo: !producao });

// Vigia dos sinais: a cada 15 minutos (e uma vez ao iniciar).
vigiarSinais(db);
setInterval(() => vigiarSinais(db), 15 * 60 * 1000).unref();

const porta = Number(process.env.PORTA || 8080);
servidor.listen(porta, () => console.log("Fornada (servidor) em http://localhost:" + porta + (producao ? "" : "  [modo de teste, PIX falso]")));
