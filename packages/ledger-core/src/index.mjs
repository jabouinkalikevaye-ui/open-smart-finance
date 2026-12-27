import { randomUUID } from 'node:crypto';
import { CAS_DEFAULT_ACCOUNTS } from './cas-coa.mjs';

export { CAS_DEFAULT_ACCOUNTS };

/**
 * Validate integer cents to strictly forbid binary floating-point drift.
 */
export function assertCents(value, fieldName = 'amountCents') {
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    throw new Error(`${fieldName} 必须为安全整数（以分为单位，禁止使用浮点数）`);
  }
  return value;
}

export class LedgerEngine {
  constructor({ accounts = CAS_DEFAULT_ACCOUNTS, currency = 'CNY', bookName = '默认账套' } = {}) {
    this.currency = currency;
    this.bookName = bookName;
    this.accounts = new Map();
    this.vouchers = new Map();
    this.auditLog = [];
    for (const acc of accounts) this.addAccount(acc);
  }

  addAccount({ code, name, category, normalBalance, parentCode = null }) {
    if (!code || !name) throw new Error('科目编码与名称不能为空');
    if (!['asset', 'liability', 'equity', 'cost', 'revenue', 'expense'].includes(category)) {
      throw new Error(`无效的科目大类: ${category}`);
    }
    if (!['debit', 'credit'].includes(normalBalance)) {
      throw new Error(`无效的余额方向: ${normalBalance}`);
    }
    if (this.accounts.has(code)) throw new Error(`科目编码已存在: ${code}`);
    const account = { code: String(code), name: String(name), category, normalBalance, parentCode };
    this.accounts.set(account.code, account);
    return account;
  }

  validateLines(lines) {
    if (!Array.isArray(lines) || lines.length < 2) {
      throw new Error('复式记账凭证至少需要两条分录');
    }
    let totalDebit = 0;
    let totalCredit = 0;
    const normalized = lines.map((line, index) => {
      const account = this.accounts.get(String(line.accountCode));
      if (!account) throw new Error(`第 ${index + 1} 行分录科目不存在: ${line.accountCode}`);
      const debitCents = assertCents(line.debitCents ?? 0, `第 ${index + 1} 行借方金额`);
      const creditCents = assertCents(line.creditCents ?? 0, `第 ${index + 1} 行贷方金额`);
      if (debitCents !== 0 && creditCents !== 0) {
        throw new Error(`第 ${index + 1} 行分录不能同时存在借方与贷方金额`);
      }
      if (debitCents === 0 && creditCents === 0) {
        throw new Error(`第 ${index + 1} 行分录借贷金额不能同时为 0`);
      }
      totalDebit += debitCents;
      totalCredit += creditCents;
      return {
        accountCode: account.code,
        accountName: account.name,
        summary: String(line.summary || '').trim(),
        debitCents,
        creditCents,
        auxiliary: line.auxiliary ? structuredClone(line.auxiliary) : null
      };
    });
    if (totalDebit !== totalCredit) {
      throw new Error(`借贷不平衡：借方 ${totalDebit} 分 != 贷方 ${totalCredit} 分`);
    }
    return { lines: normalized, totalDebit, totalCredit };
  }

