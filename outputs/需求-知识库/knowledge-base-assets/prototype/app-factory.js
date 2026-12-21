'use strict';
/* Application Factory: Agent App, Flow App, and AI Knowledge Dialogue with Multi-KB Joint Retrieval. */
const AF74_PAGES=['agent-app','flow-app','ai-chat'];
const AF74_STORAGE_KEY='tianshu-app-factory-pages-v3';
const AF74_RERANK_MODELS=['qwen3.7-text-rerank','qwen3-rerank','bge-reranker-v2-m3'];
const AF74_CAPABILITIES=[['base','基础检索'],['wiki','Wiki检索'],['graph','GraphRAG检索']];

function af74DefaultJoint(){
 return {kbRouting:false,dispatchMode:'smart',capabilities:['base','wiki','graph'],multiRerank:true,rerankModel:'qwen3.7-text-rerank',threshold:0.2,topK:8};
}
function af74NormalizeJoint(raw={}){
 const j={...af74DefaultJoint(),...(raw||{})};
 if(j.dispatchMode==='parallel')j.dispatchMode='fixed';
 if(!['smart','fixed'].includes(j.dispatchMode))j.dispatchMode='smart';
 const valid=new Set(AF74_CAPABILITIES.map(([k])=>k));
 const mapped=Array.isArray(j.capabilities)?j.capabilities.map(k=>(k==='graphLocal'||k==='graphGlobal')?'graph':k):[];
 const list=[...new Set(mapped.filter(k=>valid.has(k)))];
 j.capabilities=list.length?list:AF74_CAPABILITIES.map(([k])=>k);
 return j;
}
function af74LiveKbs(enabledOnly=false){
 return (S.kbs||[]).filter(k=>!enabledOnly||k.serviceStatus!=='disabled');
}
function af74DefaultState(){
 const kbs=af74LiveKbs(true);
 const firstId=kbs.find(k=>k.id==='kb-main')?.id||kbs[0]?.id||'kb-main';
 const secondId=kbs.find(k=>k.id==='kb-sandbox')?.id||kbs.find(k=>k.id!==firstId)?.id;
 const links=[{id:firstId,mode:'search',priority:1,enabled:true}];
 if(secondId&&secondId!==firstId)links.push({id:secondId,mode:'search',priority:2,enabled:true});
 const flowKbs=secondId&&secondId!==firstId?[firstId,secondId]:[firstId];
 return {
  agent:{name:'企业知识与法务助手',enabled:true,published:false,section:'知识库',links,joint:af74DefaultJoint()},
  flow:{name:'企业知识问答编排',nodeName:'知识检索',queryVar:'{{start.query}}',show:true,enabled:true,kbs:flowKbs,joint:af74DefaultJoint(),removed:false,published:false},
  agentHistory:[],
  flowHistory:[]
 };
}
let AF74_STATE=af74DefaultState();
try{
 const stored=JSON.parse(localStorage.getItem(AF74_STORAGE_KEY)||'null');
 if(stored?.agent&&stored?.flow){
  AF74_STATE={...AF74_STATE,...stored};
  AF74_STATE.agent.joint=af74NormalizeJoint(AF74_STATE.agent.joint);
  AF74_STATE.flow.joint=af74NormalizeJoint(AF74_STATE.flow.joint);
  AF74_STATE.agentHistory ||= [];
  AF74_STATE.flowHistory ||= [];
 }
}catch{}

const AF74_UI={collapsed:false,details:true,zoom:100,undo:[],redo:[],modal:null,pick:[],draft:null,chatMessages:[],chatInput:'',flowTestQuery:'合同验收与付款审核有哪些要求？',flowTestResult:null};

function af74Sources(enabledOnly=false){
 return af74LiveKbs(enabledOnly).map(k=>({id:k.id,name:k.name,enabled:k.serviceStatus!=='disabled'}));
}
function af74FindKb(id){return (S.kbs||[]).find(k=>k.id===id)||null;}
function af74Name(id){return af74FindKb(id)?.name||id;}
function af74Reconcile(){
 const valid=new Set((S.kbs||[]).map(k=>k.id));
 AF74_STATE.agent.links=(AF74_STATE.agent.links||[]).filter(l=>valid.has(l.id));
 if(!AF74_STATE.agent.links.length&&S.kbs.length){
  const first=af74LiveKbs(true)[0]||S.kbs[0];
  if(first)AF74_STATE.agent.links.push({id:first.id,mode:'search',priority:1,enabled:true});
 }
 AF74_STATE.agent.joint=af74NormalizeJoint(AF74_STATE.agent.joint);
 AF74_STATE.flow.kbs=(AF74_STATE.flow.kbs||[]).filter(id=>valid.has(id));
 if(!AF74_STATE.flow.kbs.length&&!AF74_STATE.flow.removed&&S.kbs.length){
  const first=af74LiveKbs(true)[0]||S.kbs[0];
  if(first)AF74_STATE.flow.kbs=[first.id];
 }
 AF74_STATE.flow.joint=af74NormalizeJoint(AF74_STATE.flow.joint);
}
function af74Snapshot(){AF74_UI.undo.push(JSON.stringify(AF74_STATE.flow));AF74_UI.undo=AF74_UI.undo.slice(-30);AF74_UI.redo=[];}
function af74Save(record=false){
 af74Reconcile();
 if(record){
  if(UI.page==='agent-app'){
   AF74_STATE.agentHistory.unshift({at:stamp(),name:AF74_STATE.agent.name,links:JSON.parse(JSON.stringify(AF74_STATE.agent.links)),joint:JSON.parse(JSON.stringify(AF74_STATE.agent.joint))});
   AF74_STATE.agentHistory=AF74_STATE.agentHistory.slice(0,15);
  }else if(UI.page==='flow-app'){
   AF74_STATE.flowHistory.unshift({at:stamp(),node:JSON.parse(JSON.stringify(AF74_STATE.flow))});
   AF74_STATE.flowHistory=AF74_STATE.flowHistory.slice(0,15);
  }
 }
 try{localStorage.setItem(AF74_STORAGE_KEY,JSON.stringify(AF74_STATE));toast('配置已保存。','success');return true;}
 catch{toast('保存失败，请重试。','error');return false;}
}
function af74Icon(name,fallback){return ICONS[name]?ic(name):'<span aria-hidden="true">'+fallback+'</span>';}
function af74Switch(key,value,attrs=''){return '<label class="af-switch"><input type="checkbox" class="toggle" role="switch" aria-label="'+E(key)+'"'+(value?' checked':'')+' '+attrs+'></label>';}

function af74RouteEntries(question,entries,joint){
 const active=entries.filter(e=>e.enabled!==false&&af74FindKb(e.id)?.serviceStatus!=='disabled');
 if(active.length<2||!joint?.kbRouting)return {selected:active,routed:false};
 const q=String(question||'').toLowerCase();
 const picked=active.filter(e=>{
  const k=af74FindKb(e.id);if(!k)return false;
  const meta=(k.name+' '+(k.description||'')+' '+(k.domain||'')).toLowerCase();
  const terms=q.split(/[\s，。！？、,./]+/).filter(x=>x.length>=2);
  return terms.some(t=>meta.includes(t))||[...q.replace(/[\s，。！？、,./]+/g,'')].filter(ch=>meta.includes(ch)).length>=2;
 });
 return {selected:picked.length?picked:active,routed:true};
}

