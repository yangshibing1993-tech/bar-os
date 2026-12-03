export const review = {
  status: 'passed',
  checks: [
    { name: '八鱼与材质', status: 'passed', evidence: 'Chrome / SwiftShader，2441×527：8 条鱼、8 套独立蒙皮、3 种 GLB、7 张原创 UV 纹样均实际加载。' },
    { name: '二十四秒循环', status: 'passed', evidence: '9 条动画；0／6／12／18／24 秒实渲染，0／24 秒 SHA-256 一致，4→1→4 秒一致。' },
    { name: '两种独立鱼体', status: 'passed', evidence: '神仙鱼与孔雀鱼使用 Blender 连续鱼体和附鳍骨骼；侧身与转向画面无丢材质或骨骼报错。' },
    { name: '四种新水景', status: 'passed', evidence: '皇冠草、丝带草、扇形珊瑚、蘑菇珊瑚已入缸；根据首轮截图给海扇补充横向网枝并复查。' },
    { name: '浏览器检查', status: 'passed', evidence: 'console error 为 0；sceneLint 无问题。' },
    { name: '真实比例 HUD', status: 'passed', evidence: 'previews/aquarium-species/card-species-proposal.png、card-report.json；2441×527 无裁切，鱼数 8 / 8，字号仅 14／16／20／22px。' },
    { name: '编辑器与保存恢复', status: 'passed', evidence: 'previews/aquarium-species/editor-report.json；41 个材质条目均有名称；新鱼选择、缩放、撤销重做、保存重开通过，最终 overrides 为空。' },
    { name: '多视角与编辑取景', status: 'passed', evidence: 'previews/aquarium-species/editor-contact-sheet.png；四个明确机位实际渲染，framingReport.ok=true。' },
  ],
  limitations: [
    '内嵌 offscreen 握手超时；实际渲染与编辑检查由本机 Chrome / Playwright + SwiftShader 完成。',
    '小丑、金色、薄荷和紫蓝仍共用蓝吊体型与骨骼，仅神仙鱼和孔雀鱼是新增独立鱼体。',
    'HUD 是静态排版合成；主鱼缸根 index.html、存档与既有 15 种访客玩法不在本任务范围内。',
    '尚未验证主项目 WebView2 的性能预算。',
  ],
}
