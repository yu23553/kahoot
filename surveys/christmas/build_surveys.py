#!/usr/bin/env python3
"""Build importable Christmas survey JSON. Chinese matches the source document."""

from __future__ import annotations

import json
from pathlib import Path

OUT = Path(__file__).resolve().parent
LANGS = ("en", "th", "id", "uz", "lo")


def q(
    qid: str,
    typ: str,
    text: str,
    *,
    options: list[str] | None = None,
    rows: list[str] | None = None,
    hint: str | None = None,
    required: bool = True,
    max_select: int | None = None,
    exclusive: list[int] | None = None,
    other: int | None = None,
    show_if: dict | None = None,
    jump_if: dict | None = None,
) -> dict:
    item: dict = {"id": qid, "type": typ, "text": text, "required": required}
    if options is not None:
        item["options"] = options
    if rows is not None:
        item["rows"] = rows
    if hint:
        item["hint"] = hint
    if typ == "multi":
        item["maxSelect"] = max_select if max_select is not None else len(options or [])
        if exclusive:
            item["exclusiveOptionIndexes"] = exclusive
        if other is not None:
            item["otherOptionIndex"] = other
    if show_if:
        item["showIf"] = show_if
    if jump_if:
        item["jumpIf"] = jump_if
    return item


def locale_questions(questions: list[dict], texts: dict[str, dict]) -> dict:
    out = {}
    for question in questions:
        src = texts[question["id"]]
        item = {"text": src["text"]}
        if "options" in src:
            item["options"] = src["options"]
        if "rows" in src:
            item["rows"] = src["rows"]
        if src.get("hint"):
            item["hint"] = src["hint"]
        out[question["id"]] = item
    return out


# --- Survey 1 Chinese, matching the document ---
S1_ACT = ["布置", "接待", "餐食", "开场", "敬拜", "信息", "默剧", "献唱", "问答游戏", "礼物", "抽奖", "结束", "结束后聊天及拍照"]
S1_SAT = ["非常满意", "比较满意", "一般", "不太满意", "很不满意", "未参与或不了解"]
S1_KEEP = S1_ACT + ["其他（请说明）", "暂无"]
S1_SERVE = S1_ACT + ["统筹协调", "音响及PPT", "摄影", "其他（请说明）", "仅参加活动（未参与筹备或服侍）"]

s1_questions = [
    q("s1q1", "choice", "你对本次活动的整体满意度如何？", options=["非常满意", "比较满意", "一般", "不太满意", "很不满意", "未参与或不了解"]),
    q("s1q2", "matrix", "你如何评价各个活动环节？", rows=S1_ACT, options=S1_SAT),
    q("s1q3", "multi", "哪些环节最值得保留？", options=S1_KEEP, exclusive=[14], other=13),
    q("s1q4", "multi", "哪些环节最需要改进？", options=S1_KEEP, exclusive=[14], other=13),
    q(
        "s1q5",
        "matrix",
        "你认为整体活动的时长及环节衔接如何？",
        rows=["整体时长", "时间分配", "环节衔接"],
        options=["非常合理", "比较合理", "一般", "不太合理", "很不合理", "不了解"],
    ),
    q("s1q6", "choice", "你认为活动对圣诞节意义和福音信息的传达是否清楚？", options=["非常清楚", "比较清楚", "一般", "不太清楚", "很不清楚", "无法判断"]),
    q("s1q7", "matrix", "你认为对新朋友的接待、关怀和融入做得如何？", rows=["接待引导", "主动交流", "帮助融入"], options=S1_SAT),
    q("s1q8", "fill", "你观察到新朋友有哪些真实反应或反馈？", required=False),
    q("s1q9", "choice", "你认为对不同语言和文化背景学生的照顾如何？", options=["非常充分", "比较充分", "一般", "不太充分", "很不充分", "不了解"]),
    q(
        "s1q10",
        "multi",
        "你参与了哪些服侍？",
        options=S1_SERVE,
        exclusive=[17],
        other=16,
        jump_if={"optionIndex": 17, "targetQuestionId": "s1q13"},
    ),
    q(
        "s1q11",
        "matrix",
        "你如何评价筹备及服侍过程？",
        rows=["前期预备", "任务分工", "沟通协调", "彩排", "现场配搭", "工作量安排"],
        options=S1_SAT,
    ),
    q("s1q12", "fill", "筹备或服侍过程中，有哪些具体问题？你建议如何改进？", required=False),
    q("s1q13", "multi", "这次活动带给你怎样的感受？", options=["喜乐", "感恩", "充实", "有归属感", "有成长", "有压力", "疲惫", "有挫败感", "其他（请说明）"], other=8),
    q("s1q14", "choice", "在筹备、服侍或参与活动中，你是否感受到弟兄姐妹的支持、关心与鼓励？", options=["充分感受到", "比较能感受到", "一般", "较少感受到", "没有感受到"]),
    q("s1q15", "fill", "这次活动中，你有哪些属灵得着、个人成长或对团契生活与服侍的新认识？", required=False),
    q("s1q16", "fill", "对于明年的活动或本次新朋友的后续关怀，你还有什么建议？", required=False),
]

s1 = {
    "title": "问卷一｜圣诞节活动复盘与反馈",
    "intro": "对象：同工及委身团契的弟兄姐妹｜预计 5–8 分钟\n\n感恩每一位弟兄姐妹在这次圣诞节活动中的用心预备、辛劳服侍和积极参与！欢迎分享真实的感受与建议，让我们一同数算恩典、总结经验、彼此鼓励。",
    "closing": "感谢大家的真实分享，也感恩每一位弟兄姐妹的付出与摆上！\n因为神并非不公义，竟忘记你们所做的工和你们为他名所显的爱心。——希伯来书 6:10（节选）",
    "defaultLanguage": "zh",
    "questions": s1_questions,
}

# --- Survey 2 Chinese ---
s2_questions = [
    q("s2q1", "choice", "这是你第一次参加我们举办的活动吗？", options=["是", "不是", "不确定"]),
    q("s2q2", "choice", "你对这次活动的整体体验如何？", options=["非常喜欢", "比较喜欢", "一般", "不太喜欢", "很不喜欢"]),
    q(
        "s2q3",
        "multi",
        "你比较喜欢哪些环节？",
        options=["现场布置", "餐食", "开场", "敬拜（一起唱诗歌）", "信息分享", "默剧", "献唱", "问答游戏", "礼物", "抽奖", "聊天拍照", "其他（请说明）", "没有特别喜欢的环节"],
        exclusive=[12],
        other=11,
    ),
    q("s2q4", "choice", "在活动中，你感受到欢迎和友善了吗？", options=["非常明显", "比较明显", "一般", "不太明显", "完全没有"]),
    q("s2q5", "choice", "你觉得活动的时长如何？", options=["太长", "稍长", "刚刚好", "稍短", "太短"]),
    q("s2q6", "fill", "有没有让你不自在、难以理解或参与困难的地方？", required=False),
    q("s2q7", "choice", "参加活动后，你对圣诞节的意义有新的认识吗？", options=["有很多新的认识", "有一些新的认识", "没有明显变化", "仍不太理解"]),
    q("s2q8", "fill", "有没有什么内容让你印象深刻，或引发了你的思考？", required=False),
    q(
        "s2q9",
        "multi",
        "关于圣诞节、耶稣或基督信仰，你是否有想进一步了解的内容？",
        options=["圣诞节的意义", "耶稣是谁", "基督徒相信什么", "圣经讲些什么", "信仰与日常生活的关系", "有其他想了解的问题（请说明）", "暂时没有"],
        exclusive=[6],
        other=5,
    ),
    q("s2q10", "choice", "如果以后还有活动，你愿意参加吗？", options=["愿意", "看时间和活动内容", "暂时不考虑"]),
    q(
        "s2q11",
        "multi",
        "你对哪些类型的活动感兴趣？",
        options=["聚餐", "户外活动", "桌游或互动游戏", "音乐活动", "节日活动", "信仰交流", "读书分享", "其他（请说明）", "暂时没有"],
        exclusive=[8],
        other=7,
    ),
    q("s2q12", "fill", "你还有什么建议，或想对我们说的话？", required=False),
    q(
        "s2q13",
        "choice",
        "如果你对基督信仰还有好奇或疑问，或者想了解更多，我们很乐意与你继续交流。你愿意我们之后与你联系吗？",
        options=["愿意进一步交流信仰", "愿意接收后续活动信息", "两者都愿意", "暂时不需要"],
        required=False,
    ),
    q(
        "s2q14",
        "fill",
        "如果方便，欢迎留下你的称呼和联系方式。",
        hint="称呼：__________    微信或其他联系方式：__________你的联系方式仅用于你所选择的后续交流或活动邀请，不会公开；是否留下完全由你决定。",
        required=False,
        show_if={"questionId": "s2q13", "optionIndex": 0, "optionIndexes": [0, 1, 2]},
    ),
]

s2 = {
    "title": "问卷二｜圣诞节活动体验与反馈",
    "intro": "对象：受邀朋友及同学｜预计 3–5 分钟\n\n很开心你来参加我们的圣诞节活动！我们想听听你的真实感受，帮助我们把以后的活动办得更好。问卷无需署名，没有标准答案，欢迎自由分享。",
    "closing": "谢谢你愿意花时间分享，也很开心这次能与你一起度过圣诞节！",
    "defaultLanguage": "zh",
    "questions": s2_questions,
}


def pack(title, intro, closing, questions_text):
    return {"title": title, "intro": intro, "closing": closing, "questions": questions_text}


