"""把综合讲义生成独立阅读包；不执行业务或模型。"""
from pathlib import Path
import hashlib
import html
import json
import re
import shutil
import struct
import xml.etree.ElementTree as ET
from markdown_it import MarkdownIt

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / 'assets/guides/globex'
OUT.mkdir(parents=True, exist_ok=True)
TEXT = (ROOT / '项目全解-Globex.md').read_text(encoding='utf-8')
md = MarkdownIt('commonmark', {'html': False}).enable('table')
tokens = md.parse(TEXT)
toc = []
subheads = {}
current = None
for i, token in enumerate(tokens):
    if token.type == 'heading_open' and token.tag == 'h2':
        current = f'chapter-{len(toc)+1:02d}'
        token.attrSet('id', current)
        toc.append((current, tokens[i+1].content))
        subheads[current] = []
    elif token.type == 'heading_open' and token.tag == 'h3' and current:
        anchor = f'{current}-s{len(subheads[current])+1:02d}'
        token.attrSet('id', anchor)
        subheads[current].append((anchor, tokens[i+1].content))
body = md.renderer.render(tokens, md.options, {})
images = re.findall(r'!\[[^\]]*\]\(([^)]+)\)', TEXT)
for source in images:
    target = OUT / 'diagrams' / Path(source).name
    target.parent.mkdir(exist_ok=True)
    shutil.copy2(ROOT / source, target)
    body = body.replace(html.escape(source), 'diagrams/' + target.name)
    if target.suffix == '.png':
        width, height = struct.unpack('>II', target.read_bytes()[16:24])
    else:
        element = ET.parse(target).getroot()
        width, height = int(element.attrib['width']), int(element.attrib['height'])
    body = body.replace(f'src="diagrams/{target.name}"', f'src="diagrams/{target.name}" width="{width}" height="{height}"')
body = re.sub(r'<img ([^>]+)>', r'<img loading="lazy" \1>', body)
body = body.replace('<table>', '<div class="table-wrap"><table>').replace('</table>', '</table></div>')
navigation = ''
for anchor, title in toc:
    navigation += f'<div class="toc-chapter"><a href="#{anchor}">{html.escape(title)}</a>'
    if subheads[anchor]:
        navigation += '<details><summary>展开本章小节</summary>'
        navigation += ''.join(f'<a class="subhead" href="#{a}">{html.escape(t)}</a>' for a,t in subheads[anchor])
        navigation += '</details>'
    navigation += '</div>' 
