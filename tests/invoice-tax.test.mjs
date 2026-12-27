import test from 'node:test';
import assert from 'node:assert/strict';
import { LedgerEngine } from '../packages/ledger-core/src/index.mjs';
import { InvoiceTaxEngine } from '../packages/invoice-tax/src/index.mjs';

test('InvoiceTaxEngine blocks duplicate invoices, validates VAT, and generates balanced vouchers', () => {
  const tax = new InvoiceTaxEngine();
  const ledger = new LedgerEngine();

  // Ingest input VAT invoice (6% service fee: 1000.00 + 60.00 = 1060.00)
  const invIn = tax.ingestInvoice({
    invoiceNo: '26312000000123456789',
    direction: 'input',
    issueDate: '2026-12-10',
    sellerName: '示例云服务有限公司',
    buyerName: '共建科技有限公司',
    taxRate: 0.06,
    amountExclTaxCents: 100000,
    taxCents: 6000,
    totalCents: 106000
  });
  assert.equal(invIn.warnings.length, 0);

  // Duplicate invoice must be blocked
  assert.throws(() => tax.ingestInvoice({ ...invIn }), /防重报拦截/);

  // Ingest output VAT invoice (13% product sale: 5000.00 + 650.00 = 5650.00)
  tax.ingestInvoice({
    invoiceNo: '26312000000987654321',
    direction: 'output',
    issueDate: '2026-12-15',
    sellerName: '共建科技有限公司',
    buyerName: '示例客户公司',
    taxRate: 0.13,
    amountExclTaxCents: 500000,
    taxCents: 65000,
    totalCents: 565000
  });

  const vat = tax.vatSummary({ period: '2026-12' });
  assert.equal(vat.inputTaxCents, 6000);
  assert.equal(vat.outputTaxCents, 65000);
  assert.equal(vat.netVatPayableCents, 59000);

  const vIn = ledger.createDraftVoucher(tax.toVoucherDraftInput('26312000000123456789'));
  const vOut = ledger.createDraftVoucher(tax.toVoucherDraftInput('26312000000987654321'));
  assert.equal(vIn.status, 'DRAFT');
  assert.equal(vOut.status, 'DRAFT');
  assert.equal(vIn.totalDebitCents, 106000);
  assert.equal(vOut.totalDebitCents, 565000);
});