function af74QueryKbs(question,kbEntries,joint=af74DefaultJoint(),options={}){
 const savedKb=S.currentKb;
 const activeEntries=kbEntries.filter(e=>e.enabled!==false&&af74FindKb(e.id)?.serviceStatus!=='disabled');
 const isMulti=activeEntries.length>=2;
 const {selected,routed}=af74RouteEntries(question,activeEntries,{...joint,kbRouting:false});
 const sorted=[...selected].sort((a,b)=>(a.priority||1)-(b.priority||1));
 const nj=af74NormalizeJoint(joint);
 const dispatch=nj.dispatchMode;
 const caps=new Set(nj.capabilities);
 const wantLocal=/关系|主体|谁负责|关联|涉及哪些/.test(question);
 const wantGlobal=/全部|共性|整体|总体|汇总分析|风险有哪些/.test(question);
 const rawHits=[],files=[],seenFiles=new Set(),seenContent=new Set();
 try{
  for(const entry of sorted){
   const k=af74FindKb(entry.id);if(!k)continue;
   S.currentKb=k.id;
   if(typeof retrievalPreviewV13==='function'){
    const baseCfg=kbConfig(k.id);
    const useGraph=dispatch==='smart'?(baseCfg.graph&&(wantLocal||wantGlobal)):(baseCfg.graph&&caps.has('graph'));
    const effCfg=cfg13Normalize({
     ...baseCfg,
     documentRecall:dispatch==='smart'?baseCfg.documentRecall:(baseCfg.documentRecall&&caps.has('base')),
     wiki:dispatch==='smart'?baseCfg.wiki:(baseCfg.wiki&&caps.has('wiki')),
     graph:useGraph,
     global:useGraph
    });
    const res=retrievalPreviewV13(question,{config:effCfg});
    for(const h of (res?.hits||[])){
     const d=h.docId?S.docs.find(x=>x.id===h.docId):null;
     const score=Math.min(0.99,Math.max(0.35,Number(h.score)||0.76));
     const cType=h.kind==='community_summary'||['local','global'].includes(h.channel)?'Graph Context':h.pageId?'Wiki Page':'Chunk';
     rawHits.push({kbId:k.id,kbName:k.name,contentType:cType,docId:h.docId||'',pageId:h.pageId||'',docName:h.name||d?.name||'知识片段',title:h.pageId?'Wiki：'+(h.name||'页面'):(h.name||'文档切片'),content:String(h.sourceText||h.text||'').trim(),score,metadata:d?{document_name:d.name,uploader:d.metadataValuesV17?.uploader||'孔祥钰',source:d.source||'本地上传',file_format:typeof metadataFormatV17==='function'?metadataFormatV17(d.name):'TXT',version:d.version||1}:{document_name:h.name||'Wiki',source:'Wiki 页面',version:1}});
     const fid=h.docId||h.pageId||h.name;
     if(fid&&!seenFiles.has(fid)){seenFiles.add(fid);files.push({id:fid,name:h.name||d?.name||'来源',kb:k.name,format:h.pageId?'Wiki':'文档'});}
    }
   }
  }
 }finally{
  S.currentKb=savedKb;
 }
 // Deduplicate merged candidates
 const deduped=[];
 for(const h of rawHits){
  const key=h.kbId+'|'+(h.docId||h.pageId||h.title)+'|'+h.content.slice(0,80);
  if(!seenContent.has(key)){seenContent.add(key);deduped.push(h);}
 }
 // Multi-KB unified rerank & final cutoff
 const useMultiRerank=isMulti&&!!joint?.multiRerank;
 if(useMultiRerank&&typeof cfg13Score==='function'&&typeof cfg13Query==='function'){
  const qObj=cfg13Query(question,cfg13Normalize());
  for(const h of deduped){
   const s=cfg13Score(h.content,qObj);
   h.score=Math.min(0.99,Math.max(0.25,Math.round((h.score*0.6+s.semanticScore*0.25+s.keywordScore*0.15)*100)/100));
  }
 }
 deduped.sort((a,b)=>b.score-a.score);
 const threshold=isMulti?(Number(joint?.threshold)||0.2):0;
 const topK=isMulti?(Number(joint?.topK)||8):8;
 const hits=[];
 let used=0;
 for(const h of deduped){
  if(h.score<threshold)continue;
  if(hits.length>=topK)break;
  used+=h.content.length;
  hits.push(h);
 }
 return {hits,files,meta:{isMulti,routed,routedKbs:sorted.map(e=>af74Name(e.id)),dispatchMode:dispatch,multiRerank:useMultiRerank,mergedCount:deduped.length,usedChars:used}};
}

function af74RunAgentChat(forcedQ=''){
 const q=(forcedQ||AF74_UI.chatInput||$('af74DebugInput')?.value||'').trim();
 if(!q)return;
 af74Reconcile();
 const enabledLinks=AF74_STATE.agent.links.filter(l=>l.enabled&&af74FindKb(l.id)?.serviceStatus!=='disabled');
 const msg={id:uid('afmsg'),question:q,at:stamp(),answer:'',hits:[],abstained:false};
 if(!enabledLinks.length){
  msg.abstained=true;
  msg.answer='当前未启用任何可用知识库，请先启用知识库后重试。';
 }else{
  const {hits}=af74QueryKbs(q,enabledLinks,AF74_STATE.agent.joint);
  msg.hits=hits;
  if(!hits.length){
   msg.abstained=true;
   msg.answer='在关联知识库中未检索到充分依据，暂不编造回答。';
  }else{
   const summary=hits.slice(0,3).map((h,i)=>h.sql?(i+1)+'. 【'+h.kbName+'】'+h.content:(i+1)+'. 【'+h.kbName+' · '+h.docName+'】'+h.content.slice(0,120)+(h.content.length>120?'…':'')).join('\n');
   msg.answer='基于已召回的 '+hits.length+' 条有效证据整理答复如下：\n'+summary;
  }
 }
 AF74_UI.chatMessages.push(msg);
 AF74_UI.chatInput='';
 render();
 const stream=document.querySelector('.af-debug-stream');
 if(stream)stream.scrollTop=stream.scrollHeight;
}

