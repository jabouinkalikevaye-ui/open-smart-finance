/**
 * AI Financial Copilot & MCP Tool Adapter.
 * Enforces strict human-in-the-loop governance: AI can query ledgers and draft
 * vouchers with source evidence, but can NEVER approve or post vouchers directly.
 */
export const AI_COPILOT_TOOLS = [
  {
    name: 'query_trial_balance',
    description: '查询指定会计期间的科目余额表（只读）',
    readOnly: true
  },
  {
    name: 'query_financial_statements',
    description: '查询资产负债表与利润表试算汇总（只读）',
    readOnly: true
  },
  {
    name: 'draft_voucher_from_invoice',
    description: '根据已验真的数电票生成待人工复核的草稿凭证（仅限 DRAFT，不可直接过账）',
    readOnly: false
  },
  {
    name: 'check_vat_summary',
    description: '统计指定期间的进销项增值税与应纳税额/留抵税额（只读）',
    readOnly: true
  }
];

export class FinanceCopilot {
  constructor({ ledger, invoiceTax }) {
    this.ledger = ledger;
    this.invoiceTax = invoiceTax;
  }

  listTools() {
    return structuredClone(AI_COPILOT_TOOLS);
  }

  callTool(name, args = {}) {
    if (name === 'approve_voucher' || name === 'post_voucher' || name === 'delete_voucher') {
      throw new Error('安全策略拦截：AI 财务助手禁止直接审核、过账或删除凭证，必须由人工复核执行');
    }
    if (name === 'query_trial_balance') {
      return this.ledger.trialBalance({ period: args.period || null });
    }
    if (name === 'query_financial_statements') {
      return this.ledger.financialStatements({ period: args.period || null });
    }
    if (name === 'check_vat_summary') {
      return this.invoiceTax.vatSummary({ period: args.period || null });
    }
    if (name === 'draft_voucher_from_invoice') {
      const draftInput = this.invoiceTax.toVoucherDraftInput(args.invoiceNo, { createdBy: 'ai-copilot' });
      draftInput.metadata = {
        ...draftInput.metadata,
        aiSuggested: true,
        confidence: typeof args.confidence === 'number' ? args.confidence : 0.95,
        reasoning: String(args.reasoning || '根据数电票结构化信息自动匹配科目与税额')
      };
      return this.ledger.createDraftVoucher(draftInput);
    }
    throw new Error(`未知的财务助手工具: ${name}`);
  }
}
