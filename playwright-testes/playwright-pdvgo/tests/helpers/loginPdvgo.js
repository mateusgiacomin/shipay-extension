export async function loginPdvgo(page) {
  const usuario = {
    login: 'adryanjesus',
    senha: 'Simonetti@123',
  };

  await page.goto('https://oauth.msap-integrado.qa.simonettidev.com.br/login');

  await page.getByRole('textbox', { name: 'Usuário' }).waitFor({ state: 'visible', timeout: 20000 });
  await page.getByRole('textbox', { name: 'Usuário' }).fill(usuario.login);
  await page.getByRole('textbox', { name: 'Senha' }).fill(usuario.senha);
  await page.getByRole('button', { name: 'Entrar' }).click();

  await page.getByRole('link', { name: 'PDV Go icon' }).waitFor({ state: 'visible', timeout: 20000 });
  await page.getByRole('link', { name: 'PDV Go icon' }).click();

  await page.goto('https://mobile.webpdv.msap-integrado.qa.simonettidev.com.br/app/pedidos/v2/criar', {
    waitUntil: 'domcontentloaded',
  });

  await page.waitForFunction(() => document.body.innerText.includes('CPF/CNPJ') || document.body.innerText.includes('Adicionar produto') || document.body.innerText.includes('Clique aqui para continuar')); // Aguarda o formulário ou uma opção para retomar pedido pendente.
  const continuarPedido = page.getByText('Clique aqui para continuar', { exact: true }); // Localiza a ação que retoma um pedido pendente.
  if (await continuarPedido.isVisible()) { // Reaproveita o pedido existente para evitar criar outro pedido duplicado.
    await continuarPedido.click(); // Retoma o pedido pendente na etapa em que foi interrompido.
    await page.waitForURL(/\/app\/pedidos\/v2\/atendimento\/pagamento/); // Aguarda o PDVGO abrir a etapa de pagamento do pedido retomado.
    return true; // Informa ao teste que a navegação retomou um pedido já existente.
  }
  const adicionarProdutoLink = page.getByRole('link', { name: /Adicionar produto/i }); // Localiza a ação disponível quando a sessão retoma um pedido existente.
  if (await adicionarProdutoLink.isVisible()) return true; // Não consulta o CPF novamente se o pedido já está associado a um cliente.

  const cpfInput = page.getByRole('textbox', { name: /CPF\/CNPJ/i }).first();
  await cpfInput.waitFor({ state: 'visible', timeout: 20000 });
  await cpfInput.click(); // Foca o campo para que a máscara receba as teclas.
  await cpfInput.fill(''); // Limpa qualquer valor ou placeholder digitável anterior.
  await cpfInput.pressSequentially('14196449719'); // Digita somente números para a máscara formatar o CPF.
  const cpfPreenchido = (await cpfInput.inputValue()).replace(/\D/g, ''); // Lê o valor mascarado e remove a pontuação.
  if (cpfPreenchido !== '14196449719') { // Confirma que todos os 11 dígitos foram aceitos pelo campo.
    throw new Error(`O campo CPF/CNPJ não reteve o valor digitado; valor atual: "${await cpfInput.inputValue()}".`);
  }

  const consultarButton = page.getByRole('button', { name: 'Consultar' }).first();
  await consultarButton.waitFor({ state: 'visible', timeout: 20000 });
  await consultarButton.click();

  await page.getByRole('link', { name: /Adicionar produto/i }).waitFor({ state: 'visible', timeout: 30000 });
  return false; // Informa que o teste iniciou um pedido novo após consultar o cliente.
}