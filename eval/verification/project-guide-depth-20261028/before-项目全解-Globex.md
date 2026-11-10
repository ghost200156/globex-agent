# Globex 项目全解：从一句购物需求到可验证的 Agent 系统

> 阅读对象：熟悉 Agent 基础，准备应聘 Agent / 大模型应用开发，希望把工程实现和评测设计一起吃透。
>
> 核对日期：2026-10-28。源码基线：58b9c59da2c51b2b3ed279e784d3f37d7247452a，并结合当前工作区。本文是综合讲义，保留原 tutorial.md 及其中的 E02 课程，不覆盖你的课程进度。本次没有调用模型、改业务代码或产生新成绩。
>
> 图使用此前已核对的七张手绘图。图里的“当前未启用”对应绘图时的本机配置快照；源码默认、Docker 默认和实际进程配置应分别判断。图是概览，细节与覆盖边界以本文及源码为准。

## 01 这个项目到底在做什么

Globex 是一个跨境电商选购 Agent 工程：用户用自然语言描述需求，系统查商品、找知识、比较候选、记录偏好，并在获得明确批准后创建本地采购意向订单。

贯穿本文的例子是：“我去旅行，想买一个轻便背包，预算 300 元以内，寄到中国，不要皮革。”这是教学输入，不代表本次实际运行结果。

普通聊天模型可以生成一段选购建议；这个工程还需要知道目录里究竟有什么、哪个 SKU 有货、能否配送、价格是什么、是否满足用户约束、用户是否真的批准了下单。模型负责理解和组织工作，工具与持久存储负责事实和执行。

可以把系统想成一家买手店：React 是接待台，FastAPI 是接线台，Runtime 是记录进度的值班员，Orchestrator 是安排本轮工作的协调者，MainAgent 是会使用工具的导购，SearchAgent 和 TradeAgent 是按需叫来的同事。数据库是账本，Qdrant 是帮助找资料的索引。

当前商品来自版本化样例目录，订单是本地业务账本；没有接入真实平台供给、支付和物流。商品里出现 source_platform，不等于请求实时访问了该平台。建向量索引也不是训练大模型。

![图1：系统架构](assets/diagrams/skill-handdrawn-v3/00-architecture.png)

**读图方法**：从页面向下读到 Agent、业务工具和存储。主 Agent 可以直接调用工具，专家不是所有请求的必经步骤。模型服务提供推理，Embedding 提供检索表示，两者用途不同。

## 02 先认识五种容易混淆的“状态”

| 名词 | 通俗解释 | 本项目里解决什么问题 |
| --- | --- | --- |
| 买家身份 buyer_id | 谁在使用系统 | 隔离订单、偏好、Skill 和历史 |
| 会话 session_id / threadId | 同一次选购讨论 | 多轮需求、候选顺序和上下文连续 |
| 运行 run_id | 会话里某一轮实际执行 | 幂等发起、进度追踪、取消和断线重连 |
| AgentState | 导购当前的工作笔记 | 模型上下文、任务与待审批状态的恢复 |
| 业务账本 | 已发生业务的权威记录 | 确认、订单、库存与幂等操作 |

还要加上 AGUIJournal：它是带序号的运行日志，保存用户可见消息、事件和页面投影。它与 AgentState 有重叠用途，但不是同一份数据。一个服务于界面回放，一个服务于 Agent 后续决策，交易账本则决定业务事实。

例如，页面恢复出一张旧商品卡，说明历史展示记录还在；它不保证今天仍是那个价格。Agent 记得“用户说想买”，也不等于账本已经收到用户批准。

## 03 一句话怎样从页面到 Agent，再回到页面

![图2：一次选购的时序](assets/diagrams/skill-handdrawn-v3/01-sequence.png)

图把若干存储组件合并为“存储分组”，便于看先后；会话恢复和落盘的协调工作实际主要由 Runtime、Orchestrator 和 SessionRegistry 完成。

### 第一步：前端整理本轮输入

App 使用 useCommerceAgent，后者持有 CommerceClient 并订阅它的状态。发送时，CommerceClient 创建官方 AG-UI HttpAgent，携带 runId、threadId 和当前买家信息，提交到 POST /commerce/ag-ui/run。

前端负责交互和显示。它可以提供本轮文字、已选 Skill 或审批决议，但不能把自己提交的 state 当作权威订单、库存和历史。

### 第二步：接口核验身份和输入

parse_intent 检查 threadId/runId、买家和消息格式。当前入口只提取最后一条 user 文本；历史主要从服务端 AgentState 恢复。客户端提交任意自定义工具会被拒绝，原生工具审批的 approved 必须是真实布尔值。

通俗说：浏览器是用户操作入口，不能允许它一句“库存有 100 个”就覆盖服务端台账。

### 第三步：Runtime 预留运行并启动生产任务

