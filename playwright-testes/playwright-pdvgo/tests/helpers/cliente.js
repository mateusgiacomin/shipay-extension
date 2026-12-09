export async function consultarClienteEAdicionarProduto(page) {

  await page.getByRole('link', { name: 'Adicionar produto' }).click();
  await page.getByRole('textbox', { name: 'Informe um código de produto' }).fill('078437');
  await page.getByRole('button', { name: 'Consultar' }).click();
  await page.getByRole('button', { name: 'Sim' }).click();
  await page.getByRole('button', { name: 'Ir para entrega' }).click();
}
