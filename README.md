# Hob 社区索引

这个仓库是 Hob「助手与群」社区市场的索引。Hob 客户端从 `index.json` 读取目录，包文件放在 Release 附件里。

## index.json 结构

```json
{
  "name": "Hob 社区",
  "version": 1,
  "updatedAt": "2026-12-06T09:00:00Z",
  "packages": [
    {
      "id": "weekly-report",
      "kind": "assistant",
      "name": "周报助手",
      "summary": "把散落的记录整理成一份周报",
      "author": { "name": "ldt471146" },
      "version": "1.0.0",
      "category": "效率",
      "tags": ["写作", "总结"],
      "downloadUrl": "https://github.com/ldt471146/hob-packages/releases/download/weekly-report-v1.0.0/weekly-report.hobpack",
      "size": 12345,
      "sha256": "…",
      "minHobVersion": "1.24.1",
      "license": "MIT",
      "publishedAt": "2026-12-06T09:00:00Z",
      "installs": null
    }
  ]
}
```

## 提交一个包

1. 在 Hob 里选中一个助手或群，导出为 `.hobpack`
2. 在市场 → 助手与群 → 投稿，填写名称、简介、分类、标签、许可证
3. 提交后会自动上传包到本仓库的 Release 并更新 `index.json`

## 审核

本仓库由仓库所有者审核。包内技能脚本默认停用，导入方需要逐条确认后手动启用。

站点：https://ldt471146.github.io/hob-packages/ （GitHub Pages，main 分支根目录）