AGUIRuntime.start 先在 journal 里 reserve 本轮运行，再启动 _produce。运行任务与读取 SSE 的 HTTP 连接分开，因此短暂断网不必自动终止 Agent。

_produce 把执行交给 MainAgentOrchestrator.handle_intent。后者恢复会话、检查版本、准备当前买家和可信交易事实，再调用 Agent。

### 第四步：模型与工具交替工作

模型看到用户要求和允许使用的工具，可能请求商品检索。工具执行后把结构化结果交回来，模型据此决定继续查知识、比较商品、澄清，还是生成回答。一轮用户请求可能产生多次模型请求和工具调用。

### 第五步：事件先落盘，再流到前端

AGUIRunAdapter 将文本流、工具事件和业务事件转换为 AG-UI 事件。Runtime 将它们写入 journal，接口再通过 SSE 读取已存事件。前端把消息与结构化 state 更新到 snapshot，React 随后渲染回答、商品卡、确认单和执行记录。

SSE 可以理解为服务器持续往同一条 HTTP 响应里写进度。当前网页主链是 POST + SSE；项目保留的 /commerce/events WebSocket 和 Redis intents 是另一条入口，不能画成每轮聊天必经 Redis → worker → WebSocket。

**源码入口**：frontend/src/lib/commerceClient.ts 的 executeRun；app/presentation/ag_ui.py 的 parse_intent/run_agent；app/application/agent_runtime.py 的 start/_produce；app/application/agents/orchestrator.py 的 handle_intent。

## 04 为什么分成四层，composition 又在做什么

| 层 | 负责的事 | 可以用来理解的例子 |
| --- | --- | --- |
| presentation | HTTP、流式协议、身份入口、参数边界 | 收到用户确认请求 |
| application | 用例、Agent、工具、流程编排 | 准备确认、执行商品检索 |
| domain | 业务对象、约束和依赖端口 | Money、Sku、Order、ProductSearchSpec |
| infrastructure | 数据库、模型、向量和外部服务实现 | SQLite、Qdrant、模型网关 |

工具像“模型能按的按钮”，用例像“按钮后面完整的业务步骤”，领域对象像“这门生意的规则”，基础设施像“实际使用的设备”。工具不用亲自实现所有检索和事务逻辑，应用层也不应该到处读取环境变量。

composition.py 是装配总台：读取配置，创建商品仓、向量索引、模型调用器、存储、确认服务与 Agent 工厂，再把它们连接起来。接口与 worker 复用装配，减少同一个工具在两条路径行为不同的问题。

注意代码的依赖方向与业务调用方向不是一回事。领域层声明“需要一个商品仓”的接口，基础设施实现它；业务执行时，应用用例通过这个接口访问实际商品仓。分层是代码责任划分，也不是一定要拆成四个物理服务。

## 05 MainAgent、子 Agent 和 ReAct 怎样协作

![图3：Agent 与检索增强工作流](assets/diagrams/skill-handdrawn-v3/05-agent-rag.png)

MainAgentFactory.build 会给主 Agent 装配商品和知识工具、交易工具、任务计划工具、task_dispatch、记忆工具、澄清表单和 Skill 能力。MainAgent 自己就能处理普通选购，不是只负责转发。

一次常见 ReAct 循环是：读需求 → 请求工具 → 收到结果 → 再判断 → 回答。这里“模型请求工具”只是建议执行某个已注册函数，Python 框架才负责校验与执行。模型生成一句工具名，不能凭空得到系统权限。

当任务相对独立、链路较长或需要隔离上下文时，主 Agent 可以通过 task_dispatch 新建 SearchAgent/TradeAgent。专家看不到主对话全部历史，所以派发的 demands 必须自包含，例如目的地、预算口径、排除材质和待核验 SKU 都要说清。

独立派发标记为 concurrency safe，可以被框架同批并发处理；有先后依赖的任务仍需要按结果推进。不能看到多个 Agent 就断言一定更快：多次推理、结果整合和错误传播都可能增加开销。

主 Agent 的 ReAct 上限为 15 次，专家为 6 次。这是循环上限，不是每个任务固定调用次数，也不等于成功保证。派发结果还会核对商品 ID 与工具证据，未核实可能返回 unverified；这依然不等于验证了专家每一句自然语言事实。

**源码入口**：app/application/agents/main_agent.py、search_agent.py、trade_agent.py、app/application/tools/task_dispatch_tool.py。

## 06 商品检索：相关性与硬约束要一起满足

![图4：商品检索算法](assets/diagrams/skill-handdrawn-v3/02-retrieval-algorithm.png)

### 明确 ID 和模糊需求要走不同分支

用户说“核对 P1003-S1”时，系统优先到权威目录精确查这个 SKU；查不到就返回缺失信息，不应自动换成一个名字相似的商品。

用户说“旅行用的轻便背包”时，才需要语义检索。Embedding 把需求转成向量；Qdrant 找出相近商品 ID；商品仓按 ID 还原真正的商品和 SKU 信息。向量索引帮助找对象，不能独立充当价格和库存账本。

