// Lugar reservado para o Mercado Pago. Para ligar, basta escrever aqui as duas funções da interface
// (criarCobranca e lerAviso, veja provedor.mjs) e trocar PIX_PROVEDOR=mercadopago no .env.
// O resto do servidor não muda.
//
// Notas para quando for feito (documentação do Mercado Pago, a conferir):
// - criarCobranca: POST https://api.mercadopago.com/v1/payments com payment_method_id "pix",
//   cabeçalho Authorization: Bearer <MERCADOPAGO_ACCESS_TOKEN> e X-Idempotency-Key (evita cobrança dupla).
//   A resposta traz point_of_interaction.transaction_data.qr_code (copia e cola) e qr_code_base64 (imagem).
// - lerAviso: o aviso vem com o cabeçalho x-signature (assinatura com a chave secreta do webhook).
export function criarProvedorMercadoPago() {
  throw new Error("Mercado Pago ainda não implementado. Use PIX_PROVEDOR=asaas ou falso no .env.");
}
