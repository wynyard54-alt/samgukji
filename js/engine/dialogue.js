const RenewalPortraits = (() => {
  const ids = {
    관우:'gwanwoo', 장료:'jangryo', 장합:'janghap', 감녕:'gamnyeong', 조운:'jowoon', 주태:'jutae',
    장비:'jangbi', 유비:'yubi',
    여포:'yeopo', 고순:'gosun', 장패:'jangpae', 송헌:'songheon', 진궁:'jingung', 한윤:'hanyun', 진규:'jingyu', 이숙:'isuk',
    공손찬:'gongsonchan', 원소:'wonso', 손견:'songyeon',
    곽가:'gwakga', 순욱:'sunuk', 원술:'wonsul', 손책:'sonchaek',
    조조:'jojo', 화웅:'hwaung', 도겸:'dogyeom',
    미축:'michuk', 미방:'mibang', 동탁:'dongtak', 허저:'heojeo', 마대:'madae',
  };
  function url(id) {
    const revisions = {
      yeopo:5, gosun:2, jangpae:2, jojo:3, jangryo:3, janghap:2, gamnyeong:2, jowoon:2, jutae:2,
      gwakga:2, sunuk:2, wonsul:2, sonchaek:2,
    };
    const revision = revisions[id] ? `?v=${revisions[id]}` : '';
    return Object.values(ids).includes(id) ? `assets/ui/renewal/portraits/${id}.webp${revision}` : '';
  }
  function set(img, id) {
    const src = url(id);
    img.classList.toggle('hidden', !src);
    if (src && img.getAttribute('src') !== src) img.src = src;
    if (!src) img.removeAttribute('src');
    return !!src;
  }
  return {url,set,forSpeaker:(img,name) => set(img,ids[name?.trim().replace(/\(\?\)$/, '')])};
})();

