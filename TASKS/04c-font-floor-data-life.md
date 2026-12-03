# 任务 04c · 数据卡与生活卡的字号下限（13 张）

- 状态：待执行
- 依赖：04b 已提交并打 tag
- 涉及文件：`index.html`
- 范围：weather / worktime / network / render / shortcuts / mouse / events / apps / browser / aquarium / whack / offwork / water
- 不做：颜色（05 会单独做）；大数字、玻璃、栅格

## 一、实测基线（最小字号 / <11px 数量）

| 卡 | 尺寸 | 最小 | <11 |
| --- | --- | --- | --- |
| weather | S / M / W | 8.1 | 10 / 16 / 16 |
| worktime | S / M / T | 9.0–10.3 | 8 / 13 / 13 |
| network | S / M / L | 9.2 | 8 / 12 / 12 |
| render | S / M / L | 8.1 | 8 / 8 / 8 |
| shortcuts | S / M / T | 10.3 | 4 / 8 / 8 |
| mouse | H / S / M | 9.2–10.3 | 3 / 3 / 3 |
| events | M / T / L | 10.3 | 3 / 3 / 3 |
| apps | M / T / L | 9.2 | 4 / 4 / 4 |
| browser | S / M / L | 9.2 | 1 / 2 / 2 |
| aquarium | S / M / L | 9.2–10.3 | 1 / 2 / 2 |
| whack | S / M / L | 10.3 | 3 / 3 / 3 |
| offwork | U / H | 8.1 | 2 / 5 |
| water | U / H | 8.1 | 2 / 2 |

规则同上：**<11px → `var(--t-label)`；单位/枚举行 → `var(--t-unit)`；10px → `var(--t-label)`**。大数字（`.productivity-value`、`.weather-temp`、`.whack-stats b`、`.offwork-time`、`.water-count`）不动。

## 二、按类替换

| 卡 | 选择器 |
| --- | --- |
| weather | `.weather-city`、`.weather-date`、`.weather-facts`、`.weather-hour span`、`.weather-condition` |
| worktime | `.productivity-kicker`、`.productivity-state`、`.worktime-current span`、`.worktime-current small`、`.productivity-row` |
| network | `.network-speed>span`、`.network-speed b small`、`.network-list` |
| render | `.productivity-kicker`、`.render-meta`、`.render-latest span`、`.render-stats span` |
| shortcuts | `.shortcut-context`、`.shortcut-row span` |
| mouse | `.productivity-kicker`、`.mouse-clicks>span` |
| events | `.event-list li`、`.event-list time` |
| apps | `.app-tile span` |
| browser | `.browser-note`、`.browser-form input`（S 尺寸下那条 8px 覆盖） |
| aquarium | `.tank-actions span`、`.tank-actions button` |
| whack | `.whack-stats span`、`.whack-stats button` |
| offwork | `.offwork-caption`、`.offwork-meta`、`.life-card[data-size="U"] .widget-tag`、`.life-card[data-size="H"] .widget-tag` |
| water | `.water-note`、`.water-drink`、`.water-card[data-size="H"] .widget-tag` |

注意：以上选择器在 `[data-size=...]` 下还有覆盖值（例如 weather S 的 `.weather-facts`），要一并替换，否则小尺寸会残留 8px。

## 三、溢出处理

这 13 张卡**没有 tier 标注**，不要为它们新建机制。按顺序：

1. 允许 `text-overflow:ellipsis` / `-webkit-line-clamp`（已有样式优先）；
2. 缩短文案（如“体感 22°”保留数字，删冗余单位）；
3. 仍溢出则在报告里列出，**不要缩回 8–9px**，也不要改栅格。

## 四、验收

1. 每张卡在其支持尺寸上：普通文本 ≥11px、单位 ≥10.5px、`overflow` 为 0；
2. `data-font-clamped !== 'true'` 或 `data-font-scale ≥ 0.95`；
3. 四个验证脚本退出码 0；
4. `git diff --stat` 仅 `index.html`。

测量脚本沿用 04a 那段，把 `[data-card]` 换掉即可。

## 五、报告格式

```
[04c] weather S/M/W 最小 ?/?/?；<11 数量 ?
[04c] worktime S/M/T ...
[04c] network / render / shortcuts / mouse ...
[04c] events / apps / browser / aquarium / whack / offwork / water ...
溢出处理：用了省略号的卡片与位置
验证：4 个脚本退出码 0
```

## 六、05 预告

下一步 05：把浅色卡片上的硬编码灰（#999 / #888 / #777 / #6f6f6f / #666 / #555 / #333）换成 `var(--glass-text-muted)` / `var(--glass-text-subtle)`，并做 liquid 最坏背景对比度审计。**深色卡（music / aquarium / hardware）不动。**
