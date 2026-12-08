# -*- coding: utf-8 -*-
"""从 _template.html 生成各版本 HTML（占位符替换）。"""
import io, os

BASE = os.path.dirname(os.path.abspath(__file__))
with io.open(os.path.join(BASE, '_template.html'), encoding='utf-8') as f:
    tpl = f.read()

versions = [
    ('classroom', '普通教室', '门 · 过道 · 我的位置 一图看清'),
    ('lecture', '阶梯教室', '扇形阶梯 · 前窄后宽 · 大学大课'),
    ('theater', '报告厅 / 剧院式', '面向舞台 · 连排座椅 · 容量优先'),
    ('roundtable', '圆桌研讨室', '圆桌围坐 · 小组讨论 · 研讨会'),
    ('conference', 'U 型会议厅', 'U 形围坐 · 面向前方主讲人'),
    ('workshop', '小组圆桌培训室', '多圆桌 · 小组讨论 · 培训互动'),
]

for key, title, subtitle in versions:
    out = tpl.replace('__KEY__', key).replace('__TITLE__', title).replace('__SUBTITLE__', subtitle)
    with io.open(os.path.join(BASE, key + '.html'), 'w', encoding='utf-8') as f:
        f.write(out)
    print('generated', key + '.html')