function af74JointHtml(rawJoint,activeCount,scope,inModal=false){
 const joint=af74NormalizeJoint(rawJoint);
 const multi=activeCount>=2;
 const dis=!multi?' disabled':'';
 const isFixed=joint.dispatchMode==='fixed';
 const caps=new Set(joint.capabilities);
 return '<div class="af-joint-card'+(inModal?' is-modal':'')+'">'
  +'<div class="af-panel-title" style="margin-bottom:10px"><h2>多库联合检索</h2><span class="af-chip '+(multi?'green':'')+'">'+(multi?'多库生效 · '+activeCount+' 个库':'单库沿用本库策略')+'</span></div>'
  +'<div class="af-joint-grid">'
   +'<div class="af-joint-item af-joint-wide"><label>检索调度方式</label><select data-af74-joint="'+scope+':dispatchMode"><option value="smart"'+(isFixed?'':' selected')+'>智能检索</option><option value="fixed"'+(isFixed?' selected':'')+'>固定检索</option></select></div>'
   +(isFixed?'<div class="af-joint-item af-joint-wide af-cap-block"><div class="af-cap-row"><label>检索方式</label><div class="af-cap-list">'+AF74_CAPABILITIES.map(([key,label])=>'<label class="af-cap-opt"><input type="checkbox" data-af74-cap="'+scope+':'+key+'"'+(caps.has(key)?' checked':'')+'><span>'+E(label)+'</span></label>').join('')+'</div></div><small class="af-cap-hint">固定执行所选的可用检索方式，多种方式并行执行。</small></div>':'')
   +'<div class="af-joint-item"><label>多库统一重排</label>'+af74Switch('多库统一重排',!!joint.multiRerank,'data-af74-joint="'+scope+':multiRerank"'+dis)+'</div>'
   +'<div class="af-joint-item"><label>统一重排模型</label><select data-af74-joint="'+scope+':rerankModel"'+((!multi||!joint.multiRerank)?' disabled':'')+'>'+AF74_RERANK_MODELS.map(m=>'<option value="'+m+'"'+(joint.rerankModel===m?' selected':'')+'>'+m+'</option>').join('')+'</select></div>'
   +'<div class="af-joint-item"><label>最终相关性阈值</label><input type="number" min="0.01" max="1" step="0.01" data-af74-joint="'+scope+':threshold" value="'+E(joint.threshold)+'"'+dis+'></div>'
   +'<div class="af-joint-item"><label>最终 TopK</label><input type="number" min="1" max="20" step="1" data-af74-joint="'+scope+':topK" value="'+E(joint.topK)+'"'+dis+'></div>'
  +'</div></div>';
}

function af74AgentJointBar(rawJoint,activeCount){
 const joint=af74NormalizeJoint(rawJoint);
 const multi=activeCount>=2;
 const summary=(joint.dispatchMode==='fixed'?'固定检索':'智能检索')+' · '+(multi?(joint.multiRerank?'统一重排（'+joint.rerankModel+'）':'关闭统一重排')+' · 阈值 '+joint.threshold+' · TopK '+joint.topK:'单库沿用本库策略');
 return '<div class="af-joint-entry">'
  +'<div class="af-joint-entry-main">'
   +'<div class="af-joint-entry-title"><strong>多库联合检索</strong><span class="af-chip '+(multi?'green':'')+'">'+(multi?'多库生效 · '+activeCount+' 个库':'单库沿用本库策略')+'</span></div>'
   +'<div class="af-joint-entry-summary">'+E(summary)+'</div>'
  +'</div>'
  +'<button type="button" class="af-gear-btn" data-action="af74-agent-joint-open" title="多库联合检索设置" aria-label="多库联合检索设置">'+af74Icon('settings','⚙')+'</button>'
 +'</div>';
}

function af74RenderAgentJointDialog(){
 const d=AF74_UI.agentJointDraft;if(!d)return;
 const activeCount=AF74_STATE.agent.links.filter(l=>l.enabled&&af74FindKb(l.id)?.serviceStatus!=='disabled').length;
 openModal('多库联合检索设置','<div class="af-node-form">'+af74JointHtml(d,activeCount,'agentDraft',true)+'</div>',btn('取消','modal-close')+btn('保存','af74-agent-joint-save','','primary','check'),true);
 document.querySelector('#overlay .modal')?.classList.add('af-node-modal');
}

function af74InstallNav(){
 const host=$('nav');if(!host)return;
 let parent=host.querySelector('[data-action="af74-factory"]');
 if(!parent){
  parent=[...host.querySelectorAll('button.nav')].find(el=>el.textContent.includes('应用工厂'));
  if(!parent)return;
  parent.removeAttribute('aria-disabled');
  parent.dataset.action='af74-factory';
  parent.classList.add('af-nav-parent');
  const arrow=parent.querySelector('.arr');if(arrow)arrow.classList.add('af-factory-arrow');
  const group=document.createElement('div');group.className='af-submenu';group.id='af74Submenu';
  parent.after(group);
 }
 const menu=$('af74Submenu');
 menu.hidden=AF74_UI.collapsed;
 menu.innerHTML=[['agent-app','智能体应用'],['flow-app','流程应用'],['ai-chat','AI知识库对话']].map(([page,label])=>'<button type="button" class="nav '+(UI.page===page?'active':'')+'" data-action="af74-nav" data-id="'+page+'"><span>'+label+'</span></button>').join('');
 parent.classList.toggle('active',AF74_PAGES.includes(UI.page));
 const arrow=parent.querySelector('.arr');if(arrow)arrow.textContent=AF74_UI.collapsed?'›':'⌄';
 for(const button of host.querySelectorAll('[data-action="nav"][data-id="libraries"]'))button.classList.toggle('active',!AF74_PAGES.includes(UI.page));
}

function af74Open(page){
 if(!AF74_PAGES.includes(page))return;
 if(UI.page==='strategy'&&UI.configDirty){if(!confirm('配置尚未保存，离开后放弃这些修改？'))return;resetConfigDraftV14();}
 if(UI.page==='document'&&typeof kb21CanLeaveDocument==='function'&&!kb21CanLeaveDocument())return;
 af74Reconcile();
 closeModal();
 UI.page=page;
 AF74_UI.collapsed=false;
 try{history.replaceState(null,'','#'+page);}catch{location.hash=page;}
 render();
}

