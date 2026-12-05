// Verificação estática da landing. Rodar na pasta do projeto: node scripts/check-site.mjs
// Imprime OK ou FALHOU para cada regra e termina com erro (código 1) se alguma falhar.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ler = (arquivo) => fs.readFileSync(path.join(raiz, arquivo), "utf8");

const html = ler("index.html");
const css = ler("css/style.css");
const pastaJs = path.join(raiz, "js");
const arquivosJs = fs.readdirSync(pastaJs).filter((a) => a.endsWith(".js"));

let falhas = 0;
function conferir(passou, descricao, detalhe) {
  console.log((passou ? "OK      " : "FALHOU  ") + descricao + (detalhe ? "  (" + detalhe + ")" : ""));
  if (!passou) falhas++;
}

// Todas as classes usadas no HTML, uma por item (ex.: class="tela ativa" conta "tela" e "ativa").
const classes = [...html.matchAll(/class="([^"]*)"/g)].flatMap((m) => m[1].split(/\s+/));
const contar = (nome) => classes.filter((c) => c === nome).length;

// 1) As seções obrigatórias
for (const id of ["hero", "dor", "painel", "tudo", "diferencial", "calculadora", "avisos", "faq", "cta-final", "lista-espera"]) {
  conferir(new RegExp('id="' + id + '"').test(html), 'seção id="' + id + '"');
}

// 2) Painel com 4 abas acessíveis, nesta ordem, com o Financeiro aberto por padrão
const abas = [...html.matchAll(/<button[^>]*role="tab"[^>]*>[\s\S]*?<\/button>/g)].map((m) => m[0]);
const nomesAbas = abas.map((a) => a.replace(/<svg[\s\S]*?<\/svg>/, "").replace(/<[^>]+>/g, "").trim());
conferir(nomesAbas.join(" | ") === "Financeiro | Encomendas e estoque | Atendimento | Motoboys",
  "4 abas na ordem do briefing", nomesAbas.join(" | "));
conferir(/role="tablist"/.test(html) && abas.length > 0 && /aria-selected="true"/.test(abas[0]) &&
  abas.slice(1).every((a) => /aria-selected="false"/.test(a) && /tabindex="-1"/.test(a)),
  "tablist com o Financeiro escolhido e as outras abas fora do Tab");
const paineisOk = abas.every((a) => {
  const alvo = (a.match(/aria-controls="([^"]+)"/) || [])[1];
  return alvo && new RegExp('id="' + alvo + '"[^>]*role="tabpanel"|role="tabpanel"[^>]*id="' + alvo + '"').test(html);
});
conferir(paineisOk, "cada aba aponta para um tabpanel que existe");
const js = ler("js/painel.js");
conferir(/ArrowRight/.test(js) && /ArrowLeft/.test(js) && /Home/.test(js) && /End/.test(js), "abas trocam pelas setas, Home e End");

// 3) Administrativo: exatamente os 6 itens decididos, e a ficha técnica ligada ao Financeiro,
//    tanto na aba do painel (.adm-grade) quanto no cartão da grade "Tudo em um só lugar" (.adm-itens)
const esperados = ["Contas a pagar", "Encomendas", "Estoque de insumos", "Ficha técnica dos produtos", "Fluxo de caixa", "Produção do dia"];
for (const lista of ["adm-grade", "adm-itens"]) {
  const adm = (html.match(new RegExp('<ul class="' + lista + '">([\\s\\S]*?)<\\/ul>')) || [])[1] || "";
  const itensAdm = [...adm.matchAll(/<strong>([^<]+)<\/strong>/g)].map((m) => m[1]).sort();
  conferir(JSON.stringify(itensAdm) === JSON.stringify(esperados), "." + lista + ": os 6 itens do administrativo, nem mais nem menos", itensAdm.join(", "));
  conferir(/class="ponte"><strong>Ficha técnica[^]*?Financeiro/.test(adm), "." + lista + ": ficha técnica mostra a ligação com o Financeiro");
}

// 3b) Grade "Tudo em um só lugar": 4 partes na ordem, todas "Em breve", e o Financeiro maior (2 × 2 na grade)
const tudo = (html.match(/<section id="tudo">[\s\S]*?<\/section>/) || [""])[0];
const modulos = tudo.split('<article class="modulo').slice(1);
const titulosModulos = modulos.map((m) => ((m.match(/<h3>([^<]+)<\/h3>/) || [])[1] || "").split(":")[0]);
conferir(titulosModulos.join(" | ") === "Financeiro | Administrativo | Atendimento no WhatsApp | Motoboys",
  "grade com as 4 partes na ordem do briefing", titulosModulos.join(" | "));
