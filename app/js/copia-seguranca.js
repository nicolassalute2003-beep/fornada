// Cópia de segurança: baixa todos os dados do app num arquivo .json e restaura a partir dele.
// Os dados vivem só no navegador (localStorage); sem cópia, trocar de celular ou limpar o navegador apaga tudo.
// Funciona em qualquer página do app que tenha os botões #botao-baixar-copia e #arquivo-copia.
(function () {
  const CHAVE = "fornada-app-v1";
  const botao = document.querySelector("#botao-baixar-copia");
  const arquivo = document.querySelector("#arquivo-copia");
  const status = document.querySelector("#status-copia");
  if (!botao || !arquivo) return;

  botao.addEventListener("click", function () {
    const dados = localStorage.getItem(CHAVE) || "{}";
    const conteudo = JSON.stringify({ app: "fornada", versao: 1, salvoEm: new Date().toISOString(), dados: JSON.parse(dados) }, null, 2);
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([conteudo], { type: "application/json" }));
    link.download = "fornada-copia-" + new Date().toISOString().slice(0, 10) + ".json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(link.href); }, 1000);
    status.textContent = "Cópia baixada. Guarde o arquivo num lugar seguro.";
  });

  arquivo.addEventListener("change", async function () {
    const a = arquivo.files && arquivo.files[0];
    arquivo.value = "";
    if (!a) return;
    let copia;
    try { copia = JSON.parse(await a.text()); } catch (erro) { copia = null; }
    if (!copia || copia.app !== "fornada" || typeof copia.dados !== "object" || copia.dados === null) {
      status.textContent = "Este arquivo não é uma cópia da Fornada. Nada foi mudado.";
      return;
    }
    if (!window.confirm("Restaurar a cópia de " + String(copia.salvoEm || "").slice(0, 10).split("-").reverse().join("/") +
      "? Os dados atuais deste aparelho serão trocados pelos da cópia.")) return;
    try {
      localStorage.setItem(CHAVE, JSON.stringify(copia.dados));
    } catch (erro) {
      status.textContent = "O navegador não deixou salvar (modo anônimo?). Nada foi mudado.";
      return;
    }
    status.textContent = "Cópia restaurada. Recarregando…";
    setTimeout(function () { location.reload(); }, 600);
  });
})();
