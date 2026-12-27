# Open Smart Finance · 全方位智能化财务系统（开源社区版）

> **Open Core 开源共建计划**：本仓库是 **Open Smart Finance 开源社区版与标准协议共创平台**，向所有财务专家、开发者与 AI 工程师开放基础复式记账内核、数电票解析规范与社区 RFC 共建；企业级私有核心模块（多主体合并、深度税务风控库、多 Agent 商业编排）将在打磨成熟并完成企业验证后按阶段反哺开源社区。

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Contributions Welcome](https://img.shields.io/badge/contributions-welcome-brightgreen.svg)](CONTRIBUTING.md)

---

## 一、项目愿景

传统财务软件往往停留在“事后记账、手工对账、孤岛报表”阶段。**Open Smart Finance** 的目标是以 **严谨的复式记账内核 + 模块化业财引擎 + 可审计的 AI Agent 协同层**，覆盖企业财务全生命周期：

- **核算自动化**：全电发票（数电票）/ 银行回单 / 报销单自动解析、智能匹配会计科目、自动生成记账凭证与辅助核算。
- **税务合规与筹划**：增值税、企业所得税、个税及附加税费自动归集、进销项比对、风险预警与申报底稿生成。
- **资金与银企协同**：多账户现金流监控、银企流水自动对账、资金预测、应收应付账龄与催收提醒。
- **业财融合与成本核算**：采购、销售、库存、生产与项目成本自动联动，实现业务单据到财务凭证的端到端追溯。
- **管理会计与经营分析**：多维度利润表、现金流量预测、全面预算控制、经营异常归因与可视化驾驶舱。
- **AI 财务助手与多智能体协同**：支持自然语言查账、财报解读、审计底稿核查、合规问答，所有 AI 建议均带**来源凭证追溯与人工复核闸门**。

---

## 二、核心架构蓝图

```mermaid
flowchart TB
    UI["Web 工作台 / 移动端审批 / AI 对话交互"]
    API["统一 API 网关 & MCP 协议层"]
    
    subgraph AI["AI 智能协同层（可审计、可追溯）"]
        OCR["票据/单据多模态解析"]
        AGENT["财务 Agent（查账 / 制单建议 / 税务风控 / 经营分析）"]
        RAG["财税法规与企业制度知识库"]
    end

    subgraph CORE["核心财务业务引擎"]
        GL["总账与复式记账引擎 (GL)"]
        TAX["全电发票与税务引擎 (Tax)"]
        TR["资金与银企对账 (Treasury)"]
        ARAP["应收应付 & 费用报销 (AR/AP)"]
        COST["成本与存货核算 (Cost)"]
        FPNA["预算与管理会计 (FP&A)"]
    end

    DB[("不可篡改凭证账本 / 关系数据库 / 对象存储")]

    UI --> API
    API --> AI
    API --> CORE
    AI --> CORE
    CORE --> DB
```

更多技术细节与会计不变量设计请阅读：[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。

---

## 三、如何沟通、协同与共建

本项目从第一天起就按**开放社区共建**模式运作，欢迎 **财务/会计/税务专家、产品经理、前后端工程师、AI 工程师** 一起参与：

| 协作场景 | 使用入口 | 说明 |
| :--- | :--- | :--- |
| **开放讨论 & 需求碰撞** | **GitHub Discussions** | 讨论业务场景、财税痛点、架构选型、新人报到 |
| **重大方案提案 (RFC)** | **Issues → 架构/业务方案提案** | 提交模块设计、会计规则、数据结构或 AI 工作流提案 |
| **功能需求 / 缺陷反馈** | **Issues → 功能建议 / 问题反馈** | 认领任务（`good first issue` / `help wanted`） |
| **代码与文档贡献** | **Pull Requests** | 提交代码、测试用例、财税规则模板或业务文档 |

> 💡 **不会写代码也能共建！** 我们非常需要财税专业人士贡献：常见行业会计科目模板、凭证生成规则、税务校验逻辑、真实脱敏场景用例。

详细协作流程请查看：[CONTRIBUTING.md](CONTRIBUTING.md) 与 [docs/ROADMAP.md](docs/ROADMAP.md)。

---

## 四、快速本地体验（Phase 1.5 已可运行）

需要 Node.js 20+（零外部依赖，开箱即用）：

```bash
git clone https://github.com/jabouinkalikevaye-ui/open-smart-finance.git
cd open-smart-finance
npm test          # 运行 7 组核心测试（复式记账、数电票 XML、AI 权限闸门、HTTP API）
npm start         # 启动本地智能财务工作台：http://127.0.0.1:43210
```

在工作台中可以一键加载演示账套、粘贴数电票 XML 自动解析并由 AI 生成待复核凭证草稿，完整体验 **AI 草稿 → 人工审核 → 正式过账 → 红字冲销 → 实时科目余额表** 闭环。

---

## 五、项目路线图概览

- **Phase 0（当前阶段）**：社区共建基础设施、核心领域模型（Domain Model）与架构 RFC 定稿。
- **Phase 1**：复式记账总账内核、科目体系、凭证审核过账、数电票/Excel 导入解析。
- **Phase 2**：银企流水自动对账、应收应付管理、增值税/所得税底稿与税务风控规则。
- **Phase 3**：业财融合（进销存/项目成本）、全面预算管理与多维经营分析报表。
- **Phase 4**：深度 AI 财务 Agent（多模态审单、自然语言取数分析、MCP 外部工具生态）。

---

## 五、开源协议

本项目采用 [MIT License](LICENSE) 开源，欢迎自由使用、修改与二次开发。
