export async function entrega(page) {
  await page.getByRole('checkbox', { name: 'Lista de Produtos sem entrega' }).check();
  await page.getByText('Retirar na Loja').click();
  await page.getByRole('radio', { name: 'Retirar na Loja' }).check();
  await page.getByRole('button', { name: 'Gravar Entrega' }).click();
  await page.getByRole('link', { name: 'Ir para Serviços' }).click();
  await page.getByRole('button', { name: 'Ir para pagamento' }).click();
  await page.getByRole('button', { name: 'Confirmar' }).click();
};
