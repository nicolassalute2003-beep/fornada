// Testes dos leitores de arquivo do fechamento (CSV, OFX, XLSX) e do mapeamento de colunas.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import zlib from "node:zlib";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const V = require("../app/js/valores.js");
const { lerCsv } = require("../app/js/ler-csv.js");
const { lerOfx, pareceOfx } = require("../app/js/ler-ofx.js");
const { lerXlsx } = require("../app/js/ler-xlsx.js");
const M = require("../app/js/mapeamento.js");
const amostra = (nome) => fs.readFileSync(new URL("../app/amostras-ficticias/" + nome, import.meta.url), "utf8");

// Monta um .xlsx mínimo (zip com os .xml da planilha). compactar=true usa "deflate", como o Excel.
export function montarXlsx(linhas, compactar = true) {
  const strings = [];
  const idx = (s) => { let i = strings.indexOf(s); if (i < 0) { i = strings.length; strings.push(s); } return i; };
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const col = (n) => String.fromCharCode(65 + n);
  const rows = linhas.map((l, r) => `<row r="${r + 1}">` + l.map((v, c) =>
    typeof v === "number" ? `<c r="${col(c)}${r + 1}"><v>${v}</v></c>` : `<c r="${col(c)}${r + 1}" t="s"><v>${idx(v)}</v></c>`).join("") + "</row>").join("");
  const arquivos = {
    "[Content_Types].xml": '<?xml version="1.0"?><Types/>',
    "xl/workbook.xml": '<?xml version="1.0"?><workbook/>',
    "xl/sharedStrings.xml": `<?xml version="1.0"?><sst>${strings.map((s) => `<si><t>${esc(s)}</t></si>`).join("")}</sst>`,
    "xl/worksheets/sheet1.xml": `<?xml version="1.0"?><worksheet><sheetData>${rows}</sheetData></worksheet>`
  };
  const locais = [], centrais = [];
  let offset = 0;
  for (const [nome, conteudo] of Object.entries(arquivos)) {
    const cru = Buffer.from(conteudo, "utf8");
    const dados = compactar ? zlib.deflateRawSync(cru) : cru;
    const crc = zlib.crc32(cru);
    const n = Buffer.from(nome);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(compactar ? 8 : 0, 8);
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(dados.length, 18); local.writeUInt32LE(cru.length, 22); local.writeUInt16LE(n.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(compactar ? 8 : 0, 10);
    central.writeUInt32LE(crc, 16); central.writeUInt32LE(dados.length, 20); central.writeUInt32LE(cru.length, 24);
    central.writeUInt16LE(n.length, 28); central.writeUInt32LE(offset, 42);
    locais.push(local, n, dados); centrais.push(central, n);
    offset += 30 + n.length + dados.length;
  }
  const dir = Buffer.concat(centrais);
  const fim = Buffer.alloc(22);
  fim.writeUInt32LE(0x06054b50, 0); fim.writeUInt16LE(Object.keys(arquivos).length, 8); fim.writeUInt16LE(Object.keys(arquivos).length, 10);
  fim.writeUInt32LE(dir.length, 12); fim.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...locais, dir, fim]));
}

test("valores: formatos de dinheiro dos arquivos", () => {
  assert.equal(V.lerValor("1.240,00"), 124000);
  assert.equal(V.lerValor("1,240.50"), 124050);
  assert.equal(V.lerValor("R$ 18,50"), 1850);
  assert.equal(V.lerValor("-150.00"), -15000);
  assert.equal(V.lerValor("(12,50)"), -1250);
  assert.equal(V.lerValor("12,50-"), -1250);
  assert.equal(V.lerValor("380"), 38000);
  assert.ok(Number.isNaN(V.lerValor("abc")));
  assert.ok(Number.isNaN(V.lerValor("")));
});

test("valores: formatos de data dos arquivos", () => {
  assert.equal(V.lerData("04/12/2026"), "2026-12-04");
  assert.equal(V.lerData("4/12/2026 14:32"), "2026-12-04");
  assert.equal(V.lerData("2026-12-04T10:00"), "2026-12-04");
  assert.equal(V.lerData("20261204"), "2026-12-04");
  assert.equal(V.lerData("46360"), "2026-12-04");      // número de série da planilha
  assert.equal(V.lerData("31/02/2026"), null);
  assert.equal(V.lerData("ontem"), null);
});

test("CSV: separador ; com aspas, e separador , ", () => {
  const t = lerCsv('﻿Data;Produto;Valor\r\n04/12/2026;"Bolo; grande";"1.240,00"\r\n\r\n');
  assert.equal(t.separador, ";");
  assert.deepEqual(t.cabecalho, ["Data", "Produto", "Valor"]);
  assert.deepEqual(t.linhas, [["04/12/2026", "Bolo; grande", "1.240,00"]]);
  const v = lerCsv('date,amount\n2026-12-04,"1,240.50"\n');
  assert.equal(v.separador, ",");
  assert.deepEqual(v.linhas[0], ["2026-12-04", "1,240.50"]);
});

