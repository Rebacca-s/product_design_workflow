/* KB79: End-to-end multimodal image-text slices, image knowledge editing/re-extraction,
 * retrieval test multimodal rendering, and on-demand AI dialogue image rendering.
 */
(function initKB79Multimodal(){
 if(globalThis.KB79_INITIALIZED)return;
 globalThis.KB79_INITIALIZED=true;

 function svgDataUri(svg){
  return 'data:image/svg+xml;utf8,'+encodeURIComponent(svg.replace(/\s+/g,' ').trim());
 }

 /* 1. Built-in enterprise diagram assets (offline, crisp vector data URIs). */
 const KB79_ASSETS={
  'img-proc-flow':{
   id:'img-proc-flow',
   name:'采购审批流程图.png',
   imageType:'流程图',
   description:'采购审批流程图',
   location:'第8页',
   defaultKnowledge:'采购申请提交后，由部门负责人审核。采购金额超过10万元时，需提交总经理审批，否则由部门负责人审批通过。',
   src:svgDataUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 235" width="360" height="235">
    <rect width="360" height="235" rx="8" fill="#ffffff"/>
    <g stroke="#8da2ba" stroke-width="1.6" fill="none">
     <path d="M180 44 V62"/>
     <path d="M180 94 V110"/>
     <path d="M116 138 H74 V182"/>
     <path d="M244 138 H286 V182"/>
    </g>
    <g fill="#8da2ba">
     <polygon points="180,62 176,55 184,55"/>
     <polygon points="180,110 176,103 184,103"/>
     <polygon points="74,182 70,175 78,175"/>
     <polygon points="286,182 282,175 290,175"/>
    </g>
    <g font-family="PingFang SC,Microsoft YaHei,sans-serif" text-anchor="middle">
     <rect x="108" y="14" width="144" height="30" rx="5" fill="#eef6ff" stroke="#2587ff" stroke-width="1.4"/>
     <text x="180" y="34" font-size="13" fill="#174c8f" font-weight="600">提交采购申请</text>
     <rect x="108" y="64" width="144" height="30" rx="5" fill="#eef6ff" stroke="#2587ff" stroke-width="1.4"/>
     <text x="180" y="84" font-size="13" fill="#174c8f" font-weight="600">部门负责人审核</text>
     <polygon points="180,110 246,138 180,166 114,138" fill="#fff9e6" stroke="#d9940a" stroke-width="1.5"/>
     <text x="180" y="143" font-size="12.5" fill="#935c00" font-weight="600">超过10万元？</text>
     <text x="90" y="131" font-size="12" fill="#47617a">否</text>
     <text x="270" y="131" font-size="12" fill="#47617a">是</text>
     <rect x="14" y="182" width="120" height="34" rx="5" fill="#ecfdf5" stroke="#189c6a" stroke-width="1.4"/>
     <text x="74" y="204" font-size="13" fill="#116948" font-weight="600">部门审批通过</text>
     <rect x="226" y="182" width="120" height="34" rx="5" fill="#eef6ff" stroke="#2587ff" stroke-width="1.4"/>
     <text x="286" y="204" font-size="13" fill="#174c8f" font-weight="600">总经理审批</text>
    </g>
   </svg>`)
  },
  'img-price-table':{
   id:'img-price-table',
   name:'2026产品报价与授权阶梯表.png',
   imageType:'表格类图片',
   description:'2026企业版报价与授权阶梯表',
   location:'第12页',
   defaultKnowledge:'标准版支持10万切片与20 QPS，年费12万元；企业版支持100万切片与80 QPS，年费36万元；集团私有化版支持千万级切片与高可用集群，年费78万元起。',
   src:svgDataUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 210" width="420" height="210">
    <rect width="420" height="210" rx="8" fill="#ffffff"/>
    <g font-family="PingFang SC,Microsoft YaHei,sans-serif">
     <text x="18" y="28" font-size="13.5" font-weight="700" fill="#1c3148">2026 知识库平台授权阶梯报价表</text>
     <rect x="16" y="42" width="388" height="32" rx="4" fill="#eef5ff"/>
     <g font-size="11.5" font-weight="600" fill="#2d4c70">
      <text x="28" y="62">授权版本</text><text x="128" y="62">切片容量上限</text><text x="234" y="62">并发 QPS</text><text x="314" y="62">年度报价</text>
     </g>
     <g stroke="#e4ecf5" stroke-width="1">
      <line x1="16" y1="74" x2="404" y2="74"/>
      <line x1="16" y1="114" x2="404" y2="114"/>
      <line x1="16" y1="154" x2="404" y2="154"/>
      <rect x="16" y="42" width="388" height="152" rx="4" fill="none"/>
     </g>
     <g font-size="11.5" fill="#263b52">
      <text x="28" y="99" font-weight="600">标准版</text><text x="128" y="99">10 万切片</text><text x="234" y="99">20 QPS</text><text x="314" y="99" fill="#1676e8" font-weight="600">12 万/年</text>
      <text x="28" y="139" font-weight="600">企业版（推荐）</text><text x="128" y="139">100 万切片</text><text x="234" y="139">80 QPS</text><text x="314" y="139" fill="#1676e8" font-weight="600">36 万/年</text>
      <text x="28" y="179" font-weight="600">集团私有化版</text><text x="128" y="179">1000 万+切片</text><text x="234" y="179">200+ QPS</text><text x="314" y="179" fill="#1676e8" font-weight="600">78 万/年起</text>
     </g>
    </g>
   </svg>`)
  },
  'img-recall-chart':{
   id:'img-recall-chart',
   name:'季度召回准确率趋势图.png',
   imageType:'数据图表',
   description:'2026年各季度知识召回准确率趋势图',
   location:'第12页',
   defaultKnowledge:'引入图片知识提取与多路融合重排后，Top-5 召回准确率由 Q1 的 78% 持续提升至 Q2 的 85%、Q3 的 91%，Q4 达到 96%，图文问答命中率提升 18 个百分点。',
   src:svgDataUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 210" width="420" height="210">
    <rect width="420" height="210" rx="8" fill="#ffffff"/>
    <g font-family="PingFang SC,Microsoft YaHei,sans-serif">
     <text x="18" y="26" font-size="13.5" font-weight="700" fill="#1c3148">2026 Q1-Q4 Top-5 召回准确率趋势（%）</text>
     <g stroke="#e6eef7" stroke-width="1">
      <line x1="48" y1="54" x2="394" y2="54"/>
      <line x1="48" y1="90" x2="394" y2="90"/>
      <line x1="48" y1="126" x2="394" y2="126"/>
      <line x1="48" y1="162" x2="394" y2="162"/>
     </g>
     <g font-size="10.5" fill="#7c8fa5" text-anchor="end">
      <text x="40" y="58">100%</text><text x="40" y="94">85%</text><text x="40" y="130">70%</text><text x="40" y="166">55%</text>
     </g>
     <rect x="82" y="106" width="44" height="56" rx="4" fill="#9bc7ff"/>
     <rect x="166" y="90" width="44" height="72" rx="4" fill="#63a8ff"/>
     <rect x="250" y="74" width="44" height="88" rx="4" fill="#328eff"/>
     <rect x="334" y="61" width="44" height="101" rx="4" fill="#1676e8"/>
     <path d="M104 102 L188 86 L272 70 L356 57" fill="none" stroke="#189c6a" stroke-width="2.2"/>
     <g fill="#189c6a">
      <circle cx="104" cy="102" r="3.5"/><circle cx="188" cy="86" r="3.5"/><circle cx="272" cy="70" r="3.5"/><circle cx="356" cy="57" r="3.5"/>
     </g>
     <g font-size="11.5" font-weight="600" fill="#1c3148" text-anchor="middle">
      <text x="104" y="94">78%</text><text x="188" y="78">85%</text><text x="272" y="62">91%</text><text x="356" y="49" fill="#1676e8">96%</text>
     </g>
     <g font-size="11.5" fill="#5b6f86" text-anchor="middle">
      <text x="104" y="184">2026 Q1</text><text x="188" y="184">2026 Q2</text><text x="272" y="184">2026 Q3</text><text x="356" y="184">2026 Q4</text>
     </g>
    </g>
   </svg>`)
  },
  'img-ui-config':{
   id:'img-ui-config',
   name:'权限与检索策略配置截图.png',
   imageType:'系统操作截图',
   description:'检索策略与内置元数据过滤配置界面截图',
   location:'第15页',
   defaultKnowledge:'在知识库「配置 → 检索策略」页面中，可开启基础检索（混合检索）并勾选「元数据过滤」，再于下方统一配置「重排模型」「相关性阈值（默认0.50）」与「返回上限 Top K」。',
   src:svgDataUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 215" width="420" height="215">
    <rect width="420" height="215" rx="8" fill="#f5f8fc" stroke="#dce6f2"/>
    <rect x="14" y="14" width="392" height="28" rx="5" fill="#ffffff" stroke="#e2eaf4"/>
    <g font-family="PingFang SC,Microsoft YaHei,sans-serif">
     <text x="26" y="32" font-size="11.5" font-weight="600" fill="#1d3550">配置 · 检索策略（基础检索 + 统一重排）</text>
     <rect x="316" y="20" width="78" height="16" rx="8" fill="#eef6ff"/>
     <text x="355" y="31" font-size="10" fill="#1676e8" text-anchor="middle">已生效 v3</text>
     <rect x="14" y="52" width="190" height="148" rx="6" fill="#ffffff" stroke="#e2eaf4"/>
     <text x="26" y="72" font-size="11.5" font-weight="600" fill="#233951">基础检索（文档切片）</text>
     <rect x="26" y="82" width="166" height="26" rx="4" fill="#f7faff" stroke="#d5e4f7"/>
     <text x="34" y="99" font-size="10.5" fill="#3a5370">检索方式：混合检索（推荐）</text>
     <rect x="26" y="116" width="166" height="26" rx="4" fill="#ecfdf5" stroke="#a7e3ca"/>
     <text x="34" y="133" font-size="10.5" fill="#116948">✓ 元数据过滤：已开启（自动识别）</text>
     <text x="26" y="164" font-size="10" fill="#7c8fa5">仅作用于基础检索，不强行过滤</text>
     <text x="26" y="178" font-size="10" fill="#7c8fa5">Wiki 与 GraphRAG 通道</text>
     <rect x="214" y="52" width="192" height="148" rx="6" fill="#ffffff" stroke="#e2eaf4"/>
     <text x="226" y="72" font-size="11.5" font-weight="600" fill="#233951">融合与统一重排</text>
     <rect x="226" y="82" width="168" height="24" rx="4" fill="#f8fafd" stroke="#dce5f0"/>
     <text x="234" y="98" font-size="10.5" fill="#3a5370">重排模型：qwen3.7-text-rerank</text>
     <rect x="226" y="114" width="168" height="24" rx="4" fill="#f8fafd" stroke="#dce5f0"/>
     <text x="234" y="130" font-size="10.5" fill="#3a5370">相关性阈值：0.50</text>
     <rect x="226" y="146" width="168" height="24" rx="4" fill="#f8fafd" stroke="#dce5f0"/>
     <text x="234" y="162" font-size="10.5" fill="#3a5370">返回上限 Top K：10</text>
    </g>
   </svg>`)
  },
  'img-wiki-arch':{
   id:'img-wiki-arch',
   name:'图文解析与按需渲染架构图.png',
   imageType:'架构图',
   description:'图文解析、原图关联与前台按需渲染闭环架构图',
   location:'Wiki 专题页',
   defaultKnowledge:'PDF、Word与独立图片自动分类处理：装饰图忽略、纯文字图仅OCR、图表流程图提取图片知识并关联原图，参与切片与Wiki索引；AI回答时仅输出图片ID，经后端权限校验后由前端按需渲染原图。',
   src:svgDataUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 430 170" width="430" height="170">
    <rect width="430" height="170" rx="8" fill="#ffffff"/>
    <g stroke="#8da2ba" stroke-width="1.5" fill="none">
     <path d="M98 85 H118 M208 85 H228 M318 85 H336"/>
    </g>
    <g font-family="PingFang SC,Microsoft YaHei,sans-serif" text-anchor="middle">
     <rect x="14" y="48" width="84" height="74" rx="6" fill="#eef6ff" stroke="#2587ff"/>
     <text x="56" y="78" font-size="11.5" font-weight="600" fill="#174c8f">图片自动分类</text>
     <text x="56" y="96" font-size="10" fill="#567294">8类逐张判定</text>
     <rect x="118" y="48" width="90" height="74" rx="6" fill="#ecfdf5" stroke="#189c6a"/>
     <text x="163" y="78" font-size="11.5" font-weight="600" fill="#116948">知识提取+原图</text>
     <text x="163" y="96" font-size="10" fill="#3a7a62">写入切片/Wiki</text>
     <rect x="228" y="48" width="90" height="74" rx="6" fill="#fff9e6" stroke="#d9940a"/>
     <text x="273" y="78" font-size="11.5" font-weight="600" fill="#935c00">统一检索召回</text>
     <text x="273" y="96" font-size="10" fill="#8f6c28">多路融合重排</text>
     <rect x="336" y="48" width="80" height="74" rx="6" fill="#f3f0ff" stroke="#6c5ce7"/>
     <text x="376" y="78" font-size="11.5" font-weight="600" fill="#4c3ca8">按需插原图</text>
     <text x="376" y="96" font-size="10" fill="#6b5eb8">ID鉴权渲染</text>
     <text x="215" y="26" font-size="12.5" font-weight="700" fill="#1d3249">文档图片知识提取 · 统一索引 · 前台按需渲染闭环</text>
     <text x="215" y="150" font-size="10.5" fill="#70849b">模型仅输出图片引用ID → 后端校验有效性与ACL权限 → 前端按需渲染原图</text>
    </g>
   </svg>`)
  }
 };
 globalThis.KB79_ASSETS=KB79_ASSETS;

 /* 2. Allow crisp SVG data URIs alongside PNG/JPEG/WEBP/GIF/BMP in kb61SafeImage. */
 const KB79_ORIG_SAFE=kb61SafeImage;
 kb61SafeImage=function(src){
  return KB79_ORIG_SAFE(src)||/^data:image\/svg\+xml;(?:utf8|base64),/i.test(String(src||''));
 };

 /* 3. Global Image Lightbox Preview (click any thumbnail or inline answer image). */
 function kb79CloseLightbox(){
  document.getElementById('kb79Lightbox')?.remove();
 }
 function kb79OpenLightbox(meta={}){
  if(!meta?.src||!kb61SafeImage(meta.src))return;
  kb79CloseLightbox();
  const overlay=document.createElement('div');
  overlay.id='kb79Lightbox';
  overlay.className='kb79-lightbox';
  overlay.setAttribute('role','dialog');
  overlay.setAttribute('aria-modal','true');
  overlay.setAttribute('aria-label','查看大图');
  const sourceLine=[meta.docName?'来源：《'+meta.docName+'》':'',meta.location||''].filter(Boolean).join(' ');
  overlay.innerHTML=
   '<div class="kb79-lightbox-card">'+
    '<header class="kb79-lightbox-head">'+
     '<div class="kb79-lightbox-title">'+
      '<strong>'+E(meta.name||meta.description||'图片预览')+'</strong>'+
      (meta.imageType?'<span class="kb79-type-pill">'+E(meta.imageType)+'</span>':'')+
     '</div>'+
     '<button type="button" class="kb79-lightbox-close" data-action="kb79-lightbox-close" aria-label="关闭预览">×</button>'+
    '</header>'+
    '<div class="kb79-lightbox-stage"><img src="'+E(meta.src)+'" alt="'+E(meta.description||meta.name||'图片')+'"></div>'+
    (sourceLine?'<footer class="kb79-lightbox-foot"><span>'+E(sourceLine)+'</span><span>点击空白处或按 ESC 关闭</span></footer>':'')+
   '</div>';
  document.body.appendChild(overlay);
 }
 globalThis.kb79OpenLightbox=kb79OpenLightbox;

 /* 4. Authorized Image Registry (backend ID + validity + ACL check simulation). */
 function kb79CollectAuthorizedImages(kbid=S.currentKb){
  const map=new Map();
  for(const d of visibleDocs().filter(doc=>doc.kb===kbid&&doc.state==='ready'&&!doc.deleted)){
   for(const s of docSlicesV16(d).filter(sl=>!sl.deleted&&sl.enabled!==false)){
    for(const img of (s.imagesV61||[])){
     if(!img?.id||!kb61SafeImage(img.src))continue;
     map.set(img.id,{
      id:img.id,src:img.src,name:img.name||img.description||'关联图片',
      imageType:img.imageType||'知识图片',description:img.description||img.name||'关联图片',
      location:img.location||s.sourceLocationV79||'',docName:d.name,sourceKind:'doc',sourceId:d.id,sliceId:s.id
     });
    }
   }
  }
  if(typeof visiblePages==='function'){
   for(const p of visiblePages().filter(pg=>pg.kb===kbid&&pg.published&&!pg.deleted)){
    for(const img of (p.published.imagesV61||[])){
     if(!img?.id||!kb61SafeImage(img.src))continue;
     if(!map.has(img.id))map.set(img.id,{
      id:img.id,src:img.src,name:img.name||img.description||'Wiki图片',
      imageType:img.imageType||'Wiki配图',description:img.description||img.name||'Wiki图片',
      location:img.location||'Wiki 页面',docName:p.published.title,sourceKind:'wiki',sourceId:p.id
     });
    }
   }
  }
  return map;
 }
 function kb79ResolveAuthorizedImage(imageId,allowedIds=null){
  if(!imageId)return null;
  if(allowedIds&&!allowedIds.has(imageId))return null;
  const map=kb79CollectAuthorizedImages(S.currentKb);
  return map.get(imageId)||null;
 }

 /* 5. Simulated visual knowledge extraction for newly uploaded/replaced images. */
 function kb79SimulateExtract(images=[],existingBody=''){
  if(!images.length)return '';
  const pieces=images.map(img=>{
   if(KB79_ASSETS[img.id]?.defaultKnowledge)return KB79_ASSETS[img.id].defaultKnowledge;
   const title=(img.name||img.description||'图片').replace(/\.[^.]+$/,'');
   if(/流程|审批|步骤/.test(title))return '图片展示了「'+title+'」的完整执行节点、条件分支与审批流转路径，可用于流程指引与条件判断核对。';
   if(/表|报价|参数|价格|清单/.test(title))return '图片为结构化表格「'+title+'」，包含表头维度、分档参数与核心数值对比信息。';
   if(/趋势|统计|柱状|折线|饼图|图表/.test(title))return '图片为数据统计图表「'+title+'」，呈现各周期指标变化趋势与关键对比结论。';
   if(/截图|界面|配置|操作/.test(title))return '图片为系统操作界面截图「'+title+'」，包含核心配置项、开关状态与字段操作指引。';
   return '视觉模型已提取图片「'+title+'」中的核心业务实体、关键信息与上下文关系，并关联原图供检索按需展示。';
  });
  return pieces.join('\n');
 }

 /* 6. Unified Multimodal Slice Renderer (shared across 资料管理 / 检索测试 / 引用悬浮卡片). */
 function kb79RenderThumbs(images,docName='',location='',compact=false){
  const safe=(images||[]).filter(img=>img&&kb61SafeImage(img.src));
  if(!safe.length)return '';
  return '<div class="kb79-thumbs'+(compact?' is-compact':'')+'">'+safe.map(img=>{
   const label=img.name||img.description||'关联图片';
   const loc=img.location||location||'';
   return '<button type="button" class="kb79-thumb-card" data-action="kb79-zoom" data-src="'+E(img.src)+'" data-name="'+E(label)+'" data-type="'+E(img.imageType||'')+'" data-doc="'+E(docName)+'" data-loc="'+E(loc)+'" title="点击查看大图：'+E(label)+'">'+
    '<div class="kb79-thumb-img"><img src="'+E(img.src)+'" alt="'+E(img.description||label)+'"></div>'+
    '<div class="kb79-thumb-meta"><span class="kb79-thumb-name">'+E(label)+'</span><span class="kb79-thumb-zoom" aria-hidden="true">⤢</span></div>'+
   '</button>';
  }).join('')+'</div>';
 }
 function kb79HighlightText(text,query=''){
  const escaped=E(text);
  const terms=String(query||'').replace(/[，。！？、?,.\s]+/g,' ').trim().split(' ').filter(t=>t.length>=2);
  if(!terms.length)return escaped.replace(/\n/g,'<br>');
  let out=escaped;
  for(const term of [...new Set(terms)].slice(0,5)){
   const re=new RegExp('('+term.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+')','gi');
   out=out.replace(re,'<mark class="kb79-hl">$1</mark>');
  }
  return out.replace(/\n/g,'<br>');
 }
 function kb79RenderSlice(value,opts={}){
  const showKnowledge=opts.showKnowledge!==false;
  const compact=!!opts.compact;
  const docName=opts.docName||'';
  const query=opts.query||'';
  if(!value)return '';
  if(value.structuredV66||value.imageKnowledgeV79||(value.imagesV61&&value.imagesV61.length&&!value.richHtmlV61)){
   const title=value.sliceTitleV66||'';
   const body=value.bodyV66!==undefined?value.bodyV66:String(value.text||'');
   const images=value.imagesV61||[];
   const knowledge=String(value.imageKnowledgeV79||'').trim();
   const loc=value.sourceLocationV79||'';
   let html='<div class="kb61-read kb79-slice-body">';
   if(title)html+='<h4 class="kb79-slice-title">'+E(title)+'</h4>';
   if(body)html+='<div class="kb79-slice-text">'+kb61PlainHtml(body)+'</div>';
   html+=kb79RenderThumbs(images,docName,loc,compact);
   if(showKnowledge&&knowledge){
    html+='<div class="kb79-img-knowledge"><div class="kb79-ik-head"><span class="kb79-ik-icon" aria-hidden="true">⛶</span><span>图片知识提取</span></div><div class="kb79-ik-text">'+kb79HighlightText(knowledge,query)+'</div></div>';
   }
   html+='</div>';
   return html;
  }
  if(value.richHtmlV61){
   const clean=kb61Clean(value.richHtmlV61);
   const wrap=document.createElement('div');
   wrap.innerHTML=clean;
   wrap.querySelectorAll('img').forEach(img=>{
    img.classList.add('kb79-zoomable-img');
    img.dataset.action='kb79-zoom';
    img.dataset.src=img.getAttribute('src')||'';
    img.dataset.name=img.getAttribute('alt')||'图片';
    img.dataset.doc=docName;
    img.title='点击查看大图';
   });
   return '<div class="kb61-read">'+wrap.innerHTML+'</div>';
  }
  return KB79_BASE_READ(value);
 }
 const KB79_BASE_READ=kb61Read;
 kb61Read=function(value,opts){
  return kb79RenderSlice(value,opts||{showKnowledge:true});
 };

 /* 7. Upgrade 资料管理 slice cards (pass docName + show location & image count in footer). */
 const KB79_DOC16_CHUNKS=doc16Chunks;
 doc16Chunks=function(d,r,u){
  const root=document.createElement('div');
  root.innerHTML=KB79_DOC16_CHUNKS(d,r,u);
  const rows=doc16Slices(d,r,u);
  for(const article of root.querySelectorAll('article[data-slice-id]')){
   const row=rows.find(s=>s.id===article.dataset.sliceId);
   if(!row)continue;
   const body=article.querySelector('.doc16-slice-text');
   if(body&&(row.structuredV66||row.imageKnowledgeV79||row.imagesV61?.length)){
    body.innerHTML=kb79RenderSlice(row,{showKnowledge:true,docName:d.name});
   }
   const foot=article.querySelector('.doc16-slice-foot');
   if(foot){
    const imgCount=(row.imagesV61||[]).filter(x=>kb61SafeImage(x.src)).length;
    const extras=[];
    if(row.sourceLocationV79)extras.push('来源：'+row.sourceLocationV79);
    if(imgCount>0)extras.push('关联图片：'+imgCount+'张');
    if(extras.length)foot.insertAdjacentHTML('beforeend','<span class="kb79-slice-meta-foot">'+E(extras.join(' · '))+'</span>');
   }
  }
  return root.innerHTML;
 };

 /* 8. Upgrade Create/Edit Slice modal (ordinary inputs + independent image uploader + editable 图片知识 + 重新提取). */
 kb66Payload=function(form){
  const title=$('kb66Title')?$('kb66Title').value.trim():(form.sliceTitle||'');
  const body=$('kb54SliceContent')?.value.trim()||'';
  const imageKnowledge=$('kb79ImageKnowledge')?.value.trim()||'';
  const images=copyV16(form.images);
  const indexText=[title,body,imageKnowledge].filter(Boolean).join('\n\n');
  return {
   structuredV66:true,
   sliceTitleV66:title,
   bodyV66:body,
   imageKnowledgeV79:imageKnowledge,
   sourceLocationV79:form.sourceLocation||'',
   richHtmlV61:null,
   imagesV61:images,
   text:indexText
  };
 };
 kb66Thumbs=function(){
  const form=UI.kb66SliceForm,box=$('kb66Images');
  if(!form||!box)return;
  box.innerHTML=form.images.map((image,index)=>
   '<div class="kb66-thumb kb79-edit-thumb">'+
    '<button type="button" data-action="kb66-preview" data-id="'+index+'" aria-label="预览图片" title="点击预览大图"><img src="'+E(image.src)+'" alt="'+E(image.description||image.name||'图片')+'"></button>'+
    '<div>'+
     '<button type="button" data-action="kb66-replace" data-id="'+index+'" aria-label="替换图片" title="替换">↻</button>'+
     '<button type="button" data-action="kb66-delete" data-id="'+index+'" aria-label="删除图片" title="删除">×</button>'+
    '</div>'+
   '</div>'
  ).join('')+'<button type="button" class="kb66-image-add kb79-upload-tile" data-action="kb66-add" aria-label="上传图片" title="上传图片"><span>＋</span><small>上传图片</small></button>';
 };
 kb66OpenSlice=function(id=''){
  const context=kb54SliceContext();if(!context)return;
  const {d,u,r}=context,row=id?doc16Slices(d,r,u).find(s=>s.id===id&&!s.deleted):null;
  if(id&&!row)return;
  const isNew=!id;
  const hideMediaAttr=isNew?' hidden':'';
  const form={
   id,kb:d.kb,doc:d.id,docName:d.name,version:d.version,index:d.indexVersion,
   pending:!!u.integrityPendingV50,pendingRef:d.integrityPendingV50?.candidate||null,
   images:copyV16(row?.imagesV61||[]),sliceTitle:row?.sliceTitleV66||'',sourceLocation:row?.sourceLocationV79||'',replace:null
  };
  UI.kb66SliceForm=form;
  UI.kb54Slice={kb:d.kb,id:d.id,version:d.version,index:d.indexVersion,pending:form.pending,pendingId:d.integrityPendingV50?.candidate?.candidateId||null,pendingRef:form.pendingRef};
  let body=row?.bodyV66??row?.text??'';
  if(row&&!row.structuredV66)for(const image of row.imagesV61||[])body=body.replaceAll('[图片：'+image.description+']','').trim();
  const imgKnowledge=row?.imageKnowledgeV79||'';
  openModal(
   id?'编辑切片':'新增切片',
   '<div class="kb66-form kb79-slice-form">'+
    '<label class="kb79-form-row"><span>所属文档</span><input readonly value="'+E(d.name)+'"></label>'+
    '<div class="kb66-image-field kb79-form-row"'+hideMediaAttr+'><span>关联图片</span><div class="kb79-img-ctrl"><div id="kb66Images"></div><small class="kb79-img-hint">支持新增、替换、删除及预览图片</small><input type="file" id="kb66ImageFiles" accept=".png,.jpg,.jpeg,.bmp,.gif" multiple hidden></div></div>'+
    '<label class="kb79-form-row"><span>切片内容</span><textarea id="kb54SliceContent" rows="5" maxlength="6000" required placeholder="输入切片正文内容…">'+E(body)+'</textarea></label>'+
    '<div class="kb79-form-row kb79-ik-row"'+hideMediaAttr+'><span>图片知识</span><div class="kb79-ik-ctrl"><textarea id="kb79ImageKnowledge" rows="4" maxlength="3000" placeholder="上传图片后自动提取图片知识，支持人工修改或点击下方重新提取…">'+E(imgKnowledge)+'</textarea><div class="kb79-ik-actions"><button type="button" class="btn text small kb79-reextract-btn" data-action="kb79-reextract">↻ 重新提取</button></div></div></div>'+
    '<div id="kb66Error" role="alert"></div>'+
   '</div>',
   btn('取消','modal-close')+btn(id?'保存':'添加','kb66-save','','primary small'),
   true
  );
  kb66Thumbs();
 };

 /* Update draft counts & fingerprint to track imageKnowledgeV79 edits. */
 const KB79_DRAFT_COUNTS=docs21DraftCounts;
 docs21DraftCounts=function(){
  const count=KB79_DRAFT_COUNTS(),draft=UI.doc21Draft;
  if(draft)for(const row of draft.rows){
   const old=draft.baseRows.find(s=>s.id===row.id);
   if(old&&old.text===row.text&&old.imageKnowledgeV79!==row.imageKnowledgeV79){
    if(old.enabled===row.enabled&&old.deleted===row.deleted){count.total++;count.edited++;}
   }
  }
  return count;
 };
 const KB79_SLICE_FP=docs21SliceFingerprint;
 docs21SliceFingerprint=function(rows){
  return contentHash(JSON.stringify([KB79_SLICE_FP(rows),rows.map(row=>[row.id,row.imageKnowledgeV79||'',row.sourceLocationV79||''])]));
 };

 /* Auto-extract image knowledge on image upload/replace & handle 重新提取 button. */
 document.addEventListener('change',event=>{
  if(event.target.id!=='kb66ImageFiles')return;
  setTimeout(()=>{
   const form=UI.kb66SliceForm,area=$('kb79ImageKnowledge');
   if(!form||!area||!form.images.length)return;
   if(!area.value.trim()||form._autoExtractedV79){
    area.value=kb79SimulateExtract(form.images,$('kb54SliceContent')?.value||'');
    form._autoExtractedV79=true;
   }
  },80);
 },false);

 /* 9. Upgrade Retrieval Testing (检索测试) hit cards & source detail modal. */
 const KB79_ORIG_RICH_HIT=kb61RichHit;
 kb61RichHit=function(h,docs=S.docs,pages=S.pages){
  const direct=KB79_ORIG_RICH_HIT(h,docs,pages);
  if(direct)return direct;
  if(h?.pageId){
   const p=pages.find(pg=>pg.id===h.pageId&&!pg.deleted);
   if(p?.published&&(p.published.richHtmlV61||p.published.imagesV61?.length))return p.published;
  }
  if(h?.docId){
   const d=docs.find(doc=>doc.id===h.docId);
   if(d){
    const r=h.sourceVersion&&h.sourceVersion!==d.version?(d.history||[]).find(x=>x.version===h.sourceVersion):d;
    const rows=docSlicesV16(d,r||d).filter(s=>!s.deleted);
    if(h.chunkId){const byId=rows.find(s=>s.id===h.chunkId);if(byId)return byId;}
    const needle=String(h.sourceText||h.text||'').trim();
    if(needle){
     const byBody=rows.find(s=>s.bodyV66&&needle.includes(s.bodyV66.slice(0,24)))||rows.find(s=>s.text&&needle.includes(s.text.slice(0,24)));
     if(byBody)return byBody;
    }
    if(Number.isInteger(h.chunk)&&rows[h.chunk])return rows[h.chunk];
   }
  }
  return null;
 };
 const KB79_LAB_CARD=lab18ResultCard;
 lab18ResultCard=function(u,side,title){
  const root=document.createElement('div');
  root.innerHTML=KB79_LAB_CARD(u,side,title);
  const hits=u.result?.[side]?.retrieval?.hits||[];
  const docs=side==='after'&&u.pendingId?lab18PreparedDocs(u)||S.docs:S.docs;
  const q=u.result?.question||u.query||'';
  root.querySelectorAll('.kb20-hit').forEach((el,i)=>{
   const hit=hits[i]||{};
   const rich=kb61RichHit(hit,docs);
   if(!rich)return;
   const hasImg=!!(rich.imagesV61&&rich.imagesV61.filter(x=>kb61SafeImage(x.src)).length);
   const hasIk=!!String(rich.imageKnowledgeV79||'').trim();
   if(hasImg||hasIk||rich.structuredV66||rich.richHtmlV61){
    if(hasImg){
     const meta=el.querySelector('.kb20-hit-meta');
     if(meta&&!meta.textContent.includes('图文切片')){
      meta.insertAdjacentHTML('beforeend','<span class="kb79-hit-tag">图文切片</span>');
     }
    }
    const target=el.querySelector('.kb61-hit-body')||el.querySelector(':scope > p');
    if(target){
     const view=document.createElement('div');
     view.className='kb61-hit-body kb79-hit-body';
     view.innerHTML=kb79RenderSlice(rich,{showKnowledge:true,docName:hit.name||'',query:q});
     target.replaceWith(view);
    }
    if(rich.sourceLocationV79){
     const foot=el.querySelector('.kb20-hit-footer');
     if(foot&&!foot.textContent.includes(rich.sourceLocationV79)){
      foot.insertAdjacentHTML('afterbegin','<span class="kb79-hit-loc">来源：'+E(rich.sourceLocationV79)+'</span>');
     }else if(!foot){
      el.insertAdjacentHTML('beforeend','<div class="kb20-hit-footer"><span class="kb79-hit-loc">来源：'+E(rich.sourceLocationV79)+'</span></div>');
     }
    }
   }
  });
  return root.innerHTML;
 };

 const KB79_LAB_SOURCE=lab18Source;
 lab18Source=function(id){
  KB79_LAB_SOURCE(id);
  const u=lab18State(),[side,index]=String(id||'').split(':'),hit=u.result?.[side]?.retrieval?.hits?.[Number(index)];
  if(!hit||!lab18ResultCurrent(u))return;
  const docs=side==='after'&&u.pendingId?lab18PreparedDocs(u)||S.docs:S.docs;
  const rich=kb61RichHit(hit,docs);
  const body=document.querySelector('.lab18-source-text');
  if(body&&rich)body.innerHTML=kb79RenderSlice(rich,{showKnowledge:true,docName:hit.name||'',query:u.result?.question||''});
 };

 /* 10. Upgrade Wiki Card & Wiki Drawer so Wiki images are clickable for zoom. */
 const KB79_WIKI_CARD=kb23WikiCard;
 kb23WikiCard=function(n,m,graph=false){
  const root=document.createElement('div');
  root.innerHTML=KB79_WIKI_CARD(n,m,graph);
  const p=kb23WikiPage(n);
  root.querySelectorAll('.kb23-wiki-body img').forEach(img=>{
   img.classList.add('kb79-zoomable-img');
   img.dataset.action='kb79-zoom';
   img.dataset.src=img.getAttribute('src')||'';
   img.dataset.name=img.getAttribute('alt')||'Wiki图片';
   img.dataset.doc=p?.published?.title||n?.label||'Wiki 页面';
   img.title='点击查看大图';
  });
  return root.innerHTML;
 };
 const KB79_OPEN_WIKI_DRAWER=kb40OpenWikiDrawer;
 kb40OpenWikiDrawer=function(title,body,id,version){
  KB79_OPEN_WIKI_DRAWER(title,body,id,version);
  const page=visiblePages().find(p=>p.id===id||p.published?.title===title);
  const drawerBody=document.querySelector('#kb40WikiDrawerLayer .kb40-wiki-drawer-body');
  if(drawerBody&&page?.published?.richHtmlV61){
   drawerBody.innerHTML=kb79RenderSlice(page.published,{showKnowledge:false,docName:page.published.title});
  }
 };

 /* 11. Upgrade Citation Hover Popover (AI 对话引用悬浮卡片：图文渲染，固定高度+内部滚动，不显示后台图片知识). */
 const KB79_CHAT_CITATION=kb22ChatCitation;
 kb22ChatCitation=function(source,text,kind='doc',sliceHint=null){
  const markup=KB79_CHAT_CITATION(source,text,kind);
  const root=document.createElement('div');
  root.innerHTML=markup;
  const template=root.querySelector('template.kb24-cite-template');
  const body=template?.content?.querySelector('.kb24-pop-body');
  const rich=sliceHint||(kind==='wiki'
   ?(source?.published?.richHtmlV61||source?.published?.imagesV61?.length?source.published:null)
   :(source?docSlicesV16(source).find(s=>!s.deleted&&(s.text===text||s.bodyV66===text)):null));
  if(body&&rich&&(rich.richHtmlV61||rich.structuredV66||rich.imagesV61?.length)){
   const footer=body.querySelector('.kb24-pop-footer');
   footer?.remove();
   const docTitle=kind==='wiki'?(source?.published?.title||'Wiki 页面'):(source?.name||'文档切片');
   const locBar=rich.sourceLocationV79?'<div class="kb79-pop-loc">'+E(rich.sourceLocationV79)+(rich.ordinal?' · 切片 #'+String(rich.ordinal).padStart(2,'0'):'')+'</div>':'';
   body.innerHTML=locBar+kb79RenderSlice(rich,{showKnowledge:false,compact:true,docName:docTitle});
   if(footer)body.append(footer);
  }
  return root.innerHTML;
 };

 /* 12. AI Answer On-Demand Image Rendering Rules (strictly enforcing all 7 rules). */
 function kb79ShouldInsertImage(question,img){
  const q=String(question||'');
  const type=String(img?.imageType||'');
  const wantVisual=/流程|步骤|怎么审批|如何审批|怎样审批|架构|链路|拓扑|示意图|配图|图|趋势|变化|对比|增长|报价|价格|阶梯|参数|表格|清单|怎么配置|如何配置|操作界面|操作指引|长什么样|截图/.test(q);
  if(!wantVisual)return false;
  if(type==='流程图'||type==='架构图')return /流程|步骤|怎么审批|如何审批|架构|链路|图|示意/.test(q);
  if(type==='表格类图片')return /报价|价格|阶梯|表格|参数|版本|多少钱|清单|对比|图/.test(q);
  if(type==='数据图表')return /趋势|准确率|召回|统计|增长|数据|季度|对比|图/.test(q);
  if(type==='系统操作截图')return /配置|操作|界面|截图|怎么设|如何设|在哪|步骤|图/.test(q);
  return true;
 }
 function kb79RenderInlineImageTokens(html,allowedIds){
  const usedIds=new Set();
  let figNo=0;
  return String(html||'').replace(/\[\[IMG:([a-zA-Z0-9_-]+)\]\]/g,(_,imageId)=>{
   if(usedIds.has(imageId))return '';
   const asset=kb79ResolveAuthorizedImage(imageId,allowedIds);
   if(!asset)return '';
   usedIds.add(imageId);
   figNo++;
   const srcCaption=[asset.docName?'《'+asset.docName+'》':'',asset.location||''].filter(Boolean).join(' ');
   return '<figure class="kb79-answer-figure">'+
    '<button type="button" class="kb79-fig-btn" data-action="kb79-zoom" data-src="'+E(asset.src)+'" data-name="'+E(asset.name)+'" data-type="'+E(asset.imageType)+'" data-doc="'+E(asset.docName)+'" data-loc="'+E(asset.location)+'" title="点击放大查看原图">'+
     '<img src="'+E(asset.src)+'" alt="'+E(asset.description)+'">'+
     '<span class="kb79-fig-zoom-badge">⤢ 放大查看</span>'+
    '</button>'+
    '<figcaption><strong>图'+figNo+'：'+E(asset.description)+'</strong>'+(srcCaption?'<span>图片来源：'+E(srcCaption)+'</span>':'')+'</figcaption>'+
   '</figure>';
  });
 }

 kb22ChatSend=function(){
  const st=kb22ChatState(),q=String($('kb22ChatInput')?.value||'').trim();
  if(!q)return;
  const terms=kb24SearchTerms(q);
  const scoreFn=(title,text)=>terms.reduce((acc,t)=>acc+(String(title).includes(t)?4:0)+(String(text).includes(t)?2:0),0);
  const candidates=[];
  for(const d of activeDocs().filter(doc=>doc.state==='ready'&&!doc.deleted)){
   const slices=docSlicesV16(d).filter(s=>!s.deleted&&s.enabled!==false);
   for(const s of slices){
    const searchable=[s.sliceTitleV66||'',s.bodyV66||'',s.imageKnowledgeV79||'',s.text||''].join('\n');
    const sc=scoreFn(d.name+' '+(s.sliceTitleV66||''),searchable);
    if(sc>0)candidates.push({kind:'doc',source:d,slice:s,text:s.text||searchable,score:sc,title:d.name});
   }
  }
  if(kb21WikiEnabled()){
   for(const p of visiblePages().filter(pg=>pg.published&&livePage(pg)&&!pg.deleted)){
    const content=String(p.published.content||''),title=p.published.title;
    const sc=scoreFn(title,content);
    if(sc>0)candidates.push({kind:'wiki',source:p,slice:p.published,text:content,score:sc,title});
   }
  }
  candidates.sort((a,b)=>b.score-a.score);
  const dedup=[],seen=new Set();
  for(const item of candidates){
   const key=item.kind+'|'+item.source.id+'|'+(item.slice?.id||'');
   if(!seen.has(key)){seen.add(key);dedup.push(item);}
   if(dedup.length>=3)break;
  }
  let answer='';
  if(!dedup.length){
   answer='<p class="kb24-no-evidence">当前知识库没有检索到可以支持这个问题的有效内容，无法从现有资料中确认。</p>';
  }else{
   const allowedImageIds=new Set();
   const recalledImages=[];
   for(const hit of dedup){
    for(const img of (hit.slice?.imagesV61||[])){
     if(img?.id&&kb61SafeImage(img.src)&&!allowedImageIds.has(img.id)){
      allowedImageIds.add(img.id);
      recalledImages.push(img);
     }
    }
   }
   // Compose grounded answer using recalled slices/Wiki + model-emitted [[IMG:id]] tokens when visually helpful.
   const rawParts=[];
   const isProcurement=/采购|10万|十万|总经理/.test(q);
   const procHit=dedup.find(h=>h.slice?.imagesV61?.some(i=>i.id==='img-proc-flow'));
   if(isProcurement&&procHit){
    const cite=kb22ChatCitation(procHit.source,procHit.text,'doc',procHit.slice);
    const needFlow=kb79ShouldInsertImage(q,KB79_ASSETS['img-proc-flow']);
    rawParts.push('<p>根据《'+E(procHit.title)+'》，采购金额超过 10 万元时，需经部门负责人审核后，提交<strong>总经理审批</strong>；10 万元及以下由部门负责人审批通过。'+cite+'</p>');
    if(needFlow){
     rawParts.push('<p><strong>具体审批流程：</strong></p><ol class="kb79-steps"><li>业务部门提交采购申请。</li><li>部门负责人审核采购申请内容。</li><li>判断采购金额是否超过 10 万元。</li><li>超过 10 万元提交总经理审批；未超过则由部门负责人直接审批通过。</li></ol>');
     rawParts.push('[[IMG:img-proc-flow]]');
    }
   }else{
    const numerals=['一','二','三'];
    rawParts.push('<p class="kb24-intro">根据当前知识库最终召回的有效资料，整理答复如下：</p>');
    const emittedImages=new Set();
    dedup.forEach((hit,i)=>{
     const cite=kb22ChatCitation(hit.source,hit.text,hit.kind,hit.slice);
     const mainText=hit.slice?.bodyV66||kb24Excerpt(hit.text,260);
     const ikText=hit.slice?.imageKnowledgeV79||'';
     const summary=ikText&&!mainText.includes(ikText.slice(0,12))?(mainText+' '+ikText):mainText;
     const heading=hit.slice?.sliceTitleV66||hit.title;
     rawParts.push('<section class="kb24-answer-section"><h4>'+numerals[i]+'、'+E(heading)+'</h4><p>'+E(kb24Excerpt(summary,300))+' '+cite+'</p></section>');
     for(const img of (hit.slice?.imagesV61||[])){
      if(!emittedImages.has(img.id)&&kb79ShouldInsertImage(q,img)){
       emittedImages.add(img.id);
       rawParts.push('[[IMG:'+img.id+']]');
      }
     }
    });
   }
   answer=kb79RenderInlineImageTokens(rawParts.join(''),allowedImageIds);
  }
  st.messages.push({question:q,answer});
  {
   const curCfg=cfg13Normalize(kbConfig());
   const pathParts=[...(curCfg.documentRecall?['基础检索('+(curCfg.retrievalMode==='keyword'?'关键词':curCfg.retrievalMode==='vector'?'语义':'混合')+')']:[]),...(curCfg.wiki?['Wiki检索']:[]),...(curCfg.graph?['GraphRAG Local']:[]),...(curCfg.global?['GraphRAG Global']:[])];
   const retrievalPath=(pathParts.length?pathParts.join(' + '):'基础检索')+(curCfg.rerank?' → 统一重排':'');
   const recalledIds=dedup.map(h=>h.kind==='wiki'?'wiki:'+h.source.id:(h.slice?.id||h.source.id));
   const docVersions=dedup.map(h=>h.kind==='wiki'?('Wiki:'+h.title+'@v'+(h.source.published?.version||1)):(h.title+'@v'+(h.source.version||1)));
   S.retrievalLogsV81 ||= [];
   S.retrievalLogsV81.unshift({scene:'ai-chat',at:stamp(),kbId:S.currentKb,question:q,configVersion:'v'+cfgVersion(),retrievalPath,recalledIds,docVersions});
   S.retrievalLogsV81=S.retrievalLogsV81.slice(0,100);
   log('AI对话检索日志','配置 v'+cfgVersion()+' · 路径 '+retrievalPath+' · 召回ID '+(recalledIds.join(',')||'无')+' · 版本 '+(docVersions.join(' / ')||'无'));
  }
  st.input='';
  render();
  const stream=$('kb22Stream');
  if(stream)stream.scrollTop=stream.scrollHeight;
 };

 /* Add 3 lightweight demo question chips above the AI chat composer for one-click multimodal demonstration. */
 const KB79_CHAT_VIEW=kb22ChatView;
 kb22ChatView=function(){
  const host=document.createElement('div');
  host.innerHTML=KB79_CHAT_VIEW();
  const composer=host.querySelector('.kb22-chat-composer');
  if(composer&&!host.querySelector('.kb79-quick-prompts')){
   const prompts=[
    ['采购审批流程（触发按需插图）','采购金额超过10万元时，需要谁审批？具体审批流程是什么？'],
    ['仅问审批人（文字充分不插图）','采购超过10万元需要谁审批？'],
    ['报价阶梯与召回趋势（多图表）','产品报价阶梯和季度召回趋势如何？']
   ];
   composer.insertAdjacentHTML('beforebegin',
    '<div class="kb79-quick-prompts"><span class="kb79-qp-label">演示提问：</span>'+
    prompts.map(([label,q])=>'<button type="button" class="kb79-qp-btn" data-action="kb79-quick-ask" data-q="'+E(q)+'">'+E(label)+'</button>').join('')+
    '</div>'
   );
  }
  return host.innerHTML;
 };

 /* 13. Seed comprehensive pure-text + multimodal demo document & multimodal Wiki page. */
 function kb79SeedDemoData(kbid='kb-main'){
  if(!S.kbs.some(k=>k.id===kbid))return;
  const docId='kb79-procurement-demo-'+kbid;
  if(!S.docs.some(d=>d.id===docId)){
   const slices=[
    {
     id:docId+'-s01',ordinal:1,structuredV66:true,
     sliceTitleV66:'第一章 总则与适用范围',
     bodyV66:'为规范企业各类物资、软件及技术服务采购行为，保障采购过程公开透明与成本可控，特制定本制度。本制度适用于公司总部及各分支机构发起的日常运营采购、研发项目采购与信息化系统采购活动。',
     imagesV61:[],imageKnowledgeV79:'',sourceLocationV79:'第2页',
     enabled:true,deleted:false,recallCount:9
    },
    {
     id:docId+'-s02',ordinal:2,structuredV66:true,
     sliceTitleV66:'第三章 采购审批流程',
     bodyV66:'采购申请由业务部门发起，经部门负责人审核后，根据采购金额进入不同的审批流程。具体流程如下图所示。',
     imagesV61:[{...KB79_ASSETS['img-proc-flow'],docId,sliceId:docId+'-s02'}],
     imageKnowledgeV79:KB79_ASSETS['img-proc-flow'].defaultKnowledge,
     sourceLocationV79:'第8页',
     enabled:true,deleted:false,recallCount:16
    },
    {
     id:docId+'-s03',ordinal:3,structuredV66:true,
     sliceTitleV66:'第四章 授权报价与验收指标',
     bodyV66:'企业知识库平台采购按年度授权分档计价，并结合季度 Top-5 召回准确率作为项目上线验收与续约评估的核心量化依据。以下两张附表与趋势图供商务评审与交付验收核对。',
     imagesV61:[
      {...KB79_ASSETS['img-price-table'],docId,sliceId:docId+'-s03'},
      {...KB79_ASSETS['img-recall-chart'],docId,sliceId:docId+'-s03'}
     ],
     imageKnowledgeV79:KB79_ASSETS['img-price-table'].defaultKnowledge+'\n'+KB79_ASSETS['img-recall-chart'].defaultKnowledge,
     sourceLocationV79:'第12页',
     enabled:true,deleted:false,recallCount:21
    },
    {
     id:docId+'-s04',ordinal:4,structuredV66:true,
     sliceTitleV66:'第五章 检索与权限配置操作指引',
     bodyV66:'系统管理员在完成资料入库后，应核对基础检索通道与统一重排参数，确保内置元数据过滤仅作用于文档切片并启用合理的相关性阈值。界面配置示例如下。',
     imagesV61:[{...KB79_ASSETS['img-ui-config'],docId,sliceId:docId+'-s04'}],
     imageKnowledgeV79:KB79_ASSETS['img-ui-config'].defaultKnowledge,
     sourceLocationV79:'第15页',
     enabled:true,deleted:false,recallCount:11
    },
    {
     id:docId+'-s05',ordinal:5,structuredV66:true,
     sliceTitleV66:'附则 纸质合同扫描件条款（纯文字图片 OCR 还原）',
     bodyV66:'本条由纸质盖章扫描件经 OCR 文字识别直接还原为纯文本知识：采购合同正本一式两份，双方签字盖章后生效；履约验收合格后十五个工作日内办理结算付款。（注：纯文字扫描图片仅提取文本，不关联原图返回。）',
     imagesV61:[],imageKnowledgeV79:'',sourceLocationV79:'第19页',
     enabled:true,deleted:false,recallCount:6
    }
   ];
   for(const s of slices){
    s.text=[s.sliceTitleV66,s.bodyV66,s.imageKnowledgeV79].filter(Boolean).join('\n\n');
   }
   const fullText=slices.map(s=>s.text).join('\n\n');
   const record=doc(docId,'企业采购管理制度.pdf','public','ready',fullText,[],{
    kb:kbid,version:2,indexVersion:cfg13IndexVersion(kbid),source:'本地上传',sourceType:'document',
    updated:stamp(),chunks:slices.map(s=>s.text),fileEditKindV21:'slices',
    sliceRecordsV16:slices,recallCountV16:slices.reduce((n,s)=>n+s.recallCount,0),
    kb79Demo:true
   });
   metadataCaptureUploadV17(record,{actor:'孔祥钰',at:record.updated,fileName:record.name,fileType:'application/pdf'});
   S.docs.unshift(record);
   kb55Prepare(record);
   kb50Ensure(record,record,true);
  }
  const wikiId='wiki79-multimodal-'+kbid;
  if(!S.pages.some(p=>p.id===wikiId)){
   const wikiHtml='<h3>采购审批与图文知识入库规范</h3>'+
    '<p>企业采购审批与文档图文解析遵循统一闭环：高价值流程图与架构图在解析阶段提取图片知识并关联原图，切片与 Wiki 页面复用同一图片资源。</p>'+
    '<p><img src="'+KB79_ASSETS['img-proc-flow'].src+'" alt="采购审批流程图" data-image-id="img-proc-flow"></p>'+
    '<p>系统级图文解析、索引构建与前台按需渲染闭环如下图所示：</p>'+
    '<p><img src="'+KB79_ASSETS['img-wiki-arch'].src+'" alt="图文解析与按需渲染架构图" data-image-id="img-wiki-arch"></p>';
   const wikiText='采购审批与图文知识入库规范\n\n企业采购审批与文档图文解析遵循统一闭环：采购金额超过10万元时由部门负责人审核后提交总经理审批，10万元及以下由部门负责人审批通过。文档内高价值流程图与架构图自动提取图片知识并关联原图，AI回答按需输出图片ID经后端校验权限后由前端渲染原图。';
   S.pages.unshift({
    id:wikiId,kb:kbid,acl:'public',owner:'系统生成',history:[],draft:null,
    published:{
     title:'采购审批与图文知识入库规范',
     content:wikiText,
     richHtmlV61:wikiHtml,
     imagesV61:[
      {...KB79_ASSETS['img-proc-flow'],location:'Wiki 专题页'},
      {...KB79_ASSETS['img-wiki-arch'],location:'Wiki 专题页'}
     ],
     refs:[docId],refVersions:{[docId]:2},refIndexVersionsV16:{[docId]:cfg13IndexVersion(kbid)},
     categoryV15:'concept',version:2,at:stamp(),autoSourceV16:true
    }
   });
  }
  save();
 }
 kb79SeedDemoData('kb-main');
 if(S.currentKb&&S.currentKb!=='kb-main')kb79SeedDemoData(S.currentKb);

 /* 14. Global event listeners for Lightbox zoom, 重新提取, and Quick Demo Ask. */
 document.addEventListener('click',event=>{
  const closeBtn=event.target.closest?.('[data-action="kb79-lightbox-close"]');
  if(closeBtn||event.target?.id==='kb79Lightbox'){
   event.preventDefault();event.stopImmediatePropagation();kb79CloseLightbox();return;
  }
  const reextract=event.target.closest?.('[data-action="kb79-reextract"]');
  if(reextract){
   event.preventDefault();event.stopImmediatePropagation();
   const form=UI.kb66SliceForm,area=$('kb79ImageKnowledge');
   if(!form||!area)return;
   if(!form.images.length){toast('请先上传或关联至少一张图片后再提取。','info');return;}
   reextract.disabled=true;
   const prevText=reextract.textContent;
   reextract.textContent='提取中…';
   setTimeout(()=>{
    if($('kb79ImageKnowledge')){
     $('kb79ImageKnowledge').value=kb79SimulateExtract(form.images,$('kb54SliceContent')?.value||'');
     form._autoExtractedV79=true;
    }
    if(reextract.isConnected){reextract.disabled=false;reextract.textContent=prevText;}
    toast('已重新提取图片知识，可直接人工微调后保存。','success');
   },240);
   return;
  }
  const zoom=event.target.closest?.('[data-action="kb79-zoom"]');
  if(zoom){
   event.preventDefault();event.stopImmediatePropagation();
   kb79OpenLightbox({
    src:zoom.dataset.src||zoom.getAttribute('src')||'',
    name:zoom.dataset.name||zoom.getAttribute('alt')||'图片预览',
    imageType:zoom.dataset.type||'',
    docName:zoom.dataset.doc||'',
    location:zoom.dataset.loc||''
   });
   return;
  }
  const quick=event.target.closest?.('[data-action="kb79-quick-ask"]');
  if(quick){
   event.preventDefault();event.stopImmediatePropagation();
   const input=$('kb22ChatInput');
   if(input){input.value=quick.dataset.q||'';kb22ChatSend();}
   return;
  }
 },true);

 document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&document.getElementById('kb79Lightbox')){
   event.preventDefault();kb79CloseLightbox();
  }
 },true);
})();
