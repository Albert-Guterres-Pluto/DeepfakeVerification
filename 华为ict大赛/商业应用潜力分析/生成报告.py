#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
音频伪造检测商业应用潜力评估报告生成器
包含数据可视化图表
"""

from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.oxml import parse_xml
from docx.oxml.ns import nsdecls
import matplotlib.pyplot as plt
import matplotlib
import io
import numpy as np
import sys

# 设置输出编码
if sys.platform == 'win32':
    import codecs
    sys.stdout = codecs.getwriter('utf-8')(sys.stdout.buffer, 'strict')

# 设置中文字体支持
matplotlib.rcParams['font.sans-serif'] = ['SimHei', 'Microsoft YaHei']
matplotlib.rcParams['axes.unicode_minus'] = False

def create_chart_market_size():
    """创建市场规模增长趋势图"""
    fig, ax = plt.subplots(figsize=(10, 6))

    years = [2025, 2026, 2027, 2028, 2029, 2030, 2031]
    market_size = [13.5, 16.5, 20.5, 26.0, 32.5, 40.0, 48.8]

    ax.plot(years, market_size, marker='o', linewidth=2, markersize=8, color='#1f77b4')
    ax.fill_between(years, market_size, alpha=0.3, color='#1f77b4')

    ax.set_xlabel('年份', fontsize=12, fontweight='bold')
    ax.set_ylabel('市场规模（亿美元）', fontsize=12, fontweight='bold')
    ax.set_title('全球深度伪造检测市场规模预测（2025-2031）', fontsize=14, fontweight='bold', pad=20)
    ax.grid(True, alpha=0.3, linestyle='--')

    # 添加数据标签
    for i, (year, size) in enumerate(zip(years, market_size)):
        ax.annotate(f'${size}B', xy=(year, size), xytext=(0, 10),
                   textcoords='offset points', ha='center', fontsize=10)

    plt.tight_layout()

    # 保存到内存
    img_stream = io.BytesIO()
    plt.savefig(img_stream, format='png', dpi=300, bbox_inches='tight')
    img_stream.seek(0)
    plt.close()

    return img_stream

def create_chart_voice_clone_market():
    """创建语音克隆检测市场规模图"""
    fig, ax = plt.subplots(figsize=(10, 6))

    years = [2025, 2026, 2030, 2035]
    market_size = [22, 27, 85, 200]

    bars = ax.bar(years, market_size, width=1.5, color=['#2ecc71', '#3498db', '#e74c3c', '#f39c12'])

    ax.set_xlabel('年份', fontsize=12, fontweight='bold')
    ax.set_ylabel('市场规模（亿美元）', fontsize=12, fontweight='bold')
    ax.set_title('全球语音克隆检测市场规模（2025-2035）', fontsize=14, fontweight='bold', pad=20)
    ax.grid(True, alpha=0.3, linestyle='--', axis='y')

    # 添加数据标签
    for bar in bars:
        height = bar.get_height()
        ax.text(bar.get_x() + bar.get_width()/2., height,
               f'${height}B',
               ha='center', va='bottom', fontsize=11, fontweight='bold')

    # 添加CAGR标注
    ax.text(2030, 180, 'CAGR: 25.0%', fontsize=12, bbox=dict(boxstyle='round',
            facecolor='wheat', alpha=0.8), ha='center')

    plt.tight_layout()

    img_stream = io.BytesIO()
    plt.savefig(img_stream, format='png', dpi=300, bbox_inches='tight')
    img_stream.seek(0)
    plt.close()

    return img_stream

def create_chart_attack_statistics():
    """创建攻击统计图"""
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(14, 6))

    # 左图：组织遭遇攻击比例
    labels = ['遭遇深度伪造攻击', '遭遇音频社会工程', '未遭遇']
    sizes = [62, 41, 38]
    colors = ['#e74c3c', '#f39c12', '#95a5a6']
    explode = (0.1, 0.05, 0)

    ax1.pie(sizes, explode=explode, labels=labels, colors=colors,
           autopct='%1.1f%%', shadow=True, startangle=90,
           textprops={'fontsize': 11, 'fontweight': 'bold'})
    ax1.set_title('组织遭遇深度伪造攻击情况（过去12个月）', fontsize=12, fontweight='bold', pad=20)

    # 右图：经济损失（亿美元）
    categories = ['AI相关投诉\n总损失', '投资欺诈\n(AI归因)', 'BEC诈骗\n(AI归因)', '预测2027年\n美国欺诈损失']
    losses = [8.93, 6.32, 0.30, 400]
    colors_bar = ['#3498db', '#e74c3c', '#f39c12', '#c0392b']

    bars = ax2.bar(categories, losses, color=colors_bar, edgecolor='black', linewidth=1.5)
    ax2.set_ylabel('损失金额（亿美元）', fontsize=12, fontweight='bold')
    ax2.set_title('AI相关欺诈经济损失统计', fontsize=12, fontweight='bold', pad=20)
    ax2.grid(True, alpha=0.3, linestyle='--', axis='y')

    # 添加数据标签
    for bar in bars:
        height = bar.get_height()
        ax2.text(bar.get_x() + bar.get_width()/2., height,
                f'${height:.2f}B',
                ha='center', va='bottom', fontsize=10, fontweight='bold')

    plt.tight_layout()

    img_stream = io.BytesIO()
    plt.savefig(img_stream, format='png', dpi=300, bbox_inches='tight')
    img_stream.seek(0)
    plt.close()

    return img_stream

def create_chart_application_distribution():
    """创建应用分布图"""
    fig, ax = plt.subplots(figsize=(10, 6))

    applications = ['聊天机器人\n与助手', '电信与\n旅游业', '金融服务', '医疗健康', '企业安全', '其他']
    percentages = [40.2, 38.7, 8.5, 5.2, 4.8, 2.6]
    colors = ['#3498db', '#2ecc71', '#e74c3c', '#f39c12', '#9b59b6', '#95a5a6']

    bars = ax.barh(applications, percentages, color=colors, edgecolor='black', linewidth=1.5)

    ax.set_xlabel('市场份额 (%)', fontsize=12, fontweight='bold')
    ax.set_title('语音克隆检测市场应用分布', fontsize=14, fontweight='bold', pad=20)
    ax.grid(True, alpha=0.3, linestyle='--', axis='x')

    # 添加数据标签
    for i, (bar, pct) in enumerate(zip(bars, percentages)):
        width = bar.get_width()
        ax.text(width + 1, bar.get_y() + bar.get_height()/2.,
               f'{pct}%',
               ha='left', va='center', fontsize=11, fontweight='bold')

    plt.tight_layout()

    img_stream = io.BytesIO()
    plt.savefig(img_stream, format='png', dpi=300, bbox_inches='tight')
    img_stream.seek(0)
    plt.close()

    return img_stream

def create_chart_regional_distribution():
    """创建地区分布图"""
    fig, ax = plt.subplots(figsize=(10, 6))

    regions = ['北美', '欧洲', '亚太地区', '拉丁美洲', '中东与非洲']
    market_share = [37.3, 28.5, 22.8, 7.2, 4.2]
    colors = ['#3498db', '#2ecc71', '#e74c3c', '#f39c12', '#9b59b6']
    explode = (0.1, 0.05, 0.05, 0, 0)

    wedges, texts, autotexts = ax.pie(market_share, explode=explode, labels=regions,
                                       colors=colors, autopct='%1.1f%%',
                                       shadow=True, startangle=90,
                                       textprops={'fontsize': 11})

    # 加粗百分比文字
    for autotext in autotexts:
        autotext.set_color('white')
        autotext.set_fontweight('bold')
        autotext.set_fontsize(12)

    ax.set_title('2025年全球语音克隆检测市场地区分布', fontsize=14, fontweight='bold', pad=20)

    plt.tight_layout()

    img_stream = io.BytesIO()
    plt.savefig(img_stream, format='png', dpi=300, bbox_inches='tight')
    img_stream.seek(0)
    plt.close()

    return img_stream

def create_chart_pindrop_performance():
    """创建Pindrop性能指标图"""
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(14, 6))

    # 左图：欺诈检测能力对比
    categories = ['Pindrop\nProtect', '其他所有欺诈\n控制手段合计']
    fraud_detected = [157, 100]
    colors_bar = ['#2ecc71', '#95a5a6']

    bars1 = ax1.bar(categories, fraud_detected, color=colors_bar,
                    edgecolor='black', linewidth=2, width=0.6)
    ax1.set_ylabel('欺诈案件检测数量（相对值）', fontsize=12, fontweight='bold')
    ax1.set_title('Pindrop Protect 欺诈检测能力对比', fontsize=12, fontweight='bold', pad=20)
    ax1.set_ylim(0, 180)
    ax1.grid(True, alpha=0.3, linestyle='--', axis='y')

    # 添加数据标签和说明
    for bar in bars1:
        height = bar.get_height()
        if height == 157:
            label = f'{height}\n(多57%)'
        else:
            label = f'{height}'
        ax1.text(bar.get_x() + bar.get_width()/2., height,
                label, ha='center', va='bottom', fontsize=11, fontweight='bold')

    # 右图：关键性能指标
    metrics = ['欺诈\n检测率', '误报率', '客户累计\n节省损失']
    values = [80, 0.5, 35]
    units = ['%', '%', '亿美元']
    colors_metrics = ['#2ecc71', '#3498db', '#f39c12']

    # 由于指标量级不同，分别显示
    ax2_twin1 = ax2.twinx()
    ax2_twin2 = ax2.twinx()

    # 调整第三个y轴的位置
    ax2_twin2.spines['right'].set_position(('outward', 60))

    bars2_1 = ax2.bar(0, values[0], color=colors_metrics[0],
                      edgecolor='black', linewidth=2, width=0.6)
    bars2_2 = ax2_twin1.bar(1, values[1], color=colors_metrics[1],
                            edgecolor='black', linewidth=2, width=0.6)
    bars2_3 = ax2_twin2.bar(2, values[2], color=colors_metrics[2],
                            edgecolor='black', linewidth=2, width=0.6)

    ax2.set_xticks([0, 1, 2])
    ax2.set_xticklabels(metrics)
    ax2.set_ylabel('检测率 (%)', fontsize=10, fontweight='bold', color=colors_metrics[0])
    ax2_twin1.set_ylabel('误报率 (%)', fontsize=10, fontweight='bold', color=colors_metrics[1])
    ax2_twin2.set_ylabel('节省损失（亿美元）', fontsize=10, fontweight='bold', color=colors_metrics[2])

    ax2.set_ylim(0, 100)
    ax2_twin1.set_ylim(0, 1)
    ax2_twin2.set_ylim(0, 40)

    ax2.tick_params(axis='y', labelcolor=colors_metrics[0])
    ax2_twin1.tick_params(axis='y', labelcolor=colors_metrics[1])
    ax2_twin2.tick_params(axis='y', labelcolor=colors_metrics[2])

    # 添加数据标签
    ax2.text(0, values[0] + 3, f'{values[0]}%', ha='center', va='bottom',
            fontsize=11, fontweight='bold')
    ax2_twin1.text(1, values[1] + 0.03, f'{values[1]}%', ha='center', va='bottom',
                   fontsize=11, fontweight='bold')
    ax2_twin2.text(2, values[2] + 1.5, f'${values[2]}B', ha='center', va='bottom',
                   fontsize=11, fontweight='bold')

    ax2.set_title('Pindrop Protect 关键性能指标', fontsize=12, fontweight='bold', pad=20)

    plt.tight_layout()

    img_stream = io.BytesIO()
    plt.savefig(img_stream, format='png', dpi=300, bbox_inches='tight')
    img_stream.seek(0)
    plt.close()

    return img_stream

def create_chart_ai_fraud_growth():
    """创建AI欺诈增长趋势图"""
    fig, ax = plt.subplots(figsize=(10, 6))

    # 数据
    metrics = ['AI驱动欺诈\n尝试增长率\n(2025年)', '深度伪造攻击\n增长倍数\n(3年)', '医疗呼叫中心\nAI欺诈占比']
    values = [1210, 20, 50]
    colors = ['#e74c3c', '#c0392b', '#f39c12']

    bars = ax.bar(metrics, values, color=colors, edgecolor='black', linewidth=2, width=0.6)

    ax.set_ylabel('增长率 (%) / 倍数', fontsize=12, fontweight='bold')
    ax.set_title('AI驱动欺诈攻击增长趋势', fontsize=14, fontweight='bold', pad=20)
    ax.grid(True, alpha=0.3, linestyle='--', axis='y')

    # 添加数据标签
    labels = ['1210%', '20倍', '50%']
    for bar, label in zip(bars, labels):
        height = bar.get_height()
        ax.text(bar.get_x() + bar.get_width()/2., height,
               label,
               ha='center', va='bottom', fontsize=12, fontweight='bold')

    plt.tight_layout()

    img_stream = io.BytesIO()
    plt.savefig(img_stream, format='png', dpi=300, bbox_inches='tight')
    img_stream.seek(0)
    plt.close()

    return img_stream

def set_cell_border(cell, **kwargs):
    """设置表格单元格边框"""
    tc = cell._tc
    tcPr = tc.get_or_add_tcPr()

    tcBorders = tcPr.first_child_found_in("w:tcBorders")
    if tcBorders is None:
        tcBorders = parse_xml(r'<w:tcBorders %s/>' % nsdecls('w'))
        tcPr.append(tcBorders)

    for edge in ('start', 'top', 'end', 'bottom', 'insideH', 'insideV'):
        edge_data = kwargs.get(edge)
        if edge_data:
            tag = 'w:{}'.format(edge)

            element = tcBorders.find(qn(tag))
            if element is None:
                element = parse_xml(r'<{} {}/>'.format(tag, nsdecls('w')))
                tcBorders.append(element)

            for key in ["sz", "val", "color", "space", "shadow"]:
                if key in edge_data:
                    element.set(qn('w:{}'.format(key)), str(edge_data[key]))

def add_heading_with_style(doc, text, level=1):
    """添加带样式的标题"""
    heading = doc.add_heading(text, level=level)
    heading.alignment = WD_ALIGN_PARAGRAPH.LEFT
    run = heading.runs[0]
    run.font.color.rgb = RGBColor(31, 78, 121)
    return heading

def create_document():
    """创建Word文档"""
    doc = Document()

    # 设置文档默认字体
    doc.styles['Normal'].font.name = 'Microsoft YaHei'
    doc.styles['Normal']._element.rPr.rFonts.set(qn('w:eastAsia'), 'Microsoft YaHei')

    # 标题页
    title = doc.add_heading('音频伪造检测方向\n商业应用潜力评估报告', level=0)
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    title.runs[0].font.size = Pt(24)
    title.runs[0].font.color.rgb = RGBColor(31, 78, 121)
    title.runs[0].font.bold = True

    doc.add_paragraph()

    subtitle = doc.add_paragraph('基于市场规模、竞争格局与商业化验证的综合分析')
    subtitle.alignment = WD_ALIGN_PARAGRAPH.CENTER
    subtitle.runs[0].font.size = Pt(14)
    subtitle.runs[0].font.color.rgb = RGBColor(89, 89, 89)

    doc.add_page_break()

    # 一、市场规模与增速
    add_heading_with_style(doc, '一、市场规模与增速', level=1)

    add_heading_with_style(doc, '1.1 全球市场总量', level=2)

    para = doc.add_paragraph()
    para.add_run('音频伪造检测市场正处于高速扩张期。').bold = True
    para.add_run('Mordor Intelligence数据显示，生成式AI驱动的社会工程与深度伪造检测市场（含音频、视频、图像等多模态）规模预计从')
    run = para.add_run('2025年的13.5亿美元增长至2026年的16.5亿美元，到2031年达到48.8亿美元')
    run.font.color.rgb = RGBColor(192, 0, 0)
    run.bold = True
    para.add_run('，2026-2031年复合年增长率为24.22%。')

    doc.add_paragraph()
    doc.add_picture(create_chart_market_size(), width=Inches(6))
    last_paragraph = doc.paragraphs[-1]
    last_paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER

    doc.add_paragraph()

    para = doc.add_paragraph('在音频伪造检测细分领域，Market.us报告显示，')
    run = para.add_run('全球语音克隆检测市场2025年规模为22亿美元，预计2026年达27亿美元，到2035年增长至200亿美元，CAGR为25.0%')
    run.font.color.rgb = RGBColor(192, 0, 0)
    run.bold = True
    para.add_run('。')

    doc.add_paragraph()
    doc.add_picture(create_chart_voice_clone_market(), width=Inches(6))
    last_paragraph = doc.paragraphs[-1]
    last_paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER

    doc.add_page_break()

    add_heading_with_style(doc, '1.2 攻击侧需求紧迫性', level=2)

    para = doc.add_paragraph('需求端的紧迫性来自攻击规模的指数级增长。Gartner对302位网络安全领导者的调查显示，')
    run = para.add_run('62%的组织在过去12个月中至少经历过一次深度伪造攻击')
    run.font.color.rgb = RGBColor(192, 0, 0)
    run.bold = True
    para.add_run('，攻击形式涉及社会工程或自动化验证流程的利用。')
    run = para.add_run('41%的首席信息安全官报告在员工音频通话中遭遇过涉及深度伪造的社会工程事件')
    run.font.color.rgb = RGBColor(192, 0, 0)
    run.bold = True
    para.add_run('。')

    doc.add_paragraph()

    para = doc.add_paragraph('经济损失方面，FBI互联网犯罪投诉中心（IC3）2025年度报告显示，')
    run = para.add_run('2025年IC3共收到22,364起标注AI相关属性的投诉，造成调整后损失8.93亿美元')
    run.font.color.rgb = RGBColor(192, 0, 0)
    run.bold = True
    para.add_run('。Deloitte金融服务中心预测，')
    run = para.add_run('生成式AI可能推动美国欺诈损失在2027年达到400亿美元')
    run.font.color.rgb = RGBColor(192, 0, 0)
    run.bold = True
    para.add_run('，而2023年这一数字仅为123亿美元，年复合增长率达32%。')

    doc.add_paragraph()
    doc.add_picture(create_chart_attack_statistics(), width=Inches(6.5))
    last_paragraph = doc.paragraphs[-1]
    last_paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER

    doc.add_page_break()

    add_heading_with_style(doc, '1.3 下游行业分布', level=2)

    para = doc.add_paragraph('语音克隆检测市场的应用分布中，')
    run = para.add_run('聊天机器人与助手领域占据40.2%')
    run.font.color.rgb = RGBColor(0, 112, 192)
    run.bold = True
    para.add_run('，用于保障IVR系统、虚拟代理和对话式AI免受身份冒充攻击；')
    run = para.add_run('电信与旅游业以38.7%的份额位居第二')
    run.font.color.rgb = RGBColor(0, 112, 192)
    run.bold = True
    para.add_run('，主要用于保护呼叫中心认证、预订确认和客户服务交互。')

    doc.add_paragraph()
    doc.add_picture(create_chart_application_distribution(), width=Inches(6))
    last_paragraph = doc.paragraphs[-1]
    last_paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER

    doc.add_paragraph()

    para = doc.add_paragraph('从区域来看，')
    run = para.add_run('北美2025年占据全球37.3%的市场份额')
    run.font.color.rgb = RGBColor(0, 112, 192)
    run.bold = True
    para.add_run('，美国市场规模为6.8亿美元，CAGR为23.5%，受FCC强制要求和呼叫中心安全需求驱动。在解决方案形态上，')
    run = para.add_run('本地部署模式占据66.7%')
    run.font.color.rgb = RGBColor(0, 112, 192)
    run.bold = True
    para.add_run('，确保低延迟拦截、气隙处理和与核心网元的集成。')

    doc.add_paragraph()
    doc.add_picture(create_chart_regional_distribution(), width=Inches(5.5))
    last_paragraph = doc.paragraphs[-1]
    last_paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER

    doc.add_page_break()

    # 二、竞争格局
    add_heading_with_style(doc, '二、竞争格局', level=1)

    add_heading_with_style(doc, '2.1 市场集中度与参与者', level=2)

    para = doc.add_paragraph('语音克隆检测市场按组件划分，')
    run = para.add_run('解决方案占据75.6%的份额')
    run.font.color.rgb = RGBColor(0, 112, 192)
    run.bold = True
    para.add_run('，提供频谱取证、声纹认证和实时合成语音分类器。头部企业通过专利布局形成壁垒，但垂直细分领域仍有空间。')

    doc.add_paragraph()

    # 添加竞争格局表格
    table = doc.add_table(rows=5, cols=3)
    table.style = 'Light Grid Accent 1'

    # 表头
    header_cells = table.rows[0].cells
    header_cells[0].text = '企业名称'
    header_cells[1].text = '核心产品/技术'
    header_cells[2].text = '市场定位'

    # 设置表头样式
    for cell in header_cells:
        cell.paragraphs[0].runs[0].font.bold = True
        cell.paragraphs[0].runs[0].font.color.rgb = RGBColor(255, 255, 255)
        shading_elm = parse_xml(r'<w:shd {} w:fill="1F4E79"/>'.format(nsdecls('w')))
        cell._element.get_or_add_tcPr().append(shading_elm)

    # 数据行
    data = [
        ['Pindrop', 'Pindrop Protect（实时交互风险评分）', '金融与电信行业领导者'],
        ['Resemble AI', 'Detect-3B Omni（多模态检测）', '多语言、跨模态检测专家'],
        ['iProov', 'Dynamic Liveness（生物识别活体检测）', '高安全等级认证方案提供商'],
        ['传统安全厂商', '集成检测模块', '综合安全解决方案整合者']
    ]

    for i, row_data in enumerate(data, start=1):
        row_cells = table.rows[i].cells
        for j, cell_data in enumerate(row_data):
            row_cells[j].text = cell_data

    doc.add_paragraph()

    add_heading_with_style(doc, '2.2 代表性企业及商业化验证', level=2)

    para = doc.add_paragraph()
    run = para.add_run('Pindrop')
    run.bold = True
    run.font.size = Pt(12)
    run.font.color.rgb = RGBColor(0, 112, 192)
    para.add_run(' 是音频安全领域的标杆企业。其Pindrop Protect产品在FICO Marketplace上作为特征欺诈情报解决方案提供，使金融机构能够将实时交互风险评分直接嵌入欺诈决策工作流。在一次与某大型全国性银行的部署中，')
    run = para.add_run('Pindrop Protect识别出的欺诈案件比所有其他欺诈控制手段合计多57%，估计每年节省欺诈损失350万美元')
    run.font.color.rgb = RGBColor(192, 0, 0)
    run.bold = True
    para.add_run('。该产品行业领先的')
    run = para.add_run('欺诈检测率达80%，误报率低于0.5%')
    run.font.color.rgb = RGBColor(192, 0, 0)
    run.bold = True
    para.add_run('。Pindrop估计其解决方案已帮助客户累计预防约35亿美元的欺诈损失。')

    doc.add_paragraph()
    doc.add_picture(create_chart_pindrop_performance(), width=Inches(6.5))
    last_paragraph = doc.paragraphs[-1]
    last_paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER

    doc.add_paragraph()

    para = doc.add_paragraph()
    run = para.add_run('Resemble AI')
    run.bold = True
    run.font.size = Pt(12)
    run.font.color.rgb = RGBColor(0, 112, 192)
    para.add_run(' 于2025年12月完成1300万美元战略融资，总融资额达2500万美元，投资方包括Google AI Future Fund、Okta Ventures、Sony Innovation Fund、KDDI等。其')
    run = para.add_run('Detect-3B Omni检测模型在40多种语言上实现98%准确率')
    run.font.color.rgb = RGBColor(192, 0, 0)
    run.bold = True
    para.add_run('，提供音频、视频、图像和文本的实时多模态威胁检测，已被全球娱乐公司、财富500强电信提供商和政府机构采用。')

    doc.add_page_break()

    add_heading_with_style(doc, '2.3 技术演进方向', level=2)

    doc.add_paragraph('语音克隆工具现已能够从仅3秒的源音频生成逼真的合成语音，削弱了依赖熟悉来电者声音或简单回拨程序的旧有验证方法。因此，市场对能够在通话过程中实时运行的音频分析需求日益增长，而非在损失已经发生后再行检测。')

    doc.add_paragraph()

    # 技术演进方向列表
    doc.add_paragraph('技术演进的关键方向包括：', style='List Bullet')
    doc.add_paragraph('实时检测能力：从事后分析转向通话过程中的毫秒级检测', style='List Bullet')
    doc.add_paragraph('多模态融合：整合音频、视频、文本等多维度特征进行综合判断', style='List Bullet')
    doc.add_paragraph('低误报率优化：在误报控制方面，iProov的Dynamic Liveness解决方案实现真实呈现分类错误率仅1.3%', style='List Bullet')
    doc.add_paragraph('边缘计算部署：本地部署模式确保低延迟和数据隐私', style='List Bullet')

    doc.add_page_break()

    # 三、商业化成熟度
    add_heading_with_style(doc, '三、商业化成熟度', level=1)

    add_heading_with_style(doc, '3.1 商业模式', level=2)

    para = doc.add_paragraph('语音克隆检测的商业模式呈现')
    run = para.add_run('解决方案与服务并重')
    run.bold = True
    para.add_run('的格局。解决方案占据75.6%的份额，因为企业和电信运营商需要可快速部署的工具来识别合成语音模式、标记可疑音频并支持更快的响应。')
    run = para.add_run('本地部署模式以66.7%的份额占主导')
    run.font.color.rgb = RGBColor(0, 112, 192)
    run.bold = True
    para.add_run('，确保在电信和金融场景中实现低延迟拦截和核心网元集成。')

    doc.add_paragraph()

    # 商业模式分类表格
    table = doc.add_table(rows=4, cols=3)
    table.style = 'Light Grid Accent 1'

    header_cells = table.rows[0].cells
    header_cells[0].text = '商业模式'
    header_cells[1].text = '市场占比'
    header_cells[2].text = '主要特点'

    for cell in header_cells:
        cell.paragraphs[0].runs[0].font.bold = True
        cell.paragraphs[0].runs[0].font.color.rgb = RGBColor(255, 255, 255)
        shading_elm = parse_xml(r'<w:shd {} w:fill="1F4E79"/>'.format(nsdecls('w')))
        cell._element.get_or_add_tcPr().append(shading_elm)

    data = [
        ['解决方案（软件产品）', '75.6%', '快速部署、实时检测、可集成'],
        ['本地部署', '66.7%', '低延迟、数据隐私、核心系统集成'],
        ['云端服务', '33.3%', '灵活扩展、按需付费、快速更新']
    ]

    for i, row_data in enumerate(data, start=1):
        row_cells = table.rows[i].cells
        for j, cell_data in enumerate(row_data):
            row_cells[j].text = cell_data

    doc.add_paragraph()

    add_heading_with_style(doc, '3.2 商业化效果验证', level=2)

    para = doc.add_paragraph('Pindrop与FICO的战略合作代表了行业向')
    run = para.add_run('集成化、AI驱动的实时欺诈情报')
    run.bold = True
    para.add_run('的转变。金融机构现在可以通过FICO Platform内的整合API访问Pindrop Protect的交互风险评分，包括交互风险、ANI验证和账户风险等维度，无需构建新的点对点集成。')

    doc.add_paragraph()

    # 商业化效果关键指标
    para = doc.add_paragraph()
    run = para.add_run('商业化效果关键指标：')
    run.bold = True
    run.font.size = Pt(12)

    doc.add_paragraph('某大型全国性银行部署案例：欺诈识别能力提升57%', style='List Bullet')
    doc.add_paragraph('年度节省欺诈损失：350万美元/单一客户', style='List Bullet')
    doc.add_paragraph('行业领先检测率：80%（误报率<0.5%）', style='List Bullet')
    doc.add_paragraph('累计预防损失：35亿美元（所有客户）', style='List Bullet')
    doc.add_paragraph('准确率标杆：Resemble AI在40+语言达到98%准确率', style='List Bullet')

    doc.add_page_break()

    # 四、增长驱动力与合规环境
    add_heading_with_style(doc, '四、增长驱动力与合规环境', level=1)

    add_heading_with_style(doc, '4.1 监管强制力', level=2)

    para = doc.add_paragraph()
    run = para.add_run('监管是音频伪造检测最直接的驱动力。')
    run.bold = True
    para.add_run('美国联邦储备委员会在2025年4月指出，深度伪造攻击在过去3年中增长了二十倍，并敦促银行加强面部、语音和行为身份检查。这一监管指引正在将该市场从欺诈工具扩展为受监管数字身份工作流的必需控制项。')

    doc.add_paragraph()

    para = doc.add_paragraph('在北美，')
    run = para.add_run('FCC强制要求和呼叫中心安全需求驱动了语音克隆检测市场的增长')
    run.font.color.rgb = RGBColor(0, 112, 192)
    run.bold = True
    para.add_run('，美国市场CAGR达23.5%。')

    doc.add_paragraph()

    add_heading_with_style(doc, '4.2 攻击面持续扩大', level=2)

    para = doc.add_paragraph('Agentic AI能够维持更长的语音和视频交互，其可信度足以绕过旧有验证习惯。Pindrop在2026年2月表示，')
    run = para.add_run('超过半数的医疗呼叫中心欺诈尝试现在包含AI生成元素')
    run.font.color.rgb = RGBColor(192, 0, 0)
    run.bold = True
    para.add_run('，该公司还报告')
    run = para.add_run('2025年AI驱动的欺诈尝试激增1,210%')
    run.font.color.rgb = RGBColor(192, 0, 0)
    run.bold = True
    para.add_run('。这一数据表明威胁已不再局限于消费者诈骗或孤立欺骗，而是正在向医疗、企业等更广泛的行业渗透。')

    doc.add_paragraph()
    doc.add_picture(create_chart_ai_fraud_growth(), width=Inches(6))
    last_paragraph = doc.paragraphs[-1]
    last_paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER

    doc.add_paragraph()

    para = doc.add_paragraph('在投资欺诈领域，犯罪分子部署AI聊天工具同时生成数千个个性化受害者对话，每一个看起来都独一无二，在数周或数月内建立信任后再实施盗窃。诈骗者使用AI生成的视频和音频冒充名人、CEO和金融人物，制作足够专业、足以欺骗那些本可识别低质量假货的受害者的伪造背书。')

    doc.add_paragraph()

    add_heading_with_style(doc, '4.3 合规风险', level=2)

    para = doc.add_paragraph('音频伪造检测面临')
    run = para.add_run('隐私合规挑战')
    run.bold = True
    para.add_run('——检测系统需处理用户语音数据，在GDPR等严格法规下需关注数据最小化原则。但与其他AI安全方向相比，音频伪造检测享有')
    run = para.add_run('更直接的监管强制驱动力')
    run.bold = True
    para.add_run('，多国立法和行业指引已形成刚性需求。')

    doc.add_page_break()

    # 五、华为生态适配度
    add_heading_with_style(doc, '五、华为生态适配度', level=1)

    para = doc.add_paragraph('音频伪造检测方向与华为盘古大模型的能力矩阵')
    run = para.add_run('直接关联度有限')
    run.bold = True
    para.add_run('。音频防伪的核心技术栈涉及声纹特征提取、频谱分析、端到端检测模型等，与盘古大模型的多模态和CV能力更多是')
    run = para.add_run('互补关系而非直接依赖')
    run.bold = True
    para.add_run('。')

    doc.add_paragraph()

    para = doc.add_paragraph('华为云ModelArts平台和昇腾算力可为音频检测模型的训练与推理提供基础设施支撑，但在ICT大赛评审中，该方向的"华为技术运用"得分需要通过')
    run = para.add_run('将检测模型部署在昇腾算力平台、利用ModelArts进行模型训练与迭代')
    run.font.color.rgb = RGBColor(0, 112, 192)
    run.bold = True
    para.add_run('等方式进行强化论证。')

    doc.add_paragraph()

    # 华为生态适配分析表格
    table = doc.add_table(rows=5, cols=3)
    table.style = 'Light Grid Accent 1'

    header_cells = table.rows[0].cells
    header_cells[0].text = '华为技术/平台'
    header_cells[1].text = '适配程度'
    header_cells[2].text = '应用场景'

    for cell in header_cells:
        cell.paragraphs[0].runs[0].font.bold = True
        cell.paragraphs[0].runs[0].font.color.rgb = RGBColor(255, 255, 255)
        shading_elm = parse_xml(r'<w:shd {} w:fill="1F4E79"/>'.format(nsdecls('w')))
        cell._element.get_or_add_tcPr().append(shading_elm)

    data = [
        ['盘古大模型', '间接支持', '多模态特征提取、辅助判断'],
        ['昇腾算力平台', '直接支持', '模型训练、推理加速'],
        ['ModelArts平台', '直接支持', '模型开发、训练、部署管理'],
        ['华为云IVR/呼叫中心', '高度适配', '实时检测集成、企业级部署']
    ]

    for i, row_data in enumerate(data, start=1):
        row_cells = table.rows[i].cells
        for j, cell_data in enumerate(row_data):
            row_cells[j].text = cell_data

    doc.add_page_break()

    # 六、总结与建议
    add_heading_with_style(doc, '六、总结与建议', level=1)

    add_heading_with_style(doc, '6.1 市场潜力综合评估', level=2)

    para = doc.add_paragraph()
    run = para.add_run('✓ 市场规模：')
    run.bold = True
    run.font.color.rgb = RGBColor(0, 176, 80)
    para.add_run('2025-2035年CAGR达25%，属于高增长赛道')

    para = doc.add_paragraph()
    run = para.add_run('✓ 需求刚性：')
    run.bold = True
    run.font.color.rgb = RGBColor(0, 176, 80)
    para.add_run('监管强制+攻击激增，形成双重驱动')

    para = doc.add_paragraph()
    run = para.add_run('✓ 商业验证：')
    run.bold = True
    run.font.color.rgb = RGBColor(0, 176, 80)
    para.add_run('头部企业已实现规模化部署与ROI验证')

    para = doc.add_paragraph()
    run = para.add_run('△ 竞争格局：')
    run.bold = True
    run.font.color.rgb = RGBColor(255, 192, 0)
    para.add_run('存在技术壁垒，但垂直场景仍有机会')

    para = doc.add_paragraph()
    run = para.add_run('△ 华为适配：')
    run.bold = True
    run.font.color.rgb = RGBColor(255, 192, 0)
    para.add_run('需强化昇腾/ModelArts的技术结合论证')

    doc.add_paragraph()

    add_heading_with_style(doc, '6.2 竞赛策略建议', level=2)

    doc.add_paragraph('1. 技术路线：聚焦垂直场景（如企业呼叫中心、金融客服）的实时检测解决方案', style='List Number')
    doc.add_paragraph('2. 华为生态结合：明确展示基于昇腾NPU的推理加速、ModelArts的模型训练流程', style='List Number')
    doc.add_paragraph('3. 差异化定位：避免与Pindrop等头部厂商正面竞争，寻找细分市场空白', style='List Number')
    doc.add_paragraph('4. 商业化论证：提供可量化的ROI测算（如误报率、检测率、成本节约）', style='List Number')
    doc.add_paragraph('5. 合规考量：在方案设计中体现GDPR等隐私法规的遵从性', style='List Number')

    doc.add_paragraph()

    # 添加结语
    para = doc.add_paragraph()
    para.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = para.add_run('— 报告完 —')
    run.font.size = Pt(14)
    run.font.color.rgb = RGBColor(89, 89, 89)
    run.bold = True

    # 保存文档
    import os
    output_path = os.path.join(os.getcwd(), '音频伪造检测商业应用潜力报告.docx')
    doc.save(output_path)

    return output_path

if __name__ == '__main__':
    print("正在生成报告...")
    print("正在创建图表...")

    try:
        output_file = create_document()
        print(f"\n✓ 报告生成成功！")
        print(f"文件路径：{output_file}")
    except Exception as e:
        print(f"\n✗ 生成失败：{str(e)}")
        import traceback
        traceback.print_exc()
