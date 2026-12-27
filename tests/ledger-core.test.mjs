import test from 'node:test';
import assert from 'node:assert/strict';
import { LedgerEngine } from '../packages/ledger-core/src/index.mjs';

test('LedgerEngine enforces double-entry balance and integer cents', () => {
  const ledger = new LedgerEngine();

  // Reject unbalanced voucher
  assert.throws(() => {
    ledger.createDraftVoucher({
      date: '2026-12-01',
      summary: '不平衡凭证',
      lines: [
        { accountCode: '1002', debitCents: 10000, creditCents: 0 },
        { accountCode: '6001', debitCents: 0, creditCents: 9999 }
      ]
    });
  }, /借贷不平衡/);

  // Reject floating-point amount
  assert.throws(() => {
    ledger.createDraftVoucher({
      date: '2026-12-01',
      summary: '浮点金额',
      lines: [
        { accountCode: '1002', debitCents: 10.5, creditCents: 0 },
        { accountCode: '6001', debitCents: 0, creditCents: 10.5 }
      ]
    });
  }, /安全整数/);
});

test('LedgerEngine supports full lifecycle, blocks deleting posted vouchers, and balances statements after red-ink reversal', () => {
  const ledger = new LedgerEngine();

  // Capital injection: 100,000.00 CNY
  const cap = ledger.createDraftVoucher({
    date: '2026-12-01',
    summary: '股东注资',
    lines: [
      { accountCode: '1002', debitCents: 10000000, creditCents: 0 },
      { accountCode: '4001', debitCents: 0, creditCents: 10000000 }
    ]
  });
  ledger.approveVoucher(cap.id, 'reviewer-1');
  ledger.postVoucher(cap.id, 'chief-accountant');

  // Cannot delete posted voucher
  assert.throws(() => ledger.deleteVoucher(cap.id, 'attacker'), /严禁物理删除/);

  // Mistaken expense entry: 500.00 CNY
  const errExp = ledger.createDraftVoucher({
    date: '2026-12-02',
    summary: '误记办公费',
    lines: [
      { accountCode: '6602', debitCents: 50000, creditCents: 0 },
      { accountCode: '1002', debitCents: 0, creditCents: 50000 }
    ]
  });
  ledger.approveVoucher(errExp.id, 'reviewer-1');
  ledger.postVoucher(errExp.id, 'chief-accountant');

  // Red-ink reversal restores balances cleanly
  const rev = ledger.reverseVoucher(errExp.id, { date: '2026-12-03', actor: 'chief-accountant', reason: '重复入账冲销' });
  assert.equal(rev.status, 'POSTED');

  const tb = ledger.trialBalance({ period: '2026-12' });
  assert.equal(tb.balanced, true);

  const fs = ledger.financialStatements({ period: '2026-12' });
  assert.equal(fs.balanceSheet.assetsCents, 10000000);
  assert.equal(fs.balanceSheet.equationBalanced, true);
  assert.equal(fs.incomeStatement.netProfitCents, 0);
});
