// Leitor de CSV (planilha em texto, um valor separado do outro por ";" ou ","). Função pura: texto → tabela.
// Entende aspas ("Bolo; grande" é um valor só) e descobre sozinho o separador pela primeira linha.
(function (raiz, fabrica) {
  if (typeof module === "object" && module.exports) module.exports = fabrica();
  else raiz.LerCsv = fabrica();
})(typeof self !== "undefined" ? self : this, function () {
  // Conta quantas vezes um caractere aparece fora das aspas numa linha.
  function contarFora(linha, ch) {
    let dentro = false, n = 0;
    for (const c of linha) {
      if (c === '"') dentro = !dentro;
      else if (c === ch && !dentro) n++;
    }
    return n;
  }

  // Devolve { cabecalho: [...], linhas: [[...], ...] }. Linhas vazias são puladas.
  function lerCsv(texto) {
    const limpo = String(texto).replace(/^﻿/, "").replace(/\r\n?/g, "\n");
    const primeira = limpo.split("\n").find((l) => l.trim() !== "") || "";
    const sep = contarFora(primeira, ";") >= contarFora(primeira, ",") && contarFora(primeira, ";") > 0 ? ";" :
      (contarFora(primeira, "\t") > contarFora(primeira, ",") ? "\t" : ",");

    // Anda caractere por caractere: assim um valor entre aspas pode ter separador e até quebra de linha.
    const linhas = [];
    let linha = [], valor = "", dentro = false;
    for (let i = 0; i < limpo.length; i++) {
      const c = limpo[i];
      if (dentro) {
        if (c === '"' && limpo[i + 1] === '"') { valor += '"'; i++; }
        else if (c === '"') dentro = false;
        else valor += c;
      } else if (c === '"') dentro = true;
      else if (c === sep) { linha.push(valor.trim()); valor = ""; }
      else if (c === "\n") { linha.push(valor.trim()); linhas.push(linha); linha = []; valor = ""; }
      else valor += c;
    }
    linha.push(valor.trim());
    linhas.push(linha);

    const cheias = linhas.filter((l) => l.some((v) => v !== ""));
    return { separador: sep, cabecalho: cheias[0] || [], linhas: cheias.slice(1) };
  }

  return { lerCsv: lerCsv };
});