# Translations. Option order always matches Chinese.
S1_I18N = {
    "en": pack(
        "Questionnaire 1 | Christmas Event Review and Feedback",
        "For coworkers and brothers and sisters who are part of the fellowship | About 5–8 minutes\n\nThank you to every brother and sister for the careful preparation, faithful serving, and warm participation in this Christmas event. Please share how you really felt, and any suggestions, so we can give thanks for God’s grace together, learn from what happened, and encourage one another.",
        "Thank you for sharing honestly, and thank you to every brother and sister for giving and serving.\nFor God is not unjust so as to overlook your work and the love that you have shown for his name. — Hebrews 6:10 (excerpt)",
        {
            "s1q1": {"text": "Overall, how satisfied were you with this event?", "options": ["Very satisfied", "Quite satisfied", "Neutral", "Not very satisfied", "Very dissatisfied", "I did not take part, or I do not know"]},
            "s1q2": {"text": "How would you rate each part of the event?", "rows": ["Decorations", "Welcome and reception", "Meals", "Opening", "Worship", "Message", "Mime", "Special singing", "Quiz game", "Gifts", "Lucky draw", "Closing", "Chatting and photos afterward"], "options": ["Very satisfied", "Quite satisfied", "Neutral", "Not very satisfied", "Very dissatisfied", "I did not take part, or I do not know"]},
            "s1q3": {"text": "Which parts are most worth keeping?", "options": ["Decorations", "Welcome and reception", "Meals", "Opening", "Worship", "Message", "Mime", "Special singing", "Quiz game", "Gifts", "Lucky draw", "Closing", "Chatting and photos afterward", "Other (please specify)", "None for now"]},
            "s1q4": {"text": "Which parts most need to be improved?", "options": ["Decorations", "Welcome and reception", "Meals", "Opening", "Worship", "Message", "Mime", "Special singing", "Quiz game", "Gifts", "Lucky draw", "Closing", "Chatting and photos afterward", "Other (please specify)", "None for now"]},
            "s1q5": {"text": "How were the overall length of the event and the flow from one part to the next?", "rows": ["Overall length", "How time was shared", "Flow between parts"], "options": ["Very reasonable", "Quite reasonable", "Neutral", "Not very reasonable", "Very unreasonable", "I do not know"]},
            "s1q6": {"text": "How clearly did the event share the meaning of Christmas and the gospel?", "options": ["Very clear", "Quite clear", "Neutral", "Not very clear", "Very unclear", "I cannot judge"]},
            "s1q7": {"text": "How well did we welcome, care for, and help new friends feel included?", "rows": ["Welcoming and guiding", "Reaching out to talk", "Helping them feel included"], "options": ["Very satisfied", "Quite satisfied", "Neutral", "Not very satisfied", "Very dissatisfied", "I did not take part, or I do not know"]},
            "s1q8": {"text": "What real reactions or feedback from new friends did you notice?"},
            "s1q9": {"text": "How well did the event care for students from different languages and cultures?", "options": ["Very well", "Quite well", "Neutral", "Not well enough", "Not well at all", "I do not know"]},
            "s1q10": {"text": "Which serving roles did you take part in?", "options": ["Decorations", "Welcome and reception", "Meals", "Opening", "Worship", "Message", "Mime", "Special singing", "Quiz game", "Gifts", "Lucky draw", "Closing", "Chatting and photos afterward", "Coordination", "Sound and slides", "Photography", "Other (please specify)", "I only attended; I did not help prepare or serve"]},
            "s1q11": {"text": "How would you rate the preparation and serving?", "rows": ["Early preparation", "Division of tasks", "Communication and coordination", "Rehearsal", "Teamwork on the day", "How the workload was arranged"], "options": ["Very satisfied", "Quite satisfied", "Neutral", "Not very satisfied", "Very dissatisfied", "I did not take part, or I do not know"]},
            "s1q12": {"text": "What specific problems came up while preparing or serving? How would you improve them?"},
            "s1q13": {"text": "How did this event make you feel?", "options": ["Joyful", "Thankful", "Fulfilled", "A sense of belonging", "A sense of growth", "Pressured", "Tired", "Discouraged", "Other (please specify)"]},
            "s1q14": {"text": "While preparing, serving, or taking part, did you feel support, care, and encouragement from brothers and sisters?", "options": ["I felt it fully", "I felt it quite a bit", "Neutral", "I felt it only a little", "I did not feel it"]},
            "s1q15": {"text": "What spiritual gain, personal growth, or new understanding of fellowship life and serving did this event give you?"},
            "s1q16": {"text": "Do you have any suggestions for next year’s event, or for caring for the new friends after this one?"},
        },
    ),
    "th": pack(
        "แบบสอบถามที่ 1 | ทบทวนและรับฟังความเห็นหลังงานคริสต์มาส",
        "สำหรับผู้ร่วมรับใช้ และพี่น้องที่ร่วมชีวิตในคริสตจักร | ใช้เวลาประมาณ 5–8 นาที\n\nขอบคุณพี่น้องทุกคนที่ตั้งใจเตรียม เหน็ดเหนื่อยในการรับใช้ และร่วมงานคริสต์มาสครั้งนี้อย่างเต็มใจ ขอเชิญแบ่งปันความรู้สึกและข้อเสนอแนะตามจริง เพื่อเราจะได้นับพระคุณของพระเจ้าด้วยกัน สรุปบทเรียน และหนุนใจกันและกัน",
        "ขอบคุณที่แบ่งปันอย่างจริงใจ และขอบคุณพี่น้องทุกคนที่ทุ่มเทและรับใช้\nเพราะว่าพระเจ้าไม่ทรงอธรรมที่จะทรงลืมการงานของพวกท่านและความรักที่พวกท่านแสดงต่อพระนามของพระองค์ — ฮีบรู 6:10 (บางส่วน)",
        {
            "s1q1": {"text": "โดยรวมแล้ว คุณพอใจกับงานครั้งนี้มากน้อยเพียงใด", "options": ["พอใจมาก", "ค่อนข้างพอใจ", "ปานกลาง", "ไม่ค่อยพอใจ", "ไม่พอใจมาก", "ไม่ได้ร่วม หรือไม่ทราบ"]},
            "s1q2": {"text": "คุณให้คะแนนแต่ละช่วงของงานอย่างไร", "rows": ["การจัดสถานที่", "การต้อนรับ", "อาหาร", "การเปิดงาน", "การนมัสการ", "การแบ่งปันพระวจนะ", "ละครใบ้", "การร้องเพลงพิเศษ", "เกมถามตอบ", "ของขวัญ", "การจับฉลาก", "การปิดงาน", "พูดคุยและถ่ายรูปหลังจบงาน"], "options": ["พอใจมาก", "ค่อนข้างพอใจ", "ปานกลาง", "ไม่ค่อยพอใจ", "ไม่พอใจมาก", "ไม่ได้ร่วม หรือไม่ทราบ"]},
            "s1q3": {"text": "ช่วงใดควรเก็บไว้ที่สุด", "options": ["การจัดสถานที่", "การต้อนรับ", "อาหาร", "การเปิดงาน", "การนมัสการ", "การแบ่งปันพระวจนะ", "ละครใบ้", "การร้องเพลงพิเศษ", "เกมถามตอบ", "ของขวัญ", "การจับฉลาก", "การปิดงาน", "พูดคุยและถ่ายรูปหลังจบงาน", "อื่น ๆ (โปรดระบุ)", "ยังไม่มี"]},
            "s1q4": {"text": "ช่วงใดควรปรับปรุงมากที่สุด", "options": ["การจัดสถานที่", "การต้อนรับ", "อาหาร", "การเปิดงาน", "การนมัสการ", "การแบ่งปันพระวจนะ", "ละครใบ้", "การร้องเพลงพิเศษ", "เกมถามตอบ", "ของขวัญ", "การจับฉลาก", "การปิดงาน", "พูดคุยและถ่ายรูปหลังจบงาน", "อื่น ๆ (โปรดระบุ)", "ยังไม่มี"]},
            "s1q5": {"text": "คุณคิดว่าความยาวของงานโดยรวม และการต่อกันของแต่ละช่วงเป็นอย่างไร", "rows": ["ความยาวโดยรวม", "การแบ่งเวลา", "การต่อกันของแต่ละช่วง"], "options": ["เหมาะสมมาก", "ค่อนข้างเหมาะสม", "ปานกลาง", "ไม่ค่อยเหมาะสม", "ไม่เหมาะสมมาก", "ไม่ทราบ"]},
            "s1q6": {"text": "งานนี้สื่อความหมายของคริสต์มาสและข่าวประเสริฐได้ชัดเจนเพียงใด", "options": ["ชัดเจนมาก", "ค่อนข้างชัดเจน", "ปานกลาง", "ไม่ค่อยชัดเจน", "ไม่ชัดเจนมาก", "ตัดสินไม่ได้"]},
            "s1q7": {"text": "การต้อนรับ ดูแล และช่วยเพื่อนใหม่ให้เข้ากับกลุ่ม เป็นอย่างไร", "rows": ["การต้อนรับและนำทาง", "การเข้าไปพูดคุย", "การช่วยให้เข้ากับกลุ่ม"], "options": ["พอใจมาก", "ค่อนข้างพอใจ", "ปานกลาง", "ไม่ค่อยพอใจ", "ไม่พอใจมาก", "ไม่ได้ร่วม หรือไม่ทราบ"]},
            "s1q8": {"text": "คุณเห็นปฏิกิริยาหรือคำติชมจริง ๆ จากเพื่อนใหม่อย่างไรบ้าง"},
            "s1q9": {"text": "งานนี้ดูแลนักศึกษาที่มีภาษาและวัฒนธรรมต่างกันได้ดีเพียงใด", "options": ["ดีมาก", "ค่อนข้างดี", "ปานกลาง", "ยังไม่พอ", "ไม่ดีเลย", "ไม่ทราบ"]},
            "s1q10": {"text": "คุณมีส่วนรับใช้ด้านใดบ้าง", "options": ["การจัดสถานที่", "การต้อนรับ", "อาหาร", "การเปิดงาน", "การนมัสการ", "การแบ่งปันพระวจนะ", "ละครใบ้", "การร้องเพลงพิเศษ", "เกมถามตอบ", "ของขวัญ", "การจับฉลาก", "การปิดงาน", "พูดคุยและถ่ายรูปหลังจบงาน", "ประสานงาน", "เครื่องเสียงและสไลด์", "ถ่ายภาพ", "อื่น ๆ (โปรดระบุ)", "มาร่วมงานอย่างเดียว ไม่ได้ช่วยเตรียมหรือรับใช้"]},
            "s1q11": {"text": "คุณให้คะแนนการเตรียมงานและการรับใช้อย่างไร", "rows": ["การเตรียมล่วงหน้า", "การแบ่งงาน", "การสื่อสารและประสานงาน", "การซ้อม", "การทำงานร่วมกันในวันงาน", "การจัดภาระงาน"], "options": ["พอใจมาก", "ค่อนข้างพอใจ", "ปานกลาง", "ไม่ค่อยพอใจ", "ไม่พอใจมาก", "ไม่ได้ร่วม หรือไม่ทราบ"]},
            "s1q12": {"text": "ระหว่างเตรียมงานหรือรับใช้ มีปัญหาอะไรบ้าง คุณอยากให้ปรับปรุงอย่างไร"},
            "s1q13": {"text": "งานครั้งนี้ทำให้คุณรู้สึกอย่างไร", "options": ["ยินดี", "ขอบพระคุณ", "อิ่มใจ", "รู้สึกเป็นส่วนหนึ่ง", "ได้เติบโต", "มีความกดดัน", "เหนื่อย", "รู้สึกท้อ", "อื่น ๆ (โปรดระบุ)"]},
            "s1q14": {"text": "ระหว่างเตรียมงาน รับใช้ หรือร่วมงาน คุณรู้สึกถึงการสนับสนุน ความห่วงใย และกำลังใจจากพี่น้องหรือไม่", "options": ["รู้สึกได้อย่างเต็มที่", "ค่อนข้างรู้สึกได้", "ปานกลาง", "รู้สึกได้น้อย", "ไม่รู้สึก"]},
            "s1q15": {"text": "จากงานครั้งนี้ คุณได้อะไรฝ่ายจิตวิญญาณ ได้เติบโตอย่างไร หรือเข้าใจชีวิตคริสตจักรและการรับใช้ differently อย่างไร"},
            "s1q16": {"text": "คุณมีข้อเสนอแนะสำหรับงานปีหน้า หรือการดูแลเพื่อนใหม่หลังงานครั้งนี้หรือไม่"},
        },
    ),
}

