import { expect } from '@playwright/test'; // Usa asserções Playwright para validar o resultado da extensão.

export async function vendaPix(page, context, extensionId) {
  const gerarPixButton = page.getByRole('button', { name: 'Gerar PIX' }); // Localiza a ação para gerar uma cobrança PIX pendente ou recém-configurada.
  if (await gerarPixButton.isVisible()) { // Reutiliza a etapa de pagamento se o teste retomou um pedido que já está nela.
    await gerarPixButton.click(); // Gera o QR PIX para o pedido retomado.
  } else { // Configura o pagamento quando o fluxo chegou aqui após as etapas de cliente, produto e entrega.
    await page.getByLabel('Forma de atendimento:').selectOption('39'); // Seleciona o atendimento configurado para o pagamento PIX.
    await page.getByRole('button', { name: 'Gravar Pagamento' }).click(); // Salva a forma de pagamento no pedido.
    await page.getByRole('link', { name: 'Confirmar e avançar' }).click(); // Avança até a tela que permite gerar o QR PIX.
    await page.getByRole('button', { name: 'Gerar PIX' }).click(); // Solicita ao PDV Go a criação da cobrança PIX.
  }

  const qrCodeImage = page.locator('.qrcode-container img, img[src^="data:image"]').first(); // Localiza uma das imagens de QR que a extensão sabe decodificar.
  await qrCodeImage.waitFor({ state: 'visible', timeout: 30000 }); // Aguarda o QR aparecer antes de solicitar a leitura pela extensão.
  await page.waitForFunction(() => { // Espera a imagem do QR terminar de carregar no navegador.
    const image = document.querySelector('.qrcode-container img, img[src^="data:image"]');
    return image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0;
  }, { timeout: 30000 });

  const browser = context.browser(); // Obtém o Chromium para abrir a interface da extensão em uma aba de segundo plano.
  if (!browser) throw new Error('Não foi possível acessar a instância Chromium do contexto persistente.'); // Evita prosseguir sem controle da aba da extensão.
  const browserSession = await browser.newBrowserCDPSession(); // Usa CDP para criar a aba sem tirar o foco da página que contém o QR.
  let extensionPage;
  try {
    const extensionPageCreated = context.waitForEvent('page'); // Aguarda o Playwright registrar a nova aba da extensão.
    await browserSession.send('Target.createTarget', { url: `chrome-extension://${extensionId}/index.html`, background: true }); // Abre o popup da extensão em segundo plano.
    extensionPage = await extensionPageCreated; // Guarda a aba para operar os controles da extensão.
    await extensionPage.locator('#refresh-btn').waitFor({ state: 'visible', timeout: 15000 }); // Espera a interface do popup ficar pronta.
    await extensionPage.evaluate(() => document.querySelector('#refresh-btn')?.click()); // Atualiza a leitura enquanto o PDV Go continua sendo a aba ativa.
    await extensionPage.waitForFunction(() => { // Aguarda a extensão terminar a leitura, seja com sucesso ou com mensagem de falha.
      const captured = document.querySelector('#captured-state');
      const empty = document.querySelector('#empty-state');
      return captured?.getAttribute('style')?.includes('block') || (empty?.textContent?.trim() && empty.textContent.trim() !== 'Lendo QR da aba...');
    }, { timeout: 15000 });
    const qrWasCaptured = await extensionPage.locator('#captured-state').isVisible(); // Verifica se a extensão mostrou os dados lidos do QR.
    if (!qrWasCaptured) { // Retorna o motivo apresentado pela extensão em vez de um timeout sem contexto.
      throw new Error(`A extensão não conseguiu ler o QR: ${await extensionPage.locator('#empty-state').innerText()}`);
    }

    const transactionId = (await extensionPage.locator('#txid-value').innerText()).trim(); // Lê o identificador que será confirmado no staging.
    expect(transactionId).not.toBe(''); // Impede clicar em pagar quando a extensão não capturou uma transação.
    await extensionPage.evaluate(() => document.querySelector('#pay-btn')?.click()); // Aciona o botão Pagar da extensão, que chama o endpoint de staging.
    await expect(extensionPage.locator('#result-msg')).toContainText('[200]', { timeout: 30000 }); // Confirma que o endpoint de pagamento respondeu com HTTP 200.
    await expect(extensionPage.locator('#pay-btn')).toHaveText('Já pago'); // Confirma que a extensão marcou a transação como paga.
  } finally {
    await extensionPage?.close(); // Fecha apenas a aba auxiliar da extensão após concluir ou falhar a confirmação.
    await browserSession.detach(); // Libera a sessão CDP aberta para criar a aba em segundo plano.
  }
}