const CoalitionMap = (() => {
  const map = document.getElementById('coalition-map');
  const markers = document.getElementById('coalition-markers');
  const ns = 'http://www.w3.org/2000/svg';
  let frame;
  const flagColors = {
    wonsul:'#ff68b0', yubi:'#29ed54', jojo:'#308aff',
    yeopo:'#282328', wonso:'#ffdf27', gongsonchan:'#ff861e',
  };
  const armies = [
    ['wonso','nampi',[58,30.8],[57.1,32.5],[54.9,31.8],null],
    ['jojo','bogyang',[63,32.6],[59,35.3],[56,34.8],null],
    ['gongsonchan','gye',[62.8,24],[59.1,29.4],[52.7,28.9],null],
    ['songgyeon',[55.5,37.6],[56.4,37.8],[57.6,38],[53.8,37.5],[58.9,44.8]],
    ['wonsul','wan',[58.2,41.7],[60.5,41],[55.3,40.6],null],
    ['dongtak','nakyang',[51,32.7],[53,32.8],null,null],
  ];
  // 전선 좌표는 보이는 성의 위치를 기준으로 잡고, 표기가 없는 지명은 인근 육지에 둔다.
  const nangyaFronts = [
    ['서주','장훈','여포',[73.9,37.1],[74.9,40.5]],
    ['소패','교유','고순','sopae',[69.4,39.3]],
    ['기도','진기','진궁',[72.0,32.3],[71.6,35.0]],
    ['낭야','뇌박','장료·장패','nangya',[76.8,38.5]],
    ['갈석','진란','송헌·위속',[76.9,29.5],[76.1,32.1]],
    ['하비','한섬',null,'habi',[72.5,40.3]],
    ['준산','양봉',null,[66.2,39.4],[66.2,41.4]],
  ];

  function point(id) {
    const {x,y} = WORLDMAP_LOCATIONS.find(loc => loc.id === id);
    return [x,y];
  }
  function add(tag, attrs, parent) {
    const el = document.createElementNS(ns, tag);
    for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
    parent.appendChild(el);
    return el;
  }
  function landmark(name, [x,y]) {
    const group = add('g',{transform:`translate(${x*10} ${y*7.5})`},markers);
    add('rect',{x:-2,y:-2,width:4,height:4,fill:'#f6d398'},group);
    add('text',{y:11,'text-anchor':'middle'},group).textContent = name;
  }

  function token(faction, name, route, compact = false, facingLeft = false) {
    const group = add('g',{},markers);
    const marker = compact ? add('g',{transform:'scale(.72)'},group) : group;
    add('ellipse',{cx:0,cy:0,rx:6,ry:2.8,fill:'#705333',stroke:'#edc994'},marker);
    const banner = add('g',{},marker);
    add('path',{d:'M0 0V-19',stroke:'#f2cf91','stroke-width':1.5},banner);
    const flag = add('path',{d:'M0 -19L13 -18L10 -14L13 -10L0 -11Z',
      fill:flagColors[faction] || WORLDMAP_FACTION_COLORS[faction],
      stroke:faction === 'yeopo' ? '#f2cf91' : '#261e19','stroke-width':.7},banner);
    add('text',{x:facingLeft?-3:15,y:-12,'text-anchor':facingLeft?'end':'start'},marker).textContent = name;
    return {group,route,banner,flag};
  }

  function epilogueMarches(beat) {
    const home = point('habi'), sopae = point('sopae'), sujun = point('sujun');
    const blockade = [70.9,38.8], retreatFrom = [73.9,37.1];
    if (beat !== 'north' && beat !== 'gangdong') {
      landmark('하비',home);
      landmark('소패',sopae);
      landmark('수춘',sujun);
    }
    const pieces = [];
    const campaignLink = (d,color,attrs = {}) => add('path',{
      d,fill:'none',stroke:color,'stroke-width':1.7,...attrs,
    },markers);
    const pactRoute = 'M621 284 Q660 260 696 266';
    const addPiece = (faction,name,route,opts = {}) => {
      pieces.push({...token(faction,name,route,true,!!opts.left),...opts});
    };
    if (beat === 'collapse') {
      landmark('낭야',point('nangya'));
      for (const [,enemy,,,approach] of nangyaFronts) {
        const turncoat = enemy === '한섬' || enemy === '양봉';
        addPiece('wonsul',enemy,[approach,approach],{
          turncoat,rout:!turncoat,left:enemy !== '한섬',
        });
      }
      addPiece('yeopo','여포군',[home,home]);
    } else if (beat === 'blockade' || beat === 'retreat') {
      landmark('서주 방면',retreatFrom);
      addPiece('yubi','관우',beat === 'blockade' ? [sopae,[70.1,37.0],blockade] : [blockade,blockade],{left:true});
      addPiece('wonsul','원술군',beat === 'blockade'
        ? [retreatFrom,retreatFrom] : [retreatFrom,[71.5,38.6],[71.6,40.3],sujun]);
    } else if (beat === 'dispersal') {
      for (const [faction,city,start] of [
        ['jojo','heochang',[68.2,40.5]],['sunce','geoneop',[72.5,44.8]],
        ['yeopo','habi',[72.2,41.5]],['yubi','sopae',[69.1,40.6]],
      ]) {
        const alliance = add('line',{x1:sujun[0]*10,y1:sujun[1]*7.5,stroke:'#f3d89b',
          'stroke-width':1.3,'stroke-dasharray':'4 3'},markers);
        addPiece(faction,WORLDMAP_FACTION_NAMES[faction],[start,point(city)],{left:faction==='jojo',alliance});
      }
    } else if (beat === 'north') {
      const eop = point('eop'), gye = point('gye');
      landmark('업',eop);
      landmark('계',gye);
      landmark('소패',sopae);
      landmark('하비',home);
      addPiece('wonso','원소',[eop,[gye[0]-1.1,gye[1]+2]],{left:true});
      addPiece('gongsonchan','공손찬',[gye,gye]);
    } else if (beat === 'pact') {
      const capital = point('heochang');
      landmark('허도',capital);
      addPiece('jojo','조조',[capital,capital],{left:true});
      const pact = campaignLink(pactRoute,'#f3d89b',{pathLength:1,'stroke-dasharray':1});
      addPiece('jojo','사자',[capital,[65.7,36.8],[69.3,36.0]],{pact});
      addPiece('yubi','유비',[[70.1,34.5],[70.1,34.5]]);
      addPiece('yeopo','여포',[[73.8,37.7],[73.8,37.7]]);
    } else if (beat === 'discovery') {
      const capital = point('heochang');
      landmark('허도',capital);
      campaignLink(pactRoute,'#f3d89b');
      const tension = campaignLink('M701 269 L711 273 M720 277 L729 281','#ff9970',
        {'stroke-dasharray':'3 2'});
      addPiece('jojo','조조',[capital,capital],{left:true});
      addPiece('yubi','유비',[[69.5,34.5],[69.5,34.5]],{left:true});
      const alarm = add('circle',{cx:home[0]*10,cy:home[1]*7.5,r:12,fill:'none',
        stroke:'#ff9970','stroke-width':2},markers);
      addPiece('yeopo','여포',[home,home],{alarm,tension});
    } else if (beat === 'gangdong') {
      const geoneop = point('geoneop'), hoegye = point('hoegye');
      landmark('하비',home);
      landmark('수춘',sujun);
      landmark('건업',geoneop);
      landmark('회계',hoegye);
      landmark('강동',[77.5,55.2]);
      addPiece('sunce','손책',[[geoneop[0],geoneop[1]+.8],[79.8,51.2],[hoegye[0],hoegye[1]-.9]],{left:true});
    }
    return pieces;
  }

  function show(beat, nangyaBeat) {
    cancelAnimationFrame(frame);
    map.toggleAttribute('hidden', beat == null && !nangyaBeat);
    markers.replaceChildren();
    if (beat == null && !nangyaBeat) return;
    const march = nangyaBeat?.replace(/_hold$/,'');
    const viewBox = march === 'north' ? '600 64 208 226'
      : march === 'gangdong' ? '652 255 203 179'
      : nangyaBeat ? '585 194 279 171' : '390 66 420 294';
    map.setAttribute('viewBox',viewBox);
    map.classList.toggle('nangya-campaign',!!nangyaBeat);
    const actors = [];
    if (nangyaBeat && !['invasion','defense'].includes(nangyaBeat)) {
      actors.push(...epilogueMarches(march));
    } else if (nangyaBeat) {
      const sujun = point('sujun');
      const habi = point('habi');
      landmark('수춘',sujun);
      for (const [name,enemy,ally,site,approach] of nangyaFronts) {
        const front = typeof site === 'string' ? point(site) : site;
        landmark(name,front);
        if (nangyaBeat === 'invasion') {
          const staging = [approach[0],(sujun[1]+approach[1])/2];
          actors.push(token('wonsul',enemy,[sujun,staging,approach],true,true));
        } else {
          actors.push(token('wonsul',enemy,[approach,approach],true,true));
          if (ally) {
            const defense = [front[0],front[1]-.55];
            actors.push(token('yeopo',ally,[habi,defense],true));
          }
        }
      }
    } else {
      for (const id of ['jangan','nakyang','hogwan']) {
        landmark(WORLDMAP_LOCATIONS.find(loc => loc.id === id).name,point(id));
      }
      for (const [faction,origin,via,gate,capital,destination] of armies) {
        const start = Array.isArray(origin) ? origin : point(origin);
        const west = point('jangan');
        const marches = faction === 'dongtak'
          ? [[gate,gate],[gate,via,west],[west,west],[west,west]]
          : [[start,via,gate],[gate,capital],[capital,via,destination || start],[destination || start,destination || start]];
        actors.push(token(faction,WORLDMAP_FACTION_NAMES[faction],marches[beat]));
      }
    }
    const startTime = performance.now();
    const duration = beat === 3 || nangyaBeat?.endsWith('_hold') || matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : nangyaBeat ? 2350 : 1650;
    function update(now) {
      const t = duration ? Math.min(1,(now-startTime)/duration) : 1;
      for (const {group,route,banner,flag,turncoat,rout,alarm,alliance,pact,tension} of actors) {
        const progress = t*t*(3-2*t)*(route.length-1);
        const index = Math.min(route.length-2,Math.floor(progress));
        const [x,y] = route[index].map((value,axis) => value+(route[index+1][axis]-value)*(progress-index));
        group.setAttribute('transform',`translate(${x*10} ${y*7.5})`);
        if (alliance) {
          alliance.setAttribute('x2',x*10);
          alliance.setAttribute('y2',y*7.5);
          alliance.setAttribute('opacity',Math.max(0,1-t*1.7));
        }
        if (pact) pact.setAttribute('stroke-dashoffset',1-t);
        if (tension) tension.setAttribute('opacity',Math.min(1,t*2));
        if (turncoat && t >= .26) flag.setAttribute('fill','#fff');
        if (rout) {
          const fall = Math.min(1,Math.max(0,(t-.32)/.35));
          banner.setAttribute('transform',`rotate(${-82*fall*fall})`);
        }
        if (alarm) {
          alarm.setAttribute('r',9+5*Math.sin(t*Math.PI*2)**2);
          alarm.setAttribute('opacity',.55+.4*Math.sin(t*Math.PI*2)**2);
        }
      }
      if (t < 1) frame = requestAnimationFrame(update);
    }
    update(startTime);
  }
  return {show};
})();

