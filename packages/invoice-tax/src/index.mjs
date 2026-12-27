import { assertCents } from '../../ledger-core/src/index.mjs';

const VALID_VAT_RATES = new Set([0, 0.01, 0.03, 0.05, 0.06, 0.09, 0.13]);

export class InvoiceTaxEngine {
  constructor() {
    this.invoices = new Map();
  }

  /**
   * Register and validate a structured China full-electronic invoice (数电票).
   */
  ingestInvoice(invoice) {
    const invoiceNo = String(invoice?.invoiceNo || '').trim();
    if (!invoiceNo) throw new Error('发票号码不能为空');
    if (this.invoices.has(invoiceNo)) {
      throw new Error(`检测到重复发票号码（防重报拦截）：${invoiceNo}`);
    }
    const direction = invoice.direction; // 'input' (进项) | 'output' (销项)
    if (!['input', 'output'].includes(direction)) {
      throw new Error('发票方向必须为 input（进项）或 output（销项）');
    }
    const issueDate = String(invoice.issueDate || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(issueDate)) {
      throw new Error('开票日期格式必须为 YYYY-MM-DD');
    }
    const amountExclTaxCents = assertCents(invoice.amountExclTaxCents, '不含税金额');
    const taxCents = assertCents(invoice.taxCents, '税额');
    const totalCents = assertCents(invoice.totalCents, '价税合计');
    if (amountExclTaxCents <= 0 || taxCents < 0 || totalCents <= 0) {
      throw new Error('发票金额必须为正数，税额不可为负');
    }
    if (amountExclTaxCents + taxCents !== totalCents) {
      throw new Error(`价税合计校验失败：不含税 ${amountExclTaxCents} + 税额 ${taxCents} != 合计 ${totalCents}`);
    }
    const taxRate = Number(invoice.taxRate);
    if (!VALID_VAT_RATES.has(taxRate)) {
      throw new Error(`非常规增值税税率：${taxRate}（常见税率：0/1%/3%/5%/6%/9%/13%）`);
    }
    const expectedTax = Math.round(amountExclTaxCents * taxRate);
    const warnings = [];
    if (Math.abs(expectedTax - taxCents) > 2) {
      warnings.push(`税额偏差提醒：按 ${(taxRate * 100).toFixed(0)}% 测算应为 ${expectedTax} 分，票面为 ${taxCents} 分`);
    }

    const record = {
      invoiceNo,
      direction,
      issueDate,
      period: issueDate.slice(0, 7),
      sellerName: String(invoice.sellerName || '').trim(),
      buyerName: String(invoice.buyerName || '').trim(),
      taxRate,
      amountExclTaxCents,
      taxCents,
      totalCents,
      categoryAccountCode: invoice.categoryAccountCode || (direction === 'input' ? '6602' : '6001'),
      settlementAccountCode: invoice.settlementAccountCode || '1002',
      warnings
    };
    this.invoices.set(invoiceNo, record);
    return structuredClone(record);
  }

  /**
   * Build balanced double-entry voucher lines from a validated invoice.
   */
  toVoucherDraftInput(invoiceNo, { createdBy = 'invoice-engine' } = {}) {
    const inv = this.invoices.get(invoiceNo);
    if (!inv) throw new Error(`发票不存在: ${invoiceNo}`);

    if (inv.direction === 'input') {
      const lines = [
        { accountCode: inv.categoryAccountCode, summary: `进项发票 ${inv.invoiceNo} - ${inv.sellerName}`, debitCents: inv.amountExclTaxCents, creditCents: 0 }
      ];
      if (inv.taxCents > 0) {
        lines.push({ accountCode: '222101', summary: `进项税额 ${inv.invoiceNo}`, debitCents: inv.taxCents, creditCents: 0 });
      }
      lines.push({ accountCode: inv.settlementAccountCode, summary: `支付款项 ${inv.sellerName}`, debitCents: 0, creditCents: inv.totalCents });
      return {
        date: inv.issueDate,
        summary: `进项发票入账（${inv.sellerName || inv.invoiceNo}）`,
        lines,
        createdBy,
        metadata: { sourceInvoiceNo: inv.invoiceNo, direction: 'input' }
      };
    }

    // Output VAT invoice
    const lines = [
      { accountCode: inv.settlementAccountCode, summary: `销项收款 ${inv.buyerName}`, debitCents: inv.totalCents, creditCents: 0 },
      { accountCode: inv.categoryAccountCode, summary: `销项收入 ${inv.invoiceNo}`, debitCents: 0, creditCents: inv.amountExclTaxCents }
    ];
    if (inv.taxCents > 0) {
      lines.push({ accountCode: '222102', summary: `销项税额 ${inv.invoiceNo}`, debitCents: 0, creditCents: inv.taxCents });
    }
    return {
      date: inv.issueDate,
      summary: `销项发票确认收入（${inv.buyerName || inv.invoiceNo}）`,
      lines,
      createdBy,
      metadata: { sourceInvoiceNo: inv.invoiceNo, direction: 'output' }
    };
  }

  vatSummary({ period = null } = {}) {
    let inputTaxCents = 0;
    let outputTaxCents = 0;
    let inputBaseCents = 0;
    let outputBaseCents = 0;
    for (const inv of this.invoices.values()) {
      if (period && inv.period !== period) continue;
      if (inv.direction === 'input') {
        inputBaseCents += inv.amountExclTaxCents;
        inputTaxCents += inv.taxCents;
      } else {
        outputBaseCents += inv.amountExclTaxCents;
        outputTaxCents += inv.taxCents;
      }
    }
    const netVatPayableCents = Math.max(0, outputTaxCents - inputTaxCents);
    const excessInputCreditCents = Math.max(0, inputTaxCents - outputTaxCents);
    return {
      period: period || 'ALL',
      inputBaseCents,
      inputTaxCents,
      outputBaseCents,
      outputTaxCents,
      netVatPayableCents,
      excessInputCreditCents
    };
  }
}
