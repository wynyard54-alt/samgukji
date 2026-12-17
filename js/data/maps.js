// 타일: 0=흙/마당 1=길 2=건물(막힘) 3=물(막힘) 4=나무/장애물(막힘)
function rectFill(grid, x0, y0, x1, y1, v) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) grid[y][x] = v;
}

function makeGrid(w, h, base) {
  const g = [];
  for (let y = 0; y < h; y++) g.push(new Array(w).fill(base));
  return g;
}

// 회수평야처럼 배경 그림 속 구불구불한 오솔길(직사각형으로는 안 깎이는
// 모양)을 이동 가능하게 뚫어줄 때 쓰는 헬퍼 - (x0,y0)에서 (x1,y1)까지
// 선을 따라가며, 시작폭 w0에서 끝폭 w1로 점점 넓어지거나 좁아지는
// 둥근 통로를 v(보통 0=열림)로 칠한다.
function fillCorridor(grid, x0, y0, x1, y1, w0, w1, v) {
  const h = grid.length, w = grid[0].length;
  const steps = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2) || 1;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = x0 + (x1 - x0) * t, cy = y0 + (y1 - y0) * t;
    const r = (w0 + (w1 - w0) * t) / 2;
    for (let yy = Math.max(0, Math.floor(cy - r)); yy <= Math.min(h - 1, Math.ceil(cy + r)); yy++) {
      for (let xx = Math.max(0, Math.floor(cx - r)); xx <= Math.min(w - 1, Math.ceil(cx + r)); xx++) {
        if (Math.hypot(xx - cx, yy - cy) <= r) grid[yy][xx] = v;
      }
    }
  }
}

// 배경 위에 그려진 건물·나무 중 인물을 가리는 부분만 다시 그린다.
function mapForeground(imageW, imageH, groundY, points) {
  const outline = points.map(([x, y]) => [x / imageW, y / imageH]);
  const xs = outline.map(([x]) => x), ys = outline.map(([, y]) => y);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w:Math.max(...xs)-x, h:Math.max(...ys)-y, depthY:groundY/imageH, outline };
}

const MAPS = {};

// ---------------- 탁현 : 이전 빈 바탕 자료 (비활성, 좌표 이력 보존용) ----------------
// 28x20(560칸)에서 40x28(1120칸)로 확장. 정확히 2배 면적이다.
// 건물/좌판/나무 등 개별 그래픽은 전부 제거하고, 성벽으로 둘러싼 흙바닥만 남겨
// 다음 라운드에 그래픽을 하나씩 다시 얹기 위한 깨끗한 바탕으로 삼는다.
if (false) (function () {
  const w = 40, h = 28;
  const grid = makeGrid(w, h, 0); // 내부는 전부 흙바닥(0)으로 트여있다.

  // 성벽/외곽만 남긴다 (내부 건물/장애물 충돌은 전부 제거).
  rectFill(grid, 0, 0, w - 1, 0, 4);
  rectFill(grid, 0, h - 1, w - 1, h - 1, 4);
  rectFill(grid, 0, 0, 0, h - 1, 4);
  rectFill(grid, w - 1, 0, w - 1, h - 1, 4);

  MAPS.takhyeon = {
    name: '탁현 · 장터',
    width: w, height: h,
    tiles: grid,
    playerStart: { x: 19, y: 17 },
    camera: { viewportW: 800, viewportH: 480 },

    // 북/남 성문만 남기고 나머지 건물/좌판/나무/소품 그래픽은 전부 제거했다.
    decor: [
      // 북문 이미지는 세로로 3.5칸을 차지하는데, 카메라가 지도 맨 위(0행)보다 위로는
      // 절대 스크롤되지 않으므로 y:0에 두면 지붕 윗부분이 화면 밖으로 잘려 항상 안 보인다.
      // 성문 발판을 아래로 내려서 이미지 전체가 카메라 안에 들어오게 한다.
      { type:'gate', x:17, y:2, w:6, h:2, label:'탁현 북문' },
      { type:'gate', x:17, y:h-3, w:6, h:2, label:'탁현 남문' },
    ],

    areaLabels: [],

    // 기존 스토리 NPC는 유지하되 공간 속 역할에 맞게 재배치.
    // discoverable + residence: 첫 발견 전에는 인파 속 인물, 발견 후에는 집이 이름을 얻는다.
    npcs: [
      { id:'yubi', x:34, y:14, label:'유비 (세력 막사)' },
      { id:'chujeong', x:13, y:14, label:'추정', randomSpawn:true },
      {
        id:'noshik', x:27, y:12, label:'', discoverable:true,
        discoveryRange:2,
        discoveryText:'시장 모퉁이의 큰 느티나무 아래, 소란에는 아랑곳하지 않고 책을 읽는 범상치 않은 선비가 보인다.',
        residence:{ x:14, y:7, label:'노식의 집' }
      },
      { id:'yuwongi', x:8, y:9, label:'유원기' },
      { id:'sossang', x:23, y:13, label:'소쌍' },
      { id:'jangsepyeong', x:25, y:13, label:'장세평' },
      { id:'ganong', x:18, y:9, label:'간옹', randomSpawn:true },
      { id:'gwanhae', x:9, y:19, label:'관해(황건적 잔당)' },
      { id:'muangug', x:30, y:9, label:'무안국' },
      { id:'deungmu', x:34, y:23, label:'등무(황건적 두목)' },
      // 등무 처치 보고 후에만 등장하는 두 번째 사건 - 시장 한복판에 나타난 황건적 잔당.
      { id:'jeongwonji', x:23, y:16, label:'정원지(황건적 잔당)', storyGate:'jeongwonjiEvent' },
    ],

    // 일반 백성은 무채색/저채도 의복. 전부 장수가 아니며 공간을 살아 있게 만드는 군중이다.
    ambient: [
      { archetype:'merchant', x:11, y:12, palette:'ash', wander:2 },
      { archetype:'farmer', x:14, y:15, palette:'earth', wander:3 },
      { archetype:'woman', x:17, y:12, palette:'ash', wander:2 },
      { archetype:'elder', x:21, y:12, palette:'earth', wander:1 },
      { archetype:'porter', x:22, y:16, palette:'ash', wander:3 },
      { archetype:'farmer', x:25, y:15, palette:'earth', wander:2 },
      { archetype:'merchant', x:8, y:16, palette:'ash', wander:2 },
      { archetype:'child', x:17, y:17, palette:'dust', wander:3 },
      { archetype:'guard', x:18, y:3, palette:'iron', wander:1 },
      { archetype:'guard', x:21, y:3, palette:'iron', wander:1 },
      { archetype:'woman', x:28, y:15, palette:'dust', wander:2 },
      { archetype:'porter', x:29, y:17, palette:'earth', wander:2 },
      { archetype:'farmer', x:6, y:14, palette:'ash', wander:2 },
      { archetype:'merchant', x:26, y:13, palette:'earth', wander:2 },
      { archetype:'woman', x:12, y:20, palette:'dust', wander:2 },
      { archetype:'child', x:22, y:20, palette:'dust', wander:2 },
      { archetype:'guard', x:31, y:14, palette:'iron', wander:1 },
    ],
  };
})();

// ---------------- 탁현 : 조망도 기반 통합 성읍 ----------------
// 완성된 조망도를 38x26 격자와 맞춘다. 그림과 충돌/인물은 별도 레이어다.
(function () {
  const w = 38, h = 26;
  const grid = makeGrid(w, h, 0);

  // 도로망: 북문-장터 주도로, 동서대로, 관아/민가/주막/막사/숲길.
  for (const r of [
    [17,2,20,25],[1,11,36,13],[2,14,16,17],[21,14,31,17],[21,18,34,20],
    [28,20,34,24],[4,8,16,10],[23,8,36,10],[25,5,26,10],[32,5,33,10],
  ]) rectFill(grid, ...r, 1);

  // 외곽, 관아, 북동 민가, 장터, 주막, 유원기 집, 유비 막사, 작은 황건적 은신처.
  // 장터 나무·유비 막사 주변은 그림 속 나무갓/평상 등 눈에 보이는 것보다 충돌
  // 범위가 넓게 잡혀 있어, 실제로는 지나갈 수 있어야 할 자리까지 막혀 있었다.
  // 나무는 굵은 몸통 부분만, 유비 막사는 천막 지붕 부분만 막도록 좁혔다.
  for (const r of [
    [0,0,w-1,0,4],[0,h-1,w-1,h-1,4],[0,0,0,h-1,4],[w-1,0,w-1,h-1,4],
    [1,1,16,3,4],[21,1,36,3,4],
    [6,4,13,7,2],[3,5,5,7,2],[2,3,15,3,4],[2,4,2,9,4],[15,4,15,8,4],
    [24,4,28,7,2],[30,4,35,7,2],[24,8,28,10,2],[30,8,35,10,2],
    [19,13,21,14,4],[5,14,7,15,2],[9,14,12,15,2],[14,14,15,16,2],
    [3,19,9,20,2],[19,19,23,21,2],[25,20,27,22,2],[28,14,31,16,2],
    [31,21,32,22,2],[35,22,36,24,2],
    [28,21,29,22,4], // 남동 숲, 등무 은신처로 가는 길목의 큰 나무 밑동
    [20,7,21,8,4], // 장터 우물
    [1,19,2,20,4], // 주막 옆 항아리 무더기
  ]) rectFill(grid, r[0], r[1], r[2], r[3], r[4]);
  for (const [x,y] of [[29,24],[35,20],[36,19],[36,22],[27,24]]) grid[y][x] = 4;
  // 북동 민가 두 줄(위/아래) 사이에 사람이 지나다닐 골목을 낸다.
  rectFill(grid, 24, 7, 28, 7, 1);
  rectFill(grid, 30, 7, 35, 7, 1);

  // 엑셀로 한 칸씩 검토해 보정한 결과.
  for (const [x,y,v] of [
    [1,4,4],[3,4,2],[4,4,2],[5,4,2],[14,4,4],[1,5,4],[14,5,4],[1,6,4],[14,6,4],[1,7,4],
    [14,7,4],[20,7,0],[21,7,0],[1,8,4],[14,8,4],[16,8,4],[20,8,0],[21,8,0],[24,8,1],[25,8,1],
    [26,8,1],[27,8,1],[28,8,1],[29,8,0],[30,8,1],[31,8,1],[32,8,1],[33,8,1],[34,8,1],[35,8,1],
    [1,9,4],[14,9,4],[15,9,4],[16,9,4],[24,9,1],[25,9,1],[26,9,1],[27,9,1],[28,9,1],[30,9,1],
    [31,9,1],[32,9,1],[33,9,1],[34,9,1],[35,9,1],[37,9,1],[1,10,4],[2,10,2],[3,10,2],[4,10,2],
    [5,10,2],[11,10,2],[12,10,2],[13,10,2],[28,10,1],[35,10,1],[37,10,1],[24,11,2],[25,11,2],[26,11,2],
    [27,11,2],[30,11,2],[31,11,2],[32,11,2],[33,11,2],[34,11,2],[37,11,1],[37,12,1],[19,13,1],[20,13,1],
    [21,13,1],[37,13,1],[2,14,2],[3,14,2],[4,14,2],[5,14,1],[6,14,1],[8,14,2],[13,14,2],[19,14,1],
    [22,14,4],[37,14,1],[2,15,2],[3,15,2],[4,15,2],[5,15,1],[6,15,1],[8,15,2],[13,15,2],[20,15,4],
    [21,15,4],[22,15,4],[37,15,1],[14,16,1],[15,16,1],[37,16,1],[37,17,1],[2,18,4],[3,18,2],[4,18,2],
    [5,18,2],[6,18,2],[7,18,2],[8,18,2],[9,18,4],[10,18,2],[11,18,2],[12,18,2],[13,18,2],[14,18,2],
    [15,18,2],[16,18,1],[37,18,1],[15,19,2],[16,19,1],[24,19,2],[25,19,2],[26,19,2],[36,19,0],[24,20,2],
    [27,20,1],[35,20,0],[1,21,4],[21,21,0],[22,21,0],[24,21,2],[27,21,1],[28,21,1],[29,21,1],[1,22,4],
    [25,22,1],[26,22,1],[27,22,1],[28,22,1],[29,22,1],[1,23,4],[2,23,4],[3,23,4],[4,23,4],[5,23,4],
    [6,23,4],[1,24,4],[2,24,4],[3,24,4],[4,24,4],[5,24,4],[6,24,4],[27,24,1],[29,24,1],[6,25,1],
    [7,25,1],[8,25,1],[9,25,1],[10,25,1],[11,25,1],[12,25,1],[13,25,1],[14,25,1],[15,25,1],[16,25,1],
    [17,25,1],[18,25,1],[19,25,1],[20,25,1],[21,25,1],[22,25,1],[23,25,1],[24,25,1],[25,25,1],[26,25,1],
    [27,25,1],[28,25,1],[29,25,1],[30,25,1],[31,25,1],[32,25,1],[33,25,1],[34,25,1],
  ]) grid[y][x] = v;

  MAPS.takhyeon = {
    name:'탁현 · 장터', width:w, height:h, tiles:grid,
    backgroundKey:'takhyeon_city_overview',
    playerStart:{ x:18, y:16 },
    camera:{ viewportW:800, viewportH:480 },
    decor:[
      { type:'mapLabel', x:9.0, y:8.5, label:'탁현 관아' },
      { type:'mapLabel', x:7.5, y:23.5, label:'주막' },
      { type:'mapLabel', x:23.0, y:23.0, label:'유원기의 집' },
      { type:'mapLabel', x:31.0, y:18.2, label:'유비 세력 막사' },
      { type:'mapLabel', x:25.5, y:8.4, label:'민가', residenceId:'noshik', revealedLabel:'노식의 집' },
      { type:'mapLabel', x:33.2, y:24.0, label:'황건적 은신처' },
    ],
    areaLabels:[
      { x:9, y:10.4, text:'관아 앞길' }, { x:18.8, y:10.4, text:'탁현 장터' },
      { x:29.2, y:10.4, text:'민가 골목' }, { x:30.0, y:20.1, text:'남동 숲길' },
    ],
    npcs:[
      { id:'yubi', x:29, y:18, label:'유비', fixed:true },
      { id:'chujeong', x:14, y:12, label:'추정', randomSpawn:true },
      { id:'noshik', x:16, y:12, label:'', discoverable:true, fixed:true, discoveryRange:2,
        discoveryText:'장터의 큰 나무 곁에서 소란에 아랑곳하지 않고 책을 읽는 범상치 않은 선비가 보인다.',
        residence:{ x:25, y:12, label:'노식의 집' } },
      { id:'yuwongi', x:22, y:24, label:'유원기', fixed:true },
      { id:'sossang', x:12, y:16, label:'소쌍', fixed:true },
      { id:'jangsepyeong', x:14, y:17, label:'장세평', fixed:true },
      { id:'ganong', x:17, y:12, label:'간옹', randomSpawn:true },
      { id:'sangin', x:17, y:13, label:'상인', fixed:true },
      { id:'muangug', x:22, y:8, label:'무안국' },
      { id:'deungmu', x:30, y:21, label:'등무(황건적 잔당)', fixed:true },
      { id:'jeongwonji', x:33, y:23, label:'정원지(황건적 두목)' },
      // 정원지(두목)를 처치하고 유비에게 보고하면 등장하는 두 번째 사건.
      { id:'goseung', x:23, y:18, label:'고승(황건적 잔당)', storyGate:'goseungEvent' },
    ],
    ambient:[
      ['merchant',8,13,'ash',2],['farmer',12,12,'earth',3],['woman',15,13,'ash',2],
      ['elder',18,9,'earth',2],['porter',22,13,'ash',3],['farmer',25,12,'earth',2],
      ['merchant',7,16,'ash',2],['child',17,16,'dust',2],['guard',18,4,'iron',2],
      ['guard',20,4,'iron',2],['woman',27,13,'dust',2],['porter',23,18,'earth',2],
      ['farmer',4,12,'ash',2],['merchant',14,17,'earth',2],
    ].map(([archetype,x,y,palette,wander]) => ({ archetype,x,y,palette,wander,roadOnly:true })),
  };
})();