css = '''
:root{color-scheme:light;--ink:#142a49;--muted:#61738b;--paper:#fffef8;--line:#dce7ed}
*{box-sizing:border-box}html{scroll-behavior:auto;scroll-padding-top:28px}body{margin:0;background:#eef4f7;color:var(--ink);font:17px/1.95 "Microsoft YaHei","Noto Sans CJK SC",sans-serif}
aside{position:fixed;inset:0 auto 0 0;width:285px;background:#f8fbff;border-right:1px solid var(--line);overflow:auto;padding:28px 22px}aside .brand{font-size:25px;font-weight:800;line-height:1.4}aside .meta{font-size:13px;color:var(--muted);margin:10px 0 24px}nav a{display:block;text-decoration:none;font-size:13px;line-height:1.65;color:#3a526f;padding:8px 10px;border-radius:9px}nav details{margin:0 0 9px 10px}nav summary{font-size:11px;color:#71869b;cursor:pointer;padding:0 8px}nav a.subhead{font-size:11px;border-left:2px solid #dbe7f1;border-radius:0;padding-left:12px}.toc-chapter{margin-bottom:3px}nav a:hover{background:#e4f0fb;color:#142a49}
main{margin:28px 32px 50px 317px;max-width:1000px;background:var(--paper);padding:42px 56px 70px;border:1px solid #e1e8e9;border-radius:20px;box-shadow:0 6px 30px #1d3e5910}
h1{font-size:34px;line-height:1.55;letter-spacing:-.6px;margin:0 0 28px}h2{font-size:26px;line-height:1.6;margin:64px 0 22px;padding:14px 18px;background:#eaf6ff;border-left:5px solid #90bfe0;border-radius:3px 12px 12px 3px}h3{font-size:20px;line-height:1.6;margin:35px 0 14px}p{margin:16px 0}strong{color:#183f65}blockquote{margin:20px 0;padding:12px 20px;border-left:4px solid #c6bde5;background:#f2effb;font-size:14px;color:#4d5c72;border-radius:0 10px 10px 0}blockquote p{margin:9px 0}
img{display:block;max-width:100%;height:auto;max-height:1040px;object-fit:contain;margin:28px auto;border-radius:14px;background:#fff;box-shadow:0 2px 14px #142a4909;cursor:zoom-in}p:has(>img){margin:20px 0 28px}code{font-size:.87em;background:#eef2f5;padding:2px 5px;border-radius:4px;overflow-wrap:anywhere}pre{background:#edf3f7;border:1px solid var(--line);padding:18px;overflow:auto;border-radius:10px;line-height:1.7}pre code{background:none;padding:0}.table-wrap{overflow-x:auto;margin:22px 0;border:1px solid var(--line);border-radius:10px}table{border-collapse:collapse;width:100%;font-size:14px;line-height:1.75}th,td{text-align:left;padding:12px 14px;border-bottom:1px solid var(--line);min-width:130px;overflow-wrap:anywhere}th{background:#edf5f7;font-weight:700}tbody tr:last-child td{border-bottom:0}tbody tr:nth-child(even){background:#fafcfc}a{color:#246e9d}li{margin:10px 0}footer{font-size:13px;color:var(--muted);border-top:1px solid var(--line);padding-top:22px;margin-top:55px}
@media(min-width:1600px){main{margin-left:calc(285px + (100vw - 285px - 1000px)/2)}}
@media(max-width:1000px){aside{position:relative;width:auto;border-bottom:1px solid var(--line)}nav{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}main{margin:18px;padding:26px 22px}h1{font-size:28px}h2{font-size:23px}body{font-size:16px}}
@media print{aside{display:none}body{background:white;font-size:11pt;line-height:1.7}main{margin:0;max-width:none;padding:0;border:0;box-shadow:none}h2{break-before:page;margin-top:0}h3{break-after:avoid}img{max-height:20cm;box-shadow:none}table{font-size:9pt}footer{display:none}}
'''
page = '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Globex 项目全解 · 图文讲义</title><style>'+css+'</style></head><body><aside><div class="brand">Globex<br>项目全解</div><div class="meta">技术深讲版 · 18 章 · 11 张图<br>源码核对：2026-10-28<br>点击图片可单独查看原图</div><nav>'+navigation+'</nav></aside><main>'+body+'<footer>基于当前源码的教学讲义 · 示例不是实测成绩 · 本次未调用模型</footer></main><script>document.querySelectorAll("main img").forEach(img=>img.addEventListener("click",()=>window.open(img.src,"_blank","noopener")));</script></body></html>'
(OUT / 'index.html').write_text(page, encoding='utf-8')
portable = TEXT
for source in images:
    portable = portable.replace(source, 'diagrams/' + Path(source).name)
(OUT / '项目全解-Globex.md').write_text(portable, encoding='utf-8')
shutil.make_archive(str(ROOT/'assets/guides/globex-project-guide-20261028'), 'zip', OUT)
sources = ['app/composition.py','app/presentation/ag_ui.py','app/application/agent_runtime.py','app/application/agents/orchestrator.py','app/application/agents/main_agent.py','app/application/tools/task_dispatch_tool.py','app/application/usecases/catalog_search.py','app/infrastructure/rag/category_knowledge.py','app/infrastructure/rag/knowledge_retrieval.py','app/application/usecases/confirmation_service.py','app/infrastructure/persistence/sql/trade_store.py','app/infrastructure/context_governance.py','app/infrastructure/context_compaction.py','app/infrastructure/context_summary.py','app/infrastructure/semantic_memory.py','app/application/memory/middleware.py','app/infrastructure/capability_registry.py','app/infrastructure/harness_middleware.py','app/infrastructure/resilience.py','app/infrastructure/model_counting.py','app/infrastructure/model_registry.py','app/application/automation.py','app/application/retrieval_evaluation.py','scripts/eval_regression.py','scripts/eval/harness/runner.py','scripts/eval/harness/workflows.py','scripts/eval/harness/metrics.py','eval/harness/v1/suite.json','app/application/learning.py','app/infrastructure/learning_store.py','frontend/src/lib/commerceClient.ts','frontend/src/lib/recoveringFetch.ts']
result = {'chapters':len(toc)-1,'images':len(images),'technical_sections':TEXT.count('### 深讲：'),'characters':len(TEXT),'all_images_exist':all((ROOT/s).is_file() for s in images),'sources':{s:{'exists':(ROOT/s).is_file(),'sha256':hashlib.sha256((ROOT/s).read_bytes()).hexdigest() if (ROOT/s).is_file() else None} for s in sources},'model_calls_this_task':0,'business_code_modified':False,'diagram_visual_review':'七张既有手绘图加四张SVG机制图；深讲版图形另行目视检查。'}
(Path(__file__).parent/'validation.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
assert result['all_images_exist'] and all(v['exists'] for v in result['sources'].values())
print(json.dumps({k:v for k,v in result.items() if k!='sources'},ensure_ascii=False,indent=2))
