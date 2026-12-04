// Inicia o servidor. Configuração só por variáveis de ambiente, lidas do arquivo .env na raiz do projeto
// (que NUNCA vai para o Git; o modelo com os nomes é o .env.exemplo):
//   PORTA                       porta (padrão 8080)
//   FORNADA_BANCO               arquivo do banco SQLite (padrão servidor/dados/fornada.db, fora do Git)
//   PIX_PROVEDOR                falso (padrão), asaas ou mercadopago
//   ASAAS_API_KEY, ASAAS_AMBIENTE, ASAAS_CHAVE_PIX, ASAAS_WEBHOOK_TOKEN   (só com PIX_PROVEDOR=asaas)
//   FORNADA_SEGREDO_WEBHOOK     segredo do provedor falso
//   FORNADA_SEGREDO_TELEFONE    segredo para embaralhar telefones das ofertas
//   FORNADA_PRODUCAO=1          exige os segredos, liga o cookie "Secure" (HTTPS) e desliga a demonstração
// Em teste no computador, sem os segredos, ele cria segredos aleatórios só para aquela execução.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { abrirBanco } from "./banco.mjs";
import { provedorPix } from "./pix/cobranca.mjs";
import { criarServidor } from "./servidor.mjs";
import { vigiarSinais } from "./encomendas.mjs";

const aqui = path.dirname(fileURLToPath(import.meta.url));

// Carrega o .env (se existir) para dentro de process.env. loadEnvFile já vem no Node (20.12 ou mais novo).
const arquivoEnv = path.join(aqui, "..", ".env");
if (fs.existsSync(arquivoEnv)) process.loadEnvFile(arquivoEnv);

const producao = process.env.FORNADA_PRODUCAO === "1";

function segredo(nome) {
  if (process.env[nome]) return process.env[nome];
  if (producao) { console.error("Falta a variável " + nome + "."); process.exit(1); }
  console.warn("Aviso: " + nome + " não definida; usando um segredo aleatório só nesta execução.");
  process.env[nome] = crypto.randomBytes(32).toString("hex");
  return process.env[nome];
}

const caminhoBanco = process.env.FORNADA_BANCO || path.join(aqui, "dados", "fornada.db");
fs.mkdirSync(path.dirname(caminhoBanco), { recursive: true });
const db = abrirBanco(caminhoBanco);

// Provedor de PIX: "falso" no computador. Em produção, o falso é recusado (não cobraria ninguém de verdade).
const nomeProvedor = process.env.PIX_PROVEDOR || "falso";
if (producao && nomeProvedor === "falso") { console.error("Em produção, defina PIX_PROVEDOR com um provedor de PIX real."); process.exit(1); }
if (nomeProvedor === "falso") segredo("FORNADA_SEGREDO_WEBHOOK");
let provedor;
try {
  provedor = provedorPix(process.env);
} catch (erro) {
  console.error("Não deu para ligar o PIX: " + erro.message);
  process.exit(1);
}

const servidor = criarServidor({ db, provedor, segredoTelefone: segredo("FORNADA_SEGREDO_TELEFONE"), seguro: producao, demo: !producao && nomeProvedor === "falso" });

// Vigia dos sinais: a cada 15 minutos (e uma vez ao iniciar).
vigiarSinais(db);
setInterval(() => vigiarSinais(db), 15 * 60 * 1000).unref();

const porta = Number(process.env.PORTA || 8080);
servidor.listen(porta, () => console.log("Fornada (servidor) em http://localhost:" + porta + "  [PIX: " + provedor.nome +
  (provedor.nome === "asaas" ? " " + (process.env.ASAAS_AMBIENTE || "sandbox") : "") + "]"));
