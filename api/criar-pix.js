export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Método não permitido' });
  }

  try {
    const { valor, descricao, nome_cliente } = req.body;

    // ⚠️ SUA CHAVE AQUI (revogar depois!)
    const VULCANO_KEY = 'vk_live_eIUOX9_lJGBGrKaEkC9D1qF6JO3agLeE';
    const BASE_URL = 'https://api.vulcanopayments.com/v1';

    // VulcanoPay exige o valor em CENTAVOS (Ex: R$ 6,50 = 650)
    const valorEmCentavos = Math.round(parseFloat(valor) * 100);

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

    // 🔁 Mapeia resposta VulcanoPay → formato do checkout.html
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
    console.error('❌ Erro interno:', error);
    return res.status(500).json({
      success: false,
      error: 'Erro ao conectar com a VulcanoPay: ' + error.message
    });
  }
}
