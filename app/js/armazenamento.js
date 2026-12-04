// Guarda os dados do app no próprio navegador (localStorage). Nada vai para a internet.
// Se o navegador bloquear o armazenamento (modo anônimo de alguns celulares), o app funciona igual,
// só não lembra os dados quando a página é fechada.
const Armazenamento = (function () {
  const CHAVE = "fornada-app-v1";

  function lerTudo() {
    try {
      return JSON.parse(localStorage.getItem(CHAVE)) || {};
    } catch (erro) {
      return {};
    }
  }

  return {
    // Lê uma parte (ex.: "produtos"); se não existir, devolve o valor padrão.
    ler: function (parte, padrao) {
      const tudo = lerTudo();
      return parte in tudo ? tudo[parte] : padrao;
    },
    // Grava uma parte sem apagar as outras. Devolve false se o navegador não deixar gravar.
    gravar: function (parte, valor) {
      try {
        const tudo = lerTudo();
        tudo[parte] = valor;
        localStorage.setItem(CHAVE, JSON.stringify(tudo));
        return true;
      } catch (erro) {
        return false;
      }
    }
  };
})();