# Fix accidental English leftover in Thai s1q15
S1_I18N["th"]["questions"]["s1q15"]["text"] = "จากงานครั้งนี้ คุณได้อะไรฝ่ายจิตวิญญาณ ได้เติบโตอย่างไร หรือเข้าใจชีวิตคริสตจักรและการรับใช้ในมุมใหม่ ๆ อย่างไร"

S1_I18N["id"] = pack(
    "Kuesioner 1 | Ulasan dan masukan acara Natal",
    "Untuk rekan pelayanan serta saudara-saudari yang terlibat dalam persekutuan | Sekitar 5–8 menit\n\nTerima kasih kepada setiap saudara-saudari atas persiapan yang sungguh-sungguh, pelayanan yang penuh jerih, dan keikutsertaan yang hangat dalam acara Natal ini. Silakan bagikan perasaan dan saran yang sebenarnya, supaya kita bersama-sama mengingat anugerah Tuhan, menarik pelajaran, dan saling menguatkan.",
    "Terima kasih atas kesediaan berbagi dengan jujur, dan terima kasih kepada setiap saudara-saudari yang sudah memberi diri dan melayani.\nSebab Allah bukan tidak adil, sehingga Ia lupa akan pekerjaanmu dan kasihmu yang kamu tunjukkan terhadap nama-Nya. — Ibrani 6:10 (kutipan)",
    {
        "s1q1": {"text": "Secara keseluruhan, seberapa puas Anda dengan acara ini?", "options": ["Sangat puas", "Cukup puas", "Biasa saja", "Kurang puas", "Sangat tidak puas", "Tidak ikut atau tidak tahu"]},
        "s1q2": {"text": "Bagaimana penilaian Anda terhadap setiap bagian acara?", "rows": ["Dekorasi", "Penyambutan", "Hidangan", "Pembukaan", "Pujian dan penyembahan", "Firman", "Pantomim", "Persembahan pujian", "Permainan tanya jawab", "Hadiah", "Undian", "Penutup", "Mengobrol dan berfoto setelah acara"], "options": ["Sangat puas", "Cukup puas", "Biasa saja", "Kurang puas", "Sangat tidak puas", "Tidak ikut atau tidak tahu"]},
        "s1q3": {"text": "Bagian mana yang paling layak dipertahankan?", "options": ["Dekorasi", "Penyambutan", "Hidangan", "Pembukaan", "Pujian dan penyembahan", "Firman", "Pantomim", "Persembahan pujian", "Permainan tanya jawab", "Hadiah", "Undian", "Penutup", "Mengobrol dan berfoto setelah acara", "Lainnya (mohon jelaskan)", "Belum ada"]},
        "s1q4": {"text": "Bagian mana yang paling perlu diperbaiki?", "options": ["Dekorasi", "Penyambutan", "Hidangan", "Pembukaan", "Pujian dan penyembahan", "Firman", "Pantomim", "Persembahan pujian", "Permainan tanya jawab", "Hadiah", "Undian", "Penutup", "Mengobrol dan berfoto setelah acara", "Lainnya (mohon jelaskan)", "Belum ada"]},
        "s1q5": {"text": "Bagaimana menurut Anda durasi acara secara keseluruhan dan perpindahan dari satu bagian ke bagian berikutnya?", "rows": ["Durasi keseluruhan", "Pembagian waktu", "Perpindahan antarbagian"], "options": ["Sangat pas", "Cukup pas", "Biasa saja", "Kurang pas", "Sangat tidak pas", "Tidak tahu"]},
        "s1q6": {"text": "Seberapa jelas acara ini menyampaikan makna Natal dan kabar Injil?", "options": ["Sangat jelas", "Cukup jelas", "Biasa saja", "Kurang jelas", "Sangat tidak jelas", "Tidak bisa menilai"]},
        "s1q7": {"text": "Bagaimana penyambutan, perhatian, dan bantuan agar teman baru merasa diterima?", "rows": ["Menyambut dan mengarahkan", "Mengajak berbicara", "Membantu mereka merasa diterima"], "options": ["Sangat puas", "Cukup puas", "Biasa saja", "Kurang puas", "Sangat tidak puas", "Tidak ikut atau tidak tahu"]},
        "s1q8": {"text": "Tanggapan atau masukan nyata apa yang Anda lihat dari teman-teman baru?"},
        "s1q9": {"text": "Seberapa baik acara ini memperhatikan mahasiswa dari bahasa dan budaya yang berbeda?", "options": ["Sangat baik", "Cukup baik", "Biasa saja", "Kurang baik", "Sangat kurang", "Tidak tahu"]},
        "s1q10": {"text": "Dalam pelayanan apa saja Anda ikut serta?", "options": ["Dekorasi", "Penyambutan", "Hidangan", "Pembukaan", "Pujian dan penyembahan", "Firman", "Pantomim", "Persembahan pujian", "Permainan tanya jawab", "Hadiah", "Undian", "Penutup", "Mengobrol dan berfoto setelah acara", "Koordinasi", "Suara dan slide", "Fotografi", "Lainnya (mohon jelaskan)", "Hanya ikut acara, tidak membantu persiapan atau pelayanan"]},
        "s1q11": {"text": "Bagaimana penilaian Anda terhadap persiapan dan pelayanan?", "rows": ["Persiapan awal", "Pembagian tugas", "Komunikasi dan koordinasi", "Latihan", "Kerja sama di hari acara", "Pengaturan beban kerja"], "options": ["Sangat puas", "Cukup puas", "Biasa saja", "Kurang puas", "Sangat tidak puas", "Tidak ikut atau tidak tahu"]},
        "s1q12": {"text": "Masalah konkret apa yang muncul saat persiapan atau pelayanan? Bagaimana usul perbaikan Anda?"},
        "s1q13": {"text": "Perasaan apa yang Anda alami melalui acara ini?", "options": ["Sukacita", "Syukur", "Merasa berarti", "Merasa diterima sebagai bagian dari kelompok", "Bertumbuh", "Merasa tertekan", "Lelah", "Merasa kecewa atau gagal", "Lainnya (mohon jelaskan)"]},
        "s1q14": {"text": "Selama persiapan, pelayanan, atau saat ikut acara, apakah Anda merasakan dukungan, perhatian, dan semangat dari saudara-saudari?", "options": ["Sangat merasakannya", "Cukup merasakannya", "Biasa saja", "Kurang merasakannya", "Tidak merasakannya"]},
        "s1q15": {"text": "Dalam acara ini, apa yang Anda dapat secara rohani, pertumbuhan pribadi, atau pemahaman baru tentang hidup bersekutu dan pelayanan?"},
        "s1q16": {"text": "Apakah Anda punya saran untuk acara tahun depan, atau untuk perhatian lanjutan kepada teman baru dari acara ini?"},
    },
)

