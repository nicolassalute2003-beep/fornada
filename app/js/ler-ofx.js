// Leitor de OFX (o arquivo de extrato que quase todo banco deixa baixar). Função pura: texto → tabela.
// Cada lançamento fica entre <STMTTRN> e </STMTTRN>; dentro, uma etiqueta por informação (<TRNAMT>120.00).
// Devolve no mesmo formato do CSV, para a tela de mapeamento tratar os dois do mesmo jeito.
(function (raiz, fabrica) {
  if (typeof module === "object" && module.exports) module.exports = fabrica();
  else raiz.LerOfx = fabrica();
})(typeof self !== "undefined" ? self : this, function () {
  // Pega o valor de uma etiqueta. Funciona com e sem a etiqueta de fechamento (OFX antigo não fecha).
  function campo(bloco, nome) {
    const m = bloco.match(new RegExp("<" + nome + ">([^<\\r\\n]*)", "i"));
    return m ? m[1].trim() : "";
  }

  function lerOfx(texto) {
    const blocos = String(texto).match(/<STMTTRN>[\s\S]*?(?=<\/STMTTRN>|<STMTTRN>|<\/BANKTRANLIST>)/gi) || [];
    const linhas = blocos.map((b) => [
      campo(b, "DTPOSTED").slice(0, 8),                     // 20261204120000[-3:BRT] → 20261204
      campo(b, "TRNAMT"),
      [campo(b, "TRNTYPE"), campo(b, "NAME"), campo(b, "MEMO")].filter(Boolean).join(" "),
      campo(b, "FITID")
    ]);
    return { cabecalho: ["Data", "Valor", "Descrição", "Identificador"], linhas: linhas };
  }

  // É OFX? Serve para escolher o leitor sem confiar só na extensão do arquivo.
  function pareceOfx(texto) {
    return /OFXHEADER|<OFX>/i.test(String(texto).slice(0, 2000));
  }

  return { lerOfx: lerOfx, pareceOfx: pareceOfx };
});
