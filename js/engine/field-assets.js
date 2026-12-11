// GPT Field Art Pack v1 — reusable raster asset loader/drawer.
// Pure presentation layer: no game-state or balance logic.
const FieldAssets = (function () {
  const ROOT = 'assets/field/';
  const cache = Object.create(null);
  const manifest = {
    hero_gwanwoo:'hero_gwanwoo_walk.png',
    hero_jangbi:'hero_jangbi_field_frames.png',
    hero_yubi:'hero_yubi_hd.png',
    hero_yeopo:'hero_yeopo_hd.png',
    hero_noshik:'hero_noshik_hd.png',
    enemy_yellowturban:'enemy_yellowturban_hd.png',
    enemy_jangsun:'enemy_jangsun_hd.png',
    officer_coalition:'officer_coalition_hd.png',
    officer_dongtak:'officer_dongtak_hd.png',
    officer_jangryo:'officer_jangryo_hd.png',
    npc_farmer:'npc_farmer_hd.png',
    npc_woman:'npc_woman_hd.png',
    npc_merchant:'npc_merchant_hd.png',
    npc_scholar:'npc_scholar_hd.png',
    npc_elder:'npc_elder_hd.png',
    npc_guard:'npc_guard_hd.png',
    escort_archer:'escort_archer.webp',
    escort_cavalry:'escort_cavalry.webp',
    npc_child:'npc_child_hd.png',
    npc_porter:'npc_porter_hd.png',
    tile_dirt:'tile_dirt.png',
    tile_road:'tile_road.png',
    tile_grass:'tile_grass.png',
    tile_water:'tile_water.png',
    takhyeon_city_overview:'takhyeon_map_v10.jpg',
    pyeongwon_city_overview:'pyeongwon_map_v1.jpg',
    camp_overview:'camp_map_v1.jpg',
    warmap_overview:'warmap_map_v1.jpg',
    seoju_siege_overview:'seoju_siege_map_v1.jpg',
    bogyang_overview:'bogyang_map_v2.jpg',
    bogyang_locust:'bogyang_locust.png',
    bogyang_gate:'bogyang_gate.png',
    bogyang_fire:'bogyang_fire.png',
    hanae_overview:'hanae_map_v1.jpg',
    seoju_overview:'seoju_map_v1.jpg',
    habi_wedding_carriage:'habi_wedding_carriage.png',
    habi_city_overview:'habi_city_map_v1.jpg?v=5',
    habi_gwannae_overview:'habi_gwannae_map_v1.jpg',
    suchun_overview:'suchun_map_v1.jpg',
    hoesu_overview:'hoesu_map_v1.jpg',
    nangyaPalisade:'nangya-props/palisade.webp',
    nangyaYeopoTent:'nangya-props/yeopo-tent.webp',
    nangyaWonsulTent:'nangya-props/wonsul-tent.webp',
    nangyaYeopoBanner:'nangya-props/yeopo-banner.webp',
    nangyaWonsulBanner:'nangya-props/wonsul-banner.webp',
    nangyaSupplyCart:'nangya-props/supply-cart.webp',
    nangya_overview:'nangya_battlefield.jpg',
    heodoCourt:'heodo_court.jpg?v=2',
    sopaePass:'sopae_pass.jpg?v=2',
    sopaePassBoulder:'sopae_pass_boulder.webp?v=3',
    sopae_overview:'sopae_map_v1.jpg',
    sopae_siege_ground:'sopae-siege/ground.webp',
    sopae_siege_facilities:'sopae-siege/facilities.webp',
    changan_overview:'changan_map_v1.jpg?v=4',
  };

  function get(key, priority = 'auto') {
    if (!manifest[key]) return null;
    if (cache[key]) return cache[key];
    const img = new Image();
    img.decoding = 'async';
    img.fetchPriority = priority;
    img.onload = () => window.dispatchEvent(new CustomEvent('fieldassetload'));
    img.src = ROOT + manifest[key];
    cache[key] = img;
    return img;
  }

  function ready(img) { return !!(img && img.complete && img.naturalWidth); }

  // 스프라이트 시트에서 한 프레임만 잘라낸 오프스크린 캔버스를 캐시해둔다.
  // drawImage에 sx/sy/sw/sh로 서브사각형을 지정한 채 스무딩을 켜면, 브라우저가
  // 확대/축소 필터링 과정에서 그 사각형 바로 바깥(옆 칸/윗줄 프레임)의 픽셀까지
  // 살짝 섞어버려 캐릭터 머리 위나 발밑에 옆 프레임 색이 깜빡이며 새어나오는
  // 현상이 생긴다. 프레임을 먼저 이웃 없는 캔버스로 분리해두면 그 문제가 없다.
  const frameCache = Object.create(null);
  function getFrame(key, img, sx, sy, sw, sh) {
    const cacheKey = key + '|' + sx + ',' + sy + ',' + sw + ',' + sh;
    let c = frameCache[cacheKey];
    if (!c) {
      c = document.createElement('canvas');
      c.width = sw; c.height = sh;
      const fctx = c.getContext('2d');
      fctx.imageSmoothingEnabled = false;
      fctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
      frameCache[cacheKey] = c;
    }
    return c;
  }

  function draw(ctx, key, dx, dy, dw, dh, sx, sy, sw, sh, smoothing) {
    const img = get(key);
    if (!ready(img)) return false;
    const previousSmoothing = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = !!smoothing;
    if (sx == null) {
      ctx.drawImage(img, Math.round(dx), Math.round(dy), Math.round(dw), Math.round(dh));
    } else if (smoothing) {
      const frameImg = getFrame(key, img, sx, sy, sw, sh);
      ctx.drawImage(frameImg, 0, 0, sw, sh, Math.round(dx), Math.round(dy), Math.round(dw), Math.round(dh));
    } else {
      ctx.drawImage(img, sx, sy, sw, sh, Math.round(dx), Math.round(dy), Math.round(dw), Math.round(dh));
    }
    ctx.imageSmoothingEnabled = previousSmoothing;
    return true;
  }

  function tile(ctx, key, x, y, size) {
    return draw(ctx, key, x, y, size, size);
  }

  // 실제 그림의 경계. 원본은 방향별 줄 높이와 동작별 간격이 일정하지 않다.
  // 각 방향(down, up, left, right)에 대해 3개 동작의 [x, y, 너비, 높이].
  const spriteFrames = {
    enemy_jangsun:[
      [177,53,147,302],[470,54,148,303],[763,54,147,303],
      [174,395,151,302],[467,395,151,302],[761,395,150,302],
      [175,726,147,284],[474,727,137,286],[768,727,141,286],
      [170,1048,149,291],[463,1048,142,290],[756,1051,142,290],
    ],
    enemy_yellowturban:[
      [122,4,180,373],[420,4,177,373],[726,5,174,372],
      [122,379,179,378],[420,380,178,377],[722,379,178,378],
      [117,759,186,366],[425,761,178,364],[725,759,182,366],
      [104,1130,188,363],[413,1128,179,366],[718,1128,195,366],
    ],
    hero_gwanwoo:[
      [27,4,81,138],[162,4,83,138],[298,4,84,138],
      [29,156,78,130],[163,156,81,130],[298,156,83,130],
      [31,300,74,130],[159,300,90,130],[293,300,93,130],
      [33,447,70,127],[161,447,85,127],[294,447,92,127],
    ],
    hero_jangbi:[
      [87,4,188,357],[449,2,187,359],[811,0,187,361],
      [94,371,174,352],[453,364,179,359],[816,367,177,356],
      [92,736,177,349],[457,743,171,342],[817,747,176,338],
      [83,1098,195,349],[453,1098,179,349],[810,1093,189,354],
    ],
    hero_noshik:[
      [98,8,174,364],[424,8,178,364],[749,8,178,365],
      [99,385,177,364],[422,385,188,365],[748,388,182,362],
      [96,757,186,344],[424,757,177,348],[748,757,184,347],
      [90,1115,183,359],[424,1115,177,360],[748,1115,194,357],
    ],
    hero_yeopo:[
      [130,34,188,382],[389,52,191,364],[687,56,184,360],
      [153,445,165,383],[407,459,174,368],[689,459,183,367],
      [127,853,193,330],[400,857,194,326],[684,859,189,324],
      [124,1207,192,327],[384,1211,194,325],[664,1211,192,327],
    ],
    hero_yubi:[
      [148,20,162,339],[463,21,163,346],[780,20,163,339],
      [143,377,166,334],[461,377,168,334],[775,377,169,334],
      [144,721,158,320],[466,721,155,321],[782,719,164,323],
      [134,1058,176,345],[459,1060,165,344],[780,1060,174,346],
    ],
    npc_child:[
      [53,8,38,90],[125,9,37,89],[198,10,38,88],
      [52,103,38,84],[126,103,37,86],[200,104,37,85],
      [41,191,42,83],[122,193,42,82],[207,192,42,82],
      [49,280,41,85],[125,283,41,82],[204,281,43,84],
    ],
    npc_elder:[
      [33,7,49,90],[119,10,50,88],[206,10,50,88],
      [32,103,49,87],[119,104,49,87],[205,104,49,87],
      [33,194,42,82],[121,195,41,81],[207,195,42,82],
      [34,280,41,84],[118,280,44,84],[206,280,40,85],
    ],
    npc_farmer:[
      [42,0,46,93],[121,1,47,92],[201,1,46,92],
      [42,94,46,91],[121,94,46,91],[201,94,46,91],
      [44,185,44,92],[125,185,39,92],[204,185,41,92],
      [42,277,47,95],[124,277,40,95],[202,277,45,95],
    ],
    npc_guard:[
      [44,5,40,86],[122,7,41,84],[202,7,40,84],
      [44,97,41,84],[124,97,41,84],[204,97,41,84],
      [41,184,43,82],[125,185,38,82],[206,185,42,82],
      [40,273,45,88],[121,276,45,86],[204,275,47,86],
    ],
    npc_merchant:[
      [39,12,52,84],[119,12,52,83],[198,12,52,84],
      [39,103,49,83],[119,103,49,84],[198,103,49,83],
      [40,195,43,78],[117,196,46,77],[199,195,43,79],
      [42,281,44,79],[120,281,47,79],[203,281,44,79],
    ],
    npc_porter:[
      [41,19,47,79],[120,20,45,78],[198,22,46,77],
      [40,102,48,78],[120,103,46,78],[199,103,46,78],
      [42,183,42,74],[125,184,38,74],[200,185,43,73],
      [43,261,42,73],[121,263,41,72],[201,263,42,73],
    ],
    npc_scholar:[
      [38,8,42,86],[123,8,43,87],[208,9,42,86],
      [39,101,42,85],[122,101,44,85],[208,101,43,85],
      [37,192,41,83],[126,191,37,85],[209,192,42,83],
      [36,281,43,91],[123,281,39,91],[209,282,44,90],
    ],
    npc_woman:[
      [43,6,41,85],[124,8,40,83],[203,8,41,83],
      [44,103,41,81],[125,101,38,83],[203,101,41,83],
      [43,191,39,81],[124,192,37,80],[203,191,37,81],
      [47,283,39,80],[125,283,36,81],[204,282,39,82],
    ],
    officer_coalition:[
      [154,7,190,354],[456,7,190,355],[758,7,189,355],
      [154,369,171,350],[451,369,177,350],[762,369,177,350],
      [125,722,209,337],[438,722,208,337],[749,721,217,336],
      [111,1069,227,342],[429,1068,221,347],[741,1066,230,346],
    ],
    officer_dongtak:[
      [148,4,178,364],[425,10,174,358],[732,10,171,358],
      [142,393,177,345],[425,391,177,351],[722,391,177,354],
      [126,755,194,351],[429,758,174,346],[736,759,179,345],
      [117,1122,198,354],[416,1129,188,348],[725,1126,209,351],
    ],
    officer_jangryo:[
      [31,5,74,136],[167,5,73,136],[305,5,70,136],
      [31,149,73,136],[170,149,68,136],[305,149,69,136],
      [35,293,66,136],[167,293,73,136],[305,293,70,136],
      [36,437,64,136],[168,437,72,136],[306,437,67,136],
    ],
  };

  function sprite(ctx, key, x, footY, direction, frame, frameW, frameH, scale, columns, scaleY) {
    const img = get(key);
    if (!ready(img)) return false;
    const rows = { down:0, up:1, left:2, right:3 };
    const row = rows[direction] == null ? 0 : rows[direction];
    const col = Math.abs(frame || 0) % columns;
    const bounds = spriteFrames[key]?.[row * columns + col];
    if (bounds) {
      const [sx, sy, sw, sh] = bounds;
      const dw = sw * (scale || 1);
      const dh = sh * (scaleY == null ? (scale || 1) : scaleY);
      // 프레임 경계 대신 실제 인물의 발을 지도 좌표에 고정한다.
      return draw(ctx, key, x - dw/2, footY - dh, dw, dh, sx, sy, sw, sh, frameW >= 96);
    }
    const dw = Math.round(frameW * (scale || 1));
    const dh = Math.round(frameH * (scaleY == null ? (scale || 1) : scaleY));
    return draw(ctx, key, x - dw/2, footY - dh, dw, dh, col*frameW, row*frameH, frameW, frameH, frameW >= 96);
  }

  return { get, ready, draw, tile, sprite, keys: () => Object.keys(manifest) };
})();

