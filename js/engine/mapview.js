const MapView = (function () {
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');
  const viewportEl = document.getElementById('explore-viewport');
  const DEFAULT_TILE = 40;
  let TILE = DEFAULT_TILE;
  const DEFAULT_VIEW_W = 800;
  const DEFAULT_VIEW_H = 480;

  const TILE_BLOCKED = { 2:true, 3:true, 4:true };
  const TILE_ROUGH = { 5:true }; // 산악/강물 등 험지 - 통행 가능하지만 이동력 2배 소모
  const PALETTES = {
    ash:   { robe:'#78766f', dark:'#504f4a', trim:'#aaa69b', skin:'#d1ab82' },
    earth: { robe:'#7b6652', dark:'#51453b', trim:'#9b8a73', skin:'#cfaa83' },
    dust:  { robe:'#89837a', dark:'#5a5752', trim:'#aca59a', skin:'#d5af88' },
    iron:  { robe:'#666c6b', dark:'#3d4344', trim:'#8f9692', skin:'#c99f78' },
  };

  let map = null;
  let mapId = null;
  let foregroundCrops = [];
  let player = { x:0, y:0, dir:'down' };
  let camera = { x:0, y:0, w:DEFAULT_VIEW_W, h:DEFAULT_VIEW_H };
  let onInteract = null;
  let onApBlocked = null;
  let onApSpent = null;
  let freeFootMovement = null;
  let onStep = null; // onApSpent와 달리 행동력 소모 여부와 무관하게 실제로 한 칸 움직일 때마다 불린다 (미니맵 등 즉각 갱신용)
  let onAmbientInteract = null;
  let onAllyEngage = null; // 플레이어가 아닌 아군(회남 벌판의 유비군 등)이 자기 목표를 향해 다가가 인접하면 호출된다
  let spawnDeadlineAbs = null; // 랜덤 등장 장수가 마감 기한의 50% 안쪽에 나오도록 하는 절대 개월수 상한
  // 회남 벌판의 속도순 전투에서 유비군 차례가 되면, WASD 조작 대상을 문자
  // 그대로의 player 대신 이 id의 npc로 잠깐 바꾼다(setControlledUnit 참고).
  // null이면 지금까지처럼 player가 조작 대상이다.
  let controlledId = null;
  let liveNpcs = [];
  let sceneExtras = [];
  let sceneEffectsTimer;
  let sceneOverlay;
  const statusMotions = new Map();
  const STATUS_MOTION_MS = 850;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let effectFrame = 0;

  window.addEventListener('army-status-applied', ({detail}) => {
    if (!map || (detail.id !== GameState.mainHero && !npcPos(detail.id))) return;
    if (!reducedMotion.matches && ['confuse','fear','taunt'].includes(detail.type)) {
      statusMotions.set(detail.id, {...detail, started:performance.now()});
    }
    scheduleEffectFrame();
  });

  window.addEventListener('field-fire-ignited', ({detail}) => {
    if (detail === mapId) scheduleEffectFrame();
  });

  function scheduleEffectFrame() {
    if (effectFrame || !document.getElementById('screen-explore').classList.contains('active')) return;
    effectFrame = requestAnimationFrame(() => {
      effectFrame = 0;
      if (!document.getElementById('screen-explore').classList.contains('active')) return;
      if (!advanceMovementInput()) render();
    });
  }
  const closedSceneGates = new Set();
  let crowd = [];
  let crowdTimer = null;
  let walks = new WeakMap();
  let frameTime = 0;
  let walkingOnScreen = false;
  const FOOT_STEP_MS = 140;
  const PLAYER_FOOT_STEP_MS = 165;
  const ARMY_STEP_MS = { infantry:190, archer:165, cavalry:115 };

  // 논리 좌표는 정수 타일로 유지하고, 화면에서만 발 위치를 보간한다.
  function visualActor(actor, appearance = actor) {
    const walk = walks.get(actor);
    const footY = actor === player ? .94 : .9;
    const destination = wallActorPosition(appearance,footY);
    if (!walk || walk.toX !== appearance.x || walk.toY !== appearance.y) return destination;
    const progress = clamp((frameTime - walk.start) / walk.duration, 0, 1);
    if (progress === 1) {
      walks.delete(actor);
      return destination;
    }
    walkingOnScreen = true;
    if (reducedMotion.matches) return destination;
    const origin = wallActorPosition({x:walk.fromX,y:walk.fromY},footY);
    return {
      ...destination,
      tileX:appearance.x, tileY:appearance.y,
      x:origin.x + (destination.x - origin.x) * progress,
      y:origin.y + (destination.y - origin.y) * progress,
      _walkFrame:progress < .72 ? walk.stride : 0,
    };
  }
  let ambientEvents = []; // [{ index, kind }] - 지나가던 백성 중 최대 2명에게 지금 걸린 말풍선 이벤트
  const AMBIENT_EVENT_CHANCE = 0.8;
  const AMBIENT_EVENT_MAX = 2;
  window.addEventListener('fieldassetload', () => { if (map) render(); });

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function worldX(tx) { return tx * TILE - camera.x; }
  function worldY(ty) { return ty * TILE - camera.y; }
  // css/style.css의 회전 규칙(@media (orientation:portrait) and (max-width:1024px))과
  // 정확히 같은 조건이어야 한다 - 실제로 body가 90도 돌아가 있는 상태를 판단하는 데
  // 쓰인다.
  function isRotatedPresentation() {
    return window.innerWidth > 0 && window.innerHeight > 0 &&
      window.innerWidth < window.innerHeight && window.innerWidth <= 1024;
  }

  const COMPACT_HUD_THRESHOLD = 700;
  const COMPACT_TOUCH_HUD_HEIGHT = 600;

  const worldCanvas = document.getElementById('sopae-world');
  const viewButton = document.getElementById('settings-sopae-view');
  const inSopae = () => mapId === 'sopae_chapter3' || mapId === 'sopae_chapter3_battle';
  let world, depthView = false, preferDepth = true;
  let cameraTime = 0;
  const actorHits = [];
  try { preferDepth = localStorage.getItem('sopaeView') !== 'flat'; } catch {}

  function syncView() {
    depthView = !!world && inSopae() && preferDepth;
    worldCanvas.hidden = !depthView;
    viewButton.hidden = !inSopae();
    viewButton.textContent = depthView ? '소패성 평면 보기' : '소패성 입체 보기';
    cameraTime = 0;
  }

  function viewFailed() {
    world = null;
    syncView();
    if (inSopae()) {
      render();
      toast('입체 지도를 열 수 없어 평면 지도로 표시합니다.');
    }
  }

  async function prepareView() {
    syncView();
    if (!inSopae() || !preferDepth || world) return;
    try {
      await SopaeView.loadLibrary();
      if (!inSopae() || !preferDepth || world) return;
      world = SopaeView.create(worldCanvas,viewFailed);
    } catch (error) {
      console.warn(error);
      viewFailed();
      return;
    }
    syncView();
    render();
  }

  viewButton.onclick = () => {
    preferDepth = !depthView;
    try { localStorage.setItem('sopaeView',preferDepth ? 'depth' : 'flat'); } catch {}
    closeSettingsMenu();
    prepareView();
    render();
  };

  function applyCameraSize() {
    if (!map) return;
    const rotated = isRotatedPresentation();
    const bodyStyle = getComputedStyle(document.body);
    const padX = parseFloat(bodyStyle.paddingLeft) + parseFloat(bodyStyle.paddingRight);
    const padY = parseFloat(bodyStyle.paddingTop) + parseFloat(bodyStyle.paddingBottom);
    const width = Math.max(1, (rotated ? window.innerHeight : window.innerWidth) - padX);
    const height = Math.max(1, (rotated ? window.innerWidth : window.innerHeight) - padY);

    // 작은 지도는 화면 밖 지형을 그리는 대신 동일한 배율로 확대한다.
    const scale = Math.max(1, width / (map.width * TILE), height / (map.height * TILE));
    camera.w = Math.max(1, Math.round(width / scale));
    camera.h = Math.max(1, Math.round(height / scale));
    canvas.width = camera.w;
    canvas.height = camera.h;
    if (viewportEl) {
      viewportEl.classList.toggle('compact', width < COMPACT_HUD_THRESHOLD);
      // 가로로 고정된 모바일 WebView에서도 높이가 낮으면 인물 패널을 줄인다.
      const touchLayout = window.matchMedia('(pointer: coarse)').matches ||
        (navigator.maxTouchPoints > 0 && !window.matchMedia('(pointer: fine)').matches);
      const compactPlayer = rotated || (touchLayout && height <= COMPACT_TOUCH_HUD_HEIGHT);
      viewportEl.classList.toggle('player-compact', compactPlayer);
    }
    updateCamera(true);
  }

  let resizeTimer = null;
  window.addEventListener('resize', () => {
    if (!map) return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { applyCameraSize(); render(); }, 120);
  });
  window.addEventListener('orientationchange', () => {
    if (!map) return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { applyCameraSize(); render(); }, 120);
  });

  let mapMedia = null;
  let restoringMap = false;

  function restoreMap(loadSavedMap) {
    restoringMap = true;
    try {
      loadSavedMap();
    } finally {
      restoringMap = false;
    }
  }

  function load(id, opts) {
    // 이전 지도에서 진행 중이던 컷신 연출(카메라 고정/군세 술렁임)이 있었다면
    // 새 지도로 넘어갈 때 확실히 정리한다.
    if (cameraPanTimer) { clearInterval(cameraPanTimer); cameraPanTimer = null; }
    if (stirTimer) { clearInterval(stirTimer); stirTimer = null; }
    if (crowdTimer) { clearInterval(crowdTimer); crowdTimer = null; }
    stirHomes = null;
    cameraFocus = null;
    walks = new WeakMap();
    gateMotions.clear();
    clearMovementInput();
    if (mapId !== id && !restoringMap) {
      GameState.clearBattleEffects();
    }
    mapId = id;
    map = MAPS[id];
    const loadingWorld = inSopae() && preferDepth && !world;
    const viewReady = prepareView();
    foregroundCrops = [
      ...(MAP_FOREGROUND[map.backgroundKey] || []),
      ...(map.foregroundCrops || []),
    ];
    TILE = map.tileSize || DEFAULT_TILE;
    player = { x:map.playerStart.x, y:map.playerStart.y, dir:'down' };
    footTileCount = 0;
    onInteract = (opts && opts.onInteract) || null;
    onApBlocked = (opts && opts.onApBlocked) || null;
    onApSpent = (opts && opts.onApSpent) || null;
    freeFootMovement = opts?.freeFootMovement || null;
    onStep = opts?.onStep || renderMinimap;
    onAmbientInteract = (opts && opts.onAmbientInteract) || null;
    onAllyEngage = (opts && opts.onAllyEngage) || null;
    spawnDeadlineAbs = (opts && opts.spawnDeadlineAbsMonth) || null;
    ambientEvents = [];
    sceneExtras = [];
    sceneOverlay = null;
    statusMotions.clear();
    controlledId = null;
    clearInterval(sceneEffectsTimer);
    sceneEffectsTimer = null;
    closedSceneGates.clear();

    liveNpcs = map.npcs.filter((n) => {
      if (opts?.npcFilter && !opts.npcFilter(n)) return false;
      const rd = ROSTER[n.id];
      const status = GameState.npcStatus[n.id];
      // 이미 한 번이라도 만났거나(met) 등용/처치 등으로 상태가 확정된 인물은
      // 최초 확률 판정과 무관하게 항상 등장해야 한다 - 손건처럼 별도 이벤트
      // (main.js의 MapView.addNpc 직접 호출)로 확률판정을 우회해 먼저 만났는데,
      // 그 전에 다른 지도 로드에서 확률판정이 이미 "숨김"으로 캐시돼 있으면
      // 등용 이후에도 계속 사라져버리는 버그가 있었다.
      const appearanceChance = n.chance ?? rd?.chance;
      if (appearanceChance != null && !status) {
        if (!(n.id in GameState.npcVisible)) GameState.npcVisible[n.id] = Math.random() < appearanceChance;
        if (!GameState.npcVisible[n.id]) return false;
      }
      // 미축처럼 소패 도착 전에 이미 등용된 채로 들어오는(도겸 사망 시 자동 합류)
      // 인물이 residence 없이도 지도에서 사라지지 않게 소패도 함께 넣어둔다.
      const fixedInTown =
        (id === 'takhyeon' && (n.id === 'yubi' || n.id === 'yuwongi')) ||
        (id === 'pyeongwon' && n.id === 'yubi') ||
        id === 'habi' || // 관청 안의 인물들은 등용/처치 상태와 무관하게 늘 그 자리에 있다
        id === 'sopae' || id === 'sopae_chapter3' || (id === 'bogyang' && n.id === 'jingung');
      if (status === 'dead' || status === 'fled') return false;
      if ((status === 'recruited' || status === 'resolved') && !fixedInTown && !n.residence) return false;
      if (n.randomSpawn && !GameState.npcSpawnPos[n.id]) return false; // 아직 등장 시점이 되지 않음
      if (n.storyGate && !GameState.flags[n.storyGate]) return false; // 특정 스토리 이벤트 전에는 등장하지 않음
      // 아직 만나지 않은 상태로 장순의 난이 이미 끝났다면(제안의 명분 자체가 사라졌으므로)
      // 더는 새로 등장시키지 않는다. 이미 만난 뒤라면(관계가 진행 중이므로) 그대로 둔다.
      if (n.hideAfterJangsun && !status && GameState.npcStatus['jangsun'] === 'resolved') return false;
      return true;
    }).map(n=>id === 'warmap' ? {...n} : n);
    for (const n of liveNpcs) {
      if (n.randomSpawn && GameState.npcSpawnPos[n.id]) { n.x = GameState.npcSpawnPos[n.id].x; n.y = GameState.npcSpawnPos[n.id].y; }
    }
    // chance 판정에서 이번 회차에 아예 등장하지 않기로 정해진 인물은 예약 대상에서도 제외한다.
    for (const n0 of map.npcs) {
      if (!n0.randomSpawn || GameState.npcStatus[n0.id] || isRolledInvisible(n0.id)) continue;
      scheduleSpawn(n0.id);
    }

    crowd = (map.ambient || []).map((a, i) => ({ ...a, _id:`ambient_${i}`, _homeX:a.x, _homeY:a.y, _dir:'down' }));

    applyCameraSize();
    const hero = ROSTER[GameState.mainHero]?.sprite?.key;
    const assets = [map.backgroundKey,hero || (GameState.mainHero === 'gwanwoo' ? 'hero_gwanwoo' : 'hero_jangbi'),
      ...liveNpcs.map(n=>n.sprite?.key || ROSTER[n.id]?.sprite?.key),
      ...crowd.map(n=>`npc_${n.archetype}`),...(map.fieldProps || []).map(prop=>prop.key)];
    if (map.facilityArtKey) assets.push(map.facilityArtKey);
    if (id==='sopae_chapter3_battle') assets.push(...['woman','child','farmer','elder','merchant','porter'].map(role=>'npc_'+role));
    if (mapId === 'sopae_pass') assets.push('sopaePassBoulder');
    if (GameState.army || map.apMovement) assets.push('npc_guard');
    for (const army of [...playerArmies(),...liveNpcs.map(n=>ROSTER[n.id])]) {
      const sprite = armyEscortSprites[unitTypeOf(army)];
      if (sprite) assets.push(sprite.key);
    }
    const images = SceneAssets.wait(assets.map(key=>FieldAssets.get(key)));
    const loading = loadingWorld ? Promise.all([images,viewReady]) : images;
    mapMedia = loading;
    if (loading) loading.then(()=>{
      if (mapMedia !== loading) return;
      mapMedia = null;
      startCrowd();
      render();
    });
    else {
      startCrowd();
      render();
    }
    const next = {takhyeon:'pyeongwon',pyeongwon:'camp',camp:'warmap',
      hoenam:'hoesu',hoesu:'sopae',changan:'hanae',hanae:'bogyang',heodo_court:'sopae'}[id];
    const warm = ()=>{
      if (mapId !== id) return;
      if (next) warmFieldMap(next);
      if (id === 'sopae' && stage === 'sopae_recovery') warmFieldMap('sopae_pass');
      if (id === 'sopae' && (stage === 'sopae_finale' || stage === 'jangryo_sopae_siege')) {
        Battle.prepare(GameState.heroData(),ROSTER[GameState.mainHero==='gwanwoo' ? 'jangryo' : 'gwanwoo']);
        if (stage === 'sopae_finale') warmFieldMap('heodo_court');
      }
    };
    if (loading) loading.then(warm);
    else warm();
  }

  function startCrowd() {
    if (crowdTimer) clearInterval(crowdTimer);
    if (!crowd.length) return;
    crowdTimer = setInterval(() => {
      for (const p of crowd) {
        if (Math.random() > 0.58) continue;
        const dirs = [[0,-1],[0,1],[-1,0],[1,0]];
        const [dx,dy] = dirs[Math.floor(Math.random()*dirs.length)];
        const nx = p.x + dx, ny = p.y + dy;
        const radius = p.wander == null ? 2 : p.wander;
        if (Math.abs(nx-p._homeX) > radius || Math.abs(ny-p._homeY) > radius) continue;
        if (!isNpcWalkable(p, nx, ny)) continue;
        if (Math.round(nx) === player.x && Math.round(ny) === player.y) continue;
        moveFieldActor(p, nx, ny, 230);
      }
      render();
    }, 720);
  }

  // 지금 WASD로 실제 조작하는 대상 - controlledId가 없으면(대부분의 지도)
  // 지금까지처럼 player 그대로다. 회남 벌판에서 유비군 차례가 되면 이 함수가
  // liveNpcs 안의 'yubi' npc를 대신 반환해, 이동/카메라 로직이 손대지 않고도
  // 자연스럽게 그쪽을 따라가게 한다.
  function mainHeroOnField() {
    return !(mapId === 'hoesu' && GameState.flags.hoesuGwanwooDown) &&
      (!GameState.army || GameState.army.troop > 0);
  }

  function npcOnField(npc) {
    if (npc.appearWithin != null && !GameState.npcStatus[npc.id] &&
        Math.abs(npc.x-player.x)+Math.abs(npc.y-player.y) > npc.appearWithin) return false;
    const army = playerArmyFor(npc.id);
    return !army || army.troop > 0;
  }

  function activeMover() {
    if (controlledId) {
      return playerArmyFor(controlledId)?.troop > 0 ? liveNpcs.find(n => n.id === controlledId) : null;
    }
    return mainHeroOnField() ? player : null;
  }

  // 회남 벌판의 속도순 전투 전용 - 조작 대상을 player 대신 다른 npc(유비 등)로
  // 바꾼다. id가 null/미지정이면 다시 player로 되돌아온다.
  function setControlledUnit(id) {
    clearMovementInput();
    controlledId = id || null;
    if (isSopaeSiege()) { clearCameraFocus(); return; }
    updateCamera(true);
    render();
  }

  // 컷신 중 잠시 카메라를 플레이어가 아닌 다른 지점(예: 성벽 밖 적 군세)에
  // 고정해두고 싶을 때 쓰는 오버라이드. null이면 평소대로 조작 대상(player 또는
  // controlledId가 가리키는 npc)을 따라간다.
  let cameraFocus = null;
  function updateCamera(snap) {
    if (!map) return;
    const focus = cameraFocus?.actor ? visualActor(cameraFocus.actor)
      : cameraFocus || visualActor(activeMover() || player);
    const targetX = focus.x*TILE + TILE/2 - camera.w/2;
    const targetY = focus.y*TILE + TILE/2 - camera.h/2;
    if (depthView) {
      const elapsed = Math.max(0,frameTime - cameraTime);
      cameraTime = frameTime;
      const settled = Math.hypot(targetX-camera.x,targetY-camera.y)<.15;
      // 탐색 중 멈췄다 걷기 시작해도 첫 프레임에 카메라가 튀지 않게 한다.
      const walk = !map.facilities && !cameraFocus;
      const follow = snap || settled || reducedMotion.matches ? 1
        : walk ? 1-Math.exp(-Math.min(elapsed,80)/108)
        : elapsed > 250 ? 1 : 1-Math.exp(-elapsed/78);
      camera.x += (targetX-camera.x)*follow;
      camera.y += (targetY-camera.y)*follow;
      if (Math.hypot(targetX-camera.x,targetY-camera.y) > .15) scheduleEffectFrame();
      return;
    }
    const maxX = Math.max(0, map.width*TILE - camera.w);
    const maxY = Math.max(0, map.height*TILE - camera.h);
    camera.x = clamp(targetX, 0, maxX);
    camera.y = clamp(targetY, 0, maxY);
    if (!snap) { camera.x = Math.round(camera.x); camera.y = Math.round(camera.y); }
  }

  // 카메라를 (x,y) 타일로 부드럽게 이동시켜 그 지점에 고정한다 - 대사 도중 화면
  // 전환 없이 "성벽 밖 적진을 비춘다" 같은 연출에 쓴다. clearCameraFocus()를
  // 부르기 전까지는 플레이어가 움직여도 카메라가 따라가지 않는다.
  let cameraPanTimer = null;
  function panCameraTo(x, y, durationMs, onArrival) {
    if (!map) return;
    if (mapMedia) {
      const actor = player;
      mapMedia.then(()=>{ if (player === actor) panCameraTo(x,y,durationMs,onArrival); });
      return;
    }
    if (cameraPanTimer) { clearInterval(cameraPanTimer); cameraPanTimer = null; }
    const startX = camera.x, startY = camera.y;
    const maxX = Math.max(0, map.width*TILE - camera.w);
    const maxY = Math.max(0, map.height*TILE - camera.h);
    const endX = depthView ? (x+.5)*TILE-camera.w/2 : clamp(x*TILE + TILE/2 - camera.w/2, 0, maxX);
    const endY = depthView ? (y+.5)*TILE-camera.h/2 : clamp(y*TILE + TILE/2 - camera.h/2, 0, maxY);
    cameraFocus = { x, y };
    const steps = Math.max(1, Math.round((durationMs || 600) / 40));
    let i = 0;
    cameraPanTimer = setInterval(() => {
      i++;
      const t = Math.min(1, i / steps);
      camera.x = startX + (endX - startX) * t;
      camera.y = startY + (endY - startY) * t;
      render();
      if (t >= 1) {
        clearInterval(cameraPanTimer);
        cameraPanTimer = null;
        if (onArrival) onArrival();
      }
    }, 40);
  }

  function clearCameraFocus() {
    cameraFocus = null;
    if (cameraPanTimer) { clearInterval(cameraPanTimer); cameraPanTimer = null; }
    if (map) { updateCamera(true); render(); }
  }

  // 성벽 밖에 늘어선 서사 전용 군세가 가만히 서있지만 않고 술렁이는 모습을
  // 잠깐 보여주는 연출용 - 각자 원래 자리를 중심으로 radius 칸 안에서만
  // 오간다. stopNpcStir()가 원래 자리로 되돌려놓고 멈춘다.
  let stirTimer = null;
  let stirHomes = null;
  function startNpcStir(ids, opts) {
    stopNpcStir();
    const radius = (opts && opts.radius) || 3;
    const intervalMs = (opts && opts.intervalMs) || 450;
    stirHomes = {};
    for (const id of ids) {
      const n = liveNpcs.find((x) => x.id === id);
      if (n) stirHomes[id] = { x: n.x, y: n.y };
    }
    stirTimer = setInterval(() => {
      for (const id of ids) {
        const n = liveNpcs.find((x) => x.id === id);
        const home = stirHomes[id];
        if (!n || !home) continue;
        const dirs = [[0,-1],[0,1],[-1,0],[1,0]];
        const [dx,dy] = dirs[Math.floor(Math.random()*dirs.length)];
        const nx = n.x+dx, ny = n.y+dy;
        if (Math.abs(nx-home.x) > radius || Math.abs(ny-home.y) > radius) continue;
        if (!isWalkable(nx,ny)) continue;
        if (nx === player.x && ny === player.y) continue;
        moveFieldActor(n, nx, ny, npcStepDuration(n, 170));
      }
      render();
    }, intervalMs);
  }

  function stopNpcStir() {
    if (stirTimer) { clearInterval(stirTimer); stirTimer = null; }
    if (stirHomes) {
      for (const id in stirHomes) {
        const n = liveNpcs.find((x) => x.id === id);
        if (n) { walks.delete(n); n.x = stirHomes[id].x; n.y = stirHomes[id].y; }
      }
      stirHomes = null;
    }
    if (map) render();
  }

  function effectiveNpc(n) {
    const rd = ROSTER[n.id];
    // 등용된 뒤에도 저택에 그대로 남아 모병/훈련 창구 역할을 한다.
    const metOrRecruited = ['met', 'recruited'].includes(GameState.npcStatus[n.id]);
    if (n.residence && metOrRecruited && rd && rd.kind === 'recruit' && isScholarType(rd)) {
      return { ...n, x:n.residence.x, y:n.residence.y, _atResidence:true, _label:n.residence.label || `${rd.name}의 집` };
    }
    return { ...n, _atResidence:false };
  }

  function npcAt(x, y) {
    return liveNpcs.filter(npcOnField).map(effectiveNpc).find((n) => n.x === x && n.y === y);
  }

  function isWalkable(x, y, id, from) {
    if (!map || x < 0 || y < 0 || x >= map.width || y >= map.height) return false;
    const tile = map.tiles[Math.round(y)] && map.tiles[Math.round(y)][Math.round(x)];
    if (mapId === 'sopae_chapter3_battle' && !sopaeCanLeave(id,from,{x,y})) return false;
    const facility = facilityAt(x,y);
    if (facility) return mapId === 'sopae_chapter3_battle' && sopaeCanStep(facility,id,from);
    if (mapId === 'sopae_chapter3_battle' && sopaeFacilityAt(x,y)) return true;
    const rock = mapId === 'sopae_pass' && sopaePassRockAt(Math.round(x),Math.round(y));
    if (rock && sopaePassRockHp(rock)>0) return false;
    if (TILE_BLOCKED[tile]) {
      const tx = Math.round(x), ty = Math.round(y);
      const palisade = mapId === 'nangya' && nangyaPalisadeAt(tx,ty);
      if (!palisade || nangyaPalisadeHp(palisade,tx) > 0) return false;
    }
    for (const gate of closedSceneGates) {
      const [left, right, top, bottom = top] = map.sceneGates[gate].tiles;
      if (Math.round(y) >= top && Math.round(y) <= bottom &&
          Math.round(x) >= left && Math.round(x) <= right) return false;
    }
    return true;
  }

  function isNpcWalkable(person, x, y) {
    if (!isWalkable(x, y)) return false;
    if (person && person.roadOnly === false) return true;
    const row = map.tiles[Math.round(y)];
    return !person || !person.roadOnly || (!!row && row[Math.round(x)] === 1);
  }

  function tileMoveCost(x, y) {
    const tile = map.tiles[Math.round(y)] && map.tiles[Math.round(y)][Math.round(x)];
    return (isSopaeSiege() && facilityAt(x,y)?.kind === 'wall') || TILE_ROUGH[tile] ? 2 : 1;
  }

  // 사거리가 "말로는 맞는데 실제로 눌러보면 안 된다"는 혼선이 반복돼서,
  // 지금 조작 중인 유닛의 실제 공격 가능 범위를 반투명 타일로 화면에 직접
  // 그려준다 - 클릭 판정(handleCanvasTap)과 정확히 같은 controlledArmyRange/
  // inAttackRange를 쓰므로, 여기 칠해진 칸과 실제로 클릭했을 때 반응하는
  // 칸이 어긋날 수가 없다(하나가 달라 보이면 그 자체가 진짜 버그를 잡을
  // 단서가 된다). 이동에 행동력을 쓰는 전쟁 지도(apMovement)에서만 표시한다.
  function drawAttackRangeOverlay() {
    const guide = document.getElementById('screen-explore').classList.contains('army-range-guide');
    if (!map.apMovement && !isSopaeSiege() && !guide) return;
    const mover = activeMover();
    if (!mover) return;
    const range = controlledArmyRange();
    if (range <= 0) return;
    // 흙길 지형이 이미 노란빛이라 노란/갈색 계열 반투명은 거의 안 보였다 -
    // 지형에 잘 안 섞이는 하늘색 계열로 채우고, 타일마다 얇은 테두리를 더해
    // 배경이 무슨 색이든(어두운 숲/밝은 흙길 등) 구분은 되게 하되, 처음
    // 진단용으로 넣었을 때의 진하고 눈에 확 띄는 색(불투명도 0.38 채움 +
    // 굵은 2px 테두리)은 실제 UI로 계속 쓰기엔 촌스럽다는 피드백을 받아
    // 옅고 은은하게 낮췄다.
    ctx.fillStyle = guide ? 'rgba(120, 205, 245, 0.4)' : 'rgba(120, 205, 245, 0.16)';
    ctx.strokeStyle = guide ? '#a3ddf4' : 'rgba(90, 180, 225, 0.4)';
    ctx.lineWidth = 1;
    for (let dy = -range; dy <= range; dy++) {
      for (let dx = -range; dx <= range; dx++) {
        if (dx === 0 && dy === 0) continue;
        const tx = mover.x + dx, ty = mover.y + dy;
        if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) continue;
        if (!inAttackRange(mover, { x: tx, y: ty }, range)) continue;
        const facility = isSopaeSiege() && facilityAt(tx,ty);
        if (facility) {
          const id = activeCommanderId;
          const npc = npcAt(tx,ty);
          if (!id || (!sopaeCanAttackFacility(id,{x:tx,y:ty}) &&
              !(npc && !isPlayerSide(npc.id) && sopaeEngagement(id,npc.id)))) continue;
        }
        if (depthView) {
          if (map.tiles[ty][tx]===2 && !npcAt(tx,ty)) continue;
          const level = world.level(tx+.5,ty+.5);
          ctx.beginPath();
          for (const [x,z] of [[tx,ty],[tx+1,ty],[tx+1,ty+1],[tx,ty+1]]) {
            const point = world.project(x,z,level);
            ctx.lineTo(point.x,point.y);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          continue;
        }
        if (facility) {
          const index = facility.cells.findIndex(([x,y])=>x===tx && y===ty);
          const {width,height} = map.facilityArtSize;
          const outline = facilityCellOutline(facility,index,facility.hitOutline)
            .map(([x,y])=>[worldX(x*map.width/width),worldY(y*map.height/height)]);
          ctx.beginPath();
          traceFacilityOutline(ctx,outline);
          ctx.fill();
          ctx.stroke();
          continue;
        }
        ctx.fillRect(worldX(tx), worldY(ty), TILE, TILE);
        ctx.strokeRect(worldX(tx) + 1, worldY(ty) + 1, TILE - 2, TILE - 2);
      }
    }
  }

  function facilityPresent(facility, x, y) {
    if (mapId === 'sopae_chapter3_battle' && isSopaeSiege()) {
      if (sopaeScene().openGates?.includes(facility.id)) return false;
      return sopaeFacilityHp(facility,x,y) > 0;
    }
    return !GameState.flags.destroyedFacilities?.[mapId]?.includes(facility.id);
  }

  function facilityAt(x, y) {
    return map.facilities?.find(facility => facility.cells.some(([cx,cy]) => cx === x && cy === y) &&
      facilityPresent(facility,x,y));
  }

  // 출입 연출은 내구도와 길찾기에 영향을 주지 않는다. 연속 통과 중에는 닫힘을 늦춘다.
  const gateMotions=new Map();
  const townGates=()=>MAPS.sopae_chapter3_battle.facilities.filter(f=>f.kind==='gate');
  function holdGate(gate,ms) {
    const now=performance.now();
    const motion=gateMotions.get(gate.id) || {until:0,last:now,progress:0};
    motion.until=Math.max(motion.until,now+ms);
    gateMotions.set(gate.id,motion);
    scheduleEffectFrame();
    return motion;
  }
  async function passResidents(id,walk) {
    const gate=townGates().find(g=>g.id===id);
    const motion=holdGate(gate,Infinity);
    try {
      await walk();
    } finally {
      motion.until=performance.now();
      scheduleEffectFrame();
    }
  }
  function advanceGates() {
    for (const [id,m] of gateMotions) {
      const opening=frameTime<m.until;
      const dt=Math.max(0,frameTime-m.last);
      m.last=frameTime;
      m.progress=reducedMotion.matches ? Number(opening) :
        clamp(m.progress+dt/(opening ? 310 : -470),0,1);
      if (!opening && !m.progress) gateMotions.delete(id);
      else scheduleEffectFrame();
    }
  }
  function gateOpening(id) {
    if (isSopaeSiege() && sopaeScene().openGates?.includes(id)) return 1;
    const t=gateMotions.get(id)?.progress || 0;
    return t*t*(3-2*t);
  }
  function showSopaeGateSortie(pos) {
    if (!pos || !isSopaeSiege()) return;
    const gate=sopaeFacilityAt(pos.x,pos.y);
    if (gate?.kind==='gate') holdGate(gate,630);
  }

  function facilityCellOutline(facility,index,outline = facility.outline) {
    const [a,b,c,d] = outline;
    const point = (from,to,t) => from.map((v,i)=>v+(to[i]-v)*t);
    const start = index/facility.cells.length, end = (index+1)/facility.cells.length;
    return [point(a,b,start),point(a,b,end),point(d,c,end),point(d,c,start)];
  }

  function tappedSopaeFacility(wx,wy) {
    const {width,height} = map.facilityArtSize;
    const px = wx / (map.width*TILE) * width, py = wy / (map.height*TILE) * height;
    for (const facility of map.facilities) {
      for (const [index,[x,y]] of facility.cells.entries()) {
        if (!facilityPresent(facility,x,y)) continue;
        const corners = facilityCellOutline(facility,index,facility.hitOutline);
        const crossProducts = corners.map(([ax,ay],i)=>{
          const [bx,by] = corners[(i+1)%corners.length];
          return (bx-ax)*(py-ay)-(by-ay)*(px-ax);
        });
        if (crossProducts.every(value=>value>=0) || crossProducts.every(value=>value<=0)) return {x,y};
      }
    }
    return null;
  }

  function traceFacilityOutline(paint,outline) {
    paint.moveTo(...outline[0]);
    for (const point of outline.slice(1)) paint.lineTo(...point);
    paint.closePath();
  }

  function paintGateOpening(paint,outline,ground,broken) {
    const [a,b,c,d] = outline;
    const bottom = Math.max(c[1],d[1]);
    const top = Math.min(a[1],b[1]);
    const left = Math.min(a[0],d[0]), right = Math.max(b[0],c[0]);
    paint.save();
    paint.beginPath();
    traceFacilityOutline(paint,outline);
    paint.clip();
    if (FieldAssets.ready(ground)) paint.drawImage(ground,0,0,paint.canvas.width,paint.canvas.height);
    const shadow = paint.createLinearGradient(0,top,0,bottom);
    shadow.addColorStop(0,'#18120e');
    shadow.addColorStop(.58,'#2b1d13c0');
    shadow.addColorStop(1,'#2d21162f');
    paint.fillStyle = shadow;
    paint.fillRect(left,top,right-left,bottom-top);
    if (broken) {
      paint.fillStyle = '#634425';
      paint.strokeStyle = '#352518';
      paint.lineWidth = 1;
      paint.beginPath();
      paint.moveTo(left+2,bottom-2);
      paint.lineTo(right-2,bottom-11);
      paint.lineTo(right-1,bottom-7);
      paint.lineTo(left+5,bottom);
      paint.closePath();
      paint.fill();
      paint.stroke();
    }
    paint.restore();
  }

  let facilityLayer = null;
  function drawFacilities() {
    if (!map.facilities) return;
    const art = FieldAssets.get(map.facilityArtKey);
    if (!FieldAssets.ready(art)) return;
    const {width,height} = map.facilityArtSize;
    const states = map.facilities.map(facility=>facility.cells.map(([x,y])=>{
      if (sopaeFacilityHp(facility,x,y) <= 0) return 'broken';
      if (facility.kind==='gate') return 'open';
      return 'closed';
    }));
    const key = states.flat().map(state=>state[0]).join('');
    if (facilityLayer?.map !== map || facilityLayer.key !== key) {
      const layer = document.createElement('canvas');
      layer.width = width;
      layer.height = height;
      const paint = layer.getContext('2d');
      paint.save();
      paint.beginPath();
      map.facilities.forEach((facility,index)=>{
        facility.cells.forEach((_,cell)=>{
          if (facility.kind === 'gate' || states[index][cell] === 'closed') {
            traceFacilityOutline(paint,facilityCellOutline(facility,cell));
          }
        });
      });
      paint.clip();
      paint.drawImage(art,0,0,width,height);
      paint.restore();

      const ground = FieldAssets.get(map.backgroundKey);
      map.facilities.forEach((facility,index)=>{
        facility.cells.forEach((_,cell)=>{
          const state = states[index][cell];
          const outline = facilityCellOutline(facility,cell,facility.hitOutline);
          if (facility.kind === 'gate' && state !== 'closed') {
            paintGateOpening(paint,outline,ground,state === 'broken');
          }
          if (state === 'closed') {
            paint.strokeStyle = facility.kind === 'gate' ? '#ffe2a2a0' : '#ffedbe7d';
            paint.lineWidth = facility.kind === 'gate' ? 1.4 : 1;
            paint.beginPath();
            traceFacilityOutline(paint,outline);
            paint.stroke();
          }
        });
      });
      facilityLayer = {map,key,layer};
    }
    ctx.drawImage(facilityLayer.layer,worldX(0),worldY(0),map.width*TILE,map.height*TILE);
  }

  function wallActorPosition(actor, footY) {
    if (depthView) return actor;
    const tileX = actor.tileX ?? actor.x, tileY = actor.tileY ?? actor.y;
    const activeFacility = facilityAt(tileX,tileY);
    const damagedFacility = !activeFacility && map.facilities && sopaeFacilityAt(tileX,tileY);
    const facility = activeFacility || (damagedFacility?.kind === 'gate' ? damagedFacility : null);
    if (!facility?.hitOutline) return actor;
    const index = facility.cells.findIndex(([x,y])=>x===tileX && y===tileY);
    const [a,b,c,d] = facilityCellOutline(facility,index,facility.hitOutline);
    const x = (a[0]+b[0]+c[0]+d[0])/4;
    const y = facility.kind === 'gate' ? (c[1]+d[1])/2 - 3 : (a[1]+b[1]+c[1]+d[1])/4;
    const {width,height} = map.facilityArtSize;
    return {...actor,tileX,tileY,x:x*map.width/width-.5,y:y*map.height/height-footY};
  }

  function drawFieldProp(prop) {
    const {key,x,y,w,h,durability} = prop;
    if (!durability) {
      FieldAssets.draw(ctx,key,worldX(x),worldY(y),w*TILE,h*TILE,undefined,undefined,undefined,undefined,true);
      return;
    }
    const img = FieldAssets.get(key);
    if (!FieldAssets.ready(img)) return;
    for (let i = 0; i < w; i++) {
      const hp = nangyaPalisadeHp(prop,x+i);
      if (hp <= 0) continue;
      const sx = Math.round(i * img.naturalWidth / w);
      const right = Math.round((i+1) * img.naturalWidth / w);
      const px = worldX(x+i), py = worldY(y);
      FieldAssets.draw(ctx,key,px,py,TILE,h*TILE,sx,0,right-sx,img.naturalHeight,true);
      if (hp < durability) {
        const barWidth = Math.round(TILE * .68);
        const barX = px + (TILE-barWidth)/2;
        const barY = py + TILE*.36;
        ctx.fillStyle = '#261c17';
        ctx.fillRect(barX-1,barY-1,barWidth+2,6);
        ctx.fillStyle = '#8ac35e';
        ctx.fillRect(barX,barY,Math.max(1,Math.round(barWidth * hp/durability)),4);
      }
    }
  }

  let coverFade=0, coverTime=0;
  function drawTown() {
    const cells = [];
    const battle = !!map.facilities;
    if (battle) {
      for (const facility of map.facilities) {
        for (const [x,y] of facility.cells) {
          if (sopaeFacilityHp(facility,x,y)<=0) continue;
          cells.push({x,y,gate:facility.kind==='gate' ? facility.id : null});
        }
      }
    } else {
      map.tiles.forEach((row,y)=>row.forEach((tile,x)=>{
        if (tile===4 && x>0 && y>0 && x<map.width-1 && y<map.height-1) cells.push({x,y});
      }));
    }
    if (!battle) for (const gate of townGates()) {
      for (const [x,y] of gate.cells) cells.push({x,y,gate:gate.id});
    }
    const openings=Object.fromEntries(townGates().map(g=>[g.id,gateOpening(g.id)]));
    const mover=activeMover();
    const actor=mover && visualActor(mover);
    const focus=actor && {x:actor.x+.5,z:actor.y+.5};
    // 새 카메라로 시선을 검사한다. 이동 중 발이나 머리만 가려져도 부드럽게 전환한다.
    world.draw((camera.x+camera.w/2)/TILE,(camera.y+camera.h/2)/TILE,
      camera.w,camera.h,battle,cells,openings,focus,blocked => {
        const step=reducedMotion.matches ? 1 : Math.min(1,Math.max(0,frameTime-coverTime)/190);
        coverTime=frameTime;
        coverFade=!focus ? 0 : blocked ? Math.min(1,coverFade+step) : Math.max(0,coverFade-step);
        if (coverFade!==(blocked ? 1 : 0)) scheduleEffectFrame();
        return coverFade*coverFade*(3-2*coverFade);
      });
  }

  function actorProjection(actor) {
    const x = actor.x+.5, z = actor.y+.5;
    const level = world.level(x,z);
    const point = world.project(x,z,level);
    const right = world.project(x+1,z,level);
    const scale = clamp((right.x-point.x)/47,.56,1.65);
    return {...point,scale};
  }

  // 발밑의 진한 접지 그림자와 햇빛 반대편으로 퍼지는 부드러운 그림자.
  const townShade = document.createElement('canvas');
  townShade.width=townShade.height=80;
  const shadeBrush=townShade.getContext('2d');
  const fade=shadeBrush.createRadialGradient(40,40,0,40,40,40);
  fade.addColorStop(0,'#1f1311bd');
  fade.addColorStop(.52,'#24191675');
  fade.addColorStop(1,'#291d1a00');
  shadeBrush.fillStyle=fade;
  shadeBrush.fillRect(0,0,80,80);

  function drawTownActor(a) {
    const actor = a.data;
    const {x,y,scale} = actorProjection(actor);
    if (x < -100 || x > camera.w+100 || y < -20 || y > camera.h+145) return;
    const hero = a.type === 'player';
    const foot = hero ? .94 : a.type === 'npc' ? .9 : .88;
    const anchorX = worldX(actor.x)+TILE/2, anchorY = worldY(actor.y)+TILE*foot;
    const count = armyBadges.length;
    const obscured = world.obscured(actor.x+.5,actor.y+.5);
    if (obscured && a.type==='ambient') return;
    ctx.save();
    const tracked=controlledId ? actor.id===controlledId : hero;
    if (tracked) ctx.globalAlpha=1-.16*coverFade;
    else if (obscured) ctx.globalAlpha=.53;
    ctx.translate(x,y);
    ctx.scale(scale,scale);
    if (!obscured || tracked) {
      ctx.save();
      ctx.rotate(map.facilities ? -.45 : -.31);
      ctx.globalAlpha=.54;
      ctx.drawImage(townShade,-11,-10,53,20);
      ctx.restore();
      ctx.drawImage(townShade,-18,-6,36,13);
    }
    ctx.translate(-anchorX,-anchorY);
    if (hero) {
      const overlap = actorHits.some(a=>Math.abs(a.x-x)<42*scale && Math.abs(a.y-y)<65*scale);
      drawHero(actor,!overlap);
    }
    else if (a.type==='npc') drawNpc(actor);
    else drawAmbient(actor,ambientEvents.some(e=>e.index===a.idx));
    ctx.restore();
    if (armyBadges.length>count) {
      const badge = armyBadges[count];
      badge.x = x;
      badge.y = y+(badge.y-anchorY)*scale;
    }
    if (hero || a.type==='npc') {
      const id = hero ? GameState.mainHero : actor.id;
      const hasLabel = !hero && armyBadges.length===count;
      actorHits.push({id,x,y,scale,hasLabel});
    }
  }

  function render() {
    if (!map || mapMedia) return;
    armyBadges.length = 0;
    frameTime = performance.now();
    if (inSopae()) advanceGates();
    walkingOnScreen = false;
    if (!cameraPanTimer) updateCamera();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    actorHits.length = 0;
    if (depthView) {
      drawTown();
      drawFireTiles();
    } else {
      if (map.backgroundKey) drawMapBackground();
      else {
        drawGround();
        drawBackDecor();
      }
      if (map.battleShade) {
        ctx.fillStyle = 'rgba(25,20,42,.24)';
        ctx.fillRect(0,0,camera.w,camera.h);
      }
      drawFacilities();
      drawClosedSceneGates();
      if (inSopae()) drawFlatTownGates();
      drawFireTiles();
      drawSceneEffects();
      drawAreaLabels();
      if (map.backgroundKey) drawMapLandmarkLabels();
    }
    drawAttackRangeOverlay();

    const actors = [];
    crowd.forEach((actor, idx) => {
      const p = visualActor(actor);
      actors.push({ type:'ambient', y:p.y, data:p, idx });
    });
    sceneExtras.forEach((p) => actors.push({ type:'ambient', y:p.y, data:p }));
    for (const n0 of liveNpcs) {
      if (!npcOnField(n0)) continue;
      const n = visualActor(n0, effectiveNpc(n0));
      actors.push({ type:'npc', y:n.y, data:n });
    }
    if (mainHeroOnField()) {
      const hero = visualActor(player);
      actors.push({ type:'player', y:hero.y, data:hero });
    }
    for (const crop of depthView ? [] : foregroundCrops) {
      actors.push({type:'foreground', y:crop.depthY*map.height-.9, data:crop});
    }
    for (const prop of map.fieldProps || []) {
      actors.push({type:'prop', y:prop.blocked[3], data:prop});
    }
    if (mapId === 'sopae_pass') {
      for (const rock of SOPAE_PASS_ROCKS) {
        if (sopaePassRockHp(rock)>0) actors.push({type:'sopae-rock',y:rock.y,data:rock});
      }
    }
    actors.sort((a,b) => a.y - b.y);

    for (const a of actors) {
      if (depthView) drawTownActor(a);
      else if (a.type === 'ambient') drawAmbient(a.data, ambientEvents.some((e) => e.index === a.idx));
      else if (a.type === 'npc') drawNpc(a.data);
      else if (a.type === 'foreground') drawMapForegroundCrops([a.data]);
      else if (a.type === 'prop') drawFieldProp(a.data);
      else if (a.type === 'sopae-rock') drawSopaePassRock(ctx,a.data,worldX(a.data.x),worldY(a.data.y),TILE);
      else drawHero(a.data);
    }

    if (!map.backgroundKey) drawFrontDecor();
    drawArmyBadges();
    drawArmyStatuses();
    if (sceneOverlay) { sceneOverlay(ctx,camera); scheduleEffectFrame(); }
    drawLocationRibbon();
    if (walkingOnScreen || (!reducedMotion.matches && (statusMotions.size || StatusEffects.fireTilesForMap(mapId).length))) scheduleEffectFrame();
    updateHudFade();
  }

  // 패널의 브라우저 좌표와 비교하려면 캔버스 안의 인물 영역도 표시 방향으로 변환한다.
  const HUD_FADE_PANEL_IDS = ['location-banner', 'minimap-panel', 'player-panel'];
  function actorFadeBox(rect, actor, rotated) {
    const {x,y} = depthView ? actorProjection(actor) :
      {x:worldX(actor.x)+TILE/2, y:worldY(actor.y)+TILE*.94};
    const left = (x - TILE * 0.6) / camera.w;
    const right = (x + TILE * 0.6) / camera.w;
    const top = (y - TILE * 2) / camera.h;
    const bottom = (y + TILE * 0.3) / camera.h;
    if (rotated) {
      return {
        left: rect.right - bottom * rect.width,
        right: rect.right - top * rect.width,
        top: rect.top + left * rect.height,
        bottom: rect.top + right * rect.height,
      };
    }
    return {
      left: rect.left + left * rect.width,
      right: rect.left + right * rect.width,
      top: rect.top + top * rect.height,
      bottom: rect.top + bottom * rect.height,
    };
  }
  function updateHudFade() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const rotated = isRotatedPresentation();
    const boxes = mainHeroOnField() ? [actorFadeBox(rect, visualActor(player), rotated)] : [];
    const controlled = controlledId && activeMover();
    if (controlled) boxes.push(actorFadeBox(rect, visualActor(controlled), rotated));
    for (const id of HUD_FADE_PANEL_IDS) {
      const el = document.getElementById(id);
      if (!el || el.classList.contains('hidden')) continue;
      const r = el.getBoundingClientRect();
      const over = boxes.some((b) => b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top);
      el.classList.toggle('panel-fade', over);
    }
  }

  function drawMapBackground() {
    if (!FieldAssets.draw(ctx,map.backgroundKey,worldX(0),worldY(0),map.width*TILE,map.height*TILE)) drawGround();
  }

  function setSceneOverlay(draw) { sceneOverlay = draw; render(); }

  function drawFlatTownGates() {
    for (const gate of townGates()) {
      const open=gateOpening(gate.id);
      if (open===1) continue;
      const area=MAPS.sopae.sceneGates[gate.id==='north-gate'?'north':'south'];
      const [a,b,,d]=gate.hitOutline;
      const {x,y,w,h}=map.facilities ? {
        x:a[0]*map.width/map.facilityArtSize.width,y:a[1]*map.height/map.facilityArtSize.height,
        w:(b[0]-a[0])*map.width/map.facilityArtSize.width,h:(d[1]-a[1])*map.height/map.facilityArtSize.height,
      } : area;
      ctx.save();
      ctx.translate(worldX(x),worldY(y));
      ctx.scale(w*TILE/100,h*TILE/100);
      ctx.beginPath();
      gate.cells.forEach(([gx,gy],i)=>{
        if (!map.facilities || sopaeFacilityHp(gate,gx,gy)>0)
          ctx.rect(i*100/gate.cells.length,0,100/gate.cells.length,100);
      });
      ctx.clip();
      for (const side of [-1,1]) {
        ctx.save();
        ctx.translate(side<0 ? 0 : 100,0);
        ctx.scale(-side*(1-open),1);
        ctx.beginPath();ctx.rect(0,0,50,100);ctx.clip();
        paintWoodDoors();
        ctx.restore();
      }
      ctx.restore();
    }
  }

  function paintWoodDoors() {
      const wood = ctx.createLinearGradient(0, 0, 0, 100);
      wood.addColorStop(0, '#281b11');
      wood.addColorStop(.28, '#44301d');
      wood.addColorStop(1, '#3a2718');
      ctx.fillStyle = wood;
      ctx.fillRect(0, 0, 100, 100);
      for (let plank = 0; plank < 10; plank++) {
        const edge = plank * 10;
        ctx.fillStyle = '#20150e';
        ctx.fillRect(edge, 2, 1.8, 96);
        ctx.fillStyle = plank % 2 ? '#59402a' : '#503820';
        ctx.fillRect(edge + 3, 8, 2, 83);
      }
      ctx.fillStyle = '#2b2119';
      ctx.fillRect(0, 22, 100, 7);
      ctx.fillRect(0, 73, 100, 7);
      ctx.fillRect(48.5, 0, 3, 100);
      ctx.fillStyle = '#866343';
      for (const rivetX of [9, 28, 43, 57, 72, 91]) {
        ctx.fillRect(rivetX, 24, 2.3, 2.8);
        ctx.fillRect(rivetX, 75, 2.3, 2.8);
      }
      ctx.strokeStyle = '#24190f';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, 96, 96);
  }

  function drawClosedSceneGates() {
    for (const id of closedSceneGates) {
      const { x, y, w, h, sprite, drawDoor = true } = map.sceneGates[id];
      if (!drawDoor) continue;
      if (sprite && FieldAssets.draw(ctx,sprite,worldX(x),worldY(y),w*TILE,h*TILE)) continue;
      ctx.save();
      ctx.translate(worldX(x), worldY(y));
      ctx.scale(w * TILE / 100, h * TILE / 100);
      paintWoodDoors();
      ctx.restore();
    }
  }

  // 남문 지붕처럼 인물보다 앞에 와야 하는 배경 부분만 같은 좌표에 다시 그린다.
  function drawMapForegroundCrops(crops) {
    if (!crops.length) return;
    const img=FieldAssets.get(map.backgroundKey);
    if (!FieldAssets.ready(img)) return;
    const worldW=map.width*TILE, worldH=map.height*TILE;
    for (const c of crops) {
      const x = worldX(c.x*map.width), y = worldY(c.y*map.height);
      const w = c.w*worldW, h = c.h*worldH;
      if (x + w <= 0 || y + h <= 0 || x >= camera.w || y >= camera.h) continue;
      ctx.save();
      if (map.battleShade) ctx.filter = 'brightness(.78)';
      if (c.outline) {
        ctx.beginPath();
        c.outline.forEach(([x,y],i) => {
          const px = worldX(x*map.width), py = worldY(y*map.height);
          if (i === 0) ctx.moveTo(px,py);
          else ctx.lineTo(px,py);
        });
        ctx.closePath();
        ctx.clip();
      }
      FieldAssets.draw(ctx,map.backgroundKey,
        x,y,w,h,
        c.x*img.naturalWidth,c.y*img.naturalHeight,c.w*img.naturalWidth,c.h*img.naturalHeight,true);
      ctx.restore();
    }
  }

  function drawMapLandmarkLabels() {
    for (const d of (map.decor || [])) {
      if (d.type !== 'mapLabel') continue;
      const label = decorLabel(d);
      if (!label) continue;
      const x = worldX(d.x), y = worldY(d.y);
      if (d.paperNotice) {
        ctx.fillStyle = '#4b3820';
        ctx.fillRect(x-10,y+5,20,23);
        ctx.fillStyle = '#e8d5a5';
        ctx.fillRect(x-7,y+7,14,15);
        ctx.fillStyle = '#88724c';
        for (let line = 10; line < 20; line += 3) ctx.fillRect(x-4,y+line,8,1);
      }
      drawTag(x, y, label, 'rgba(50,40,29,.82)');
    }
  }

  function drawGround() {
    const sx = Math.max(0, Math.floor(camera.x/TILE)-1);
    const sy = Math.max(0, Math.floor(camera.y/TILE)-1);
    const ex = Math.min(map.width-1, Math.ceil((camera.x+camera.w)/TILE)+1);
    const ey = Math.min(map.height-1, Math.ceil((camera.y+camera.h)/TILE)+1);
    // 탁현은 그래픽을 초기화한 상태라, 타일 종류에 상관없이 흙바닥 하나로 빈틈없이 덮는다.
    const uniformDirt = mapId === 'takhyeon';
    for (let y=sy; y<=ey; y++) {
      for (let x=sx; x<=ex; x++) {
        const t = map.tiles[y][x];
        const px=worldX(x), py=worldY(y);
        const key = uniformDirt ? 'tile_dirt_rich' : (t===1 ? 'tile_road' : t===3 ? 'tile_water' : t===5 ? 'tile_rough' : 'tile_grass');
        if (!FieldAssets.tile(ctx,key,px,py,TILE)) {
          ctx.fillStyle = uniformDirt ? '#c6b084' : (t===1 ? '#c6b084' : t===3 ? '#678b92' : t===5 ? '#7d7259' : '#829762');
          ctx.fillRect(px,py,TILE,TILE);
        }
      }
    }

    if (uniformDirt) return;
    // 시장 중심부는 흙길을 넓게 깔아 도시 생활권이 한눈에 읽히게 한다. (탁현 외 맵에서만 사용)
    for (let y=6; y<=14; y++) for (let x=4; x<=24; x++) {
      if (map.tiles[y] && map.tiles[y][x] === 0) FieldAssets.tile(ctx,'tile_dirt',worldX(x),worldY(y),TILE);
    }
  }

  // 화염 타일 연출 - 전용 이미지(tile_fire)가 field-assets.js 매니페스트에
  // 등록되면 그걸 그대로 쓰고, 아직 없으면 절차적으로 그린 불꽃으로 대신한다
  // (다른 배경 그래픽들이 PNG 우선/도형 대체로 그려지는 방식과 동일하다).
  function drawSceneEffects() {
    const effect = map.sceneEffect;
    if (!effect) return;
    const time = performance.now() / 1000;
    for (const [index, [x, y]] of effect.points.entries()) {
      const px = worldX(x), py = worldY(y);
      if (px < -100 || py < -100 || px > camera.w + 100 || py > camera.h + 150) continue;
      const frame = index % 3;
      const flicker = Math.sin(time * 7 + index) * 4;
      ctx.save();
      ctx.globalAlpha = .49;
      FieldAssets.draw(ctx,effect.key,px-43,py-118+Math.sin(time*2+index)*5,92,126,
        frame*512,512,512,512,true);
      ctx.globalAlpha = .92 + Math.sin(time*11+index)*.08;
      FieldAssets.draw(ctx,effect.key,px-43,py-77-flicker,88,91+flicker,
        frame*512,0,512,512,true);
      ctx.restore();
    }
  }

  function setSceneEffect(effect) {
    clearInterval(sceneEffectsTimer);
    map.sceneEffect = effect;
    sceneEffectsTimer = effect ? setInterval(() => {
      if (document.getElementById('screen-explore').classList.contains('active')) render();
    }, 90) : null;
    render();
  }

  function drawFireTiles() {
    if (!mapId) return;
    const tiles = StatusEffects.fireTilesForMap(mapId);
    if (!tiles.length) return;
    const time = reducedMotion.matches ? 0 : performance.now() / 1000;
    for (const eff of tiles) {
      const p = depthView && world.project(eff.x+.5,eff.y+.5,world.level(eff.x+.5,eff.y+.5));
      const px = p ? p.x-TILE/2 : worldX(eff.x), py = p ? p.y-TILE*.6 : worldY(eff.y);
      if (px < -TILE || py < -TILE || px > camera.w || py > camera.h) continue;
      const wave = time * 9 + eff.x * 1.3 + eff.y;
      ctx.save();
      ctx.translate(px + TILE / 2, py + TILE * 0.6);
      ctx.scale(1 + .11 * Math.sin(wave), 1 + .15 * Math.cos(wave));
      const tip = 4 * Math.sin(wave);
      ctx.fillStyle = 'rgba(210,50,20,.5)';
      ctx.beginPath(); ctx.ellipse(0, 3, 13, 8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,130,30,.88)';
      ctx.beginPath();
      ctx.moveTo(tip, -15); ctx.quadraticCurveTo(10, -1, 4, 9); ctx.quadraticCurveTo(9, 3, 0, 11);
      ctx.quadraticCurveTo(-9, 3, -4, 9); ctx.quadraticCurveTo(-10, -1, tip, -15);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,215,90,.92)';
      ctx.beginPath();
      ctx.moveTo(0, -6); ctx.quadraticCurveTo(4, 2, 2, 8); ctx.quadraticCurveTo(0, 5, -2, 8); ctx.quadraticCurveTo(-4, 2, 0, -6);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  const statusShortNames = {
    stratBlocked:'책략봉쇄', noCounter:'반격불가', guaranteedCapture:'포박 가능',
    moveMoraleCost:'이동 시 사기↓', forceFirstStrike:'선제공격', doubleAttack:'연속 공격',
    ganpa:'간파', bangye:'반계', immune:'면역', evade:'회피', rangeOverride:'사거리↑',
    forceTypeAdvantage:'상성 우위', ignoreTypeDisadvantage:'상성 불리 무효',
  };
  const armyBadges = [];
  const statusIcons = {
    confuse:['↻','#ffd57d'], fear:['≋','#c197fb'], taunt:['➜','#ff9280'],
    dmgTakenMult:['◇','#e0bd9f'], dmgDealtMult:['⚔','#e6a87c'],
    stratBlocked:['⊘','#c197fb'], apMult:['ϟ','#eac47d'], moveCostMult:['»','#98ceef'],
    noCounter:['⊣','#ff9280'], gradeBoost:['★','#ffd57d'], evade:['≈','#98ceef'],
    immune:['◆','#acdba0'], forceFirstStrike:['⚡︎','#ffd57d'], doubleAttack:['Ⅱ','#e6a87c'],
    guaranteedCapture:['⌗','#ff9280'], moveMoraleCost:['↓','#ff9280'],
    stratSuccessMult:['策','#c197fb'], rangeOverride:['◎','#98ceef'],
    forceTypeAdvantage:['▲','#acdba0'], ignoreTypeDisadvantage:['◇','#acdba0'],
    ganpa:['◉','#98ceef'], bangye:['↶','#c197fb'],
  };
  const statusPriority = ['confuse','fear','taunt','stratBlocked','apMult','moveCostMult','noCounter'];

  function armyStatusText(status) {
    const {type,magnitude,turnsLeft,untilUsed} = status;
    const signed = {apMult:'행동력', moveCostMult:'이동비용', dmgDealtMult:'주는 피해',
      dmgTakenMult:'받는 피해', stratSuccessMult:'책략 성공률'}[type];
    const name = signed ? signed + (magnitude < 1 ? '↓' : '↑')
      : type === 'gradeBoost' ? '등급' + (magnitude < 0 ? '↓' : '↑')
      : statusShortNames[type] || StatusEffects.LABELS[type];
    return name + (untilUsed ? ' 1회' : ` ${turnsLeft}턴`);
  }

  function armyEffects(id, army, position) {
    const statuses = [...StatusEffects.activeStatuses(id),...StatusEffects.activeStatuses(army.deputy)]
      .filter((status,i,all)=>all.findIndex(other=>other.type===status.type)===i)
      .sort((a,b)=>(statusPriority.indexOf(a.type)+1 || 99)-(statusPriority.indexOf(b.type)+1 || 99));
    const effects = statuses.map(status=>{
      const [glyph,color] = statusIcons[status.type] || ['•','#e9d8b4'];
      const directional = ['apMult','moveCostMult','dmgDealtMult','dmgTakenMult','stratSuccessMult','gradeBoost'].includes(status.type);
      const down = status.type === 'gradeBoost' ? status.magnitude<0 : status.magnitude<1;
      return {type:status.type,glyph:directional ? glyph+(down?'↓':'↑') : glyph,color,
        count:status.untilUsed ? '1' : String(status.turnsLeft),label:armyStatusText(status)};
    });
    if (StatusEffects.chainedWith(id).length) effects.push({glyph:'∞',color:'#c197fb',count:'',label:'연환'});
    if (position && StatusEffects.fireTilesForMap(mapId).some(f=>f.x===position.x && f.y===position.y)) {
      effects.unshift({glyph:'火',color:'#f49b65',count:'',label:'화염 위'});
    }
    return effects;
  }

  function drawArmyBadges() {
    const occupied = [];
    ctx.save();
    ctx.font = 'bold 11px "Noto Sans KR", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    armyBadges.sort((a,b)=>a.y-b.y || a.x-b.x);
    for (const badge of armyBadges) {
      const {id,army,x,y} = badge;
      const effects = armyEffects(id,army,badge.position);
      const displayed = effects.slice(0,2);
      if (effects.length>2) displayed.push({glyph:`+${effects.length-2}`,color:'#e9d8b4',count:''});
      const name = `${ROSTER[id].name} ${army.troop.toLocaleString()}`;
      const nameWidth = Math.ceil(ctx.measureText(name).width);
      const widths = displayed.map(effect=>Math.ceil(ctx.measureText(effect.glyph+effect.count).width)+10);
      const w = nameWidth+16+widths.reduce((sum,width)=>sum+width,0);
      const left = Math.max(2,Math.min(x-w/2,canvas.width-w-2));
      if (x<0 || x>canvas.width || y<0 || y>canvas.height) continue;
      let top = Math.max(2,y-15);
      const overlaps = value=>occupied.some(r=>left<r.left+r.w+2 && left+w+2>r.left &&
        value<r.top+20 && value+20>r.top);
      const candidates = [top,top-20,top+20,top-40,top+40];
      const available = candidates.find(value=>value>=2 && value+18<=canvas.height && !overlaps(value));
      if (available != null) top = available;
      Object.assign(badge,{left,top,w});
      occupied.push(badge);
      ctx.fillStyle = '#211c1af2';
      ctx.beginPath(); ctx.roundRect(left,top,w,18,4); ctx.fill();
      const active = id === (controlledId || GameState.mainHero) && (!warRoundActive || activeCommanderId===id);
      if (active) { ctx.strokeStyle='#efca73'; ctx.lineWidth=1.4; ctx.stroke(); }
      ctx.fillStyle = badge.friendly ? '#8fbc74' : '#dc7769';
      ctx.fillRect(left+4,top+5,3,8);
      ctx.fillStyle = '#fff3da'; ctx.fillText(name,left+10,top+9);
      let cursor = left+nameWidth+14;
      displayed.forEach((effect,index)=>{
        ctx.fillStyle = '#594052'; ctx.fillRect(cursor-1,top+3,widths[index]-3,12);
        ctx.fillStyle = effect.color;
        if (effect.type === 'confuse' || effect.type === 'dmgTakenMult') {
          drawArmyBadgeSymbol(effect,cursor+5,top+9);
          const detail = effect.type === 'dmgTakenMult' ? effect.glyph.slice(1)+effect.count : effect.count;
          ctx.fillText(detail,cursor+10,top+9);
        } else ctx.fillText(effect.glyph+effect.count,cursor+1,top+9);
        cursor += widths[index];
      });
    }
    ctx.restore();
  }

  function drawArmyBadgeSymbol(effect,x,y) {
    ctx.strokeStyle = effect.color;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    if (effect.type === 'confuse') {
      for (let i=0;i<=16;i++) {
        const angle = i/16*Math.PI*3;
        const radius = .5+i*.23;
        ctx.lineTo(x+Math.cos(angle)*radius,y+Math.sin(angle)*radius);
      }
    } else {
      ctx.moveTo(x-3.5,y-3.5); ctx.lineTo(x+3.5,y-3.5);
      ctx.lineTo(x+3,y); ctx.lineTo(x,y+4);
      ctx.lineTo(x-3,y); ctx.closePath();
    }
    ctx.stroke();
  }

  function drawArmyStatuses() {
    const now = performance.now();
    for (const [id,effect] of statusMotions) {
      if (now-effect.started>=STATUS_MOTION_MS || !StatusEffects.hasStatus(id,effect.type)) statusMotions.delete(id);
      else {
        const badge = armyBadges.find(item=>item.id===id);
        if (badge) drawStatusMotion(effect,badge.position,badge.x,(badge.top ?? badge.y)-10,(now-effect.started)/STATUS_MOTION_MS);
      }
    }
  }

  function drawStatusMotion(effect, data, x, y, progress) {
    ctx.save();
    ctx.translate(x,y);
    ctx.globalAlpha = Math.min(1,(1-progress)*3);
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    if (effect.type === 'confuse') {
      ctx.rotate(progress * Math.PI * 2);
      ctx.strokeStyle = '#ffd57d';
      ctx.beginPath();
      for (let i = 0; i <= 30; i++) {
        const angle = i/30 * Math.PI * 3;
        const radius = 1 + i/3;
        ctx.lineTo(Math.cos(angle)*radius,Math.sin(angle)*radius);
      }
      ctx.stroke();
    } else if (effect.type === 'fear') {
      ctx.translate(0,progress * 14 - 9);
      ctx.strokeStyle = '#bd8bff';
      ctx.shadowColor = '#a65cff';
      ctx.shadowBlur = 9;
      for (let offset = -6; offset <= 6; offset += 6) {
        ctx.beginPath();
        ctx.moveTo(-10,offset-4); ctx.lineTo(0,offset+2); ctx.lineTo(10,offset-4);
        ctx.stroke();
      }
    } else {
      const caster = effect.sourceId && liveNpcs.find(n => n.id === effect.sourceId || ROSTER[n.id]?.deputy === effect.sourceId ||
        (playerArmyFor(n.id)?.deputy === effect.sourceId));
      const source = caster || (effect.sourceId && [GameState.mainHero,GameState.army?.deputy].includes(effect.sourceId) ? player : null);
      ctx.rotate(source ? Math.atan2(source.y-data.y,source.x-data.x) : -Math.PI/2);
      ctx.translate(progress*12,0);
      ctx.strokeStyle = '#ff8068';
      ctx.beginPath();
      ctx.moveTo(-10,0); ctx.lineTo(9,0); ctx.lineTo(3,-6);
      ctx.moveTo(9,0); ctx.lineTo(3,6); ctx.stroke();
    }
    ctx.restore();
  }

  function decorBuildingKey(d) {
    if (d.type === 'gate') return 'building_gate';
    // 탁현은 새로 그려진 v6 건물 세트를 쓰고, 다른 맵은 기존 건물 스프라이트를 그대로 유지한다
    // (한 맵 안에서 신/구 화풍이 섞이지 않도록).
    if (mapId !== 'takhyeon') {
      if (d.label === '관아') return 'building_yamen';
      if (d.label === '주막') return 'building_tavern';
      if ((d.label || '').includes('상점')) return 'building_shop';
      return 'building_house';
    }
    if (d.label === '세력 막사') return 'v6_camp_yubi';
    if ((d.label || '').includes('상점')) return 'v6_house_side';
    if (d.label === '주막') return 'v6_house_side';
    return 'v6_house_front';
  }

  // residenceIds를 쓰면 진등·진규처럼 한 집을 함께 쓰는 경우도 처리할 수 있다.
  function decorLabel(d) {
    if (d.storyGate && !GameState.flags[d.storyGate]) return null;
    if (d.closedLabel && closedSceneGates.has(d.gateId)) return d.closedLabel;
    const ids=d.residenceIds || (d.residenceId ? [d.residenceId] : null);
    if (!ids) return d.label;
    const met=ids.some(id => ['met','recruited'].includes(GameState.npcStatus[id]));
    return met ? (d.revealedLabel || null) : d.label;
  }

  function drawBackDecor() {
    for (const d of (map.decor || [])) {
      if (d.type === 'building' || d.type === 'gate') drawRasterBuilding(d);
      else if (d.type === 'stall') drawRasterProp(`stall_${d.tone||'tan'}`,d,96,80,2.15);
      else if (d.type === 'well') drawRasterProp('well',d,80,80,1.0);
      else if (d.type === 'cart') drawRasterProp('cart',d,120,72,1.0);
      else if (d.type === 'crate') drawRasterProp('crate',d,40,40,.9);
      else if (d.type === 'lanterns') drawRasterProp('lanterns',d,160,60,1.0);
    }
  }

  function drawFrontDecor() {
    // Trees are kept in the foreground pass so walking behind a landmark feels spatial.
    for (const d of (map.decor || [])) {
      if (d.type === 'tree') {
        const key = (d.landmark || (d.scale||1)>1.2) ? 'tree_big' : 'tree_small';
        const baseW = key==='tree_big' ? 128 : 72;
        const baseH = key==='tree_big' ? 128 : 84;
        const s = d.scale || 1;
        FieldAssets.draw(ctx,key,worldX(d.x)-baseW*s/2,worldY(d.y)-baseH*s*.78,baseW*s,baseH*s);
      }
    }
  }

  function drawRasterBuilding(d) {
    const key=decorBuildingKey(d);
    const img=FieldAssets.get(key);
    const camp=d.label==='세력 막사';
    const targetW=camp ? 5*TILE : d.w*TILE;
    let targetH=d.h*TILE;
    if (FieldAssets.ready(img)) targetH=targetW*(img.naturalHeight/img.naturalWidth);
    const dx=worldX(camp ? d.x-1 : d.x);
    const footY=worldY(d.y+d.h);
    if (!FieldAssets.draw(ctx,key,dx,footY-targetH,targetW,targetH)) return;
    const label=decorLabel(d);
    if (label) drawTag(dx+targetW/2, footY-targetH+24, label, 'rgba(50,40,29,.86)');
  }

  function drawRasterProp(key,d,baseW,baseH,scale) {
    const s=scale||1;
    const w=baseW*s,h=baseH*s;
    FieldAssets.draw(ctx,key,worldX(d.x)-w/2,worldY(d.y)-h*.65,w,h);
  }

  function drawAreaLabels() {
    for (const l of (map.areaLabels||[])) {
      const x=worldX(l.x), y=worldY(l.y);
      if (x < -100 || x > canvas.width+100 || y < -40 || y > canvas.height+40) continue;
      ctx.fillStyle='rgba(50,42,32,.50)';ctx.fillRect(x-35,y-13,70,19);
      ctx.fillStyle='#f0e3c2';ctx.font='11px "Noto Sans KR",sans-serif';ctx.textAlign='center';ctx.fillText(l.text,x,y+1);
    }
  }

  function drawAmbient(p, hasEvent) {
    const x=worldX(p.x)+TILE/2, y=worldY(p.y)+TILE*.88;
    const role = ['merchant','farmer','woman','elder','guard','child','porter'].includes(p.archetype) ? p.archetype : 'farmer';
    const key=`npc_${role}`;
    if (!FieldAssets.sprite(ctx,key,x,y,p._dir||'down',p._walkFrame || 0,96,96,.67,3,.70)) {
      drawPersonSprite(x,y,{ palette:PALETTES[p.palette]||PALETTES.ash, archetype:p.archetype, scale:.9, dir:p._dir });
    }
    // 가끔 지나가는 백성 중 한 명에게 짧은 대화거리가 생기면, 말 걸 수 있다는 표시로 말풍선을 띄운다.
    if (hasEvent) {
      ctx.fillStyle='rgba(45,40,34,.82)';ctx.beginPath();ctx.roundRect(x-13,worldY(p.y)-18,26,17,7);ctx.fill();
      ctx.fillStyle='#eadfca';ctx.font='bold 13px sans-serif';ctx.textAlign='center';ctx.fillText('…',x,worldY(p.y)-6);
    }
  }

  const armyEscortSprites = {
    archer:{key:'escort_archer',size:46},
    cavalry:{key:'escort_cavalry',size:58},
  };
  const escortFacing = {down:[0,0],up:[1,0],left:[0,1],right:[1,1]};
  const escortCell = 128;

  function drawArmyEscort(actor, dir, frame, bump, army) {
    const sprite = armyEscortSprites[unitTypeOf(army)];
    const mounted = sprite === armyEscortSprites.cavalry;
    const side = dir === 'left' ? 1 : dir === 'right' ? -1 : 0;
    const depth = dir === 'up' ? (mounted ? .88 : .72) : (mounted ? -.64 : -.48);
    const spread = mounted ? .73 : .59;
    for (const offset of [-spread,spread]) {
      const x = worldX(actor.x + (side ? side*(mounted ? .8 : .63) : offset)) + TILE/2;
      const y = worldY(actor.y + (side ? offset*.72 : depth)) + TILE*.9 - bump;
      if (sprite) {
        const [column,row] = escortFacing[dir] || escortFacing.down;
        const bob = frame === 1 ? 2 : 0;
        if (FieldAssets.draw(ctx,sprite.key,x-sprite.size/2,y-sprite.size-bob,sprite.size,sprite.size,
          column*escortCell,row*escortCell,escortCell,escortCell)) continue;
      }
      if (!FieldAssets.sprite(ctx,'npc_guard',x,y,dir,frame,96,96,.42,3,.44)) {
        drawPersonSprite(x,y,{palette:PALETTES.ash,archetype:'guard',scale:.67,dir});
      }
    }
  }

  function drawNpc(n) {
    const rd=ROSTER[n.id]; if(!rd) return;
    drawSopaeActiveRing(n,n.id,.9);
    const x=worldX(n.x)+TILE/2, y=worldY(n.y)+TILE*.9-attackBumpOffset(n.id);
    if (n.sceneProp === 'habiWeddingCart') {
      const dir = n._dir || n.direction;
      const horizontal = dir === 'left' || dir === 'right';
      const w = TILE * (horizontal ? 2.2 : 1.0), h = TILE * (horizontal ? 1.25 : 2.05);
      ctx.save();
      ctx.translate(x,y);
      if (dir === 'left') ctx.scale(-1,1);
      FieldAssets.draw(ctx,'habi_wedding_carriage',-w/2,-h,w,h,
        horizontal ? 911 : 237, horizontal ? 230 : 15, horizontal ? 808 : 402, horizontal ? 463 : 850, true);
      ctx.restore();
      return;
    }
    const met=!!GameState.npcStatus[n.id];
    const hidden=n.discoverable && !met;
    const scholar=isScholarType(rd);
    const role=scholar ? 'scholar' : 'guard';

    // 미발견 인물은 군중처럼 보이고, 발견 뒤에는 ROSTER에 붙어있는 전용/세력별
    // HD 시트로 바뀐다 (스프라이트 스펙 자체는 js/data/roster.js에 정의됨).
    const spec = n.sprite || (!hidden && rd.sprite) || { key:`npc_${role}`, fw:96, fh:96, sx:.67, sy:.70 };
    const dir = n._dir || n.dir || 'down';
    const frame = n._walkFrame || 0;
    const fieldArmy = !n.personOnly && playerArmyFor(n.id);
    const enemyArmy = !hidden && !n.personOnly && rd.kind === 'enemy' &&
      GameState.npcStatus[n.id] !== 'recruited' && rd.troop > 0;
    const scriptedArmy = n.labelFromArmy && armyFor(n.id);
    const scriptedFieldArmy = scriptedArmy?.troop > 0;
    const escortArmy = fieldArmy || scriptedArmy || rd;
    const escort = n.sceneArmy || fieldArmy?.troop > 0 || enemyArmy || scriptedFieldArmy;
    if (escort && dir !== 'up') drawArmyEscort(n,dir,frame,attackBumpOffset(n.id),escortArmy);
    const drawn=FieldAssets.sprite(ctx,spec.key,x,y,dir,frame,spec.fw,spec.fh,spec.sx,3,spec.sy);
    if (!drawn) {
      const palette=hidden
        ? {robe:'#72746e',dark:'#474a47',trim:'#9d9e94',skin:'#d1aa80'}
        : scholar
          ? {robe:'#536c73',dark:'#33464b',trim:'#b0c2b5',skin:'#d5ab82'}
          : {robe:'#725245',dark:'#49362f',trim:'#b69b75',skin:'#d0a67d'};
      drawPersonSprite(x,y,{palette,archetype:scholar?'scholar':'warrior',scale:1.04,dir:'down',heroId:n.id});
    }

    if (escort && dir === 'up') drawArmyEscort(n,dir,frame,attackBumpOffset(n.id),escortArmy);

    // 하비 관청 모병 5인 - 아직 안 써본 인물은 머리 위에 [?], 3달을 기다린
    // 진규만 준비되면 [!]로 바뀌어 "가서 받아오자"를 알려준다.
    const habiMark = (typeof habiRecruitMark === 'function') ? habiRecruitMark(n.id) : null;
    if (habiMark) {
      // 이름표(drawTag)가 y-35~y-17 범위를 차지하므로, 그보다 위에 그려야
      // 이 말풍선이 이름표에 덮여 사라지지 않는다.
      ctx.fillStyle='rgba(45,40,34,.82)';ctx.beginPath();ctx.roundRect(x-13,worldY(n.y)-53,26,17,7);ctx.fill();
      ctx.fillStyle='#eadfca';ctx.font='bold 13px sans-serif';ctx.textAlign='center';ctx.fillText(habiMark,x,worldY(n.y)-41);
    }

    // 등용된 장수는 마을에 남아 모병/훈련을 돕는다 - 이름표에 담당 역할을 표기한다.
    // 오프셋(-20)은 캐릭터 머리 위로 확실히 띄우기 위한 값 - 예전엔 -7이라
    // 얼굴에 이름표가 겹쳐 보였다.
    const badgeArmy = fieldArmy || (enemyArmy || n.sceneArmy ? rd : scriptedFieldArmy ? armyFor(n.id) : null);
    if (!n._atResidence && badgeArmy?.troop > 0) {
      armyBadges.push({id:n.id,army:badgeArmy,x,y:worldY(n.y)-20,friendly:!!fieldArmy,
        position:{x:n.tileX ?? n.x,y:n.tileY ?? n.y}});
      drawDamageFloat(n.id,x,worldY(n.y)-35);
    } else if (n.sceneArmy) {
      drawTag(x,worldY(n.y)-20,n.label,'#40372c');
    } else if (GameState.npcStatus[n.id] === 'recruited' && !fieldArmy) {
      drawTag(x, worldY(n.y)-20, `${rd.name} · ${scholar ? '모병' : '훈련'}`, '#2f4d33');
    } else if (n._atResidence) {
      drawTag(x, worldY(n.y)-20, n._label || `${rd.name}의 집`, '#72542f');
    } else if (!hidden) {
      // 거주지 없이 discoverable로만 등장하는 인물(염유/전예 등)은 지도 데이터의
      // label이 발견 전 군중 표시를 위해 빈 문자열이라, 발견된 뒤에도 그대로
      // 빈 값이면 이름표가 영영 안 뜬다 - 그 경우 본명(rd.name)으로 대신한다.
      // 적 군세는 이름표 대신 [잔여병사/무력등급/지력등급]을 표기해 교전 전 전력을 가늠할 수 있게 한다.
      // rd.troop/능력치는 전투 결과에 따라 실시간으로 바뀌므로 매 프레임 다시 계산한다.
      const baseLabel = n.label || rd.name;
      const label = n.formation ? baseLabel : clickableLabelFor(n,rd);
      drawTag(x, worldY(n.y)-20, label, '#40372c');
      drawDamageFloat(n.id, x, worldY(n.y)-35);
    } else if (hidden && Math.abs(n.x-player.x)+Math.abs(n.y-player.y)<=3) {
      ctx.fillStyle='rgba(45,40,34,.82)';ctx.beginPath();ctx.roundRect(x-13,worldY(n.y)-18,26,17,7);ctx.fill();
      ctx.fillStyle='#eadfca';ctx.font='bold 13px sans-serif';ctx.textAlign='center';ctx.fillText('…',x,worldY(n.y)-6);
    }
  }

  function drawSopaeActiveRing(actor,id,footY) {
    if (!isSopaeSiege() || activeCommanderId !== id) return;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(worldX(actor.x)+TILE/2,worldY(actor.y)+TILE*footY,16,7,0,0,2*Math.PI);
    ctx.fillStyle = '#96752688';
    ctx.strokeStyle = '#ffdd7e';
    ctx.lineWidth = 2;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawHero(hero, showName=true) {
    drawSopaeActiveRing(hero,GameState.mainHero,.94);
    const id=GameState.mainHero;
    const x=worldX(hero.x)+TILE/2, y=worldY(hero.y)+TILE*.94;
    const spriteY=y-attackBumpOffset(id);
    const key=id==='gwanwoo' ? 'hero_gwanwoo' : 'hero_jangbi';
    const frame=hero._walkFrame || 0;
    const army = GameState.army;
    if (army?.troop > 0 && hero.dir !== 'up') drawArmyEscort(hero,hero.dir,frame,attackBumpOffset(id),army);
    const spec = ROSTER[id]?.sprite;
    const drawn = spec?.directional
      ? FieldAssets.sprite(ctx,spec.key,x,spriteY,hero.dir,frame,spec.fw,spec.fh,spec.sx,3,spec.sy)
      : id === 'gwanwoo'
      ? FieldAssets.sprite(ctx,key,x,spriteY,hero.dir,frame,136,144,.43,3,.445)
      : FieldAssets.sprite(ctx,key,x,spriteY,hero.dir,frame,362,362,.18,3,.18);
    if (!drawn) {
      const palette=id==='gwanwoo'
        ? {robe:'#356547',dark:'#253e31',trim:'#a88749',skin:'#b56d54'}
        : {robe:'#7b4035',dark:'#4d2b27',trim:'#b58c4f',skin:'#bd795e'};
      drawPersonSprite(x,spriteY,{palette,archetype:'hero',scale:1.17,dir:hero.dir,heroId:id});
    }
    if (army?.troop > 0 && hero.dir === 'up') drawArmyEscort(hero,hero.dir,frame,attackBumpOffset(id),army);
    // Named hero marker stays subtle: unique color/weapon should do most of the work.
    // 출정 중(군세 편성 완료)에는 적 군세와 같은 형식으로 [병력/무력/지력]을 함께 표기한다.
    if (army?.troop > 0) {
      armyBadges.push({id,army,x,y:y-64,friendly:true,position:{x:hero.tileX ?? hero.x,y:hero.tileY ?? hero.y}});
      drawDamageFloat(id, x, y-79);
    } else if (showName) {
      ctx.fillStyle='rgba(32,46,31,.82)';ctx.beginPath();ctx.roundRect(x-19,y-75,38,16,7);ctx.fill();
      ctx.fillStyle='#e9dcae';ctx.font='bold 10px "Noto Sans KR",sans-serif';ctx.textAlign='center';ctx.fillText(ROSTER[id].name,x,y-64);
    }
  }

  // Fallback procedural person (used only while PNG assets are loading).
  function drawPersonSprite(x,y,opt) {
    const p=opt.palette, s=opt.scale||1;
    ctx.save(); ctx.translate(Math.round(x),Math.round(y)); ctx.scale(s,s);
    ctx.fillStyle='rgba(35,31,26,.22)';ctx.beginPath();ctx.ellipse(0,2,11,5,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle=p.dark;ctx.fillRect(-7,-12,5,13);ctx.fillRect(2,-12,5,13);
    ctx.fillStyle=p.robe;ctx.beginPath();ctx.moveTo(-10,-30);ctx.lineTo(10,-30);ctx.lineTo(12,-10);ctx.lineTo(-12,-10);ctx.closePath();ctx.fill();
    ctx.fillStyle=p.trim;ctx.fillRect(-2,-30,4,18);
    ctx.fillStyle=p.skin;ctx.fillRect(-7,-42,14,13);
    ctx.fillStyle=p.dark;ctx.fillRect(-8,-46,16,5);
    if (opt.heroId==='gwanwoo') { ctx.fillStyle='#262523';ctx.fillRect(-5,-29,10,17);ctx.fillRect(13,-43,3,47); }
    ctx.restore();
  }

  function drawTag(x,y,text,bg) {
    ctx.font='11px "Noto Sans KR",sans-serif';
    const w=Math.max(50,ctx.measureText(text).width+14);
    ctx.fillStyle=bg||'rgba(46,40,32,.82)';ctx.fillRect(x-w/2,y-15,w,18);
    ctx.fillStyle='#f3e5c5';ctx.textAlign='center';ctx.fillText(text,x,y-2);
  }

  // 전투로 병력이 줄어들 때 [OO군세 · 병0000명 · 무S · 지B] 이름표 바로 위에
  // "-320" 같은 숫자가 뿅 떠올랐다가 위로 흐르며 사라지는 연출. id별로 하나만
  // 유지한다(턴제라 같은 대상에 두 피해가 겹칠 일이 거의 없어 단순하게 둔다).
  const damageFloats = Object.create(null); // id -> { text, start }
  const DAMAGE_FLOAT_MS = 900;
  const DAMAGE_FLOAT_RISE = 26;
  let damageFloatTimer = null;
  function showDamageFloat(id, amount) {
    if (!id || !amount) return;
    damageFloats[id] = { text: `-${amount}`, start: performance.now() };
    render();
    if (!damageFloatTimer) {
      damageFloatTimer = setInterval(() => {
        const now = performance.now();
        let any = false;
        for (const key in damageFloats) {
          if (now - damageFloats[key].start > DAMAGE_FLOAT_MS) delete damageFloats[key];
          else any = true;
        }
        render();
        if (!any) { clearInterval(damageFloatTimer); damageFloatTimer = null; }
      }, 40);
    }
  }
  function drawDamageFloat(id, x, tagTopY) {
    const f = damageFloats[id];
    if (!f) return;
    const t = Math.min(1, (performance.now() - f.start) / DAMAGE_FLOAT_MS);
    ctx.save();
    ctx.globalAlpha = 1 - t;
    ctx.fillStyle = '#ff5c4d';
    ctx.font = 'bold 13px "Noto Sans KR",sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(f.text, x, tagTopY - 4 - DAMAGE_FLOAT_RISE * t);
    ctx.restore();
  }

  // 공격할 때 스프라이트가 위로 살짝 까딱 튀었다가 제자리로 돌아오는 아주
  // 단순한 동작(전용 공격 모션 그림 없이도 "쳤다"는 느낌만 준다).
  const attackBumps = Object.create(null); // id -> { start }
  const ATTACK_BUMP_MS = 220;
  const ATTACK_BUMP_HEIGHT = 7;
  let attackBumpTimer = null;
  function showAttackBump(id) {
    if (!id) return;
    attackBumps[id] = { start: performance.now() };
    render();
    if (!attackBumpTimer) {
      attackBumpTimer = setInterval(() => {
        const now = performance.now();
        let any = false;
        for (const key in attackBumps) {
          if (now - attackBumps[key].start > ATTACK_BUMP_MS) delete attackBumps[key];
          else any = true;
        }
        render();
        if (!any) { clearInterval(attackBumpTimer); attackBumpTimer = null; }
      }, 30);
    }
  }
  function attackBumpOffset(id) {
    const b = attackBumps[id];
    if (!b) return 0;
    const t = Math.min(1, (performance.now() - b.start) / ATTACK_BUMP_MS);
    return Math.sin(t * Math.PI) * ATTACK_BUMP_HEIGHT; // 0 -> 최대 -> 0으로 살짝 튀었다 돌아온다
  }

  function drawLocationRibbon() {
    ctx.fillStyle='rgba(34,30,25,.65)';ctx.fillRect(12,12,128,27);
    ctx.fillStyle='#f2e4c5';ctx.font='bold 12px "Noto Sans KR",sans-serif';ctx.textAlign='left';ctx.fillText(map.name||'',23,30);
  }

  const FOOT_TILES_PER_AP = 10; // 군세와 달리 장수 혼자 이동할 때는 10칸마다 행동력 1을 쓴다
  let footTileCount = 0;

  let movementLocked = false;
  function lockMovement(v) {
    movementLocked = !!v;
    if (movementLocked) clearMovementInput();
  }

  // 저장 불러오기 등으로 임의의 좌표에 플레이어를 옮겨 세운다 (걸어서 이동하는 게
  // 아니므로 행동력 소모나 NPC 상호작용 판정 없이 위치와 카메라만 갱신한다).
  function setPlayerPos(x, y, dir = player.dir) {
    if (!map) return;
    walks.delete(player);
    clearMovementInput();
    player.x = x; player.y = y; player.dir = dir;
    updateCamera(true);
    render();
  }

  function tryMove(dx, dy, { interactOnContact = true } = {}) {
    if (!map || movementLocked || SceneAssets.waiting) return;
    const mover = activeMover();
    if (!mover) return;
    // 지금 조작 중인 쪽의 군세 - 평소엔 관우군(GameState.army), 회남 벌판에서
    // 유비군 차례일 때는 controlledId를 통해 GameState.allyArmy가 된다.
    const activeArmy = controlledId ? (typeof armyFor === 'function' ? armyFor(controlledId) : null) : GameState.army;
    // 혼란에 빠진 군세는 이동할 수 없다.
    if (activeArmy && StatusEffects.isConfused(activeArmy.commanderId)) {
      if (map.onConfusedMove) map.onConfusedMove(activeArmy.commanderId);
      render();
      return;
    }
    const nx=mover.x+dx, ny=mover.y+dy;
    mover.dir = mover._dir = dx<0?'left':dx>0?'right':dy<0?'up':'down';
    if (!isWalkable(nx,ny,activeArmy?.commanderId,mover)) {
      if (interactOnContact && isSopaeSiege()) openSopaeTarget({x:nx,y:ny},npcAt(nx,ny)?.id);
      render();
      return;
    }
    // 지금 조작 대상이 player가 아니라면(유비 차례) player가 서 있는 칸으로는
    // 겹쳐 들어갈 수 없다 - player를 조작할 때 다른 npc 칸으로 못 들어가는 것과
    // 대칭이다(그쪽은 아래 npcAt 검사가 이미 막는다).
    if (mover !== player && mainHeroOnField() && nx === player.x && ny === player.y) { render(); return; }
    const npc=npcAt(nx,ny);
    if (npc && !npc.passThrough) {
      // 조이스틱은 통행만 막고, 대화 버튼으로 직접 상호작용한다.
      if (interactOnContact) interact(npc, false);
      else render();
      return;
    }
    let apSpent = false;
    if (map.apMovement || (map.armyApMovement && activeArmy?.troop > 0)) {
      // 적 AI 행동력(computeAiPath)과 동일한 moveCostMult 배율을 플레이어
      // 이동에도 적용한다 - 나중에 적 책사가 플레이어 쪽에 이 디버프를
      // 걸어도(반대로) 같은 함수로 처리되도록. 기병(unitTypeMoveCostMult)도
      // 같은 자리에서 곱해 2행동력에 3칸을 갈 수 있게 한다.
      const unitCostMult = (activeArmy && typeof unitTypeMoveCostMult === 'function') ? unitTypeMoveCostMult(activeArmy.commanderId) : 1;
      const cost = tileMoveCost(nx,ny) * (activeArmy ? StatusEffects.moveCostMult(activeArmy.commanderId) : 1) * unitCostMult;
      // 유비군 차례(controlledId 있음)에는 관우군과 별개인 allyAp 예산을 쓴다 -
      // 그래야 관우가 이번 라운드에 쓴 행동력과 무관하게 유비군도 자기 몫을 쓸 수 있다.
      const spent = controlledId ? GameState.spendAllyAP(cost) : GameState.spendAP(cost);
      if (!spent) { if (onApBlocked) onApBlocked(); render(); return; }
      apSpent = true;
    } else if (!map.freeFootMovement && !freeFootMovement?.() && footTileCount + 1 >= FOOT_TILES_PER_AP) {
      // 완전히 무제한으로 돌아다니지는 못하도록, 장수 혼자 걷는 이동도 10칸째마다 행동력을 쓴다.
      if (!GameState.spendAP(1)) { if (onApBlocked) onApBlocked(); render(); return; }
      footTileCount = 0;
      apSpent = true;
    } else if (!map.freeFootMovement && !freeFootMovement?.()) {
      footTileCount++;
    }
    const duration = activeArmy ? (ARMY_STEP_MS[unitTypeOf(activeArmy)] ?? ARMY_STEP_MS.infantry) : PLAYER_FOOT_STEP_MS;
    moveFieldActor(mover, nx, ny, duration);
    if (isSopaeSiege() && facilityAt(nx,ny)?.kind === 'wall') {
      sopaeHint('wallMove','성벽 이동은 2 AP를 소모합니다. 성벽 위에서 공격 피해 +30%, 받는 피해 −20%가 적용됩니다.');
    }
    render();
    if (apSpent && onApSpent) onApSpent();
    if (onStep) onStep();
    checkProximityDiscovery();
    return true;
  }

  function checkProximityDiscovery() {
    if (Dialogue.isActive()) return;
    for (const base of liveNpcs) {
      if (!base.discoverable || GameState.npcStatus[base.id]) continue;
      const n=effectiveNpc(base);
      const dist=Math.abs(n.x-player.x)+Math.abs(n.y-player.y);
      if (dist <= (base.discoveryRange || 1)) { interact(n,true); break; }
    }
  }

  function interact(npc, proximity, meta) {
    if (!onInteract) return;
    const firstDiscovery=!!(npc.discoverable && !GameState.npcStatus[npc.id]);
    onInteract(npc.id,{ firstDiscovery, discoveryText:npc.discoveryText||'', proximity:!!proximity, atResidence:!!npc._atResidence, ...(meta||{}) });
  }

  // 지금 조작 중인 대상(player 또는 controlledId)이 실제로 편성된 군세
  // (관우군/유비군)라면 그 군세의 공격 사거리(궁병 2칸, 벽력거/야습 등으로
  // 임시로 늘어난 경우 포함)를, 아니면(마을 npc와 대화 등) 1칸을 돌려준다.
  // interactFacing(정면 상호작용)과 canvas 클릭 판정이 똑같이 이 값을 써야
  // "붙지 않으면 궁병 사거리가 있으나 마나"인 문제가 안 생긴다.
  function controlledArmyRange() {
    const facingId = controlledId || GameState.mainHero;
    const facingArmy = playerArmyFor(facingId);
    return (facingArmy && typeof armyAttackRange === 'function') ? armyAttackRange(facingId, facingArmy) : 1;
  }

  function interactFacing() {
    if (movementLocked || SceneAssets.waiting) return;
    const mover = activeMover();
    if (!mover) return;
    const dirs = mover.dir==='up' ? [[0,-1],[-1,0],[1,0],[0,1]] :
      mover.dir==='down' ? [[0,1],[-1,0],[1,0],[0,-1]] :
      mover.dir==='left' ? [[-1,0],[0,-1],[0,1],[1,0]] : [[1,0],[0,-1],[0,1],[-1,0]];
    if (isSopaeSiege() && activeCommanderId) {
      const enemy = enemiesInScene().filter(id=>sopaeEngagement(activeCommanderId,id))
        .sort((a,b)=>tileDist(mover,npcPos(a))-tileDist(mover,npcPos(b)))[0];
      if (enemy) {
        openSopaeTarget(npcPos(enemy),enemy);
        return;
      }
      for (const [dx,dy] of dirs) {
        const pos = {x:mover.x+dx,y:mover.y+dy};
        if (sopaeCanAttackFacility(activeCommanderId,pos)) {
          openSopaeTarget(pos,npcAt(pos.x,pos.y)?.id);
          return;
        }
      }
      toast('사거리 안에 공격할 수 있는 대상이 없습니다.');
      return;
    }
    // 행동 버튼(정면 상호작용)은 항상 인접 1칸만 본다 - 궁병처럼 사거리가
    // 2 이상인 군세로 먼 적을 공격하는 건 "어느 방향을 보고 있는지"에 기대는
    // 이 버튼보다, 지도에서 적을 직접 클릭하는 쪽이 더 직관적이라 그쪽으로만
    // 열어준다(canvas 클릭 핸들러가 controlledArmyRange()를 그대로 쓴다).
    for (const [dx,dy] of dirs) {
      const x = mover.x+dx, y = mover.y+dy;
      const npc = npcAt(x,y);
      if (npc) { interact(npc,false); return; }
      const rock = mapId === 'sopae_pass' && sopaePassRockAt(x,y);
      if (rock && sopaePassRockHp(rock)>0) { openSopaePassRockAttack(x,y); return; }
      const palisade = mapId === 'nangya' && nangyaPalisadeAt(x,y);
      if (palisade && nangyaPalisadeHp(palisade,x) > 0) { openNangyaPalisadeAttack(x,y); return; }
    }
    for (const ev of ambientEvents) {
      const p = crowd[ev.index];
      if (!p) continue;
      for (const [dx,dy] of dirs) {
        if (p.x === mover.x+dx && p.y === mover.y+dy) {
          const kind = ev.kind;
          ambientEvents = ambientEvents.filter((e) => e !== ev);
          render();
          if (onAmbientInteract) onAmbientInteract(kind);
          return;
        }
      }
    }
  }

  // 마을 체류 중 가끔 지나가던 백성 중 한둘에게 짧은 대화거리를 걸어둔다
  // (최대 AMBIENT_EVENT_MAX명까지 동시에, 이미 걸려있는 사람은 다시 뽑지 않는다).
  function clearAmbientEvents() {
    ambientEvents = [];
    render();
  }

  function rollAmbientEvent(kinds) {
    if (ambientEvents.length >= AMBIENT_EVENT_MAX || !crowd.length || !kinds || !kinds.length) return;
    if (Math.random() >= AMBIENT_EVENT_CHANCE) return;
    const usedIndexes = new Set(ambientEvents.map((e) => e.index));
    const available = crowd.map((_, i) => i).filter((i) => !usedIndexes.has(i));
    if (!available.length) return;
    const index = available[Math.floor(Math.random() * available.length)];
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    ambientEvents.push({ index, kind });
    render();
  }

  function moveFieldActor(actor, x, y, duration) {
    const fromX = actor.x;
    const fromY = actor.y;
    if (x === fromX && y === fromY) return;
    if (inSopae() && (actor===player || !actor.id || isPlayerSide(actor.id) ||
        actor.id==='sopaeScout' || actor.id==='ganong')) {
      for (const gate of townGates()) {
        const crosses=gate.cells.some(([gx,gy])=>{
          if (map.facilities && sopaeFacilityHp(gate,gx,gy)<=0) return false;
          return (gx===fromX && gy===fromY) || (gx===x && (gy===y ||
            (Math.abs(gy-y)===1 && Math.abs(gy-fromY)===2)));
        });
        if (crosses) holdGate(gate,duration+360);
      }
    }
    actor.x = x;
    actor.y = y;
    const dx = x - fromX, dy = y - fromY;
    actor._dir = Math.abs(dx) > Math.abs(dy)
      ? (dx < 0 ? 'left' : 'right')
      : (dy < 0 ? 'up' : 'down');
    actor._stride = actor._stride === 1 ? 2 : 1;
    walks.set(actor, {
      fromX, fromY, toX:x, toY:y, duration,
      start:performance.now(), stride:actor._stride,
    });
  }

  function moveSceneNpcGroup(positions) {
    for (const [id, {x,y}] of Object.entries(positions)) {
      const npc = liveNpcs.find(n => n.id === id);
      if (npc) moveFieldActor(npc,x,y,FOOT_STEP_MS);
    }
    render();
  }

  function npcStepDuration(npc, interval) {
    const unitType = playerArmyFor(npc.id)?.unitType || ROSTER[npc.id]?.unitType;
    return Math.min(interval, ARMY_STEP_MS[unitType] || interval);
  }

  function setSceneGateClosed(id, closed) {
    if (!map?.sceneGates?.[id]) return;
    if (closed) closedSceneGates.add(id);
    else closedSceneGates.delete(id);
    render();
  }

  function shelterResidents() {
    const shelter = map?.siegeShelter;
    if (!shelter) return;
    const { left, right, top, bottom } = shelter.bounds;
    const inside = ({ x, y }) => x > left && x < right && y > top && y < bottom;
    const occupied = new Set([player, ...liveNpcs.map(effectiveNpc), ...crowd]
      .map(({ x, y }) => `${x},${y}`));
    const available = shelter.spots.filter(([x, y]) => isWalkable(x, y) && !occupied.has(`${x},${y}`));
    const evacuate = (person) => {
      if (inside(person)) return person;
      const spot = available.shift();
      if (!spot) return person;
      return { ...person, x:spot[0], y:spot[1] };
    };
    liveNpcs = liveNpcs.map((npc) => {
      const current = effectiveNpc(npc);
      const safe = evacuate(current);
      if (safe === current) return npc;
      const { x, y } = safe;
      return { ...npc, x, y, residence: current._atResidence ? { ...npc.residence, x, y } : npc.residence };
    });
    crowd = crowd.map((person) => {
      const safe = evacuate(person);
      return { ...safe, _homeX:safe.x, _homeY:safe.y, wander:0 };
    });
    ambientEvents = [];
    render();
  }

  async function shelterResidentsThroughSouthGate() {
    clearInterval(crowdTimer);
    const residents=crowd.filter(p=>p.evacuee && p.y>17);
    await passResidents('south-gate',()=>Promise.all(residents.map(async (person,i)=>{
      const x=person.x, side=i%2 ? 1 : -1;
      const end=13+Math.floor(i/2);
      const path=[];
      for(let y=person.y-1;y>=end;y--) path.push({x,y});
      for(let n=1;n<=2;n++) {
        const dest=x+side*n;
        if (!isWalkable(dest,end)) break;
        path.push({x:dest,y:end});
      }
      await new Promise(resolve=>setTimeout(resolve,i*260));
      await new Promise(resolve=>walkFieldPath(person,path,195,resolve,false));
    })));
    shelterResidents();
    startCrowd();
  }

  async function evacuateNorthGate() {
    const residents=['woman','child','farmer','elder','merchant','porter'].map((archetype,i)=>({
      archetype,x:8+i%2,y:6+2*Math.floor(i/2),_dir:'up',wander:0,
    }));
    crowd.push(...residents);
    render();
    await passResidents('north-gate',()=>Promise.all(residents.map(async (person,i)=>{
      const path=[];
      for(let y=person.y-1;y>=1;y--) path.push({x:person.x,y});
      await new Promise(resolve=>setTimeout(resolve,i*180));
      await new Promise(resolve=>walkFieldPath(person,path,175,resolve,false));
      crowd=crowd.filter(p=>p!==person);
      render();
    })));
    await new Promise(resolve=>setTimeout(resolve,550));
  }

  function setSceneExtras(extras) {
    sceneExtras = extras;
    render();
  }

  function removeNpc(id) { liveNpcs=liveNpcs.filter((n)=>n.id!==id); render(); }

  // 정해진 좌표들을 따라 한 칸씩 걸어가는 모습을 보여준 뒤 콜백한다(예: 원술이
  // 순간이동으로 사라지는 대신 성문 안쪽으로 실제로 걸어 들어가는 연출). AI
  // 추적과 달리 경로를 스스로 계산하지 않고 그대로 재생만 하는 단순 스크립트용이다.
  const SCRIPTED_WALK_SPEED = 0.7;
  const SCRIPTED_ARRIVAL_HOLD_MS = 260;

  function walkNpcPath(id, path, stepMs, callback, follow = false) {
    const npc = liveNpcs.find((n) => n.id === id);
    walkFieldPath(npc,path,stepMs,callback,follow);
  }

  function walkPlayerPath(path, stepMs, callback) {
    walkFieldPath(player,path,stepMs,callback,false);
  }

  function walkFieldPath(npc, path, stepMs, callback, follow) {
    if (!npc || !path?.length) { callback?.(); return; }
    const currentPlayer = player;
    const interval = Math.round(stepMs / SCRIPTED_WALK_SPEED);
    const duration = Math.round(npcStepDuration(npc, stepMs) / SCRIPTED_WALK_SPEED);
    let step = 0;
    const tick = () => {
      if (player !== currentPlayer || (npc !== player && !liveNpcs.includes(npc) && !crowd.includes(npc))) return;
      moveFieldActor(npc, path[step].x, path[step].y, duration);
      if (npc === player) player.dir = player._dir || player.dir;
      if (follow) cameraFocus = {actor:npc};
      render();
      step++;
      if (step < path.length) setTimeout(tick, interval);
      else setTimeout(() => {
        if (player !== currentPlayer) return;
        if (cameraFocus?.actor === npc) cameraFocus = { x:npc.x, y:npc.y };
        if (callback) callback();
      }, duration + SCRIPTED_ARRIVAL_HOLD_MS);
    };
    if (mapMedia) mapMedia.then(tick);
    else tick();
  }

  // 스토리 진행에 따라 지도에 새 인물을 등장시킨다 (등무 처치 후 정원지 등장 등).
  function addNpc(id, placement) {
    if (!map || liveNpcs.some((n) => n.id === id)) return;
    const original = map.npcs.find((n) => n.id === id);
    const npc = placement ? { ...original, ...placement, id } : mapId === 'warmap' && original ? {...original} : original;
    if (npc) {
      liveNpcs.push(npc);
      render();
    }
  }

  function absMonth(year, month) { return year * 12 + month; }

  // chance 판정에서 이번 회차에는 등장하지 않기로 정해진 인물인지 (등장 확정 전에는 false를 반환).
  function isRolledInvisible(id) {
    const rd = ROSTER[id];
    return !!(rd && rd.chance != null && GameState.npcVisible[id] === false);
  }

  // 예약된 인물은 늦어도 1~2개월 안에는 등장하도록 한다 - 예전에는 마감기한의 절반까지
  // 늦어질 수 있어 "새 인물이 너무 안 나온다"는 체감으로 이어졌다.
  function scheduleSpawn(id) {
    if (GameState.npcSpawnMonth[id] != null) return;
    const nowAbs = absMonth(GameState.year, GameState.month);
    const cap = spawnDeadlineAbs ? Math.max(1, spawnDeadlineAbs - nowAbs) : 2;
    const maxOffset = Math.max(1, Math.min(2, cap));
    GameState.npcSpawnMonth[id] = nowAbs + 1 + Math.floor(Math.random() * maxOffset);
  }

  function randomWalkableTile() {
    for (let tries = 0; tries < 200; tries++) {
      const x = 1 + Math.floor(Math.random() * (map.width - 2));
      const y = 1 + Math.floor(Math.random() * (map.height - 2));
      if (!isWalkable(x, y)) continue;
      if ((mapId === 'takhyeon' || mapId === 'pyeongwon') && map.tiles[y][x] !== 1) continue;
      // 평원현의 무작위 인물은 성내에서만 발견되며, 성벽 밖 전장은 배회하지 않는다.
      if (mapId === 'pyeongwon' && y >= 14) continue;
      // 남문 통로(x17~18)와 그 바로 안쪽은 성 안팎을 잇는 유일한 길목이라, 무작위
      // 인물이 여기 서버리면 지나갈 수 없게 막혀버린다 - 이 구간은 스폰에서 제외한다.
      if (mapId === 'pyeongwon' && y >= 10 && (x === 17 || x === 18)) continue;
      if (x === player.x && y === player.y) continue;
      if (npcAt(x, y)) continue;
      return { x, y };
    }
    return { x: player.x, y: player.y }; // 극히 드문 실패시 폴백
  }

  // 휴식(다음달) 등으로 시간이 흐를 때 호출 - 이번에 새로 등장한 장수의 id 목록을 반환한다.
  function checkScheduledSpawns() {
    if (!map) return [];
    const nowAbs = absMonth(GameState.year, GameState.month);
    const spawned = [];
    for (const n0 of map.npcs) {
      if (!n0.randomSpawn) continue;
      if (isRolledInvisible(n0.id)) continue; // chance 판정에서 이번 회차에 등장하지 않기로 정해짐
      if (GameState.npcStatus[n0.id]) continue;
      if (GameState.npcSpawnPos[n0.id]) continue; // 이미 등장함
      scheduleSpawn(n0.id);
      if (nowAbs >= GameState.npcSpawnMonth[n0.id]) {
        const pos = randomWalkableTile();
        GameState.npcSpawnPos[n0.id] = pos;
        n0.x = pos.x; n0.y = pos.y;
        liveNpcs.push(n0);
        spawned.push(n0.id);
      }
    }
    if (spawned.length) render();
    return spawned;
  }

  const AI_MOVE_BUDGET = 3; // Tier2 AI 기본 이동력 (병종별 차등은 챕터2에서 반영)
  const AI_STEP_MS = 160; // 한 칸 이동하는 데 걸리는 시간 - 순간이동처럼 보이지 않도록 한 칸씩 애니메이션한다

  // n0을 이번 턴에 플레이어 쪽으로 이동시킬 경로(칸 목록)를 미리 계산한다. n0 자체는 아직 움직이지 않는다.
  // 도발(StatusEffects.isTaunted)에 걸린 군세도 "도발을 건 군세를 쫓아온다"는
  // 별도 분기가 필요 없다 - 책략은 항상 플레이어가 직접 걸고, 적 AI는 원래도
  // 항상 플레이어를 쫓아오기 때문에 이미 같은 동작이다. 나중에 플레이어 외의
  // 대상(동맹군 등)이 도발을 걸 수 있게 되면 여기서 StatusEffects.tauntSourceId로
  // 목적지를 바꿔주면 된다.
  // AI_MOVE_BUDGET이 곧 적 군세의 "행동력"이다 - 십면매복/이사결류 같은 책략의
  // 행동력 디버프(apMult)가 걸리면 그만큼 줄어들고, 이사결류의 "타일이동시
  // 필요 행동력 2배" 같은 효과는 moveCostMult로 타일당 소모량에 곱해진다.
  // 플레이어의 행동력(GameState.ap)과 동일한 배율 방식이라, 나중에 어느
  // 쪽에 걸리든(플레이어 상대 진영도) 같은 함수로 처리된다.
  // target 생략시(기존 호출부 전부) 플레이어를 쫓는다. 회남 벌판의 유비군처럼
  // 아군이 다른 NPC(교유)를 목표로 접근할 때는 target에 그 NPC를 넘긴다 -
  // player든 일반 npc든 {x,y}만 있으면 되므로 그대로 재사용 가능하다.
  // range: 이 유닛(n0)이 목표까지 몇 칸 안에 들어오면 멈추고 공격 태세로
  // 전환할지 - 보병/기병은 1(인접), 궁병은 2(main.js armyAttackRange가 정함).
  // 생략하면 기존처럼 인접(1)까지 다가간다.
  function shortestAiRoute(start, target, range) {
    const occupied = new Set(liveNpcs.filter(npc => npc !== start && npcOnField(npc)).map(({ x, y }) => y * map.width + x));
    if (start !== player && mainHeroOnField()) occupied.add(player.y * map.width + player.x);
    const startKey = start.y * map.width + start.x;
    const best = new Map([[startKey, 0]]);
    const buckets = [[{ x:start.x, y:start.y, previous:null }]];
    for (let cost = 0; cost < buckets.length; cost++) {
      for (const point of buckets[cost] || []) {
        const key = point.y * map.width + point.x;
        if (best.get(key) !== cost) continue;
        if (range === 0 ? (point.x === target.x && point.y === target.y) : inAttackRange(point, target, range)) {
          const route = [];
          for (let step = point; step.previous; step = step.previous) route.push({ x:step.x, y:step.y });
          return route.reverse();
        }
        for (const [dx, dy] of [[1,0], [-1,0], [0,1], [0,-1]]) {
          const x = point.x + dx, y = point.y + dy;
          const nextKey = y * map.width + x;
          if (!isWalkable(x,y,start.id,point) || occupied.has(nextKey) ||
              (range !== 0 && x === target.x && y === target.y)) continue;
          const nextCost = cost + tileMoveCost(x,y);
          if ((best.get(nextKey) ?? Infinity) <= nextCost) continue;
          best.set(nextKey, nextCost);
          (buckets[nextCost] ??= []).push({ x, y, previous:point });
        }
      }
    }
    return [];
  }

  function marchToward(id, target, budget, stepMs = 85, follow = false) {
    const npc = liveNpcs.find((n) => n.id === id);
    if (!npc || !target || StatusEffects.isConfused(id)) return Promise.resolve(false);
    const range = armyAttackRange(id, armyFor(id));
    const path = computeAiPath(npc,target,budget,range);
    return new Promise((resolve) => walkNpcPath(id,path,stepMs,() => resolve(inAttackRange(npc,target,range)),follow));
  }

  function sopaeHeroRoute(target) {
    return shortestAiRoute({...player,id:GameState.mainHero},target,0).slice(0,7);
  }

  async function sopaeMarch(id,target,budget,range,stepMs=55) {
    const npc = liveNpcs.find(n=>n.id===id);
    if (!npc) return 0;
    const scale = StatusEffects.moveCostMult(id)*unitTypeMoveCostMult(id);
    let spent = 0;
    const path = [];
    for (const point of shortestAiRoute(npc,target,range)) {
      const cost = tileMoveCost(point.x,point.y)*scale;
      if (spent+cost > budget) break;
      spent += cost;
      path.push(point);
    }
    if (path.length) {
      const moraleCost = StatusEffects.moveMoraleCost(id);
      if (moraleCost) StatusEffects.drainMorale(id,moraleCost*path.length);
      await new Promise(resolve=>walkNpcPath(id,path,stepMs,resolve));
    }
    return spent;
  }

  function computeAiPath(n0, target, moveBudget, range) {
    target = target || player;
    range = range || 1;
    const path = [];
    const apScale = StatusEffects.apMult(n0.id);
    const unitCostMult = (typeof unitTypeMoveCostMult === 'function') ? unitTypeMoveCostMult(n0.id) : 1;
    const costScale = StatusEffects.moveCostMult(n0.id) * unitCostMult;
    const budget = moveBudget != null ? moveBudget : AI_MOVE_BUDGET;
    let cx = n0.x, cy = n0.y, steps = Math.max(0, Math.floor(budget * apScale));
    if (map.aiPathfinding === 'shortest') {
      for (const point of shortestAiRoute(n0, target, range)) {
        const cost = tileMoveCost(point.x, point.y) * costScale;
        if (cost > steps) break;
        steps -= cost;
        path.push(point);
      }
      return path;
    }
    // 사거리 판정은 inAttackRange를 쓴다 - 대각선으로 붙은 8칸은 병종
    // 상관없이 항상 사거리 안(맨해튼 거리만 쓰면 대각선 인접칸이 실제로는
    // 가까운데도 사거리 밖으로 잘못 계산된다)이고, 그 밖은 맨해튼 거리로
    // range 이내인 마름모꼴 - 체스판 거리만 쓰면 사거리 2가 대각선 먼
    // 모서리까지 포함한 5x5 정사각형이 되어버려 의도한 모양보다 넓어진다.
    // 다만 실제로 몇 칸을 "걸어야" 하는지(이동 소모량)는 이동이 4방향뿐이라
    // 여전히 맨해튼 거리가 맞다.
    if (inAttackRange({ x: cx, y: cy }, target, range)) return path; // 이미 사거리 - 이동 없이 대기 후 공격
    while (steps > 0) {
      if (inAttackRange({ x: cx, y: cy }, target, range)) break;
      const dx = Math.sign(target.x-cx), dy = Math.sign(target.y-cy);
      const preferX = Math.abs(target.x-cx) >= Math.abs(target.y-cy);
      const options = preferX ? [[dx,0],[0,dy]] : [[0,dy],[dx,0]];
      let moved = false;
      for (const [ddx,ddy] of options) {
        if (!ddx && !ddy) continue;
        const tx=cx+ddx, ty=cy+ddy;
        if (!isWalkable(tx,ty)) continue;
        if (tx===target.x && ty===target.y) continue; // 목표 타일로는 이동하지 않는다(인접까지만)
        if (npcAt(tx,ty)) continue;
        const cost = tileMoveCost(tx,ty) * costScale;
        if (cost > steps) continue;
        cx=tx; cy=ty; steps-=cost; moved=true; path.push({x:cx,y:cy}); break;
      }
      if (!moved) break; // 막혔거나 이동력이 모자라 대기
    }
    return path;
  }

  // 지도 위에서 지금 "플레이어 편"으로 칠 수 있는 목표들 - 문자 그대로 조작
  // 중인 장수(player) 하나뿐이던 것을, 회남 벌판의 유비군처럼 플레이어가
  // 편성한 다른 군세가 지도에 함께 있으면 그것도 목표 후보에 넣는다.
  // playerArmies()/army.commanderId는 main.js가 이미 관우군/유비군을
  // { commanderId, troop, ... } 한 모양으로 다루려고 만들어둔 추상화를
  // 그대로 재사용한 것 - 나중에 플레이어가 세 번째, 네 번째 군세를 더
  // 갖게 되어도 이 함수는 손댈 필요가 없다.
  function friendlyTargets() {
    const targets = [];
    // 회수평야에서 관우가 미끼로 쓰이다 군세가 무너지면(main.js
    // handleHoesuArmyDown), 관우는 더는 유효한 목표가 아니다 - 안 그러면
    // 적 AI가 이미 병력이 0인 관우에게 계속 몰려들어 유비군을 놓아준다.
    const heroPresent = mainHeroOnField();
    const armies = (typeof playerArmies === 'function') ? playerArmies() : [];
    for (const army of armies) {
      const cid = army.commanderId;
      if (army.troop <= 0 || (cid === GameState.mainHero && !heroPresent)) continue;
      const pos = (cid === GameState.mainHero) ? { x: player.x, y: player.y } : liveNpcs.find((n) => n.id === cid);
      if (pos) targets.push({ id: cid, x: pos.x, y: pos.y, troop: army.troop });
    }
    // 아직 군세를 편성하기 전이거나 위 목록에서 어떤 이유로든 빠졌더라도,
    // 문자 그대로의 조작 캐릭터는 항상 최소한의 목표로 남아있어야 한다
    // (예전부터 항상 그래왔던 동작을 그대로 보장) - 단, 관우가 이미
    // 탈락한 상태라면 이 기본값으로도 되살아나면 안 된다.
    if (heroPresent && !targets.some((t) => t.id === GameState.mainHero)) {
      targets.push({ id: GameState.mainHero, x: player.x, y: player.y, troop: Infinity });
    }
    return targets;
  }

  // 이 적이 이번 턴에 노릴 목표를 정한다: 가장 가까운 쪽을 우선하고, 거리가
  // 같으면 병력이 더 적은(약한) 쪽을 노린다 - "무조건 플레이어만 쫓아다니지
  // 말고 가까운/약한 쪽부터 공격하게 해달라"는 요청에 따른 간단한 규칙.
  function pickAiTarget(n0) {
    const targets = friendlyTargets();
    let best = targets[0];
    let bestDist = Math.abs(n0.x-best.x)+Math.abs(n0.y-best.y);
    for (let i = 1; i < targets.length; i++) {
      const t = targets[i];
      const dist = Math.abs(n0.x-t.x)+Math.abs(n0.y-t.y);
      if (dist < bestDist || (dist === bestDist && t.troop < best.troop)) { best = t; bestDist = dist; }
    }
    return best;
  }

  // 플레이어 턴 종료(휴식/다음달)시 호출되는 Tier2 AI: 사거리 안이면 공격, 아니면 접근, 막히면 대기.
  // 이동은 한 칸씩 애니메이션으로 보여준 뒤(순간이동 방지) 완료되면 callback(전투발동여부)를 호출한다.
  // 적이 여러 명이어도 턴 길이가 늘어나지 않도록 전원이 동시에(같은 박자로) 이동한다.
  // onlyIds를 주면(회남 벌판의 속도순 전투처럼 한 번에 하나씩만 움직이는 곳) 그
  // id들만 이번 호출에서 움직인다 - 생략하면 지금까지처럼 적 전원이 대상이다.
  // moveBudget을 주면(회남 벌판에서 플레이어와 같은 조건으로 싸우게 할 때) 그
  // 값을 이번 호출의 이동력으로 쓴다 - 생략하면 기본 AI_MOVE_BUDGET(3칸)이다.
  // callback(battled, meta) - meta는 실제로 교전이 발동했을 때만 채워지며
  // { apUsed, targetId, isMainHero } 모양이다. apUsed는 이번 활성화에서
  // 이동에 실제로 쓴 행동력(moveBudget 중 실제 소모분)으로, 회남 벌판의
  // 속도순 전투가 "이동에 더 쓸지 공격에 더 쓸지" 남은 예산을 계산하는 데 쓴다.
  function runAiTurn(callback, onlyIds, moveBudget) {
    const done = (battled, meta) => { if (callback) callback(battled, meta); };
    if (!map || !map.apMovement) { done(false); return; }
    const currentPlayer = player;
    let hostiles = liveNpcs.filter((n0) => { const rd = ROSTER[n0.id]; return rd && rd.kind === 'enemy'; });
    if (onlyIds) hostiles = hostiles.filter((n0) => onlyIds.includes(n0.id));

    // 계획 단계: 기존처럼 한 명씩 실제 위치를 옮겨가며 서로 겹치지 않는 경로를 계산한 뒤,
    // 다시 시작 위치로 되돌려 전원이 동시에 애니메이션되도록 한다.
    const plans = hostiles.map((n0) => ({
      n0, startX: n0.x, startY: n0.y, path: [], target: pickAiTarget(n0), apUsed: 0,
      // 궁병이면 사거리 2에서 멈춰 화살을 쏘고, 그 외(보병/기병)는 기존처럼 인접(1)까지 다가간다.
      range: (typeof armyAttackRange === 'function' && typeof armyFor === 'function') ? armyAttackRange(n0.id, armyFor(n0.id)) : 1,
    }));
    for (const plan of plans) {
      // 혼란에 빠진 군세는 제자리에서 움직이지 못한다(이미 인접해 있었다면 공격은 그대로 발동).
      plan.path = StatusEffects.isConfused(plan.n0.id) ? [] : computeAiPath(plan.n0, plan.target, moveBudget, plan.range);
      if (plan.path.length) {
        const last = plan.path[plan.path.length - 1]; plan.n0.x = last.x; plan.n0.y = last.y;
        const unitCostMult = (typeof unitTypeMoveCostMult === 'function') ? unitTypeMoveCostMult(plan.n0.id) : 1;
        const costScale = StatusEffects.moveCostMult(plan.n0.id) * unitCostMult;
        plan.apUsed = plan.path.reduce((sum, tile) => sum + tileMoveCost(tile.x, tile.y) * costScale, 0);
      }
      // 견벽거수처럼 "이동하면 사기 감소" 디버프가 걸려 있으면, 실제로 움직인
      // 칸 수만큼 사기를 깎는다 - 얌전히 있으면(경로 길이 0) 손해가 없다.
      const moraleCost = StatusEffects.moveMoraleCost(plan.n0.id);
      if (moraleCost > 0 && plan.path.length) StatusEffects.drainMorale(plan.n0.id, moraleCost * plan.path.length);
    }
    for (const plan of plans) { plan.n0.x = plan.startX; plan.n0.y = plan.startY; }
    render();

    const finishTurn = () => {
      if (player !== currentPlayer) return;
      let engaged = false, meta = null;
      for (const { n0, target, apUsed, range } of plans) {
        const n = effectiveNpc(n0);
        if (!inAttackRange(n, target, range)) continue;
        const isMainHero = target.id === GameState.mainHero;
        // 이 활성화에서 이동하고 남은 행동력 - 상대가 관우든 유비군이든, 이
        // 교전에 쓸 수 있는 예산은 결국 "적이 이번 턴에 남긴 몫"으로 똑같다.
        const remainingBudget = moveBudget != null ? Math.max(0, moveBudget - apUsed) : null;
        meta = { apUsed, targetId: target.id, isMainHero };
        if (isMainHero) {
          // 문자 그대로의 플레이어와 붙으면 예전처럼 직접 고를 수 있는 교전
          // 메뉴를 띄운다 - engagedCommanderId를 함께 실어 보내, main.js가
          // (직전이 유비군 차례였더라도) 이번 교전은 항상 관우 쪽임을 정확히
          // 알 수 있게 한다. remainingBudget도 함께 넘겨, 메뉴에서 [일기토]/
          // [전투]/[책략] 중 무엇을 고르든 그 행동력은 관우 자신의 턴 예산이
          // 아니라 "지금 다가와 붙은 적이 남긴 몫"에서 깎이게 한다 - 안 그러면
          // 관우 차례가 아닐 때(적이 먼저 다가온 경우) 관우 자신의 남은
          // 행동력이 0이라 일기토가 부당하게 거절된다.
          interact(n, false, { engagedCommanderId: target.id, remainingBudget });
        } else if (onAllyEngage) {
          // 유비군 같은 아군과 붙었을 때는, 유비군이 먼저 적에게 다가가 붙을 때와
          // 똑같은 콜백(onAllyEngage)을 그대로 재사용해 자동으로 전투를 발동시킨다 -
          // "누가 먼저 다가갔는지"는 결과에 영향이 없어야 하므로. moveBudget이
          // 있으면(회남 벌판) 이동하고 남은 행동력도 함께 넘겨, 그 예산으로
          // 몇 번 더 붙을지는 main.js(handleAllyEngage)가 스스로 정한다.
          onAllyEngage(target.id, n0.id, remainingBudget);
        }
        engaged = true;
        break; // 한 번에 한 전투만 발동
      }
      // 플레이어(또는 유비군)가 적과 붙었더라도 유비군의 추적 턴은 별개로 계속
      // 진행한다 - 안 그러면 누군가 적 옆에 서 있는 동안 아군이 영영
      // 움직이지 못하게 된다.
      runAllyChases((allyEngaged) => done(engaged || allyEngaged, meta));
    };

    const maxLen = plans.reduce((m, p) => Math.max(m, p.path.length), 0);
    if (maxLen === 0) { finishTurn(); return; }
    let step = 0;
    const tick = () => {
      if (player !== currentPlayer) return;
      for (const { n0, path } of plans) {
        if (step < path.length) moveFieldActor(n0, path[step].x, path[step].y, npcStepDuration(n0, AI_STEP_MS));
      }
      render();
      step++;
      if (step < maxLen) setTimeout(tick, AI_STEP_MS);
      else setTimeout(finishTurn, AI_STEP_MS);
    };
    tick();
  }

  // 플레이어가 직접 조종하지 않는 아군(map.allyChases에 등록된 목록, 예:
  // 회남 벌판의 유비군→교유)이 자기 목표를 향해 스스로 걸어가는 턴. 적 AI와
  // 똑같이 한 칸씩 애니메이션한 뒤, 인접하면 onAllyEngage(allyId, targetId)로
  // 알려 실제 전투 판정은 main.js 쪽(resolveArmyBattle)에 맡긴다 - 여기서는
  // "누가 누구에게 다가갔는지"만 판단한다.
  function runAllyChases(callback) {
    const done = (battled) => { if (callback) callback(battled); };
    const chases = (map.allyChases || []).filter(({ allyId, targetId }) =>
      liveNpcs.some((n) => n.id === allyId) && liveNpcs.some((n) => n.id === targetId));
    if (!chases.length) { done(false); return; }

    const plans = chases.map(({ allyId, targetId }) => {
      const allyNpc = liveNpcs.find((n) => n.id === allyId);
      const targetNpc = liveNpcs.find((n) => n.id === targetId);
      const startX = allyNpc.x, startY = allyNpc.y;
      const range = (typeof armyAttackRange === 'function' && typeof armyFor === 'function') ? armyAttackRange(allyId, armyFor(allyId)) : 1;
      const path = StatusEffects.isConfused(allyId) ? [] : computeAiPath(allyNpc, targetNpc, null, range);
      if (path.length) { const last = path[path.length - 1]; allyNpc.x = last.x; allyNpc.y = last.y; }
      allyNpc.x = startX; allyNpc.y = startY;
      return { allyId, targetId, allyNpc, targetNpc, path, range };
    });
    render();

    const finishChase = () => {
      for (const { allyId, targetId, allyNpc, targetNpc, range } of plans) {
        if (inAttackRange(allyNpc, targetNpc, range)) {
          if (onAllyEngage) onAllyEngage(allyId, targetId);
          done(true);
          return; // 한 번에 한 전투만 발동(적 AI와 동일한 규칙)
        }
      }
      done(false);
    };

    const maxLen = plans.reduce((m, p) => Math.max(m, p.path.length), 0);
    if (maxLen === 0) { finishChase(); return; }
    let step = 0;
    const tick = () => {
      for (const { allyNpc, path } of plans) {
        if (step < path.length) moveFieldActor(allyNpc, path[step].x, path[step].y, npcStepDuration(allyNpc, AI_STEP_MS));
      }
      render();
      step++;
      if (step < maxLen) setTimeout(tick, AI_STEP_MS);
      else setTimeout(finishChase, AI_STEP_MS);
    };
    tick();
  }

  const movementKeys = {
    arrowup:[0,-1], w:[0,-1], arrowdown:[0,1], s:[0,1],
    arrowleft:[-1,0], a:[-1,0], arrowright:[1,0], d:[1,0],
  };
  const heldMovementKeys = new Set();
  let bufferedKey = null;
  let stickDirection = null;

  function clearMovementInput() {
    heldMovementKeys.clear();
    bufferedKey = null;
    stickDirection = null;
  }

  function advanceMovementInput() {
    const key = bufferedKey || [...heldMovementKeys].at(-1);
    const direction = stickDirection || movementKeys[key];
    if (!direction) return false;
    if (movementLocked || fieldControlsBlocked()) {
      clearMovementInput();
      return false;
    }
    const mover = activeMover();
    if (!mover) return false;
    const walk = walks.get(mover);
    if (walk && performance.now() - walk.start < walk.duration) return false;
    bufferedKey = null;
    if (tryMove(...direction, { interactOnContact:!stickDirection })) return true;
    clearMovementInput();
    return false;
  }

  function setStickDirection(direction) {
    if (stickDirection?.[0] === direction?.[0] && stickDirection?.[1] === direction?.[1]) return;
    stickDirection = direction;
    if (direction) {
      bufferedKey = null;
      advanceMovementInput();
    }
  }

  window.addEventListener('keydown', (ev) => {
    const key = ev.key.toLowerCase();
    const isMovementKey = Object.hasOwn(movementKeys, key);
    if (!isMovementKey && key !== 'enter' && key !== ' ') return;
    if (fieldControlsBlocked()) return;
    ev.preventDefault();
    if (ev.repeat) return;
    if (!isMovementKey) {
      clearMovementInput();
      interactFacing();
      return;
    }
    heldMovementKeys.add(key);
    bufferedKey = key;
    advanceMovementInput();
  });
  window.addEventListener('keyup', (ev) => heldMovementKeys.delete(ev.key.toLowerCase()));
  window.addEventListener('blur', clearMovementInput);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearMovementInput();
  });

  // drawNpc가 그리는 이름표(전투력 정보) 문구를 클릭 판정에서도 그대로
  // 재현한다 - 실제 렌더링(drawNpc, 630~649줄 근방)과 분기가 완전히
  // 같아야 이름표가 눈에 보이는 범위와 클릭 가능한 범위가 어긋나지 않는다.
  function clickableLabelFor(n, rd) {
    const met = !!GameState.npcStatus[n.id];
    const hidden = n.discoverable && !met;
    if (GameState.npcStatus[n.id] === 'recruited' && !playerArmyFor(n.id)) return `${rd.name} · ${isScholarType(rd) ? '모병' : '훈련'}`;
    if (n._atResidence) return n._label || `${rd.name}의 집`;
    if (hidden) return null;
    if (n.labelFromArmy) return n.labelFromArmy();
    const baseLabel = n.label || rd.name;
    if (n.personOnly) return baseLabel;
    const army = playerArmyFor(n.id);
    if (army) {
      const intelligence = ROSTER[army.deputy]?.stats.int || 0;
      return `${baseLabel} · 병${army.troop} · 무${warArmyGrade({ commanderId:n.id, army })} · 지${gradeFor(intelligence, JIRYEOK_GRADES)}`;
    }
    if (rd.kind === 'enemy' && rd.troop != null) {
      return `${baseLabel} · 병${rd.troop} · 무${enemyArmyGrade(rd)} · 지${gradeFor(rd.stats.int, JIRYEOK_GRADES)}`;
    }
    return baseLabel;
  }
  // 이름표(drawTag)는 실제 스프라이트보다 훨씬 넓게 그려져서(병력/등급 정보가
  // 다 들어가다 보니 타일 2~3개 폭) 플레이어가 작은 스프라이트 대신 그
  // 이름표를 누르는 게 오히려 자연스럽다 - 정확히 그 타일을 클릭하지
  // 않아도 이름표가 실제로 그려지는 영역이면 같은 유닛으로 인식한다.
  function npcAtLabel(wx, wy, tileNpc) {
    const sx = wx-camera.x, sy = wy-camera.y;
    for (const badge of [...armyBadges].reverse()) {
      if (sx<badge.left || sx>badge.left+badge.w || sy<badge.top || sy>badge.top+18) continue;
      if (!Number.isFinite(badge.left)) continue;
      const actor = liveNpcs.find(n=>n.id===badge.id);
      if (actor && npcOnField(actor)) return effectiveNpc(actor);
    }
    if (tileNpc) return tileNpc;
    // wx/wy는 클릭 핸들러가 넘겨주는 "카메라 보정을 더한" 순수 월드 픽셀
    // 좌표(=npcAt이 타일로 나누는 것과 같은 좌표계)다 - worldX/worldY는
    // 반대로 카메라를 뺀 "캔버스 그리기용" 좌표라 여기서 그대로 쓰면 안 된다.
    for (const n0 of liveNpcs) {
      if (!npcOnField(n0)) continue;
      const n = effectiveNpc(n0);
      const rd = ROSTER[n.id]; if (!rd) continue;
      const text = clickableLabelFor(n, rd);
      if (!text) continue;
      const shown = visualActor(n0, n);
      const x = shown.x * TILE + TILE / 2, y = shown.y * TILE - 20;
      ctx.font = '11px "Noto Sans KR",sans-serif';
      const w = Math.max(50, ctx.measureText(text).width + 14);
      if (!armyBadges.some(b=>b.id===n.id) && wx >= x - w / 2 && wx <= x + w / 2 && wy >= y - 15 && wy <= y + 3) return n;
      // 이름표 판정과 타일(npcAt) 판정 사이에 좁은 틈이 있다 - 캐릭터
      // 스프라이트는 drawNpc에서 footY(타일 하단 근처) 기준으로 위쪽으로
      // 그려지는데(기본 96x96, sx.67/sy.70 → 폭 64px·높이 67px), 그 머리
      // 꼭대기 근방(대략 타일 위쪽 9px)은 이름표 박스도 타일 박스도 못
      // 덮는다. 실기기에서 캐릭터 그림 위쪽을 눌렀는데 안 먹힌다는 제보가
      // 있었던 게 이 틈일 수 있어 drawNpc와 똑같은 계산으로 스프라이트
      // 그려진 영역 전체를 클릭 판정에 포함시킨다.
      const hidden = n.discoverable && !GameState.npcStatus[n.id];
      const spec = n.sprite || (!hidden && rd.sprite) || { fw:96, fh:96, sx:.67, sy:.70 };
      const footY = shown.y * TILE + TILE * 0.9;
      const dw = Math.round(spec.fw * (spec.sx || 1));
      const dh = Math.round(spec.fh * (spec.sy == null ? (spec.sx || 1) : spec.sy));
      if (wx >= x - dw / 2 && wx <= x + dw / 2 && wy >= footY - dh && wy <= footY) return n;
    }
    return null;
  }

  function tapTown(sx,sy) {
    const siege = isSopaeSiege();
    if (siege && (movementLocked || !activeCommanderId)) return;
    const badge = armyBadges.find(b=>sx>=b.left && sx<=b.left+b.w && sy>=b.top && sy<=b.top+18);
    // 가까이 선 관우의 이름표와 겹칠 때도 상대 장수를 직접 선택한다.
    const hit = actorHits.slice().reverse().find(a=>a.id!==GameState.mainHero &&
      Math.abs(sx-a.x)<=(a.hasLabel ? 28 : 21)*a.scale && sy>=a.y-72*a.scale && sy<=a.y+4)
      || actorHits.find(a=>a.id===GameState.mainHero && Math.abs(sx-a.x)<=21*a.scale &&
        sy>=a.y-60*a.scale && sy<=a.y+4);
    const id = badge?.id || hit?.id;
    const cell = world.pick(sx,sy);
    const npc = id ? liveNpcs.find(n=>n.id===id) : cell && npcAt(cell.x,cell.y);
    if (id === GameState.mainHero && !controlledId) {
      onInteract?.(id,{selfClick:true});
    } else if (siege) {
      if (npc && npc.id===controlledId) interact(npc,false);
      else if (npc && enemiesInScene().includes(npc.id)) openSopaeTarget(npcPos(npc.id),npc.id);
      else if (cell?.facility) openSopaeTarget(cell,npcAt(cell.x,cell.y)?.id);
    } else if (npc && activeMover() && inAttackRange(effectiveNpc(npc),activeMover(),controlledArmyRange())) {
      interact(effectiveNpc(npc),false);
    }
  }

  // css/style.css의 회전 규칙(body{transform:rotate(90deg)})이 걸려 있으면
  // canvas.getBoundingClientRect()가 돌려주는 rect는 이미 회전이 적용된
  // "화면에 보이는 그대로"의 값이라, rect.width는 캔버스 내부 세로
  // 해상도(camera.h)에 대응하고 rect.height는 내부 가로 해상도(camera.w)에
  // 대응한다 - 그리고 clientX는 캔버스 내부 y축, clientY는 내부 x축에
  // (부호까지 바뀌어) 대응한다. 이전에는 회전이 없을 때와 똑같이
  // clientX↔내부x, clientY↔내부y로 그대로 계산했는데, 실기기 스크린샷에
  // "보이는 범위 안인데 하나도 안 눌린다"는 제보가 계속돼 실제로 캔버스에
  // 알려진 위치에 색칠한 사각형을 그려두고 스크린샷 픽셀을 직접 검사해
  // 봤더니, 이 축 자체가 뒤바뀌어 있었다(이전에 "회전 좌표 계산을
  // 검증했다"고 한 테스트는 이 핸들러가 계산한 좌표를 그대로 역산해서
  // 되돌리는 자기 자신과의 비교였을 뿐, 실제 렌더링된 화면과는 한 번도
  // 대조해본 적이 없었다 - 그래서 틀린 걸 못 잡았다). 아래 공식이 그
  // 픽셀 검증으로 확인한 올바른 역변환이다.
  function handleCanvasTap(clientX, clientY) {
    if (SceneAssets.waiting) return;
    const rect=canvas.getBoundingClientRect();
    let wx, wy;
    if (isRotatedPresentation()) {
      wx = (clientY - rect.top) * (canvas.width / rect.height) + camera.x;
      wy = (rect.right - clientX) * (canvas.height / rect.width) + camera.y;
    } else {
      const sx=canvas.width/rect.width, sy=canvas.height/rect.height;
      wx = (clientX-rect.left)*sx + camera.x;
      wy = (clientY-rect.top)*sy + camera.y;
    }
    if (depthView) return tapTown(wx-camera.x,wy-camera.y);
    const x=Math.floor(wx/TILE), y=Math.floor(wy/TILE);
    const tileNpc=npcAt(x,y);
    if (isSopaeSiege()) {
      if (movementLocked || !activeCommanderId) return;
      const npc = npcAtLabel(wx,wy,tileNpc);
      if (npc?.id === controlledId) { interact(npc,false); return; }
      if (npc && enemiesInScene().includes(npc.id)) {
        openSopaeTarget(npcPos(npc.id),npc.id);
        return;
      }
      const heroBadge = armyBadges.find(badge=>badge.id===GameState.mainHero);
      const sx = wx-camera.x, sy = wy-camera.y;
      if (!controlledId && heroBadge &&
          (x===player.x && y===player.y ||
           (Math.abs(sx-heroBadge.x)<=22 && sy>=heroBadge.y && sy<=heroBadge.y+70) ||
           (sx>=heroBadge.left && sx<=heroBadge.left+heroBadge.w && sy>=heroBadge.top && sy<=heroBadge.top+18))) {
        onInteract?.(GameState.mainHero,{selfClick:true});
        return;
      }
      const facility = tappedSopaeFacility(wx,wy);
      if (facility) openSopaeTarget(facility,npcAt(facility.x,facility.y)?.id);
      return;
    }
    if (mapId === 'sopae_pass' && !movementLocked && !tileNpc) {
      const rock = sopaePassRockAt(x,y) || sopaePassRockAt(x,y+1);
      if (rock && sopaePassRockHp(rock)>0) { openSopaePassRockAttack(rock.x,rock.y); return; }
    }
    if (mapId === 'nangya' && !movementLocked && !tileNpc) {
      const wallY = nangyaPalisadeAt(x,y) ? y : y+1;
      const palisade = nangyaPalisadeAt(x,wallY);
      if (palisade && wy >= (palisade.y + .55)*TILE && nangyaPalisadeHp(palisade,x) > 0) {
        openNangyaPalisadeAttack(x,wallY);
        return;
      }
    }
    const npc=npcAtLabel(wx,wy,tileNpc);
    const mover=activeMover();
    const range=controlledArmyRange();
    const inRange = !!(npc && mover && inAttackRange(npc, mover, range));
    // 궁병처럼 사거리가 1보다 넓은 군세는 인접칸이 아니어도(사거리 안이기만
    // 하면) 적을 클릭해서 바로 교전 메뉴를 띄울 수 있어야 한다 - 안 그러면
    // "붙어야만 공격 커맨드가 뜨는" 예전 문제가 그대로 남는다. 거리 판정은
    // inAttackRange를 써서, 대각선으로 붙은 8칸은 항상 사거리 안(맨해튼
    // 거리만 쓰면 대각선 인접칸이 사거리 밖으로 잘못 밀려난다)이면서도
    // 사거리 2가 대각선 먼 모서리까지 정사각형으로 넓어지지는 않게 한다.
    if(inRange){interact(npc,false);return;}
    // 적이 아니라 지금 조작 중인 문자 그대로의 플레이어(관우) 자신을 클릭해도
    // 책략만 바로 쓸 수 있게 한다(의병모집처럼 아군 대상 책략은 적과 붙어있을
    // 필요가 없다) - 유비처럼 실제 npc가 있는 경우는 위 분기에서 이미 자기
    // 자신과의 거리 0으로 잡혀 처리되므로(그의 interactNPC 쪽에서 갈라진다),
    // 여기서는 npc가 따로 없는 관우만 대상이 된다.
    if(!controlledId && mover===player && x===mover.x && y===mover.y && onInteract) onInteract(GameState.mainHero,{selfClick:true});
  }

  // 실기기 터치에서는 'click'이 합성되지 않거나 크게 늦게 오는 경우가 있다 -
  // index.html의 document 레벨 touchmove 핸들러가 당겨서 새로고침 방지를
  // 위해 이동이 조금이라도 있으면 preventDefault를 거는데, 그게 걸린
  // 터치 시퀀스 뒤에는 일부 브라우저/웹뷰가 뒤이은 click 자체를 만들어주지
  // 않는다(실제 손가락 탭은 완전히 고정된 채로 떼지는 경우가 거의 없어서
  // 거의 매번 이 조건에 걸린다). 그래서 touchend에서 직접 같은 판정을
  // 수행하고, 뒤이어 올 수도 있는 "유령 클릭"은 preventDefault + 짧은
  // 시간 잠금으로 중복 처리되지 않게 막는다.
  let lastTouchTapAt = 0;

  canvas.addEventListener('touchend', (ev) => {
    if (ev.changedTouches.length !== 1) return; // 멀티터치(핀치 등)는 탭으로 보지 않는다
    ev.preventDefault();
    lastTouchTapAt = performance.now();
    const t = ev.changedTouches[0];
    handleCanvasTap(t.clientX, t.clientY);
  }, { passive: false });

  canvas.addEventListener('click', (ev) => {
    if (performance.now() - lastTouchTapAt < 500) return; // 방금 터치로 이미 처리한 탭의 유령 클릭
    handleCanvasTap(ev.clientX, ev.clientY);
  });

  // 회수평야 탈출씬처럼 "특정 npc(유비군 등)가 목적지에 도착했는지"를
  // main.js 쪽에서 판정해야 할 때 쓰는 범용 위치 조회 - 없으면 null.
  function npcPos(id) {
    const n = liveNpcs.find((x) => x.id === id);
    return n ? { x: n.x, y: n.y } : null;
  }

  return {
    isRotatedPresentation,load,restoreMap,render,removeNpc,addNpc,walkNpcPath,walkPlayerPath,moveSceneNpcGroup,setSceneExtras,setSceneEffect,setSceneOverlay,marchToward,sopaeMarch,sopaeHeroRoute,setSceneGateClosed,shelterResidents,shelterResidentsThroughSouthGate,evacuateNorthGate,tryMove,setStickDirection,interactFacing,runAiTurn,checkScheduledSpawns,rollAmbientEvent,clearAmbientEvents,lockMovement,setPlayerPos,isWalkable,
    panCameraTo,clearCameraFocus,startNpcStir,stopNpcStir,showDamageFloat,showAttackBump,showSopaeGateSortie,setControlledUnit,npcPos,armyEffects,
    get currentMapId(){return mapId;},
    get mediaReady(){return mapMedia;},
    get camera(){return {...camera};},
    get mainHeroVisible(){return mainHeroOnField();},
    get playerPos(){return {x:player.x,y:player.y,dir:player.dir};},
    get mapSize(){return map ? {w:map.width,h:map.height} : {w:1,h:1};},
    get liveNpcIds(){return liveNpcs.map((n) => n.id);},
    get controlledUnitId(){return controlledId;},
  };
})();
