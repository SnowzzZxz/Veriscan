const axios = require('axios');

export default async function handler(req, res) {
  // CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Método não permitido' });
  }

  try {
    const { valor, descricao, nome_cliente } = req.body || {};

    // 🔒 Credenciais via env vars da Vercel
    const VULCANO_KEY = process.env.VULCANO_KEY;
    const BASE_URL = process.env.VULCANO_API_URL || 'https://api.vulcanopayments.com/v1';

    if (!VULCANO_KEY) {
      console.error('❌ VULCANO_KEY não configurada nas env vars da Vercel');
      return res.status(500).json({
        success: false,
        error: 'Erro de configuração do servidor'
      });
    }

    // VulcanoPay exige valor em CENTAVOS (R$ 19,90 = 1990)
    const valorEmCentavos = Math.round(parseFloat(valor) * 100);

    if (!valorEmCentavos || valorEmCentavos < 100) {
      return res.status(400).json({ success: false, error: 'Valor inválido' });
    }

    const response = await axios.post(
      `${BASE_URL}/charges`,
      {
        amount: valorEmCentavos,
        description: descricao || 'Acesso Completo - Veriscan',
        customer: {
          name: nome_cliente || 'Cliente'
        },
        metadata: {
          produto: 'acesso_vip'
        }
      },
      {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${VULCANO_KEY}`
        },
        validateStatus: () => true // não lança em 4xx/5xx, tratamos abaixo
      }
    );

    const data = response.data;

    if (response.status >= 400) {
      console.error('❌ Erro VulcanoPay:', data);
      return res.status(response.status).json({
        success: false,
        error: data.error?.message || data.message || 'Erro na VulcanoPay'
      });
    }

    // 🔁 Mapeia resposta VulcanoPay → formato esperado pelo checkout.html
    const paymentId =
      data.id ||
      data.charge_id ||
      data.transaction_id ||
      data.payment_id;

    const codigoPix =
      data.pix?.copy_paste ||
      data.pix?.copyPaste ||
      data.pix?.pix_code ||
      data.pix?.emv ||
      data.copy_paste ||
      data.pix_code ||
      null;

    const qrCode =
      data.pix?.qr_code ||
      data.pix?.qrCode ||
      data.qr_code ||
      data.qr_code_base64 ||
      (codigoPix
        ? `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(codigoPix)}`
        : null);

    if (!codigoPix && !paymentId) {
      console.error('❌ Resposta VulcanoPay sem dados de PIX:', data);
      return res.status(500).json({
        success: false,
        error: 'Resposta inválida da gateway'
      });
    }

    return res.status(200).json({
      success: true,
      pix: {
        qrCode: qrCode,
        codigoCopiaCola: codigoPix || paymentId
      },
      transactionId: paymentId
    });

  } catch (error) {
    console.error('❌ Erro interno criar-pix:', error.response?.data || error.message);
    return res.status(500).json({
      success: false,
      error: 'Erro ao conectar com a VulcanoPay: ' + (error.message || 'desconhecido')
    });
  }
}