// ---------------- 유주 어양 (구 평원현 배경 재사용) : 성내와 남문, 평야, 장순의 난 ----------------
(function () {
  const w = 40, h = 28;
  const grid = makeGrid(w, h, 0);

  // 성내 대로와 남문 출정로. 평원 바깥 길은 막사와 장순 진지로 이어진다.
  for (const r of [
    [17,0,20,27],[1,4,38,5],[1,10,38,13],[11,12,16,18],
    [2,16,16,18],[20,16,30,22],[28,21,36,25],
  ]) rectFill(grid, ...r, 1);

  // 배경의 가로 성벽과 정확히 맞춘 충돌. 남문 통로 두 칸(x17~18)만 통과 가능하다.
  rectFill(grid,0,14,16,15,4);
  rectFill(grid,19,14,39,15,4);

  // 성내 건물과 시장. 계단/문 앞의 길은 막지 않아 대화 위치로 사용할 수 있다.
  for (const r of [
    [4,1,12,3,2],[17,1,24,3,2],[29,1,35,3,2],
    [5,6,12,9,2],[15,6,22,9,2],[23,6,27,9,2],[32,7,37,10,2],
    [3,11,9,13,2],[27,11,33,13,2],
  ]) rectFill(grid,r[0],r[1],r[2],r[3],r[4]);

  // 큰 나무와 수풀도 몸으로 통과하지 못하게 한다. 작은 풀/돌은 장식으로 남긴다.
  for (const [x,y] of [
    [1,1],[13,1],[16,2],[26,1],[37,1],[2,4],[2,7],[14,4],[24,5],
    [29,7],[23,12],[36,13],[38,13],[13,17],[11,20],[32,19],[36,21],
    [14,23],[20,25],[35,26],
  ]) grid[y][x]=4;

  // 농경지/수로, 유비 막사, 장순의 불법 진지는 내부를 통과할 수 없다.
  rectFill(grid,1,19,10,26,4);
  rectFill(grid,22,16,29,19,2);
  rectFill(grid,31,23,37,26,2);
  grid[26][31] = 0; // 장순을 모바일에서도 잘 보이는 자리로 옮기기 위해 한 칸만 뚫어둔다.
  rectFill(grid,0,27,17,27,3);

  // 엑셀로 한 칸씩 검토해 보정한 결과.
  for (const [x,y,v] of [
    [1,1,0],[4,1,0],[13,1,0],[17,1,0],[24,1,0],[26,1,0],[37,1,0],[4,2,0],[16,2,0],[17,2,0],
    [24,2,0],[4,3,0],[17,3,0],[24,3,0],[2,4,1],[14,4,1],[24,5,1],[2,7,0],[29,7,0],[32,10,1],
    [33,10,1],[34,10,1],[35,10,1],[36,10,1],[37,10,1],[3,11,1],[4,11,1],[5,11,1],[6,11,1],[7,11,1],
    [8,11,1],[9,11,1],[27,11,1],[28,11,1],[29,11,1],[30,11,1],[31,11,1],[32,11,1],[33,11,1],[3,12,1],
    [9,12,1],[23,12,1],[3,13,1],[9,13,1],[36,13,1],[38,13,1],[13,17,1],[1,19,0],[2,19,1],[3,19,1],
    [4,19,1],[5,19,1],[6,19,1],[7,19,1],[8,19,1],[9,19,1],[10,19,1],[32,19,0],[1,20,0],[4,20,0],
    [5,20,0],[6,20,0],[7,20,0],[8,20,0],[9,20,0],[10,20,0],[11,20,0],[1,21,0],[4,21,0],[5,21,0],
    [6,21,0],[7,21,0],[8,21,0],[9,21,0],[10,21,0],[36,21,0],[1,22,0],[2,22,0],[3,22,0],[4,22,0],
    [5,22,0],[6,22,0],[7,22,0],[8,22,0],[9,22,0],[10,22,0],[1,23,0],[2,23,0],[3,23,0],[4,23,0],
    [5,23,0],[6,23,0],[7,23,0],[8,23,0],[9,23,0],[10,23,0],[14,23,0],[1,24,0],[2,24,0],[3,24,0],
    [4,24,0],[5,24,0],[6,24,0],[7,24,0],[8,24,0],[9,24,0],[10,24,0],[1,25,0],[2,25,0],[3,25,0],
    [4,25,0],[5,25,0],[6,25,0],[7,25,0],[8,25,0],[9,25,0],[10,25,0],[20,25,1],[1,26,0],[2,26,0],
    [3,26,0],[4,26,0],[5,26,0],[6,26,0],[7,26,0],[8,26,0],[9,26,0],[10,26,0],[0,27,0],[1,27,0],
    [2,27,0],[3,27,0],[4,27,0],[5,27,0],[6,27,0],[7,27,0],[8,27,0],[9,27,0],[10,27,0],[11,27,0],
    [12,27,0],[13,27,0],[14,27,0],[15,27,0],[16,27,0],[17,27,1],
  ]) grid[y][x] = v;

  // 900×631 지도 기준 윤곽. 깊이 기준은 지붕 꼭대기가 아닌 건물 앞면의 바닥이다.
  const foreground = (groundY, points) => mapForeground(900, 631, groundY, points);
  MAPS.pyeongwon = {
    name:'계 · 어양', width:w, height:h, tiles:grid,
    backgroundKey:'pyeongwon_city_overview',
    playerStart:{ x:18, y:17 },
    camera:{ viewportW:800, viewportH:480 },
    foregroundCrops:[
      { x:.404, y:.434, w:.106, h:.085, depthY:.52,
        outline:[[.409,.443],[.422,.439],[.492,.439],[.503,.447],
          [.502,.478],[.509,.505],[.501,.511],[.411,.511],[.404,.505],[.411,.479]] },
      // 북쪽 민가 세 채와 성 안 주막, 관청.
      foreground(102, [[108,40],[133,30],[136,20],[254,20],[258,29],[276,35],[277,54],[285,70],[275,76],[275,100],[110,100],[110,76],[100,73]]),
      foreground(100, [[402,41],[423,30],[429,20],[529,20],[536,29],[552,34],[551,54],[563,70],[554,75],[553,98],[403,98],[402,75],[393,72]]),
      foreground(111, [[650,39],[663,29],[670,20],[768,19],[773,27],[790,35],[789,57],[802,70],[796,77],[796,109],[648,109],[647,77],[638,73]]),
      foreground(225, [[130,186],[138,163],[146,161],[153,138],[246,138],[256,152],[272,157],[272,174],[285,190],[276,196],[274,224],[137,224],[137,192]]),
      foreground(220, [[348,171],[356,155],[354,136],[369,131],[374,124],[440,124],[447,132],[467,139],[466,150],[492,150],[497,172],[494,204],[465,204],[464,217],[351,217],[351,178]]),
      foreground(232, [[727,194],[737,177],[733,160],[751,155],[754,148],[827,148],[832,155],[851,160],[850,176],[864,190],[856,198],[855,230],[732,230],[732,200]]),
      foreground(327, [[81,299],[91,285],[95,267],[112,265],[116,259],[184,259],[192,266],[206,271],[205,286],[215,300],[203,307],[202,325],[89,325],[89,307]]),
      foreground(305, [[591,295],[594,262],[621,255],[637,249],[639,230],[661,224],[665,218],[671,226],[693,233],[706,233],[704,251],[719,256],[739,261],[743,296],[706,295],[706,305],[623,305],[623,294]]),
    ],
    decor:[
      { type:'mapLabel', x:8.0, y:3.55, label:'민가', residenceIds:['jeonju'], revealedLabel:'전주의 집' },
      { type:'mapLabel', x:33.0, y:3.55, label:'민가', residenceIds:['choeyeom'], revealedLabel:'최염의 집' },
      { type:'mapLabel', x:18.8, y:8.75, label:'어양 주막' },
      { type:'mapLabel', x:29.5, y:11.3, label:'어양 관청' },
      { type:'mapLabel', x:18.0, y:16.0, label:'어양 남문' },
      { type:'mapLabel', x:26.0, y:20.4, label:'유비 세력 막사' },
      { type:'mapLabel', x:5.5, y:24.8, label:'어양 들판' },
      { type:'mapLabel', x:34.0, y:26.0, label:'장순 반란군 진지', storyGate:'jangsunAppeared' },
    ],
    areaLabels:[
      { x:18.5, y:13.4, text:'남문대로' },
      { x:18.5, y:19.2, text:'출정로' },
      { x:25.0, y:22.0, text:'어양 들길' },
    ],
    npcs:[
      { id:'yubi', x:24, y:20, label:'유비', fixed:true },
      { id:'gongsonchan', x:25, y:20, label:'공손찬', fixed:true },
      { id:'jeonhae', x:13, y:12, label:'전해', randomSpawn:true },
      { id:'eomgang', x:28, y:5, label:'엄강', randomSpawn:true },
      { id:'jowoon', x:35, y:12, label:'조운(?)', randomSpawn:true },
      // 어양의 랜덤등장 책사(전주·최염)는 둘 다 randomSpawn이라, 등장할
      // 때까지는 플레이어가 무작정 돌아다니며 기다려야 했다 - 유우가 병사를
      // 모으라고 부탁하는데 정작 책사 등용 창구가 하나도 확정적으로 없던
      // 셈이다. 전주는 (최염과 달리) chance 굴림 없이 언젠가는 반드시
      // 등장하는 쪽이라, randomSpawn만 걷어내 처음부터 그 자리에 있게
      // 한다 - discoverable/discoveryText는 그대로 둬서, 가까이 다가가면
      // 나오는 발견 대사("선생님, 이제 세상에 나가셔야죠"...)는 이전과
      // 똑같이 재생된다. 발견 전까지는 이름 없이 군중에 섞여 보인다.
      // 유우가 "성안 왼쪽 민가"라고 알려주는 대사(jangsun_call)와 맞도록,
      // 성문(18,14~15)에서 유우(25,13)로 가는 길목이 아니라 반대편(서쪽)
      // 민가 앞에 세워둔다 - 원래 자리(20,12)는 성문-유우 직선 경로 위라
      // 유우를 만나기도 전에 무조건 먼저 발견돼버려 대사가 의미 없었다.
      { id:'jeonju', x:7, y:11, label:'', discoverable:true, discoveryRange:2,
        discoveryText:'마을에서 떠들썩한 소리가 들린다. "선생님, 이제 세상에 나가셔야죠." "자네만한 인재가 없는데 왜 이곳에서 서책만 읽는가?"',
        residence:{ x:8, y:5, label:'전주' } },
      { id:'jeonye', x:27, y:21, label:'', randomSpawn:true, discoverable:true, discoveryRange:2,
        discoveryText:'유비 세력 막사 근처를 서성이던 젊은 학자가, 삼형제를 유심히 바라보다 다가온다.' },
      { id:'yeomyu', x:36, y:16, label:'', randomSpawn:true, discoverable:true, discoveryRange:2, hideAfterJangsun:true,
        discoveryText:'성벽 밖에서 병사들이 수군거린다. "오환을 움직여 이 반란을 잠재우려면, 그 사람밖에 없다는데."' },
      { id:'sangin', x:23, y:12, label:'상인', fixed:true },
      { id:'taesaja', x:36, y:5, label:'태사자', randomSpawn:true },
      { id:'choeyeom', x:34, y:12, label:'최염', randomSpawn:true, discoverable:true, discoveryRange:2,
        discoveryText:'수염을 단정히 기른 선비가 거리의 풍속을 말없이 살피고 있다.',
        residence:{ x:33, y:5, label:'최염' } },
      { id:'yuwoo', x:25, y:13, label:'유우', fixed:true },
      { id:'jangsun', x:31, y:26, label:'장순(반란군)', fixed:true, storyGate:'jangsunAppeared' },
      { id:'gwanhae', x:6, y:22, label:'관해(황건적 잔당)' },
    ],
    ambient:[
      ['merchant',13,5,'ash',2],['farmer',20,5,'earth',2],['woman',27,5,'ash',2],
      ['elder',14,12,'earth',2],['porter',22,12,'ash',2],['woman',25,12,'dust',2],
      ['guard',17,13,'iron',1],['guard',20,13,'iron',1],['child',11,12,'dust',2],
      ['farmer',16,17,'earth',2],['porter',20,18,'ash',2],['merchant',35,12,'earth',2],
    ].map(([archetype,x,y,palette,wander]) => ({ archetype,x,y,palette,wander,roadOnly:true })),
  };
})();

