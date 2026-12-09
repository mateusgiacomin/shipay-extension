import { chromium, expect, test } from '@playwright/test';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { loginPdvgo } from './helpers/loginPdvgo.js';
import { consultarClienteEAdicionarProduto } from './helpers/cliente.js';
import { entrega } from './helpers/entrega.js';
import { vendaPix } from './helpers/vendaPix.js';

test('login no PDVGO, inclusão de produto e pagamento PIX pela extensão', async () => {
  test.setTimeout(120000); // Reserva tempo para login, pedido, leitura do QR e confirmação no staging.
  const extensionPath = process.env.PIX_EXTENSION_PATH ?? path.resolve(process.cwd(), '../../Shipay'); // Usa o caminho configurado ou a pasta Shipay ao lado dos projetos.
  if (!existsSync(path.join(extensionPath, 'manifest.json'))) { // Impede iniciar o teste com um caminho de extensão inválido.
    throw new Error(`Extensão PIX não encontrada em "${extensionPath}". Defina PIX_EXTENSION_PATH com a pasta que contém manifest.json.`);
  }

  const context = await chromium.launchPersistentContext('', { // Cria um perfil temporário para carregar a extensão sem alterar o Chrome pessoal.
    headless: false, // Extensões do Chromium são carregadas em um contexto persistente com navegador visível.
    args: [
      `--disable-extensions-except=${extensionPath}`, // Carrega apenas a extensão usada por este teste.
      `--load-extension=${extensionPath}`, // Instala a extensão local para esta execução.
    ],
  });

  try {
    const page = context.pages()[0] ?? await context.newPage(); // Reutiliza a aba inicial para manter o QR como aba ativa.
    await page.goto('chrome://extensions/'); // Abre a página de extensões para descobrir o ID atribuído pelo Chromium.
    const extensionIdHandle = await page.waitForFunction(() => { // Aguarda o Chromium listar a extensão carregada.
      const ids = [];
      const visit = (root) => {
        for (const element of root.querySelectorAll('*')) {
          if (element.tagName === 'EXTENSIONS-ITEM' && element.id) ids.push(element.id);
          if (element.shadowRoot) visit(element.shadowRoot);
        }
      };
      visit(document);
      return ids[0] || false;
    }, { timeout: 15000 });
    const extensionId = await extensionIdHandle.jsonValue(); // Guarda o ID necessário para abrir o popup da extensão.
    expect(extensionId).toBeTruthy(); // Falha claramente caso o Chromium não tenha carregado a extensão.

    const pedidoRetomado = await loginPdvgo(page); // Detecta se o login retomou um pedido persistido de uma execução anterior.
    const pagamentoPixPendente = await page.getByRole('button', { name: 'Gerar PIX' }).isVisible(); // Verifica se o pedido retomado já está na etapa de pagamento PIX.
    if (!pagamentoPixPendente) { // Executa as etapas iniciais apenas quando ainda não existe uma cobrança PIX pendente.
      if (pedidoRetomado) throw new Error('O pedido pendente foi retomado fora da etapa de pagamento PIX; confira a etapa atual antes de continuar.'); // Evita duplicar cliente, produto ou entrega em um pedido retomado.
      await consultarClienteEAdicionarProduto(page);
      await entrega(page);
    }
    await vendaPix(page, context, extensionId);
  } finally {
    await context.close(); // Fecha o Chromium e remove o perfil temporário mesmo se alguma etapa falhar.
  }
});