// Feather only the visible edges of contained illustrations that meet the blurred fill.
for (const id of ['chapter-preview-art', 'scene-illustration-img']) {
  const image = document.getElementById(id);
  const frame = image.parentElement;
  const updateEdgeFade = () => {
    const { clientWidth: width, clientHeight: height, naturalWidth, naturalHeight } = image;
    if (!width || !height || !naturalWidth || !naturalHeight) return;
    const scale = Math.min(width / naturalWidth, height / naturalHeight);
    const artworkWidth = naturalWidth * scale;
    const artworkHeight = naturalHeight * scale;
    const masks = [];
    const edgeFade = (direction, inset) => {
      const edge = Math.max(0, inset);
      return `linear-gradient(${direction}, transparent ${edge}px, #000 ${edge + 6}px, #000 calc(100% - ${edge + 6}px), transparent calc(100% - ${edge}px))`;
    };
    if (frame.clientWidth - artworkWidth > 1) masks.push(edgeFade('to right', (width - artworkWidth) / 2));
    if (frame.clientHeight - artworkHeight > 1) masks.push(edgeFade('to bottom', (height - artworkHeight) / 2));
    image.style.maskImage = masks.join(', ');
    image.style.maskComposite = masks.length > 1 ? 'intersect' : '';
  };
  image.addEventListener('load', updateEdgeFade);
  const observer = new ResizeObserver(updateEdgeFade);
  observer.observe(image);
  observer.observe(frame);
}