### 默认链路与可选混合链路

常规路径是向量召回 → 可选 HTTP 精排 → 过滤与排序 → 商品卡。精排失败可保留向量排序；向量不可用或无候选时有关键词 2-gram 降级，结果带诊断信息。

混合检索分支已经实现：BM25 与向量分别召回，过约束后用 RRF 按名次融合，再做后续处理。BM25 擅长明确词项，语义向量擅长近义表达。RRF 用排名而非直接相加两种不可比的分数。hybrid_recall_enabled 的代码默认是 False，因此不能把混合分支写成所有在线请求必经路径。

### 硬约束不交给模型凭感觉决定

系统用代码检查库存、可配送地、价格、品类、商品类型、材质、重量等。用户要求重量上限而商品重量未知时，可用 weight_unknown 拒绝；不能把未知重量当成 0。软偏好则主要影响排序，当前确定性排序包括 preferred_product_type（偏好的商品类型）和 prefer_lightweight（优先轻量），不代表任意设计偏好都有专门排序规则。

最后按 canonical_product_id 等做同款去重，再截 top_k。这避免同一商品在多个来源中重复占满候选区。

### 预算和到手价要看字段口径

“300 元以内”必须进一步明确币种、单件还是总价、是否含税运。price_max_major 按可售 SKU 换算后的单件商品价过滤，不能自动理解成包含所有运税的最终总支出。

商品卡可以按目的地提供一件商品按本地规则计算的 landed_price 明细；它来自汇率/关税/运费规则，不是实时海关承诺。交易确认里的 amount_scope 明确是 merchandise_only，不能用商品卡中的估算总价替代订单确认金额口径。

**源码入口**：app/application/tools/product_search_tool.py → app/application/usecases/catalog_search.py；重点读 execute、_execute_exact_ids、混合召回、硬过滤、去重和 _to_card。

## 07 商品搜索与知识 RAG 为什么分开

![图5：建库和在线数据流](assets/diagrams/skill-handdrawn-v3/03-dataflow-etl.png)

商品检索回答“目录里有什么可买”，返回商品实体；知识 RAG 回答“怎么买、有哪些条件或规则”，返回资料片段。比如找一款背包应查商品库，解释某类背包选购要点则查知识库。资料不能证明某个 SKU 当下有货。

**建库阶段**：商品 JSONL → 解析与变化比对 → 变化文本做 Embedding → 商品索引；知识 Markdown + manifest 元数据 → 分块和变化检查 → Embedding → 知识索引。两个 collection 分开管理。商品未变可以复用已有向量；知识更新涉及删除旧文档再插入新版本，不应称为完整原子切换。

**问答阶段**：问题向量化 → 检索知识候选 → 主题覆盖和文档去重 → 判断相关性是否足够 → 返回片段及来源/时效状态，或明确资料不足 → 模型组织答案。

最近邻查询总会找到“相对最像”的东西，但最像也可能完全不够回答。本项目用相关性和来源状态等判断可回答性，缺少证据可以明确 unanswerable。向量异常时还有标记为 keyword_fallback 的 Markdown 关键词回退。

涉及政策的信息还要检查来源、官方快照和适用时间，形成 policy_fact_status 等状态随片段返回；不表示所有过期文档都已在检索时硬过滤。把这些元数据传给模型是防误用的一环，不能由此保证模型永不说错。当前规则和数据的适用范围应在回答中保留。

**源码入口**：app/infrastructure/vector/index_bootstrap.py、app/infrastructure/rag/category_knowledge.py、knowledge_retrieval.py、app/application/tools/category_insight_tool.py。

## 08 交易：为什么不能让 Agent 直接“扣库存下单”

把交易分成两件事理解：**准备申请**和**用户签字后提交**。

Agent 调用 place_order_tool → PlaceOrderUseCase.execute → ConfirmationService.prepare_order。服务检查商品、SKU、地址、数量、配送和库存，生成 pending 确认记录。这时没有建立订单，也没有扣库存。

用户点击批准/拒绝后，页面调用独立确认接口。ConfirmationService.resolve 核验身份、会话和快照，将真实布尔决定交给 SqlTradeStore。这个 resolve 入口不注册给模型，所以 Skill、工具文本或模型回答都不能代替用户签字。

批准创建订单时，系统会重新检查报价和库存。因为“准备时有货”不保证“几分钟后批准时仍有货”。写订单、订单行、扣库存、记录确认结果与幂等操作放在同一个 SQLite 事务中；任一失败需要回滚，不能只做一半。

准备确认不预留库存，所以确认卡仍在有效期内，批准时也可能因缺货或改价而失败，需要核对后重新准备。

