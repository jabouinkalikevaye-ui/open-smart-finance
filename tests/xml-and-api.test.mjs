import test from 'node:test';
import assert from 'node:assert/strict';
import { parseElectronicInvoiceXml, yuanStringToCents } from '../packages/invoice-tax/src/xml-parser.mjs';
import { createFinanceServer } from '../apps/api/src/server.mjs';

test('yuanStringToCents converts decimal strings cleanly without float precision drift', () => {
  assert.equal(yuanStringToCents('19.99'), 1999);
  assert.equal(yuanStringToCents('1,060.00'), 106000);
  assert.equal(yuanStringToCents('0.1'), 10);
  assert.equal(yuanStringToCents('-25.50'), -2550);
});

test('parseElectronicInvoiceXml parses standard China EInvoice XML accurately', () => {
  const sampleXml = `
    <EInvoice>
      <TaxSupervisionInfo>
        <InvoiceNumber>26312000000112233445</InvoiceNumber>
        <IssueTime>2026-12-27 10:30:00</IssueTime>
      </TaxSupervisionInfo>
      <EInvoiceData>
        <SellerInformation><SellerName>测试供应商有限公司</SellerName></SellerInformation>
        <BuyerInformation><BuyerName>共建科技有限公司</BuyerName></BuyerInformation>
        <BasicInformation>
          <TotalAmWithoutTax>1999.00</TotalAmWithoutTax>
          <TotalTaxAm>119.94</TotalTaxAm>
          <TotalTax-includedAmount>2118.94</TotalTax-includedAmount>
          <TaxRate>6%</TaxRate>
        </BasicInformation>
      </EInvoiceData>
    </EInvoice>
  `;
  const parsed = parseElectronicInvoiceXml(sampleXml, { direction: 'input' });
  assert.equal(parsed.invoiceNo, '26312000000112233445');
  assert.equal(parsed.issueDate, '2026-12-27');
  assert.equal(parsed.amountExclTaxCents, 199900);
  assert.equal(parsed.taxCents, 11994);
  assert.equal(parsed.totalCents, 211894);
  assert.equal(parsed.taxRate, 0.06);
});

test('Finance HTTP API ingests XML invoice, drafts via AI, approves, posts, and balances statements', async () => {
  const app = await createFinanceServer({ port: 0 });
  try {
    // 1. Seed demo data
    const seeded = await fetch(`${app.origin}/api/demo/seed`, { method: 'POST' }).then(r => r.json());
    assert.equal(seeded.trialBalance.balanced, true);
    assert.equal(seeded.vouchers.length, 3); // 1 posted capital + 2 AI drafts

    // 2. Ingest XML invoice
    const xml = `<EInvoice><TaxSupervisionInfo><InvoiceNumber>26312000000999888777</InvoiceNumber><IssueTime>2026-12-27</IssueTime></TaxSupervisionInfo><EInvoiceData><SellerInformation><SellerName>算力中心</SellerName></SellerInformation><BuyerInformation><BuyerName>共建科技</BuyerName></BuyerInformation><BasicInformation><TotalAmWithoutTax>1000.00</TotalAmWithoutTax><TotalTaxAm>60.00</TotalTaxAm><TotalTax-includedAmount>1060.00</TotalTax-includedAmount><TaxRate>0.06</TaxRate></BasicInformation></EInvoiceData></EInvoice>`;
    const ingested = await fetch(`${app.origin}/api/invoices/ingest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ xml, direction: 'input' })
    }).then(r => r.json());
    assert.equal(ingested.draft.status, 'DRAFT');

    // 3. Approve and post
    await fetch(`${app.origin}/api/vouchers/${ingested.draft.id}/approve`, { method: 'POST', body: '{}' });
    const posted = await fetch(`${app.origin}/api/vouchers/${ingested.draft.id}/post`, { method: 'POST', body: '{}' }).then(r => r.json());
    assert.equal(posted.voucher.status, 'POSTED');
    assert.equal(posted.overview.statements.balanceSheet.equationBalanced, true);

    // 4. Web workbench HTML renders
    const html = await fetch(`${app.origin}/`).then(r => r.text());
    assert.match(html, /Open Smart Finance/);
  } finally {
    await app.close();
  }
});