// ---------------- 챕터2 (관우) : 서주성 ----------------
// 실사용 그림 2장(성문을 닫아건 대치 상태 / 조조군이 물러간 뒤 성문을 연 상태)을
// 그대로 반영해 지도를 두 개로 나눴다 - 건물 배치는 완전히 동일하고, 성문
// 통행 가능 여부와 성벽 밖 조조군 진영의 유무만 다르다. main.js의
// goSeojuFree()가 puyang_report_retreat(미축의 "서주가...살았습니다!") 직후,
// dogyeom_disband로 넘어가기 전에 seoju_siege -> seoju로 지도를 갈아끼운다.
function buildSeojuGrid(gateOpen) {
  const w = 36, h = 25;
  const grid = makeGrid(w, h, 0);

  // 외곽 - 그림상 나무/바위 테두리라 실제로도 막아둔다.
  rectFill(grid, 0, 0, w - 1, 0, 4);
  rectFill(grid, 0, h - 1, w - 1, h - 1, 4);
  rectFill(grid, 0, 0, 0, h - 1, 4);
  rectFill(grid, w - 1, 0, w - 1, h - 1, 4);

  // 성 안 건물 7채(그림 그대로) - 앞마당/계단 쪽은 막지 않아 대화 위치로 쓴다.
  // 건물과 성벽/다른 건물 사이에 최소 2칸은 트인 통행로가 남도록, 실제
  // 그림보다 앞마당 쪽을 살짝 넉넉히 걷어냈다(NPC가 외길을 막아버리는
  // 것을 막기 위함).
  rectFill(grid, 15, 0, 22, 4, 2);  // 관청(도겸) - 중앙 상단, 가장 크다
  rectFill(grid, 5, 1, 10, 4, 2);   // 좌상단 가옥
  rectFill(grid, 25, 1, 30, 4, 2);  // 우상단 가옥
  // 중앙좌·중앙우 가옥은 그림상 y=6줄이 건물 자체가 아니라 관청 앞뜰(우물)을
  // 감싸고 도는 트인 돌길이라, 그 줄까지 막으면 관청 앞뜰에서 좌우로(좌측
  // 건물가·우측 저잣거리 방향) 도는 실제 그림 속 길이 막혀버린다. 건물
  // 몸체만 y=7~8로 막는다.
  // 중앙좌 가옥은 왼쪽 모서리(x=9)가 실제 그림에서는 건물이 아니라 벚꽃나무와
  // 트인 길이라, x=9까지 막으면 그림상 도로인 칸이 이동 불가로 판정됐다.
  // 실제 지붕이 시작되는 x=10부터 막는다.
  rectFill(grid, 10, 7, 14, 8, 2);  // 중앙좌 가옥
  rectFill(grid, 20, 7, 24, 8, 2);  // 중앙우 가옥(저잣거리 옆)
  rectFill(grid, 2, 8, 7, 8, 2);    // 좌하단 가옥
  rectFill(grid, 27, 7, 34, 8, 2);  // 우하단 가옥(가장 크다)

  // 성벽. 성문(3칸)은 조조군이 물러간 뒤에만 열린다 - 그 전에는 완전히 막혀
  // 있어 성 안으로 들어갈 수 없다.
  rectFill(grid, 0, 11, w - 1, 13, 4);
  if (gateOpen) {
    rectFill(grid, 17, 11, 19, 13, 0);
    // 저잣거리의 돌길은 천막 앞뒤로 이어지고, 남쪽 가옥은 한 줄 아래에 있다.
    rectFill(grid, 20, 7, 34, 8, 0);
    rectFill(grid, 21, 7, 23, 9, 2); // 진규 저택 지붕과 몸체
    rectFill(grid, 26, 7, 31, 8, 2); // 천막과 짐 더미
    rectFill(grid, 27, 9, 31, 9, 2); // 남쪽 가옥 지붕
  }

  return grid;
}

const SEOJU_DECOR = [
  { type:'mapLabel', x:18.5, y:0.6, label:'서주 관청' },
  { type:'mapLabel', x:18.5, y:10.6, label:'서주 남문' },
  { type:'mapLabel', x:26.0, y:6.2, label:'저잣거리' },
];
const SEOJU_AREA_LABELS = [
  { x:18.5, y:5.4, text:'관청 앞뜰' },
  { x:18.5, y:16.5, text:'출정로' },
];

// ---- 장면1-A: 성문을 닫아건 대치 상태(조조군 진영 포함) ----
(function () {
  MAPS.seoju_siege = {
    name:'서주성 (대치)', width:36, height:25, tiles:buildSeojuGrid(false),
    backgroundKey:'seoju_siege_overview',
    playerStart:{ x:29, y:23 },
    camera:{ viewportW:800, viewportH:480 },
    decor:[
      ...SEOJU_DECOR,
      { type:'mapLabel', x:15.0, y:19.0, label:'조조 공략군 진영' },
    ],
    areaLabels: SEOJU_AREA_LABELS,
    npcs:[
      // 반달(초승달) 모양으로 성벽을 포위한 8부대 - 우금은 유비 일행이
      // 리젠되는 우측 하단 언덕길과 이어지는 진형 가장 오른쪽 끝에 둔다.
      // 가운데 5부대(조조 중군·조인·조홍·악진·이전)는 배경 그림의 막사
      // 구조물 위가 아니라 그 사이 트인 잔디밭에 서도록 좌표를 잡았다.
      { id:'jojo_jungong', x:14, y:19, label:'조조 군세', sceneArmy:true, fixed:true },
      { id:'habudon_seoju', x:4, y:17, label:'하후돈 군세', fixed:true },
      { id:'habuyeon_seoju', x:3, y:19, label:'하후연 군세', fixed:true },
      { id:'join_seoju', x:9, y:19, label:'조인 군세', fixed:true },
      { id:'johong_seoju', x:12, y:19, label:'조홍 군세', fixed:true },
      { id:'akjin_seoju', x:18, y:19, label:'악진 군세', fixed:true },
      { id:'ijeon_seoju', x:20, y:17, label:'이전 군세', fixed:true },
      { id:'ugeum_seoju', x:26, y:15, label:'우금 군세', fixed:true },
      // 우금이 패퇴한 뒤 성문 앞에서 도겸과 만나는 장면(seoju_wall_standoff_city) 전용
      // 인물 - 평소엔 등장하지 않다가(storyGate가 절대 참이 되지 않음) main.js에서
      // MapView.addNpc로 그 시점에만 성벽 위에 등장시킨다.
      { id:'yubi', x:22, y:12, label:'유비', fixed:true, storyGate:'seojuGateTableau' },
      { id:'dogyeom', x:24, y:12, label:'도겸', fixed:true, storyGate:'seojuGateTableau' },
    ],
  };
})();