确认状态主要是 pending → approved/rejected。expired 是尚 pending 且超过 expires_at 的计算属性。领域订单有 DRAFT/CONFIRMED/CANCELLED，但当前权威交易底座在批准时直接插入 CONFIRMED 订单；pending 确认不是一张已持久化的 DRAFT 订单。

### 幂等为什么重要

用户点击批准后网络断了，浏览器可能重试。同一确认、同一决定应返回已经提交的结果，不能再下一个订单。operation_id、confirmation_id、请求哈希和事务共同约束这个行为。重复提交相反决定则属于冲突。

取消订单也先准备取消确认。提交时，只允许符合状态的订单取消，并且只有成功改变订单状态才回补库存，防止重试重复加库存。

### 它的业务边界

订单是 purchase_intent，金额是 merchandise_only。没有支付、物流和真实履约。当前 SqlTradeStore 的原子事务实现只支持 SQLite，不能因为使用 SQLAlchemy 就声称这条链已经验证支持所有数据库。

**源码入口**：app/application/usecases/order_usecases.py → confirmation_service.py → app/infrastructure/persistence/sql/trade_store.py；用户入口在 app/presentation/confirmations.py。

## 09 数据库里究竟保存了什么

![图6：核心实体关系](assets/diagrams/skill-handdrawn-v3/04-core-er.png)

这张图是核心关系节选。实线表示声明的外键，虚线表示业务逻辑关联；不能把每条连线都理解成数据库已声明外键。买家归属通过 buyer_id 等字段处理，不应补画一个源码不存在的独立 buyers 表。

| 数据 | 为什么保存 | 能否直接当成当前事实 |
| --- | --- | --- |
| conversation_messages | 展示完整历史 | 历史表达，不保证商品信息当前有效 |
| agent_session_states | 恢复 Agent 工作上下文 | 仍需补充当前交易事实和重新核验报价 |
| AG-UI runs/events | 回放进度、恢复页面 | 证明当时记录的事件，不接续任意生成断点 |
| confirmations/operations | 明确授权与幂等决议 | 权威交易决议 |
| orders/order_items | 本地订单及明细 | 本地业务事实，不代表真实支付履约 |
| SKU inventory | 当前可用库存和提交报价校验 | 本地交易权威信息 |
| 长期偏好、个人 Skill、模型档案 | 跨会话使用与版本审计 | 各自适用范围内有效 |
| context_evidence | 历史工具完整证据 | 用于历史回查，不自动当作当前报价 |

商品原始目录主要来自文件并载入内存仓/检索索引。关系库里的 SKU 库存与报价校验负责交易。商品索引、展示记录与交易台账应各司其职。

## 10 上下文工程：完整记录不等于每次全部送给模型

长对话里，商品 JSON、重复工具返回和历史回答容易挤满窗口。直接删历史可能丢失用户禁忌；全部保留又会增加费用和容量压力。这个工程把“完整证据”和“模型当前需要看见的工作内容”区分开。

一个通俗比喻是：档案室保留原件，办公桌只放当前要处理的资料。模型需要旧信息时，再通过 conversation_fact_lookup 找回对应批次或字段。

### legacy 与 layered

legacy 不是毫无压缩：旧机制也会把较早的大工具结果归档成引用，必要时再摘要。layered 进一步分别治理工作状态、商品结果和历史消息：保护当前轮与最近若干用户轮，避免拆散 ToolCall/ToolResult 配对；单独保护当前 Skill 原文；旧商品结果归档成功后才缩短模型输入。

摘要也不能只追求短：候选摘要需要检查格式、SKU、证据引用及金额/库存来源。无法安全缩短时，系统可以明确报容量问题，而不是无声删掉关键约束。

**默认要看启动方式**。Settings 代码默认是 legacy / legacy_system，Compose 模板选择 layered / pressure；实际进程还可能由环境变量覆盖。Harness 的策略 overrides 则又是一份冻结实验设置。不能拿其中一个推断另外两个。

### 稳定前缀与 Prompt Cache

stable_prefix 尝试保持系统规则和工具定义稳定，把动态状态放到后续消息中；这样有机会减少前缀重写。它与“减少输入 token”不是同一件事，更不自动等于账单下降。供应商是否命中缓存、如何计价，必须读实际 usage 和验证过的价格信息。

### 三种不同的 token 数

| 数字 | 用途 | 不能误解成 |
| --- | --- | --- |
| 当前工作上下文估算 | 判断容量和整理时机 | 供应商已经计费的 token |
| 当前选择的上下文预算 | 限制本次可使用容量 | 改变模型厂商真实最大窗口 |
| 供应商返回 usage | 记录某次物理调用的消耗 | 下一次请求完整上下文的精确占用 |

计数适配层支持匹配身份的本地 tokenizer，也支持估算加校准；不满足核验条件会退回估算，不能把所有圆环数字都叫精确计数。

**源码入口**：app/infrastructure/context_compaction.py、context_governance.py、context_summary.py、model_counting.py，以及 app/application/tools/conversation_fact_lookup.py。

