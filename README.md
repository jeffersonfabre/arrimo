# Carol em Dia

Sistema de gestão integrada para comércio, escritório contábil e imobiliária. No ar em https://arrimo-omega.vercel.app

Projeto original, com nome, textos, visual e código próprios. O levantamento de funcionalidades partiu das páginas públicas de sistemas de gestão brasileiros, como a Alterdata, sem usar código, imagens ou textos deles. Não tem vínculo com essas empresas.

## O que faz

| Área | Funcionalidades |
| --- | --- |
| Comercial | Clientes, funil, orçamento e pedido, frente de caixa, ordem de serviço, agenda |
| Operação | Produtos, estoque, inventário, curva ABC, compras com XML da NF-e, produção com ficha técnica |
| Financeiro | Pagar e receber, Pix com QR Code, conciliação por OFX, fluxo previsto, resultado |
| Escritório contábil | Obrigações, contabilidade, Simples e fator R, simulador da reforma, folha, férias, 13º, rescisão, ponto, legalização, certidões, documentos, atendimento |
| Imobiliária | Imóveis, contratos, cobrança e repasse, condomínio, corretagem, temporada |

A tela **Mapa de funcionalidades** mostra o que funciona, o que é parcial e o que depende de integração.

## Limites desta versão

- Os dados ficam no `localStorage` do navegador. Não há login nem compartilhamento entre pessoas. Os perfis organizam o menu, mas não protegem os dados.
- Não emite documentos fiscais, não transmite ao eSocial ou SPED, não registra boletos e não envia WhatsApp.
- INSS e IRRF usam as tabelas de 2026 (`src/lib/fiscal.ts`). Atualize o INSS quando sair a portaria de 2027.
- Os cálculos servem para conferência e não substituem o contador.

## Rodar

```bash
npm install
npm run dev
npm test
npm run build
```

As regras ficam em `src/lib` (sem interface, cobertas por `test/`), as telas em `src/paginas` e as cores no início de `src/estilo.css`.

Desenvolvido por DomDevLabs, domdevlabs@gmail.com