const Dialogue = (function () {
  const box = document.getElementById('dialogue-box');
  const portrait = document.getElementById('dialogue-portrait');
  const nameEl = document.getElementById('dialogue-name');
  const textEl = document.getElementById('dialogue-text');
  const optionsEl = document.getElementById('dialogue-options');
  const nextHint = document.getElementById('dialogue-next');
  const viewport = document.getElementById('explore-viewport');
  const sceneEl = document.getElementById('scene-illustration');
  const sceneImg = document.getElementById('scene-illustration-img');

  let queue = [];
  let idx = 0;
  let onDone = null;
  let onLine = null;
  let active = false;
  let autoLocked = false; // line.holdMs로 자동 노출 중인 대사는 클릭/Enter로 넘길 수 없게 막는다
  let autoTimer = null;
  const FADE_MS = 500;

  // 기록(로그) 버튼에서 다시 볼 수 있도록, 실제로 화면에 표시된 대사를 순서대로 남겨둔다.
  const history = [];
  const HISTORY_MAX = 50;
  function recordHistory(line) {
    history.push({ speaker: line.speaker, text: line.text });
    if (history.length > HISTORY_MAX) history.shift();
  }

  function show(lines, cb, onRenderLine) {
    queue = lines;
    idx = 0;
    onDone = cb || null;
    onLine = onRenderLine;
    active = true;
    clearAutoTimer();
    autoLocked = false;
    box.classList.remove('hidden', 'fading');
    if (sceneEl) sceneEl.classList.remove('fading');
    render();
  }

  function clearAutoTimer() {
    if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; }
  }

  // 특정 대사 구간 동안에는 지도 대신 컷신 삽화를 보여준다 (line.scene에 이미지 경로가 있을 때만).
  // <img>는 src를 새로 지정해도 새 그림이 디코딩되기 전까지는 화면에 이전
  // 그림을 그대로 띄우고 있는다 - 그래서 여기서 컨테이너를 먼저 열어버리면
  // 새 그림이 뜨기 전 짧은 순간 "그 전 장면(심지어 훨씬 이전 장면)"이
  // 잘못 보이는 문제가 있었다(예: 도원결의 삽화 뒤 독우매질 삽화로 넘어갈 때
  // 도원결의 그림이 한 프레임 남아 있다가 바뀜). 새 그림이 실제로 준비된
  // 뒤(onload)에만 컨테이너를 열어 이 틈을 없앤다. 같은 그림을 재사용하는
  // 연속된 줄(예: 원문사극 준비 컷 5줄)은 다시 불러올 필요가 없으니 그대로 둔다.
  function setScene(src) {
    if (!sceneEl) return;
    if (src) {
      if (viewport) viewport.classList.add('scene-active');
      if (sceneImg.getAttribute('src') === src && sceneImg.complete && sceneImg.naturalWidth) {
        sceneEl.classList.remove('hidden');
        return;
      }
      sceneEl.classList.add('hidden');
      sceneImg.onload = () => {
        sceneEl.style.setProperty('--illustration-fill', `url(${JSON.stringify(sceneImg.src)})`);
        sceneEl.classList.remove('hidden');
      };
      sceneImg.onerror = () => { viewport?.classList.remove('scene-active'); };
      sceneImg.src = src;
    } else {
      sceneImg.onload = sceneImg.onerror = null;
      sceneEl.classList.add('hidden');
      if (viewport) viewport.classList.remove('scene-active');
    }
  }

  // holdMs 대사가 페이드아웃(opacity:0)까지 끝낸 뒤 다음 줄로 넘어갈 때, 그냥
  // classList.remove('fading')만 하면 opacity:0 -> 1로 값이 바뀌는 것 자체가
  // 같은 transition:opacity 규칙을 다시 타서 새 삽화가 순간적으로 나타나지
  // 않고 또 500ms에 걸쳐 서서히 나타나 버린다(의도한 holdMs보다 훨씬 길게
  // 화면이 어두운 상태로 남는 "이중 페이드" 버그). transition을 잠깐 꺼서
  // 다음 줄은 항상 즉시 100% 불투명하게 나타나게 하고, 그 다음 이 줄
  // 자신이 holdMs로 다시 페이드아웃할 때만 transition이 정상 작동하게 한다.
  function snapVisible(el) {
    if (!el) return;
    el.classList.add('no-transition');
    el.classList.remove('fading');
    void el.offsetWidth; // 강제 리플로우로 transition:none을 실제로 적용시킨 뒤에 클래스를 뗀다.
    el.classList.remove('no-transition');
  }

  function render() {
    const line = queue[idx];
    const currentQueue = queue, currentIndex = idx;
    const nextScene = queue.slice(idx+1).find(entry=>entry.scene && entry.scene!==line.scene)?.scene;
    const artwork = SceneAssets.wait([line.scene]);
    const map = MapView.mediaReady;
    SceneAssets.warm([nextScene]);
    if (!artwork && !map) { renderLine(line); return; }
    autoLocked = true;
    Promise.all([artwork,map]).then(()=>{
      if (active && queue===currentQueue && idx===currentIndex) renderLine(line);
    });
  }

  function renderLine(line) {
    const pictured = RenewalPortraits.forSpeaker(portrait,line.speaker);
    box.classList.toggle('with-portrait',pictured);
    nameEl.textContent = line.speaker;
    nameEl.dataset.kind = line.speaker === '내레이션' ? 'narration' : 'speech';
    textEl.textContent = line.text;
    recordHistory(line);
    optionsEl.hidden = !line.choices?.length;
    optionsEl.replaceChildren();
    for (const choice of line.choices || []) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = choice.label;
      button.onclick = event => {
        event.stopPropagation();
        close(choice.cb);
      };
      optionsEl.appendChild(button);
    }
    onLine?.(line);
    setScene(line.scene);
    CoalitionMap.show(line.coalitionBeat,line.nangyaBeat);
    clearAutoTimer();
    snapVisible(box);
    snapVisible(sceneEl);
    if (line.holdMs) {
      // 클릭/Enter로 넘기지 못하고, 지정된 시간만큼 그대로 보여준 뒤 페이드아웃하며 자동으로 넘어간다.
      autoLocked = true;
      nextHint.textContent = '';
      const waitMs = Math.max(0, line.holdMs - FADE_MS);
      autoTimer = setTimeout(() => {
        box.classList.add('fading');
        if (sceneEl) sceneEl.classList.add('fading');
        autoTimer = setTimeout(() => { autoLocked = false; advance(); }, FADE_MS);
      }, waitMs);
    } else {
      autoLocked = false;
      nextHint.textContent = line.choices ? '' : idx < queue.length - 1 ? '계속' : '닫기';
      optionsEl.querySelector('button')?.focus({preventScroll:true});
    }
  }

  function close(callback = onDone) {
    active = false;
    onDone = onLine = null;
    box.classList.add('hidden');
    box.classList.remove('fading');
    optionsEl.hidden = true;
    optionsEl.replaceChildren();
    setScene(null);
    CoalitionMap.show(null);
    callback?.();
  }

  function advance() {
    if (!active || autoLocked || !optionsEl.hidden) return;
    clearAutoTimer();
    idx++;
    if (idx >= queue.length) close();
    else render();
  }

  box.addEventListener('click', advance);

  window.addEventListener('keydown', (ev) => {
    if (!active) return;
    if (ev.key === 'Enter' || ev.key === ' ') {
      if (ev.target instanceof Node && optionsEl.contains(ev.target)) return;
      ev.preventDefault();
      // 이 키 입력은 "대화를 닫는다"로만 처리한다. stopImmediatePropagation을 안 하면
      // advance()가 대화를 닫아 Dialogue.isActive()가 곧장 false가 되고, 같은 키 입력을
      // mapview.js의 keydown 리스너가 이어서 받아 인접한 인물과 새 대화를 즉시 열어버려
      // "누르자마자 대화가 다시 뜨는" 것처럼 보인다.
      ev.stopImmediatePropagation();
      advance();
    }
  });

  return { show, isActive: () => active, getHistory: () => history.slice() };
})();