test("OFX: lê os 6 lançamentos do extrato fictício", () => {
  const texto = amostra("extrato.ofx");
  assert.ok(pareceOfx(texto));
  const t = lerOfx(texto);
  assert.equal(t.linhas.length, 6);
  assert.deepEqual(t.linhas[0].slice(0, 2), ["20261204", "45.00"]);
  assert.match(t.linhas[1][2], /REPASSE IFOOD/);
});

test("XLSX: lê planilha compactada e sem compactar", async () => {
  const linhas = [["Data do pedido", "Valor bruto", "Valor líquido"], ["01/11/2026", 100.5, 74.17], [46327, 49.5, 36.53]];
  for (const compactar of [true, false]) {
    const t = await lerXlsx(montarXlsx(linhas, compactar));
    assert.deepEqual(t.cabecalho, ["Data do pedido", "Valor bruto", "Valor líquido"]);
    assert.deepEqual(t.linhas, [["01/11/2026", "100.5", "74.17"], ["46327", "49.5", "36.53"]]);
  }
  await assert.rejects(lerXlsx(new Uint8Array([1, 2, 3])));
});

test("mapeamento: sugere as colunas da maquininha fictícia e não lê o nome no cartão", () => {
  const t = lerCsv(amostra("maquininha.csv"));
  const mapa = M.sugerir(t.cabecalho);
  assert.deepEqual(mapa, { data: 0, valor: 4, forma: 2 });
  assert.ok(M.completo(mapa, "maquininha"));
  const { lancamentos } = M.aplicar(t, mapa, "maquininha");
  assert.equal(lancamentos.length, 6);
  assert.deepEqual(lancamentos[0], { data: "2026-12-04", valor: 1850, forma: "debito" });
  assert.doesNotMatch(JSON.stringify(lancamentos), /CLIENTE|EXEMPLO/);
});

test("critério 3: colunas desconhecidas não ficam completas; a assinatura reconhece o mesmo arquivo", () => {
  const t = lerCsv("Quando;Quanto;Como\n04/12/2026;10,00;Débito\n");
  assert.equal(M.completo(M.sugerir(t.cabecalho), "maquininha"), false);
  assert.equal(M.assinatura(t.cabecalho), M.assinatura(["quando", "QUANTO ", "como"]));
});

test("classificação do extrato: só PIX recebido conta como venda", () => {
  assert.equal(M.classificar("PIX RECEBIDO - FULANO", 4500), "venda-pix");
  assert.equal(M.classificar("REPASSE IFOOD", 38000), "repasse-ifood");
  assert.equal(M.classificar("STONE VENDAS CARTAO", 21000), "repasse-maquininha");
  assert.equal(M.classificar("TRANSF MESMA TITULARIDADE", 50000), "transferencia-propria");
  assert.equal(M.classificar("PAGAMENTO BOLETO", -15000), "saida");
  assert.equal(M.classificar("DEPOSITO", 1000), "outro");
  assert.equal(M.normalizarForma("Crédito parcelado 3x"), "credito");
});

test("relatório de liberações do Mercado Pago (fictício): só release/payment conta, com data da venda e tipo de pagamento", () => {
  const tab = lerCsv(amostra("mercadopago-liberacoes.csv"));
  const mapa = M.sugerir(tab.cabecalho);
  assert.equal(tab.cabecalho[mapa.data], "TRANSACTION_DATE"); // data da venda, não a da liberação (DATE)
  assert.equal(tab.cabecalho[mapa.valor], "GROSS_AMOUNT");
  assert.equal(tab.cabecalho[mapa.liquido], "NET_CREDIT_AMOUNT");
  assert.equal(tab.cabecalho[mapa.forma], "PAYMENT_METHOD_TYPE");
  assert.ok(M.completo(mapa, "maquininha"));
  const res = M.aplicar(tab, mapa, "maquininha");
  assert.equal(res.naoVendas, 3); // saldo inicial, devolução e saque
  assert.deepEqual(res.lancamentos.map((l) => [l.forma, l.valor, l.liquido]),
    [["debito", 2400, 2348], ["pix", 1500, 1493], ["credito", 8950, 8505]]);
});

test("o filtro do Mercado Pago não atinge outras maquininhas nem o extrato", () => {
  const res = M.aplicar(lerCsv(amostra("maquininha.csv")), M.sugerir(lerCsv(amostra("maquininha.csv")).cabecalho), "maquininha");
  assert.equal(res.naoVendas, 0);
  assert.ok(res.lancamentos.length > 0);
});