S1_I18N["uz"] = pack(
    "1-so‘rovnoma | Rojdestvo tadbirini yakunlash va fikr-mulohaza",
    "Xizmatdoshlar hamda jamoat hayotiga bog‘langan aka-uka va opa-singillar uchun | Taxminan 5–8 daqiqa\n\nUshbu Rojdestvo tadbiriga puxta tayyorgarlik ko‘rgan, sidqidildan xizmat qilgan va chin dildan qatnashgan har bir aka-uka va opa-singilga rahmat! Haqiqiy his-tuyg‘ularingiz va takliflaringizni bo‘lishing, toki birga Xudoning inoyatini sanab, tajribadan saboq olib, bir-birimizni ruhlantiraylik.",
    "Samimiy bo‘lishganingiz uchun rahmat. O‘zini bag‘ishlagan va xizmat qilgan har bir aka-uka va opa-singilga ham tashakkur.\nChunki Xudo adolatsiz emas. U sizning qilgan ishingizni va Uning nomi uchun ko‘rsatgan sevgingizni unutmaydi. — Ibroniylarga 6:10 (parcha)",
    {
        "s1q1": {"text": "Umuman olganda, ushbu tadbirdan qanchalik mamnun bo‘ldingiz?", "options": ["Juda mamnunman", "Ancha mamnunman", "O‘rtacha", "Unchalik mamnun emasman", "Umuman mamnun emasman", "Qatnashmadim yoki bilmayman"]},
        "s1q2": {"text": "Tadbirning har bir qismini qanday baholaysiz?", "rows": ["Bezak", "Kutib olish", "Taom", "Ochilish", "Hamdu sano", "Va’z", "Pantomima", "Maxsus qo‘shiq", "Savol-javob o‘yini", "Sovg‘alar", "Yutuqli o‘yin", "Yakun", "Tadbirdan keyin suhbat va suratga tushish"], "options": ["Juda mamnunman", "Ancha mamnunman", "O‘rtacha", "Unchalik mamnun emasman", "Umuman mamnun emasman", "Qatnashmadim yoki bilmayman"]},
        "s1q3": {"text": "Qaysi qismlarni saqlab qolish eng muhim?", "options": ["Bezak", "Kutib olish", "Taom", "Ochilish", "Hamdu sano", "Va’z", "Pantomima", "Maxsus qo‘shiq", "Savol-javob o‘yini", "Sovg‘alar", "Yutuqli o‘yin", "Yakun", "Tadbirdan keyin suhbat va suratga tushish", "Boshqa (iltimos, yozing)", "Hozircha yo‘q"]},
        "s1q4": {"text": "Qaysi qismlarni yaxshilash eng zarur?", "options": ["Bezak", "Kutib olish", "Taom", "Ochilish", "Hamdu sano", "Va’z", "Pantomima", "Maxsus qo‘shiq", "Savol-javob o‘yini", "Sovg‘alar", "Yutuqli o‘yin", "Yakun", "Tadbirdan keyin suhbat va suratga tushish", "Boshqa (iltimos, yozing)", "Hozircha yo‘q"]},
        "s1q5": {"text": "Tadbirning umumiy davomiyligi va qismlarning bir-biriga ulanishi qanday bo‘ldi?", "rows": ["Umumiy davomiylik", "Vaqt taqsimoti", "Qismlarning ulanishi"], "options": ["Juda ma’qul", "Ancha ma’qul", "O‘rtacha", "Unchalik ma’qul emas", "Umuman ma’qul emas", "Bilmayman"]},
        "s1q6": {"text": "Tadbir Rojdestvoning ma’nosi va Xushxabarni qanchalik aniq yetkazdi?", "options": ["Juda aniq", "Ancha aniq", "O‘rtacha", "Unchalik aniq emas", "Umuman aniq emas", "Baholay olmayman"]},
        "s1q7": {"text": "Yangi do‘stlarni kutib olish, ularga g‘amxo‘rlik qilish va jamoaga qo‘shilishiga yordam berish qanday bo‘ldi?", "rows": ["Kutib olish va yo‘l ko‘rsatish", "O‘zi borib suhbatlashish", "Jamoaga qo‘shilishiga yordam berish"], "options": ["Juda mamnunman", "Ancha mamnunman", "O‘rtacha", "Unchalik mamnun emasman", "Umuman mamnun emasman", "Qatnashmadim yoki bilmayman"]},
        "s1q8": {"text": "Yangi do‘stlarda qanday haqiqiy munosabat yoki fikrni ko‘rdingiz?"},
        "s1q9": {"text": "Turli til va madaniyatdagi talabalarga g‘amxo‘rlik qanchalik yetarli bo‘ldi?", "options": ["Juda yetarli", "Ancha yetarli", "O‘rtacha", "Unchalik yetarli emas", "Umuman yetarli emas", "Bilmayman"]},
        "s1q10": {"text": "Qaysi xizmatlarda qatnashdingiz?", "options": ["Bezak", "Kutib olish", "Taom", "Ochilish", "Hamdu sano", "Va’z", "Pantomima", "Maxsus qo‘shiq", "Savol-javob o‘yini", "Sovg‘alar", "Yutuqli o‘yin", "Yakun", "Tadbirdan keyin suhbat va suratga tushish", "Muvofiqlashtirish", "Ovoz va slaydlar", "Suratga olish", "Boshqa (iltimos, yozing)", "Faqat tadbirga keldim, tayyorgarlik yoki xizmatda qatnashmadim"]},
        "s1q11": {"text": "Tayyorgarlik va xizmat jarayonini qanday baholaysiz?", "rows": ["Oldindan tayyorgarlik", "Vazifalar taqsimoti", "Muloqot va muvofiqlashtirish", "Mashq", "Tadbir kunidagi hamkorlik", "Ish hajmining taqsimoti"], "options": ["Juda mamnunman", "Ancha mamnunman", "O‘rtacha", "Unchalik mamnun emasman", "Umuman mamnun emasman", "Qatnashmadim yoki bilmayman"]},
        "s1q12": {"text": "Tayyorgarlik yoki xizmatda qanday aniq muammolar bo‘ldi? Qanday yaxshilashni taklif qilasiz?"},
        "s1q13": {"text": "Bu tadbir sizda qanday his uyg‘otdi?", "options": ["Quvonch", "Shukronalik", "To‘liqlik hissi", "O‘zimni jamoaga tegishli his qildim", "O‘sdim", "Bosim", "Charchoq", "Ruhiy tushkunlik", "Boshqa (iltimos, yozing)"]},
        "s1q14": {"text": "Tayyorgarlik, xizmat yoki tadbirda aka-uka va opa-singillarning qo‘llab-quvvatlashi, g‘amxo‘rligi va daldasini his qildingizmi?", "options": ["To‘liq his qildim", "Ancha his qildim", "O‘rtacha", "Kamroq his qildim", "His qilmadim"]},
        "s1q15": {"text": "Bu tadbirda qanday ruhiy foyda, shaxsiy o‘sish yoki jamoat hayoti va xizmat haqida yangi tushunchaga ega bo‘ldingiz?"},
        "s1q16": {"text": "Kelasi yilgi tadbir yoki bu safargi yangi do‘stlarga keyingi g‘amxo‘rlik haqida yana qanday taklifingiz bor?"},
    },
)

