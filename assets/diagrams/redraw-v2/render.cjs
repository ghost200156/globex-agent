const fs=require('fs');
const path=require('path');
const sharp=require('C:/Users/Administrator/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/sharp');
const root=__dirname, ink='#203C55', paper='#FFFEF8';
const C={blue:'#E8F3FC',green:'#EDF5E6',yellow:'#FFF4CC',pink:'#F9E9EC',purple:'#EFEAF9',white:'#FFFEFB'};
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
let p=[],W=2000,H=1500;
const specs=[];
function raw(s){p.push(s);}
function txt(x,y,s,size=28,bold=false,anchor='middle',hand=false){
  raw(`<text x="${x}" y="${y}" font-size="${size}" font-weight="${bold?700:400}" text-anchor="${anchor}" font-family="${hand?'KaiTi, STKaiti':'Microsoft YaHei'}, sans-serif">${esc(s)}</text>`);
}
function stroke(d,color=ink,width=2.8,dash=''){raw(`<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${dash?'stroke-dasharray="'+dash+'"':''}/>`);}
function sketch(x,y,w,h,fill='white',dash=false){
  const d=`M ${x+19} ${y+1} Q ${x+w*.49} ${y-2} ${x+w-18} ${y+1} Q ${x+w+1} ${y+1} ${x+w} ${y+20} L ${x+w-1} ${y+h-20} Q ${x+w+1} ${y+h+2} ${x+w-19} ${y+h} Q ${x+w*.48} ${y+h+2} ${x+19} ${y+h-1} Q ${x-1} ${y+h+1} ${x+1} ${y+h-20} L ${x} ${y+20} Q ${x-1} ${y} ${x+19} ${y+1} Z`;
  raw(`<path d="${d}" fill="${C[fill]||fill}" stroke="${ink}" stroke-width="2.5" ${dash?'stroke-dasharray="9 7"':''}/>`);
  raw(`<path d="M ${x+26} ${y+5} Q ${x+w*.5} ${y+2} ${x+w-26} ${y+4} M ${x+w-5} ${y+29} Q ${x+w-2} ${y+h*.55} ${x+w-5} ${y+h-26}" fill="none" stroke="${ink}" stroke-width="1" opacity=".17"/>`);
}
function icon(type,x,y,size=48){
  raw(`<g transform="translate(${x},${y}) scale(${size/48})" fill="none" stroke="${ink}" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round">`);
  const paths={
    robot:'M12 14 Q24 10 36 14 L38 34 Q24 39 10 34 Z M24 12 V5 M21 4 H27 M17 23 V25 M31 23 V25 M19 31 H29 M5 20 V31 M43 20 V31',
    screen:'M5 6 H43 V34 H5 Z M18 42 H31 M24 34 V42 M11 12 H37',
    search:'M33 30 L44 42 M35 20 A15 15 0 1 1 5 20 A15 15 0 1 1 35 20',
    db:'M6 11 C6 1 42 1 42 11 C42 22 6 22 6 11 M6 11 V36 C6 47 42 47 42 36 V11 M6 24 C6 34 42 34 42 24',
    file:'M10 3 H29 L40 15 V44 H10 Z M29 3 V15 H40 M17 24 H33 M17 31 H33 M17 38 H28',
    shield:'M24 3 L42 11 V25 Q40 39 24 46 Q8 39 6 25 V11 Z M14 24 L21 31 L35 16',
    box:'M24 3 L44 14 L24 25 L4 14 Z M4 14 V35 L24 46 L44 35 V14 M24 25 V46',
    tool:'M7 6 Q1 20 16 25 L36 45 L44 37 L24 17 Q28 2 14 3 L20 12 L13 18 Z',
    loop:'M8 16 A17 17 0 0 1 38 12 L43 18 M43 7 V18 H32 M40 32 A17 17 0 0 1 10 36 L5 30 M5 41 V30 H16',
    check:'M7 24 L18 35 L41 10',
    user:'M33 12 A9 9 0 1 1 15 12 A9 9 0 1 1 33 12 M6 43 Q7 26 24 26 Q41 26 42 43',
  };
  raw(`<path d="${paths[type]||paths.file}"/>`);raw('</g>');
}
function box(x,y,w,h,title,lines=[],color='blue',ic=''){
  if(w<380)ic='';
  const units=s=>Array.from(s).reduce((n,c)=>n+(/[\u3400-\u9fff]/.test(c)?1:.6),0);
  sketch(x,y,w,h,color);const tx=ic?x+86:x+w/2; if(ic)icon(ic,x+22,y+23,42);
  const titleSize=Math.min(34,(w-(ic?112:36))/units(title));
  txt(tx,y+50,title,titleSize,true,ic?'start':'middle',true);
  lines.forEach((s,i)=>txt(x+w/2,y+93+i*37,s,Math.min(25,(w-38)/units(s))));
}
function arrow(points,label='',lx=0,ly=0,{dash=false,color=ink,head=true,size=25}={}){
  raw(`<polyline points="${points.map(v=>v.join(',')).join(' ')}" fill="none" stroke="${color}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" ${dash?'stroke-dasharray="8 7"':''} ${head?'marker-end="url(#arrow)"':''}/>`);
  if(label){const width=Array.from(label).reduce((n,c)=>n+(/[\u3400-\u9fff]/.test(c)?size:size*.56),0)+26;raw(`<rect x="${lx-width/2}" y="${ly-size+2}" width="${width}" height="${size+10}" rx="9" fill="${paper}"/>`);txt(lx,ly,label,size);}
}
function note(x,y,w,lines,color='yellow'){
  const h=lines.length*36+28;sketch(x,y,w,h,color);lines.forEach((s,i)=>txt(x+23,y+37+i*36,s,25,false,'start'));
}
function diamond(x,y,w,h,lines){
  raw(`<path d="M${x+w/2},${y} Q${x+w*.78},${y+h*.21} ${x+w},${y+h/2} L${x+w/2},${y+h} L${x},${y+h/2} Z" fill="${C.yellow}" stroke="${ink}" stroke-width="2.7"/>`);
  lines.forEach((s,i)=>txt(x+w/2,y+h/2-(lines.length-1)*19+10+i*38,s,30,true,'middle',true));
}
function begin(no,title,sub,w=2000,h=1500){
  W=w;H=h;p=[];raw(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}"><defs><marker id="arrow" viewBox="0 0 12 12" refX="10" refY="6" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M1 1 L11 6 L1 11" fill="none" stroke="${ink}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></marker></defs><rect width="${W}" height="${H}" fill="${paper}"/><g fill="${ink}">`);
  sketch(70,55,75,60,'yellow');txt(107,99,no,32,true,'middle',true);
  txt(177,104,title,55,true,'start',true);txt(75,163,sub,27,false,'start');
  stroke(`M75 190 Q${W/2} 194 ${W-75} 188`,'#A8B7C1',1.6);
}
function footer(s){txt(75,H-47,s,24,false,'start');txt(W-75,H-47,'GLOBEX  /  SOURCE VIEW',20,false,'end');}
async function save(id,name){
  const svg=p.join('\n')+'</g></svg>';fs.writeFileSync(path.join(root,id+'.svg'),svg);
  await sharp(Buffer.from(svg)).png().toFile(path.join(root,id+'.png'));
  specs.push({id,name,width:W,height:H});
}
async function architecture(){
  begin('00','Globex · 系统架构','一张图看清：页面 → Agent → 工具 → 本地数据',2000,1530);
  box(100,250,430,150,'React 页面',['对话 · 商品卡 · 交易确认'],'blue','screen');
  box(870,250,480,150,'FastAPI',['AG-UI / SSE 流式接口'],'blue','file');
  arrow([[530,295],[870,295]],'提交需求',700,277);arrow([[870,365],[530,365]],'回答 / 商品 / 事件',700,348);
  box(610,540,740,190,'MainAgent · AgentScope',['会话恢复 · 模型选择 · Skill / 偏好','理解需求 · 规划 · 调用工具'],'purple','robot');
  arrow([[1110,400],[1110,540]],'执行本轮',1180,477);
  box(100,545,380,180,'专家 Agent',['SearchAgent / TradeAgent','按需创建，隔离上下文'],'purple','robot');
  arrow([[610,590],[480,590]],'委派',545,573);arrow([[480,680],[610,680]],'结果',545,663);
  box(1500,540,400,185,'外部模型服务',['对话 · qwen3.8-max','向量 · text-embedding-v4'],'pink','robot');
  arrow([[1350,590],[1500,590]],'推理',1425,575);
  sketch(80,855,1280,230,'#F3F8ED');txt(110,897,'业务工具与用例',31,true,'start',true);
  box(105,930,375,125,'商品检索',['召回 · 过滤 · 去重 · 计价'],'green');
  box(505,930,375,125,'知识与偏好',['品类 RAG · 记忆 · Skill'],'green');
  box(905,930,425,125,'交易确认',['确认后提交本地账本'],'green');
  arrow([[970,730],[970,855]],'调用工具',1055,798);
  arrow([[1360,965],[1445,965],[1445,695],[1500,695]],'向量化',1445,808);
  note(1500,870,400,['可选，当前未启用','Redis / 队列 Worker','BM25 混合召回 / HTTP 精排'],'white');
  sketch(80,1210,1840,175,'#FCF6E2');
  box(105,1230,550,135,'样例商品目录',['Product / SKU / 商品事实'],'yellow','box');
  box(725,1230,550,135,'Qdrant 本地索引',['商品向量 · 品类知识向量'],'yellow','db');
  box(1345,1230,550,135,'SQLite / 会话存储',['运行 · 偏好 · 确认 · 订单'],'yellow','db');
  arrow([[720,1085],[720,1210]],'读取商品与索引 / 读写业务记录',960,1162);
  footer('运行记录可回放；重启不续接中断生成。商品为样例，未接真实支付与物流。');await save('00-architecture','系统架构');
}
async function sequence(){
  begin('01','Globex · 选购请求时序','主 Agent 直接检索的成功路径；执行事件持续写入并通过 SSE 返回',2000,1810);
  const xs=[180,500,820,1140,1460,1800];
  const names=[['React 页面','用户交互'],['API + Runtime','接收 / 调度 / SSE'],['MainAgent','编排 / 会话 / 工具循环'],['模型网关','对话 / Embedding'],['商品检索工具','召回与过滤'],['存储（分组）','日志 / 会话 / 索引']];
  names.forEach((n,i)=>{box(xs[i]-135,240,270,120,n[0],[n[1]],i===3?'pink':i===2?'purple':'blue');stroke(`M${xs[i]} 360 L${xs[i]} 1570`,'#A8B7C1',1.8,'6 9');});
  function msg(a,b,y,label,ret=false){arrow([[xs[a],y],[xs[b],y]],label,(xs[a]+xs[b])/2,y-15,{dash:ret,size:26});}
  msg(0,1,420,'提交选购需求');msg(1,5,490,'登记 run_id / 租约');msg(1,2,560,'执行本轮');
  msg(2,5,630,'恢复会话 / 读取偏好');msg(5,2,690,'上下文',true);
  sketch(660,735,1250,600,'#F8F4FC',true);txt(690,775,'loop  按需重复，受预算与循环护栏限制',27,true,'start',true);
  for(const x of xs.slice(2))stroke(`M${x} 790 L${x} 1334`,'#A8B7C1',1.8,'6 9');
  msg(2,3,830,'模型推理');msg(3,2,890,'工具调用建议',true);msg(2,4,950,'调用商品检索');
  msg(4,3,1010,'查询 Embedding');msg(3,4,1070,'查询向量',true);
  msg(4,5,1130,'向量召回 / 商品还原');msg(5,4,1190,'候选商品',true);
  msg(4,2,1310,'过滤与去重后的商品卡',true);msg(2,3,1370,'结合工具结果生成回答');msg(3,2,1430,'回答文本流',true);
  msg(2,5,1490,'保存对话与 AgentState');msg(2,1,1550,'本轮结果',true);
  note(90,1625,1820,['贯穿执行期间：Runtime 追加事件 → 持久日志 → API 按游标读取 → SSE 推送页面。','存储生命线是多个存储的分组；断线可回放，服务重启不续接中断生成。'],'yellow');
  footer('实线：调用；虚线：返回。网页请求在 API 进程执行，不经过 Redis Worker。');await save('01-sequence','选购请求时序');
}
async function algorithm(){
  begin('02','Globex · 商品检索算法','当前默认检索路径；精确 ID 查询与模糊召回分开处理',1600,1920);
  box(470,235,660,130,'输入检索条件',['关键词 / ID / 预算 / 国家 / 规格'],'blue','search');
  arrow([[800,365],[800,420]]);diamond(500,420,600,160,['包含明确商品 / SKU ID？']);
  arrow([[1100,500],[1180,500]],'是',1140,480);
  box(1180,420,340,220,'精确核对',['读取权威目录','校验规格与硬约束','返回结果 / 缺失原因'],'blue');
  note(1160,690,360,['未命中即返回','不转模糊搜索'],'white');
  arrow([[800,580],[800,660]],'否',840,626);
  box(470,660,660,145,'向量召回',['Embedding → Qdrant','按需扩大召回范围'],'green','db');
  arrow([[800,805],[800,865]]);diamond(500,865,600,150,['获得向量候选？']);
  box(70,880,320,150,'关键词降级',['2-gram 召回','保留真实降级标记'],'yellow');
  arrow([[500,940],[390,940]],'否 / 异常',445,910);
  arrow([[800,1015],[800,1100]],'是',840,1061);
  box(470,1100,660,145,'可选 HTTP 精排',['已配置时执行；失败保留向量排序'],'purple','tool');
  arrow([[800,1245],[800,1320]]);
  arrow([[230,1030],[230,1390],[470,1390]],'跳过精排',230,1220);
  box(470,1320,660,145,'相关性与硬约束',['匹配分数类型的阈值 · 库存 / 配送 / 预算等'],'green','shield');
  arrow([[800,1465],[800,1525]]);
  box(470,1525,660,145,'排序与去重',['软偏好排序 · 同款合并 · 截取 top_k'],'green','check');
  arrow([[800,1670],[800,1730]]);
  box(470,1730,660,100,'商品卡 + 到手价 + 检索诊断',[],'blue');
  footer('当前未配置精排；BM25 + 向量混合分支已实现但未启用，本图不展开。');await save('02-retrieval-algorithm','商品检索算法');
}
async function dataflow(){
  begin('03','Globex · 数据流与建库','上半部分准备索引；下半部分按需读取，商品与知识各走自己的链路',2000,1640);
  const x=[100,600,1100,1600],w=300;
  txt(100,259,'01  启动 / 手动同步',32,true,'start',true);
  const t1=[['商品目录','catalog-v3.jsonl','pink'],['解析与增量比对','仅保留缺失 / 变化项','blue'],['Embedding','分批写入向量','purple'],['商品索引','globex_products','yellow']];
  const t2=[['知识文件','Markdown + manifest','pink'],['分块与哈希比对','保留来源 / 时效元数据','blue'],['Embedding','变化文档重建','purple'],['知识索引','globex_category_kb','yellow']];
  for(let i=0;i<4;i++){box(x[i],305,w,135,t1[i][0],[t1[i][1]],t1[i][2]);box(x[i],510,w,135,t2[i][0],[t2[i][1]],t2[i][2]);}
  for(let i=0;i<3;i++){arrow([[x[i]+w,372],[x[i+1],372]],['记录','待更新文本','向量 / 元数据'][i],x[i]+400,350);arrow([[x[i]+w,577],[x[i+1],577]],['正文 / 元数据','变化片段','片段向量'][i],x[i]+400,555);}
  txt(100,703,'未变化项复用；知识换版先删旧文档再插入，非原子更新。',25,false,'start');
  stroke('M100 745 Q1000 750 1900 745','#BEC9CB',1.4);
  txt(100,810,'02  在线查询',32,true,'start',true);
  const a=[['Agent 商品查询','查询文本 → Embedding','purple'],['商品向量检索','同一 globex_products','yellow'],['读取权威商品','商品仓 / 当前库存','blue'],['商品卡数据','过滤 / 去重 / 到手价','green']];
  const b=[['Agent 知识问题','问题文本 → Embedding','purple'],['知识向量检索','同一 globex_category_kb','yellow'],['知识证据检查','相关性 / 来源 / 时效','blue'],['知识工具结果','片段或明确资料不足','green']];
  for(let i=0;i<4;i++){box(x[i],860,w,145,a[i][0],[a[i][1]],a[i][2]);box(x[i],1100,w,145,b[i][0],[b[i][1]],b[i][2]);}
  for(let i=0;i<3;i++){arrow([[x[i]+w,932],[x[i+1],932]],['查询向量','候选 ID','商品事实'][i],x[i]+400,910);arrow([[x[i]+w,1172],[x[i+1],1172]],['问题向量','知识片段','证据状态'][i],x[i]+400,1150);}
  box(100,1385,460,135,'Agent + LLM',['结合工具结果生成回答'],'purple','robot');
  box(770,1385,460,135,'SQLite / 会话存储',['运行事件 · 对话 · 状态'],'yellow','db');
  box(1440,1385,460,135,'React 页面',['回答 · 商品卡 · 过程'],'blue','screen');
  arrow([[1900,1000],[1945,1000],[1945,1330],[330,1330],[330,1385]]);
  arrow([[1750,1245],[1750,1330]],'工具结果',1750,1314);
  arrow([[560,1452],[770,1452]],'记录与持久化',665,1430);
  arrow([[1230,1452],[1440,1452]],'经 API / SSE',1335,1430);
  footer('图中重复索引名是同一存储的读写引用；向量化用于检索，不是参数训练。');await save('03-dataflow-etl','数据流与建库');
}
function table(x,y,w,title,rows,color='blue'){
  const h=98+rows.length*43;sketch(x,y,w,h,color);txt(x+25,y+44,title,31,true,'start',true);stroke(`M${x+16} ${y+66} Q${x+w/2} ${y+68} ${x+w-16} ${y+66}`,'#AAB8C1',1.5);
  rows.forEach((r,i)=>{const yy=y+108+i*43;if(r[0]){sketch(x+20,yy-27,48,31,r[0]==='PK'?'pink':'yellow');txt(x+44,yy-4,r[0],18,true);}txt(x+85,yy,r[1],25,false,'start');});
  return {x,y,w,h};
}
async function er(){
  begin('04','Globex · 核心数据关系','只保留关键字段；实线是声明外键，虚线是应用层逻辑关联',2000,1600);
  table(140,290,440,'conversation_sessions',[['PK','session_id'],['','buyer_id'],['','locale / currency']]);
  table(140,770,440,'conversation_messages',[['PK','id'],['','session_id / buyer_id'],['','turn_index / role'],['','content']]);
  table(140,1240,440,'agent_session_states',[['PK','session_id'],['','state_json']]);
  table(800,290,490,'trade_confirmations',[['PK','confirmation_id'],['UQ','operation_id'],['','buyer_id / session_id'],['','action / status'],['','payload / result']],'green');
  table(1510,290,390,'trade_operations',[['PK','operation_id'],['UQ','confirmation_id'],['','approved / result']],'green');
  table(800,850,490,'orders',[['PK','order_id'],['','buyer_id / status'],['','total_amount_minor'],['','currency']],'yellow');
  table(1510,850,390,'order_items',[['PK','id'],['FK','order_id'],['','product_id / sku_id'],['','quantity'],['','unit_price_minor']],'yellow');
  table(800,1250,490,'trade_sku_inventory',[['PK','sku_id'],['','product_id / stock']],'yellow');
  arrow([[360,517],[360,770]],'会话消息',433,652,{dash:true,head:false});txt(387,554,'1',25);txt(408,746,'0..N',25);
  arrow([[140,390],[90,390],[90,1340],[140,1340]],'',0,0,{dash:true,head:false});txt(117,371,'1',25);txt(101,1378,'0..1',24);txt(65,1120,'快照',25,false,'start');
  arrow([[580,390],[800,390]],'确认归属',690,365,{dash:true,head:false});txt(605,425,'1',25);txt(755,425,'0..N',25);
  arrow([[1290,420],[1510,420]],'处理结果',1400,396,{dash:true,head:false});txt(1318,457,'1',25);txt(1460,457,'0..1',25);
  arrow([[1290,970],[1510,970]],'order_id',1400,945,{head:false});txt(1318,1008,'1',25);txt(1460,1008,'0..N',25);
  note(1400,1300,490,['库存与订单明细没有声明外键。','没有独立 buyers 表。'],'white');
  footer('基数按表结构与应用逻辑；业务订单要求非空明细。未展开偏好、Skill、运行日志等表。');await save('04-core-er','核心数据关系');
}
async function agent(){
  begin('05','Globex · Agent 与 RAG','先准备上下文，按需使用工具，再把证据交回 Agent 继续推理',2000,1700);
  box(600,245,800,145,'上下文准备',['本轮需求 · 会话 · Prompt · Skill · 长期偏好'],'blue','file');
  arrow([[1000,390],[1000,465]]);
  box(600,465,800,180,'MainAgent · AgentScope',['规划 · 工具调用 · 结果整合 · 回答生成'],'purple','robot');
  box(100,460,360,190,'专家 Agent',['SearchAgent / TradeAgent','按需派发，隔离上下文'],'purple');
  arrow([[600,510],[460,510]],'委派',530,490);arrow([[460,610],[600,610]],'结果',530,590);
  box(1570,475,330,155,'对话 LLM',['返回文本或工具建议'],'pink','robot');
  arrow([[1400,510],[1570,510]],'推理请求',1485,490);arrow([[1570,605],[1400,605]],'模型输出',1485,585);
  box(290,865,590,235,'商品检索工具',['Embedding → 商品向量索引','权威商品还原 → 过滤 / 去重','输出：商品事实与卡片'],'green','search');
  box(1030,865,590,235,'品类知识工具',['问题向量 → 知识索引','检查相关性 / 来源 / 有效期','输出：证据或资料不足'],'green','file');
  arrow([[1000,645],[1000,750],[585,750],[585,865]],'按需调用',760,730);
  arrow([[1000,750],[1325,750],[1325,865]]);
  box(600,1230,800,145,'工具结果回到上下文',['继续推理，受预算 / 轮次 / 循环护栏约束'],'yellow','loop');
  arrow([[585,1100],[585,1170],[800,1170],[800,1230]]);
  arrow([[1325,1100],[1325,1170],[1200,1170],[1200,1230]]);
  arrow([[600,1300],[200,1300],[200,735],[680,735],[680,645]],'继续推理',200,1145);
  box(720,1470,950,135,'生成回答 → 保存过程 → 页面展示',['买家确认后，交易工具才提交本地账本'],'blue','screen');
  arrow([[1400,645],[1820,645],[1820,1537],[1670,1537]],'信息充分，结束工具循环',1800,1400);
  footer('不是每次都调用工具或专家；RAG 无足够资料时明确不足，不把合成政策资料当作确定事实。');await save('05-agent-rag','Agent 与 RAG');
}
async function evaluation(){
  begin('06','Globex · 评测与训练数据','评测产出证据；离线回流产出候选和样本，不自动训练或发布',2000,1770);
  const x=[100,600,1100,1600],w=300;
  txt(100,260,'01  评测',32,true,'start',true);
  box(x[0],310,w,155,'冻结输入',['数据 / 代码 / 模型配置'],'blue','file');
  box(x[1],310,w,155,'合同与模型评测',['合同失败即停止','smoke / dev / release'],'blue');
  box(x[2],310,w,155,'报告与证据',['账本 / 失败样本','质量 / 安全 / 消耗 / 延迟'],'yellow');
  box(x[3],310,w,155,'核查与对照',['verify 一致性','compare 基线 / 候选'],'blue');
  for(let i=0;i<3;i++)arrow([[x[i]+w,387],[x[i+1],387]]);
  txt(100,550,'02  离线回流',32,true,'start',true);
  box(x[0],630,w,170,'已结束评测',['manifest + results','ingest → learning_jobs'],'yellow');
  box(x[1],630,w,170,'LearningWorker',['读取证据 / 检查资格','分区与用途隔离'],'green','tool');
  diamond(1100,625,300,180,['证据用途？']);
  box(x[3],630,w,170,'留出 / release',['仅诊断','不进入提炼与训练准备'],'pink','shield');
  arrow([[1250,465],[1250,510],[60,510],[60,715],[100,715]],'报告回流',750,494);
  arrow([[400,715],[600,715]]);arrow([[900,715],[1100,715]]);arrow([[1400,715],[1600,715]],'留出',1500,693);
  txt(100,953,'03A  允许学习的成功证据 → 策略候选',32,true,'start',true);
  const sy=1010;
  box(x[0],sy,w,165,'提炼待审核策略',['独立模型提炼','strategy_candidates'],'green');
  box(x[1],sy,w,165,'验证与人工审核',['适用 / 反例检查','审核绑定精确哈希'],'green','check');
  box(x[2],sy,w,165,'显式发布',['publish-strategy','需要主动执行'],'green');
  box(x[3],sy,w,165,'能力注册表',['CapabilityRegistry','不写个人偏好或 Skill'],'green');
  arrow([[1175,760],[1175,870],[60,870],[60,sy+82],[100,sy+82]],'成功且允许学习',700,852);
  for(let i=0;i<3;i++)arrow([[x[i]+w,sy+82],[x[i+1],sy+82]]);
  txt(100,1310,'03B  开发集失败证据 → 训练数据准备',32,true,'start',true);
  const ty=1370;
  box(x[0],ty,w,165,'失败诊断',['training_samples','diagnostic'],'purple');
  box(x[1],ty,w,165,'人工修正',['提供正确目标','绑定冻结环境'],'purple');
  box(x[2],ty,w,165,'校验与审核',['prepare-training','人工 review'],'purple','shield');
  box(x[3],ty,w,165,'版本化导出',['export','SFT / RL任务分别管理'],'purple');
  arrow([[1325,760],[1450,850],[1950,850],[1950,1240],[60,1240],[60,ty+82],[100,ty+82]],'开发集失败',800,1222);
  for(let i=0;i<3;i++)arrow([[x[i]+w,ty+82],[x[i+1],ty+82]]);
  note(100,1600,1800,['release 门禁通过也不自动发布；当前发布门槛未与真实评测报告强制绑定。','网页学习采集默认关闭。无正确答案的诊断不作 SFT 目标，此链路不执行参数训练。'],'white');
  footer('图示为已有入口与约束；不表示本次重新运行了评测。');await save('06-evaluation-training','评测与训练数据');
}
async function main(){
  await architecture();await sequence();await algorithm();await dataflow();await er();await agent();await evaluation();
  fs.writeFileSync(path.join(root,'manifest.json'),JSON.stringify({version:'v2',style:'浅色精简手绘',artifacts:specs},null,2));
  const figures=specs.map(s=>`<figure><figcaption><span>${s.id.slice(0,2)}</span><h2>${esc(s.name)}</h2><nav><a href="${s.id}.png" target="_blank">查看 PNG</a><a href="${s.id}.svg" target="_blank">可编辑 SVG</a></nav></figcaption><a href="${s.id}.png" target="_blank"><img src="${s.id}.png" alt="${esc(s.name)}" loading="lazy"></a></figure>`).join('\n');
  fs.writeFileSync(path.join(root,'index.html'),`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Globex · 手绘图解 v2</title><style>*{box-sizing:border-box}body{margin:0;background:#f7f5ed;color:#203c55;font-family:"Microsoft YaHei",sans-serif}header{max-width:1280px;margin:60px auto 36px;padding:0 24px}h1{font-size:38px;margin:12px 0}p{line-height:1.8;color:#5f7180}main{max-width:1440px;margin:auto;padding:0 24px 80px}figure{margin:28px 0;background:#fffef8;border:1px solid #d8e0e2;border-radius:18px;overflow:hidden}figcaption{padding:20px 28px;display:flex;align-items:center;gap:18px;border-bottom:1px solid #e6e8e1}figcaption span{padding:10px;background:#fff4cc;border-radius:12px;font-weight:bold}h2{margin:0;font-size:23px}nav{margin-left:auto;display:flex;gap:20px}a{color:#315e87;text-decoration:none}img{display:block;width:100%;height:auto}small{font-size:14px;color:#71818a}@media(max-width:600px){figcaption{flex-wrap:wrap}nav{margin-left:0}h1{font-size:29px}}</style><header><small>GLOBEX · 源码图解 / 第二版</small><h1>手绘保留，信息更简洁。</h1><p>架构、时序、算法、数据流、ER、Agent/RAG、评测，共七张。点击图片查看原尺寸；每张都附可编辑 SVG。<br>基于当前源码整理，省略分支在图下注明。旧版完整保留。</p></header><main>${figures}</main></html>`);
  console.log(JSON.stringify(specs));
}
main().catch(e=>{console.error(e);process.exit(1);});
