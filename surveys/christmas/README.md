# 圣诞节活动反馈问卷（可导入内容）

这两份 JSON 对应文档《圣诞节活动反馈问卷_最终版》。中文标题、说明、题目和选项按原文保存。英语、泰语、印尼语、乌兹别克语、老挝语写在同一份问卷的 `locales` 里，共用一个问卷编号和一张填写二维码。

- `questionnaire-1-staff.json`：问卷一｜圣诞节活动复盘与反馈
- `questionnaire-2-guests.json`：问卷二｜圣诞节活动体验与反馈

导入方式：用主持人账号调用 `POST /api/surveys`，请求体就是其中一份 JSON。不要直接覆盖线上的 `server/data/survey.json`。

重新生成：

```bash
python3 surveys/christmas/build_surveys.py
```