S1_I18N["lo"] = pack(
    "ແບບສຳຫຼວດທີ 1 | ທົບທວນ ແລະ ຮັບຟັງຄຳຄິດເຫັນຫຼັງງານຄຣິສມາດ",
    "ສຳລັບຜູ້ຮັບໃຊ້ຮ່ວມກັນ ແລະ ພີ່ນ້ອງທີ່ຜູກພັນກັບຊີວິດຄຣິສຕະຈັກ | ປະມານ 5–8 ນາທີ\n\nຂອບໃຈພີ່ນ້ອງທຸກຄົນທີ່ຕັ້ງໃຈກະກຽມ, ຮັບໃຊ້ດ້ວຍຄວາມພາກພຽນ ແລະ ເຂົ້າຮ່ວມງານຄຣິສມາດຄັ້ງນີ້ຢ່າງເຕັມໃຈ. ຂໍເຊີນແບ່ງປັນຄວາມຮູ້ສຶກ ແລະ ຄຳແນະນຳຕາມຈິງ ເພື່ອພວກເຮົາຈະໄດ້ນັບພຣະຄຸນຂອງພຣະເຈົ້າຮ່ວມກັນ, ສະຫຼຸບບົດຮຽນ ແລະ ໃຫ້ກຳລັງໃຈກັນ.",
    "ຂອບໃຈທີ່ແບ່ງປັນຢ່າງຈິງໃຈ ແລະ ຂອບໃຈພີ່ນ້ອງທຸກຄົນທີ່ຖວາຍຕົວ ແລະ ຮັບໃຊ້.\nເພາະວ່າພຣະເຈົ້າບໍ່ໄດ້ອະຍຸດຕິທຳ ພຣະອົງຈະບໍ່ລືມການງານທີ່ພວກເຈົ້າໄດ້ເຮັດ ແລະ ຄວາມຮັກທີ່ພວກເຈົ້າໄດ້ສະແດງຕໍ່ພຣະນາມຂອງພຣະອົງ. — ເຮັບເຣີ 6:10 (ຕອນຫຍໍ້)",
    {
        "s1q1": {"text": "ໂດຍລວມແລ້ວ ທ່ານພໍໃຈກັບງານຄັ້ງນີ້ຫຼາຍປານໃດ?", "options": ["ພໍໃຈຫຼາຍ", "ຂ້ອນຂ້າງພໍໃຈ", "ປານກາງ", "ບໍ່ຄ່ອຍພໍໃຈ", "ບໍ່ພໍໃຈຫຼາຍ", "ບໍ່ໄດ້ເຂົ້າຮ່ວມ ຫຼື ບໍ່ຮູ້"]},
        "s1q2": {"text": "ທ່ານໃຫ້ຄະແນນແຕ່ລະຊ່ວງຂອງງານແນວໃດ?", "rows": ["ການຈັດສະຖານທີ່", "ການຕ້ອນຮັບ", "ອາຫານ", "ການເປີດງານ", "ການນະມັດສະການ", "ການແບ່ງປັນພຣະຄຳ", "ລະຄອນໃບ້", "ການຮ້ອງເພງພິເສດ", "ເກມຖາມຕອບ", "ຂອງຂວັນ", "ການຈັບສະຫຼາກ", "ການປິດງານ", "ລົມກັນ ແລະ ຖ່າຍຮູບຫຼັງຈົບງານ"], "options": ["ພໍໃຈຫຼາຍ", "ຂ້ອນຂ້າງພໍໃຈ", "ປານກາງ", "ບໍ່ຄ່ອຍພໍໃຈ", "ບໍ່ພໍໃຈຫຼາຍ", "ບໍ່ໄດ້ເຂົ້າຮ່ວມ ຫຼື ບໍ່ຮູ້"]},
        "s1q3": {"text": "ຊ່ວງໃດຄວນເກັບໄວ້ທີ່ສຸດ?", "options": ["ການຈັດສະຖານທີ່", "ການຕ້ອນຮັບ", "ອາຫານ", "ການເປີດງານ", "ການນະມັດສະການ", "ການແບ່ງປັນພຣະຄຳ", "ລະຄອນໃບ້", "ການຮ້ອງເພງພິເສດ", "ເກມຖາມຕອບ", "ຂອງຂວັນ", "ການຈັບສະຫຼາກ", "ການປິດງານ", "ລົມກັນ ແລະ ຖ່າຍຮູບຫຼັງຈົບງານ", "ອື່ນໆ (ກະລຸນາລະບຸ)", "ຍັງບໍ່ມີ"]},
        "s1q4": {"text": "ຊ່ວງໃດຄວນປັບປຸງຫຼາຍທີ່ສຸດ?", "options": ["ການຈັດສະຖານທີ່", "ການຕ້ອນຮັບ", "ອາຫານ", "ການເປີດງານ", "ການນະມັດສະການ", "ການແບ່ງປັນພຣະຄຳ", "ລະຄອນໃບ້", "ການຮ້ອງເພງພິເສດ", "ເກມຖາມຕອບ", "ຂອງຂວັນ", "ການຈັບສະຫຼາກ", "ການປິດງານ", "ລົມກັນ ແລະ ຖ່າຍຮູບຫຼັງຈົບງານ", "ອື່ນໆ (ກະລຸນາລະບຸ)", "ຍັງບໍ່ມີ"]},
        "s1q5": {"text": "ທ່ານຄິດວ່າໄລຍະເວລາຂອງງານໂດຍລວມ ແລະ ການຕໍ່ກັນຂອງແຕ່ລະຊ່ວງເປັນແນວໃດ?", "rows": ["ໄລຍະເວລາໂດຍລວມ", "ການແບ່ງເວລາ", "ການຕໍ່ກັນຂອງແຕ່ລະຊ່ວງ"], "options": ["ເໝາະສົມຫຼາຍ", "ຂ້ອນຂ້າງເໝາະສົມ", "ປານກາງ", "ບໍ່ຄ່ອຍເໝາະສົມ", "ບໍ່ເໝາະສົມຫຼາຍ", "ບໍ່ຮູ້"]},
        "s1q6": {"text": "ງານນີ້ສື່ຄວາມໝາຍຂອງຄຣິສມາດ ແລະ ຂ່າວປະເສີດໄດ້ຊັດເຈນປານໃດ?", "options": ["ຊັດເຈນຫຼາຍ", "ຂ້ອນຂ້າງຊັດເຈນ", "ປານກາງ", "ບໍ່ຄ່ອຍຊັດເຈນ", "ບໍ່ຊັດເຈນຫຼາຍ", "ຕັດສິນບໍ່ໄດ້"]},
        "s1q7": {"text": "ການຕ້ອນຮັບ ເອົາໃຈໃສ່ ແລະ ຊ່ວຍໝູ່ໃໝ່ໃຫ້ເຂົ້າກັບກຸ່ມ ເປັນແນວໃດ?", "rows": ["ການຕ້ອນຮັບ ແລະ ນຳທາງ", "ການເຂົ້າໄປລົມນຳ", "ການຊ່ວຍໃຫ້ເຂົ້າກັບກຸ່ມ"], "options": ["ພໍໃຈຫຼາຍ", "ຂ້ອນຂ້າງພໍໃຈ", "ປານກາງ", "ບໍ່ຄ່ອຍພໍໃຈ", "ບໍ່ພໍໃຈຫຼາຍ", "ບໍ່ໄດ້ເຂົ້າຮ່ວມ ຫຼື ບໍ່ຮູ້"]},
        "s1q8": {"text": "ທ່ານເຫັນປະຕິກິລິຍາ ຫຼື ຄຳຄິດເຫັນທີ່ແທ້ຈິງຈາກໝູ່ໃໝ່ແນວໃດແດ່?"},
        "s1q9": {"text": "ງານນີ້ດູແລນັກສຶກສາທີ່ມີພາສາ ແລະ ວັດທະນະທຳຕ່າງກັນໄດ້ດີປານໃດ?", "options": ["ດີຫຼາຍ", "ຂ້ອນຂ້າງດີ", "ປານກາງ", "ຍັງບໍ່ພໍ", "ບໍ່ດີເລີຍ", "ບໍ່ຮູ້"]},
        "s1q10": {"text": "ທ່ານໄດ້ຮັບໃຊ້ໃນດ້ານໃດແດ່?", "options": ["ການຈັດສະຖານທີ່", "ການຕ້ອນຮັບ", "ອາຫານ", "ການເປີດງານ", "ການນະມັດສະການ", "ການແບ່ງປັນພຣະຄຳ", "ລະຄອນໃບ້", "ການຮ້ອງເພງພິເສດ", "ເກມຖາມຕອບ", "ຂອງຂວັນ", "ການຈັບສະຫຼາກ", "ການປິດງານ", "ລົມກັນ ແລະ ຖ່າຍຮູບຫຼັງຈົບງານ", "ການປະສານງານ", "ສຽງ ແລະ ສະໄລດ໌", "ການຖ່າຍຮູບ", "ອື່ນໆ (ກະລຸນາລະບຸ)", "ມາຮ່ວມງານຢ່າງດຽວ ບໍ່ໄດ້ຊ່ວຍກະກຽມ ຫຼື ຮັບໃຊ້"]},
        "s1q11": {"text": "ທ່ານໃຫ້ຄະແນນການກະກຽມ ແລະ ການຮັບໃຊ້ແນວໃດ?", "rows": ["ການກະກຽມລ່ວງໜ້າ", "ການແບ່ງວຽກ", "ການສື່ສານ ແລະ ປະສານງານ", "ການຊ້ອມ", "ການເຮັດວຽກຮ່ວມກັນໃນມື້ງານ", "ການຈັດປະລິມານວຽກ"], "options": ["ພໍໃຈຫຼາຍ", "ຂ້ອນຂ້າງພໍໃຈ", "ປານກາງ", "ບໍ່ຄ່ອຍພໍໃຈ", "ບໍ່ພໍໃຈຫຼາຍ", "ບໍ່ໄດ້ເຂົ້າຮ່ວມ ຫຼື ບໍ່ຮູ້"]},
        "s1q12": {"text": "ໃນລະຫວ່າງກະກຽມ ຫຼື ຮັບໃຊ້ ມີບັນຫາຫຍັງແດ່? ທ່ານຢາກໃຫ້ປັບປຸງແນວໃດ?"},
        "s1q13": {"text": "ງານຄັ້ງນີ້ເຮັດໃຫ້ທ່ານຮູ້ສຶກແນວໃດ?", "options": ["ຍິນດີ", "ຂອບພຣະຄຸນ", "ອີ່ມໃຈ", "ຮູ້ສຶກເປັນສ່ວນໜຶ່ງ", "ໄດ້ເຕີບໂຕ", "ມີຄວາມກົດດັນ", "ເມື່ອຍ", "ຮູ້ສຶກທໍ້ໃຈ", "ອື່ນໆ (ກະລຸນາລະບຸ)"]},
        "s1q14": {"text": "ໃນລະຫວ່າງກະກຽມ ຮັບໃຊ້ ຫຼື ເຂົ້າຮ່ວມງານ ທ່ານຮູ້ສຶກເຖິງການສະໜັບສະໜູນ ຄວາມຫ່ວງໃຍ ແລະ ກຳລັງໃຈຈາກພີ່ນ້ອງບໍ?", "options": ["ຮູ້ສຶກໄດ້ຢ່າງເຕັມທີ່", "ຂ້ອນຂ້າງຮູ້ສຶກໄດ້", "ປານກາງ", "ຮູ້ສຶກໄດ້ໜ້ອຍ", "ບໍ່ຮູ້ສຶກ"]},
        "s1q15": {"text": "ຈາກງານຄັ້ງນີ້ ທ່ານໄດ້ຫຍັງຝ່າຍວິນຍານ ໄດ້ເຕີບໂຕແນວໃດ ຫຼື ເຂົ້າໃຈຊີວິດຄຣິສຕະຈັກ ແລະ ການຮັບໃຊ້ໃນມຸມໃໝ່ແນວໃດ?"},
        "s1q16": {"text": "ທ່ານມີຄຳແນະນຳສຳລັບງານປີໜ້າ ຫຼື ການດູແລໝູ່ໃໝ່ຫຼັງງານຄັ້ງນີ້ບໍ?"},
    },
)

