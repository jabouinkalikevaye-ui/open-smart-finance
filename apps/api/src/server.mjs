import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { LedgerEngine } from '../../../packages/ledger-core/src/index.mjs';
import { InvoiceTaxEngine } from '../../../packages/invoice-tax/src/index.mjs';
import { parseElectronicInvoiceXml } from '../../../packages/invoice-tax/src/xml-parser.mjs';
import { FinanceCopilot } from '../../../packages/ai-copilot/src/index.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webIndexPath = path.resolve(__dirname, '../../web/index.html');

async function readJson(req, maxBytes = 2 * 1024 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > maxBytes) throw Object.assign(new Error('请求体超出限制'), { status: 413 });
    chunks.push(c);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw Object.assign(new Error('无效的 JSON 请求体'), { status: 400 });
  }
}

function sendJson(res, data, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

export async function createFinanceServer({ port = Number(process.env.PORT || 43210), host = '127.0.0.1' } = {}) {
  const ledger = new LedgerEngine({ bookName: 'Open Smart Finance 演示账套' });
  const invoiceTax = new InvoiceTaxEngine();
  const copilot = new FinanceCopilot({ ledger, invoiceTax });

  const overview = (period = null) => ({
    bookName: ledger.bookName,
    currency: ledger.currency,
    trialBalance: ledger.trialBalance({ period }),
    statements: ledger.financialStatements({ period }),
    vatSummary: invoiceTax.vatSummary({ period }),
    vouchers: [...ledger.vouchers.values()].reverse(),
    invoices: [...invoiceTax.invoices.values()].reverse(),
    auditLog: [...ledger.auditLog].reverse().slice(0, 50),
    copilotTools: copilot.listTools()
  });

  const server = http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    const url = new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`);
    const parts = url.pathname.split('/').filter(Boolean);

    try {
      if (url.pathname === '/' && req.method === 'GET') {
        const html = await fs.readFile(webIndexPath, 'utf8');
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(html);
      }

      if (url.pathname === '/api/overview' && req.method === 'GET') {
        const period = url.searchParams.get('period') || null;
        return sendJson(res, overview(period));
      }

      if (url.pathname === '/api/demo/seed' && req.method === 'POST') {
        if (ledger.vouchers.size === 0) {
          const cap = ledger.createDraftVoucher({
            date: '2026-12-01',
            summary: '股东实缴注册资本',
            lines: [
              { accountCode: '1002', summary: '银行入账', debitCents: 50000000, creditCents: 0 },
              { accountCode: '4001', summary: '实收资本', debitCents: 0, creditCents: 50000000 }
            ],
            createdBy: 'demo-init'
          });
          ledger.approveVoucher(cap.id, '财务主管');
          ledger.postVoucher(cap.id, '总账会计');
        }
        const sampleIn = '26312000000880011001';
        const sampleOut = '26312000000880022002';
        if (!invoiceTax.invoices.has(sampleIn)) {
          invoiceTax.ingestInvoice({
            invoiceNo: sampleIn,
            direction: 'input',
            issueDate: '2026-12-10',
            sellerName: '云算力基础设施有限公司',
            buyerName: '共建智能科技有限公司',
            taxRate: 0.06,
            amountExclTaxCents: 1000000,
            taxCents: 60000,
            totalCents: 1060000,
            categoryAccountCode: '6602'
          });
          copilot.callTool('draft_voucher_from_invoice', {
            invoiceNo: sampleIn,
            confidence: 0.96,
            reasoning: '识别为云服务进项专票（6%），建议计入管理费用并抵扣进项税额'
          });
        }
        if (!invoiceTax.invoices.has(sampleOut)) {
          invoiceTax.ingestInvoice({
            invoiceNo: sampleOut,
            direction: 'output',
            issueDate: '2026-12-18',
            sellerName: '共建智能科技有限公司',
            buyerName: '华东制造集团股份有限公司',
            taxRate: 0.13,
            amountExclTaxCents: 3000000,
            taxCents: 390000,
            totalCents: 3390000,
            categoryAccountCode: '6001'
          });
          copilot.callTool('draft_voucher_from_invoice', {
            invoiceNo: sampleOut,
            confidence: 0.98,
            reasoning: '识别为产品销售销项专票（13%），建议确认主营业务收入与销项税额'
          });
        }
        return sendJson(res, overview(), 201);
      }

      if (url.pathname === '/api/invoices/ingest' && req.method === 'POST') {
        const body = await readJson(req);
        const parsed = body.xml
          ? parseElectronicInvoiceXml(body.xml, {
              direction: body.direction || 'input',
              categoryAccountCode: body.categoryAccountCode,
              settlementAccountCode: body.settlementAccountCode
            })
          : body;
        const invoice = invoiceTax.ingestInvoice(parsed);
        let draft = null;
        if (body.autoDraft !== false) {
          draft = copilot.callTool('draft_voucher_from_invoice', {
            invoiceNo: invoice.invoiceNo,
            confidence: 0.95,
            reasoning: body.xml ? '数电票 XML 自动解析并生成待复核草稿凭证' : '结构化发票自动生成待复核草稿凭证'
          });
        }
        return sendJson(res, { invoice, draft, overview: overview() }, 201);
      }

      if (parts[0] === 'api' && parts[1] === 'vouchers' && parts[2]) {
        const voucherId = parts[2];
        const action = parts[3];
        const body = await readJson(req);
        if (action === 'approve' && req.method === 'POST') {
          const voucher = ledger.approveVoucher(voucherId, body.actor || '财务复核员');
          return sendJson(res, { voucher, overview: overview() });
        }
        if (action === 'post' && req.method === 'POST') {
          const voucher = ledger.postVoucher(voucherId, body.actor || '总账会计');
          return sendJson(res, { voucher, overview: overview() });
        }
        if (action === 'reverse' && req.method === 'POST') {
          const voucher = ledger.reverseVoucher(voucherId, {
            date: body.date,
            actor: body.actor || '总账会计',
            reason: body.reason || '红字冲销'
          });
          return sendJson(res, { voucher, overview: overview() }, 201);
        }
      }

      if (url.pathname === '/api/copilot/tool' && req.method === 'POST') {
        const body = await readJson(req);
        const result = copilot.callTool(body.name, body.args || {});
        return sendJson(res, { result, overview: overview() });
      }

      return sendJson(res, { error: '接口不存在' }, 404);
    } catch (err) {
      return sendJson(res, { error: err.message || '请求处理失败' }, err.status || 400);
    }
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, resolve);
  });
  const origin = `http://${host}:${server.address().port}`;
  return {
    server,
    origin,
    ledger,
    invoiceTax,
    copilot,
    close: () => new Promise(resolve => server.close(resolve))
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const app = await createFinanceServer();
  console.log(`Open Smart Finance Workbench ready: ${app.origin}`);
}
