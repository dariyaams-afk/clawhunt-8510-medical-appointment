# B1 Visual Coding · 医疗预约 · 专家题（完整交付包）

一道完整的网站开发题：原始需求、输入素材、参考成品、验收 rubric 四部分
齐全，全部虚构数据，零外部依赖。场景为社区门诊部在线预约：科室筛选、
医生搜索、未来 14 天号源、时段余号、表单校验、确认页、预约号/排队号、
我的预约持久化、取消释放、重复预约拦截、号源统计。

## 四部分索引

| 部分 | 路径 | 说明 |
| --- | --- | --- |
| 1 原始需求 | `01-原始需求.md` | 三轮委托演进（基础预约 → 号源冲突/余号/重复 → 搜索/无障碍/异常态），需求编号 R1..R22 |
| 2 输入素材 | `02-输入素材/data.json` + `02-输入素材/设计说明.md` | 虚构诊所/科室/医生/排班/号源规则，及与成品数据的对应关系 |
| 3 参考成品 | `03-参考成品/index.html` + `styles.css` + `app.js` | 零依赖可运行医疗预约站，逐条对应 R1..R22 |
| 4 验收 rubric | `04-验收rubric.md` | 视觉 7 + 功能 15 + 定量 12 共 34 条是/否可判定条件 |
| 附：授权 | `05-素材来源与授权.md` | 全部原创虚构，授权覆盖 AI 训练/评测与改写加工 |
| 附：测试 | `tests/logic.test.js` | Node 内置 assert，20 组纯逻辑断言 |
| 附：验证记录 | `VERIFICATION.md` | 真实运行输出回填处 |

## 运行方法

任选其一（零依赖，无需构建、无需联网）：

```bash
# 方式一：本地静态服务（推荐）
cd 03-参考成品
python3 -m http.server 8000
# 浏览器打开 http://localhost:8000

# 方式二：直接打开文件
# 双击 03-参考成品/index.html，或浏览器打开该文件路径
```

预约记录保存在浏览器 localStorage（键 `qinglan-bookings-v1`），
清除站点数据即可重置演示状态。

## 验证命令

在交付包根目录执行：

```bash
node --check 03-参考成品/app.js
node tests/logic.test.js
python3 -c "import json; d=json.load(open('02-输入素材/data.json')); print('departments', len(d['departments']), 'doctors', len(d['doctors']))"
```

预期：语法检查无输出退出码 0；测试 20 组全部通过；JSON 解析成功输出
`departments 4 doctors 8`。真实输出见 `VERIFICATION.md`。

## 设计要点

- 演示已占号数由确定性哈希生成：同一时段余号恒定，且自然分布
  充足/紧张/已满状态，评审可复现（对应 R10）。
- 纯逻辑与浏览器行为分离：`app.js` 末尾 `module.exports` 守卫使
  Node 可直接引用测试，不影响浏览器运行（对应 R21）。
- 本地数据损坏时逐条过滤修复，存储不可用时明确提示仅内存保留；确认提交时
  二次核验时段状态（已过/已满/重复），预约号与已有记录查重后生成。
- 无障碍：aria-pressed、aria-describedby 行内错误、
  aria-live 播报、跳过链接、prefers-reduced-motion（对应 R19）。