conferir(modulos.length === 4 && modulos.every((m) => /class="icone"[^>]*><svg/.test(m) && /selo-breve">Em breve</.test(m)),
  'cada parte tem ícone SVG e o selo "Em breve"');
conferir(/grid-template-areas:\s*"fin fin"\s*"adm adm"\s*"ate mot"/.test(css) && /\.modulo-financeiro \.fin-exemplo \{\s*grid-column: 2;/.test(css),
  "Financeiro é o maior cartão (de ponta a ponta no alto, com o exemplo ao lado no computador)");
// Redesenho (05/12/2026): o painel fica parado e troca de aba pela rolagem, mas sem moldura de celular
conferir(!/como-funciona|class="celular\b/.test(html), "sem moldura de celular");
const partesPainel = [...html.matchAll(/<article class="parte" data-aba="(\d)"/g)].map((m) => m[1]).join("");
conferir(/class="painel-palco"/.test(html) && partesPainel === "0123", "painel parado com os textos das 4 partes, na ordem das abas", partesPainel);
conferir(/new IntersectionObserver\(/.test(js) && /\.com-rolagem \.painel-app\s*\{[^}]*position:\s*sticky/.test(css),
  "troca de aba pela rolagem (IntersectionObserver) e janela sticky só com JS");

// 3b2) Agente de IA para motoboys: demo de conversa como a do atendimento, só para motoboy próprio da padaria
const painelMoto = (html.match(/id="painel-motoboys"[\s\S]*?<\/section>/) || [""])[0];
conferir(/id="demo-moto" class="demo demo-moto"/.test(painelMoto) && /class="demo-mensagens" role="log"/.test(painelMoto),
  "aba Motoboys com a demo de conversa (mesmo visual do atendimento)");
conferir(/motoboy próprio/.test(painelMoto) && /Entregadores do iFood/.test(painelMoto) && /não os do iFood/.test(tudo),
  "deixa claro que vale para motoboy próprio, não para entregador do iFood");
const motorMoto = ler("js/motor-entregas.js");
conferir(!/(Eu sou a|Me chamo|Meu nome é)/.test(motorMoto) && /IA de entregas/.test(motorMoto), "IA de entregas sem nome próprio");
const ordemScripts = tagsScriptOrdem();
conferir(ordemScripts.indexOf("js/motor-entregas.js") > -1 && ordemScripts.indexOf("js/motor-entregas.js") < ordemScripts.indexOf("js/demo-moto.js"),
  "motor-entregas.js carrega antes de demo-moto.js");

// 3b1.9) A dor logo depois do topo (05/12/2026): #dor entre #hero e #painel, com o dia de exemplo marcado
const dor = (html.match(/<section id="dor">[\s\S]*?<\/section>/) || [""])[0];
conferir(html.indexOf('<section id="hero"') < html.indexOf('<section id="dor"') && html.indexOf('<section id="dor"') < html.indexOf('<section id="painel"'),
  "ordem: topo → dor → painel");
conferir(/class="dor-dia" data-exemplo/.test(dor) && /Exemplo ilustrativo/.test(dor) && /href="#painel"/.test(dor),
  "dor: dia de exemplo marcado e link para o painel");
conferir((dor.match(/Fonte:/g) || []).length === (dor.match(/<li>/g) || []).length && /Fonte:/.test(dor),
  "dor: cada dado público tem a fonte escrita");

// 3b2.1) Calculadora de preço mínimo e avisos para o dono, entre o diferencial e as dúvidas
const posicao = (id) => html.indexOf('<section id="' + id + '"');
conferir(posicao("diferencial") < posicao("calculadora") && posicao("calculadora") < posicao("avisos") && posicao("avisos") < posicao("faq"),
  "ordem: diferencial → calculadora → avisos → dúvidas");
const calc = (html.match(/<section id="calculadora">[\s\S]*?<\/section>/) || [""])[0];
const camposCalc = ["calc-custo", "calc-fixos", "calc-comissao", "calc-online", "calc-margem"];
conferir(camposCalc.every((id) => new RegExp('<label for="' + id + '">').test(calc) && new RegExp('<input id="' + id + '"').test(calc)),
  "calculadora: 5 campos, cada um com <label>");
conferir(/class="calc-resultado" aria-live="polite"/.test(calc), "calculadora: resultado anunciado para leitor de tela (aria-live)");
conferir(/class="calc-convite"[\s\S]*?href="#lista-espera"/.test(calc), "calculadora: convite leva para a lista de espera");
const jsCalc = ler("js/calculadora.js").replace(/\/\/.*$/gm, "");
// Taxa com cara de taxa: porcentagem escrita (fora o "100%" do aviso) ou os valores conhecidos do iFood
const taxaNoCodigo = jsCalc.replace(/100%/g, "").match(/\d+([.,]\d+)?\s*%|\b(12|23|26)\b|\b3[.,][25]\b|0[.,](12|23|032|035)\b/);
conferir(!taxaNoCodigo, "calculadora.js sem nenhum número de taxa (valores vêm do config)", taxaNoCodigo && taxaNoCodigo[0]);
conferir(/calculadora:\s*\{[\s\S]*comissaoIfood:\s*\{\s*valor:[\s\S]*fonte:/.test(ler("js/config.js")), "taxas da calculadora no config, com fonte");
conferir(ordemScripts.indexOf("js/preco-minimo.js") > -1 && ordemScripts.indexOf("js/preco-minimo.js") < ordemScripts.indexOf("js/calculadora.js"),
  "preco-minimo.js carrega antes de calculadora.js");
conferir(/dataset\.origem === "calculadora"/.test(ler("js/lista.js")), "lista.js marca quem veio da calculadora");

const avisos = (html.match(/<section id="avisos">[\s\S]*?<\/section>/) || [""])[0];
const cartoesAviso = [...avisos.matchAll(/<article class="aviso-cartao" data-aviso="([^"]+)">([\s\S]*?)<\/article>/g)];
conferir(cartoesAviso.map((m) => m[1]).join(" | ") === "fechamento | lucro-produto | sinal-pix | desconto-teto",
  "avisos: 4 cartões na ordem aprovada", cartoesAviso.map((m) => m[1]).join(" | "));
conferir(cartoesAviso.every((m) => /data-exemplo/.test(m[2]) && /Exemplo ilustrativo/.test(m[2])), "cada aviso tem exemplo marcado");
const semIntegracao = /integra|conecta|automaticamente do iFood|\bAPI\b|Stone|Cielo|Mercado Pago|Asaas|\bEfí\b|AbacatePay|n8n/i;
conferir(!semIntegracao.test(avisos + calc), "avisos e calculadora não prometem integração nem citam provedor",
  ((avisos + calc).match(semIntegracao) || [""])[0]);

// Contas dos avisos: refaz cada data-conta com a mesma fórmula do app e confere os valores escritos no texto
const P = createRequire(import.meta.url)("../js/preco-minimo.js");
const contas = {};
for (const m of cartoesAviso) {
  const conta = Object.fromEntries(((m[2].match(/data-conta="([^"]+)"/) || [])[1] || "").split(" ").filter(Boolean)
    .map((par) => par.split("=")).map(([k, v]) => [k, Number(v)]));
  contas[m[1]] = { conta, texto: m[2].replace(/&nbsp;/g, " ") };
}
const mostra = (aviso, centavos) => contas[aviso] && contas[aviso].texto.includes(P.formatarReais(centavos));
const taxa = (preco, bp) => Math.round(preco * bp / 10000);
{
  const f = (contas.fechamento || {}).conta || {};
  const taxas = taxa(f.ifood, f.taxa_ifood) + taxa(f.cartao, f.taxa_cartao);
  conferir(f.ifood + f.cartao + f.pix + f.dinheiro === f.bruto && taxas === f.taxas && f.bruto - f.taxas === f.liquido &&
    [f.bruto, f.taxas, f.liquido, taxa(f.ifood, f.taxa_ifood)].every((v) => mostra("fechamento", v)),
    "aviso de fechamento: bruto − taxas = líquido, e o texto mostra esses valores");
  const contaDor = Object.fromEntries(((dor.match(/data-conta="([^"]+)"/) || [])[1] || "").split(" ").filter(Boolean)
    .map((par) => par.split("=")).map(([k, v]) => [k, Number(v)]));
  const textoDor = dor.replace(/&nbsp;/g, " ");
  conferir(contaDor.bruto === f.bruto && contaDor.taxas === f.taxas &&
    textoDor.includes(P.formatarReais(f.bruto)) && textoDor.includes(P.formatarReais(f.taxas)),
    "dor: o dia de exemplo usa os mesmos números do aviso de fechamento");
  const l = (contas["lucro-produto"] || {}).conta || {};
  const recebe = l.preco - taxa(l.preco, l.taxa);
  const minimo = P.calcular({ custo: l.custo, custosFixos: l.fixos, taxaCanal: l.taxa, margem: 0 });
  conferir(recebe === l.recebe && recebe - l.custo - l.fixos === l.resultado && minimo.preco === l.minimo &&
    [l.preco, l.recebe, -l.resultado, l.minimo].every((v) => mostra("lucro-produto", v)),
    "aviso de lucro por produto: recebe, prejuízo e preço mínimo batem com a fórmula");
  const s = (contas["sinal-pix"] || {}).conta || {};
  conferir(taxa(s.total, s.sinal_pct) === s.sinal && mostra("sinal-pix", s.sinal) && mostra("sinal-pix", s.total),
    "aviso de sinal: sinal = total × porcentagem");
  const d = (contas["desconto-teto"] || {}).conta || {};
  const teto = P.descontoMaximo(d.preco, { custo: d.custo, custosFixos: d.fixos, taxaCanal: d.taxa, margem: d.margem });
  const folga = d.preco - taxa(d.preco, d.taxa) - d.custo - d.fixos - Math.ceil(d.preco * d.margem / 10000);
  conferir(teto.desconto === d.desconto && folga === d.brinde && [d.preco, d.desconto, d.brinde].every((v) => mostra("desconto-teto", v)),
    "aviso de desconto: teto e brinde respeitam a margem mínima");
}
// 3b2.2) App em app/ (fase 3): fora do Google, sem link na landing até ficar pronto, taxas só na configuração
const appHtml = ler("app/index.html");
conferir(/<meta name="robots" content="noindex, nofollow">/.test(appHtml), "app/ fora do Google (noindex)");
conferir(!/href="[^"]*app\//.test(html), "landing sem link para o app (decisão: só quando ficar pronto)");
const scriptsApp = [...appHtml.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]);
conferir(scriptsApp.length > 0 && scriptsApp.every((s) => fs.existsSync(path.join(raiz, "app", s))), "scripts do app existem", scriptsApp.join(", "));
conferir(/Versão de teste/.test(appHtml) && /estimados/.test(appHtml), 'app avisa que é versão de teste e que as taxas são estimadas');
// Fechamento do dia (fase 2): mesma regra de esconder do Google, scripts existentes e iFood "estimado"/"conferido"
const fechHtml = ler("app/fechamento.html");
conferir(/<meta name="robots" content="noindex, nofollow">/.test(fechHtml), "app/fechamento.html fora do Google (noindex)");
const scriptsFech = [...fechHtml.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]);
conferir(scriptsFech.length > 0 && scriptsFech.every((s) => fs.existsSync(path.join(raiz, "app", s))), "scripts do fechamento existem", scriptsFech.join(", "));
conferir(/estimado/.test(ler("app/js/tela-fechamento.js")) && /conferido/.test(ler("app/js/tela-fechamento.js")), "fechamento mostra iFood estimado e conferido");
conferir(!fs.existsSync(path.join(raiz, "app", "amostras-reais")) || /amostras-reais/.test(ler(".gitignore")), "amostras reais fora do repositório (.gitignore)");
conferir(!/(Z-API|api\.ifood|stone\.com\.br\/api|cielo.*api)/i.test(ler("app/js/tela-fechamento.js") + ler("app/js/fechamento.js")), "fechamento sem API do iFood, Stone ou Cielo");
// 3b3) Honestidade: a página diz que o app ainda não existe e que os números são exemplos
conferir(/class="rodape-aviso"[^>]*>[\s\S]*?ainda não está disponível[\s\S]*?exemplos ilustrativos/.test(html),
  "rodapé avisa que o app não está disponível e que os números são exemplos");
const faq = (html.match(/<section id="faq">[\s\S]*?<\/section>/) || [""])[0];
const perguntas = [...faq.matchAll(/<summary>([\s\S]*?)<\/summary>/g)].map((m) => m[1].replace(/<[^>]+>/g, ""));
conferir(/lucro/i.test(perguntas[0] || "") && perguntas.some((q) => /já funciona/.test(q)),
  "dúvidas abrem pelo lucro e respondem se o app já funciona", perguntas[0]);
conferir(!/áudio ou foto\?/.test(faq) && !/Na primeira versão, a atendente trabalha/.test(faq),
  "dúvidas sem promessas de recurso pronto");
const opcoes = [...((html.match(/<select id="campo-prioridade"[\s\S]*?<\/select>/) || [""])[0]).matchAll(/<option>([^<]+)<\/option>/g)].map((m) => m[1]);
conferir(opcoes.length === 4, "formulário pergunta qual das 4 partes resolver primeiro", opcoes.join(" | "));
conferir(/prioridade/.test(ler("js/lista.js")) && !/encomendas/.test(ler("js/lista.js")), "lista.js valida e envia o campo prioridade");

// 3c) Diferencial: as contas do exemplo fecham (preço − taxa − custo = lucro) e o iFood fatura mais e lucra menos
const dif = (html.match(/<section id="diferencial">[\s\S]*?<\/section>/) || [""])[0];
const reais = (t) => Math.round(parseFloat(t.replace(/\./g, "").replace(",", ".")) * 100);
const cartoesCanal = dif.split('<article class="canal-cartao">').slice(1).map((c) => {
  const v = [...c.matchAll(/R\$(?:&nbsp;|\s)([\d.]+,\d{2})/g)].map((m) => reais(m[1]));
  // ordem no HTML: preço no título, faturamento, lucro, taxa, custo
  return { preco: v[0], fat: v[1], lucro: v[2], taxa: v[3], custo: v[4] };
});
conferir(cartoesCanal.length === 2 && cartoesCanal.every((c) => c.preco === c.fat && c.fat - c.taxa - c.custo === c.lucro),
  "diferencial: preço − taxa − custo = lucro nos dois canais", JSON.stringify(cartoesCanal));
conferir(cartoesCanal.length === 2 && cartoesCanal[0].fat > cartoesCanal[1].fat && cartoesCanal[0].lucro < cartoesCanal[1].lucro,
  "diferencial: iFood fatura mais e lucra menos que o balcão");
conferir(/data-exemplo/.test(dif) && !/\b(Saipos|Anota ?Aí|Consumer|Goomer|Bling|ContaAzul|Conta Azul)\b/i.test(html),
  "diferencial marcado como exemplo e sem nome de concorrente");

// 4) IntersectionObserver em js/scroll.js
conferir(/new IntersectionObserver\(/.test(ler("js/scroll.js")), "IntersectionObserver em js/scroll.js");
const scrollJs = ler("js/scroll.js");
conferir(/function contarAte/.test(scrollJs) && /else \{ el\.textContent = texto;/.test(scrollJs) && /!reduzirMovimento/.test(scrollJs),
  "números que contam: só sem 'reduzir movimento' e sempre terminam no valor escrito no HTML");

// 5) Bloco de "reduzir movimento" no CSS
conferir(/@media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)/.test(css), "@media (prefers-reduced-motion: reduce) em css/style.css");

// 5b) Toda animação e transição fica dentro de @media (prefers-reduced-motion: no-preference)
//     Tira esses blocos (contando chaves, porque têm regras dentro) e o bloco "reduce"; não pode sobrar nada animado.
function semBlocos(texto, inicio) {
  let saida = texto, i;
  while ((i = saida.search(inicio)) >= 0) {
    let j = saida.indexOf("{", i) + 1, nivel = 1;
    while (nivel > 0 && j < saida.length) { if (saida[j] === "{") nivel++; else if (saida[j] === "}") nivel--; j++; }
    saida = saida.slice(0, i) + saida.slice(j);
  }
  return saida;
}
const cssForaMovimento = semBlocos(semBlocos(css.replace(/\/\*[\s\S]*?\*\//g, ""), /@media\s*\(\s*prefers-reduced-motion\s*:\s*no-preference\s*\)/), /@media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)/);
const animadasFora = cssForaMovimento.match(/(animation|transition)\s*:[^;]+/g) || [];
conferir(animadasFora.length === 0, "animações só dentro de prefers-reduced-motion: no-preference", animadasFora.join(" | "));
// O título principal aparece já na primeira pintura (é o LCP): nenhuma animação nele nem no bloco do topo.
// Só a faixa do marca-texto (.destaque::after, atrás das letras) pode animar.
const regrasCss = [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1].trim(), corpo: m[2] }));
const animamTopo = regrasCss.filter((r) => /(#hero h1|\.hero-texto|^h1)(?![\w-])(?!.*::after)/.test(r.sel) && /animation\s*:/.test(r.corpo));
conferir(animamTopo.length === 0, "título do topo sem animação de entrada (efeito só na faixa atrás das letras)", animamTopo.map((r) => r.sel).join(", "));
conferir(/<h1>[^<]*<span class="destaque">[^<]+<\/span>[^<]*<\/h1>/.test(html), 'marca-texto ("destaque") no título principal');

function tagsScriptOrdem() {
  return [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]);
}
const tagsScript = html.match(/<script\b[^>]*\bsrc=[^>]*>/g) || [];
conferir(tagsScript.length > 0 && tagsScript.every((t) => /\bdefer\b/.test(t)), "todo <script src> com defer (não segura a primeira pintura)",
  tagsScript.filter((t) => !/\bdefer\b/.test(t)).join(" "));

// 6) Nenhum script externo (bibliotecas de outros sites)
const externos = [...html.matchAll(/<script[^>]+src="((?:https?:)?\/\/[^"]+)"/g)].map((m) => m[1]);
conferir(externos.length === 0, 'zero <script src="http...">', externos.join(", "));

// 7) Todo <script src> local existe de verdade
const locais = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]).filter((s) => !/^(https?:)?\/\//.test(s));
const faltando = locais.filter((s) => !fs.existsSync(path.join(raiz, s)));
conferir(faltando.length === 0, "todos os scripts locais existem", faltando.join(", "));

// 8) Sem preço, plano ou mensalidade da Fornada. "R$" só dentro de blocos marcados com data-exemplo
//    (números ilustrativos, como a prévia do painel financeiro).
//    Acha cada bloco data-exemplo inteiro, contando aberturas e fechamentos da mesma tag
//    (um <div> pode ter outros <div> dentro; parar no primeiro </div> cortaria o bloco).
function blocosDataExemplo(texto) {
  const blocos = [];
  const inicio = /<(figure|div)\b[^>]*\bdata-exemplo\b[^>]*>/g;
  let m;
  while ((m = inicio.exec(texto))) {
    const tag = m[1];
    const marca = new RegExp("<(/?)" + tag + "\\b[^>]*>", "g");
    marca.lastIndex = m.index + m[0].length;
    let nivel = 1, t;
    while (nivel > 0 && (t = marca.exec(texto))) nivel += t[1] ? -1 : 1;
    const fim = t ? marca.lastIndex : texto.length;
    blocos.push(texto.slice(m.index, fim));
    inicio.lastIndex = fim;
  }
  return blocos;
}
const blocosExemplo = blocosDataExemplo(html);
// A calculadora mostra "R$" nos rótulos e no exemplo sem JavaScript: é ferramenta, não preço da Fornada.
const foraDosExemplos = blocosExemplo.reduce((t, b) => t.replace(b, ""), html).replace(/<section id="calculadora">[\s\S]*?<\/section>/, "");
const valoresFora = foraDosExemplos.match(/R\$(\s|&nbsp;)*\d[\d.,]*/g) || [];
conferir(valoresFora.length === 0, 'valores em "R$" só dentro de blocos data-exemplo', valoresFora.join(", "));
const termosDePreco = (html.match(/\/m[êe]s|Fundador|<h2>Planos|id="precos"|mensalidade/gi) || []);
conferir(termosDePreco.length === 0, "nenhum preço, plano ou oferta Fundador na página", termosDePreco.join(", "));
conferir(blocosExemplo.length > 0 && blocosExemplo.every((b) => /Exemplo ilustrativo/.test(b)),
  'todo bloco data-exemplo tem a etiqueta "Exemplo ilustrativo"');
conferir(/Em desenvolvimento/.test(html), 'selo "Em desenvolvimento" na página');
conferir(/data-config="oferta"/.test(html) && /oferta:\s*"[^"]+"/.test(ler("js/config.js")),
  "oferta da lista vem do config (data-config=\"oferta\")");

// 9) Nomes proibidos na página (HTML e textos dos scripts), sempre como palavra inteira:
//    "realizar" não conta para "Real". Ezgent e Téo valem com qualquer maiúscula/minúscula.
const proibidos = [
  { nome: "Ezgent", flags: "iu" },
  { nome: "Téo", flags: "iu" },
  { nome: "Real", flags: "u" },
  { nome: "Mãos de Fada", flags: "iu" }
];
const pagina = [{ arquivo: "index.html", texto: html }].concat(
  arquivosJs.map((a) => ({ arquivo: "js/" + a, texto: ler("js/" + a) }))
);
for (const p of proibidos) {
  const regex = new RegExp("(?<![\\p{L}\\p{N}_])" + p.nome + "(?![\\p{L}\\p{N}_])", p.flags);
  const onde = pagina.filter((arq) => regex.test(arq.texto)).map((arq) => arq.arquivo);
  conferir(onde.length === 0, 'sem a palavra "' + p.nome + '" na página', onde.join(", "));
}

// 10) Nenhum arquivo duplicado (as versões ficam nos commits do Git)
function listar(pasta) {
  return fs.readdirSync(pasta, { withFileTypes: true }).flatMap((e) => {
    if (e.name === ".git" || e.name === "node_modules") return [];
    const caminho = path.join(pasta, e.name);
    return e.isDirectory() ? listar(caminho) : [path.relative(raiz, caminho)];
  });
}
const duplicados = listar(raiz).filter((a) => /(\.bak$|-backup|-novo\.|-copia|\bcopy\b|\D2\.html$)/i.test(a));
conferir(duplicados.length === 0, "nenhum arquivo duplicado (*.bak, *-backup*, *2.html)", duplicados.join(", "));

// 11) SEO e compartilhamento: idioma, descrição, favicon e prévia (Open Graph)
conferir(/<html lang="pt-BR">/.test(html), 'idioma <html lang="pt-BR">');

// Celular primeiro: barra fixa com margem do iPhone, área de toque de 48px e nenhuma <img> sem tamanho.
conferir(/class="barra-acao"[^>]*hidden/.test(html), "barra fixa do celular começa escondida (sem JS não aparece)");
conferir(/env\(safe-area-inset-bottom\)/.test(css) && /viewport-fit=cover/.test(html), "barra respeita a área de gesto do iPhone");
conferir(/--toque:\s*48px/.test(css) && !/min-height:\s*4[0-7]px/.test(css), "áreas de toque com pelo menos 48px");
const imgsSemTamanho = (html.match(/<img\b[^>]*>/g) || []).filter((t) => !/width=/.test(t) || !/height=/.test(t));
conferir(imgsSemTamanho.length === 0, "toda <img> com width e height", imgsSemTamanho.length + " sem tamanho");

// Fontes: no máximo 2 arquivos, todos com font-display: swap (texto aparece antes da fonte carregar).
const arquivosFonte = fs.readdirSync(path.join(raiz, "fonts")).filter((n) => n.endsWith(".woff2"));
conferir(arquivosFonte.length <= 2, "no máximo 2 arquivos de fonte", arquivosFonte.length + " .woff2");
const blocosFonte = css.match(/@font-face\s*\{[^}]*\}/g) || [];
conferir(blocosFonte.length > 0 && blocosFonte.every((b) => /font-display:\s*swap/.test(b)),
  "toda @font-face com font-display: swap");

// Topo: um único título principal e um único botão de ação (sem botões competindo).
const totalH1 = (html.match(/<h1[\s>]/g) || []).length;
conferir(totalH1 === 1, "exatamente um <h1>", totalH1 + " encontrados");
const topo = (html.match(/<div class="hero-texto">([\s\S]*?)<\/div>\s*(?:<!--[\s\S]*?-->\s*)?<figure class="painel-lucro"/) || [])[1] || "";
const botoesTopo = (topo.match(/class="botao[\s"]/g) || []).length;
conferir(botoesTopo === 1, "um único botão principal no topo", botoesTopo + " encontrados");
conferir(/<meta name="description" content="[^"]{50,}"/.test(html), "meta description com texto");
const favicon = (html.match(/<link rel="icon" href="([^"]+)"/) || [])[1];
conferir(Boolean(favicon) && fs.existsSync(path.join(raiz, favicon)), "favicon existe", favicon || "sem <link rel=icon>");
conferir(/<meta property="og:title" content="[^"]+"/.test(html), "og:title");
conferir(/<meta property="og:description" content="[^"]+"/.test(html), "og:description");
const ogImagem = (html.match(/<meta property="og:image" content="https:\/\/[^"]+\/(img\/[^"]+)"/) || [])[1];
conferir(Boolean(ogImagem) && fs.existsSync(path.join(raiz, ogImagem)), "og:image com endereço completo e arquivo no projeto", ogImagem || "");

// 12) Nome do produto: vem do config e o título/prévia (que não passam por JavaScript) batem com ele
const config = ler("js/config.js");
const produto = (config.match(/produto:\s*"([^"]+)"/) || [])[1];
const titulo = (html.match(/<title>([^<]+)<\/title>/) || [])[1] || "";
conferir(Boolean(produto) && titulo.startsWith(produto) && html.includes('og:site_name" content="' + produto + '"'),
  "título e og:site_name usam o nome do config", produto + " / " + titulo);

// 13) Lista de espera: consentimento LGPD obrigatório e campo-armadilha contra spam
conferir(/type="checkbox" name="consentimento"[^>]*required/.test(html), "caixa de consentimento LGPD obrigatória");
conferir(/name="_gotcha"/.test(html), "campo-armadilha (honeypot) no formulário");

// 14) Página 404: existe, não entra no Google, não depende de caminho relativo e leva de volta à página principal
const pagina404 = fs.existsSync(path.join(raiz, "404.html")) ? ler("404.html") : "";
conferir(Boolean(pagina404), "404.html existe (o GitHub Pages mostra em endereço errado)");
conferir(/<meta name="robots" content="noindex">/.test(pagina404) && /<html lang="pt-BR">/.test(pagina404), "404 com noindex e lang pt-BR");
const caminhos404 = [...pagina404.matchAll(/(?:href|src)="([^"#][^"]*)"|url\("([^"]+)"\)/g)].map((m) => m[1] || m[2]);
conferir(caminhos404.length > 0 && caminhos404.every((c) => c.startsWith("/fornada/")), "404 só com caminhos que começam em /fornada/",
  caminhos404.filter((c) => !c.startsWith("/fornada/")).join(", "));
conferir(caminhos404.every((c) => fs.existsSync(path.join(raiz, c.replace(/^\/fornada\//, "").split("#")[0] || "index.html"))),
  "arquivos citados na 404 existem");
conferir(!/<script/.test(pagina404) && /href="\/fornada\/"/.test(pagina404), "404 sem scripts e com link para a página principal");

// Formulário pronto para o Formspree: campo-armadilha _gotcha escondido e caixinha da LGPD desmarcada
const formLista = (html.match(/<form[^>]*id="form-lista"[\s\S]*?<\/form>|<form[\s\S]*?name="_gotcha"[\s\S]*?<\/form>/) || [""])[0];
conferir(/<input type="text" name="_gotcha"[^>]*tabindex="-1"[^>]*aria-hidden="true"/.test(formLista), "lista: campo invisível _gotcha contra robôs");
const caixaLgpd = (formLista.match(/<input type="checkbox" name="consentimento"[^>]*>/) || [""])[0];
conferir(caixaLgpd && !/\bchecked\b/.test(caixaLgpd), "lista: caixinha de consentimento da LGPD começa desmarcada");
conferir(/function enderecoPronto\(\)[\s\S]*formspree\\\.io\\\/f\\\/\[A-Za-z0-9\]\+\$/.test(ler("js/lista.js")), "lista.js só envia com código real do Formspree (SEU_ID não envia)");

// Aviso (não reprova): endereço da lista de espera
const endpoint = (config.match(/listaEsperaEndpoint:\s*"([^"]*)"/) || [])[1];
console.log(/^https:\/\/formspree\.io\/f\/[A-Za-z0-9]+$/.test(endpoint || "")
  ? "INFO    lista de espera envia para " + endpoint
  : "AVISO   lista de espera ainda sem código do Formspree (" + (endpoint || "vazio") + "): troque SEU_ID em js/config.js");

console.log(falhas === 0 ? "\nTudo certo: nenhuma verificação falhou." : "\n" + falhas + " verificação(ões) falharam.");
process.exit(falhas === 0 ? 0 : 1);