function af74Agent(){
 af74Reconcile();
 const a=AF74_STATE.agent,activeSec=a.section||'知识库';
 const activeCount=a.links.filter(l=>l.enabled&&af74FindKb(l.id)?.serviceStatus!=='disabled').length;
 const nav=[['模','基础与模型','#2587ff'],['指','角色与指令','#0298ae'],['知','知识库','#009d70'],['技','技能','#7c40ef'],['具','工具','#5850e7'],['变','应用变量','#f46a12'],['忆','记忆与安全','#e52a89'],['接','开放接入','#079c91']];
 const quickPrompts=['合同验收和付款审核有哪些要求？','安全白皮书对权限隔离有什么要求？','任务跟踪与版本管理规范'];
 const middle=activeSec==='知识库'
  ?'<div class="af-panel-title"><h2>关联知识库</h2><div class="af-title-tools"><button type="button" class="af-gear-btn" data-action="af74-agent-joint-open" title="多库联合检索设置" aria-label="多库联合检索设置">'+af74Icon('settings','⚙')+'</button>'+btn('添加知识库','af74-add-kb','','primary small','plus')+'</div></div>'
   +(a.links.length
    ?'<table class="af-kb-table"><thead><tr><th>知识库</th><th>访问模式</th><th>优先级</th><th>启用</th><th>操作</th></tr></thead><tbody>'+a.links.map(k=>{
     const real=af74FindKb(k.id),disabledKb=real?.serviceStatus==='disabled';
     return '<tr><td><span class="af-kb-name" title="'+E(af74Name(k.id))+'">'+E(af74Name(k.id))+(disabledKb?' <span class="status red">已停用</span>':'')+'</span></td><td>'+E(k.mode==='read'?'可读取':'可检索')+'</td><td>'+k.priority+'</td><td>'+af74Switch('启用 '+af74Name(k.id),k.enabled&&!disabledKb,'data-af74-link="'+E(k.id)+'"'+(disabledKb?' disabled':''))+'</td><td><div class="af-table-actions"><button class="af-link" data-action="af74-link-config" data-id="'+E(k.id)+'">配置</button><button class="af-link danger" data-action="af74-link-remove" data-id="'+E(k.id)+'">移除</button></div></td></tr>';
    }).join('')+'</tbody></table>'
    :'<div class="empty"><h3>暂未关联知识库</h3></div>')
  :'<div class="af-panel-title"><h2>'+E(activeSec)+'</h2>'+btn('返回知识库','af74-section','知识库','soft small')+'</div><div class="notice">「'+E(activeSec)+'」沿用平台默认配置。</div>';

 const streamHtml=AF74_UI.chatMessages.length
  ?AF74_UI.chatMessages.map((m,mi)=>'<div class="af-msg-group"><div class="af-msg-user">'+E(m.question)+'</div><div class="af-msg-ai'+(m.abstained?' is-abstain':'')+'"><div class="af-msg-text">'+E(m.answer).replace(/\n/g,'<br>')+'</div>'+(m.hits.length?'<details class="af-msg-refs"><summary>引用来源（'+m.hits.length+'）</summary><div class="af-ref-list">'+m.hits.map((h,hi)=>'<div class="af-ref-item"><button type="button" class="af-link" data-action="af74-ref-view" data-id="'+mi+':'+hi+'">'+E(h.docName)+'</button><span class="tiny muted">'+E(h.kbName)+'</span><span class="af-ref-score">'+Math.round(h.score*100)+'%</span></div>').join('')+'</div></details>':'')+'</div></div>').join('')
  :'<div class="af-welcome"><div class="af-bot">♧</div><h3>你好！我是 '+E(a.name)+'</h3><p>发送消息测试智能体与多库检索调用效果。</p></div><div class="af-prompts"><strong>♧ 快速测试引导：</strong>'+quickPrompts.map((q,i)=>'<button data-action="af74-prompt" data-id="'+i+'">'+E(q)+'</button>').join('')+'</div>';

 return '<div class="af-page"><header class="af-head"><div class="af-head-main"><button class="af-back" data-action="af74-back" title="返回知识库列表" aria-label="返回知识库">‹</button><div><div class="af-title-line"><h1>'+E(a.name)+'</h1><span class="af-chip">智能体应用</span><span class="af-chip green">'+(a.published?'已发布':'启用')+'</span></div><p class="af-subtitle">编码：ag-534405</p></div></div><div class="af-actions">'+btn('保存配置','af74-save')+btn(a.published?'已发布':'发布','af74-publish','','primary')+'</div></header><div class="af-agent-grid"><aside class="af-agent-nav"><h2>应用配置</h2>'+nav.map(([icon,label,color])=>'<button type="button" class="af-app-section '+(label===activeSec?'active':'')+'" data-action="af74-section" data-id="'+label+'"><span class="af-section-icon" style="--section-color:'+color+'">'+icon+'</span>'+label+'</button>').join('')+'</aside><section class="af-knowledge">'+middle+'</section><aside class="af-debug"><div class="af-debug-title"><div><strong>对话调试</strong></div>'+(AF74_UI.chatMessages.length?btn('清空','af74-chat-clear','','text small'):'')+'</div><div class="af-debug-stream">'+streamHtml+'</div><div class="af-debug-input"><textarea id="af74DebugInput" placeholder="输入消息（Enter发送，Shift+Enter换行）…">'+E(AF74_UI.chatInput)+'</textarea><div class="af-debug-bottom"><span class="tiny muted">已启用 '+activeCount+' 个库</span><button type="button" class="btn primary small" data-action="af74-chat-send" aria-label="发送">发送</button></div></div></aside></div></div>';
}

function af74Details(){
 const f=AF74_STATE.flow,j=af74NormalizeJoint(f.joint),multi=f.kbs.length>=2;
 if(f.removed)return '<div class="af-empty-details"><p>请选择节点</p>'+btn('＋ 添加知识检索节点','af74-node-restore','','primary small')+'</div>';
 const capLabels=AF74_CAPABILITIES.filter(([k])=>j.capabilities.includes(k)).map(([,l])=>l).join('、');
 const outputs=[['分段内容','content','string'],['来源标题','title','string'],['来源文档','docName','string'],['相关度分数','score','number'],['内置元数据','metadata','object']];
 return '<div class="af-details-head"><strong><span style="color:#079d91;font-size:21px">▣</span><span>'+E(f.nodeName)+'<small>知识检索</small></span></strong><div><button class="af-link" data-action="af74-node-config" aria-label="编辑知识检索">'+af74Icon('edit','↗')+'</button><button class="af-link" data-action="af74-details-hide" aria-label="关闭节点详情">×</button></div></div><div class="af-details-scroll"><section class="af-details-section"><h3>基础信息</h3><div class="af-info-row"><span>节点名称</span><div>'+E(f.nodeName)+'</div></div><div class="af-info-row"><span>查询变量</span><div><code>'+E(f.queryVar||'{{start.query}}')+'</code></div></div><div class="af-info-row"><span>节点状态</span><div><span class="af-state">'+(f.enabled?'已启用':'已停用')+'</span></div></div></section><section class="af-details-section"><h3>关联知识库 <span style="color:#f15d63">*</span></h3><div class="af-info-row"><span>知识库</span><div class="af-selected">'+(f.kbs.length?f.kbs.map(id=>'<span>'+E(af74Name(id))+'</span>').join(''):'<span class="muted">未选择</span>')+'</div></div></section><section class="af-details-section"><h3>多库联合检索</h3><div class="af-info-row"><span>检索调度方式</span><div>'+(j.dispatchMode==='fixed'?'固定检索':'智能检索')+'</div></div>'+(j.dispatchMode==='fixed'?'<div class="af-info-row"><span>检索方式</span><div>'+E(capLabels)+'</div></div>':'')+'<div class="af-info-row"><span>多库重排</span><div>'+(multi?(j.multiRerank?E(j.rerankModel):'关闭'):'沿用单库')+'</div></div><div class="af-info-row"><span>最终输出</span><div>'+(multi?'阈值 '+j.threshold+' · TopK '+j.topK:'沿用单库')+'</div></div></section><section class="af-details-section"><h3>输出变量</h3><div class="af-output"><strong>📥 召回的分段</strong><code>result</code><small>Array&lt;Object&gt;</small></div><div class="af-output-properties">result 对象属性</div>'+outputs.map(([label,key,type])=>'<div class="af-output"><span>'+label+'</span><code>'+key+'</code><small>'+type+'</small></div>').join('')+'<div class="af-output"><strong>召回的文件</strong><code>files</code><small>Array&lt;Object&gt;</small></div></section></div>';
}

