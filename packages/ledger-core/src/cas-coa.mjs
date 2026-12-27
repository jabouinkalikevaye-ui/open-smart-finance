// China Accounting Standards (CAS) core Chart of Accounts template.
// Normal balance: 'debit' for assets/costs/expenses, 'credit' for liabilities/equity/revenue.
export const CAS_DEFAULT_ACCOUNTS = [
  // 资产类 (Assets)
  { code: '1001', name: '库存现金', category: 'asset', normalBalance: 'debit' },
  { code: '1002', name: '银行存款', category: 'asset', normalBalance: 'debit' },
  { code: '1122', name: '应收账款', category: 'asset', normalBalance: 'debit' },
  { code: '1123', name: '预付账款', category: 'asset', normalBalance: 'debit' },
  { code: '1221', name: '其他应收款', category: 'asset', normalBalance: 'debit' },
  { code: '1403', name: '原材料', category: 'asset', normalBalance: 'debit' },
  { code: '1405', name: '库存商品', category: 'asset', normalBalance: 'debit' },
  { code: '1601', name: '固定资产', category: 'asset', normalBalance: 'debit' },
  { code: '1602', name: '累计折旧', category: 'asset', normalBalance: 'credit' },

  // 负债类 (Liabilities)
  { code: '2001', name: '短期借款', category: 'liability', normalBalance: 'credit' },
  { code: '2202', name: '应付账款', category: 'liability', normalBalance: 'credit' },
  { code: '2203', name: '预收账款', category: 'liability', normalBalance: 'credit' },
  { code: '2211', name: '应付职工薪酬', category: 'liability', normalBalance: 'credit' },
  { code: '2221', name: '应交税费', category: 'liability', normalBalance: 'credit' },
  { code: '222101', name: '应交税费—应交增值税（进项税额）', category: 'liability', normalBalance: 'debit', parentCode: '2221' },
  { code: '222102', name: '应交税费—应交增值税（销项税额）', category: 'liability', normalBalance: 'credit', parentCode: '2221' },
  { code: '2241', name: '其他应付款', category: 'liability', normalBalance: 'credit' },

  // 所有者权益类 (Equity)
  { code: '4001', name: '实收资本', category: 'equity', normalBalance: 'credit' },
  { code: '4103', name: '本年利润', category: 'equity', normalBalance: 'credit' },
  { code: '4104', name: '利润分配', category: 'equity', normalBalance: 'credit' },

  // 成本类 (Cost)
  { code: '5001', name: '生产成本', category: 'cost', normalBalance: 'debit' },

  // 损益类 (Revenue & Expenses)
  { code: '6001', name: '主营业务收入', category: 'revenue', normalBalance: 'credit' },
  { code: '6051', name: '其他业务收入', category: 'revenue', normalBalance: 'credit' },
  { code: '6401', name: '主营业务成本', category: 'expense', normalBalance: 'debit' },
  { code: '6403', name: '税金及附加', category: 'expense', normalBalance: 'debit' },
  { code: '6601', name: '销售费用', category: 'expense', normalBalance: 'debit' },
  { code: '6602', name: '管理费用', category: 'expense', normalBalance: 'debit' },
  { code: '6603', name: '财务费用', category: 'expense', normalBalance: 'debit' },
  { code: '6801', name: '所得税费用', category: 'expense', normalBalance: 'debit' }
];
