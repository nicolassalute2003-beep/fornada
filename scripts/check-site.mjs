// Verificação estática da landing. Rodar na pasta do projeto: node scripts/check-site.mjs
// Imprime OK ou FALHOU para cada regra e termina com erro (código 1) se alguma falhar.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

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
for (const id of ["hero", "atendimento", "antes-depois", "agente", "como-funciona", "faq", "cta-final", "lista-espera"]) {
  conferir(new RegExp('id="' + id + '"').test(html), 'seção id="' + id + '"');
}

// 2) Celular sticky dentro de #como-funciona
//    Regra de CSS cujo seletor começa por #como-funciona e que tem position: sticky,
//    e o .celular precisa estar dentro da seção no HTML.
const regras = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ seletor: m[1].trim(), corpo: m[2] }));
const regraSticky = regras.find((r) => /#como-funciona\b/.test(r.seletor) && /position\s*:\s*sticky/.test(r.corpo));
const secaoComo = (html.match(/<section id="como-funciona"[\s\S]*?<\/section>/) || [""])[0];
const seletorSticky = regraSticky ? regraSticky.seletor.split(/\s+/).pop() : "";
conferir(Boolean(regraSticky) && secaoComo.includes('class="' + seletorSticky.replace(".", "")),
  "position: sticky dentro de #como-funciona", regraSticky ? regraSticky.seletor : "nenhuma regra encontrada");

// 3) Exatamente 5 passos e 5 telas
conferir(contar("passo") === 5, "5 .passo em #como-funciona", contar("passo") + " encontrados");
conferir(contar("tela") === 5, "5 .tela no celular", contar("tela") + " encontradas");

// 4) IntersectionObserver em js/scroll.js
conferir(/new IntersectionObserver\(/.test(ler("js/scroll.js")), "IntersectionObserver em js/scroll.js");

// 5) Bloco de "reduzir movimento" no CSS
conferir(/@media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)/.test(css), "@media (prefers-reduced-motion: reduce) em css/style.css");

// 6) Nenhum script externo (bibliotecas de outros sites)
const externos = [...html.matchAll(/<script[^>]+src="((?:https?:)?\/\/[^"]+)"/g)].map((m) => m[1]);
conferir(externos.length === 0, 'zero <script src="http...">', externos.join(", "));

// 7) Todo <script src> local existe de verdade
const locais = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]).filter((s) => !/^(https?:)?\/\//.test(s));
const faltando = locais.filter((s) => !fs.existsSync(path.join(raiz, s)));
conferir(faltando.length === 0, "todos os scripts locais existem", faltando.join(", "));

// 8) Sem preço, plano ou mensalidade da Fornada. "R$" só dentro de blocos marcados com data-exemplo
//    (números ilustrativos, como a prévia do painel financeiro).
const foraDosExemplos = html.replace(/<(figure|div)[^>]*\bdata-exemplo\b[\s\S]*?<\/\1>/g, "");
const valoresFora = foraDosExemplos.match(/R\$\s*\d[\d.,]*/g) || [];
conferir(valoresFora.length === 0, 'valores em "R$" só dentro de blocos data-exemplo', valoresFora.join(", "));
const termosDePreco = (html.match(/\/m[êe]s|Fundador|<h2>Planos|id="precos"/gi) || []);
conferir(termosDePreco.length === 0, "nenhum preço, plano ou oferta Fundador na página", termosDePreco.join(", "));
const blocosExemplo = html.match(/<(figure|div)[^>]*\bdata-exemplo\b[\s\S]*?<\/\1>/g) || [];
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

// Aviso (não reprova): endereço da lista de espera
const endpoint = (config.match(/listaEsperaEndpoint:\s*"([^"]*)"/) || [])[1];
console.log(endpoint
  ? "INFO    lista de espera envia para " + endpoint
  : "AVISO   listaEsperaEndpoint vazio em js/config.js: o formulário está pronto, mas ainda não envia");

console.log(falhas === 0 ? "\nTudo certo: nenhuma verificação falhou." : "\n" + falhas + " verificação(ões) falharam.");
process.exit(falhas === 0 ? 0 : 1);