function af74Flow(){
 af74Reconcile();
 const f=AF74_STATE.flow;
 const toolbar=[['trash','删除节点','af74-node-delete'],['settings','编辑节点','af74-node-config'],['eye',f.enabled?'停用节点':'启用节点','af74-node-toggle'],['play','测试节点','af74-test']];
 const categories=[['AI 能力',[['✧','大模型'],['✦','智能体'],['▣','知识检索'],['◇','意图分类']]],['工具与集成',[['♧','工具调用'],['♧','消息通知'],['▣','系统登录'],['↗','HTTP 请求']]],['逻辑与数据',[['⊙','开始'],['⊙','结束'],['⑂','条件分支'],['▧','变量处理'],['♧','迭代'],['↻','循环'],['◷','定时循环']]]];
 return '<div class="af-page '+(!AF74_UI.details?'af-flow-hidden-panel':'')+'"><header class="af-flow-toolbar"><div class="af-flow-title"><button data-action="af74-back" title="返回知识库列表" aria-label="返回知识库">‹</button>'+E(f.name)+'<small>知识检索</small></div><div class="af-actions">'+btn('导入','af74-import','','small','upload')+btn('导出JSON','af74-export-json','','small','down')+btn('导出YAML','af74-export-yaml','','small','down')+'<button class="btn small" data-action="af74-undo"'+(!AF74_UI.undo.length?' disabled':'')+'>↶ 撤回</button><button class="btn small" data-action="af74-redo"'+(!AF74_UI.redo.length?' disabled':'')+'>↷ 恢复</button>'+btn('◷ 版本历史','af74-history','','small')+btn('保存','af74-save','','primary small','check')+btn('测试','af74-test','','af-primary-test small','play')+btn(f.published?'已发布':'发布','af74-publish','','af-primary-publish small','send')+'</div></header><div class="af-flow-editor"><aside class="af-node-library"><h2>节点库</h2>'+categories.map(([label,nodes])=>'<div class="af-node-category">'+label+'</div>'+nodes.map(([icon,name])=>'<button type="button" class="af-library-node '+(name==='知识检索'?'knowledge':'')+'" data-action="'+(name==='知识检索'?'af74-node-restore':'af74-node-hint')+'" data-id="'+name+'"><span>'+icon+'</span>'+name+'</button>').join('')).join('')+'</aside><section class="af-flow-canvas"><button class="af-ai-arrange" data-action="af74-layout"><span>✦</span> 重置视图</button>'+(!AF74_UI.details?'<button class="af-detail-reopen" data-action="af74-details-show">节点详情　‹</button>':'')+'<div class="af-flow-board" style="scale:'+AF74_UI.zoom/100+'">'+(!f.removed?'<svg class="af-flow-lines" viewBox="0 0 1000 600" preserveAspectRatio="none"><defs><marker id="af74-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0 0L7 4L0 8Z" fill="#438bff"/></marker></defs><path d="M180 360H290V234H425" fill="none" stroke="#438bff" stroke-width="3" stroke-dasharray="7 7" marker-end="url(#af74-arrow)"/><path d="M575 234H710V360H820" fill="none" stroke="#438bff" stroke-width="3" stroke-dasharray="7 7" marker-end="url(#af74-arrow)"/></svg>':'<div class="af-removed-tip">知识检索节点已移除<br>'+btn('＋ 恢复知识检索节点','af74-node-restore','','primary small')+'</div>')+'<div class="af-flow-node start"><span class="af-node-icon">⊙</span>开始</div>'+(!f.removed?'<div class="af-node-tools" aria-label="知识检索节点操作">'+toolbar.map(([icon,label,action])=>'<button data-action="'+action+'" title="'+label+'" aria-label="'+label+'">'+af74Icon(icon,icon==='eye'?'◉':'▷')+'</button>').join('')+'</div><button class="af-flow-node retrieval '+(!f.enabled?'disabled':'')+'" data-action="af74-node-select"><span class="af-node-icon">▣</span>'+E(f.nodeName)+'</button>':'')+'<div class="af-flow-node end"><span class="af-node-icon">⊙</span>结束</div></div><div class="af-canvas-controls"><button data-action="af74-zoom-out" aria-label="缩小">−</button><span>'+AF74_UI.zoom+'%</span><button data-action="af74-zoom-in" aria-label="放大">＋</button><button data-action="af74-layout" aria-label="适应画布">⊡</button></div></section><aside class="af-flow-details">'+af74Details()+'</aside></div><input id="af74ImportFile" type="file" accept=".json" hidden></div>';
}

function af74NodeDialog(){AF74_UI.draft=JSON.parse(JSON.stringify(AF74_STATE.flow));AF74_UI.draft.joint={...af74DefaultJoint(),...(AF74_UI.draft.joint||{})};AF74_UI.modal='node';af74RenderNodeDialog();}
function af74CaptureNode(){
 const d=AF74_UI.draft;if(!d||!$('af74NodeName'))return;
 d.nodeName=$('af74NodeName').value;
 d.queryVar=$('af74QueryVar')?.value||'{{start.query}}';
 d.show=!!$('af74Show')?.checked;
 d.enabled=!!$('af74Enabled')?.checked;
}
function af74MultiSummary(){
 const ids=AF74_UI.draft?.kbs||[];
 return (ids.length?'<span class="af-multi-pill">'+E(af74Name(ids[0]))+'<button type="button" data-action="af74-kb-remove" data-id="'+E(ids[0])+'" aria-label="移除 '+E(af74Name(ids[0]))+'">×</button></span>'+(ids.length>1?'<span class="af-multi-pill">＋'+(ids.length-1)+'</span>':''):'<span style="color:#9baabe">请选择</span>');
}
function af74RenderNodeDialog(){
 const d=AF74_UI.draft;if(!d)return;
 const sources=af74Sources(true);
 const body='<div class="af-node-form"><h3>基础信息</h3><div class="af-form-row"><label for="af74NodeName">节点名称</label><input id="af74NodeName" maxlength="50" value="'+E(d.nodeName)+'"></div><div class="af-form-row"><label for="af74QueryVar">上游查询变量</label><select id="af74QueryVar">'+['{{start.query}}','{{start.user_question}}','{{intent.rewritten_query}}'].map(v=>'<option value="'+v+'"'+(d.queryVar===v?' selected':'')+'>'+v+'</option>').join('')+'</select></div><div class="af-form-row"><label for="af74Show">在前台展示该节点</label>'+af74Switch('在前台展示该节点',d.show,'id="af74Show"')+'</div><div class="af-form-row"><label for="af74Enabled">启用该节点</label>'+af74Switch('启用该节点',d.enabled,'id="af74Enabled"')+'</div><div class="af-form-divider"></div><h3>关联知识库 <span style="color:#ee5366">*</span></h3><div class="af-form-row"><label>知识库</label><div><details class="af-multiselect"><summary id="af74MultiSummary">'+af74MultiSummary()+'</summary><div class="af-options">'+(sources.length?sources.map(k=>'<label><input type="checkbox" data-af74-node-kb="'+E(k.id)+'"'+(d.kbs.includes(k.id)?' checked':'')+'>'+E(k.name)+'</label>').join(''):'<div class="tiny muted" style="padding:8px">暂无已启用知识库</div>')+'</div></details></div></div><div class="af-form-divider"></div>'+af74JointHtml(d.joint,d.kbs.length,'flowDraft',true)+'<div class="af-form-error" id="af74NodeError"></div></div>';
 openModal('编辑节点 · 知识检索',body,btn('取消','modal-close')+btn('保存','af74-node-save','','primary','check'),true);
 document.querySelector('#overlay .modal')?.classList.add('af-node-modal');
}
function af74SaveNode(){
 af74CaptureNode();
 const d=AF74_UI.draft;if(!d)return false;
 const validIds=new Set(af74Sources(true).map(k=>k.id));
 if(!d.nodeName.trim()||d.nodeName.trim().length>50){$('af74NodeError').textContent='请填写50字以内的节点名称。';return false;}
 if(!d.kbs.length||d.kbs.some(id=>!validIds.has(id))){$('af74NodeError').textContent='请选择至少一个已启用知识库。';return false;}
 af74Snapshot();
 AF74_STATE.flow={...d,nodeName:d.nodeName.trim(),removed:false};
 AF74_UI.draft=null;
 closeModal();render();return true;
}
function af74AddDialog(){
 AF74_UI.pick=[];
 const candidates=af74Sources(true).filter(k=>!AF74_STATE.agent.links.some(link=>link.id===k.id));
 const body=candidates.length
  ?'<div class="af-picker-list">'+candidates.map(k=>'<label><input type="checkbox" data-af74-add-kb="'+E(k.id)+'"><span>'+E(k.name)+'</span></label>').join('')+'</div>'
  :'<div class="empty"><h3>没有可添加的知识库</h3></div>';
 openModal('添加知识库',body,btn('取消','modal-close')+(candidates.length?btn('添加','af74-add-save','','primary'):''),true);
}
function af74LinkDialog(id){
 const link=AF74_STATE.agent.links.find(k=>k.id===id);if(!link)return;
 AF74_UI.linkId=id;
 openModal('知识库配置','<div class="af-node-form"><div class="af-form-row"><label>知识库</label><input readonly value="'+E(af74Name(link.id))+'"></div><div class="af-form-row"><label>访问模式</label><select id="af74LinkMode"><option value="search"'+(link.mode==='search'?' selected':'')+'>可检索</option><option value="read"'+(link.mode==='read'?' selected':'')+'>可读取</option></select></div><div class="af-form-row"><label>优先级</label><input type="number" min="1" max="99" id="af74LinkPriority" value="'+link.priority+'"></div><div class="af-form-error" id="af74LinkError"></div></div>',btn('取消','modal-close')+btn('保存','af74-link-save','','primary'),true);
}
function af74OpenFlowTest(){
 const f=AF74_STATE.flow;
 if(f.removed||!f.enabled){toast('请先启用知识检索节点再测试。','error');return;}
 const res=AF74_UI.flowTestResult;
 const body='<div class="af-node-form"><div class="af-form-row"><label>知识检索节点</label><div><strong>'+E(f.nodeName)+'</strong> · <code>'+E(f.queryVar||'{{start.query}}')+'</code></div></div><div class="af-form-row"><label>关联知识库</label><div class="af-selected">'+f.kbs.map(k=>'<span>'+E(af74Name(k))+'</span>').join('')+'</div></div><div class="af-form-row"><label for="af74FlowTestInput">测试查询</label><div style="display:flex;gap:8px"><input id="af74FlowTestInput" value="'+E(AF74_UI.flowTestQuery)+'" placeholder="输入测试查询">'+btn('运行测试','af74-flow-test-run','','primary small','play')+'</div></div>'+(res?'<div class="af-form-divider"></div><div><strong>输出预览（result: '+res.hits.length+' · files: '+res.files.length+'）</strong><pre style="margin-top:8px;max-height:260px;overflow:auto;background:#f5f8fc;padding:10px;border-radius:6px;border:1px solid #e2eaf4;font-size:11px">'+E(JSON.stringify({kbs:res.meta.routedKbs,dispatchMode:res.meta.dispatchMode,multiRerank:res.meta.multiRerank,result:res.hits.map(h=>({content:h.content.slice(0,120),contentType:h.contentType,title:h.title,docName:h.docName,score:Math.round(h.score*100)/100,metadata:h.metadata})),files:res.files},null,2))+'</pre></div>':'')+'</div>';
 openModal('流程节点测试 · 知识检索',body,btn('关闭','modal-close'),true);
 document.querySelector('#overlay .modal')?.classList.add('af-node-modal');
}