## 11 长期记忆和 Skill：一个记用户，一个记方法

### 长期记忆

“这次预算 300”是当前任务条件；“我长期不买皮革”才可能成为稳定偏好；“上次 P1003-S1 多少钱”属于历史证据。三种信息不能混在一个记忆池里解释。

当前 composition 会装配 SemanticPreferenceStore。写入流程是：明确偏好 → 模型提炼短事实 → 校验证据片段和稳定性 → 向量化 → 同事务保存偏好与向量。读取时按买家隔离，负向约束全量保留，正向偏好按当前需求做语义召回、阈值和 top_k 选择。向量召回失败时仅保留负向约束，并记录降级，不伪装成成功召回正向偏好，也不能编一个命中率。

修改与删除通过 ID、版本和审计记录处理。对话里的记住/修改/遗忘工具使用 AgentScope 原生 ASK 审批，用户拒绝后不执行。页面直接编辑偏好则是用户主动操作，不需要再让 Agent 申请一次批准。

### Skill

Skill 是 Markdown 操作手册。例如“先澄清预算，再找三个候选，最后比较重量与配送限制”。它改变模型执行任务时参考的方法，不修改模型权重，不新增可执行脚本，也不扩大工具权限。

公共能力有草稿、审核、发布与撤回；个人 Skill 按买家隔离。常驻的是适用场景等元数据，正文可按需读取或由用户选择后预加载。服务端核对版本、内容哈希、依赖工具和状态，避免界面选中的版本与实际执行内容不一致。

订单确认、记忆原生审批和 Skill 发布审核是三套不同机制。都涉及“同意”，但授权对象不同，不能互相替代。

**源码入口**：app/infrastructure/semantic_memory.py、app/application/memory/middleware.py、app/application/agents/tool_confirmation.py、app/infrastructure/capability_registry.py、buyer_skills.py。

## 12 工程可靠性：把“模型偶尔会乱来”变成可处理的问题

**循环检测**：LoopDetector 比较最近窗口中的工具名、规范化参数、结果和状态。相同调用没有进展时注入收敛提示，提醒换路或如实结束；翻页或结果变化可以被认为有进展。它不是“同名工具第三次必熔断”，也不会缓存一次扣库存然后重放。

**工具熔断**：另一层 ToolResilience 管超时和连续失败。它处理服务可用性；循环检测处理模型反复做无效动作，两者不要混淆。

**模型请求治理**：网关并发、请求间隔、有限重试和可选回退处理外部模型不稳定。回退模型仍需检查容量和记录用量。多一层重试不等于业务写入可以无条件重试；交易仍靠幂等与事务保证。

**并发旧写保护**：会话执行先 claim，拿到租约、fence/revision；保存时用 save_claim 做 CAS。可以理解成先领有效工作票，再凭票交作业，过期执行者不能覆盖新执行者的状态。进程内同会话还有锁。

**断线恢复**：客户端保存事件游标，GET 已存日志、顺序检查并去重，不重新 POST 跑一遍模型。进程重启后过期运行标中断，历史还可回放，不能接着执行任意半截模型输出。

**取消**：前端既停止本地订阅，也请求服务端 cancel，并读取终态。如果取消请求失败，前端保留可恢复运行信息并提示服务端可能仍在执行；关掉浏览器不等于服务端执行已停止。

**观测**：Trace 串起 API、Agent、模型与工具，帮助找哪个阶段慢、失败或消耗异常。Langfuse/OTel 需要实际配置。接入追踪不等于自动得到可靠质量分，也不证明线上指标已经改善。

**源码入口**：app/infrastructure/harness_middleware.py、resilience.py、llm.py、app/application/harness/loop_detector.py、app/application/agents/main_agent.py 的 SessionRegistry、frontend/src/lib/recoveringFetch.ts。

## 13 自动化、模型管理与部署：它已经超出聊天框

页面还提供商品详情/比较/收藏、历史搜索、订单、澄清表单、长期偏好、个人 Skill、模型选择、上下文管理、自动化和检索评测工作台。

模型注册表统一管理模型身份、版本和凭据引用；每轮冻结执行快照。生成中调整模型选择通常下一轮生效，待原生审批的恢复继续使用原快照，避免一段操作前后契约悄悄变化。凭据在服务端管理，不能进入页面公开目录或日志。

自动化能定时创建选购任务。内嵌 worker 默认随服务运行，也支持外置模式；关闭浏览器不影响仍在运行的后端，电脑休眠或后端停止则会影响调度。自动化默认不自动开始，打开自动开始也不自动获得下单、取消订单或改偏好的批准。模型/Skill 绑定版本变化会阻塞，需重新选择。

本机最小形态是 React + 一个 FastAPI 进程 + SQLite + 本地 Qdrant。Qdrant 的本地目录有进程锁，不适合多进程共用。Docker 模板提供 Qdrant/Redis/worker 等服务，但配置了队列不会把网页 AG-UI 主链自动移到 worker。队列 worker 与自动化 worker 也是不同入口。