// ---- 장면1-B: 조조군이 물러간 뒤(성문 개방, 서주 자유탐방) ----
(function () {
  MAPS.seoju = {
    name:'서주성', width:36, height:25, tiles:buildSeojuGrid(true),
    backgroundKey:'seoju_overview',
    playerStart:{ x:18, y:12 },
    camera:{ viewportW:800, viewportH:480 },
    decor: SEOJU_DECOR,
    areaLabels: SEOJU_AREA_LABELS,
    npcs:[
      { id:'dogyeom', x:18, y:5, label:'도겸', fixed:true },
      // 조표는 하비상 진규의 관아 동료로, 관청 근처에 자리한다.
      { id:'jopyo', x:16, y:5, label:'조표', fixed:true, storyGate:'seojuFreeRoam' },
      // 미축·미방·진규·진등 - 한 자리에 모여 있으면 너무 붐벼 보여서, 성 안
      // 좌우로 넓게 흩어 각자 다른 가옥 앞에 세운다.
      { id:'michuk', x:8, y:9, label:'미축', fixed:true, storyGate:'seojuFreeRoam' },
      { id:'mibang', x:13, y:10, label:'미방', fixed:true, storyGate:'seojuFreeRoam' },
      { id:'jingyu', x:22, y:10, label:'진규', fixed:true, storyGate:'seojuFreeRoam' },
      { id:'jindeung', x:32, y:10, label:'진등', fixed:true, storyGate:'seojuFreeRoam' },
      // 손건은 도겸의 추천을 받아야만(main.js songgeonRecommended) 등장한다.
      { id:'songgeon', x:21, y:10, label:'', discoverable:true, discoveryRange:2, storyGate:'songgeonRecommended',
        discoveryText:'저잣거리 한켠에서 죽간을 든 선비가 지나가는 소문을 기록하고 있다.',
        residence:{ x:27, y:5, label:'손건' } },
      // 진군은 성 안쪽에서 우연히 마주치는 희귀 출현 인재(main.js SEOJU_RARE_RECRUIT_IDS).
      { id:'jingun', x:7, y:6, label:'', discoverable:true, discoveryRange:2, storyGate:'seojuFreeRoam',
        discoveryText:'관아 골목에서 단정한 차림의 선비가 세상 돌아가는 이야기를 나누고 있다.',
        residence:{ x:7, y:5, label:'진군' } },
      // 서성·손관은 성 밖(옛 조조군 진영 자리)에서 만난다.
      { id:'seoseong', x:10, y:18, label:'', discoverable:true, discoveryRange:2, storyGate:'seojuFreeRoam',
        discoveryText:'성 밖 들판에서 덩치 큰 사내가 창을 손질하며 주변을 살피고 있다.',
        residence:{ x:6, y:16, label:'서성' } },
      // 태산군 일당(장패·오돈·손관·윤례) - 도겸이 죽고 유비가 서주목 자리를
      // 이은 뒤에야 형세를 살피러 나타난다는 설정이라 storyGate를 dogyeomDied로
      // 건다. 이름 없는 무리로 있다가 가까이 가면 발견되는 방식(서성과 같은
      // 결)이고, 성 밖에 한데 뭉치지 않도록 서로 멀리 흩어 둔다.
      { id:'jangpae', x:6, y:15, label:'', discoverable:true, discoveryRange:2, storyGate:'dogyeomDied',
        discoveryText:'유비가 도겸을 이어 이곳을 차지했다고 해서 우리가 그의 부하는 아니오. 실력이 있다면 여포와의 연을 정리하고 그쪽으로 갈 수도 있지. 크하하, 거 댁의 주군, 돈은 좀 있으신가?' },
      { id:'odon', x:31, y:21, label:'', discoverable:true, discoveryRange:2, storyGate:'dogyeomDied',
        discoveryText:'장패 형님 밑에 있다고 우리가 여포 사람인 줄 아나 본데, 딱히 그런 것도 아니오. 실력이나 있다면 몰라도.' },
      { id:'songgwan', x:22, y:19, label:'', discoverable:true, discoveryRange:2, storyGate:'dogyeomDied',
        discoveryText:'…댁이 유비의 사람인가. 도겸이 죽고 자리가 어수선하다길래 형세나 살피러 왔소만, 마침 잘 만났군.' },
      { id:'yunrye', x:14, y:23, label:'', discoverable:true, discoveryRange:2, storyGate:'dogyeomDied',
        discoveryText:'장패 형님 소식을 듣고 여기까지 왔소. 아직 마음을 정하진 못했으니, 그럴 만한 실력인지부터 보여주시오.' },
      // 손건 대각선(27,5)과 겹쳐 그 사이로 못 지나가던 문제 - 한 칸 왼쪽으로.
      { id:'sangin', x:25, y:6, label:'상인', fixed:true, storyGate:'seojuFreeRoam' },
    ],
    ambient:[
      ['merchant',25,8,'ash',2],['woman',12,5,'dust',2],['farmer',22,11,'earth',2],
      ['elder',30,5,'earth',1],['porter',5,11,'ash',2],['child',18,9,'dust',2],
      ['guard',18,10,'iron',1],['merchant',28,8,'earth',2],
    ].map(([archetype,x,y,palette,wander]) => ({ archetype,x,y,palette,wander,roadOnly:true })),
  };
})();

// 하비성 외부. 사수에서 갈라진 성내 수로는 서쪽 수문과 돌다리를 지난다.
{
  const {width,height} = MAPS.seoju;
  const tiles = makeGrid(width,height,0);
  rectFill(tiles,0,0,width-1,0,4);
  rectFill(tiles,0,height-1,width-1,height-1,4);
  rectFill(tiles,0,0,0,height-1,4);
  rectFill(tiles,35,0,35,8,4);
  rectFill(tiles,33,10,34,15,4);
  rectFill(tiles,7,0,7,15,4);
  rectFill(tiles,7,15,34,16,4);

  const riverBanks = [
    [0,1],[0,1],[0,2],[0,2],[0,3],[0,4],[0,2],[0,1],[0,1],
    [0,1],[0,1],[0,1],[0,1],[1,3],[2,5],[3,8],[4,11],[6,12],
  ];
  riverBanks.forEach(([left,right],index) => rectFill(tiles,left,7+index,right,7+index,3));
  rectFill(tiles,3,11,6,11,3);
  tiles[10][6] = 3;
  rectFill(tiles,5,11,6,11,1); // 수문 바깥의 남북 통로
  rectFill(tiles,7,10,17,10,3);
  rectFill(tiles,17,11,17,14,3);

  for (const [x1,y1,x2,y2] of [
    [1,1,6,5], [2,6,5,7],
    [10,2,16,5], [23,1,31,4],
    [11,11,15,13], [23,11,27,13],
    [22,8,28,9], [29,8,31,9],
  ]) rectFill(tiles,x1,y1,x2,y2,2);

  rectFill(tiles,8,7,32,8,1);
  rectFill(tiles,19,2,20,height-2,1);
  rectFill(tiles,26,5,28,7,1);
  rectFill(tiles,31,8,32,9,1);
  rectFill(tiles,32,9,width-1,9,1);
  rectFill(tiles,16,12,18,12,1);
  MAPS.habi_river_city = {
    name:'하비성', width, height, tiles, backgroundKey:'habi_city_overview',
    playerStart:{x:27,y:6}, camera:{viewportW:800,viewportH:480},
    npcs:[],
    ambient:[
      ['merchant',23,10], ['woman',11,7], ['farmer',20,21],
      ['elder',31,6], ['porter',17,8], ['guard',22,6],
      ['farmer',9,8], ['woman',14,7], ['porter',29,7], ['elder',19,12],
    ].map(([archetype,x,y])=>({archetype,x,y,wander:1,roadOnly:true})),
    decor:[
      {type:'mapLabel',x:27,y:4.5,label:'하비 관청'},
      {type:'mapLabel',x:28.5,y:6.25,label:'조정의 방',paperNotice:true,storyGate:'habiEdictAnnounced'},
      {type:'mapLabel',x:26,y:9.5,label:'저잣거리'},
      {type:'mapLabel',x:13,y:13.4,residenceId:'jingyu',revealedLabel:'진규·진등의 저택'},
      {type:'mapLabel',x:20,y:15,label:'남문'},
      {type:'mapLabel',x:34,y:7,label:'동문'},
      {type:'mapLabel',x:6,y:10,label:'서쪽 수문'},
      {type:'mapLabel',x:4,y:22,label:'사수'},
    ],
  };
}