// 장면에 필요한 이미지의 디코딩을 공유한다. 느린 장면만 전환 표시로 가린다.
const SceneAssets = (() => {
  const urls = new Map();
  const pending = new WeakMap();
  const settled = new WeakSet();
  const overlay = document.getElementById('scene-loading');
  let waits = 0;

  function image(src, priority) {
    if (!urls.has(src)) {
      const img = new Image();
      img.decoding = 'async';
      img.fetchPriority = priority;
      img.src = src;
      urls.set(src,img);
    }
    return urls.get(src);
  }

  function prepare(items, priority) {
    return [...new Set(items.filter(Boolean).map(item=>typeof item === 'string' ? image(item,priority) : item))]
      .filter(img=>!settled.has(img))
      .map(img=>{
        if (priority === 'high') img.fetchPriority = 'high';
        if (!pending.has(img)) {
          pending.set(img,img.decode().catch(()=>{}).then(()=>{ settled.add(img); }));
        }
        return pending.get(img);
      });
  }

  function warm(items) {
    prepare(items,'low');
  }

  function wait(items) {
    const tasks = prepare(items,'high');
    if (!tasks.length) return null;
    if (++waits === 1) overlay.classList.remove('hidden');
    let timeout;
    const deadline = new Promise(resolve=>{ timeout = setTimeout(resolve,8000); });
    return Promise.race([Promise.all(tasks),deadline]).finally(()=>{
      clearTimeout(timeout);
      if (!--waits) overlay.classList.add('hidden');
    });
  }

  window.addEventListener('keydown',event=>{
    if (!waits || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  },true);

  return {warm,wait,get waiting(){return waits>0;}};
})();
