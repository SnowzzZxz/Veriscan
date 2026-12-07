export default async function handler(req, res) {
  // CORS (o HTML chama via fetch do mesmo domínio, mas garante)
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
    const { valor, descricao, nome_cliente } = req.body;

    // 🔒 Credenciais via env vars da Vercel
    const VULCANO_KEY = process.env.VULCANO_KEY;
    const BASE_URL = process.env.VULCANO_API_URL || 'https://api.vulcanopayments.com/v1';

    if (!VULCANO_KEY) {
      console.error('❌ VULCANO_KEY não configurada');
      return res.status(500).json({ success: false, error: 'Erro de configuração do servidor' });
    }

    // VulcanoPay exige o valor em CENTAVOS (R$ 6,50 = 650)
    const valorEmCentavos = Math.round(parseFloat(valor) * 100);

    if (!valorEmCentavos || valorEmCentavos < 100) {
      return res.status(400).json({ success: false, error: 'Valor inválido' });
    }

    const response = await fetch(`${BASE_URL}/charges`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${VULCANO_KEY}`
      },
      body: JSON.stringify({
        amount: valorEmCentavos,
        description: descricao || 'Acesso Completo - Veriscan',
        customer: {
          name: nome_cliente || 'Cliente'
        },
        metadata: {
          produto: 'acesso_vip'
        }
      })
    });

    const data = await response.json();

    if (!response.ok) {
      console.error('❌ Erro VulcanoPay:', data);
      return res.status(response.status).json({
        success: false,
        error: data.error?.message || data.message || 'Erro na VulcanoPay'
      });
    }

    // 🔁 Mapeia resposta VulcanoPay → formato esperado pelo checkout.html
    const paymentId = data.id || data.charge_id || data.transaction_id;
    const codigoPix = data.pix?.copy_paste || data.pix?.copyPaste || data.pix?.pix_code || data.copy_paste;
    const qrCode = data.pix?.qr_code || data.pix?.qrCode ||
      (codigoPix
        ? `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(codigoPix)}`
        : null);

    if (!codigoPix && !paymentId) {
      console.error('❌ Resposta VulcanoPay sem dados de PIX:', data);
      return res.status(500).json({ success: false, error: 'Resposta inválida da gateway' });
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
    console.error('❌ Erro interno:', error);
    return res.status(500).json({
      success: false,
      error: 'Erro ao conectar com a VulcanoPay: ' + error.message
    });
  }
}