// ---------------- 챕터2 (관우) : 소패성 ----------------
// 사용자가 제공한 배경 그림(sopae_map_v1.jpg, 1295x906 ≈ 40x28 비율)에 맞춘 배치.
// 탁현과 같은 40x28 규모. 그림 속 성벽 담장 안에 4채의 건물(서북쪽 민가,
// 중앙 북쪽의 관청, 동북쪽 민가+마구간, 서남쪽 주막)과 중앙 우물, 저잣거리가
// 있고, 성문은 서북쪽 쪽문(작은 문)과 남쪽 정문(대로로 이어짐) 두 곳이다.
// 성 밖은 숲/바위, 남서쪽에 농지, 남동쪽에 연못이 있다.
(function () {
  const w = 40, h = 28;
  const grid = makeGrid(w, h, 0);

  // 지도 바깥 테두리 - 숲/바위(이동 불가). 북쪽 쪽문으로 이어지는 오솔길과
  // 남쪽 대로(다음 장면으로 이어지는 진입로)만 열어둔다.
  rectFill(grid, 0, 0, w - 1, 0, 4);
  rectFill(grid, 0, h - 1, w - 1, h - 1, 4);
  rectFill(grid, 0, 0, 0, h - 1, 4);
  rectFill(grid, w - 1, 0, w - 1, h - 1, 4);
  rectFill(grid, 7, 0, 9, 0, 0);   // 북쪽 오솔길 입구(쪽문으로 이어짐)
  rectFill(grid, 18, h - 1, 21, h - 1, 0); // 남쪽 대로 입구

  // 성곽 담장(사각형) - 서북쪽 쪽문, 남쪽 정문 두 곳만 뚫는다.
  // 동쪽 담장 사용자 확인: x=36이 아니라 x=33이 실제 그림 속 성벽 위치.
  rectFill(grid, 6, 4, 33, 4, 4);   // 북쪽 담장
  rectFill(grid, 6, 17, 33, 17, 4); // 남쪽 담장
  rectFill(grid, 6, 4, 6, 17, 4);   // 서쪽 담장
  rectFill(grid, 33, 4, 33, 17, 4); // 동쪽 담장
  rectFill(grid, 8, 4, 9, 4, 0);    // 서북쪽 쪽문
  rectFill(grid, 18, 17, 21, 17, 0); // 남쪽 정문

  // 성 안 건물 4채 - 사용자가 실제 엑셀 파일로 정확히 짚어준 좌표로 보정.
  rectFill(grid, 10, 5, 15, 9, 2);  // 서북 민가(분홍 꽃나무 옆)
  rectFill(grid, 16, 5, 24, 9, 2);  // 중앙 관청(가장 크다)
  grid[9][24] = 0;                  // 관청 남동쪽 모서리 한 칸은 통로로 열어둠
  rectFill(grid, 25, 5, 29, 8, 2);  // 동북 민가
  rectFill(grid, 7, 12, 12, 15, 2); // 서남 주막(홍등)

  // 중앙 우물+나무, 저잣거리(동남쪽 천막들) - 작은 장애물로만 둔다.
  grid[13][22] = 2; grid[13][23] = 2; // 우물+나무
  rectFill(grid, 25, 13, 31, 14, 2); // 저잣거리 천막
  // 저잣거리 동쪽(성벽에 가까운) 끝 4칸은 사용자 확인상 통행 가능해야 함.
  grid[13][30] = 0; grid[13][31] = 0; grid[14][30] = 0; grid[14][31] = 0;

  // 남서쪽 농지(밭) - 이동은 가능하되 그림 위치만 기억해둔다(decor 라벨용).
  // 남동쪽 연못 - 그림 속 실제 연못 모양(아래로 갈수록 넓어지는 물가)에 맞춰 계단식으로.
  rectFill(grid, 30, 24, 31, 24, 3);
  rectFill(grid, 30, 25, 32, 25, 3);
  rectFill(grid, 30, 26, 33, 26, 3);

  const foreground = (groundY, points) => mapForeground(900, 630, groundY, points);
  MAPS.sopae = {
    name: '소패성',
    width: w, height: h,
    tiles: grid,
    backgroundKey: 'sopae_overview',
    foregroundCrops:[
      foreground(154, [[171,119],[175,102],[181,102],[184,106],[216,106],[220,101],[225,104],[226,116],[231,125],[171,129]]),
      foreground(210, [[209,180],[218,165],[219,149],[227,151],[233,144],[294,144],[298,151],[304,149],[305,164],[316,180],[305,186],[305,208],[216,208],[216,186]]),
      foreground(195, [[370,158],[383,143],[383,124],[400,123],[406,112],[412,114],[412,120],[473,120],[479,112],[485,124],[503,125],[503,144],[513,159],[502,165],[501,193],[381,193],[381,164]]),
      foreground(213, [[535,175],[541,157],[540,139],[549,143],[554,138],[648,138],[654,145],[662,141],[661,158],[670,175],[656,182],[653,211],[546,211],[546,182]]),
      foreground(328, [[181,286],[193,272],[192,254],[202,256],[207,249],[215,254],[277,254],[282,248],[291,255],[301,255],[299,274],[312,288],[302,296],[300,325],[192,325],[192,298]]),
      // 우물 옆 나무는 잎과 줄기 윤곽만. 우물 앞길과 나무 그림자는 남긴다.
      foreground(310, [[484,286],[484,277],[491,273],[488,265],[494,259],[493,254],[502,250],[505,242],[515,243],[522,246],[531,245],[536,251],[544,251],[547,258],[554,262],[550,269],[556,275],[547,281],[544,288],[533,286],[527,294],[526,308],[518,309],[516,296],[511,288],[502,291],[494,287]]),
      foreground(338, [[568,312],[575,303],[576,289],[583,289],[588,293],[606,293],[614,289],[624,292],[641,291],[648,287],[653,293],[670,293],[676,289],[681,294],[681,313],[687,327],[682,336],[574,336]]),
      foreground(419, [[407,375],[413,363],[414,351],[419,345],[425,348],[429,353],[469,351],[476,346],[481,350],[484,365],[492,378],[486,385],[413,385]]),
    ],
    sceneGates: {
      south: { x:19.16, y:17.23, w:1.68, h:1.36, tiles:[18, 21, 17] },
      north: { x:8.42, y:5.82, w:.92, h:.83, tiles:[8, 9, 4] },
    },
    siegeShelter: {
      bounds: { left:6, right:33, top:4, bottom:17 },
      spots: [
        [14,10], [15,11], [16,12], [18,12], [20,12], [21,10],
        [24,10], [25,11], [26,11], [27,11], [28,11], [29,11],
        [14,14], [15,15], [24,15], [25,15], [26,16], [29,16],
      ],
    },
    playerStart: { x:19, y:16 },
    camera: { viewportW:800, viewportH:480 },
    decor: [
      { type:'mapLabel', x:20.0, y:4.6, label:'소패 관청' },
      { type:'mapLabel', x:10.5, y:15.8, label:'주막' },
      { type:'mapLabel', x:27.5, y:8.6, label:'민가' },
      { type:'mapLabel', x:28.0, y:13.6, label:'저잣거리' },
      { type:'mapLabel', x:6.0, y:21.0, label:'농지' },
      { type:'mapLabel', x:19.5, y:17.6, label:'소패 남문' },
    ],
    npcs: [
      { id:'yubi', x:19, y:10, label:'유비', fixed:true },
      { id:'jangbi', x:17, y:10, label:'장비', fixed:true },
      // 미축 - 본래 부유한 상인 출신이라는 설정에 맞춰 관청 앞이 아니라
      // 저잣거리 쪽에 자리한다.
      { id:'michuk', x:28, y:15, label:'미축', fixed:true },
      // 상인 - 저잣거리 천막 북쪽 개활지에 좌판을 벌였다.
      { id:'sangin', x:30, y:12, label:'상인', fixed:true },
      { id:'wanghae', x:13, y:16, label:'', fixed:true, discoverable:true, discoveryRange:2, storyGate:'jangryoSopaeScholars',
        discoveryText:'주막 근처에 복양에서 온 선비가 머물고 있다.' },
      { id:'heosa', x:28, y:11, label:'', fixed:true, discoverable:true, discoveryRange:2, storyGate:'jangryoSopaeScholars',
        discoveryText:'저잣거리 북쪽에서 한 선비가 연주에서 건너온 사람들과 이야기를 나누고 있다.' },
      // 창희 - 태산군 일당의 일원. 탐색 없이 처음부터 노출되어 있고,
      // 다른 넷(장패·오돈·손관·윤례)과 마찬가지로 성 밖 숲 쪽에서 시비조로
      // 말을 건다.
      { id:'changhui', x:3, y:6, label:'창희', fixed:true,
        discoveryText:'장패 그 왈패녀석과 아는 사이오? 이 지역에서는 나랑 다시 이야기해야 할 거요.' },
      // 간옹 - 챕터1에서 못 만났다면(랜덤 등장 확률을 못 뚫었다면) 여기서는
      // 반드시 발견되도록 main.js goSopaeCamp에서 GameState.npcVisible을
      // 강제로 true로 덮어쓴다. 재회 대사 후 곧바로(친밀도 없이) 등용된다.
      { id:'ganong', x:16, y:11, label:'', discoverable:true, discoveryRange:2,
        discoveryText:'유비 일행의 막사 근처에서 낯익은 얼굴이 서성이고 있다.' },
      // 손건 - 등용 전이라면 탐색 없이 처음부터 노출되고, 등용되면 유비 옆
      // 자리(residence)로 옮겨간다.
      { id:'songgeon', x:23, y:10, label:'손건', fixed:true, residence:{ x:20, y:11, label:'손건' } },
      // 진군 - 서주에서처럼 성 안쪽에서 우연히 마주치는 희귀 출현 인재.
      { id:'jingun', x:13, y:16, label:'', discoverable:true, discoveryRange:2,
        discoveryText:'저잣거리 한켠에서 단정한 차림의 선비가 세상 돌아가는 이야기를 나누고 있다.',
        residence:{ x:14, y:16, label:'진군' } },
      // 서성 - 여전히 낮은 확률로만 등장(ROSTER.seoseong.chance).
      { id:'seoseong', x:24, y:20, label:'', discoverable:true, discoveryRange:2,
        discoveryText:'격랑의 난세라 고향을 떠날 생각이오.',
        residence:{ x:26, y:20, label:'서성' } },
      // 태산군 일당(장패·오돈·손관·윤례) - 서주에서 등용하지 못했다면 여기서
      // 다시 마주친다. 남쪽 대로는 원술군 침공 컷신(main.js
      // startSopaeWonsulInvasion) 전용 공간이라 겹치지 않도록, 성 좌우
      // 여백의 숲 쪽에 한데 뭉치지 않게 흩어 배치한다.
      { id:'jangpae', x:37, y:8, label:'', discoverable:true, discoveryRange:2,
        discoveryText:'유비가 서주목이었다고 해서 우리가 그의 부하는 아니오. 실력이 있다면 여포와의 연을 정리하고 그쪽으로 갈 수도 있지.' },
      { id:'odon', x:3, y:13, label:'', discoverable:true, discoveryRange:2,
        discoveryText:'장패 형님 뜻이 그렇다면야 - 우리도 딱히 여포에 매인 몸은 아니오.' },
      { id:'songgwan', x:37, y:18, label:'', discoverable:true, discoveryRange:2,
        discoveryText:'…댁들도 여기까지 흘러왔군. 아직은 어느 쪽에도 마음을 정하지 못했소.' },
      { id:'yunrye', x:3, y:20, label:'', discoverable:true, discoveryRange:2,
        discoveryText:'장패 형님을 따라 여기까지 왔소만, 실력이 있어야 따를 마음도 생기지 않겠소.' },
      // 제갈근 - main.js triggerJegalgeunEscort가 발견 즉시 대화/호위 장면을
      // 전부 진행하므로, 여기서는 discoveryText를 별도로 두지 않는다.
      { id:'jegalgeun', x:19, y:19, label:'', discoverable:true, discoveryRange:2 },
      // 여대(관청 근처, 낮은 확률), 보즐(농지, 낮은 확률), 진교(주막, 낮은 확률).
      { id:'yeodae', x:12, y:11, label:'', discoverable:true, discoveryRange:2,
        discoveryText:'관청엔 무슨 볼일로 오셨소? 아 이야기는 익히 들어왔습니다.' },
      { id:'bojeul', x:5, y:21, label:'', discoverable:true, discoveryRange:2,
        discoveryText:'내 비록 지금은 가난한 농사꾼이나, 배움을 게을리 하지 않으며 군자의 삶을 살고자 하오.' },
      { id:'jingyo', x:10, y:16, label:'', discoverable:true, discoveryRange:2,
        discoveryText:'유비라는 자가 백성을 아낀다는 소문은 들었습니다.' },
      // 원술군 5개 부대 + 여포군 2개 부대 - 등용 미션(0/3) 완료 시 벌어지는
      // 원문사극 컷신 전용(main.js startSopaeWonsulInvasion). storyGate를
      // 절대 참이 되지 않는 이름으로 걸어 평소엔 숨겨두고, MapView.addNpc로
      // 그 시점에만 등장시킨다.
      // 사용자 확인: main.js SOPAE_WONSUL_ARMIES의 시작 좌표(1칸 간격 W자
      // 대형)와 반드시 일치해야 한다 - addNpc가 여기 x/y로 처음 등장시키고,
      // 그 다음 walkNpcPath가 SOPAE_WONSUL_ARMIES 기준 경로로 이동시킨다.
      { id:'gyoyu', x:17, y:24, label:'교유 군세', fixed:true, storyGate:'sopaeWonsulInvasion' },
      { id:'jinran', x:18, y:26, label:'진란 군세', fixed:true, storyGate:'sopaeWonsulInvasion' },
      { id:'giryeong', x:19, y:24, label:'기령 군세', fixed:true, storyGate:'sopaeWonsulInvasion' },
      { id:'noebak', x:20, y:26, label:'뇌박 군세', fixed:true, storyGate:'sopaeWonsulInvasion' },
      { id:'janghun', x:21, y:24, label:'장훈 군세', fixed:true, storyGate:'sopaeWonsulInvasion' },
      { id:'yeopo', x:18, y:25, label:'여포 군세', sceneArmy:true, fixed:true, storyGate:'sopaeWonsulInvasion' },
      { id:'jangryo', x:22, y:25, label:'장료 군세', sceneArmy:true, fixed:true, storyGate:'sopaeWonsulInvasion' },
    ],
    // 소패 지도는 길(타일값 1)을 따로 구분해두지 않고 전부 0(흙바닥)으로만
    // 되어있어, roadOnly:true를 주면 이동 가능한 타일이 하나도 없어 제자리에
    // 얼어붙는다 - false로 둬서 이동 가능한 타일이면 어디든 돌아다니게 한다.
    ambient:[
      ['merchant',23,11,'ash',2],['woman',14,12,'dust',2],['farmer',10,20,'earth',2],
      ['elder',32,15,'earth',1],['porter',26,16,'ash',2],['child',18,13,'dust',2],
      ['guard',28,16,'iron',1],['merchant',20,20,'earth',2],
    ].map(([archetype,x,y,palette,wander]) => ({ archetype,x,y,palette,wander,roadOnly:false })),
  };
})();