S2_I18N = {
    "en": pack(
        "Questionnaire 2 | Christmas Event Experience and Feedback",
        "For invited friends and classmates | About 3–5 minutes\n\nWe are glad you came to our Christmas event. We would like to hear how you really felt, so we can make future events better. You do not need to write your name. There are no right or wrong answers. Please share freely.",
        "Thank you for taking the time to share. We are glad we could spend Christmas with you.",
        {
            "s2q1": {"text": "Is this the first time you have joined an event we hosted?", "options": ["Yes", "No", "Not sure"]},
            "s2q2": {"text": "How was your overall experience of this event?", "options": ["I loved it", "I liked it", "It was okay", "I did not like it much", "I did not like it at all"]},
            "s2q3": {"text": "Which parts did you enjoy?", "options": ["The decorations", "The meal", "The opening", "Worship (singing together)", "The message", "The mime", "Special singing", "The quiz game", "Gifts", "The lucky draw", "Chatting and photos", "Other (please specify)", "Nothing in particular"]},
            "s2q4": {"text": "During the event, did you feel welcomed and treated kindly?", "options": ["Very clearly", "Quite clearly", "Somewhat", "Not very clearly", "Not at all"]},
            "s2q5": {"text": "How did the length of the event feel?", "options": ["Too long", "A bit long", "Just right", "A bit short", "Too short"]},
            "s2q6": {"text": "Was there anything that made you uncomfortable, hard to understand, or hard to join in?"},
            "s2q7": {"text": "After the event, do you understand the meaning of Christmas in a new way?", "options": ["I understand a lot more", "I understand a bit more", "Not much has changed", "I still do not understand it very well"]},
            "s2q8": {"text": "Was there anything that stayed with you, or made you think?"},
            "s2q9": {"text": "Is there anything about Christmas, Jesus, or the Christian faith you would like to understand better?", "options": ["The meaning of Christmas", "Who Jesus is", "What Christians believe", "What the Bible is about", "How faith relates to daily life", "Another question I have (please specify)", "Nothing for now"]},
            "s2q10": {"text": "If there is another event later, would you like to come?", "options": ["Yes", "It depends on the time and the event", "Not for now"]},
            "s2q11": {"text": "What kinds of events are you interested in?", "options": ["Sharing a meal", "Outdoor activities", "Board games or interactive games", "Music events", "Festival events", "Conversations about faith", "Book sharing", "Other (please specify)", "Nothing for now"]},
            "s2q12": {"text": "Do you have any other suggestions, or anything you would like to say to us?"},
            "s2q13": {"text": "If you are still curious about the Christian faith, have questions, or would like to know more, we would be glad to keep talking with you. Would you like us to contact you later?", "options": ["I would like to talk more about faith", "I would like to hear about future events", "Both", "Not for now"]},
            "s2q14": {"text": "If it is convenient, you are welcome to leave your name and a way to contact you.", "hint": "Name: __________    WeChat or another contact: __________ Your contact details will only be used for the follow-up conversation or event invitation you chose. They will not be made public. Whether you leave them is entirely up to you."},
        },
    ),
    "th": pack(
        "แบบสอบถามที่ 2 | ประสบการณ์และข้อเสนอแนะต่องานคริสต์มาส",
        "สำหรับเพื่อนและเพื่อนร่วมชั้นที่ได้รับเชิญ | ใช้เวลาประมาณ 3–5 นาที\n\nดีใจที่คุณมาร่วมงานคริสต์มาสของเรา เราอยากฟังความรู้สึกจริง ๆ ของคุณ เพื่อจัดงานครั้งต่อไปให้ดีขึ้น แบบสอบถามนี้ไม่ต้องลงชื่อ ไม่มีคำตอบที่ถูกหรือผิด แบ่งปันได้อย่างอิสระ",
        "ขอบคุณที่สละเวลาแบ่งปัน และดีใจที่ได้ใช้เวลาคริสต์มาสร่วมกับคุณในครั้งนี้",
        {
            "s2q1": {"text": "นี่เป็นครั้งแรกที่คุณมาร่วมงานที่เราจัดหรือไม่", "options": ["ใช่", "ไม่ใช่", "ไม่แน่ใจ"]},
            "s2q2": {"text": "โดยรวมแล้ว คุณรู้สึกอย่างไรกับงานครั้งนี้", "options": ["ชอบมาก", "ค่อนข้างชอบ", "เฉย ๆ", "ไม่ค่อยชอบ", "ไม่ชอบมาก"]},
            "s2q3": {"text": "คุณชอบช่วงไหนบ้าง", "options": ["การจัดสถานที่", "อาหาร", "การเปิดงาน", "การนมัสการ (ร้องเพลงด้วยกัน)", "การแบ่งปันข้อคิด", "ละครใบ้", "การร้องเพลงพิเศษ", "เกมถามตอบ", "ของขวัญ", "การจับฉลาก", "พูดคุยและถ่ายรูป", "อื่น ๆ (โปรดระบุ)", "ไม่มีช่วงที่ชอบเป็นพิเศษ"]},
            "s2q4": {"text": "ในงาน คุณรู้สึกถึงการต้อนรับและความเป็นมิตรหรือไม่", "options": ["ชัดเจนมาก", "ค่อนข้างชัดเจน", "ปานกลาง", "ไม่ค่อยชัด", "ไม่รู้สึกเลย"]},
            "s2q5": {"text": "คุณรู้สึกว่างานยาวแค่ไหน", "options": ["ยาวเกินไป", "ยาวไปหน่อย", "พอดี", "สั้นไปหน่อย", "สั้นเกินไป"]},
            "s2q6": {"text": "มีจุดไหนที่ทำให้คุณอึดอัด เข้าใจยาก หรือเข้าร่วมได้ลำบากหรือไม่"},
            "s2q7": {"text": "หลังร่วมงาน คุณเข้าใจความหมายของคริสต์มาสมากขึ้นหรือไม่", "options": ["เข้าใจมากขึ้นมาก", "เข้าใจมากขึ้นบ้าง", "ไม่ต่างจากเดิมมาก", "ยังไม่ค่อยเข้าใจ"]},
            "s2q8": {"text": "มีเนื้อหาใดที่คุณจำได้ หรือทำให้คุณคิดต่อหรือไม่"},
            "s2q9": {"text": "เรื่องคริสต์มาส พระเยซู หรือความเชื่อคริสเตียน มีอะไรที่คุณอยากรู้เพิ่มหรือไม่", "options": ["ความหมายของคริสต์มาส", "พระเยซูคือใคร", "คริสเตียนเชื่ออะไร", "พระคัมภีร์พูดถึงอะไร", "ความเชื่อเกี่ยวกับชีวิตประจำวันอย่างไร", "มีคำถามอื่นที่อยากรู้ (โปรดระบุ)", "ยังไม่มี"]},
            "s2q10": {"text": "ถ้ามีงานอีกในภายหลัง คุณอยากมาร่วมหรือไม่", "options": ["อยากมา", "ขึ้นกับเวลาและเนื้องาน", "ยังไม่คิด"]},
            "s2q11": {"text": "คุณสนใจงานแบบไหนบ้าง", "options": ["กินข้าวด้วยกัน", "กิจกรรมกลางแจ้ง", "บอร์ดเกมหรือเกมที่เล่นด้วยกัน", "กิจกรรมดนตรี", "งานเทศกาล", "พูดคุยเรื่องความเชื่อ", "แบ่งปันหนังสือ", "อื่น ๆ (โปรดระบุ)", "ยังไม่มี"]},
            "s2q12": {"text": "คุณมีข้อเสนอแนะ หรืออยากบอกอะไรกับเราอีกหรือไม่"},
            "s2q13": {"text": "ถ้าคุณยังสงสัยหรือมีคำถามเกี่ยวกับความเชื่อคริสเตียน หรืออยากรู้เพิ่ม เรายินดีคุยต่อ คุณอยากให้เราติดต่อภายหลังหรือไม่", "options": ["อยากคุยเรื่องความเชื่อเพิ่ม", "อยากรับข่าวงานครั้งต่อไป", "ทั้งสองอย่าง", "ยังไม่ต้องการ"]},
            "s2q14": {"text": "ถ้าสะดวก ยินดีให้คุณทิ้งชื่อและช่องทางติดต่อไว้", "hint": "ชื่อที่ใช้เรียก: __________    วีแชทหรือช่องทางอื่น: __________ ข้อมูลติดต่อจะใช้เฉพาะการคุยต่อหรือการเชิญงานตามที่คุณเลือก จะไม่เปิดเผย และจะทิ้งหรือไม่ก็ขึ้นกับคุณทั้งหมด"},
        },
    ),
    "id": pack(
        "Kuesioner 2 | Pengalaman dan masukan acara Natal",
        "Untuk teman dan teman sekelas yang diundang | Sekitar 3–5 menit\n\nKami senang Anda datang ke acara Natal kami. Kami ingin mendengar perasaan Anda yang sebenarnya, supaya acara berikutnya bisa lebih baik. Kuesioner ini tidak perlu nama. Tidak ada jawaban benar atau salah. Silakan berbagi dengan bebas.",
        "Terima kasih sudah meluangkan waktu untuk berbagi. Kami senang bisa merayakan Natal bersama Anda kali ini.",
        {
            "s2q1": {"text": "Apakah ini pertama kalinya Anda ikut acara yang kami adakan?", "options": ["Ya", "Tidak", "Tidak yakin"]},
            "s2q2": {"text": "Bagaimana pengalaman Anda secara keseluruhan dalam acara ini?", "options": ["Sangat suka", "Cukup suka", "Biasa saja", "Kurang suka", "Sangat tidak suka"]},
            "s2q3": {"text": "Bagian mana yang Anda sukai?", "options": ["Dekorasi tempat", "Hidangan", "Pembukaan", "Pujian (menyanyi bersama)", "Pesan yang dibagikan", "Pantomim", "Persembahan pujian", "Permainan tanya jawab", "Hadiah", "Undian", "Mengobrol dan berfoto", "Lainnya (mohon jelaskan)", "Tidak ada bagian yang khususnya saya sukai"]},
            "s2q4": {"text": "Selama acara, apakah Anda merasa disambut dan diperlakukan dengan ramah?", "options": ["Sangat terasa", "Cukup terasa", "Biasa saja", "Kurang terasa", "Sama sekali tidak"]},
            "s2q5": {"text": "Bagaimana menurut Anda durasi acara ini?", "options": ["Terlalu lama", "Agak lama", "Pas", "Agak singkat", "Terlalu singkat"]},
            "s2q6": {"text": "Apakah ada bagian yang membuat Anda tidak nyaman, sulit dipahami, atau sulit diikuti?"},
            "s2q7": {"text": "Setelah ikut acara, apakah Anda memahami makna Natal dengan cara yang baru?", "options": ["Saya memahami jauh lebih banyak", "Saya memahami sedikit lebih banyak", "Tidak banyak berubah", "Masih kurang memahami"]},
            "s2q8": {"text": "Apakah ada isi yang membekas, atau membuat Anda berpikir?"},
            "s2q9": {"text": "Apakah ada hal tentang Natal, Yesus, atau iman Kristen yang ingin Anda pahami lebih lanjut?", "options": ["Makna Natal", "Siapa Yesus", "Apa yang dipercayai orang Kristen", "Apa isi Alkitab", "Hubungan iman dengan hidup sehari-hari", "Ada pertanyaan lain yang ingin saya tanyakan (mohon jelaskan)", "Belum ada"]},
            "s2q10": {"text": "Jika nanti ada acara lagi, apakah Anda bersedia datang?", "options": ["Bersedia", "Tergantung waktu dan isi acaranya", "Belum mempertimbangkan"]},
            "s2q11": {"text": "Jenis acara apa yang Anda minati?", "options": ["Makan bersama", "Kegiatan di luar ruangan", "Permainan papan atau permainan interaktif", "Kegiatan musik", "Acara hari raya", "Percakapan tentang iman", "Berbagi buku", "Lainnya (mohon jelaskan)", "Belum ada"]},
            "s2q12": {"text": "Apakah Anda punya saran lain, atau sesuatu yang ingin disampaikan kepada kami?"},
            "s2q13": {"text": "Jika Anda masih penasaran atau punya pertanyaan tentang iman Kristen, atau ingin tahu lebih banyak, kami senang melanjutkan percakapan. Apakah Anda bersedia kami hubungi nanti?", "options": ["Saya ingin berbicara lebih lanjut tentang iman", "Saya ingin menerima kabar acara berikutnya", "Keduanya", "Belum perlu"]},
            "s2q14": {"text": "Jika berkenan, silakan tinggalkan nama panggilan dan cara menghubungi Anda.", "hint": "Nama panggilan: __________    WeChat atau kontak lain: __________ Kontak Anda hanya dipakai untuk percakapan lanjutan atau undangan acara yang Anda pilih, tidak akan dipublikasikan, dan sepenuhnya terserah Anda apakah mau meninggalkannya."},
        },
    ),
    "uz": pack(
        "2-so‘rovnoma | Rojdestvo tadbiridagi taassurot va fikrlar",
        "Taklif qilingan do‘stlar va kursdoshlar uchun | Taxminan 3–5 daqiqa\n\nRojdestvo tadbirimizga kelganingizdan xursandmiz. Keyingi tadbirlarni yaxshiroq qilish uchun haqiqiy taassurotingizni eshitmoqchimiz. So‘rovnomaga ism yozish shart emas. To‘g‘ri yoki noto‘g‘ri javob yo‘q. Bemalol bo‘lishing.",
        "Vaqt ajratib bo‘lishganingiz uchun rahmat. Bu safar Rojdestvoni siz bilan birga o‘tkazganimizdan xursandmiz.",
        {
            "s2q1": {"text": "Bu biz o‘tkazgan tadbirga birinchi marta kelishingizmi?", "options": ["Ha", "Yo‘q", "Aniq bilmayman"]},
            "s2q2": {"text": "Umuman olganda, bu tadbir sizga qanday taassurot qoldirdi?", "options": ["Juda yoqdi", "Ancha yoqdi", "O‘rtacha", "Unchalik yoqmadi", "Umuman yoqmadi"]},
            "s2q3": {"text": "Qaysi qismlar sizga ko‘proq yoqdi?", "options": ["Joyning bezagi", "Taom", "Ochilish", "Hamdu sano (birga qo‘shiq aytish)", "Xabar ulashish", "Pantomima", "Maxsus qo‘shiq", "Savol-javob o‘yini", "Sovg‘alar", "Yutuqli o‘yin", "Suhbat va suratga tushish", "Boshqa (iltimos, yozing)", "Alohida yoqqan qism bo‘lmadi"]},
            "s2q4": {"text": "Tadbir davomida o‘zingizni kutib olingan va samimiy munosabatda his qildingizmi?", "options": ["Juda aniq sezildi", "Ancha sezildi", "O‘rtacha", "Unchalik sezilmadi", "Umuman sezilmadi"]},
            "s2q5": {"text": "Tadbir davomiyligi sizga qanday tuyuldi?", "options": ["Juda uzun", "Biroz uzun", "Ayni muddao", "Biroz qisqa", "Juda qisqa"]},
            "s2q6": {"text": "Sizni noqulay qilgan, tushunish yoki qatnashish qiyin bo‘lgan joy bo‘ldimi?"},
            "s2q7": {"text": "Tadbirdan keyin Rojdestvoning ma’nosini yangicha tushundingizmi?", "options": ["Ancha ko‘p yangi narsa tushundim", "Biroz yangi narsa tushundim", "Sezilarli o‘zgarish bo‘lmadi", "Hali unchalik tushunmayman"]},
            "s2q8": {"text": "Esingizda qolgan yoki sizni o‘ylantirgan biror narsa bo‘ldimi?"},
            "s2q9": {"text": "Rojdestvo, Iso yoki masihiylik e’tiqodi haqida yana bilmoqchi bo‘lgan narsangiz bormi?", "options": ["Rojdestvoning ma’nosi", "Iso kim", "Masihiylar nimaga ishonadi", "Muqaddas Kitob nima haqida", "E’tiqodning kundalik hayot bilan bog‘liqligi", "Yana bilmoqchi bo‘lgan boshqa savolim bor (iltimos, yozing)", "Hozircha yo‘q"]},
            "s2q10": {"text": "Keyinroq yana tadbir bo‘lsa, kelishni xohlaysizmi?", "options": ["Xohlayman", "Vaqt va tadbir mazmuniga bog‘liq", "Hozircha o‘ylamayman"]},
            "s2q11": {"text": "Qanday tadbirlar sizni qiziqtiradi?", "options": ["Birga ovqatlanish", "Ochiq havodagi tadbirlar", "Stol o‘yinlari yoki birga o‘ynaladigan o‘yinlar", "Musiqiy tadbirlar", "Bayram tadbirlari", "E’tiqod haqida suhbat", "Kitob haqida bo‘lishish", "Boshqa (iltimos, yozing)", "Hozircha yo‘q"]},
            "s2q12": {"text": "Yana qanday taklifingiz bor, yoki bizga aytmoqchi bo‘lgan gapingiz bormi?"},
            "s2q13": {"text": "Agar masihiylik e’tiqodi haqida hali qiziqishingiz yoki savolingiz bo‘lsa, yoki ko‘proq bilmoqchi bo‘lsangiz, suhbatni davom ettirishdan xursand bo‘lamiz. Keyinroq siz bilan bog‘lanishimizni xohlaysizmi?", "options": ["E’tiqod haqida yana suhbatlashmoqchiman", "Keyingi tadbirlar haqida xabar olmoqchiman", "Ikkalasini ham", "Hozircha kerak emas"]},
            "s2q14": {"text": "Qulay bo‘lsa, ismingiz va bog‘lanish uchun ma’lumot qoldirishingiz mumkin.", "hint": "Ism: __________    WeChat yoki boshqa aloqa: __________ Aloqa ma’lumotingiz faqat siz tanlagan keyingi suhbat yoki tadbir taklifi uchun ishlatiladi, oshkor qilinmaydi. Qoldirish yoki qoldirmaslik butunlay o‘zingizga bog‘liq."},
        },
    ),
    "lo": pack(
        "ແບບສຳຫຼວດທີ 2 | ປະສົບການ ແລະ ຄຳຄິດເຫັນຕໍ່ງານຄຣິສມາດ",
        "ສຳລັບໝູ່ ແລະ ເພື່ອນຮ່ວມຫ້ອງທີ່ໄດ້ຮັບເຊີນ | ປະມານ 3–5 ນາທີ\n\nດີໃຈທີ່ທ່ານມາຮ່ວມງານຄຣິສມາດຂອງພວກເຮົາ. ພວກເຮົາຢາກຟັງຄວາມຮູ້ສຶກທີ່ແທ້ຈິງຂອງທ່ານ ເພື່ອຈັດງານຄັ້ງຕໍ່ໄປໃຫ້ດີຂຶ້ນ. ແບບສຳຫຼວດນີ້ບໍ່ຕ້ອງໃສ່ຊື່, ບໍ່ມີຄຳຕອບທີ່ຖືກ ຫຼື ຜິດ, ແບ່ງປັນໄດ້ຢ່າງອິດສະຫຼະ.",
        "ຂອບໃຈທີ່ສະຫຼະເວລາແບ່ງປັນ ແລະ ດີໃຈທີ່ໄດ້ໃຊ້ເວລາຄຣິສມາດຮ່ວມກັບທ່ານໃນຄັ້ງນີ້.",
        {
            "s2q1": {"text": "ນີ້ແມ່ນຄັ້ງທຳອິດທີ່ທ່ານມາຮ່ວມງານທີ່ພວກເຮົາຈັດບໍ?", "options": ["ແມ່ນ", "ບໍ່ແມ່ນ", "ບໍ່ແນ່ໃຈ"]},
            "s2q2": {"text": "ໂດຍລວມແລ້ວ ທ່ານຮູ້ສຶກແນວໃດກັບງານຄັ້ງນີ້?", "options": ["ມັກຫຼາຍ", "ຂ້ອນຂ້າງມັກ", "ທຳມະດາ", "ບໍ່ຄ່ອຍມັກ", "ບໍ່ມັກຫຼາຍ"]},
            "s2q3": {"text": "ທ່ານມັກຊ່ວງໃດແດ່?", "options": ["ການຈັດສະຖານທີ່", "ອາຫານ", "ການເປີດງານ", "ການນະມັດສະການ (ຮ້ອງເພງນຳກັນ)", "ການແບ່ງປັນຂໍ້ຄວາມ", "ລະຄອນໃບ້", "ການຮ້ອງເພງພິເສດ", "ເກມຖາມຕອບ", "ຂອງຂວັນ", "ການຈັບສະຫຼາກ", "ລົມກັນ ແລະ ຖ່າຍຮູບ", "ອື່ນໆ (ກະລຸນາລະບຸ)", "ບໍ່ມີຊ່ວງທີ່ມັກເປັນພິເສດ"]},
            "s2q4": {"text": "ໃນງານ ທ່ານຮູ້ສຶກເຖິງການຕ້ອນຮັບ ແລະ ຄວາມເປັນມິດບໍ?", "options": ["ຊັດເຈນຫຼາຍ", "ຂ້ອນຂ້າງຊັດເຈນ", "ປານກາງ", "ບໍ່ຄ່ອຍຊັດ", "ບໍ່ຮູ້ສຶກເລີຍ"]},
            "s2q5": {"text": "ທ່ານຮູ້ສຶກວ່າງານຍາວປານໃດ?", "options": ["ຍາວເກີນໄປ", "ຍາວໄປໜ້ອຍ", "ພໍດີ", "ສັ້ນໄປໜ້ອຍ", "ສັ້ນເກີນໄປ"]},
            "s2q6": {"text": "ມີບ່ອນໃດທີ່ເຮັດໃຫ້ທ່ານບໍ່ສະບາຍໃຈ, ເຂົ້າໃຈຍາກ ຫຼື ເຂົ້າຮ່ວມຍາກບໍ?"},
            "s2q7": {"text": "ຫຼັງຮ່ວມງານ ທ່ານເຂົ້າໃຈຄວາມໝາຍຂອງຄຣິສມາດແບບໃໝ່ບໍ?", "options": ["ເຂົ້າໃຈເພີ່ມຫຼາຍ", "ເຂົ້າໃຈເພີ່ມບາງສ່ວນ", "ບໍ່ຕ່າງຈາກເດີມຫຼາຍ", "ຍັງບໍ່ຄ່ອຍເຂົ້າໃຈ"]},
            "s2q8": {"text": "ມີເນື້ອຫາຫຍັງທີ່ທ່ານຈື່ໄດ້ ຫຼື ເຮັດໃຫ້ທ່ານຄິດຕໍ່ບໍ?"},
            "s2q9": {"text": "ເລື່ອງຄຣິສມາດ, ພຣະເຢຊູ ຫຼື ຄວາມເຊື່ອຄຣິສຕຽນ ມີຫຍັງທີ່ທ່ານຢາກຮູ້ເພີ່ມບໍ?", "options": ["ຄວາມໝາຍຂອງຄຣິສມາດ", "ພຣະເຢຊູແມ່ນໃຜ", "ຄຣິສຕຽນເຊື່ອຫຍັງ", "ພຣະຄຳພີເວົ້າເຖິງຫຍັງ", "ຄວາມເຊື່ອກ່ຽວກັບຊີວິດປະຈຳວັນແນວໃດ", "ມີຄຳຖາມອື່ນທີ່ຢາກຮູ້ (ກະລຸນາລະບຸ)", "ຍັງບໍ່ມີ"]},
            "s2q10": {"text": "ຖ້າມີງານອີກໃນພາຍຫຼັງ ທ່ານຢາກມາຮ່ວມບໍ?", "options": ["ຢາກມາ", "ຂຶ້ນກັບເວລາ ແລະ ເນື້ອຫາຂອງງານ", "ຍັງບໍ່ຄິດ"]},
            "s2q11": {"text": "ທ່ານສົນໃຈງານແບບໃດແດ່?", "options": ["ກິນເຂົ້ານຳກັນ", "ກິດຈະກຳກາງແຈ້ງ", "ເກມກະດານ ຫຼື ເກມທີ່ຫຼິ້ນນຳກັນ", "ກິດຈະກຳດົນຕີ", "ງານບຸນ", "ລົມເລື່ອງຄວາມເຊື່ອ", "ແບ່ງປັນປຶ້ມ", "ອື່ນໆ (ກະລຸນາລະບຸ)", "ຍັງບໍ່ມີ"]},
            "s2q12": {"text": "ທ່ານມີຄຳແນະນຳ ຫຼື ຢາກບອກຫຍັງກັບພວກເຮົາອີກບໍ?"},
            "s2q13": {"text": "ຖ້າທ່ານຍັງສົງໄສ ຫຼື ມີຄຳຖາມກ່ຽວກັບຄວາມເຊື່ອຄຣິສຕຽນ ຫຼື ຢາກຮູ້ເພີ່ມ ພວກເຮົາຍິນດີລົມຕໍ່. ທ່ານຢາກໃຫ້ພວກເຮົາຕິດຕໍ່ພາຍຫຼັງບໍ?", "options": ["ຢາກລົມເລື່ອງຄວາມເຊື່ອເພີ່ມ", "ຢາກໄດ້ຮັບຂ່າວງານຄັ້ງຕໍ່ໄປ", "ທັງສອງຢ່າງ", "ຍັງບໍ່ຕ້ອງການ"]},
            "s2q14": {"text": "ຖ້າສະດວກ ຍິນດີໃຫ້ທ່ານຝາກຊື່ ແລະ ຊ່ອງທາງຕິດຕໍ່ໄວ້.", "hint": "ຊື່ທີ່ໃຊ້ເອີ້ນ: __________    WeChat ຫຼື ຊ່ອງທາງອື່ນ: __________ ຂໍ້ມູນຕິດຕໍ່ຈະໃຊ້ສະເພາະການລົມຕໍ່ ຫຼື ການເຊີນງານຕາມທີ່ທ່ານເລືອກ, ຈະບໍ່ເປີດເຜີຍ, ແລະ ຈະຝາກ ຫຼື ບໍ່ ແມ່ນຂຶ້ນກັບທ່ານທັງໝົດ."},
        },
    ),
}

