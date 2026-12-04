// Lê valores e datas do jeito que aparecem nos arquivos de maquininha, banco e iFood.
// Cada arquivo escreve de um jeito ("1.240,00", "1240.00", "-12,50", "04/12/2026", "20261204"...);
// aqui tudo vira centavos (inteiro) e data "AAAA-MM-DD".
(function (raiz, fabrica) {
  if (typeof module === "object" && module.exports) module.exports = fabrica();
  else raiz.Valores = fabrica();
})(typeof self !== "undefined" ? self : this, function () {
  // Texto de dinheiro → centavos. Devolve NaN se não for um número.
  // Regra do separador: se tem ponto e vírgula, o último dos dois é o decimal; só vírgula = decimal;
  // só ponto = decimal (é como a planilha .xlsx guarda os números).
  function lerValor(texto) {
    let t = String(texto === undefined || texto === null ? "" : texto).replace(/R\$|\s| /g, "");
    let negativo = false;
    if (/^\(.*\)$/.test(t)) { negativo = true; t = t.slice(1, -1); }   // (12,50) = negativo
    if (/-$/.test(t)) { negativo = true; t = t.slice(0, -1); }          // 12,50- = negativo
    if (/^[-−]/.test(t)) { negativo = !negativo; t = t.slice(1); }
    if (t.indexOf(",") > -1 && t.indexOf(".") > -1) {
      t = t.lastIndexOf(",") > t.lastIndexOf(".") ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
    } else if (t.indexOf(",") > -1) {
      t = t.replace(",", ".");
    }
    if (!/^\d+(\.\d+)?$/.test(t)) return NaN;
    const centavos = Math.round(Number(t) * 100);
    return negativo ? -centavos : centavos;
  }

  // Data em vários formatos → "AAAA-MM-DD", ou null se não der para ler.
  function lerData(texto) {
    const t = String(texto === undefined || texto === null ? "" : texto).trim();
    let m;
    if ((m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/))) return montar(m[3], m[2], m[1]);
    if ((m = t.match(/^(\d{4})-(\d{2})-(\d{2})/))) return montar(m[1], m[2], m[3]);
    if ((m = t.match(/^(\d{4})(\d{2})(\d{2})/)) && t.length >= 8 && !/^\d{5}(\.\d+)?$/.test(t)) return montar(m[1], m[2], m[3]);
    // Planilha .xlsx guarda data como número de dias desde 30/12/1899 (ex.: 46360 = 04/12/2026).
    if (/^\d{5}(\.\d+)?$/.test(t)) {
      const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(t)) * 86400000);
      return d.toISOString().slice(0, 10);
    }
    return null;
  }

  function montar(ano, mes, dia) {
    const a = Number(ano), me = Number(mes), d = Number(dia);
    const data = new Date(Date.UTC(a, me - 1, d));
    if (data.getUTCFullYear() !== a || data.getUTCMonth() !== me - 1 || data.getUTCDate() !== d) return null;
    return a + "-" + String(me).padStart(2, "0") + "-" + String(d).padStart(2, "0");
  }

  // Texto sem acento e em minúsculas, para comparar nomes de coluna e descrições.
  function normalizar(texto) {
    return String(texto || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
  }

  return { lerValor: lerValor, lerData: lerData, normalizar: normalizar };
});
