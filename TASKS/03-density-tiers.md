# 任务 03 · 密度预算机制 + 首批 4 张卡

- 状态：**已完成**（2026-10-28，commit `e97b896`）
- 依赖：01、02 已通过
- 涉及文件：`index.html`
- 结果：4 个验证脚本全部通过；所有被测卡片尺寸溢出为 0

## 一、前两次失败的真正原因（重要，03b 不要重复）

1. **卡片 id 与尺寸记错了**：
   - `kimi / cursor / dsh` 是**单卡**（`agentTemplate`），只有 **H / V** 两种尺寸；
   - `agents` 是**聚合卡**（`agentsAggregateTemplate`），只有 **S / M / X / XL**，**没有 L / T**。
2. 之前让聚合卡切到 **L** 并期望 `.agents-plan` 显示。但既有的 `.agents-card` CSS 只在 M / X / XL 显示它，L 下从来没有显示规则；`tier` 机制**只能隐藏、不能显示**，所以它永远是 `display:none`。失败是测试条件不成立，不是实现错误。
3. 自检要断言 **`.tier-off` 类**，不要断言 `computed display`——后者被既有 CSS 影响，会把“CSS 本来就不显示”误判成“机制没生效”。

## 二、已实现的机制

### CSS（`</style>` 之前）

```css
.tier-off{display:none!important}
```

### 运行时

```js
const TIER_LIMITS={U:1,H:1,V:1,S:1,M:2,W:2,B:2,T:3,L:3,X:3,XL:4};
function applyTiers(card,size=card.dataset.size){
  const limit=TIER_LIMITS[size]||4;
  if(card.dataset.tierApplied===String(limit))return;   // 同一尺寸不重复跑
  card.dataset.tierApplied=String(limit);
  $$('[data-tier]',card).forEach(el=>{
    const tier=Number(el.dataset.tier)||1;
    el.classList.toggle('tier-off',tier>limit&&!el.contains(document.activeElement));
  });
}
```

调用点只有一个：`paintLayout` 内，**先把 `dataset.size` 写成新值，再对每张卡调用** `applyTiers(c,i.size)`。缓存让拖动预览时几乎零成本；`decorateCard` 不再单独调用（`paintLayout` 紧随其后）。

## 三、已完成的标注

### 单卡 kimi / cursor / dsh（H / V，limit=1）

| 元素 | tier |
| --- | --- |
| `div.agent-plan` | 3 |
| `div.agent-quota-head` | 2 |
| `section.agent-project` | 1（H/V 必须保留项目块，否则没有入口） |
| `div.agent-project-kicker` | 3 |
| `button.agent-project-open` | 2 |
| `div.agent-today` | 2 |
| `div.agent-detail` | 3 |
| `div.agent-source` | 1 |

### 聚合 agents（S / M / X / XL）

| 元素 | tier |
| --- | --- |
| `span.agents-plan` | 3 |
| `small[data-a-reset]` | 3 |
| `span.agents-numbers` | 3 |
| `div.agents-focus` | 2 |
| `div.agents-project` | 1 |
| `span.agents-project-status` / `path` | 3 |
| `button.agents-project-open` | 2 |
| `div.agents-extra` | 3 |

### telemetry gpu / cpu / memory（S / M / T / L）

| 元素 | tier |
| --- | --- |
| `div.telemetry-meta` | 2 |
| `section.telemetry-section` | 3 |
| `div.gpu-detail` | 3 |
| `div.core-grid` | 4（仅 XL） |
| `div.telemetry-processes` | 4（仅 XL） |

## 四、密度实测（可见文本节点数）

| 卡片 | 尺寸 | 改前 | 改后 |
| --- | --- | --- | --- |
| gpu | S / M / T / L | 10 / 12 / 12 / 12 | **3 / 6 / 8 / 8** |
| cpu | S / M / T / L | 23 / 24 / 24 / 24 | **3 / 7 / 8 / 8** |
| memory | S / M / T / L | 9 / 15 / 15 / 15 | **3 / 5 / 7 / 7** |
| kimi | H / V | 6 / 7 | **5 / 6** |
| agents | S / M | 16 / 29 | **8 / 10** |
| agents | X / XL | 39 / 47 | 39 / 47（未降，见 03b） |

所有被测尺寸：`overflowX = 0`、`overflowY = 0`，页面无错误。

## 五、验收记录

- `validate-size-typography.mjs` → 退出码 0
- `validate-interface-review.mjs` → 退出码 0
- `validate-optics.mjs` → 退出码 0
- `validate-dock-glass.mjs` → 退出码 0

## 六、03b 待办

1. **聚合 agents 的 X / XL 仍是 39 / 47 项**：tier 不减少大尺寸内容，需要改成交互式渐进披露（默认只展开选中面板的明细）。
2. `music / main / hardware / 生活类卡片` 的 tier 归属。
3. 单卡 H / V 只减了 1 项，收益很小；若要做，应先决定 H/V 是否只保留“名称 + 额度 + 项目”三块。

## 七、自检配方（03b 复用）

```js
// 对一张卡，在其“支持的尺寸”上断言 class，而不是 display
const card = document.querySelector(`#sceneDashboard [data-card="gpu"]`);
card.querySelector('.telemetry-section').classList.contains('tier-off');
// S/M → true；T/L → false
```
