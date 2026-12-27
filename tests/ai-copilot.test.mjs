import test from 'node:test';
import assert from 'node:assert/strict';
import { LedgerEngine } from '../packages/ledger-core/src/index.mjs';
import { InvoiceTaxEngine } from '../packages/invoice-tax/src/index.mjs';
import { FinanceCopilot } from '../packages/ai-copilot/src/index.mjs';

test('FinanceCopilot drafts traceable vouchers and strictly blocks AI direct posting', () => {
  const ledger = new LedgerEngine();
  const invoiceTax = new InvoiceTaxEngine();
  const copilot = new FinanceCopilot({ ledger, invoiceTax });

  invoiceTax.ingestInvoice({
    invoiceNo: '26312000000555555555',
    direction: 'input',
    issueDate: '2026-12-20',
    sellerName: '示例差旅服务公司',
    buyerName: '共建科技有限公司',
    taxRate: 0.06,
    amountExclTaxCents: 200000,
    taxCents: 12000,
    totalCents: 212000
  });

  const draft = copilot.callTool('draft_voucher_from_invoice', {
    invoiceNo: '26312000000555555555',
    confidence: 0.97,
    reasoning: '差旅服务费匹配管理费用与6%进项税'
  });
  assert.equal(draft.status, 'DRAFT');
  assert.equal(draft.metadata.aiSuggested, true);
  assert.equal(draft.metadata.sourceInvoiceNo, '26312000000555555555');

  // AI must NEVER be allowed to approve or post directly
  assert.throws(() => copilot.callTool('post_voucher', { voucherId: draft.id }), /安全策略拦截/);
  assert.throws(() => copilot.callTool('approve_voucher', { voucherId: draft.id }), /安全策略拦截/);

  // Human approves and posts
  ledger.approveVoucher(draft.id, 'human-reviewer');
  ledger.postVoucher(draft.id, 'human-accountant');
  const tb = copilot.callTool('query_trial_balance', { period: '2026-12' });
  assert.equal(tb.balanced, true);
});