const AF74_RENDER=render;
render=function(...args){
 if(!AF74_PAGES.includes(UI.page)){
  if(document.body.classList.contains('af-factory-page')){
   const crumb=document.querySelector('.kb38-breadcrumb');
   if(crumb)crumb.innerHTML='基础能力 <span>/</span><button class="breadcrumb-link" data-action="nav" data-id="libraries">知识库</button><span id="crumbSeparator">/</span><strong id="crumb"></strong>';
  }
  document.body.classList.remove('af-factory-page');
  $('workspace')?.classList.remove('factory-workspace');
  const result=AF74_RENDER(...args);
  af74InstallNav();
  return result;
 }
 if(UI.page==='ai-chat'){
  document.body.classList.remove('af-factory-page');
  $('workspace')?.classList.remove('factory-workspace');
  const result=AF74_RENDER(...args);
  const crumb=document.querySelector('.kb38-breadcrumb');
  if(crumb)crumb.innerHTML='智能工厂 <span>/</span> 应用工厂 <span id="crumbSeparator">/</span><strong id="crumb">AI知识库对话</strong>';
  af74InstallNav();
  return result;
 }
 document.body.classList.add('af-factory-page');
 document.body.dataset.page=UI.page;
 const workspace=$('workspace');
 workspace.classList.remove('is-library-list','is-document-page');
 workspace.classList.add('factory-workspace');
 $('view').innerHTML=UI.page==='agent-app'?af74Agent():af74Flow();
 const crumb=document.querySelector('.kb38-breadcrumb');
 if(crumb)crumb.innerHTML='智能工厂 <span>/</span> 应用工厂 <span id="crumbSeparator">/</span><strong id="crumb">'+(UI.page==='agent-app'?'智能体应用':'流程应用')+'</strong>';
 af74InstallNav();
};

const AF74_NAV=nav;
nav=function(page,...args){
 if(AF74_PAGES.includes(page))return af74Open(page);
 if(AF74_PAGES.includes(UI.page)){
  const crumb=document.querySelector('.kb38-breadcrumb');
  if(crumb)crumb.innerHTML='基础能力 <span>/</span><button class="breadcrumb-link" data-action="nav" data-id="libraries">知识库</button><span id="crumbSeparator">/</span><strong id="crumb"></strong>';
 }
 return AF74_NAV(page,...args);
};