// ---------------- 반동탁연합 진영 ----------------
(function () {
  const w = 24, h = 16;
  const grid = makeGrid(w, h, 0);

  // 외곽 숲/바위. 남쪽 정문(관문)만 열어둔다.
  rectFill(grid, 0, 0, w - 1, 0, 4);
  rectFill(grid, 0, h - 1, w - 1, h - 1, 4);
  rectFill(grid, 0, 0, 0, h - 1, 4);
  rectFill(grid, w - 1, 0, w - 1, h - 1, 4);
  rectFill(grid, 11, h - 1, 13, h - 1, 0); // 남문 통로

  // 배경 그림의 5개 막사 자리만 막고, 나머지 지면은 전부 트여있게 두어
  // 어디로 가든 걸리지 않는 동선을 확보한다. 남쪽의 두 막사(손견/유비)는
  // 지도 남쪽 외곽과 가까워 한 칸만 얕게 잡아 문 앞에 설 자리를 남긴다.
  rectFill(grid, 10, 0, 14, 3, 2);  // 원소 맹주 막사 (12시)
  rectFill(grid, 1, 3, 6, 7, 2);    // 조조 막사 (10시)
  rectFill(grid, 17, 3, 22, 7, 2);  // 공손찬 막사 (2시)
  rectFill(grid, 1, 10, 6, 13, 2);  // 손견 막사 (7시)
  rectFill(grid, 17, 10, 22, 13, 2); // 유비 막사 (5시)

  MAPS.camp = {
    name: '반동탁연합 진영',
    width: w, height: h,
    tiles: grid,
    backgroundKey: 'camp_overview',
    playerStart: { x:12, y:14 },
    camera: { viewportW:800, viewportH:480 },
    decor: [
      { type:'mapLabel', x:12.0, y:1.5, label:'원소 맹주 막사' },
      { type:'mapLabel', x:3.5, y:5.0, label:'조조 막사' },
      { type:'mapLabel', x:19.5, y:5.0, label:'공손찬 막사' },
      { type:'mapLabel', x:3.5, y:12.0, label:'손견 막사' },
      { type:'mapLabel', x:19.5, y:12.0, label:'유비 막사' },
    ],
    // 다섯 명 모두 각자 막사의 문 앞, 대로로 이어지는 길목에 세운다.
    npcs: [
      { id:'wonso', x:12, y:4, label:'원소', fixed:true },
      { id:'jojo', x:7, y:6, label:'조조', fixed:true },
      { id:'gongsonchan', x:16, y:7, label:'공손찬', fixed:true },
      { id:'songyeon', x:7, y:12, label:'손견', fixed:true },
      { id:'yubi', x:16, y:13, label:'유비', fixed:true },
    ],
  };
})();

// ---------------- 챕터2 (관우) : 하비성 관청 [장면2] ----------------
// 실사용 하비 관청 실내 그림을 반영한다 - 가운데 대청(유비 집무실, 유비·장비와
// 함께 미축도 이 방에 있다)을 두 개의 굵은 기둥이 좌우 방(진규·진등의 방 /
// 미방·조표의 방)과 나누는 구조라, 기둥은 막고 그 사이 복도(y=11~12, 최소
// 2칸)로만 세 공간이 이어지게 했다. 남쪽 대문은 문 위 상인방(y=13)만 막고
// 문짝 사이(x=11~17)는 그대로 열어 마당(y=14~19)과 연결한다.
(function () {
  const w = 30, h = 20;
  const grid = makeGrid(w, h, 0);
  rectFill(grid, 0, 0, w - 1, 0, 4);
  rectFill(grid, 0, h - 1, w - 1, h - 1, 4);
  rectFill(grid, 0, 0, 0, h - 1, 4);
  rectFill(grid, w - 1, 0, w - 1, h - 1, 4);
  rectFill(grid, 9, 0, 9, 10, 2);   // 좌측 기둥 (진규·진등의 방 | 유비 집무실)
  rectFill(grid, 20, 0, 20, 10, 2); // 우측 기둥 (유비 집무실 | 미축·미방의 방)
  rectFill(grid, 1, 13, w - 2, 13, 4); // 대문 위 상인방
  rectFill(grid, 11, 13, 17, 13, 0);  // 대문 통로
  rectFill(grid, 10, 14, 10, h - 1, 2); // 대문 좌측 기둥
  rectFill(grid, 18, 14, 18, h - 1, 2); // 대문 우측 기둥

  MAPS.habi = {
    name: '하비성 관청',
    width: w, height: h,
    tiles: grid,
    backgroundKey: 'habi_gwannae_overview',
    playerStart: { x:14, y:17 },
    camera: { viewportW:800, viewportH:480 },
    decor: [
      { type:'mapLabel', x:14.5, y:0.5, label:'유비 집무실' },
      { type:'mapLabel', x:4.5, y:0.5, label:'진규·진등의 방' },
      { type:'mapLabel', x:24.5, y:0.5, label:'미방·조표의 방' },
    ],
    npcs: [
      { id:'yubi', x:15, y:7, label:'유비', fixed:true },
      { id:'jangbi', x:13, y:7, label:'장비', fixed:true },
      { id:'michuk', x:17, y:7, label:'미축', fixed:true },
      { id:'jingyu', x:6, y:7, label:'진규', fixed:true },
      { id:'jindeung', x:4, y:7, label:'진등', fixed:true },
      { id:'mibang', x:26, y:5, label:'미방', fixed:true },
      { id:'jopyo', x:24, y:5, label:'조표', fixed:true },
    ],
  };
})();

// ---------------- 호로관 전선 (사수관 이후 잔당 소탕 + 여포) ----------------
(function () {
  const w = 40, h = 28;
  const grid = makeGrid(w, h, 0);

  // 우측은 그대로 절벽지대라 전부 이동불가. 좌측도 절벽이지만 장식용 오솔길이
  // 하나 있어 그 한 칸 폭만 남기고 나머지는 막는다 (실제 진행로로는 쓰지 않음).
  rectFill(grid, 32, 0, w - 1, h - 1, 4);
  rectFill(grid, 0, 0, 6, h - 1, 4);
  const leftTrail = [
    [1,27],[2,25],[3,23],[2,21],[3,19],[4,17],[3,15],
    [2,13],[3,11],[2,9],[3,7],[2,5],[3,3],[2,1],
  ];
  for (let i = 0; i < leftTrail.length - 1; i++) {
    const [x0,y0] = leftTrail[i], [x1,y1] = leftTrail[i + 1];
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let s = 0; s <= steps; s++) {
      grid[Math.round(y0 + (y1 - y0) * s / steps)][Math.round(x0 + (x1 - x0) * s / steps)] = 0;
    }
  }

  // 상단 호로관 성벽/관문. 실제 통과 지점이 아니라 배경 그대로 막힌 벽으로 둔다.
  rectFill(grid, 7, 0, 31, 4, 2);

  // 하단 출정로 목책 두 무더기. 사이와 바깥쪽 동선은 그대로 열어둔다.
  rectFill(grid, 13, 24, 16, 26, 4);
  rectFill(grid, 24, 24, 27, 26, 4);

  MAPS.warmap = {
    name: '호로관 전선',
    width: w, height: h,
    tiles: grid,
    backgroundKey: 'warmap_overview',
    apMovement: true, // 이동시 행동력을 소모하는 전쟁맵 (일반타일 1, 험지 2배)
    playerStart: { x:20, y:26 },
    camera: { viewportW:800, viewportH:480 },
    decor: [
      { type:'mapLabel', x:20, y:2.0, label:'호로관' },
      { type:'mapLabel', x:20, y:25.5, label:'출정로' },
    ],
    npcs: [
      { id:'jojo', x:17, y:25, label:'조조 군세', sceneArmy:true, fixed:true },
      { id:'wonso', x:23, y:25, label:'원소 군세', sceneArmy:true, fixed:true },
      { id:'hojin', x:20, y:20, label:'호진 군세', fixed:true },
      { id:'jangje', x:20, y:15, label:'장제 군세', fixed:true },
      { id:'beonjo', x:20, y:11, label:'번조 군세', fixed:true },
      { id:'yeopo', x:20, y:7, label:'여포 군세', fixed:true },
    ],
  };
})();

// ---------------- 챕터2 (관우) : 회남 벌판 [장면3, 원술 정벌] ----------------
// 실사용 수춘성 그림(원술의 근거지)을 배경으로 쓴다. 성문은 열어둬서 이동은
// 자유롭다 - 대신 성문 앞에 나와 있는 선봉(뇌박·진란, 관우군이 상대)을 둘 다
// 무너뜨리면 원술이 남은 병력을 이끌고 성 안으로 물러난다(main.js
// checkWonsulRetreat, MapView.removeNpc('wonsul')). 갈림길 위/아래에는
// 기령(관우군이 상대)과 교유(유비군이 상대)가 있다 - 누가 누구와 실제로
// 맞닥뜨렸는지는 정적인 플래그가 아니라 main.js의 activeCommanderId가
// 그때그때 판정한다.
// 유비군은 하비 관청에서 이미 편성을 마치고 함께 출정했으므로, 입장 시점에
// 관우(플레이어) 바로 옆에 유비 마커를 고정 배치해 같이 도착한 것을 보여준다.
// 이 지도는 관우군/유비군/적 군세 각각의 속도로 정한 순서대로 한 번에 하나씩만
// 움직이는 이니셔티브 전투를 시험 적용한 곳이라(main.js의 hoenam* 함수들 참고),
// 유비군 차례가 되면 WASD 조작 대상이 잠시 유비로 바뀐다 - 더는 교유만 자동으로
// 쫓아가지 않고, 어느 적이든 직접 다가가 붙일 수 있다.
(function () {
  const w = 36, h = 25;
  const grid = makeGrid(w, h, 0);
  rectFill(grid, 19, 2, 35, 3, 4);   // 북쪽 성벽
  rectFill(grid, 19, 19, 35, 20, 4); // 남쪽 성벽
  rectFill(grid, 19, 2, 20, 20, 4);  // 서쪽 성벽
  rectFill(grid, 19, 10, 20, 13, 0); // 서문 통로 - 열어둔다
  rectFill(grid, 34, 2, 35, 20, 4);  // 동쪽 성벽
  rectFill(grid, 22, 4, 25, 6, 2); rectFill(grid, 27, 4, 29, 6, 2); rectFill(grid, 31, 4, 33, 6, 2); // 상단 막사 3채
  rectFill(grid, 26, 7, 31, 13, 2);  // 중앙 관청
  rectFill(grid, 21, 15, 24, 17, 2); // 하단좌 건물
  rectFill(grid, 29, 13, 31, 15, 2); // 하단우 소건물
  rectFill(grid, 30, 15, 34, 18, 2); // 하단우 대건물

  MAPS.hoenam = {
    name: '회남 벌판',
    width: w, height: h,
    tiles: grid,
    backgroundKey: 'suchun_overview',
    apMovement: true,
    playerStart: { x:2, y:12 },
    camera: { viewportW:800, viewportH:480 },
    decor: [
      { type:'mapLabel', x:2, y:10.5, label:'출정로' },
      { type:'mapLabel', x:28.5, y:6.5, label:'수춘 관청' },
      { type:'mapLabel', x:19.5, y:9.5, label:'수춘 서문' },
    ],
    npcs: [
      { id:'giryeong', x:9, y:7, label:'기령 군세', fixed:true },
      { id:'yanghong', x:11, y:7, label:'양홍', fixed:true },
      { id:'gyoyu', x:9, y:18, label:'교유 군세', fixed:true },
      { id:'wonsul', x:17, y:12, label:'원술 군세', sceneArmy:true, fixed:true },
      { id:'noebak', x:12, y:10, label:'뇌박 군세', fixed:true },
      { id:'jinran', x:12, y:14, label:'진란 군세', fixed:true },
      // 유비군은 자기 차례에 플레이어가 직접 조종한다(main.js hoenamActivateUnit +
      // MapView.setControlledUnit 참고) - 더는 교유만 자동으로 쫓아가지 않는다.
      { id:'yubi', x:3, y:14, label:'유비 군세', fixed:true },
    ],
  };
})();