# Indonesian leftover Chinese character must be fixed
S2_I18N["id"]["questions"]["s2q3"]["options"][12] = "Tidak ada bagian yang khususnya saya sukai"


def attach_locales(survey: dict, packs: dict) -> dict:
    locales = {}
    for lang in LANGS:
        pack_item = packs[lang]
        locales[lang] = {
            "title": pack_item["title"],
            "intro": pack_item["intro"],
            "closing": pack_item["closing"],
            "questions": locale_questions(survey["questions"], pack_item["questions"]),
        }
    survey = dict(survey)
    survey["locales"] = locales
    return survey


def check(survey: dict) -> None:
    assert len(survey["title"]) <= 120, survey["title"]
    for question in survey["questions"]:
        assert len(question["text"]) <= 800, question["id"]
        if question.get("hint"):
            assert len(question["hint"]) <= 800, question["id"]
        for opt in question.get("options") or []:
            assert opt and len(opt) <= 200, (question["id"], opt)
        for row in question.get("rows") or []:
            assert row and len(row) <= 200, (question["id"], row)
        if question["type"] == "multi":
            assert question["maxSelect"] == len(question["options"])
    for lang, locale in survey["locales"].items():
        assert len(locale["title"]) <= 120, (lang, locale["title"], len(locale["title"]))
        for question in survey["questions"]:
            item = locale["questions"][question["id"]]
            assert item["text"].strip(), (lang, question["id"])
            if question.get("options"):
                assert item.get("options") and len(item["options"]) == len(question["options"]), (lang, question["id"])
                assert all(opt.strip() for opt in item["options"]), (lang, question["id"], item["options"])
            if question.get("rows"):
                assert item.get("rows") and len(item["rows"]) == len(question["rows"]), (lang, question["id"])
            # leftover CJK in non-Chinese locales is a translation miss, except we already require Chinese only in zh
            blob = json.dumps(item, ensure_ascii=False) + locale["title"] + locale["intro"] + locale["closing"]
            if lang != "zh":
                for ch in blob:
                    if "\u4e00" <= ch <= "\u9fff":
                        raise SystemExit(f"Chinese leftover in {lang} {question['id']}: {ch}")


def main() -> None:
    one = attach_locales(s1, S1_I18N)
    two = attach_locales(s2, S2_I18N)
    check(one)
    check(two)
    (OUT / "questionnaire-1-staff.json").write_text(json.dumps(one, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (OUT / "questionnaire-2-guests.json").write_text(json.dumps(two, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("wrote", OUT / "questionnaire-1-staff.json")
    print("wrote", OUT / "questionnaire-2-guests.json")
    print("s1 questions", len(one["questions"]), "s2 questions", len(two["questions"]))
    for lang in ("zh",) + LANGS:
        title = one["title"] if lang == "zh" else one["locales"][lang]["title"]
        print("s1", lang, len(title), title)
        title = two["title"] if lang == "zh" else two["locales"][lang]["title"]
        print("s2", lang, len(title), title)


if __name__ == "__main__":
    main()