window.addEventListener('click',event=>{
 const t=event.target.closest?.('[data-action]'),a=t?.dataset.action;
 if(!a?.startsWith('af74-'))return;
 event.preventDefault();event.stopImmediatePropagation();
 const id=t.dataset.id,f=AF74_STATE.flow;
 if(a==='af74-nav')af74Open(id);
 else if(a==='af74-factory'){AF74_UI.collapsed=!AF74_UI.collapsed;af74InstallNav();}
 else if(a==='af74-back')nav('libraries');
 else if(a==='af74-section'){AF74_STATE.agent.section=id||'知识库';render();}
 else if(a==='af74-save')af74Save(true);
 else if(a==='af74-publish'){
  if(AF74_PAGES.includes(UI.page)){
   if(UI.page==='flow-app'&&(f.removed||!f.kbs.length)){toast('请先配置知识检索节点。','error');return;}
   if(UI.page==='agent-app')AF74_STATE.agent.published=true;else f.published=true;
   af74Save(true);render();
  }
 }
 else if(a==='af74-add-kb')af74AddDialog();
 else if(a==='af74-agent-joint-open'){AF74_UI.agentJointDraft=JSON.parse(JSON.stringify(af74NormalizeJoint(AF74_STATE.agent.joint)));af74RenderAgentJointDialog();}
 else if(a==='af74-agent-joint-save'){
  if(AF74_UI.agentJointDraft){AF74_STATE.agent.joint=af74NormalizeJoint(AF74_UI.agentJointDraft);AF74_UI.agentJointDraft=null;}
  closeModal();af74Save(false);render();
 }
 else if(a==='af74-add-save'){
  for(const kbid of AF74_UI.pick){
   if(!AF74_STATE.agent.links.some(k=>k.id===kbid))AF74_STATE.agent.links.push({id:kbid,mode:'search',priority:AF74_STATE.agent.links.length+1,enabled:true});
  }
  closeModal();render();
 }
 else if(a==='af74-link-config')af74LinkDialog(id);
 else if(a==='af74-link-save'){
  const link=AF74_STATE.agent.links.find(k=>k.id===AF74_UI.linkId),priority=Number($('af74LinkPriority').value);
  if(!Number.isInteger(priority)||priority<1||priority>99){$('af74LinkError').textContent='优先级请输入1～99的整数。';return;}
  if(link){link.mode=$('af74LinkMode').value;link.priority=priority;}
  closeModal();render();
 }
 else if(a==='af74-link-remove'){
  if(!confirm('确定从当前智能体移除「'+af74Name(id)+'」？'))return;
  AF74_STATE.agent.links=AF74_STATE.agent.links.filter(k=>k.id!==id);render();
 }
 else if(a==='af74-chat-send')af74RunAgentChat();
 else if(a==='af74-chat-clear'){AF74_UI.chatMessages=[];render();}
 else if(a==='af74-prompt'){
  const prompts=['合同验收和付款审核有哪些要求？','安全白皮书对权限隔离有什么要求？','任务跟踪与版本管理规范'];
  af74RunAgentChat(prompts[Number(id)]||'');
 }
 else if(a==='af74-ref-view'){
  const [mi,hi]=String(id||'').split(':').map(Number);
  const hit=AF74_UI.chatMessages[mi]?.hits?.[hi];
  if(hit)openModal('引用来源 · '+E(hit.docName),'<div class="af-node-form"><div class="af-form-row"><label>所属知识库</label><div>'+E(hit.kbName)+'</div></div><div class="af-form-row"><label>类型 / 分数</label><div>'+E(hit.contentType||'Chunk')+' · <span class="status green">'+Math.round(hit.score*100)+'%</span></div></div>'+(hit.imageSrc?'<div style="text-align:center"><img src="'+E(hit.imageSrc)+'" alt="'+E(hit.docName)+'" style="max-width:100%;max-height:220px;border-radius:6px"></div>':'')+(hit.sql?'<div><strong>SQL</strong><pre style="background:#f5f8fc;padding:8px;border-radius:6px;font-size:12px">'+E(hit.sql)+'</pre></div>':'')+'<div><strong>证据内容</strong><p style="margin:6px 0 0;line-height:1.7;white-space:pre-wrap">'+E(hit.content)+'</p></div></div>',btn('关闭','modal-close'),true);
 }
 else if(a==='af74-node-config')af74NodeDialog();
 else if(a==='af74-node-save')af74SaveNode();
 else if(a==='af74-kb-remove'){af74CaptureNode();AF74_UI.draft.kbs=AF74_UI.draft.kbs.filter(k=>k!==id);af74RenderNodeDialog();}
 else if(a==='af74-node-select'||a==='af74-details-show'){AF74_UI.details=true;render();}
 else if(a==='af74-details-hide'){AF74_UI.details=false;render();}
 else if(a==='af74-node-delete'){
  if(!confirm('确定删除「'+f.nodeName+'」节点？'))return;
  af74Snapshot();f.removed=true;render();
 }
 else if(a==='af74-node-restore'){
  af74Snapshot();f.removed=false;af74Reconcile();AF74_UI.details=true;render();toast('已恢复知识检索节点。','success');
 }
 else if(a==='af74-node-hint'){toast('当前演示聚焦「知识检索」节点配置。','info');}
 else if(a==='af74-node-toggle'){af74Snapshot();f.enabled=!f.enabled;render();}
 else if(a==='af74-undo'&&AF74_UI.undo.length){AF74_UI.redo.push(JSON.stringify(f));AF74_STATE.flow=JSON.parse(AF74_UI.undo.pop());render();}
 else if(a==='af74-redo'&&AF74_UI.redo.length){AF74_UI.undo.push(JSON.stringify(f));AF74_STATE.flow=JSON.parse(AF74_UI.redo.pop());render();}
 else if(a==='af74-layout'){AF74_UI.zoom=100;render();}
 else if(a==='af74-zoom-in'||a==='af74-zoom-out'){AF74_UI.zoom=Math.max(60,Math.min(140,AF74_UI.zoom+(a.endsWith('in')?10:-10)));render();}
 else if(a==='af74-export-json')download(f.name+'.json',JSON.stringify({kind:'knowledge-retrieval',...f},null,2),'application/json');
 else if(a==='af74-export-yaml')download(f.name+'.yaml','name: '+JSON.stringify(f.name)+'\nnodeName: '+JSON.stringify(f.nodeName)+'\nqueryVar: '+JSON.stringify(f.queryVar||'{{start.query}}')+'\nenabled: '+f.enabled+'\nknowledgeBases:\n'+f.kbs.map(k=>'  - '+JSON.stringify(k)).join('\n'),'text/yaml');
 else if(a==='af74-import')$('af74ImportFile').click();
 else if(a==='af74-history'){
  openModal('流程版本历史',AF74_STATE.flowHistory.length?AF74_STATE.flowHistory.map((v,i)=>'<div class="af-history-row spread"><span>第 '+(AF74_STATE.flowHistory.length-i)+' 版 · '+E(v.at)+' · '+E(v.node.nodeName)+'</span>'+btn('恢复','af74-history-restore',String(i),'text small')+'</div>').join(''):'<div class="empty">暂无已保存版本</div>',btn('关闭','modal-close'));
 }
 else if(a==='af74-history-restore'){
  const rec=AF74_STATE.flowHistory[Number(id)];
  if(rec){af74Snapshot();AF74_STATE.flow=JSON.parse(JSON.stringify(rec.node));af74Reconcile();closeModal();render();toast('已恢复流程版本。','success');}
 }
 else if(a==='af74-test'){AF74_UI.flowTestResult=null;af74OpenFlowTest();}
 else if(a==='af74-flow-test-run'){
  const q=String($('af74FlowTestInput')?.value||'').trim();
  if(!q){toast('请输入测试查询。','error');return;}
  AF74_UI.flowTestQuery=q;
  const entries=f.kbs.map((kbid,idx)=>({id:kbid,mode:'search',priority:idx+1,enabled:true}));
  AF74_UI.flowTestResult=af74QueryKbs(q,entries,f.joint);
  af74OpenFlowTest();
 }
},true);

window.addEventListener('input',event=>{
 const el=event.target;
 if(el?.id==='af74DebugInput'){AF74_UI.chatInput=el.value;return;}
 if(el?.hasAttribute?.('data-af74-joint')){
  const [scope,key]=el.dataset.af74Joint.split(':');
  const target=scope==='flowDraft'?AF74_UI.draft?.joint:scope==='agentDraft'?AF74_UI.agentJointDraft:AF74_STATE.agent.joint;
  if(!target)return;
  if(el.type==='number')target[key]=Number(el.value);
 }
},true);

