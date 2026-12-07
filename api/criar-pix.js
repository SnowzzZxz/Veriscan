module.exports = async function handler(req, res) {
  // Proteção básica
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Método não permitido' });
  }

  try {
    // Garante que o body existe
    const body = req.body || {};
    const { valor, descricao, nome_cliente } = body;

    // ⚠️ SUA CHAVE AQUI (revogar depois!)
    const VULCANO_KEY = 'vk_live_eIUOX9_lJGBGrKaEkC9D1qF6JO3agLeE';
    const BASE_URL = 'https://api.vulcanopayments.com/v1';

    if (!valor) {
       return res.status(400).json({ success: false, error: 'Valor não enviado' });
    }

    const valorEmCentavos = Math.round(parseFloat(valor) * 100);

    // Usando fetch (nativo do Node 18+ na Vercel)
    const response = await fetch(`${BASE_URL}/charges`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${VULCANO_KEY}`
      },
      body: JSON.stringify({
        amount: valorEmCentavos,
        description: descricao || 'Acesso Completo - Veriscan',
        customer: { name: nome_cliente || 'Cliente' },
        metadata: { produto: 'acesso_vip' }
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

    // Mapeamento blindado pra não dar undefined
    const paymentId = data.id || data.charge_id || data.transaction_id || 'sem-id';
    const codigoPix = data.pix?.copy_paste || data.pix?.pix_code || data.pix?.emv || data.copy_paste || null;
    const qrCode = data.pix?.qr_code || data.pix?.qrCode || data.qr_code || null;

    return res.status(200).json({
      success: true,
      pix: {
        qrCode: qrCode,
        codigoCopiaCola: codigoPix || paymentId
      },
      transactionId: paymentId
    });

  } catch (error) {
    console.error('❌ Erro fatal no servidor:', error);
    // Mesmo se der crash, devolve JSON pra não quebrar o HTML
    return res.status(500).json({
      success: false,
      error: 'Erro interno: ' + error.message
    });
  }
};