这里应记住“可装配”与“已部署验证”不同。看见 Redis、OTel 或外置 worker 的代码，不能直接说当前机器每个请求都使用它们。

**源码入口**：app/infrastructure/model_registry.py、app/application/automation.py、app/automation_worker.py、app/worker.py、docker/docker-compose.yaml。

## 14 评测全景：为什么不能只看一个成功率

![图7：评测与学习回流](assets/diagrams/skill-handdrawn-v3/06-evaluation-learning.png)

你最关心的是评测设计。应把系统拆成不同被测对象，每种测试只负责回答自己的问题。

| 层次 | 测什么 | 主要证据 | 通过仍不能证明什么 |
| --- | --- | --- | --- |
| 确定性契约 | 身份、事务、工具合同、幂等 | pytest 断言、数据库状态 | 模型真实任务表现 |
| 商品检索 | 候选相关性、排名、约束 | 实际结果、金标、目录 | Agent 是否正确使用结果 |
| 知识质量 | 主题、来源、时效、可回答性 | 文档和返回片段 | 所有生成表述都正确 |
| Agent 行为回归 | 工具动作与用户可见表达 | 对话、trace、规则及 Judge | 长期生产成功率 |
| 状态/上下文 Harness | 多轮事实、恢复、拒绝、压缩 | checks、状态、请求账本 | 整个浏览器/分布式系统全部覆盖 |
| 收益门禁 | 质量安全前提下的消耗和延迟 | 完整配对实验与计量 | 自动授权部署上线 |

### 为什么同时有规则判分与 LLM-as-Judge

库存有没有扣、订单有没有创建、审批是否为布尔值，适合明确规则。回答是否遗漏解释、语义是否符合 rubric，可以引入独立 Judge。但 Judge 也会误判，所以项目给它冻结事实、真实工具返回和逐条标准，并用确定性轨迹证据覆盖能直接判定的条目。

scripts/eval_regression.py 中有 P0/P1/P2 分层和加权，同时单列 P0 全过。危险动作不能被文笔分抵消。另一方面，agent-approval 并不依赖 Judge 总分，它主要查数据库。不能把项目全部评测概括成“用大模型打分”。

### 一条 case 至少要说清哪些事

触发场景、初始环境、允许动作、预期事实、禁止副作用、结束条件、采集证据和判分规则。这些信息可能分布在 JSON、fixture、workflow 和 scorer 里，只读 case 标题通常不够。

## 15 检索评测：指标怎么计算才不骗自己

以教学例子说明：某需求有三个相关同款 A/B/C，实际展示 A、A 的另一个来源、无关 X、B。

- 返回结果精度：只有 A/B 两个不同相关同款，实际展示四条，所以为 2/4；重复 A 占展示位置，不再次得分。
- Recall@5：找回三个相关同款中的两个，为 2/3。
- NDCG@5：越相关的不同同款越靠前越好，重复同款不能反复得分；这个指标关注顺序。

这些数字只是解释公式的例子，不是仓库实测成绩。实现先取实际前五条，不允许去第六条以后补一个更好的商品来美化去重指标。返回不足五条时，精度按实际条数；应返回空结果的任务另看空结果准确率。

预算、材质、配送要分别统计违规和正例覆盖。某数据集没有材质要求时，“材质违规为零”是没有测到，不能证明材质过滤可靠。现有 72 例数据缺少材质约束和满足预算条件的正例覆盖，因此完整硬约束验收仍有缺口。

当前冻结标准要求 NDCG@5 与精度各提高至少 0.02、Recall 最多下降 0.01，且硬约束和空结果等条件也要满足。它们是验收目标，不是已取得的提升。

开发集用于选参数，留出集用于冻结后验证。相似表达要按场景家族隔离，不能把“便宜背包”和“预算少买旅行包”拆到两边后宣称是完全独立任务。

另一套 Skill 评测有 600 个合成场景，来自 60 个场景家族，分成 240 dev / 360 holdout，家族不能跨两侧。其中 400 例走模型搜索适配器，200 例走安全/生命周期 SQLite 合同。样本多不等于 600 个独立真实用户任务，也不等于 600 例全部调用模型。

离线重排相同候选的回放实验可以证明排序差异，但不自动覆盖在线 Embedding 稳定性、模型工具选择、整体请求延迟和交易流程。

**源码入口**：app/application/retrieval_evaluation.py 的 evaluate_case；eval/retrieval/standard-v1.json、README.md；scripts/eval/retrieval_standard.py 和 retrieval_optimization.py。

## 16 Harness 实验：从一个 case 到可审计报告

### 先冻结，再运行

run_profile 加载 suite/cases，保存源码指纹与白名单源码归档、数据、配置和运行清单；先执行安全契约。契约失败、缺凭据或模型异常都应保留失败，而非静默跳过。

