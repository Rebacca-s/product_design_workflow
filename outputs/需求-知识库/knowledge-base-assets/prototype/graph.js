/* KBGraph — dependency-free SVG graph explorer for the offline KB prototype. */
(function () {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  let instance = 0;
  const TYPES = {
    summary:  { label: '摘要', color: '#13a292', pale: '#e7f8f4', shape: 'page', icon: 'document' },
    entity:   { label: '实体', color: '#2d7df0', pale: '#edf5ff', shape: 'round', icon: 'product' },
    synthesis:{ label: '综合', color: '#4479c3', pale: '#edf4ff', shape: 'round', icon: 'wiki' },
    comparison:{ label: '对比', color: '#c27836', pale: '#fff3e6', shape: 'round', icon: 'comparison' },
    person:   { label: '人物', color: '#c27836', pale: '#fff3e6', shape: 'circle', icon: 'person' },
    product:  { label: '产品', color: '#2d7df0', pale: '#edf5ff', shape: 'round', icon: 'product' },
    concept:  { label: '概念', color: '#855ddd', pale: '#f3eeff', shape: 'hex', icon: 'concept' },
    document: { label: '资料', color: '#13a292', pale: '#e7f8f4', shape: 'page', icon: 'document' },
    wiki:     { label: 'Wiki', color: '#4479c3', pale: '#edf4ff', shape: 'round', icon: 'wiki' },
    group:    { label: '目录分支', color: '#7890aa', pale: '#f0f5fa', shape: 'round', icon: 'group' },
    team:     { label: '团队', color: '#d0629b', pale: '#fff0f7', shape: 'circle', icon: 'team' }
  };
  function s(tag, attrs, text) {
    const el = document.createElementNS(NS, tag);
    Object.entries(attrs || {}).forEach(([k, v]) => el.setAttribute(k, String(v)));
    if (text !== undefined) el.textContent = text;
    return el;
  }
  function html(tag, attrs, text) {
    const el = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => el.setAttribute(k, String(v)));
    if (text !== undefined) el.textContent = text;
    return el;
  }
  function styles() {
    if (document.getElementById('kbgraph-styles')) return;
    const el = document.createElement('style'); el.id = 'kbgraph-styles';
    el.textContent = `
      .kbg-wrap{position:relative;width:100%;height:100%;min-height:0;overflow:hidden;background:linear-gradient(145deg,#fbfdff 0%,#f6faff 65%,#f2f8ff 100%);border-radius:14px;isolation:isolate}
      .kbg-svg{display:block;width:100%;height:100%;min-height:0;touch-action:none;cursor:grab;outline:none;user-select:none;-webkit-user-select:none}
      .kbg-svg:focus-visible{box-shadow:inset 0 0 0 2px #3188ff;border-radius:14px}
      .kbg-svg.kbg-dragging{cursor:grabbing}
      .kbg-edge{cursor:default;pointer-events:none;outline:none;transition:opacity .18s}
      .kbg-edge .kbg-line{stroke:#bed1e6;stroke-width:1.35;fill:none;vector-effect:non-scaling-stroke;transition:stroke .18s,stroke-width .18s}
      .kbg-edge .kbg-hit{display:none}
      .kbg-edge .kbg-edge-label{fill:#71859f;font:500 10px -apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif;text-anchor:middle;paint-order:stroke;stroke:#f8fbff;stroke-width:5px;stroke-linejoin:round;opacity:0;pointer-events:none;transition:opacity .16s}
      .kbg-edge:hover .kbg-line,.kbg-edge:focus .kbg-line,.kbg-edge.kbg-active .kbg-line{stroke:#3e8bf5;stroke-width:2}
      .kbg-edge:hover .kbg-edge-label,.kbg-edge:focus .kbg-edge-label,.kbg-edge.kbg-active .kbg-edge-label{opacity:1;fill:#3974b7}
      .kbg-node{cursor:pointer;outline:none;transition:opacity .18s}
      .kbg-node .kbg-halo{opacity:0;transition:opacity .18s}
      .kbg-node .kbg-shape{stroke-width:1.4;filter:url(#kbg-shared-shadow);transition:stroke-width .18s}
      .kbg-node:hover .kbg-halo,.kbg-node:focus .kbg-halo,.kbg-node.kbg-selected .kbg-halo{opacity:1}
      .kbg-node:hover .kbg-shape,.kbg-node:focus .kbg-shape,.kbg-node.kbg-selected .kbg-shape{stroke-width:2.2}
      .kbg-node .kbg-label{font:600 12px -apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif;fill:#344963;text-anchor:middle;paint-order:stroke;stroke:#f8fbff;stroke-width:5px;stroke-linejoin:round;pointer-events:none}
      .kbg-node .kbg-subtitle{font:400 9px -apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif;fill:#8ba0b7;text-anchor:middle;paint-order:stroke;stroke:#f8fbff;stroke-width:4px;pointer-events:none}
      .kbg-node.kbg-muted{opacity:.25}.kbg-edge.kbg-muted{opacity:.16}
      .kbg-node.kbg-selected .kbg-label{fill:#1b6dd6}
      .kbg-node.kbg-context{opacity:.52}.kbg-edge.kbg-context{opacity:.28}
      .kbg-node.kbg-type-match .kbg-shape{stroke-width:2}.kbg-node.kbg-type-match .kbg-label{fill:#245d98}
      .kbg-empty{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:9px;pointer-events:none;color:#7c91ab;font:13px -apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC',sans-serif}
      .kbg-empty strong{font-size:15px;font-weight:600;color:#4b6481}
      .kbg-help{position:absolute;bottom:14px;right:16px;max-width:calc(100% - 32px);color:#93a3b8;background:rgba(251,253,255,.84);padding:6px 9px;border:1px solid #e9f0f8;border-radius:7px;font:10px -apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC',sans-serif;pointer-events:none;letter-spacing:.2px}
      .kbg-wrap [hidden]{display:none!important}
      @media(prefers-reduced-motion:reduce){.kbg-wrap *{transition:none!important}}
    `;
    document.head.appendChild(el);
  }
  function hash(t) { let n = 2166136261; for (const c of String(t)) { n ^= c.charCodeAt(0); n = Math.imul(n, 16777619); } return (n >>> 0) / 4294967295; }
  function icon(parent, type, color) {
    const g = s('g', { fill: 'none', stroke: color, 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'pointer-events': 'none' });
    const p = d => g.appendChild(s('path', { d }));
    if (type === 'person') {
      g.appendChild(s('circle', { cx: 0, cy: -5, r: 5 })); p('M-10 11c0-6 4-9 10-9s10 3 10 9');
    } else if (type === 'team') {
      g.appendChild(s('circle', { cx: -4, cy: -5, r: 4 })); g.appendChild(s('circle', { cx: 7, cy: -3, r: 3 })); p('M-13 10c0-6 4-8 9-8s9 2 9 8M7 3c5 0 8 2 8 7');
    } else if (type === 'document') {
      p('M-8-12H4l6 6v18H-8ZM4-12v6h6M-3 0h7M-3 5h7');
    } else if (type === 'group') {
      p('M-12-8H-3l3 4h12v15h-24Z');
    } else if (type === 'wiki') {
      p('M-12-9h9c2 0 3 1 3 3v17c0-2-2-3-4-3h-8ZM12-9H3C1-9 0-8 0-6v17c0-2 2-3 4-3h8ZM-8-3h4M4-3h4M-8 1h4M4 1h4');
    } else if (type === 'comparison') {
      p('M-11-10h8v20h-8ZM3-10h8v20H3ZM-8-5h2M-8 0h2M6-5h2M6 0h2M-2-2h4M0-4l2 2-2 2');
    } else if (type === 'product') {
      p('M0-12l11 6v12L0 12l-11-6V-6ZM-11-6 0 0l11-6M0 0v12M-5-9 6-3');
    } else {
      p('M0-10 10-4 6 8H-6L-10-4ZM0-10 0 2M-10-4 0 2 10-4M0 2-6 8M0 2 6 8');
      [[0,-10],[10,-4],[6,8],[-6,8],[-10,-4],[0,2]].forEach(([cx,cy]) => g.appendChild(s('circle',{cx,cy,r:1.8,fill:color,stroke:'none'})));
    }
    parent.appendChild(g);
  }
  function splitLabel(label) {
    const chars = Array.from(String(label || '未命名'));
    if (chars.length <= 12) return [chars.join('')];
    return [chars.slice(0, 12).join(''), chars.slice(12, 23).join('') + (chars.length > 23 ? '…' : '')];
  }
  function mount(container, opts) {
    styles(); opts = opts || {};
    if (typeof container === 'string') container = document.querySelector(container);
    if (!container) throw new Error('KBGraph.mount: container is required');
    const iid = 'kbg-' + (++instance);
    const wrap = html('div', { class: 'kbg-wrap' });
    const svg = s('svg', { class: 'kbg-svg', role: 'group', 'aria-label': '知识关联网络，可拖动和缩放。使用 Tab 选择节点，Enter 查看详情。', tabindex: 0 });
    const defs = s('defs');
    const pattern = s('pattern', { id: iid + '-grid', width: 22, height: 22, patternUnits: 'userSpaceOnUse' });
    pattern.appendChild(s('circle', { cx: 1, cy: 1, r: .75, fill: '#d9e6f4' })); defs.appendChild(pattern);
    [['normal','#bed1e6'],['active','#3e8bf5']].forEach(([name,color]) => {
      const m = s('marker', { id: iid + '-' + name, viewBox: '0 0 10 10', refX: 7, refY: 5, markerWidth: 5, markerHeight: 5, orient: 'auto', markerUnits: 'strokeWidth' });
      m.appendChild(s('path', { d: 'M1 1L8 5L1 9', fill: 'none', stroke: color, 'stroke-width': 1.35, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })); defs.appendChild(m);
    });
    const shadow = s('filter', { id: iid + '-shadow', x: '-50%', y: '-50%', width: '200%', height: '200%' });
    shadow.appendChild(s('feDropShadow', { dx: 0, dy: 3, stdDeviation: 3, 'flood-color': '#6592c6', 'flood-opacity': .10 })); defs.appendChild(shadow);
    svg.appendChild(defs);
    svg.appendChild(s('rect', { width: '100%', height: '100%', fill: 'url(#' + iid + '-grid)' }));
    const viewport = s('g'), edgeLayer = s('g'), nodeLayer = s('g');
    viewport.appendChild(edgeLayer); viewport.appendChild(nodeLayer); svg.appendChild(viewport); wrap.appendChild(svg);
    const empty = html('div', { class: 'kbg-empty', hidden: '' });
    empty.appendChild(html('strong', {}, '没有符合条件的关联节点'));
    empty.appendChild(html('span', {}, '调整类型或关键词筛选后重试'));
    wrap.appendChild(empty);
    wrap.appendChild(html('div', { class: 'kbg-help' }, '拖动浏览  ·  滚轮缩放  ·  点击节点查看详情'));
    container.replaceChildren(wrap);
    let width = 800, height = 480, nodes = [], edges = [], byId = new Map();
    let selected = opts.selectedId || null, selectedEdge = null;
    let scale = 1, tx = 0, ty = 0, pointer = null, suppressClickUntil = 0, destroyed = false;
    let firstSize = true;
    const reducedMotion=typeof window.matchMedia==='function'&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let paused=opts.paused===undefined?reducedMotion:!!opts.paused, frame=null, alpha=0, ticks=0, quiet=0, autoFit=true;
    const dynamic=opts.dynamic===true;
    const cleanup = [];
    function listen(target, name, fn, options) { target.addEventListener(name, fn, options); cleanup.push(() => target.removeEventListener(name, fn, options)); }
    function pos(event) { const r = svg.getBoundingClientRect(); return { x: event.clientX-r.left, y: event.clientY-r.top }; }
    function world(p) { return { x: (p.x-tx)/scale, y: (p.y-ty)/scale }; }
    function view() {
      viewport.setAttribute('transform', 'translate('+tx+' '+ty+') scale('+scale+')');
      // Graph geometry may be small in a dashboard preview. Keep labels in
      // screen pixels instead of shrinking their text together with the nodes.
      const showSubtitle = scale >= .63 && height >= 340;
      nodes.forEach(n => {
        if (!n._labelText) return;
        n._labelText.style.fontSize = (12/scale) + 'px';
        n._labelText.style.strokeWidth = (3/scale) + 'px';
        n._labelText.setAttribute('y', 25 + 16/scale);
        Array.from(n._labelText.children).forEach((line,i) => line.setAttribute('dy',i ? 16/scale : 0));
        n._subtitleText.style.fontSize = (9/scale) + 'px';
        n._subtitleText.style.strokeWidth = (3/scale) + 'px';
        n._subtitleText.style.display = showSubtitle ? '' : 'none';
        n._subtitleText.setAttribute('y',25+(16*n._labelLines+14)/scale);
      });
      edges.forEach(e => {
        e._label.style.fontSize = (10/scale) + 'px';
        e._label.style.strokeWidth = (4/scale) + 'px';
      });
      if (typeof opts.onZoom === 'function') opts.onZoom(scale);
    }
    function bounds(atScale) {
      if (!nodes.length) return { minX: -100, maxX: 100, minY: -100, maxY: 100 };
      const z=atScale||scale,subtitle=z>=.63&&height>=340;
      const halfWidth=n=>Math.max(36,(Math.max(...splitLabel(n.label).map(t=>Array.from(t).length))*6+5)/z);
      return {
        minX:Math.min(...nodes.map(n=>n.x-halfWidth(n))),
        maxX:Math.max(...nodes.map(n=>n.x+halfWidth(n))),
        minY:Math.min(...nodes.map(n=>n.y-37)),
        maxY:Math.max(...nodes.map(n=>n.y+25+(16*splitLabel(n.label).length+(subtitle?14:0)+5)/z))
      };
    }
    function reset() {
      if (destroyed) return;
      // Fit the actual label bounds at their constant screen size. A fixed
      // world-space margin would clip labels after inverse-scale compensation.
      let low=.24,high=1.22;
      for(let i=0;i<22;i++){
        const trial=(low+high)/2,b=bounds(trial);
        if((b.maxX-b.minX)*trial<=width-30&&(b.maxY-b.minY)*trial<=height-58-(Number(opts.topPadding)||0))low=trial;
        else high=trial;
      }
      scale=low;
      const b=bounds(scale);
      tx = width/2 - (b.minX+b.maxX)/2 * scale;
      ty = (height-22+(Number(opts.topPadding)||0))/2 - (b.minY+b.maxY)/2 * scale; view();
    }
    function zoomAt(factor, p) {
      if (destroyed) return;
      autoFit=false;
      const before = world(p), next = Math.max(.24, Math.min(2.6, scale*factor));
      scale = next; tx = p.x-before.x*scale; ty = p.y-before.y*scale; view();
    }
    function resize() {
      if (destroyed) return;
      const r = wrap.getBoundingClientRect();
      if (r.width < 10 || r.height < 10) return;
      const oldW = width, oldH = height; width = r.width; height = r.height;
      svg.setAttribute('viewBox', '0 0 '+width+' '+height);
      if (firstSize) { firstSize = false; reset(); }
      else { tx += (width-oldW)/2; ty += (height-oldH)/2; view(); }
    }
    function labelCollisionBoxes(zoom) {
      // Labels keep a 12px screen size while symbols zoom. Include the full
      // symbol + label footprint so springs cannot slide a label over a neighbor.
      const z=Math.max(.24,zoom||1),subtitle=z>=.63&&height>=340;
      return nodes.map(n=>{
        const lines=splitLabel(n.label),halfWidth=Math.max(34,(Math.max(...lines.map(t=>Array.from(t).length))*6+10)/z);
        const top=-34,bottom=25+(16*lines.length+(subtitle?14:0)+10)/z;
        return{halfWidth,halfHeight:(bottom-top)/2,offsetY:(bottom+top)/2};
      });
    }
    function applyLabelCollisions(force, zoom, strength) {
      const boxes=labelCollisionBoxes(zoom);
      for(let i=0;i<nodes.length;i++)for(let j=i+1;j<nodes.length;j++){
        const a=nodes[i],b=nodes[j],ra=boxes[i],rb=boxes[j],dx=a.x-b.x,dy=a.y+ra.offsetY-b.y-rb.offsetY;
        const overlapX=ra.halfWidth+rb.halfWidth-Math.abs(dx),overlapY=ra.halfHeight+rb.halfHeight-Math.abs(dy);
        if(overlapX<=0||overlapY<=0)continue;
        // Resolve on the shorter axis; spring topology still controls the
        // unconstrained direction, preserving the irregular network shape.
        if(overlapX<overlapY){const push=(dx===0?(hash(a.id+b.id)>.5?1:-1):Math.sign(dx))*Math.min(60,overlapX*strength);force[i].x+=push;force[j].x-=push;}
        else{const push=(dy===0?(hash(b.id+a.id)>.5?1:-1):Math.sign(dy))*Math.min(60,overlapY*strength);force[i].y+=push;force[j].y-=push;}
      }
    }
    function relaxLabelCollisions(iterations, strength, limit) {
      const boxes=labelCollisionBoxes(scale);let movement=0;
      for(let pass=0;pass<iterations;pass++)for(let i=0;i<nodes.length;i++)for(let j=i+1;j<nodes.length;j++){
        const a=nodes[i],b=nodes[j],ra=boxes[i],rb=boxes[j],dx=a.x-b.x,dy=a.y+ra.offsetY-b.y-rb.offsetY;
        const ox=ra.halfWidth+rb.halfWidth-Math.abs(dx),oy=ra.halfHeight+rb.halfHeight-Math.abs(dy);
        if(ox<=0||oy<=0)continue;
        const fixedA=a._pin||pointer?.node===a,fixedB=b._pin||pointer?.node===b;if(fixedA&&fixedB)continue;
        const axis=ox<oy?'x':'y',delta=axis==='x'?dx:dy,penetration=axis==='x'?ox:oy;
        const push=(delta===0?(hash(a.id+b.id)>.5?1:-1):Math.sign(delta))*Math.min(limit,penetration*strength);
        const shareA=fixedA?0:fixedB?1:.5,shareB=fixedB?0:fixedA?1:.5;
        a[axis]+=push*shareA;b[axis]-=push*shareB;movement=Math.max(movement,Math.abs(push));
      }
      return movement;
    }
    function layout(rawNodes, rawEdges) {
      const old = new Map(nodes.map(n=>[n.id,{x:n.x,y:n.y}]));
      nodes = (rawNodes || []).filter(n=>n && n.id != null).map((n,i)=>({ ...n, id:String(n.id), _i:i }));
      byId = new Map(nodes.map(n=>[n.id,n]));
      edges = (rawEdges || []).map((e,i)=>({ ...e, id:String(e.id == null ? 'edge-'+i : e.id), source:String(typeof e.source === 'object' ? e.source.id : e.source), target:String(typeof e.target === 'object' ? e.target.id : e.target) })).filter(e=>byId.has(e.source)&&byId.has(e.target));
      const deg = new Map(nodes.map(n=>[n.id,0]));
      edges.forEach(e=>{deg.set(e.source,deg.get(e.source)+1);deg.set(e.target,deg.get(e.target)+1);});
      const ordered = nodes.slice().sort((a,b)=>(deg.get(b.id)-deg.get(a.id))||a.id.localeCompare(b.id));
      const hub = ordered[0];
      const rank = new Map();
      if (hub) {
        rank.set(hub.id,0); const q=[hub.id];
        while(q.length){const id=q.shift();edges.forEach(e=>{const n=e.source===id?e.target:e.target===id?e.source:null;if(n&&!rank.has(n)){rank.set(n,rank.get(id)+1);q.push(n);}});}
      }
      const groups = new Map();
      nodes.forEach(n=>{const r=rank.has(n.id)?rank.get(n.id):3; if(!groups.has(r))groups.set(r,[]);groups.get(r).push(n);});
      groups.forEach((group,ring)=>group.forEach((n,i)=>{
        const prior=old.get(n.id), explicit=Number.isFinite(n.x)&&Number.isFinite(n.y);
        if(explicit){n._pin=opts.pinPositions!==false;return;}
        if(prior){n.x=prior.x;n.y=prior.y;n._old=true;return;}
        const angle=(i/group.length)*Math.PI*2-Math.PI/2+(ring%2)*.35;
        const radius=ring===0?0:160*ring+Math.max(0,group.length-7)*12;
        n.x=Math.cos(angle)*radius+(hash(n.id)-.5)*14;n.y=Math.sin(angle)*radius+(hash(n.id+'y')-.5)*14;
      }));
      // A deterministic, bounded force pass keeps labels apart without a runtime dependency.
      const steps = dynamic&&!paused?42:(nodes.length > 40 ? 150 : 230);
      for(let step=0;step<steps;step++){
        const force=nodes.map(()=>({x:0,y:0}));
        for(let i=0;i<nodes.length;i++) for(let j=i+1;j<nodes.length;j++){
          const a=nodes[i],b=nodes[j];let dx=a.x-b.x,dy=a.y-b.y;let d=Math.hypot(dx,dy);
          if(d<.1){dx=(hash(a.id+b.id)-.5)*5;dy=2;d=Math.hypot(dx,dy);}
          const collision=d<138?(138-d)*.75:0;
          const f=Math.min(15,8000/(d*d))+collision;
          force[i].x+=dx/d*f;force[i].y+=dy/d*f;force[j].x-=dx/d*f;force[j].y-=dy/d*f;
        }
        applyLabelCollisions(force,Math.min(scale,.9),.9);
        edges.forEach(e=>{
          if(e.source===e.target)return;const a=byId.get(e.source),b=byId.get(e.target),dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||1;
          const f=(d-176)*.035;
          force[a._i].x+=dx/d*f;force[a._i].y+=dy/d*f;force[b._i].x-=dx/d*f;force[b._i].y-=dy/d*f;
        });
        const cool=.85*(1-step/steps)+.09;
        nodes.forEach((n,i)=>{
          if(n._pin)return;
          // Very light centering avoids a sprawling graph while preserving neighborhoods.
          const fx=force[i].x-n.x*.0014,fy=force[i].y-n.y*.0014;
          n.x+=Math.max(-8,Math.min(8,fx))*cool;n.y+=Math.max(-8,Math.min(8,fy))*cool;
        });
      }
      // Preserve the free network shape, rotating the whole network to make better
      // use of a landscape work area. This does not encode directory levels.
      if(nodes.length>2&&!nodes.some(n=>n._pin)&&width>height*1.15){
        const spanX=Math.max(...nodes.map(n=>n.x))-Math.min(...nodes.map(n=>n.x));
        const spanY=Math.max(...nodes.map(n=>n.y))-Math.min(...nodes.map(n=>n.y));
        if(spanY>spanX*1.1)nodes.forEach(n=>{const x=n.x;n.x=n.y;n.y=-x;});
      }
      const pairs = new Map();
      edges.forEach(e=>{const k=[e.source,e.target].sort().join('|'); if(!pairs.has(k))pairs.set(k,[]);pairs.get(k).push(e);});
      pairs.forEach(group=>group.forEach((e,i)=>{e._bend=(i-(group.length-1)/2)*31;}));
    }
    function publishPositions(){if(typeof opts.onPositions==='function')opts.onPositions(nodes.map(n=>({id:n.id,x:n.x,y:n.y})));}
    function motionStatus(state){wrap.setAttribute('data-motion',state);if(typeof opts.onMotion==='function')opts.onMotion({paused,state});}
    function forceTick(){
      frame=null;if(destroyed||paused||!dynamic)return;
      const force=nodes.map(()=>({x:0,y:0}));
      for(let i=0;i<nodes.length;i++)for(let j=i+1;j<nodes.length;j++){
        const a=nodes[i],b=nodes[j];let dx=a.x-b.x,dy=a.y-b.y,d=Math.hypot(dx,dy);if(d<.2){dx=(hash(a.id+b.id)-.5)*8;dy=3;d=Math.hypot(dx,dy);}
        const f=Math.min(10,11500/(d*d))+(d<133?(133-d)*.34:0);force[i].x+=dx/d*f;force[i].y+=dy/d*f;force[j].x-=dx/d*f;force[j].y-=dy/d*f;
      }
      applyLabelCollisions(force,scale,2.4);
      edges.forEach(e=>{if(e.source===e.target)return;const a=byId.get(e.source),b=byId.get(e.target),dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||1,f=(d-180)*.024;force[a._i].x+=dx/d*f;force[a._i].y+=dy/d*f;force[b._i].x-=dx/d*f;force[b._i].y-=dy/d*f;});
      let movement=0;nodes.forEach((n,i)=>{if(n._pin||pointer?.node===n){n._vx=0;n._vy=0;return;}n._vx=((n._vx||0)+(force[i].x-n.x*.0015)*alpha)*.72;n._vy=((n._vy||0)+(force[i].y-n.y*.0015)*alpha)*.72;const dx=Math.max(-7,Math.min(7,n._vx)),dy=Math.max(-7,Math.min(7,n._vy));n.x+=dx;n.y+=dy;movement=Math.max(movement,Math.hypot(dx,dy));});
      movement=Math.max(movement,relaxLabelCollisions(2,.5,8));positions();ticks++;alpha=Math.max(.035,alpha*.982);quiet=movement<.075?quiet+1:0;
      if(autoFit&&ticks%16===0&&!pointer)reset();
      if((quiet>12||ticks>=320)&&!pointer){if(autoFit)reset();publishPositions();motionStatus('settled');return;}
      motionStatus('running');frame=requestAnimationFrame(forceTick);
    }
    function reheat(strength=.8){if(destroyed||paused||!dynamic||nodes.length<2){motionStatus(paused?'paused':'settled');return;}alpha=Math.max(alpha,strength);ticks=0;quiet=0;motionStatus('running');if(frame===null)frame=requestAnimationFrame(forceTick);}
    function setPaused(value){paused=!!value;if(paused){if(frame!==null&&typeof cancelAnimationFrame==='function')cancelAnimationFrame(frame);frame=null;publishPositions();motionStatus('paused');}else reheat(.7);return paused;}
    function edgeGeometry(e) {
      const a=byId.get(e.source),b=byId.get(e.target);
      if(a===b) return {d:'M'+(a.x+22)+' '+(a.y-16)+'C'+(a.x+99)+' '+(a.y-103)+' '+(a.x-99)+' '+(a.y-103)+' '+(a.x-22)+' '+(a.y-16),x:a.x,y:a.y-87};
      const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1,ux=dx/len,uy=dy/len;
      const start={x:a.x+ux*30,y:a.y+uy*30},end={x:b.x-ux*34,y:b.y-uy*34};
      // Reverse the curve sign for reversed edges, keeping parallel lines separate.
      const sign=e.source<e.target?1:-1;
      const bend=e._bend*sign;
      const cx=(start.x+end.x)/2-uy*bend,cy=(start.y+end.y)/2+ux*bend;
      return {d:'M'+start.x+' '+start.y+' Q'+cx+' '+cy+' '+end.x+' '+end.y,x:(start.x+2*cx+end.x)/4,y:(start.y+2*cy+end.y)/4-5};
    }
    function positions() {
      nodes.forEach(n=>{if(n._el)n._el.setAttribute('transform','translate('+n.x+' '+n.y+')');});
      edges.forEach(e=>{const geo=edgeGeometry(e);e._line.setAttribute('d',geo.d);e._hit.setAttribute('d',geo.d);e._label.setAttribute('x',geo.x);e._label.setAttribute('y',geo.y);});
    }
    function highlight() {
      const focusIds = new Set();
      if(selected && byId.has(selected)) {
        focusIds.add(selected); edges.forEach(e=>{if(e.source===selected)focusIds.add(e.target);if(e.target===selected)focusIds.add(e.source);});
      }
      if(selectedEdge){const e=edges.find(e=>e.id===selectedEdge);if(e){focusIds.add(e.source);focusIds.add(e.target);}}
      const categoryFocus=!focusIds.size&&opts.focusType&&opts.focusType!=='all';
      nodes.forEach(n=>{
        n._el.classList.toggle('kbg-context',!!categoryFocus&&n.type!==opts.focusType);
        n._el.classList.toggle('kbg-type-match',!!categoryFocus&&n.type===opts.focusType);
        n._el.classList.toggle('kbg-selected',n.id===selected);
        n._el.classList.toggle('kbg-muted',focusIds.size>0&&!focusIds.has(n.id));
        n._el.setAttribute('aria-pressed',n.id===selected?'true':'false');
      });
      edges.forEach(e=>{
        e._el.classList.toggle('kbg-context',!!categoryFocus&&byId.get(e.source)?.type!==opts.focusType&&byId.get(e.target)?.type!==opts.focusType);
        const active=e.id===selectedEdge||(selected&&(e.source===selected||e.target===selected));
        e._el.classList.toggle('kbg-active',!!active);
        e._el.classList.toggle('kbg-muted',focusIds.size>0&&!active);
        e._line.setAttribute('marker-end','url(#'+iid+'-'+(active?'active':'normal')+')');
        e._el.setAttribute('aria-pressed',e.id===selectedEdge?'true':'false');
      });
    }
    function draw() {
      edgeLayer.replaceChildren();nodeLayer.replaceChildren();
      empty.hidden=nodes.length>0;
      edges.forEach(e=>{
        const a=byId.get(e.source),b=byId.get(e.target);
        const g=s('g',{class:'kbg-edge','data-edge':e.id,'aria-hidden':'true'});
        const line=s('path',{class:'kbg-line','marker-end':'url(#'+iid+'-normal)'}),hit=s('path',{class:'kbg-hit'}),label=s('text',{class:'kbg-edge-label'},e.label||'关联');
        g.appendChild(line);g.appendChild(hit);g.appendChild(label);edgeLayer.appendChild(g);
        e._el=g;e._line=line;e._hit=hit;e._label=label;
      });
      nodes.forEach(n=>{
        const t=TYPES[n.type]||TYPES.concept;
        const g=s('g',{class:'kbg-node','data-node':n.id,tabindex:0,role:'button','aria-label':(n.label||'未命名')+'，'+t.label+'，点击查看详情'});
        g.appendChild(s('title',{},(n.label||'未命名')+' · '+t.label+(n.subtitle?'\n'+n.subtitle:'')));
        g.appendChild(s('circle',{class:'kbg-halo',cx:0,cy:0,r:36,fill:t.pale,stroke:t.color,'stroke-opacity':.17,'stroke-width':1}));
        let shape;
        if(t.shape==='circle')shape=s('circle',{cx:0,cy:0,r:25});
        else if(t.shape==='hex')shape=s('path',{d:'M0-28 24-14 24 14 0 28-24 14-24-14Z'});
        else if(t.shape==='page')shape=s('path',{d:'M-18-25H10L23-12V21Q23 25 19 25H-18Q-23 25-23 20V-20Q-23-25-18-25Z'});
        else shape=s('rect',{x:-25,y:-25,width:50,height:50,rx:n.type==='wiki'?12:15});
        shape.setAttribute('class','kbg-shape');shape.setAttribute('fill',t.pale);shape.setAttribute('stroke',t.color);shape.style.filter='url(#'+iid+'-shadow)';g.appendChild(shape);
        icon(g,t.icon,t.color);
        const lines=splitLabel(n.label),label=s('text',{class:'kbg-label',y:44});
        lines.forEach((l,i)=>label.appendChild(s('tspan',{x:0,dy:i?16:0},l)));g.appendChild(label);
        const subtitle=s('text',{class:'kbg-subtitle',x:0,y:lines.length===1?59:75},t.label);g.appendChild(subtitle);
        n._labelText=label;n._subtitleText=subtitle;n._labelLines=lines.length;
        nodeLayer.appendChild(g);n._el=g;
      });
      positions();highlight();
    }
    function publicNode(n) { const out={};Object.keys(n).forEach(k=>{if(!k.startsWith('_'))out[k]=n[k];});return out; }
    function publicEdge(e) { const out={};Object.keys(e).forEach(k=>{if(!k.startsWith('_'))out[k]=e[k];});return out; }
    function selectTarget(target) {
      const ng=target.closest&&target.closest('[data-node]');
      if(ng){const n=byId.get(ng.getAttribute('data-node'));if(n){selected=n.id;selectedEdge=null;highlight();if(typeof opts.onNode==='function')opts.onNode(publicNode(n));}}
    }
    listen(svg,'click',event=>{if(Date.now()<suppressClickUntil){event.preventDefault();return;}selectTarget(event.target);});
    listen(svg,'keydown',event=>{
      if(event.key==='Enter'||event.key===' '){const t=event.target;if(t.closest('[data-node]')){event.preventDefault();selectTarget(t);}}
      else if(event.target===svg&&(event.key==='+'||event.key==='=')){event.preventDefault();zoomAt(1.2,{x:width/2,y:height/2});}
      else if(event.target===svg&&event.key==='-'){event.preventDefault();zoomAt(1/1.2,{x:width/2,y:height/2});}
      else if(event.target===svg&&event.key==='0'){event.preventDefault();reset();}
      else if(event.target===svg&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)){event.preventDefault();autoFit=false;tx+=event.key==='ArrowLeft'?35:event.key==='ArrowRight'?-35:0;ty+=event.key==='ArrowUp'?35:event.key==='ArrowDown'?-35:0;view();}
    });
    listen(svg,'wheel',event=>{autoFit=false;event.preventDefault();zoomAt(Math.exp(-event.deltaY*.0016),pos(event));},{passive:false});
    listen(svg,'pointerdown',event=>{
      if(event.button!==0)return;
      autoFit=false;const p=pos(event),g=event.target.closest&&event.target.closest('[data-node]');
      const node=g?byId.get(g.getAttribute('data-node')):null;
      const w=world(p);
      pointer={id:event.pointerId,x:p.x,y:p.y,tx,ty,node,nodeX:node?node.x:0,nodeY:node?node.y:0,wx:w.x,wy:w.y,moved:false,target:event.target};
      try{svg.setPointerCapture(event.pointerId);}catch(_e){}
    });
    listen(svg,'pointermove',event=>{
      if(!pointer||event.pointerId!==pointer.id)return;
      const p=pos(event),dx=p.x-pointer.x,dy=p.y-pointer.y;
      if(!pointer.moved&&Math.hypot(dx,dy)>4){pointer.moved=true;svg.classList.add('kbg-dragging');}
      if(!pointer.moved)return;
      if(pointer.node){pointer.node.x=pointer.nodeX+dx/scale;pointer.node.y=pointer.nodeY+dy/scale;pointer.node._vx=0;pointer.node._vy=0;positions();if(!paused)reheat(.8);}
      else{tx=pointer.tx+dx;ty=pointer.ty+dy;view();}
    });
    function pointerEnd(event) {
      if(!pointer||event.pointerId!==pointer.id)return;
      // Pointer capture retargets the browser's click to the SVG. Select using
      // the original target and suppress the subsequent native click once.
      if(!pointer.moved&&event.type==='pointerup')selectTarget(pointer.target);
      suppressClickUntil=Date.now()+350;
      try{svg.releasePointerCapture(event.pointerId);}catch(_e){}
      const draggedNode=pointer.node&&pointer.moved;pointer=null;svg.classList.remove('kbg-dragging');if(draggedNode){publishPositions();reheat(.8);}
    }
    listen(svg,'pointerup',pointerEnd);listen(svg,'pointercancel',pointerEnd);
    listen(svg,'lostpointercapture',event=>{if(pointer&&pointer.id===event.pointerId){pointer=null;svg.classList.remove('kbg-dragging');}});
    let observer;
    if(typeof ResizeObserver!=='undefined'){observer=new ResizeObserver(resize);observer.observe(wrap);}else listen(window,'resize',resize);
    function setData(rawNodes,rawEdges){if(destroyed)return;layout(rawNodes,rawEdges);if(!byId.has(selected))selected=null;if(!edges.some(e=>e.id===selectedEdge))selectedEdge=null;draw();resize();reset();if(nodes.length>2){for(let pass=0;pass<6;pass++){relaxLabelCollisions(14,.9,36);positions();reset();}}autoFit=true;reheat(.85);}
    function focus(id){if(destroyed)return;autoFit=false;const n=byId.get(String(id));if(!n)return;selected=n.id;selectedEdge=null;scale=Math.min(1.6,Math.max(.9,scale));tx=width/2-n.x*scale;ty=(height-45)/2-n.y*scale;view();highlight();}
    setData(opts.nodes||[],opts.edges||[]);
    return {
      destroy(){if(destroyed)return;publishPositions();destroyed=true;if(frame!==null&&typeof cancelAnimationFrame==='function')cancelAnimationFrame(frame);frame=null;if(observer)observer.disconnect();cleanup.forEach(fn=>fn());wrap.remove();nodes=[];edges=[];byId.clear();},
      setData,
      zoomBy(factor){if(Number.isFinite(factor)&&factor>0)zoomAt(factor,{x:width/2,y:height/2});},
      reset,
      focus,
      setPaused,
      reheat,
      getMotionState(){return {paused,state:wrap.getAttribute('data-motion')||'settled'};},
      getPositions(){return nodes.map(n=>({id:n.id,x:n.x,y:n.y}));}
    };
  }
  window.KBGraph = { mount };
})();