// ---------------- 챕터2 (관우) : 광릉 도주 [장면4] ----------------
// 연의 12회 - 원술이 사자를 보내 여포에게 곡식·군마·금은·비단을 약속하며
// 유비를 앞뒤로 협공하자 청하고, 여포가 이를 받아들여 고순을 보내 유비의
// 후방을 치게 하는 장면. 회남 벌판(수춘성)과 똑같은 크기(36x25)다.
// 배경 그림(hoesu_map_v1.jpg)은 세 갈래로 갈라지는 Y자 오솔길이다 - 가운데
// 갈림길(약 x17,y13)에서 위쪽 가지는 지도 상단으로, 오른쪽 가지는 우상단
// 관문(광릉으로 가는 출구)으로, 왼쪽아래 가지는 좌하단으로 뻗는다. 길 바깥은
// 전부 숲/바위(이동 불가, 타일4)로 막고, fillCorridor로 그 세 가지를 따라
// 그림 속 풀밭 폭에 맞춰 넉넉하게(최대한 넓게) 뚫었다.
// 관우군/유비군은 수춘성에서 이미 편성된 GameState.army/allyArmy를 그대로
// 이어받아 이 지도(회수평야)에 옮겨온다(main.js goGwangneungRetreat) - 그림의
// 실제 지형에 맞춰, 두 갈래(위/왼쪽아래)에서 협공해오는 적 사이의 갈림길
// 한복판(관우/유비 시작 위치)에서 오른쪽 관문(광릉)으로 빠져나가야 하는
// 구도다. 위쪽 가지 끝에 여포군 고순(1만), 왼쪽아래 가지 끝에 원술군 잔여
// 4개 부대(기령 5천 · 장훈·악취·진기 각 3천)를 배치한다 - 앞선 수춘성
// 전투에서 패주/포획됐던 흔적은 이 장면 진입 시 전부 리젠된다.
// 아직 추격/도착 판정(승패) 로직은 붙이지 않은 상태다 - 다음 단계에서
// 이니셔티브 전투 엔진에 "적을 피해 목적지에 도달" 승리조건을 얹을 예정.
(function () {
  const w = 36, h = 25;
  const grid = makeGrid(w, h, 4); // 기본은 전부 숲/바위(이동 불가)

  // 갈림길 중심과 세 갈래 끝점(그림 속 오솔길 위치에 맞춘 좌표).
  const junction = { x:17, y:13 };
  const topEnd = { x:14, y:1 };     // 위쪽 가지 - 고순이 내려오는 방향
  const gateEnd = { x:33, y:3 };    // 오른쪽 가지 - 우상단 관문(광릉行 출구)
  const swEnd = { x:4, y:23 };      // 왼쪽아래 가지 - 원술군이 올라오는 방향

  // 갈림길 한복판을 넉넉히 뚫고, 세 가지를 각각 이어 붙인다 - 끝으로 갈수록
  // 살짝 좁아지지만 "최대한 넓게" 요청대로 시작폭 9~10, 끝폭도 6 이상으로
  // 그림의 풀밭 폭을 넉넉히 덮는다.
  fillCorridor(grid, junction.x, junction.y, junction.x, junction.y, 10, 10, 0);
  fillCorridor(grid, junction.x, junction.y, topEnd.x, topEnd.y, 9, 6, 0);
  fillCorridor(grid, junction.x, junction.y, gateEnd.x, gateEnd.y, 9, 6, 0);
  fillCorridor(grid, junction.x, junction.y, swEnd.x, swEnd.y, 9, 7, 0);

  MAPS.hoesu = {
    name: '회수평야',
    width: w, height: h,
    tiles: grid,
    backgroundKey: 'hoesu_overview',
    apMovement: true,
    // 갈림길 한복판에서 시작하면 원술군이 화면 밖이라 쫓기는 긴장감이 없다 -
    // 갈림길과 기령 군세(왼쪽아래 가지 끝) 중간쯤까지 이미 내려온 지점에서
    // 시작해, 화면에 추격해오는 원술군이 바로 보이게 한다.
    playerStart: { x:11, y:17 },
    camera: { viewportW:800, viewportH:480 },
    decor: [
      { type:'mapLabel', x:14, y:2, label:'여포군 고순' },
      { type:'mapLabel', x:5, y:22, label:'원술군 잔여 부대' },
      { type:'mapLabel', x:32, y:4, label:'광릉行 관문' },
    ],
    npcs: [
      { id:'gosun', x:14, y:3, label:'고순 군세', fixed:true },
      { id:'giryeong', x:5, y:20, label:'기령 군세', fixed:true },
      { id:'janghun', x:6, y:22, label:'장훈 군세', fixed:true },
      { id:'akchwi', x:4, y:21, label:'악취 군세', fixed:true },
      { id:'jingi', x:7, y:20, label:'진기 군세', fixed:true },
      { id:'yubi', x:12, y:17, label:'유비 군세', fixed:true },
    ],
  };
})();

// ---------------- 장안 도성 · 장료 편 ----------------
const CHANGAN_GUARD_TROOPS = { changan_market_guard:800, changan_east_guard:450 };
(function () {
  // 좁은 골목도 그림 속 포장 구간 안에서 두 사람이 비켜 갈 수 있도록
  // 이 도성은 원본 15픽셀마다 한 칸을 둔다.
  const w = 100, h = 70;
  const grid = makeGrid(w, h, 2);
  rectFill(grid, 1, 20, 91, 21, 1); // 궁성 앞 골목
  rectFill(grid, 1, 34, 91, 39, 1); // 장터 대로
  for (const x of [14, 33, 59, 79]) rectFill(grid, x, 20, x + 1, 35, 1);
  // 장터 대로에서 궁성 북쪽과 남쪽 주택가까지 포장된 골목을 잇는다.
  rectFill(grid, 32, 5, 33, 20, 1);
  rectFill(grid, 47, 8, 48, 20, 1);
  rectFill(grid, 68, 2, 69, 20, 1);

  rectFill(grid, 2, 39, 3, 54, 1);
  rectFill(grid, 14, 39, 15, 54, 1);
  rectFill(grid, 28, 39, 29, 54, 1);
  rectFill(grid, 60, 39, 61, 54, 1);
  rectFill(grid, 2, 53, 90, 54, 1); // 남쪽 주택가 첫 골목

  for (const x of [3, 18, 28, 52, 71]) rectFill(grid, x, 54, x + 1, 66, 1);
  rectFill(grid, 3, 65, 90, 66, 1); // 남쪽 주택가 안쪽 골목
  rectFill(grid, 91, 35, 98, 37, 1); // 동문

  MAPS.changan = {
    name:'장안 · 도성', width:w, height:h, tiles:grid, tileSize:22,
    backgroundKey:'changan_overview', aiPathfinding:'shortest',
    playerStart:{ x:11, y:20 },
    camera:{ viewportW:1280, viewportH:720 },
    exit:{ x:97, top:35, bottom:37 },
    sceneGates:{ east:{ tiles:[92, 95, 35, 37], drawDoor:false } },
    foregroundCrops:[{ x:.922, y:.451, w:.038, h:.119, depthY:.563,
      outline:[[.9220,.4629],[.9391,.4510],[.9414,.4510],[.9513,.4700],[.9600,.4772],[.9577,.4903],[.9570,.5450],[.9600,.5581],[.9573,.5664],[.9421,.5557],[.9235,.5700],[.9220,.5629],[.9247,.5498],[.9250,.4748]] }],
    decor:[
      { type:'mapLabel', x:14, y:19.5, label:'궁성' },
      { type:'mapLabel', x:81, y:19.5, label:'병영' },
      { type:'mapLabel', x:46, y:33.4, label:'장안 시장' },
      { type:'mapLabel', x:23, y:31, label:'여포 저택' },
      { type:'mapLabel', x:19, y:49, label:'동탁 저택' },
      { type:'mapLabel', x:46, y:48.5, label:'주막' },
      { type:'mapLabel', x:77, y:49, label:'군량 창고' },
      { type:'mapLabel', x:91, y:33.3, label:'동문', gateId:'east', closedLabel:'동문 · 통제 중' },
    ],
    npcs:[
      { id:'wisok', x:46, y:36, label:'', fixed:true, discoverable:true, discoveryRange:1, chance:1,
        discoveryText:'장터 대로에서 여포군 장수 위속이 걸음을 멈추고 장료를 바라본다.' },
      { id:'sangin', x:52, y:34, label:'상인', fixed:true },
      { id:'changan_merchant', x:43, y:34, label:'낙양에서 온 상인', fixed:true },
      { id:'changan_refugee', x:24, y:54, label:'피란민', fixed:true },
      { id:'changan_soldier', x:74, y:20, label:'여포군 병사', fixed:true },
      { id:'isuk', x:77, y:20, label:'이숙', fixed:true, storyGate:'changanReportReady' },
      { id:'gosun', x:80, y:20, label:'고순', fixed:true, personOnly:true, storyGate:'changanOrdersReady' },
      { id:'seongryeom', x:83, y:20, label:'', discoverable:true, discoveryRange:1, chance:.85,
        discoveryText:'병영 쪽에 낯익은 깃발을 든 장수가 보인다.' },
      { id:'changan_market_guard', x:63, y:54, label:`남쪽 수비대 · ${CHANGAN_GUARD_TROOPS.changan_market_guard}명`, fixed:true, storyGate:'changanGuardReady' },
      { id:'changan_east_guard', x:60, y:30, label:`동쪽 수비대 · ${CHANGAN_GUARD_TROOPS.changan_east_guard}명`, fixed:true, storyGate:'changanGuardReady' },
      { id:'jangje', x:60, y:28, label:'장제 군세', fixed:true, storyGate:'changanSkirmishReady' },
      { id:'beonjo', x:61, y:43, label:'번조 군세', fixed:true, storyGate:'changanSkirmishReady' },
      { id:'igak', x:12, y:36, label:'이각 주력군', fixed:true, storyGate:'changanSkirmishReady' },
      { id:'gwaksa', x:90, y:36, label:'곽사 군세', fixed:true, storyGate:'changanSkirmishReady' },
      { id:'janggi', x:42, y:20, label:'', discoverable:true, discoveryRange:1, chance:.55,
        discoveryText:'관청 옆에서 피란민의 이름을 적는 젊은 문관이 보인다.' },
      { id:'dugi', x:36, y:35, label:'', discoverable:true, discoveryRange:1, chance:.35,
        discoveryText:'좌판 뒤에서 한 문관이 길 잃은 사람들을 돕고 있다.' },
      { id:'wangneung', x:29, y:46, label:'', discoverable:true, discoveryRange:1, chance:.20,
        discoveryText:'골목 안쪽에서 한 젊은 무장이 누군가를 기다리고 있다.' },
    ],
    ambient:[
      ['merchant',22,21,'earth'], ['woman',30,21,'dust'], ['porter',50,21,'ash'],
      ['guard',72,21,'iron'], ['merchant',40,36,'earth'], ['child',38,38,'ash'],
      ['porter',56,36,'dust'], ['elder',24,36,'ash'], ['woman',54,38,'dust'],
      ['elder',32,12,'earth'], ['porter',48,14,'ash'], ['woman',69,10,'dust'],
      ['child',15,46,'dust'], ['farmer',12,54,'earth'], ['woman',35,53,'ash'],
      ['porter',48,54,'earth'], ['merchant',78,53,'earth'], ['elder',19,60,'ash'],
      ['woman',42,65,'dust'], ['child',53,60,'earth'], ['farmer',82,66,'ash'],
    ].map(([archetype,x,y,palette]) => ({ archetype,x,y,palette,wander:3,roadOnly:true })),
  };
})();

