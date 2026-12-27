/**
 * Zero-dependency parser for China Full-Electronic Invoice (数电票 / EInvoice) XML.
 * Converts decimal yuan strings directly into integer cents without floating-point drift.
 */

export function yuanStringToCents(raw, fieldName = '金额') {
  const s = String(raw ?? '').trim().replace(/,/g, '');
  const m = /^(-?)(\d+)(?:\.(\d{1,4}))?$/.exec(s);
  if (!m) throw new Error(`${fieldName}格式无效: ${raw}`);
  const sign = m[1] === '-' ? -1 : 1;
  const whole = Number(m[2]);
  const fracRaw = (m[3] || '').padEnd(2, '0');
  // Round half-up only if more than 2 decimals (rare in tax lines)
  const fracTwo = Number(fracRaw.slice(0, 2));
  const roundUp = fracRaw.length > 2 && Number(fracRaw[2]) >= 5 ? 1 : 0;
  const cents = sign * (whole * 100 + fracTwo + roundUp);
  if (!Number.isSafeInteger(cents)) throw new Error(`${fieldName}超出安全整数范围`);
  return cents;
}

function readTag(xml, names) {
  for (const name of names) {
    const re = new RegExp(`<${name}[^>]*>\\s*([^<]*?)\\s*</${name}>`, 'i');
    const m = re.exec(xml);
    if (m && m[1].trim() !== '') return m[1].trim();
  }
  return '';
}

export function parseElectronicInvoiceXml(xmlText, { direction = 'input', categoryAccountCode, settlementAccountCode } = {}) {
  const xml = String(xmlText || '').trim();
  if (!xml.startsWith('<')) throw new Error('无效的数电票 XML 内容');

  const invoiceNo = readTag(xml, ['InvoiceNumber', 'EIid', 'Fphm']);
  const issueTimeRaw = readTag(xml, ['IssueTime', 'Kprq']);
  const issueDateMatch = /(\d{4}-\d{2}-\d{2})/.exec(issueTimeRaw);
  const issueDate = issueDateMatch ? issueDateMatch[1] : '';

  const sellerName = readTag(xml, ['SellerName', 'Xsfmc']);
  const buyerName = readTag(xml, ['BuyerName', 'Gmfmc']);

  const amountStr = readTag(xml, ['TotalAmWithoutTax', 'Hjje']);
  const taxStr = readTag(xml, ['TotalTaxAm', 'Hjse']);
  const totalStr = readTag(xml, ['TotalTax-includedAmount', 'Jshj']);
  const taxRateStr = readTag(xml, ['TaxRate', 'Slv']);

  if (!invoiceNo) throw new Error('XML 中缺少发票号码 (InvoiceNumber / Fphm)');
  if (!issueDate) throw new Error('XML 中缺少开票日期 (IssueTime / Kprq)');
  if (!amountStr || !totalStr) throw new Error('XML 中缺少不含税金额或价税合计字段');

  const amountExclTaxCents = yuanStringToCents(amountStr, '不含税金额');
  const taxCents = taxStr ? yuanStringToCents(taxStr, '税额') : 0;
  const totalCents = yuanStringToCents(totalStr, '价税合计');

  let taxRate = 0;
  if (taxRateStr) {
    taxRate = taxRateStr.endsWith('%')
      ? Number(taxRateStr.slice(0, -1)) / 100
      : Number(taxRateStr);
  } else if (amountExclTaxCents > 0 && taxCents > 0) {
    taxRate = Number((taxCents / amountExclTaxCents).toFixed(2));
  }

  return {
    invoiceNo,
    direction,
    issueDate,
    sellerName,
    buyerName,
    taxRate,
    amountExclTaxCents,
    taxCents,
    totalCents,
    ...(categoryAccountCode ? { categoryAccountCode } : {}),
    ...(settlementAccountCode ? { settlementAccountCode } : {})
  };
}