  createDraftVoucher({ date, summary, lines, createdBy = 'system', metadata = {} }) {
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new Error('凭证日期格式必须为 YYYY-MM-DD');
    }
    const { lines: normalized, totalDebit, totalCredit } = this.validateLines(lines);
    const voucher = {
      id: `vch-${randomUUID()}`,
      date,
      period: date.slice(0, 7),
      summary: String(summary || '').trim() || '未命名凭证',
      status: 'DRAFT',
      currency: this.currency,
      lines: normalized,
      totalDebitCents: totalDebit,
      totalCreditCents: totalCredit,
      createdBy,
      createdAt: new Date().toISOString(),
      approvedBy: null,
      approvedAt: null,
      postedBy: null,
      postedAt: null,
      reversedByVoucherId: null,
      reversesVoucherId: metadata.reversesVoucherId || null,
      metadata: structuredClone(metadata)
    };
    this.vouchers.set(voucher.id, voucher);
    this.recordAudit('CREATE_DRAFT', voucher.id, createdBy, { totalDebitCents: totalDebit });
    return structuredClone(voucher);
  }

  approveVoucher(voucherId, approver) {
    if (!approver) throw new Error('审核人不能为空');
    const v = this.vouchers.get(voucherId);
    if (!v) throw new Error(`凭证不存在: ${voucherId}`);
    if (v.status !== 'DRAFT') throw new Error(`仅草稿凭证可审核，当前状态: ${v.status}`);
    v.status = 'APPROVED';
    v.approvedBy = approver;
    v.approvedAt = new Date().toISOString();
    this.recordAudit('APPROVE', voucherId, approver);
    return structuredClone(v);
  }

  postVoucher(voucherId, poster) {
    if (!poster) throw new Error('过账人不能为空');
    const v = this.vouchers.get(voucherId);
    if (!v) throw new Error(`凭证不存在: ${voucherId}`);
    if (v.status !== 'APPROVED') throw new Error(`仅已审核凭证可过账，当前状态: ${v.status}`);
    v.status = 'POSTED';
    v.postedBy = poster;
    v.postedAt = new Date().toISOString();
    this.recordAudit('POST', voucherId, poster);
    return structuredClone(v);
  }

  deleteVoucher(voucherId, actor) {
    const v = this.vouchers.get(voucherId);
    if (!v) throw new Error(`凭证不存在: ${voucherId}`);
    if (v.status === 'POSTED') {
      throw new Error('已过账凭证严禁物理删除，请使用红字冲销 (reverseVoucher)');
    }
    this.vouchers.delete(voucherId);
    this.recordAudit('DELETE_DRAFT', voucherId, actor || 'unknown');
    return { deleted: true, voucherId };
  }

  reverseVoucher(voucherId, { date, actor = 'accountant', reason = '红字冲销' } = {}) {
    const original = this.vouchers.get(voucherId);
    if (!original) throw new Error(`凭证不存在: ${voucherId}`);
    if (original.status !== 'POSTED') throw new Error('仅已过账凭证可发起红字冲销');
    if (original.reversedByVoucherId) throw new Error('该凭证已冲销，不可重复冲销');

    const redLines = original.lines.map(l => ({
      accountCode: l.accountCode,
      summary: `[红字冲销] ${l.summary || original.summary}`,
      debitCents: -l.debitCents,
      creditCents: -l.creditCents,
      auxiliary: l.auxiliary
    }));
    const draft = this.createDraftVoucher({
      date: date || original.date,
      summary: `冲销凭证 ${original.id}：${reason}`,
      lines: redLines,
      createdBy: actor,
      metadata: { reversesVoucherId: original.id, reason }
    });
    this.approveVoucher(draft.id, actor);
    const posted = this.postVoucher(draft.id, actor);
    original.reversedByVoucherId = posted.id;
    this.recordAudit('REVERSE', original.id, actor, { reversalVoucherId: posted.id, reason });
    return posted;
  }

  trialBalance({ period = null } = {}) {
    const buckets = new Map();
    for (const acc of this.accounts.values()) {
      buckets.set(acc.code, {
        code: acc.code,
        name: acc.name,
        category: acc.category,
        normalBalance: acc.normalBalance,
        debitCents: 0,
        creditCents: 0,
        endingBalanceCents: 0
      });
    }
    for (const v of this.vouchers.values()) {
      if (v.status !== 'POSTED') continue;
      if (period && v.period !== period) continue;
      for (const line of v.lines) {
        const b = buckets.get(line.accountCode);
        b.debitCents += line.debitCents;
        b.creditCents += line.creditCents;
      }
    }
    const rows = [];
    let sumDebitCents = 0;
    let sumCreditCents = 0;
    for (const row of buckets.values()) {
      if (row.debitCents === 0 && row.creditCents === 0) continue;
      row.endingBalanceCents = row.normalBalance === 'debit'
        ? row.debitCents - row.creditCents
        : row.creditCents - row.debitCents;
      sumDebitCents += row.debitCents;
      sumCreditCents += row.creditCents;
      rows.push(row);
    }
    rows.sort((a, b) => a.code.localeCompare(b.code));
    return {
      period: period || 'ALL',
      balanced: sumDebitCents === sumCreditCents,
      sumDebitCents,
      sumCreditCents,
      rows
    };
  }

  financialStatements({ period = null } = {}) {
    const tb = this.trialBalance({ period });
    const sumByCategory = cat => tb.rows
      .filter(r => r.category === cat)
      .reduce((acc, r) => acc + (r.normalBalance === 'debit' ? r.debitCents - r.creditCents : r.creditCents - r.debitCents), 0);

    // Assets have normal debit except contra-assets like 1602 (normal credit)
    const assetsCents = tb.rows
      .filter(r => r.category === 'asset')
      .reduce((acc, r) => acc + (r.debitCents - r.creditCents), 0);
    const liabilitiesCents = tb.rows
      .filter(r => r.category === 'liability')
      .reduce((acc, r) => acc + (r.creditCents - r.debitCents), 0);
    const equityCents = tb.rows
      .filter(r => r.category === 'equity')
      .reduce((acc, r) => acc + (r.creditCents - r.debitCents), 0);
    const revenueCents = sumByCategory('revenue');
    const expenseCents = sumByCategory('expense') + sumByCategory('cost');
    const netProfitCents = revenueCents - expenseCents;

    return {
      period: tb.period,
      incomeStatement: { revenueCents, expenseCents, netProfitCents },
      balanceSheet: {
        assetsCents,
        liabilitiesCents,
        equityWithProfitCents: equityCents + netProfitCents,
        equationBalanced: assetsCents === liabilitiesCents + equityCents + netProfitCents
      }
    };
  }

  recordAudit(action, voucherId, actor, detail = {}) {
    this.auditLog.push({
      id: `aud-${randomUUID()}`,
      at: new Date().toISOString(),
      action,
      voucherId,
      actor,
      detail
    });
  }
}