// ---------------- 하내 · 장료 편 ----------------
(function () {
  const w = 36, h = 25;
  const grid = makeGrid(w, h, 2);
  rectFill(grid, 17, 8, 18, 24, 1); // 남문에서 관청까지
  rectFill(grid, 9, 5, 19, 7, 1); // 관청 앞마당
  rectFill(grid, 16, 7, 18, 8, 1);
  rectFill(grid, 5, 8, 31, 8, 1);
  rectFill(grid, 5, 12, 31, 13, 1); // 주택가와 장터 사이
  rectFill(grid, 5, 8, 6, 16, 1);
  rectFill(grid, 30, 8, 31, 16, 1);
  rectFill(grid, 21, 2, 22, 8, 1); // 병영 서쪽 골목
  rectFill(grid, 26, 7, 27, 8, 1); // 병영 입구
  rectFill(grid, 5, 17, 31, 17, 1);
  rectFill(grid, 5, 16, 6, 17, 1);
  rectFill(grid, 30, 16, 31, 17, 1);
  rectFill(grid, 13, 21, 22, 24, 1); // 성 밖 접근로

  MAPS.hanae = {
    name:'하내성', width:w, height:h, tiles:grid, backgroundKey:'hanae_overview',
    playerStart:{ x:17, y:22 }, camera:{ viewportW:800, viewportH:480 },
    foregroundCrops:[{ x:.452, y:.647, w:.105, h:.081, depthY:.71,
      outline:[[.4541,.6608],[.4667,.6689],[.4741,.6592],[.4741,.6486],[.5234,.6486],[.5276,.6608],[.5413,.6664],[.5507,.6575],[.5528,.6689],[.5570,.7029],[.5486,.7126],[.4646,.7134],[.4520,.7069],[.4541,.6899]] }],
    decor:[
      { type:'mapLabel', x:15, y:4, label:'관청' },
      { type:'mapLabel', x:27, y:5, label:'병영' },
      { type:'mapLabel', x:25, y:11, label:'장터' },
      { type:'mapLabel', x:19, y:18, label:'남문' },
    ],
    npcs:[
      { id:'sangin', x:25, y:12, label:'상인', fixed:true },
      { id:'jangyang', x:15, y:5, label:'장양', fixed:true },
      { id:'yangchu_hanae', x:12, y:6, label:'양추', fixed:true },
      { id:'sugo', x:18, y:6, label:'수고', fixed:true },
      { id:'yeopo', x:15, y:7, label:'여포', fixed:true, personOnly:true },
      { id:'hakmaeng', x:26, y:7, label:'', fixed:true, discoverable:true, storyGate:'hanaeRecruitOpen',
        discoveryText:'병영 앞에서 군사들의 훈련을 지켜보는 장수가 있다.' },
      { id:'joseong', x:6, y:15, label:'', fixed:true, discoverable:true, storyGate:'hanaeRecruitOpen',
        discoveryText:'왼쪽 주택가 골목에서 활을 손질하는 장수가 보인다.' },
      { id:'wiwol', x:28, y:17, label:'', fixed:true, discoverable:true, storyGate:'hanaeRecruitOpen',
        discoveryText:'남문 안쪽에서 상산 전투 때 본 기병 장수가 기다리고 있다.' },
      { id:'seohwang', x:21, y:8, label:'서황(?)', randomSpawn:true },
      { id:'dongso', x:24, y:12, label:'', fixed:true, discoverable:true, storyGate:'hanaeRecruitOpen', chance:.5,
        discoveryText:'장터 뒷길에서 장안 소식을 조용히 살피는 문관이 보인다.' },
    ],
    ambient:[
      ['farmer',8,8,'earth'], ['woman',12,13,'dust'], ['porter',20,8,'ash'],
      ['merchant',27,12,'earth'], ['child',10,17,'dust'], ['elder',23,17,'ash'],
      ['guard',28,8,'iron'], ['porter',18,15,'earth'],
    ].map(([archetype,x,y,palette]) => ({ archetype,x,y,palette,wander:2,roadOnly:true })),
  };
})();

// 낭야 · 양쪽 산등성이 사이로 난 남북 평야.
{
  const width = 36, height = 24;
  const tiles = makeGrid(width,height,0);
  for (let y=0; y<height; y++) {
    const left = [6,6,7,8,8,7,6,7][Math.floor(y/3)];
    const right = [28,28,27,26,27,28,28,27][Math.floor(y/3)];
    rectFill(tiles,0,y,left,y,4);
    rectFill(tiles,right,y,width-1,y,4);
    rectFill(tiles,17,y,18,y,1);
  }
  const fieldProps = [
    {key:'nangyaYeopoTent',x:8.2,y:1.2,w:3.6,h:3.1,blocked:[9,3,10,4]},
    {key:'nangyaYeopoTent',x:12.6,y:.2,w:3.5,h:3.0,blocked:[13,2,15,3]},
    {key:'nangyaYeopoBanner',x:11.3,y:.2,w:1.4,h:2.4,blocked:[11,2,11,2]},
    {key:'nangyaSupplyCart',x:12.3,y:3.3,w:1.9,h:1.4,blocked:[12,4,13,4]},
    {key:'nangyaPalisade',durability:3000,x:11,y:12,w:6,h:2,blocked:[11,13,16,13]},
    {key:'nangyaPalisade',durability:3000,x:19,y:12,w:6,h:2,blocked:[19,13,24,13]},
    {key:'nangyaWonsulTent',x:20.8,y:19.9,w:3.5,h:3.2,blocked:[21,22,23,22]},
    {key:'nangyaWonsulTent',x:24.5,y:18.5,w:3.4,h:3.0,blocked:[25,20,26,21]},
    {key:'nangyaWonsulBanner',x:20.1,y:18.4,w:1.4,h:2.4,blocked:[20,20,20,20]},
    {key:'nangyaSupplyCart',x:24.4,y:21.8,w:2.0,h:1.5,blocked:[25,22,26,22]},
  ];
  for (const {blocked} of fieldProps) rectFill(tiles,...blocked,2);

  MAPS.nangya = {
    name:'낭야 방어전', width,height,tiles,fieldProps,apMovement:true,aiPathfinding:'shortest',backgroundKey:'nangya_overview',
    playerStart:{x:15,y:6}, camera:{viewportW:800,viewportH:480},
    npcs:[
      {id:'jangpae',x:20,y:6,label:'장패군'},
      {id:'ipung',x:11,y:15},
      {id:'janggae',x:12,y:18},
      {id:'yanggang',x:24,y:15},
      {id:'wonyun',x:23,y:18},
      {id:'akchwi',x:16,y:14},
      {id:'yuhun',x:19,y:16},
      {id:'noebak',x:17,y:21},
    ],
  };
}

// 허도 조정 앞뜰과 소패 남쪽의 퇴로.
{
  const tiles = makeGrid(24,16,0);
  rectFill(tiles,0,0,23,5,2);
  rectFill(tiles,0,0,1,15,4);
  rectFill(tiles,22,0,23,15,4);
  rectFill(tiles,2,13,10,14,4);
  rectFill(tiles,13,13,21,14,4);
  MAPS.heodo_court = {
    name:'허도 관청', width:24, height:16, tiles, npcs:[],
    playerStart:{x:12,y:11}, camera:{viewportW:800,viewportH:440},
    backgroundKey:'heodoCourt',
  };
}
{
  const tiles = makeGrid(24,20,4);
  rectFill(tiles,9,0,14,19,1);
  rectFill(tiles,6,8,17,12,0);
  MAPS.sopae_pass = {
    name:'소패 남쪽 협곡', width:24, height:20, tiles, npcs:[],
    playerStart:{x:15,y:9}, camera:{viewportW:800,viewportH:440},
    backgroundKey:'sopaePass', apMovement:true, aiPathfinding:'shortest',
  };
}

// The siege map keeps the familiar market and roads. The ramparts are separate
// objects registered to the painted wall atlas, one object per wall tile.
{
  const town = MAPS.sopae;
  const tiles = town.tiles.map(row => row.slice());
  const facilities = [];
  const pointBetween = (a, b, part) => a.map((value, i) => value + (b[i] - value) * part);
  const add = (id, kind, cells, outline, hitOutline) => {
    facilities.push({id, kind, cells, outline, hitOutline});
  };
  const addRun = (name, cells, outer, inner, deckPosition) => {
    cells.forEach(([x,y], index) => {
      const start = index / cells.length;
      const end = (index + 1) / cells.length;
      const outline = [
        pointBetween(...outer, start), pointBetween(...outer, end),
        pointBetween(...inner, end), pointBetween(...inner, start),
      ];
      const [a,b,c,d] = outline;
      const near = deckPosition - .13, far = deckPosition + .13;
      const hitOutline = [
        pointBetween(a,d,near),pointBetween(b,c,near),
        pointBetween(b,c,far),pointBetween(a,d,far),
      ];
      add(`${name}-${index}`, 'wall', [[x,y]], outline, hitOutline);
    });
  };
  const row = (y, first, last) => Array.from({length:last-first+1}, (_,i)=>[first+i,y]);
  const column = x => Array.from({length:12}, (_,i)=>[x,i+5]);

  rectFill(tiles,6,4,33,4,0);
  rectFill(tiles,6,17,33,17,0);
  rectFill(tiles,6,5,6,16,0);
  rectFill(tiles,33,5,33,16,0);
  addRun('northwest',row(4,5,7),[[206,107],[285,107]],[[198,226],[285,226]],.47);
  addRun('north',row(4,10,34),[[374,107],[1276,107]],[[374,226],[1300,226]],.47);
  addRun('west',column(5),[[198,226],[151,642]],[[282,226],[252,642]],.58);
  addRun('east',column(34),[[1296,226],[1352,642]],[[1210,226],[1254,642]],.57);
  addRun('southwest',row(17,5,17),[[151,734],[636,734]],[[151,610],[666,610]],.80);
  addRun('southeast',row(17,22,34),[[857,734],[1352,734]],[[832,610],[1352,610]],.80);
  add('north-gate','gate',row(4,8,9),[[285,114],[374,114],[374,232],[285,232]],
    [[303,179],[350,179],[350,223],[303,223]]);
  add('south-gate','gate',row(17,18,21),[[636,576],[857,576],[857,734],[636,734]],
    [[709,649],[788,649],[790,700],[707,700]]);

  MAPS.sopae_chapter3 = {
    ...town, sceneGates:{}, armyApMovement:true, playerStart:{x:19,y:15},
    ambient:[
      ...town.ambient.filter(p=>p.y<17),
      ...['farmer','woman','child','merchant','elder','porter'].map((archetype,i)=>({
        archetype,x:19+i%2,y:19+2*Math.floor(i/2),palette:['earth','dust','ash'][i%3],
        roadOnly:false,wander:0,evacuee:true,
      })),
    ],
  };
  MAPS.sopae_chapter3_battle = {
    ...town, tiles, facilities, npcs:[], decor:[], ambient:[],
    backgroundKey:'sopae_siege_ground',
    facilityArtKey:'sopae_siege_facilities',
    facilityArtSize:{width:1500, height:1049},
    foregroundCrops:town.foregroundCrops.slice(1,-1),
    sceneGates:{}, apMovement:true, aiPathfinding:'shortest', playerStart:{x:19,y:15},
  };
}
