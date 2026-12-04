// Leitor de planilha .xlsx sem biblioteca. Um .xlsx é um arquivo .zip com vários .xml dentro:
// os textos ficam em xl/sharedStrings.xml e as células da primeira aba em xl/worksheets/sheet1.xml.
// O descompactador vem do próprio navegador (DecompressionStream), que também existe no Node.
(function (raiz, fabrica) {
  if (typeof module === "object" && module.exports) module.exports = fabrica();
  else raiz.LerXlsx = fabrica();
})(typeof self !== "undefined" ? self : this, function () {
  // ---------- 1) Abrir o .zip ----------
  // Lê números do arquivo (o zip guarda tudo em "little-endian": o byte menor vem primeiro).
  const u16 = (b, i) => b[i] | (b[i + 1] << 8);
  const u32 = (b, i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;

  // Lista os arquivos do zip pelo "diretório central", que fica no fim do arquivo.
  function listarZip(bytes) {
    let fim = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 66000); i--) {
      if (u32(bytes, i) === 0x06054b50) { fim = i; break; }
    }
    if (fim < 0) throw new Error("nao-e-zip");
    const total = u16(bytes, fim + 10);
    let p = u32(bytes, fim + 16);
    const arquivos = {};
    for (let n = 0; n < total; n++) {
      if (u32(bytes, p) !== 0x02014b50) throw new Error("zip-quebrado");
      const metodo = u16(bytes, p + 10), tamanho = u32(bytes, p + 20);
      const tamNome = u16(bytes, p + 28), tamExtra = u16(bytes, p + 30), tamComent = u16(bytes, p + 32);
      const local = u32(bytes, p + 42);
      const nome = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + tamNome));
      const inicio = local + 30 + u16(bytes, local + 26) + u16(bytes, local + 28);
      arquivos[nome] = { metodo: metodo, dados: bytes.subarray(inicio, inicio + tamanho) };
      p += 46 + tamNome + tamExtra + tamComent;
    }
    return arquivos;
  }

  // Descompacta um arquivo do zip e devolve o texto. Método 0 = guardado sem compactar; 8 = "deflate".
  async function texto(arquivo) {
    if (!arquivo) return "";
    let bytes = arquivo.dados;
    if (arquivo.metodo === 8) {
      const fluxo = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      bytes = new Uint8Array(await new Response(fluxo).arrayBuffer());
    } else if (arquivo.metodo !== 0) {
      throw new Error("compactacao-desconhecida");
    }
    return new TextDecoder().decode(bytes);
  }

  // ---------- 2) Ler o XML da planilha ----------
  const entidades = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&apos;": "'" };
  const decodificar = (t) => t.replace(/&(amp|lt|gt|quot|apos);/g, (e) => entidades[e])
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));

  // Junta todos os pedaços <t> de um texto (um texto com negrito no meio vem em vários pedaços).
  const juntarT = (xml) => decodificar((xml.match(/<t\b[^>]*>[\s\S]*?<\/t>/g) || []).map((t) => t.replace(/<[^>]+>/g, "")).join(""));

  // "C12" → 2 (coluna A = 0, B = 1, C = 2...)
  function coluna(ref) {
    let n = 0;
    for (const c of ref.replace(/\d+/g, "")) n = n * 26 + (c.charCodeAt(0) - 64);
    return n - 1;
  }

  // Devolve { cabecalho, linhas } da primeira aba, no mesmo formato do leitor de CSV.
  async function lerXlsx(entrada) {
    const bytes = entrada instanceof Uint8Array ? entrada : new Uint8Array(entrada);
    const zip = listarZip(bytes);
    const textos = (await texto(zip["xl/sharedStrings.xml"])).match(/<si>[\s\S]*?<\/si>/g) || [];
    const compartilhados = textos.map(juntarT);
    const nomeAba = zip["xl/worksheets/sheet1.xml"] ? "xl/worksheets/sheet1.xml" :
      Object.keys(zip).filter((n) => /^xl\/worksheets\/[^/]+\.xml$/.test(n)).sort()[0];
    if (!nomeAba) throw new Error("sem-aba");
    const aba = await texto(zip[nomeAba]);

    const linhas = [];
    for (const linhaXml of aba.match(/<row\b[\s\S]*?<\/row>/g) || []) {
      const linha = [];
      for (const m of linhaXml.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attrs = m[1], corpo = m[2] || "";
        const ref = (attrs.match(/\br="([A-Z]+\d+)"/) || [])[1];
        const tipo = (attrs.match(/\bt="(\w+)"/) || [])[1];
        const v = decodificar(((corpo.match(/<v>([\s\S]*?)<\/v>/) || [])[1]) || "");
        let valor = v;
        if (tipo === "s") valor = compartilhados[Number(v)] || "";
        else if (tipo === "inlineStr") valor = juntarT(corpo);
        const col = ref ? coluna(ref) : linha.length;
        while (linha.length < col) linha.push("");
        linha[col] = String(valor).trim();
      }
      if (linha.some((v) => v !== "")) linhas.push(linha);
    }
    return { cabecalho: linhas[0] || [], linhas: linhas.slice(1) };
  }

  return { lerXlsx: lerXlsx };
});
