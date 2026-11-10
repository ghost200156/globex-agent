"""确定性绘制技术机制图，所有坐标、文字和箭头均为SVG对象。"""
from pathlib import Path
from html import escape

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT/'assets/diagrams/technical-depth-v1'
OUT.mkdir(parents=True, exist_ok=True)
INK='#142a49'
def text(x,y,value,size=22,weight='normal',anchor='middle'):
    return f'<text x="{x}" y="{y}" text-anchor="{anchor}" font-size="{size}" font-weight="{weight}">{escape(value)}</text>'
def box(x,y,w,h,title,lines,color):
    s=f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="18" fill="{color}" stroke="{INK}" stroke-width="2.2"/>'
    s+=text(x+w/2,y+42,title,23,'bold')
    for i,line in enumerate(lines):s+=text(x+w/2,y+82+i*30,line,18)
    return s
def arrow(x1,y1,x2,y2):
    return f'<path d="M{x1} {y1} L{x2} {y2}" fill="none" stroke="{INK}" stroke-width="2.5" marker-end="url(#arrow)"/>'
def canvas(title,subtitle,body,name):
    head=f'<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="620" viewBox="0 0 1200 620"><defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 Z" fill="{INK}"/></marker></defs><rect width="1200" height="620" fill="#fffef8"/><g fill="{INK}" font-family="Microsoft YaHei,Noto Sans CJK SC,sans-serif">'
    head+=text(600,57,title,32,'bold')+text(600,98,subtitle,19)
    (OUT/name).write_text(head+body+'</g></svg>',encoding='utf-8')

cols=[35,335,635,935]
def four(titles,lines):
    colors=['#eaf6ff','#fff8d8','#eef8e8','#f0edff']
    s=''
    for i in range(4):
        s+=box(cols[i],205,230,160,titles[i],lines[i],colors[i])
        if i<3:s+=arrow(cols[i]+230,285,cols[i+1]-7,285)
    return s
s=four(['模型建议调用','框架与护栏','业务用例执行','绑定工具结果'],[['call_7','参数为JSON'],['解析参数与校验','权限 / 顺序 / 超时'],['查询商品或准备确认','读取权威业务数据'],['ToolResult: call_7','成功 / 失败 / 资料不足']])
s+='<path d="M1050 365 V445 H150 V365" fill="none" stroke="#5288af" stroke-width="3" marker-end="url(#arrow)"/>'
s+=text(600,429,'下一次模型输入包含：用户问题 + ToolCall + 对应结果',21)
s+=text(600,520,'模型决定下一步；程序执行工具；结果不等于用户授权',22,'bold')
s+=text(600,560,'逻辑协议示意，省略实际SDK字段；不展示或推测模型内部思维',18)
canvas('工具调用：一次调用为什么还要再请求模型','按实际控制权区分建议、执行和观察',s,'tool-call-loop.svg')

s=four(['后台生产任务','持久事件日志','SSE读取接口','浏览器归约状态'],[['文本 / 工具 / 业务事件','API进程内异步运行'],['runId + seq递增','事件与投影一起更新'],['只读取已经存好的事件','after=7 取第8条起'],['去重与检查缺口','更新文字、商品和卡片']])
s+=box(235,430,730,120,'断线恢复：继续读同一份日志',['GET after=最后游标；不重新POST，不重新启动Agent'],'#fcebf1')
canvas('SSE恢复：网络连接与执行任务分开','先写入日志，再向页面发送；不是任意断点续跑引擎',s,'event-replay.svg')

s=box(45,205,285,150,'完整工具结果',['原顺序、商品、条件','报价与观察时间'],'#eaf6ff')
s+=box(440,155,300,130,'持久证据',['保存原件，得到result_ref'],'#eef8e8')
s+=box(440,340,300,140,'模型工作视图',['近期结果 / 摘要 / 引用','保留关键要求和工具配对'],'#fff8d8')
s+=box(850,245,290,150,'下一次模型请求',['看精简工作视图','缺字段时按ref回查'],'#f0edff')
s+=arrow(330,250,430,220)+arrow(330,320,430,390)+arrow(740,400,840,340)
s+='<path d="M995 245 V120 H590 V150" fill="none" stroke="#5288af" stroke-width="2.5" marker-end="url(#arrow)"/>'
s+=text(880,112,'conversation_fact_lookup',18)
s+=text(600,551,'先成功归档，才缩短上下文；历史证据不能冒充当前库存和报价',21,'bold')
canvas('上下文治理：保存原件，缩短工作视图','证据库、模型输入、长期偏好各有职责',s,'context-evidence.svg')

s=four(['相同场景两种策略','先取场景内均值','按场景成对重采样','重新计算收益'],[['基线 / 候选各重复运行','每次使用隔离环境'],['A：(1000, 500)','B：(100, 110)'],['有放回抽N对，共4000次','两种策略始终一起抽'],['点估计与95%区间','跨0需保留不确定性']])
s+=text(600,435,'累计降幅 = 1 − (500 + 110) / (1000 + 100) ≈ 44.55%',24,'bold')
s+=text(600,493,'这里在重抽已存实验结果，不是在重新调用模型',21)
s+=text(600,543,'算例为人工教学数据；家族相关性与真实任务代表性仍需另行审查',18)
canvas('配对Bootstrap：重复运行不等于独立任务','先固定统计单位，再谈置信区间',s,'paired-bootstrap.svg')
print('Created four editable SVG mechanism diagrams')