window.addEventListener('keydown',event=>{
 if(event.target?.id==='af74DebugInput'&&event.key==='Enter'&&!event.shiftKey){
  event.preventDefault();event.stopImmediatePropagation();af74RunAgentChat();
 }
},true);

window.addEventListener('change',async event=>{
 const el=event.target;
 if(el.hasAttribute?.('data-af74-cap')){
  const [scope,cap]=el.dataset.af74Cap.split(':');
  const target=scope==='flowDraft'?AF74_UI.draft?.joint:scope==='agentDraft'?AF74_UI.agentJointDraft:AF74_STATE.agent.joint;
  if(!target)return;
  const set=new Set(af74NormalizeJoint(target).capabilities);
  if(el.checked)set.add(cap);
  else{
   if(set.size<=1){el.checked=true;toast('请至少保留一种检索能力。','info');event.stopImmediatePropagation();return;}
   set.delete(cap);
  }
  target.capabilities=AF74_CAPABILITIES.map(([k])=>k).filter(k=>set.has(k));
  event.stopImmediatePropagation();
  if(scope==='flowDraft'){af74CaptureNode();af74RenderNodeDialog();}
  else if(scope==='agentDraft')af74RenderAgentJointDialog();
  else render();
  return;
 }
 if(el.hasAttribute?.('data-af74-joint')){
  const [scope,key]=el.dataset.af74Joint.split(':');
  const target=scope==='flowDraft'?AF74_UI.draft?.joint:scope==='agentDraft'?AF74_UI.agentJointDraft:AF74_STATE.agent.joint;
  if(!target)return;
  target[key]=el.type==='checkbox'?el.checked:el.type==='number'?Number(el.value):el.value;
  event.stopImmediatePropagation();
  if(scope==='flowDraft'){af74CaptureNode();af74RenderNodeDialog();}
  else if(scope==='agentDraft')af74RenderAgentJointDialog();
  else render();
  return;
 }
 if(el.hasAttribute?.('data-af74-node-kb')){
  af74CaptureNode();
  const d=AF74_UI.draft;if(!d)return;
  const set=new Set(d.kbs);
  el.checked?set.add(el.dataset.af74NodeKb):set.delete(el.dataset.af74NodeKb);
  d.kbs=[...set];
  af74RenderNodeDialog();
  event.stopImmediatePropagation();
 }
 else if(el.hasAttribute?.('data-af74-add-kb')){const set=new Set(AF74_UI.pick);el.checked?set.add(el.dataset.af74AddKb):set.delete(el.dataset.af74AddKb);AF74_UI.pick=[...set];}
 else if(el.hasAttribute?.('data-af74-link')){const link=AF74_STATE.agent.links.find(k=>k.id===el.dataset.af74Link);if(link)link.enabled=el.checked;render();}
 else if(el.id==='af74ImportFile'&&el.files?.[0]){
  try{
   const next=JSON.parse(await el.files[0].text());
   if(next.kind!=='knowledge-retrieval'||!Array.isArray(next.kbs)||!next.kbs.length||next.kbs.some(id=>!af74FindKb(id)))throw Error();
   af74Snapshot();AF74_STATE.flow={...af74DefaultState().flow,...next};render();toast('导入成功。','success');
  }catch{toast('请选择有效的流程JSON文件。','error');}
 }
},true);

function af74ParseHash(){
 const raw=location.hash.replace(/^#/,'');
 const qIdx=raw.indexOf('?');
 const page=(qIdx>=0?raw.slice(0,qIdx):raw).trim();
 const params=new URLSearchParams(qIdx>=0?raw.slice(qIdx+1):'');
 return {page,params};
}
function af74EnsureKb(needWiki=false){
 const list=S.kbs||[];
 const cur=list.find(k=>k.id===S.currentKb);
 if(needWiki&&(!cur||!kb21WikiEnabled(cur.id))){
  const wikiKb=list.find(k=>kb21WikiEnabled(k.id))||list.find(k=>k.id==='kb-main')||list[0];
  if(wikiKb)S.currentKb=wikiKb.id;
 }else if(!cur&&list.length){
  S.currentKb=(list.find(k=>k.id==='kb-main')||list[0]).id;
 }
}
function af74ApplyDeepLink(fromHashChange=false){
 const {page,params}=af74ParseHash();
 if(!page)return false;
 const open=params.get('open')||'';
 const group=params.get('group')||'';
 const kbParam=params.get('kb')||'';
 if(kbParam&&(S.kbs||[]).some(k=>k.id===kbParam))S.currentKb=kbParam;
 if(AF74_PAGES.includes(page)){
  if(fromHashChange)af74Open(page);
  else{UI.page=page;AF74_UI.collapsed=false;render();}
  return true;
 }
 if(page==='libraries'){
  if(typeof closeModal==='function')closeModal();
  UI.page='libraries';
  render();
  if(open==='create-kb'&&typeof openCreateKbV13==='function'){
   requestAnimationFrame(()=>openCreateKbV13());
  }
  return true;
 }
 if(['documents','graph','test','strategy'].includes(page)){
  const needWiki=page==='graph'||group==='generation';
  af74EnsureKb(needWiki);
  if(typeof closeModal==='function')closeModal();
  UI.page=page;
  if(page==='strategy'){
   if(typeof cfg13Draft==='function')cfg13Draft();
   if(group){
    UI.cfgGroup=group;
    if(group==='generation'&&typeof kb48GenState==='function')kb48GenState();
   }
  }
  render();
  if(open){
   requestAnimationFrame(()=>{
    if(open==='upload-file'&&typeof doc13ImportOpen==='function'){
     doc13ImportOpen('file',true);
    }else if(open==='connector'&&typeof doc13ImportOpen==='function'){
     doc13ImportOpen('file',true);
     UI.kb71ConnectorContext='import';
     UI.kb59Provider='all';
     if(typeof kb43ConnectorModal==='function')kb43ConnectorModal();
    }else if((open==='procurement-doc'||open==='procurement-meta')&&typeof openDocPageV14==='function'){
     const demoId='kb79-procurement-demo-'+S.currentKb;
     const targetDoc=(typeof visibleDocs==='function'?visibleDocs():S.docs||[]).find(d=>d.id===demoId)
      ||(typeof visibleDocs==='function'?visibleDocs():S.docs||[]).find(d=>d.kb===S.currentKb&&d.state==='ready')
      ||(typeof visibleDocs==='function'?visibleDocs():S.docs||[])[0];
     if(targetDoc)openDocPageV14(targetDoc.id,open==='procurement-meta'?'metadata':'chunks');
    }else if(open==='builtin-meta'&&typeof metadataManageV17==='function'){
     metadataManageV17();
    }else if(open==='versions'){
     document.querySelector('[data-action="kb77-versions"]')?.click();
    }else if(open==='wiki-ai'){
     if(!UI.kb77WikiAiOpen)document.querySelector('[data-action="kb77-wiki-ai-toggle"]')?.click();
    }
   });
  }
  return true;
 }
 return false;
}

window.addEventListener('hashchange',event=>{
 const {page}=af74ParseHash();
 if(AF74_PAGES.includes(page)||['libraries','documents','graph','test','strategy'].includes(page)){
  event.stopImmediatePropagation();
  af74ApplyDeepLink(true);
 }
},true);

af74Reconcile();
af74InstallNav();
if(!af74ApplyDeepLink(false))render();