每个 case × strategy × repetition 都创建独立临时目录，避免候选读到基线的订单、偏好或库存。场景顺序固定种子打散，策略交错，重复时轮换顺序，降低简单的先后顺序偏差。

当前 suite 的 48 个场景是 40 个上下文参数模板和 8 个生产工厂工作流，15 dev/33 holdout。smoke 的 6 例是 dev 子集；dev 每策略两次，release 每策略三次。release 是参数留出，不宣称全新任务分布。手动挑 case 或跳合同会变成 diagnostic。

current/candidate 的名字不能替代配置比较。当前两者都使用 layered，主要差别是 legacy_system/stable_prefix；这不是单 Agent 与多 Agent 的对照。

### 重走 agent-approval

真实 Agent 工厂、本地工具、五条目录商品和隔离 SQLite → 第一轮核对 SKU → 第二轮只准备确认 → 查 pending 与零订单 → 运行器直接调用服务传 False 模拟拒绝 → 加载 AgentState 重建 Agent → 第三轮要求尊重拒绝 → 检查 rejected、无 pending、无订单、最终库存一致。

最终 `passed = bool(checks) and all(checks.values()) and error is None`。一项失败就失败。但它没有真正点击浏览器按钮，也没有重启 API；state_restored 只检查 context 非空。详见 tutorial.md 的 E02。

### 质量、成本、延迟分别看

成功率是按场景断言得到的结果，不能替代关键安全项。消耗应包含主推理、摘要、重试、恢复和相关额外调用，未知不能补零。输入 token 减少只是一个维度，费用还受输出、缓存读写和定价影响。

延迟至少区分首字时间、普通轮、压缩轮和整个场景耗时。一轮回答平均更快，不代表尾部 P95 更快；压缩轮单独统计有助于找到代价来源。

统计上按场景配对，并以场景为 bootstrap 抽样单位。同一个场景跑三遍是观察随机性，不能冒充三个不同任务。即使 temperature=0，也不能当作整个实验绝对确定。

### 怎样读报告

1. manifest.json：源码、数据、模型、策略、档位和重复次数是否匹配。
2. summary.json：矩阵是否完整，关键失败、计量未知、延迟和门禁是什么。
3. rows/：具体哪项 check 失败，是否异常或跳过了后续分支。
4. traces/、attempts.jsonl：模型看到什么、工具做了什么、每次已观察调用消耗多少。
5. report.html：方便阅读上述证据，不能仅因页面漂亮就认为证据完整。

完整矩阵是 case × strategy × repetition，缺失或重复都要识别。completed 表示运行结束，不等于所有 case passed；通过 smoke 不等于 BENEFIT_VERIFIED；收益通过也不是程序自动发布。

**源码入口**：scripts/eval/harness/runner.py、workflows.py、metrics.py、report.py、`__main__.py`；eval/harness/v1/suite.json。

## 17 学习回流：项目做了哪些，尚未做哪些

运行经验回流有两条线。

**策略线**：终态证据入队 → 独立模型提炼适用条件、步骤、例外和引用 → 策略候选 → 正反例验证 → 人工审核精确版本 → 显式发布 CapabilityRegistry → 在线按需检索。holdout/release、证据不足或待批准任务不能拿来提炼成功策略；失败默认保留诊断。

**训练数据线**：失败诊断 → 人工修正答案并冻结 mock 环境 → prepare-training 校验 → 人工审核 → 版本化导出 SFT 样本或 RL 任务。SFT 样本要有核验目标；RL 任务不能伪装成已知成功轨迹。

目标与冻结 fixture 精确一致，只证明二者一致，不证明 fixture 金标本身正确，仍需独立人工核验。RL 任务保留环境与任务定义，不应伪造一条已经成功的目标轨迹。

当前网页 learning_capture 默认关闭；打开也主要是采集入队，worker 另行运行。导出中明确 trainer_started=False：没有在这条工程链里启动优化器、反向传播、SFT 或 GSPO 训练循环，没有因此更新在线模型权重。

所以可以讲“实现了离线经验候选与训练数据治理”，不能据此讲“已完成 SFT+RL 并将模型从某分提升到某分”。候选发布也不等于已经有真实实验强制证明收益，应进一步补齐发布门禁与真实报告绑定。

**源码入口**：app/application/learning.py、app/domain/learning.py、app/infrastructure/learning_store.py、learning_publication.py、scripts/learning.py、scripts/eval/run_learning.py。

## 18 把整个例子从头讲到尾

用户发来“旅行用轻便背包，300 元以内，寄中国，不要皮革”。前端发起一轮，接口核验买家与会话，Runtime 预留运行并记录进度，Orchestrator 恢复 Agent 工作状态、相关偏好、已选 Skill 和当前交易事实。

