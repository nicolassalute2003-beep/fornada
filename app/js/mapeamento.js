// Mapeamento de colunas: diz em qual coluna do arquivo está a data, o valor, a forma de pagamento...
// Cada maquininha e cada banco escrevem colunas diferentes; o dono mapeia uma vez e o app guarda um "perfil"
// (a lista de nomes de coluna vira a "assinatura" do arquivo). Da próxima vez, o mesmo arquivo abre sem perguntar.
// Privacidade: só as colunas mapeadas são lidas. Nome, telefone, CPF e endereço nunca saem daqui.
(function (raiz, fabrica) {
  if (typeof module === "object" && module.exports) module.exports = fabrica(require("./valores.js"));
  else raiz.Mapeamento = fabrica(raiz.Valores);
})(typeof self !== "undefined" ? self : this, function (V) {
  // Campos que cada origem precisa. "descricao" só é usada para classificar o extrato e depois é descartada.
  const CAMPOS = {
    maquininha: { obrigatorios: ["data", "valor", "forma"], opcionais: ["liquido"] },
    banco: { obrigatorios: ["data", "valor", "descricao"], opcionais: [] },
    "ifood-mes": { obrigatorios: ["data", "valor", "liquido"], opcionais: [] }
  };

  const NOMES = {
    data: "Data", valor: "Valor da venda (bruto)", forma: "Forma de pagamento",
    liquido: "Valor líquido / repasse", descricao: "Descrição / histórico"
  };

  // Palpites pelo nome da coluna (sem acento, minúsculas). A ordem importa: "valor liquido" antes de "valor".
  const PALPITES = [
    ["liquido", /liquid|repasse|a receber|valor recebido/],
    ["data", /^data|^dt\b|data da venda|data do pedido/],
    ["valor", /bruto|^valor( da venda| total| do pedido)?$|^total|valor transa|^valor/],
    ["forma", /forma|modalidade|tipo de (pagamento|transa)|produto|bandeira|meio/],
    ["descricao", /descri|histor|lancamento|memo/]
  ];

  // Sugere um mapa { campo: índice da coluna } a partir do cabeçalho.
  function sugerir(cabecalho) {
    const mapa = {};
    const usadas = new Set();
    for (const [campo, regra] of PALPITES) {
      const i = cabecalho.findIndex((nome, idx) => !usadas.has(idx) && regra.test(V.normalizar(nome)));
      if (i > -1) { mapa[campo] = i; usadas.add(i); }
    }
    return mapa;
  }

  // Assinatura do arquivo: os nomes das colunas, normalizados. Mesmo banco = mesma assinatura.
  function assinatura(cabecalho) {
    return cabecalho.map(V.normalizar).join("|");
  }

  // O mapa tem todos os campos obrigatórios da origem?
  function completo(mapa, origem) {
    return CAMPOS[origem].obrigatorios.every((c) => Number.isInteger(mapa[c]) && mapa[c] >= 0);
  }

  // "Cartão de Débito" → "debito"; "Crédito à vista" / "Parcelado" → "credito"; "Pix" → "pix".
  function normalizarForma(texto) {
    const t = V.normalizar(texto);
    if (/pix/.test(t)) return "pix";
    if (/debito/.test(t)) return "debito";
    if (/credito|parcelad|a vista/.test(t)) return "credito";
    return "outro";
  }

  // Classifica uma entrada do extrato. Só "venda-pix" conta como venda: os repasses já foram
  // contados no arquivo de origem (maquininha ou iFood); contar de novo dobraria a venda.
  function classificar(descricao, valor) {
    if (valor < 0) return "saida";
    const t = V.normalizar(descricao);
    if (/ifood/.test(t)) return "repasse-ifood";
    if (/stone|cielo|\brede\b|getnet|pagseguro|pagbank|mercado ?pago|sumup|infinitepay|\bton\b|antecip|vendas? (com )?cart|liquidacao cart/.test(t)) return "repasse-maquininha";
    if (/mesma titularidade|transf.{0,20}propria|entre contas|resgate|aplicacao/.test(t)) return "transferencia-propria";
    if (/pix/.test(t) && /receb|credito|entrada/.test(t)) return "venda-pix";
    return "outro";
  }

  const NOMES_CLASSE = {
    "venda-pix": "Venda por PIX",
    "repasse-maquininha": "Repasse da maquininha",
    "repasse-ifood": "Repasse do iFood",
    "transferencia-propria": "Transferência entre contas suas",
    saida: "Saída (pagamento)",
    outro: "Outra entrada (não conta como venda)"
  };

  // Aplica o mapa: devolve só os campos que o fechamento usa. Linhas sem data ou valor válidos vão para "ignoradas".
  // "descricoes" (só do extrato) vem numa lista à parte, na mesma ordem: a tela mostra para o dono conferir
  // a classificação, mas ela nunca entra nos lançamentos que são salvos.
  function aplicar(tabela, mapa, origem) {
    const lancamentos = [];
    const descricoes = [];
    let ignoradas = 0;
    tabela.linhas.forEach((linha) => {
      const data = V.lerData(linha[mapa.data]);
      const valor = V.lerValor(linha[mapa.valor]);
      if (!data || Number.isNaN(valor)) { ignoradas++; return; }
      const item = { data: data, valor: valor };
      if (origem === "maquininha") item.forma = normalizarForma(linha[mapa.forma]);
      if (Number.isInteger(mapa.liquido) && mapa.liquido >= 0) {
        const liq = V.lerValor(linha[mapa.liquido]);
        if (!Number.isNaN(liq)) item.liquido = liq;
      }
      if (origem === "banco") {
        item.classe = classificar(linha[mapa.descricao], valor);
        descricoes.push(String(linha[mapa.descricao] || ""));
      }
      lancamentos.push(item);
    });
    return { lancamentos: lancamentos, ignoradas: ignoradas, descricoes: descricoes };
  }

  return {
    CAMPOS: CAMPOS, NOMES: NOMES, NOMES_CLASSE: NOMES_CLASSE,
    sugerir: sugerir, assinatura: assinatura, completo: completo,
    normalizarForma: normalizarForma, classificar: classificar, aplicar: aplicar
  };
});