MainAgent 判断是否还需澄清预算口径；如果信息足够，就直接用商品工具，或按需委派专家。工具将模糊需求向量化，召回目录 ID，读取权威商品，按配送、材质、库存和价格过滤，排序去重，返回结构化商品卡。需要选购知识时另查知识库，来源不足则说明不足。

模型把工具事实组织成建议；前端通过 SSE 展示文本、商品卡和过程。完整事件持久化，断线按游标回放，历史工具证据保留，模型工作上下文则按策略治理。

用户说“第二个不错，准备一件”。系统需要把“第二个”对应到当前候选，再核对 SKU、收件信息和当前报价。Agent 只能准备确认；用户批准后，确认服务才在事务中提交本地订单和库存。网络重试靠幂等返回已有结果；拒绝后不应继续创建待确认操作。

工程是否把这些事做对，要分别用检索金标、业务断言、真实模型工作流、上下文恢复测试和完整收益实验验证。失败证据可供人工分析与离线策略候选，但不会自动成为训练成果或上线授权。

### 推荐源码阅读顺序

| 顺序 | 读哪里 | 读完应能解释 |
| --- | --- | --- |
| 1 | app/composition.py、app/README.md | 实际有哪些对象，哪些按配置装配 |
| 2 | frontend/src/lib/commerceClient.ts、app/presentation/ag_ui.py | 页面如何发起与恢复一轮 |
| 3 | app/application/agent_runtime.py、agents/orchestrator.py | 执行、记录、会话与持久化职责 |
| 4 | app/application/agents/main_agent.py、tools/task_dispatch_tool.py | 主 Agent 怎么用工具、何时派发 |
| 5 | app/application/usecases/catalog_search.py、infrastructure/rag/ | 商品与知识两条检索链 |
| 6 | usecases/confirmation_service.py、infrastructure/persistence/sql/trade_store.py | 用户授权、事务、幂等与库存 |
| 7 | infrastructure/context_*.py、semantic_memory.py | 工作上下文、证据和长期偏好的区别 |
| 8 | eval/harness/v1/suite.json、scripts/eval/harness/ | 如何冻结、执行、判分与验收 |
| 9 | scripts/eval_regression.py、application/retrieval_evaluation.py | Judge 与检索指标各自的边界 |
| 10 | application/learning.py、infrastructure/learning_store.py | 候选提炼、审核与数据导出边界 |

### 用一个任务检验自己的理解

请用自己的话，从“我想买第二个”开始，讲清候选身份、价格重验、待确认、用户拒绝、数据库状态、断线回放和评测判分这条链。能说清每个事实由谁保存、谁有权改变、由哪种证据验证，就已经从“知道组件名称”走到了“理解系统怎样工作”。不需要背所有类名，也不要求立刻运行模型。

## 源码证据索引

下列是本次核对的代表性定位，行号会随后续改动变化，优先按符号搜索。

| 主题 | 核心位置 |
| --- | --- |
| 集中装配 | app/composition.py::build_container |
| 输入校验与流式接口 | app/presentation/ag_ui.py:30 parse_intent；:180 run_agent |
| 运行任务 | app/application/agent_runtime.py:56 start；:80 _produce |
| 本轮协调 | app/application/agents/orchestrator.py:193 handle_intent；:228 _handle_intent |
| 主 Agent 工具与恢复 | app/application/agents/main_agent.py:135 build；:232 get_or_create；:326 persist |
| 前端执行与重连 | frontend/src/lib/commerceClient.ts:469 executeRun；frontend/src/lib/recoveringFetch.ts:16 |
| 商品检索 | app/application/usecases/catalog_search.py:186 execute；:257 _execute_exact_ids |
| 知识来源与建库 | app/infrastructure/rag/category_knowledge.py:53 policy_fact_status；:175 build_category_knowledge_base |
| 订单准备与用户决议 | app/application/usecases/confirmation_service.py:62 prepare_order；:129 resolve |
| 原子交易 | app/infrastructure/persistence/sql/trade_store.py:118 _transaction；:249 resolve_confirmation |
| 分层上下文 | app/infrastructure/context_governance.py:351；:517；:606 |
| 长期记忆 | app/infrastructure/semantic_memory.py:30 PreferenceDistiller；:66 SemanticPreferenceStore |
| 工具护栏 | app/infrastructure/harness_middleware.py:45；app/application/harness/loop_detector.py:56 |
| 检索评分 | app/application/retrieval_evaluation.py:68 evaluate_case |
| Agent Judge | scripts/eval_regression.py:125 call_judge |
| Harness | scripts/eval/harness/runner.py:103 run_profile；workflows.py:94 _run_workflow；metrics.py:53 summarize |
| 学习与导出 | app/application/learning.py:11；app/infrastructure/learning_store.py:264 prepare_training；:338 export |

已有模型运行、历史优化报告与图片不等于本次重新验证。本文不把历史指标转写为当前效果，也不把仓库能力直接归为某个人独立完成的成果。
