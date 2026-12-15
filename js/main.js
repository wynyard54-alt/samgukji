// 지도와 장면 그림은 선택한 이야기에서 필요한 시점에 불러온다.
function warmFieldMap(id) {
  const key = MAPS[id]?.backgroundKey;
  if (key) SceneAssets.warm([FieldAssets.get(key,'low')]);
}


let stage = 'title';
let changanPursuerMarching = false;
let mapBriefingActive = false;
let centerAlertTimer = null;
let pyeongwonCheckpoint = null; // 어양(구 평원현 지도) 도착 시점 GameState 스냅샷 (장순전 패배시 이 시점으로 복귀)
// 지금 실제로 "행동/전투를 거는 쪽"의 커맨더 id를 담는다 - resolveWarArmy가
// 이걸 최우선으로 본다. 전쟁 라운드 중에는 관우/유비 자기 차례가 시작될 때
// (activateWarUnit) 항상 명시적으로 채워지고, 적이 자동으로 관우/유비 중
// 누군가에게 다가가 붙을 때도 그 대상으로 채워진다 - null로 남겨두면
// resolveWarArmy가 정적인 rd.warArmy 플래그로 새버릴 수 있어(예전에 교유가
// 그 플래그를 갖고 있어 관우가 직접 교유를 쳐도 유비군 전투로 잘못
// 판정되던 버그의 원인이었다), 이제는 이 시스템을 쓰는 동안 null로 두지 않는다.
// 이 시스템을 안 쓰는 지도에서는 항상 null이다.
let activeCommanderId = null;
// 적이 자기 차례에 자동으로 관우에게 다가가 붙어 [일기토]/[전투]/[책략]
// 메뉴가 뜰 때, 그 메뉴에서 쓰는 행동력은 관우 자신의 턴 예산(GameState.ap)이
// 아니라 "그 적이 이번 활성화에서 이동하고 남은 행동력"이어야 한다 - 관우
// 차례가 아닐 때(적이 먼저 다가온 경우) 관우의 GameState.ap는 지난 자기
// 차례의 소진된 값 그대로라, 그걸 그대로 쓰면 일기토가 부당하게 거절된다.
// null이면(관우가 자기 차례에 직접 다가가 붙은 경우) 평소처럼 관우 자신의
// 행동력을 쓴다.
let engagementBudget = null;

const DEADLINES = { takhyeon: 186, pyeongwon: 188 };
const JANGSUN_TROOP_GOAL = 2000; // 유우가 요구하는 최소 모병 규모 (장순 3000명에 맞선 승산 확보용)
const HABI_RECRUIT_GOAL = 5000; // 하비성 관청(챕터2 장면2)에서 원술 정벌 전 모아야 하는 병력
const MIN_PYEONGWON_STAY_MONTHS = 12; // 탁현 체류가 길어져 늦게 도착해도 평원현에서 최소 이만큼은 머물게 보장
function absMonth(year, month) { return year * 12 + month; } // 연/월을 단조증가하는 절대 개월수로 환산
// 평원현 마감 절대 개월수: 원래 기한(188년말)과, 실제 도착일+최소 체류기간 중 더 늦은 쪽을 사용한다.
function pyeongwonDeadlineAbsMonth() {
  const base = absMonth(DEADLINES.pyeongwon, 12) + 1;
  if (GameState.pyeongwonEnterAbsMonth == null) return base;
  return Math.max(base, GameState.pyeongwonEnterAbsMonth + MIN_PYEONGWON_STAY_MONTHS);
}
const STAT_LABELS = { atk: '공격', def: '방어', spd: '속도', int: '지력', cha: '매력', lead: '통솔' };
const COMBAT_STATS = ['atk', 'def', 'spd']; // 통솔(lead)은 필살공격 습득 진행에는 관여하지 않는다

function showScreen(id) {
  if (id === 'screen-title' && MapView.currentMapId === 'changan') restoreChanganEnemyArmies();
  document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  if (id === 'screen-explore') rememberWeapons(GameState.ownedWeaponNames());
}

// 구석의 작은 토스트는 모바일 화면에서 특히 잘 안 보인다는 피드백이 있어,
// 모든 안내 메시지를 화면 정중앙에 큼직하게 띄운다. toast()는 하위 호환을
// 위해 이름만 남겨두고 centerAlert()로 위임한다.
function centerAlert(msg, holdMs) {
  const el = document.getElementById('center-alert');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(centerAlertTimer);
  centerAlertTimer = setTimeout(() => el.classList.add('hidden'), holdMs || 2200);
}

// 기존 안내만 먼저 닫아, 같은 입력이 새 안내를 띄우면 화면에 남긴다.
function showSopaeOwnership(from, to) {
  centerAlert('소패 소유권 변경',3200);
  const el = document.getElementById('center-alert');
  const line = document.createElement('span');
  line.className = 'center-ownership-change';
  for (const [index,id] of [from,to].entries()) {
    if (index) line.append(' → ');
    const faction = document.createElement('span');
    const flag = document.createElement('span');
    flag.className = 'center-ownership-flag';
    flag.style.backgroundColor = WORLDMAP_FACTION_COLORS[id];
    faction.append(flag,WORLDMAP_FACTION_NAMES[id]+'군');
    line.append(faction);
  }
  el.append(line);
}

function dismissCenterAlert() {
  clearTimeout(centerAlertTimer);
  document.getElementById('center-alert').classList.add('hidden');
}
window.addEventListener('click', dismissCenterAlert, {capture:true});
// 지도는 touchend에서 직접 입력을 처리하며 후속 click은 취소한다.
document.getElementById('game-canvas').addEventListener('touchend', event => {
  if (event.changedTouches.length === 1) dismissCenterAlert();
}, {capture:true, passive:true});

function toast(msg) {
  centerAlert(msg);
}

function showChoice(text, options) {
  const box = document.getElementById('choice-box');
  document.getElementById('choice-text').replaceChildren(text);
  const wrap = document.getElementById('choice-buttons');
  wrap.innerHTML = '';
  options.forEach((opt) => {
    const b = document.createElement('button');
    b.textContent = opt.label;
    if (opt.hint) {
      const hint = document.createElement('small');
      hint.className = 'choice-button-hint';
      hint.textContent = opt.hint;
      b.append(hint);
    }
    b.onclick = () => { box.classList.add('hidden'); if (opt.cb) opt.cb(); };
    wrap.appendChild(b);
  });
  box.classList.remove('hidden');
  const first = wrap.querySelector('button');
  if (first) first.focus();
}

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

// 이름 마지막 글자의 받침 유무에 따라 "이"/"가" 중 맞는 주격 조사를 고른다
// (예: 관우 -> 가, 손권 -> 이) - 군세 편성창처럼 인물 이름을 문장에 끼워 넣는
// 곳에서 쓴다.
function subjectParticle(name) {
  const code = name.charCodeAt(name.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return '가';
  return code % 28 === 0 ? '가' : '이';
}

const WARMAP_AP_CAP = 8; // 기병 이동 등이 한 턴에 지나치게 멀리 가지 않도록 전쟁맵에서만 행동력 상한을 건다

function effectiveApMax() {
  return stage === 'warmap' || isSopaeSiege() ? Math.min(GameState.apMax, WARMAP_AP_CAP) : GameState.apMax;
}

function heroMaxHp() { return Battle.maxHP(GameState.heroData().stats); }
function heroCurrentHp() { return GameState.heroHp != null ? GameState.heroHp : heroMaxHp(); }

function availableOfficerIds() {
  const adviser = GameState.heroData()?.routeAdviser;
  return [...new Set([adviser, ...GameState.recruited].filter(Boolean))];
}

// 책사 1명당 매달 금 5 + 지력/5 수입
function scholarGoldIncome() {
  return availableOfficerIds().reduce((sum, id) => {
    const rd = ROSTER[id];
    if (!rd || !isScholarType(rd)) return sum;
    return sum + 5 + Math.round(rd.stats.int / 5);
  }, 0);
}

// ---------------- 영지 군량 생산 ----------------
// 실제로 다스리는 성/땅이 바뀔 때마다(장순의 난 평정 -> 평원, 도겸 사망 ->
// 서주(소패/하비/낭야/광릉), 원술과의 싸움으로 여포에게 서주를 빼앗김 ->
// 없음, 소패에 다시 몸을 의탁 -> 소패) 아래 함수 하나만 갈아끼우면 된다 -
// 여러 flag를 시간순으로 검사해 "지금 시점"의 영지 목록만 돌려주므로
// 새로 얻은 땅이 예전 땅을 대신하는 식(합산이 아님)으로 자연히 처리된다.
function currentTerritoryIds() {
  if (stage === 'changan') return GameState.flags.changanAlarm ? [] : ['jangan'];
  if (stage === 'hanae') return GameState.flags.hanaeRecruitOpen ? ['hanae'] : [];
  if (stage === 'chapter3_sopae') return GameState.flags.sopaeChapter3?.phase === 'complete' ? [] : ['sopae'];
  if (stage === 'jangryo_sopae') return ['sopae'];
  if (stage === 'jangryo_habi_taken' || stage === 'jangryo_sopae_siege' || isNangyaBattle()) {
    return GameState.flags.habiSopaeCaptured ? ['habi','sopae'] : ['habi'];
  }
  if (stage === 'jangryo_habi') return [];
  if (stage === 'bogyang') return GameState.flags.bogyangOccupied ? ['bogyang'] : [];
  if (GameState.flags.sopaeLost) return [];
  if (GameState.flags.sopaeGranted) return ['sopae'];
  if (GameState.flags.wonsulRetreated) return []; // 원술과 얽힌 사이 여포에게 서주를 빼앗겨 수확할 땅이 없다
  if (GameState.flags.dogyeomDied) return ['sopae', 'habi', 'nangya', 'gwangneung'];
  if (GameState.flags.pyeongwonGranted) return ['pyeongwon2'];
  return []; // 탁현/어양 시절엔 아직 다스리는 땅이 없다
}
function territoryRiceIncome() {
  return currentTerritoryIds().reduce((sum, id) => {
    const loc = WORLDMAP_LOCATIONS.find((l) => l.id === id);
    return sum + (loc ? loc.rice : 0);
  }, 0);
}

function spend(n) {
  if (!GameState.spendAP(n)) { centerAlert('행동력이 부족합니다. "휴식"을 눌러보세요.'); return false; }
  updateHUD();
  return true;
}

// 일기토/전투/책략처럼 교전 메뉴에서 쓰는 행동력은 spend()와 달리 항상
// 관우군(GameState.ap)이 아니라 "지금 실제로 싸우는 쪽"의 행동력을 써야 한다 -
// 회남 벌판에서 유비군 차례에 이 메뉴를 쓰면 activeCommanderId가 'yubi'로
// 되어 있어 GameState.allyAp에서 대신 깎인다. engagementBudget이 설정돼
// 있으면(적이 자기 차례에 자동으로 다가와 붙어 이 메뉴가 뜬 경우) 관우/유비
// 자신의 행동력 대신 그 적이 남긴 몫에서 깎는다.
function spendCombatAP(n) {
  if (engagementBudget != null) {
    if (engagementBudget < n) {
      centerAlert('적 군세의 행동력이 부족해 더는 몰아붙이지 못한다.');
      return false;
    }
    engagementBudget -= n;
    return true;
  }
  const useAlly = activeCommanderId !== GameState.mainHero && isPlayerSide(activeCommanderId);
  const ok = useAlly ? GameState.spendAllyAP(n) : GameState.spendAP(n);
  if (!ok) {
    const commander = ROSTER[activeCommanderId || GameState.mainHero].name;
    centerAlert(warRoundActive ? `${commander}군의 행동력이 부족합니다. 군세 행동종료를 눌러보세요.` : '행동력이 부족합니다. 휴식을 눌러보세요.');
    return false;
  }
  updateHUD();
  return true;
}

function describeReward(r) {
  const parts = [];
  if (r.gold) parts.push(`금 ${r.gold}`);
  if (r.rice) parts.push(`쌀 ${r.rice}`);
  if (r.troop) parts.push(`병사 ${r.troop}`);
  return parts.join(', ');
}

const LOCATION_NAMES = {
  takhyeon: '탁현 · 장터',
  pyeongwon: '계 · 어양',
  camp: '반동탁연합 진영',
  warmap: '호로관 전선',
  seoju_siege: '서주성 (대치)',
  seoju: '서주성',
  habi: '하비성 관청',
  habi_river_city: '하비성',
  hoenam: '회남 벌판',
  nangya: '낭야 방어전',
  heodo_court: '허도 · 조정',
  sopae_pass: '소패 · 회남 퇴로',
  sopae_chapter3: '소패성',
  sopae_chapter3_battle: '소패성 방어전',
  hoesu: '회수평야',
  sopae: '소패성',
  changan: '장안 · 도성',
  hanae: '하내성',
  bogyang: '복양성',
};

function getObjectives() {
  const gs = GameState;
  const list = [];
  if (stage === 'chapter3_sopae') {
    list.push(sopaeObjective());
  } else if (stage === 'bogyang') {
    list.push(bogyangObjective());
    if (gs.flags.bogyangPhase === 'supplies') list.push('상인에게 군량 사기','미니맵의 황건적 잔당 소탕','휴식하면 소유한 성에서 군량이 들어옴');
    if (gs.flags.bogyangPhase === 'rescue') list.push('전위·하후돈·이전 중 두 부대를 격파','여포 본대가 전멸하면 패배');
  } else if (stage === 'jangryo_habi') {
    list.push('하비 관청 · 유비를 만나다');
  } else if (stage === 'jangryo_sopae') {
    list.push(jangryoSopaeObjective());
  } else if (stage === 'jangryo_habi_taken') {
    list.push(...habiObjectives());
  } else if (stage === 'jangryo_sopae_siege') {
    const phase = gs.flags.jangryoSopaeSiege;
    list.push(phase === 'north' ? '소패 북문에서 관우를 찾아라'
      : phase === 'won' ? '소패를 차지했다' : '여포군의 소패 포위');
  } else if (stage === 'changan') {
    const objectives = {
      rumors:`장안 탐색 · 주민들의 이야기를 들어보자 ${CHANGAN_RESIDENTS.length - unheardChanganResidents().length}/${CHANGAN_RESIDENTS.length}`,
      report:'장안 탐색 · 동쪽 병영 근처의 이숙에게 민심을 전하자',
      orders:'장안 탈출 · 동쪽 병영에서 고순과 합류하자',
      muster:`장안 탈출 · 곽사 격파 / 선택: 수비대 구출 ${CHANGAN_GUARDS.length - remainingChanganGuards().length}/${CHANGAN_GUARDS.length}`,
      battle:'장안 탈출 · 동문의 곽사를 물리치자',
      escape:'장안 탈출 · 동문을 지나 성 밖으로 나가자',
    };
    list.push(objectives[gs.flags.changanPhase]);
  } else if (stage === 'hanae') {
    const objectives = {
      welcome:'하내성 · 관청 앞의 장양을 찾아가자',
      recruit:`하내성 · 재야 장수 등용 ${hanaeRecruitCount()}/${HANAE_RECRUIT_GOAL}`,
      family:'하내성 · 여포의 가족이 돌아왔다',
      council:'하내성 · 장양에게 서신에 관해 물어보자',
      prepare:'하내성 · 장료군과 여포군을 편성하자',
      ready:'하내성 · 복양으로 이동하자',
    };
    list.push(objectives[gs.flags.hanaePhase]);
  } else if (stage === 'takhyeon_free') {
    if (gs.flags.takhyeonOpening === 'rescue') return ['황건적으로부터 주민들을 구하라'];
    const jeongwonjiDone = ['recruited', 'resolved'].includes(gs.npcStatus['jeongwonji']);
    const goseungDone = ['recruited', 'resolved'].includes(gs.npcStatus['goseung']);
    if (!jeongwonjiDone && !gs.flags.act1Briefed) list.push('유비를 찾아가자');
    else if (!jeongwonjiDone) list.push(`황건적 두목 정원지 처치하기 (${DEADLINES.takhyeon}년까지)`);
    else if (!gs.flags.goseungEvent) list.push('유비에게 보고하기');
    else if (!goseungDone) list.push('황건적 잔당 고승 처치하기');
    else if (!gs.flags.act1) list.push('유비에게 보고하기');

    ['noshik'].forEach((id) => {
      const rd = ROSTER[id];
      if (!rd) return;
      if (gs.npcVisible[id] === false) return;
      const st = gs.npcStatus[id];
      if (st === 'recruited' || st === 'resolved') return;
      if (!st) { list.push(`${rd.name}과(와) 첫 만남 (미발견)`); return; }
      const fs = gs.friendship[id] || 0;
      if (fs <= 0) list.push(`${rd.name}의 집 방문 (미방문)`);
      else list.push(`${rd.name}의 집 방문 중 (친밀도 ${fs}/100)`);
    });

    if (gs.flags.act1) list.push('왼쪽 위 [안희현으로 이동] 버튼을 눌러 다음 이야기로 넘어가자');
  } else if (stage === 'pyeongwon_free') {
    if (!gs.flags.jangsunStarted) {
      list.push('유우를 찾아가 이야기를 들어보자');
    } else if (!gs.army && gs.npcStatus['jangsun'] !== 'resolved') {
      if (gs.resources.troop < JANGSUN_TROOP_GOAL) {
        list.push(`병사 ${JANGSUN_TROOP_GOAL}명 이상 모으기 (현재 ${gs.resources.troop}명)`);
      } else {
        list.push('막사에 가서 유비와 이야기하기');
      }
    } else if (gs.army && gs.npcStatus['jangsun'] === 'resolved') {
      list.push('막사로 돌아가 군세 해산하기');
    } else if (gs.army) {
      list.push('장순의 반란군을 찾아가 [일기토] 또는 [전투]로 격파하기');
    }
    if (gs.flags.act2) list.push(`왼쪽 위 [반동탁연합 참전 준비] 버튼을 눌러 다음으로 넘어가자 (${DEADLINES.pyeongwon}년까지)`);
  } else if (stage === 'seoju_free') {
    const metCount = SEOJU_GREET_IDS.filter((id) => !!gs.npcStatus[id]).length;
    if (metCount < 3) list.push(`서주의 유력 인사들과 인사 나누기 (${metCount}/3)`);
    else if (gs.flags.dogyeomDied) list.push('도겸이 세상을 떠났다 - 왼쪽 위 [하비성으로 이동] 버튼을 눌러 다음으로 넘어가자');
  } else if (stage === 'sopae_free') {
    const newRecruits = gs.recruited.filter((id) => !(gs.sopaeRecruitedAtArrival || []).includes(id)).length;
    if (gs.flags.sopaeInvasionResolved) list.push('유비와 이야기하기');
    else if (newRecruits < 3) list.push(`소패를 탐색하여 장수 등용 (${newRecruits}/3)`);
    else list.push('원술군과 여포군의 동향을 살피자');
  } else if (stage === 'heodo_departure' && MapView.currentMapId === 'heodo_court') {
    list.push('유비와 함께 조조를 만나라');
  } else if (stage === 'sopae_recovery') {
    list.push(sopaeRecoveryObjective());
  } else if (stage === 'sopae_finale') {
    list.push('유비 일행이 빠져나갈 때까지 북문을 지켜라');
  } else if (stage === 'habi_camp') {
    const step = gs.flags.habiStep || 0;
    if (step === 0) list.push('유비를 찾아가자');
    else if (step === 1) list.push(`성 안 사람들을 찾아가 병사를 모아 세력을 키워라 (${gs.resources.troop}/${HABI_RECRUIT_GOAL})`);
    else if (step === 2) list.push('유비를 찾아가 회의에 참석하자');
    else if (step >= 3) list.push('준비되면 왼쪽 위 [원술 토벌 출전] 버튼으로 출정하기');
  } else if (stage === 'camp') {
    list.push('손견을 찾아가 이야기를 나누자 (화웅과의 결전으로 이어진다)');
  } else if (stage === 'warmap') {
    const mapId = MapView.currentMapId;
    if (mapId === 'nangya') {
      list.push('원술군을 격퇴하라 · 장료군 전멸 시 패배');
    } else if (mapId === 'sopae_pass') {
      const remaining = SOPAE_PASS_ARMIES.filter(({id})=>MapView.npcPos(id)).length;
      list.push(`원술군 격파 · ${7-remaining}/7부대`, '관우군이 전멸하면 패배');
    } else if (mapId === 'hoenam') {
      const done = (id) => ['resolved', 'routed', 'recruited', 'fled', 'captured'].includes(gs.npcStatus[id]);
      if (!done('giryeong')) list.push('관우군: 기령의 군세를 격파하라');
      if (!done('gyoyu')) list.push('유비군: 교유의 군세를 격파하라');
    } else if (mapId === 'hoesu') {
      list.push('원술군과 여포군을 피해, 유비군을 이끌고 오른쪽 관문(광릉)으로 탈출하라!');
    } else {
      list.push('호로관에서 여포를 물리쳐라');
    }
  } else {
    list.push('전투에 집중하자!');
  }
  return list.slice(0, 4);
}

function renderLocationBanner() {
  const name = LOCATION_NAMES[MapView.currentMapId] || '';
  document.getElementById('location-name').textContent = name;
  // 미니맵과 겹쳐 있던 별도 임무 트래커 패널을 없애고, 그 목록 전체를
  // 여기(좌상단 위치 배너) 한 곳에 모아서 보여준다.
  const objectives = getObjectives();
  document.getElementById('location-task').innerHTML = objectives.map((t) => `◆ ${t}`).join('<br>');
}

// 미니맵에 초록 점으로 짚어줄, 찾아가야 할 핵심 인물들. 각 지도의 npcs 목록에
// 실제로 등장해 있는(스토리 게이트를 통과한) 경우에만 표시된다.
const MINIMAP_QUEST_NPC_IDS = ['yubi', 'yuwoo', 'jeongwonji', 'jangsun'];

// 회수평야는 처음 들어오면 어디로 도망쳐야 할지 감이 안 온다는 피드백이 있어,
// 추격해오는 여포/원술군 5개 부대는 빨간 점으로, 탈출 목표인 광릉行 관문은
// 파란 점으로 미니맵에 항상 표시한다(다른 지도의 초록 점과 달리 발견 여부와
// 무관하게 처음부터 보인다).
const HOESU_ENEMY_IDS = ['gosun', 'giryeong', 'janghun', 'akchwi', 'jingi'];

function renderMinimap() {
  const canvas = document.getElementById('minimap-canvas');
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const mapId = MapView.currentMapId;
  document.getElementById('minimap-title').textContent = LOCATION_NAMES[mapId] ? LOCATION_NAMES[mapId].split(' ')[0] : (mapId || '');
  if (!mapId) return;
  const map = MAPS[mapId];
  const size = MapView.mapSize;
  const pos = MapView.playerPos;
  ctx.fillStyle = '#3a4a2f';
  ctx.fillRect(0, 0, w, h);

  if (map && map.tiles) {
    const tileW = w / Math.max(1, size.w);
    const tileH = h / Math.max(1, size.h);
    ctx.fillStyle = '#c0392b';
    for (let ty = 0; ty < map.tiles.length; ty++) {
      const row = map.tiles[ty];
      for (let tx = 0; tx < row.length; tx++) {
        if (row[tx] === 2 || row[tx] === 3 || row[tx] === 4) {
          const palisade = mapId === 'nangya' && nangyaPalisadeAt(tx,ty);
          if (palisade && nangyaPalisadeHp(palisade,tx) === 0) continue;
          ctx.fillRect(tx * tileW, ty * tileH, Math.ceil(tileW), Math.ceil(tileH));
        }
      }
    }
    const destroyed = GameState.flags.destroyedFacilities?.[mapId] || [];
    for (const facility of map.facilities || []) {
      if (destroyed.includes(facility.id)) continue;
      for (const [x,y] of facility.cells) {
        if (isSopaeSiege() && (sopaeFacilityHp(facility,x,y) <= 0 || sopaeScene().openGates?.includes(facility.id))) continue;
        ctx.fillRect(x * tileW, y * tileH, Math.ceil(tileW), Math.ceil(tileH));
      }
    }
  }

  if (map && map.npcs) {
    const liveIds = new Set(MapView.liveNpcIds);
    const questIds = stage === 'takhyeon_free' && GameState.flags.takhyeonOpening === 'rescue'
      ? ['deungmu'] : [...MINIMAP_QUEST_NPC_IDS];
    if (stage === 'seoju_free' && mapId === 'seoju' && !GameState.flags.dogyeomDied) {
      questIds.push(...SEOJU_GREET_IDS.filter(id => !GameState.npcStatus[id]));
    }
    for (const id of questIds) {
      if (!liveIds.has(id)) continue;
      const npc = MapView.npcPos(id);
      if (!npc) continue;
      ctx.fillStyle = id === 'jeongwonji' ? '#5bbaf5' : '#3fcf5a';
      const nx = (npc.x / Math.max(1, size.w)) * w;
      const ny = (npc.y / Math.max(1, size.h)) * h;
      ctx.beginPath();
      ctx.arc(nx, ny, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (stage === 'sopae_recovery' || mapId === 'sopae_pass') {
    const targets = stage === 'sopae_recovery'
      ? (GameState.flags.sopaeRemnants?.length === 3 ? ['yubi'] : SOPAE_SCATTERED.map(group=>group.id))
      : SOPAE_PASS_ARMIES.map(unit=>unit.id);
    ctx.fillStyle = mapId === 'sopae_pass' ? '#ff775a' : '#5bbaf5';
    for (const id of targets) {
      const point = MapView.npcPos(id);
      if (!point) continue;
      ctx.beginPath();
      ctx.arc((point.x+.5)/size.w*w,(point.y+.5)/size.h*h,2.6,0,Math.PI*2);
      ctx.fill();
    }
    if (mapId === 'sopae_pass') {
      ctx.fillStyle = '#c2c7cb';
      for (const rock of SOPAE_PASS_ROCKS) {
        if (sopaePassRockHp(rock)>0) ctx.fillRect(rock.x/size.w*w,rock.y/size.h*h,w/size.w,h/size.h);
      }
    }
  }

  if (mapId === 'sopae_chapter3' && sopaeScene().phase === 'wall') {
    const {x,y} = SOPAE_WEST_WALL_TARGET;
    const px = (x+.5)/size.w*w, py = (y+.5)/size.h*h;
    ctx.fillStyle = '#75d7ff';
    ctx.strokeStyle = '#153346';
    ctx.beginPath();
    ctx.moveTo(px,py-5);
    ctx.lineTo(px+5,py);
    ctx.lineTo(px,py+5);
    ctx.lineTo(px-5,py);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    document.getElementById('minimap-title').textContent = '목표 · 서쪽 성벽';
  }

  if (isSopaeSiege()) {
    for (const army of playerArmies()) {
      if (!army.troop || army.commanderId === GameState.mainHero) continue;
      const point = MapView.npcPos(army.commanderId);
      if (!point) continue;
      const active = army.commanderId === MapView.controlledUnitId;
      ctx.fillStyle = active ? '#ffe16b' : '#65cf90';
      ctx.beginPath();
      ctx.arc((point.x+.5)/size.w*w,(point.y+.5)/size.h*h,active ? 4.3 : 2.8,0,Math.PI*2);
      ctx.fill();
      if (active) {
        ctx.strokeStyle = '#332313';
        ctx.stroke();
      }
    }
  }

  if (mapId === 'hoesu' && map) {
    const liveIds2 = new Set(MapView.liveNpcIds);
    ctx.fillStyle = '#e74c3c';
    for (const id of HOESU_ENEMY_IDS) {
      if (!liveIds2.has(id)) continue;
      const npc = map.npcs.find((n) => n.id === id);
      if (!npc) continue;
      const nx = (npc.x / Math.max(1, size.w)) * w;
      const ny = (npc.y / Math.max(1, size.h)) * h;
      ctx.beginPath();
      ctx.arc(nx, ny, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#3b82f6';
    const gx = (HOESU_GATE.x / Math.max(1, size.w)) * w;
    const gy = (HOESU_GATE.y / Math.max(1, size.h)) * h;
    ctx.beginPath();
    ctx.arc(gx, gy, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  if (stage === 'jangryo_habi_taken') {
    const goal = habiPhase() === 'done' && mapId === 'habi_river_city' ? {x:27,y:6}
      : habiPhase() === 'chase' ? MapView.npcPos(HABI_CART)
      : habiPhase() === 'sopae_complete' ? HABI_EDICT
      : habiPhase() === 'habi_envoy' ? MapView.npcPos('jindeung')
      : ['welcome','return'].includes(habiPhase()) ? MapView.npcPos('yeopo') : null;
    if (goal) {
      ctx.fillStyle = '#5bbaf5';
      ctx.beginPath();
      ctx.arc(goal.x / size.w * w, goal.y / size.h * h, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (stage === 'jangryo_sopae' && jangryoSopaePhase() === 'courier') {
    const courier = MapView.npcPos('sopae_courier');
    if (courier) {
      ctx.fillStyle = '#5bbaf5';
      ctx.beginPath();
      ctx.arc(courier.x / size.w * w, courier.y / size.h * h, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (mapId === 'changan') {
    const phase = GameState.flags.changanPhase;
    const ids = {
      rumors: unheardChanganResidents(), report:['isuk'], orders:['gosun'], muster:[...remainingChanganGuards(), CHANGAN_ENEMY_ID], battle:[CHANGAN_ENEMY_ID],
    }[phase] || [];
    const points = ids.map((id) => MapView.npcPos(id)).filter(Boolean);
    const gate = map.exit;
    if (phase === 'escape') points.push({ x:gate.x, y:(gate.top + gate.bottom) / 2 });
    ctx.fillStyle = '#5bbaf5';
    for (const point of points) {
      ctx.beginPath();
      ctx.arc(point.x / size.w * w, point.y / size.h * h, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
    const pursuer = MapView.npcPos('igak');
    if (pursuer) {
      ctx.fillStyle = '#ff694f';
      ctx.beginPath();
      ctx.arc(pursuer.x / size.w * w, pursuer.y / size.h * h, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (mapId === 'bogyang') {
    for (const id of [bogyangId('jangmak'), bogyangId('jangpae'), 'jingung', ...Object.keys(BOGYANG_BANDITS),
      ...(GameState.flags.bogyangPhase === 'rescue' ? [...Object.keys(BOGYANG_BREAKOUT).map(bogyangId),bogyangId('yeopo')] : [])]) {
      const pos = MapView.npcPos(id);
      if (pos) {
        ctx.fillStyle = id === bogyangId('yeopo') ? '#ffd752'
          : Object.hasOwn(BOGYANG_BANDITS,id) || Object.keys(BOGYANG_BREAKOUT).map(bogyangId).includes(id) ? '#ff775a' : '#6fcdfa';
        ctx.beginPath();
        ctx.arc(pos.x / size.w * w, pos.y / size.h * h, 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  if (mapId === 'hanae' && ['welcome', 'council'].includes(GameState.flags.hanaePhase)) {
    const point = MapView.npcPos('jangyang');
    if (point) {
      ctx.fillStyle = '#5bbaf5';
      ctx.beginPath();
      ctx.arc(point.x / size.w * w, point.y / size.h * h, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const marker = MapView.mainHeroVisible ? pos : MapView.npcPos(MapView.controlledUnitId);
  if (marker) {
    const px = (marker.x / Math.max(1, size.w)) * w;
    const py = (marker.y / Math.max(1, size.h)) * h;
    ctx.fillStyle = isSopaeSiege() && MapView.controlledUnitId ? '#65cf90' : '#f2c94c';
    ctx.beginPath();
    ctx.arc(px, py, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,255,255,.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
}

function renderPlayerPanel() {
  const hero = GameState.heroData();
  if (!hero) return;
  document.getElementById('player-name').textContent = hero.name;

  const img = document.getElementById('player-portrait-img');
  const fallback = document.getElementById('player-portrait-fallback');
  if (['gwanwoo', 'jangryo'].includes(GameState.mainHero)) {
    img.src = `assets/ui/portrait_${GameState.mainHero}.png`;
    img.classList.remove('hidden');
    fallback.classList.add('hidden');
  } else {
    img.classList.add('hidden');
    fallback.classList.remove('hidden');
    fallback.textContent = hero.name ? hero.name[0] : '';
    fallback.style.background = GameState.mainHero === 'jangbi' ? '#8a3b2a' : '#555';
  }

  const maxHp = heroMaxHp();
  const curHp = clamp(heroCurrentHp(), 0, maxHp);
  document.getElementById('stat-fill-hp').style.width = `${(curHp / maxHp) * 100}%`;
  document.getElementById('stat-val-hp').textContent = `${curHp}/${maxHp}`;

  Object.keys(STAT_LABELS).forEach((key) => {
    const val = hero.stats[key] || 0;
    document.getElementById(`stat-fill-${key}`).style.width = `${clamp(val, 0, 100)}%`;
    document.getElementById(`stat-val-${key}`).textContent = val;
  });
}

function updateActionHud() {
  const gs = GameState;
  const showAllyAp = !!MapView.controlledUnitId;
  const apCur = showAllyAp ? gs.allyAp : gs.ap;
  const apMax = showAllyAp ? gs.allyApMax : effectiveApMax();
  const shownAp = isSopaeSiege() ? apCur : Math.min(apCur,apMax);
  document.getElementById('hud-ap').textContent = `행동력 ${Math.floor(shownAp)}/${apMax}`;
}

function checkRecruitmentProgress() {
  if (stage === 'sopae_free') checkSopaeInvasionTrigger();
  if (stage === 'jangryo_sopae') checkJangryoSopaeRecruitment();
}

window.addEventListener('officer-recruited',()=>queueMicrotask(checkRecruitmentProgress));

function updateHUD() {
  const gs = GameState;
  updateHabiCouncilEntrance();
  document.getElementById('screen-explore').classList.toggle('changan-crisis', stage === 'changan' && !!gs.flags.changanAlarm);
  document.getElementById('hud-date').textContent = gs.dateLabel();
  updateActionHud();
  document.getElementById('hud-gold').textContent = `금 ${gs.resources.gold}(+${scholarGoldIncome()})`;
  document.getElementById('hud-rice').textContent = `쌀 ${gs.resources.rice.toLocaleString()}(+${territoryRiceIncome()})`;
  const shownTroops = stage === 'changan' && gs.army ? gs.army.troop : gs.resources.troop;
  document.getElementById('hud-troop').textContent = `병사 ${shownTroops}`;
  document.getElementById('hud-fame').textContent = `명성 ${gs.fame}`;

  // 유우가 요구한 최소 병력을 채우면, 딱 한 번 유비와 상의하라고 알려준다.
  if (stage === 'pyeongwon_free' && gs.flags.jangsunStarted && !gs.army &&
      gs.npcStatus['jangsun'] !== 'resolved' && !gs.flags.jangsunTroopHinted &&
      gs.resources.troop >= JANGSUN_TROOP_GOAL) {
    gs.flags.jangsunTroopHinted = true;
    centerAlert('반군의 기세가 날로 높아지고 있소. 하루빨리 유비 장군과 상의하여 토벌토록 하시오!');
  }

  const armyEl = document.getElementById('hud-army');
  const commanderId = MapView.controlledUnitId || gs.mainHero;
  const army = playerArmyFor(commanderId);
  armyEl.classList.toggle('hidden',!(army?.troop > 0));
  if (army?.troop > 0) {
    const jiryeokGrade = gradeFor(ROSTER[army.deputy]?.stats.int || 0, JIRYEOK_GRADES);
    const grade = warArmyGrade({commanderId,army});
    armyEl.textContent = `${ROSTER[commanderId].name}군 · 병력 ${army.troop.toLocaleString()} · 무력 ${grade} · 지력 ${jiryeokGrade}`;
  }

  renderLocationBanner();
  renderMinimap();
  renderPlayerPanel();

  const progressBtn = document.getElementById('btn-progress');
  if (stage === 'takhyeon_free') {
    if (gs.flags.act1) {
      progressBtn.classList.remove('hidden');
      progressBtn.textContent = '안희현으로 이동';
      progressBtn.onclick = goPyeongwonFree;
    } else {
      progressBtn.classList.add('hidden');
    }
  } else if (stage === 'pyeongwon_free') {
    if (gs.flags.act2) {
      progressBtn.classList.remove('hidden');
      progressBtn.textContent = '반동탁연합 참전 준비';
      progressBtn.onclick = () => { captureCoalitionDepartCheckpoint(); openArmyBox(goCoalitionCamp); };
    } else {
      progressBtn.classList.add('hidden');
    }
  } else if (stage === 'seoju_free') {
    if (gs.flags.dogyeomDied) {
      progressBtn.classList.remove('hidden');
      progressBtn.textContent = '하비성으로 이동';
      progressBtn.onclick = goHabiCamp;
    } else {
      progressBtn.classList.add('hidden');
    }
  } else if (stage === 'habi_camp') {
    if ((gs.flags.habiStep || 0) >= 3) {
      progressBtn.classList.remove('hidden');
      progressBtn.textContent = '원술 토벌 출전';
      progressBtn.onclick = startWonsulExpedition;
    } else {
      progressBtn.classList.add('hidden');
    }
  } else if (stage === 'bogyang') {
    const phase = gs.flags.bogyangPhase;
    const actions = {
      prepare:['군세 편성',prepareBogyangArmies],
      won:['이어서 진행',startBogyangFamine],
      rescueBrief:['이어서 진행',beginBogyangEncirclement],
      rescueMuster:['구출 군세 편성',prepareBogyangRescue],
      depart:['서주로 이동',departBogyang],
    };
    const action = actions[phase];
    progressBtn.classList.toggle('hidden', !action || bogyangBusy);
    if (action) [progressBtn.textContent, progressBtn.onclick] = action;
    checkBogyangMuster();
  } else if (stage === 'hanae') {
    const phase = gs.flags.hanaePhase;
    progressBtn.classList.toggle('hidden', !['prepare', 'ready'].includes(phase));
    progressBtn.textContent = phase === 'ready' ? '복양으로 이동' : '군세 편성';
    progressBtn.onclick = phase === 'ready' ? departHanae : () => prepareHanaeArmies();
    checkHanaeRecruitment();
  } else if (stage === 'jangryo_sopae') {
    progressBtn.classList.toggle('hidden', jangryoSopaePhase() !== 'ready');
    progressBtn.textContent = '하비성으로 이동';
    progressBtn.onclick = departJangryoSopae;
  } else if (stage === 'jangryo_habi_taken') {
    const action = habiSopaeProgressAction();
    progressBtn.classList.toggle('hidden', !action || habiSceneBusy);
    if (action) [progressBtn.textContent, progressBtn.onclick] = action;
  } else if (stage === 'jangryo_sopae_siege') {
    progressBtn.classList.toggle('hidden', gs.flags.jangryoSopaeSiege !== 'won' || habiSceneBusy);
    progressBtn.textContent = '하비성으로 이동';
    progressBtn.onclick = returnFromJangryoSopaeSiege;
  } else if (stage === 'sopae_recovery') {
    const muster = gs.flags.sopaeRecoveryPhase === 'muster';
    const ready = gs.army?.troop > 0 && gs.allyArmy?.troop > 0;
    progressBtn.classList.toggle('hidden',!muster || sopaeRecoveryBusy);
    progressBtn.textContent = ready ? '협곡으로 출진' : '군세 편성';
    progressBtn.onclick = prepareSopaePass;
  } else if (stage === 'warmap' && MapView.currentMapId === 'hoesu') {
    if (gs.flags.hoesuCleared) {
      progressBtn.classList.remove('hidden');
      progressBtn.textContent = '소패성으로 이동';
      progressBtn.onclick = goSopaeCamp;
    } else {
      progressBtn.classList.add('hidden');
    }
  } else {
    progressBtn.classList.add('hidden');
  }
}

// ---------------- NPC interaction ----------------
function isScriptedScenePlaying() {
  return SceneAssets.waiting || sopaeRecoveryBusy || takhyeonOpeningBusy || habiSceneBusy || (stage === 'bogyang' && bogyangBusy) || changanPursuerMarching || mapBriefingActive || stage === 'changan_failed' || stage === 'changan_departed' || stage === 'hanae_departed' || stage === 'hogwan_epilogue' || stage === 'jangryo_habi_entry' || stage === 'sopae_finale' || stage === 'heodo_departure' ||
    (stage === 'sopae_free' && GameState.flags.sopaeInvasionStarted && !GameState.flags.sopaeInvasionResolved);
}

function interactNPC(id, context) {
  if (isScriptedScenePlaying()) return;
  if (stage === 'chapter3_sopae' && interactSopaeChapter3(id,context)) return;
  const rd = ROSTER[id];
  if (!rd) return;
  // 적을 직접 클릭하지 않고 "지금 조작 중인 내 캐릭터(관우) 자신"을 클릭한
  // 경우 - mapview.js의 canvas 클릭 판정이 npc를 못 찾았을 때만 이 표식과
  // 함께 부른다. 의병모집처럼 아군 대상 책략은 적과 붙어있을 필요가 없다.
  if (context && context.selfClick) { attemptStrategySelf(id); return; }
  // 회남 벌판의 속도순 전투에서 적이 자기 차례에 자동으로 관우(문자 그대로의
  // 조작 캐릭터)에게 다가가 붙으면 finishTurn(mapview.js)이 이 값을 함께
  // 실어 보낸다 - 직전이 유비군 차례였어도(activeCommanderId가 'yubi'로 남아
  // 있어도) 이번 교전은 항상 관우 쪽임을 정확히 반영하기 위함이다.
  if (context && context.engagedCommanderId) activeCommanderId = context.engagedCommanderId;
  // remainingBudget도 마찬가지로 그 적이 자동으로 다가와 붙을 때만 실려온다 -
  // 있으면 이번 교전 메뉴의 행동력을 관우 자신이 아니라 이 값에서 깎고,
  // 없으면(관우가 직접 다가가 붙은 평소의 경우) null로 되돌려 원래대로
  // 관우 자신의 행동력을 쓰게 한다.
  engagementBudget = (context && 'remainingBudget' in context) ? context.remainingBudget : null;
  const st = GameState.npcStatus[id];
  // 미방은 이미 마음을 정한 상태라, 손건과 달리 친밀도를 쌓을 필요 없이
  // 서주에서 찾아가 인사만 나누면 곧바로 등용된다("찾아서 등용"). 미축·진규·
  // 진등은 도겸의 옛 신하라 도겸 생전에 곧바로 등용하면 모양새가 좋지 않으니
  // (아래 rd.kind==='flavor' 분기에서) 대화만 나누고, 실제 등용은 도겸의
  // 죽음과 함께(checkDeadlines의 dogyeom_death 처리) 한꺼번에 이뤄진다.
  if (SEOJU_INSTANT_JOIN_IDS.includes(id) && stage === 'seoju_free') {
    if (GameState.recruited.includes(id)) {
      interactRecruitedGeneral(id);
      return;
    }
    const completesGreetQuest = SEOJU_GREET_IDS.includes(id) &&
      SEOJU_GREET_IDS.filter((x) => x !== id && !!GameState.npcStatus[x]).length === SEOJU_GREET_IDS.length - 1;
    Dialogue.show([{ speaker: rd.name, text: rd.intro }], () => {
      GameState.recruit(id, 0);
      stationRecruitOrRemove(id);
      toast(`${rd.name}이(가) 합류했다.`);
      updateHUD();
      if (completesGreetQuest) checkDeadlines();
    });
    return;
  }
  // 하비성 관청에서 병사 5000명을 모으는 미션은 진등 혼자 광클하는 대신,
  // 성 안 다섯 명(조표/미축/장비/진규/진등)이 각자 한 번씩 다른 방식으로
  // 병력을 보태는 구조다 - 각자 한 번 쓰고 나면(플래그로 기록) 그 다음부터는
  // 아래의 "이미 등용됨" 일괄 처리(interactRecruitedGeneral, 책사형이면
  // AP2+금30 모병)로 자연히 넘어간다. 다섯 다 이미 등용된 상태로 하비
  // 관청에 들어오므로, 그 일괄 처리보다 먼저 확인해야 한다.
  if (stage === 'habi_camp') {
    if (id === 'jopyo' && !GameState.flags.habiJopyoDone) { handleJopyoGift(); return; }
    if (id === 'michuk' && !GameState.flags.habiMichukDone) { handleMichukRecruit(); return; }
    if (id === 'jangbi' && !GameState.flags.habiJangbiDone) { startJangbiHwangeonChallenge(); return; }
    if (id === 'jingyu') { const r = handleJingyuRecruit(); if (r) return; }
    if (id === 'jindeung' && !GameState.flags.habiJindeungMinigameDone) { startJindeungMinigame(); return; }
  }
  if (stage === 'sopae_free' && id === 'michuk' && !GameState.flags.sopaeMichukDonated) { handleSopaeMichukDonation(); return; }
  if (stage === 'sopae_free' && id === 'ganong' && !GameState.recruited.includes('ganong')) { triggerGanongReunion(); return; }
  if (stage === 'sopae_free' && id === 'jegalgeun' && !GameState.npcStatus['jegalgeun']) { triggerJegalgeunEscort(); return; }
  // 등용된 지력형 장수의 모병 상호작용(interactRecruitedGeneral)은 챕터1
  // 마을(탁현/평원)뿐 아니라 챕터2의 서주·하비·소패 관청에서도 그대로 열려
  // 있어야 한다 - 안 그러면 미축·미방·진규 같은 책사형 인물들이 등용된 뒤
  // 그냥 인사만 나누는 장식으로만 남아버린다.
  if (st === 'recruited' && (stage === 'takhyeon_free' || stage === 'pyeongwon_free' || stage === 'seoju_free' || stage === 'habi_camp' || stage === 'sopae_free' || stage === 'chapter3_sopae')) { interactRecruitedGeneral(id); return; }
  if (st === 'recruited' || st === 'resolved' || st === 'dead' || st === 'fled') return;

  // 유비군이 자기 차례로 실제 전투에 참여 중일 때 유비를 클릭하면(적을
  // 클릭했을 때와 마찬가지로) 대화 대신 그의 책략만 바로 쓸 수 있게 한다 -
  // "행동 중인 아군 군세"인 동안에만이라, activeCommanderId로 지금 정말
  // 유비군 차례인지까지 확인한다(관우 차례에 우연히 사거리 안에 유비가
  // 있어도 관우 자신의 행동력이 아니라 유비군 행동력이 깎이는 걸 막는다).
  if (id === 'yubi' && GameState.allyArmy && activeCommanderId === 'yubi') { attemptStrategySelf('yubi'); return; }

  if (id === 'yubi' && stage === 'camp') {
    Dialogue.show([{ speaker: '유비', text: '아우들, 반동탁연합에 합류했으니 이제부터가 진짜 시작일세. 마음 단단히 먹게.' }]);
    return;
  }
  if (id === 'yubi' && stage === 'habi_camp') { handleHabiYubi(); return; }
  if (id === 'yubi') { handleYubi(); return; }
  // 소패는 유비뿐 아니라 장비도 훈련 상대가 되어준다(작은 성이라 다들 직접
  // 몸을 부딪쳐 실력을 키우는 편이 자연스럽다는 설정).
  if (id === 'jangbi' && stage === 'sopae_free') {
    offerBarracksTraining('나도 몸이 근질근질하던 참인데, 나랑 같이 몸 좀 풀어볼텐가?', '장비');
    return;
  }

  if (id === 'songyeon' && stage === 'camp') {
    GameState.npcStatus['songyeon'] = 'resolved';
    startSongyeonBattleScene();
    return;
  }

  if (id === 'yuwoo') { handleYuwoo(); return; }

  if (id === 'jangsun') { openWarCommandMenu('jangsun'); return; }

  // 도겸이 손건을 추천하는 서브퀘스트(연의 12회) - 인재 등록 기간 중 첫 대화에서만
  // 한 번 나온다. 이후에는 일반 flavor 대사로 자연스럽게 넘어간다.
  if (id === 'dogyeom' && stage === 'seoju_free' && !GameState.flags.dogyeomDied && !GameState.flags.songgeonRecommended) {
    GameState.flags.songgeonRecommended = true;
    Dialogue.show([
      { speaker: '도겸', text: '북해 사람 손건, 자는 공우인데, 이 사람을 종사로 삼을 만하오.' },
      { speaker: '도겸', text: '시장 근처에서 죽간에 소문을 옮겨 적고 있다 하니, 한번 찾아가 보시게.' },
    ], () => {
      MapView.addNpc('songgeon');
      toast('도겸이 손건을 추천했다. 시장 근처를 둘러보자.');
    });
    return;
  }

  if (rd.kind === 'flavor') {
    // 미축·진규·조표는 이 시점엔 등용되지 않고 대화만 나누므로 별도 상태
    // 추적이 없지만, 서주 인사 (0/3) 임무에는 포함되므로 첫 만남을 기록해둔다 -
    // 미축·진규의 실제 등용은 도겸 사망 시 자동으로 처리된다.
    const isFirstMeet = (id === 'michuk' || id === 'jopyo' || id === 'jingyu') && !GameState.npcStatus[id];
    const completesGreetQuest = isFirstMeet &&
      SEOJU_GREET_IDS.filter((x) => x !== id && !!GameState.npcStatus[x]).length === SEOJU_GREET_IDS.length - 1;
    if (isFirstMeet) {
      GameState.npcStatus[id] = 'met';
      updateHUD();
    }
    // 조조·원소는 진영(사수관 전투 전)과 호로관 전선(화웅을 이미 처치한 뒤) 두 맵에
    // 걸쳐 등장하는데, intro 한 줄만으로는 호로관 시점에도 사수관 이전 상황을
    // 말하는 것처럼 어색하게 읽힌다. 호로관에서는 그 이후를 반영한 대사로 바꾼다.
    const warmapIntro = {
      jojo: '관우, 그날 화웅을 상대하던 그대의 모습이 아직도 눈에 선하오. 과연 내 사람 보는 눈이 틀리지 않았소.',
      wonso: '한뜻으로 모인 제후들이라 했건만, 이제 보니 저마다 딴생각을 품은 듯하오. 동상이몽이라더니, 딱 그 짝이군.',
    };
    // 공손찬은 어양(장순의 난)에서는 아직 반동탁연합 결성 전이라, 그 시점 대사를 따로 둔다.
    const pyeongwonIntro = {
      gongsonchan: '백규요. 장순 그 역적이 이 근방에서 날뛴다기에, 옛 동문 유현덕을 도우러 병력을 좀 보탰소.',
    };
    const text = (stage === 'warmap' && warmapIntro[id]) || (stage === 'pyeongwon_free' && pyeongwonIntro[id]) || rd.intro;
    Dialogue.show([{ speaker: rd.name, text }], () => {
      if (completesGreetQuest) checkDeadlines();
    });
    return;
  }

  if (rd.kind === 'resource') {
    Dialogue.show([{ speaker: rd.name, text: rd.intro }], () => {
      GameState.addResource(rd.reward || {});
      GameState.npcStatus[id] = 'resolved';
      MapView.removeNpc(id);
      toast(`${rd.name}에게서 ${describeReward(rd.reward || {})}을(를) 얻었다.`);
      updateHUD();
    });
    return;
  }

  if (rd.kind === 'recruit') {
    if (isScholarType(rd)) visitScholar(id, context); else challengeWarrior(id, context);
    return;
  }

  if (rd.kind === 'merchant') { openMerchantShop(id); return; }

  if (id === 'yeopo' && stage === 'warmap') {
    startYeopoAssistScene();
    return;
  }

  if (rd.kind === 'enemy') {
    if (stage === 'warmap' && !rd.forced) {
      // 적이 자기 차례에 스스로 다가와 붙은 경우(engagementBudget 있음)는
      // 플레이어가 커맨드를 찍는 게 아니라 적 판단(일기토 신청 여부)에 따라
      // 수락/거절 또는 자동 전투로 흘러간다 - handleEnemyInitiatedEngagement가
      // 내부적으로 handleAllyEngage를 그대로 재사용하므로, 예산이 부족하면
      // (유비군이 다가와 붙을 때와 똑같이) 그냥 조용히 아무 일도 없이 끝난다.
      // 플레이어가 직접 다가가 붙인 경우(engagementBudget 없음)만 기존
      // 커맨드 메뉴를 그대로 띄운다.
      if (engagementBudget != null) handleEnemyInitiatedEngagement(id, engagementBudget);
      else openWarCommandMenu(id);
      return;
    }
    const afterCb = stage === 'warmap' ? checkWarmapClear
      : stage === 'takhyeon_free' && id === 'jeongwonji' ? returnTakhyeonYubiToCamp : undefined;
    if (spend(DUEL_AP_COST)) startFreeBattle(id, afterCb, true, context);
    return;
  }
}

// 유비는 세력 막사에 고정 배치되어 개인훈련(막사)의 창구 역할도 겸한다 - 필살공격은 이 경로로만 습득 가능.
// 소패에서는 장비도 같은 창구 역할을 겸하므로(speaker 인자로 이름만 바꿔) 재사용한다.
function offerBarracksTraining(greetingText, speaker = '유비') {
  showChoice(`${speaker}: "${greetingText}"`, [
    { label: '훈련하기 (AP2)', cb: () => trainWithHero(speaker) },
    { label: '그냥 안부만 묻는다', cb: () => {} },
  ]);
}

function offerYeopoTraining() {
  offerBarracksTraining('문원, 창을 들어라. 함께 무예를 가다듬자.', ROSTER.yeopo.name);
}

function handleYubi() {
  if (stage === 'takhyeon_free') {
    const jeongwonjiDone = ['recruited', 'resolved'].includes(GameState.npcStatus['jeongwonji']);
    const goseungDone = ['recruited', 'resolved'].includes(GameState.npcStatus['goseung']);
    if (!jeongwonjiDone) {
      if (!GameState.flags.act1Briefed) {
        GameState.flags.act1Briefed = true;
        Dialogue.show(STORY.act1_briefing, () => updateHUD());
      } else {
        offerBarracksTraining('황건적 두목 정원지가 아직 마을 근처를 떠돌고 있다 하오. 먼저 처리하고 오시겠소?');
      }
    } else if (!GameState.flags.goseungEvent) {
      Dialogue.show(STORY.act1_report, () => {
        GameState.addFame(30); // 메인퀘스트 완료
        GameState.addFame(50); // 탁현 내 명성 확산
        GameState.addResource({ troop: 500 }); // 명성을 듣고 몰려온 장정들의 귀순
        toast('명성 +80, 병사 +500');
        updateHUD();
        Dialogue.show(STORY.goseung_incident, () => {
          GameState.flags.goseungEvent = true;
          MapView.addNpc('goseung');
        });
      });
    } else if (!goseungDone) {
      offerBarracksTraining('황건적 잔당 고승이 아직 시장 근처를 떠돌고 있다 하오. 먼저 처리하고 오시겠소?');
    } else if (!GameState.flags.act1) {
      Dialogue.show(STORY.act1_appointment, () => {
        GameState.flags.act1 = true;
        GameState.addFame(60); // 안희현위 제수 공적
        toast('안희현위에 제수되었다. 안희현으로 이동할 수 있습니다. (명성 +60)');
        updateHUD();
      });
    } else {
      offerBarracksTraining('아우들, 안희로 떠날 준비가 되었소.');
    }
  } else if (stage === 'pyeongwon_free') {
    if (GameState.flags.jangsunStarted && !GameState.army && GameState.npcStatus['jangsun'] !== 'resolved') {
      Dialogue.show(STORY.jangsun_yubi_join, offerJangsunArmyGuide);
    } else if (GameState.army && GameState.npcStatus['jangsun'] === 'resolved') {
      showChoice('유비: "수고했네, 아우! 이제 군세를 물리세."', [
        { label: '군세 해산', cb: () => disbandJangsunArmy() },
      ]);
    } else if (GameState.army) {
      Dialogue.show([{ speaker: '유비', text: '아직 장순의 반란군이 남아있네. 부디 몸조심하게.' }]);
    } else {
      offerBarracksTraining('아우, 무슨 일인가?');
    }
  } else if (MapView.currentMapId === 'hoenam') {
    Dialogue.show([{ speaker: '유비', text: '교유는 내가 맡겠네. 아우는 기령에게 집중하게.' }]);
  } else if (stage === 'chapter3_sopae') {
    Dialogue.show([{ speaker:'유비', text:'운장아, 소패성을 둘러보고 오너라.' }]);
  } else if (stage === 'sopae_free') {
    if (GameState.flags.sopaeInvasionResolved) {
      showChoice('유비: “운장아, 장비가 성 밖에 나간 뒤로 소식이 없구나.”', [
        { label:'성 밖으로 나간다', cb:startSopaeFinale },
        { label:'조금 더 둘러본다', cb:() => {} },
      ]);
    } else {
      offerBarracksTraining('아우, 이 소패에서나마 힘을 길러야지.');
    }
  }
}

// ---- 책사형: 저택 방문 + 친밀도 게이지 ----
const VISIT_LINES = [
  '어서 오시오. 같이 차나 한 잔 하며 이야기 좀 나누시겠소?',
  '또 와주셨구려. 요즘 돌아가는 세상 이야기나 나눕시다.',
  '그대가 또 찾아올 줄 알았소. 앉으시오.',
];

function visitScholar(id, context) {
  const rd = ROSTER[id];
  const firstTime = !GameState.npcStatus[id];
  if (firstTime) {
    GameState.npcStatus[id] = 'met';
    GameState.friendship[id] = 0;
    MapView.render();
    const firstLines = [];
    if (context && context.discoveryText) {
      firstLines.push({ speaker: '내레이션', text: context.discoveryText });
      firstLines.push({ speaker: '내레이션', text: '범상치 않은 인물을 발견했다!' });
    }
    firstLines.push({ speaker: rd.name, text: rd.intro });
    Dialogue.show(firstLines, () => {
      toast(`${rd.name}의 거처를 알게 되었다. 이제 지도에서 방문(행동력3)할 수 있다.`);
      MapView.render();
      updateHUD();
    });
    return;
  }
  if (!spend(3)) return;
  const hero = GameState.heroData();
  const gain = Math.round(clamp(8 + hero.stats.cha * 0.12 + hero.stats.int * 0.08, 4, 30));
  GameState.friendship[id] = Math.min(100, (GameState.friendship[id] || 0) + gain);
  const fs = GameState.friendship[id];
  const line = VISIT_LINES[Math.floor(Math.random() * VISIT_LINES.length)];
  if (fs >= 100) {
    Dialogue.show([
      { speaker: rd.name, text: line },
      { speaker: '내레이션', text: `[${rd.name}과(와) 친밀도 상승 (+${gain}) → 100/100]` },
      { speaker: rd.name, text: '그대의 진심을 이제야 알겠소. 나 역시 함께하겠소!' },
    ], () => {
      GameState.recruit(id, 0);
      stationRecruitOrRemove(id);
      toast(`${rd.name}이(가) 등용되었습니다! (명성 +10)`);
      updateHUD();
    });
  } else {
    Dialogue.show([
      { speaker: rd.name, text: line },
      { speaker: '내레이션', text: `[${rd.name}과(와) 친밀도 상승 (+${gain}) → ${fs}/100]` },
    ], () => {
      showChoice(`지금 ${rd.name}에게 등용을 제안해보시겠습니까? (현재 친밀도 ${fs}/100)`, [
        { label: '등용을 제안한다', cb: () => proposeScholar(id) },
        { label: '다음에 다시 오겠다', cb: () => {} },
      ]);
    });
  }
}

function proposeScholar(id) {
  const rd = ROSTER[id];
  const fs = GameState.friendship[id] || 0;
  const chance = clamp(fs, 5, 97);
  const roll = Math.random() * 100;
  if (roll < chance) {
    Dialogue.show([{ speaker: rd.name, text: '그대의 진심을 이제야 알겠소. 나 역시 함께하겠소!' }], () => {
      GameState.recruit(id, 0);
      stationRecruitOrRemove(id);
      toast(`${rd.name}이(가) 등용되었습니다! (명성 +10)`);
      updateHUD();
    });
  } else {
    Dialogue.show([{ speaker: rd.name, text: '아직은 때가 아닌 듯하오. 조금 더 지켜봅시다.' }], () => {
      toast('아직 함께할 뜻이 없다고 한다. 친밀도를 더 쌓아보자.');
    });
  }
}

// ---- 무력형: 등용 제안 → 거절 + 일기토 → 승리 시 등용확률 상승 ----
// discoverable(이름없이 있다가 근처에 가면 발견되는) 무장은 context로 discoveryText가
// 넘어온다 - 책사형(visitScholar)은 이미 이걸 보여주고 있었지만, 무장형은 그동안
// context 자체를 받지 않아 discoveryText가 설정돼 있어도 화면에 뜨지 않던 사각지대였다.
function challengeWarrior(id, context, { guaranteedRecruit = false } = {}) {
  const rd = ROSTER[id];
  const firstTime = !GameState.npcStatus[id];
  if (!spend(DUEL_AP_COST)) return;
  GameState.npcStatus[id] = 'met';
  const openingLines = [];
  if (firstTime && context && context.discoveryText) {
    openingLines.push({ speaker: '내레이션', text: context.discoveryText });
  }
  openingLines.push({ speaker: rd.name, text: '나는 실력없는 장수 밑으로 들어가고 싶지 않소. 그대의 실력, 이 자리에서 보여주시오!' });
  Dialogue.show(openingLines, () => {
    Battle.start({
      player: GameState.heroData(),
      enemy: rd,
      startHp: heroCurrentHp(),
      onEnd: (result) => {
        GameState.heroHp = result.playerHp;
        updateHUD();
        if (result.outcome === 'win') {
          const hero = GameState.heroData();
          const chance = guaranteedRecruit ? 100 : clamp(60 + (hero.stats.cha - rd.stats.cha) * 0.5, 20, 95);
          const roll = Math.random() * 100;
          if (roll < chance) {
            Dialogue.show([{ speaker: rd.name, text: '…드디어 눈을 떴습니다. 함께하죠.' }], () => {
              // 책사는 계책만 들고 오지만 무장은 그동안 거느리던 사병을
              // 함께 데려온다 - 인물마다 recruitTroop(100~1000)을 따로
              // 정해뒀고(roster.js), 안 정해둔 인물은 예전처럼 기본값(15)만.
              const troopGain = rd.recruitTroop;
              GameState.recruit(id, troopGain);
              stationRecruitOrRemove(id);
              const troopMsg = troopGain ? `, 병사 ${troopGain}명 합류` : '';
              toast(`${rd.name}이(가) 등용되었습니다! (명성 +10${troopMsg})`);
              updateHUD();
            });
          } else {
            Dialogue.show([{ speaker: rd.name, text: '…다음에 다시 붙어 봅시다.' }]);
          }
        } else if (result.outcome === 'lose') {
          toast(`${rd.name}에게 밀렸다... 실력을 더 키워야겠다.`);
        }
      },
    });
  });
}

function attemptPersuadeCaptured(id) {
  const rd = ROSTER[id];
  const hero = GameState.heroData();
  const chance = clamp(55 + (hero.stats.cha - rd.stats.cha) * 0.6, 15, 95);
  const roll = Math.random() * 100;
  if (roll < chance) {
    // 무장 유형 재야 인물도 challengeWarrior와 같은 규칙으로 사병을 데려온다.
    // 전장에서 사로잡은 실제 포로(기령/고순 등)는 recruitTroop이 없어
    // 예전처럼 기본값(15)만 - "포로는 그냥 둔다"는 결정을 그대로 보존한다.
    const troopGain = rd.recruitTroop;
    GameState.recruit(id, troopGain);
    stationRecruitOrRemove(id);
    const troopMsg = troopGain ? `, 병사 ${troopGain}명 합류` : '';
    toast(`${rd.name}이(가) 등용되었습니다! (명성 +10${troopMsg})`);
  } else {
    GameState.npcStatus[id] = 'resolved';
    MapView.removeNpc(id);
    toast(`${rd.name}이(가) 결국 뜻을 굽히지 않고 떠났다.`);
  }
  updateHUD();
}

// ---- 군세간 전투 (전쟁맵 [일기토]/[전투]/[책략] 커맨드) ----
// 데미지는 "현재 병력"이 아니라 "이번 교전이 시작된 시점의 병력" 기준으로
// 고정한다 - 그래야 대등한 두 군세끼리도 몇 번 안에 승부가 난다(20% 기준
// 시뮬레이션상 3~7교전). [전투]를 누르면 속도가 빠른 쪽이 먼저 한 대
// 치고, 그 한 방으로 상대가 쓰러지면 반격 없이 끝난다 - 이게 선타의 실질적
// 의미다. 공격이 이번 행동력 소모의 마지막 액션이라(포켓몬 카드게임에서
// 서포터·아이템을 쓰고 마지막에 공격해 턴을 마치는 것과 같은 감각) 행동력을
// 1 소모하고, 다음 [전투]를 누르기 전까지는 그대로 멈춰 있다.
const GRADE_RANK = { S:1, A:2, B:3, C:4, D:5 };
const GRADE_ATTACK_MOD = { S:0.10, A:0.05, B:0, C:-0.05, D:-0.10 };
const ARMY_HIT_RATE = 0.20; // 교전 시작 시점 병력의 20%가 교전 1회당 고정 피해량이 된다

// 방어측 군세 등급이 도전측보다 낮을수록 일기토 수락 확률이 낮아진다 (등급차 1당 -20%)
function duelAcceptChance(challengerGrade, defenderGrade) {
  const diff = Math.max(0, GRADE_RANK[defenderGrade] - GRADE_RANK[challengerGrade]);
  return Math.max(0, 100 - 20 * diff);
}

// 등급상승(gradeBoost) 책략을 반영해 등급을 boost단계만큼 끌어올린다(S가
// 상한). boost가 0/없으면 원래 등급 그대로다.
function shiftGrade(grade, boost) {
  if (!boost) return grade;
  const ranks = ['S', 'A', 'B', 'C', 'D'];
  const idx = ranks.indexOf(grade);
  if (idx < 0) return grade;
  return ranks[Math.max(0, Math.min(ranks.length - 1, idx - boost))];
}

// 일기토에서 군세장이 포로로 잡혔는데 그 군세에 책사(deputy)가 있었다면,
// 지휘를 이어받은 책사의 무력으로 등급을 다시 매긴다(대개 훨씬 낮아 사실상
// 와해 수준으로 약해진다) - captureCommander 참고.
function enemyArmyGrade(rd) {
  const base = (rd.commanderCaptured && rd.deputy && ROSTER[rd.deputy])
    ? gradeFor(armyMuryeokValue(ROSTER[rd.deputy], []), MURYEOK_GRADES)
    : gradeFor(armyMuryeokValue(rd, []), MURYEOK_GRADES);
  return shiftGrade(base, StatusEffects.gradeBoostAmount(rd.id));
}
function enemyJiryeokGrade(rd) {
  return shiftGrade(gradeFor(rd.stats.int, JIRYEOK_GRADES), StatusEffects.gradeBoostAmount(rd.id));
}

function npcOnGateTile(id) {
  // 현재 챕터1 지도에는 관문/요새 타일에 서있는 적 군세가 없다 - 향후 지도 확장을 위한 훅
  return false;
}

// 부장 무력 가산과 같은 방식(3인 합×10%)으로 속도만 따로 합산한다 - 무력등급과
// 달리 교전 선타 순서를 정하는 데만 쓰인다.
function armySpeedValue(commanderRd, generalIds) {
  const base = commanderRd.stats.spd;
  const bonus = (generalIds || []).reduce((sum, id) => {
    const rd = ROSTER[id];
    return sum + (rd ? rd.stats.spd * ARMY_GENERAL_BONUS_PCT : 0);
  }, 0);
  return base + bonus;
}

// 병사가 남아있는 한 최소 1명의 피해는 발생한다.
function fixedHitDamage(troops, grade, morale, defenderOnGate) {
  const mult = 1 + GRADE_ATTACK_MOD[grade] + (morale - 100) / 100 - (defenderOnGate ? 0.05 : 0);
  return Math.max(1, Math.round(troops * ARMY_HIT_RATE * mult));
}

// 교전이 시작되면(첫 [전투] 또는 [책략]) 그 시점 병력·등급·사기로 이번
// 교전 내내 쓸 고정 피해량을 잠가둔다(GameState.warLocks) - 이후 몇
// 번을 더 때리든 이 값을 그대로 쓴다. 병력이 줄어들 때마다 다시 계산하면
// 대등한 싸움이 영영 안 끝나는 예전 산식의 문제가 그대로 재현되기 때문이다.
function warLockKey(id, commanderId) {
  if (isSopaeSiege() || isNangyaBattle() || isSopaePass() || (stage === 'bogyang' && commanderId !== GameState.mainHero)) {
    return `${id}:${commanderId}`;
  }
  return id;
}

function clearEnemyWarLocks(id) {
  delete GameState.warLocks[id];
  for (const key of Object.keys(GameState.warLocks)) {
    if (key.startsWith(`${id}:`)) delete GameState.warLocks[key];
  }
}

function getWarLock(id, ctx, enemyMoraleOverride) {
  const key = warLockKey(id, ctx.commanderId);
  let lock = GameState.warLocks[key];
  if (lock) return lock;
  const rd = ROSTER[id];
  lock = makeWarLock(id, ctx, enemyMoraleOverride);
  GameState.warLocks[key] = lock;
  return lock;
}

function makeWarLock(id, ctx, enemyMoraleOverride) {
  const rd = ROSTER[id];
  return {
    playerHit: fixedHitDamage(ctx.army.troop, warArmyGrade(ctx), moraleOf(ctx.commanderId), npcOnGateTile(id)),
    enemyHit: fixedHitDamage(rd.troop || 1000, enemyArmyGrade(rd), enemyMoraleOverride != null ? enemyMoraleOverride : (rd.morale != null ? rd.morale : 100), false),
  };
}

// 적 책사(deputy)가 있고, 아직 못 쓴 책략을 갖고 있으면 자동으로 한 번
// 걸어준다 - 어차피 책사 1명당 책략이 보통 1개뿐이라 복잡한 선택 판단이
// 필요 없다("있으면 쓴다"). STRATEGY_EFFECTS의 모든 효과는 alliesOf/
// enemiesOf/armyFor/moraleOf로 "캐스터가 어느 쪽인지"를 실제로 구분해서
// 동작하므로(main.js 상단 "군세 통합" 섹션 참고), 구현된 책략이면 전부
// 적도 그대로 쓸 수 있다 - STRATEGY_EFFECTS에 없는 것(병종/사거리/성벽
// 관련 미구현 절반)만 자동으로 제외된다.
function maybeEnemyCastsStrategy(rd, ctx) {
  if (!rd.deputy) return;
  if (StatusEffects.hasStatus(rd.id, 'stratBlocked')) return; // 책략봉쇄에 걸려 있으면 아예 시전을 시도하지 않는다
  const advisor = ROSTER[rd.deputy];
  if (!advisor) return;
  const sid = strategiesFor(rd.deputy).find((s) => STRATEGY_EFFECTS[s] && strategyIsUsable(s,rd.id) &&
    (s !== 'byeokryeokgeo' || unitTypeOf(rd) === 'archer'));
  if (!sid) return;
  const targetId = isSopaeSiege() && !STRATEGIES[sid].needsEnemy ? rd.id : ctx.commanderId;
  const desc = applyStrategyEffect(sid,targetId,rd.deputy,rd.id);
  markStrategyUsed(sid,rd.id);
  toast(`${rd.name} 진영의 ${advisor.name}이(가) ${STRATEGIES[sid].name}을(를) 시전했다! ${desc}`);
  return true;
}

// 이 적을 어느 편의 군세가 상대하는지 정한다.
// activeCommanderId가 설정돼 있으면(회남 벌판의 속도순 전투에서 지금
// 조작/행동 중인 쪽이 관우가 아닐 때) 그 군세를 최우선으로 쓴다 - 유비군이
// 교유가 아닌 다른 적(기령·뇌박·진란)에게 다가가 붙어도, 혹은 반대로 그런
// 적이 유비군 쪽으로 다가와 붙어도 항상 실제로 맞닥뜨린 쪽의 군세로
// 싸우게 하기 위함이다. activeCommanderId가 없으면(대부분의 지도) 예전
// 방식대로 ROSTER 항목의 정적인 warArmy:'ally' 플래그를 보고, 그것도
// 없으면 기본값인 GameState.army(관우군)를 쓴다 - 나중에 반동탁연합의
// 조조·원소나 하비전의 조조군처럼 진짜 별개 세력이 돕는 경우가 생기면
// warArmy:'ai:조조' 같은 새 갈래를 추가해 AI가 알아서 판정하게 하면 된다.
function resolveWarArmy(rd) {
  // activeCommanderId가 명시적으로 설정돼 있으면(회남 벌판에서 실제로 맞닥뜨린
  // 쪽이 확정된 상태) 그 값을 그대로 최종 답으로 쓴다 - 관우 쪽으로 확정된
  // 경우까지 포함해서, 아래의 정적인 warArmy:'ally' 플래그(교유 전용)로
  // 새지 않게 한다. 예를 들어 교유가 유비군 대신 관우에게 다가가 붙어도
  // engagedCommanderId로 관우가 명시되므로 여기서 바로 관우군으로 확정된다.
  if (activeCommanderId) {
    if (activeCommanderId === GameState.mainHero) return { army: GameState.army, commanderId: GameState.mainHero };
    const army = armyFor(activeCommanderId);
    if (army) return { army, commanderId: activeCommanderId };
  }
  if (rd.warArmy === 'ally') {
    const army = GameState.allyArmy;
    return army ? { army, commanderId: army.commanderId } : null;
  }
  return { army: GameState.army, commanderId: GameState.mainHero };
}

function warArmyGrade(ctx) {
  const base = gradeFor(armyMuryeokValue(GameState.officerData(ctx.commanderId), ctx.army.generals), MURYEOK_GRADES);
  return shiftGrade(base, StatusEffects.gradeBoostAmount(ctx.commanderId));
}
function warArmySpeed(ctx) {
  return armySpeedValue(GameState.officerData(ctx.commanderId), ctx.army.generals);
}

function openWarCommandMenu(id) {
  if (isSopaeSiege()) { openSopaeTarget(mapPosOf(id),id); return; }
  if (stage === 'changan' && Object.hasOwn(CHANGAN_ENEMIES, id)) {
    openChanganBattleMenu(id);
    return;
  }
  const rd = ROSTER[id];
  const ctx = resolveWarArmy(rd);
  if (!ctx) {
    toast(`${rd.name}과(와) 싸우려면 먼저 맞설 군세를 편성해야 합니다.`);
    return;
  }
  const options = [];
  // 일기토는 장수끼리 맞붙는 육탄전이라, 궁병이 사거리(2칸) 밖에서 쏘던
  // 것과 달리 실제로 붙어 있을 때만 신청할 수 있어야 한다 - 사거리
  // 판정과 같은 inAttackRange를 그대로 쓰되 range를 항상 1(인접)로
  // 고정해, 병종에 상관없이 "붙어 있는지"만 본다.
  const duel = warDuelOption(ctx.commanderId, id);
  if (duel) {
    options.push(duel);
    Battle.prepare(GameState.officerData(ctx.commanderId),rd);
  }
  // engagementBudget이 설정돼 있으면(적이 자동으로 다가와 붙어 이 메뉴가
  // 뜬 경우) 이 교전은 적이 다가와 붙인 것이라, 궁병 사거리 판정에서
  // "누가 다가갔는지"를 정확히 반영해야 한다.
  options.push({ label: '전투', cb: () => resolveArmyBattle(id, { initiator: engagementBudget != null ? 'enemy' : 'player',
    onComplete:stage === 'bogyang' ? finishBogyangBattle : undefined }) });
  options.push({ label: '책략', cb: () => attemptStrategy(id) });
  // 플레이어가 직접 적에게 다가가 붙여 연 메뉴이므로(적이 자동으로 다가온
  // 경우는 이 메뉴를 열지 않고 handleEnemyInitiatedEngagement로 처리된다),
  // 잘못 눌렀거나 아직 싸울 준비가 안 됐을 때 그냥 닫고 나갈 수 있어야 한다.
  options.push({ label: '그만두기', cb: () => {} });
  showChoice(warCommandSummary(id),options);
}

function warCommandSummary(id,notice = '') {
  const rd = ROSTER[id];
  const card = document.createElement('div');
  card.className = 'war-command-summary';
  const title = document.createElement('strong');
  title.textContent = `${rd.name}군`;
  const count = document.createElement('span');
  count.className = 'war-command-troops';
  count.textContent = `병력 ${(rd.troop || 0).toLocaleString()}`;
  const heading = document.createElement('div');
  heading.className = 'war-command-heading';
  heading.append(title,count);
  card.append(heading);
  const stats = document.createElement('div');
  stats.className = 'war-command-stats';
  stats.textContent = `${UNIT_TYPE_NAMES[unitTypeOf(rd)]} · 무력 ${enemyArmyGrade(rd)} · 지력 ${enemyJiryeokGrade(rd)}`;
  card.append(stats);
  if (notice) {
    const detail = document.createElement('div');
    detail.className = 'war-command-stats';
    detail.textContent = notice;
    card.append(detail);
  }
  const effects = MapView.armyEffects(id,rd,mapPosOf(id));
  if (effects.length) {
    const list = document.createElement('ul');
    list.className = 'war-command-effects';
    list.setAttribute('aria-label','군세 상태');
    for (const {glyph,label} of effects) {
      const item = document.createElement('li');
      const icon = document.createElement('span');
      icon.textContent = glyph;
      icon.setAttribute('aria-hidden','true');
      item.append(icon,label);
      list.append(item);
    }
    card.append(list);
  }
  return card;
}

// ---- 책략 커맨드 ----
// 책사별 고유 책략은 아직 정하지 않아, 우선 군세 편성에서 지정한 책사(부장)의
// 지력 등급에 따른 성공률로 적의 이번 교전 고정 피해량을 30% 깎는 범용
// 효과만 넣어둔다 - 나중에 책사마다 고유 책략을 배정하면 이 함수가 그
// 분기로 바뀐다. 교전이 아직 시작 전이면 처음부터 약해진 채로 잠기고, 이미
// 시작된 교전이면 남은 교전 동안 추가로 30% 더 약해진다.
// 책략 성공률은 내 책사의 지력 등급 하나만 보지 않고, 적 총사령관의 지력
// 등급과 비교한 "등급차"로 정한다 - 동률 50%를 기준으로 등급차 1당 10%p씩
// 오르내린다(1등급 앞서면 60%, 4등급 앞서면 90% / 반대로 뒤처지면 40%,
// 10%까지 내려간다). 무력 등급차 1당 -20%인 일기토 수락률(duelAcceptChance)과
// 같은 효과의 산식이다.
// 화염/혼란/공포/도발/연환계 같은 이름 붙은 책략을 나중에 추가할 때는 여기서
// StatusEffects.applyArmyStatus(id,'confuse'|'fear'|'taunt',{turns})나
// StatusEffects.igniteTile(mapId,x,y,{dps,ticks}), StatusEffects.linkChain([ids])를
// 호출하기만 하면 된다 - 이미 다음 효과들이 전투 산식에 연결돼 있다
// (js/engine/status-effects.js):
//  - 혼란: 이동 불가(mapview.js tryMove/runAiTurn) / 이 군세를 노리는 책략은
//    100% 성공(attemptStrategy) / [전투]에서 반격 불가(resolveArmyBattle)
//  - 공포: 걸려 있는 동안 매 턴(1달 휴식 = "다음달" 버튼 한 번)마다 사기 -10
//  - 도발: 도발을 건 군세를 쫓아옴(원래 AI가 항상 플레이어를 쫓으므로 지금은
//    자동으로 충족됨) / 도발당한 상대에게 거는 일기토는 100% 발동(attemptDuelChallenge)
// 지속시간(turns)과 공포의 사기 드레인은 "다음달" 버튼 핸들러에서
// StatusEffects.tickAllArmyStatus()로 매 턴 한 번씩만 처리된다([전투]를 몇 번
// 누르든 턴 안에서는 소모되지 않는다).
function strategySuccessChance(deputyGrade, enemyGrade) {
  const diff = GRADE_RANK[enemyGrade] - GRADE_RANK[deputyGrade]; // 양수면 내 책사가 우위
  return Math.max(10, Math.min(90, 50 + 10 * diff));
}
function chanceDescription(chance) {
  if (chance >= 70) return '높은 확률로';
  if (chance < 40) return '낮은 확률로';
  return '일정한 확률로';
}

function genericStrategyChance(id, deputy) {
  if (StatusEffects.isConfused(id)) return 100;
  const grade = shiftGrade(gradeFor(deputy.stats.int, JIRYEOK_GRADES), StatusEffects.gradeBoostAmount(deputy.id));
  const baseChance = strategySuccessChance(grade, enemyJiryeokGrade(ROSTER[id]));
  return Math.max(0, Math.min(100, baseChance * StatusEffects.stratSuccessMult(deputy.id)));
}

function genericStrategyLabel(id, deputy) {
  const label = '기본 계책 (적 공격력 약화)';
  return id ? `${label} · ${chanceDescription(genericStrategyChance(id, deputy))} 성공` : label;
}

// 이름 붙은 책략이 아직 없는 책사가 쓰는 범용 책략.
function castGenericStrategy(id, ctx, deputy) {
  const rd = ROSTER[id];
  const chance = genericStrategyChance(id, deputy);
  const roll = Math.random() * 100;
  if (roll < chance) {
    Dialogue.show([{ speaker: deputy.name, text: '계책이 통했습니다! 적진이 크게 흔들리고 있습니다.' }], () => {
      const hadLock = !!GameState.warLocks[warLockKey(id, ctx.commanderId)];
      const lock = getWarLock(id, ctx, hadLock ? undefined : 70);
      if (hadLock) lock.enemyHit = Math.max(1, Math.round(lock.enemyHit * 0.7));
      toast(`${rd.name}의 다음 공격력이 크게 약해졌다.`);
      openWarCommandMenu(id);
    });
  } else {
    Dialogue.show([{ speaker: deputy.name, text: '송구합니다, 적이 계책을 미리 간파한 듯합니다...' }], () => {
      toast('책략이 실패했다.');
      openWarCommandMenu(id);
    });
  }
}

// ---- 군세(army) 통합 ----
// "군세"는 { commanderId, deputy, generals, troop, rice } 하나의 모양으로
// 통일한다. 플레이어 군세는 원래대로 GameState.army/allyArmy 객체를 그대로
// 쓰고(기존 코드가 다 이 객체를 직접 참조하므로 손대지 않는다), 적은 처음
// 필요해지는 순간(전투 개시) rd.army에 "편성"해서 붙여준다 - troop/rice/
// deputy/generals는 getter/setter로 rd.troop/rd.rice/rd.deputy/rd.generals를
// 그대로 가리키는 프록시라, 지도 표시·데미지 계산 등 rd.troop을 직접 읽는
// 기존 코드는 전혀 손대지 않아도 항상 같은 값을 본다. 이 덕분에 책략
// 효과들이 "상대가 플레이어냐 적이냐"를 가리지 않고 armyFor(id) 하나로
// 병력/군량/부장을 다룰 수 있다.
function playerArmies() {
  if (stage === 'chapter3_sopae') {
    const scene = GameState.flags.sopaeChapter3;
    return [GameState.army,...Object.values(scene?.support ?? {}),...Object.values(isSopaeSiege() ? scene.story : {})]
      .filter(army=>army && !scene?.withdrawn?.includes(army.commanderId));
  }
  return [GameState.army, GameState.allyArmy, ...Object.values(GameState.flags.nangyaSupportArmies || {})].filter(Boolean);
}
function playerArmyFor(id) { return playerArmies().find(army => army.commanderId === id); }
// 관우군/유비군의 역할이 끝나면(미션 완료든, 더는 그 군세를 쓰지 않는
// 지도/장면으로 넘어가든) 남은 병력·군량을 세력 자원(GameState.resources)
// 으로 돌려주고 그 군세 슬롯을 비운다. 새로 "군세의 임무가 끝나는" 지점을
// 만들 때는 항상 이 함수를 거쳐야 한다 - 안 그러면 병력이 군세 객체 안에
// 갇힌 채 조용히 사라진다(예: 예전엔 호로관을 평정한 뒤 관우군에 남은
// 병력이 챕터1 엔딩까지 계속 방치되다 사라졌다).
function dissolveArmy(field, slots = GameState, {refund:refundResources = true} = {}) {
  const army = slots[field];
  if (!army) return;
  const refund = { troop: army.troop, rice: army.rice };
  // 궁병/기병으로 편성했던 만큼의 활/군마도 같이 돌려준다 - 전투로 병력이
  // 줄었으면 남은 병력 수만큼만(활/군마도 병사와 1:1로 같이 소모되므로).
  if (army.unitType === 'archer') refund.bow = army.troop;
  else if (army.unitType === 'cavalry') refund.horse = army.troop;
  if (refundResources) GameState.addResource(refund);
  for (const id of [army.commanderId, army.deputy].filter(Boolean)) {
    StatusEffects.clearArmyStatus(id);
    StatusEffects.unlinkChain(id);
  }
  slots[field] = null;
}

// ---------------- 병종(보병/궁병/기병) ----------------
// 군세 편성창에서 고른 unitType을 army 객체에 그대로 저장해두고(기본값
// 'infantry'), 전투 산식(사거리/상성)과 지도 이동(기병 기동력)이 이 값 하나로
// 전부 갈라진다. 적 군세는 아직 병종을 배정하지 않아 전부 보병 취급이지만,
// 나중에 ROSTER 데이터에 unitType을 넣어주기만 하면 이 시스템이 그대로 반응한다.
const UNIT_TYPE_NAMES = { infantry: '보병', archer: '궁병', cavalry: '기병' };
// 가위바위보 상성: 보병이 궁병을, 궁병이 기병을, 기병이 보병을 이긴다.
const UNIT_TYPE_BEATS = { infantry: 'archer', archer: 'cavalry', cavalry: 'infantry' };
function unitTypeOf(army) { return (army && army.unitType) || 'infantry'; }
// 궁병은 기본 사거리 2(인접칸+1칸 더) - 벽력거/야습처럼 책략이 임시로 사거리를
// 늘려주면(rangeOverride) 그 값을 우선한다.
function armyAttackRange(commanderId, army) {
  const override = StatusEffects.rangeOverride(commanderId);
  if (override) return override;
  return unitTypeOf(army) === 'archer' ? (sopaeStanding(commanderId)?.kind === 'wall' ? 4 : 2) : 1;
}
// 우세 상성이면 주는피해 +15%, 열세 상성이면 -5%(그만큼 상대가 덜 맞는 셈) -
// 응변진(forceTypeAdvantage)/철벽수성(ignoreTypeDisadvantage)이 이 결과를 덮어쓴다.
function unitTypeDamageMult(attackerId, defenderId, attackerType, defenderType) {
  if (StatusEffects.hasStatus(attackerId, 'forceTypeAdvantage')) return 1.15;
  let mult = 1;
  if (UNIT_TYPE_BEATS[attackerType] === defenderType) mult = 1.15;
  else if (UNIT_TYPE_BEATS[defenderType] === attackerType) mult = 0.95;
  if (mult === 0.95 && StatusEffects.hasStatus(attackerId, 'ignoreTypeDisadvantage')) return 1;
  if (mult === 1.15 && StatusEffects.hasStatus(defenderId, 'ignoreTypeDisadvantage')) return 1;
  return mult;
}
// 기병은 보병보다 기동력이 1.5배(2 행동력에 3칸) - 타일당 소모 행동력에
// 곱하는 배율이므로 2/3을 곱한다. mapview.js의 tryMove/computeAiPath가 쓴다.
function unitTypeMoveCostMult(commanderId) {
  return unitTypeOf(armyFor(commanderId)) === 'cavalry' ? (2 / 3) : 1;
}
function composeEnemyArmy(rd) {
  ensureEnemyRice(rd);
  return {
    commanderId: rd.id,
    get unitType() { return rd.unitType; },
    get deputy() { return rd.deputy || null; },
    set deputy(v) { rd.deputy = v; },
    get generals() { return rd.generals || []; },
    set generals(v) { rd.generals = v; },
    get troop() { return rd.troop; },
    set troop(v) { rd.troop = v; },
    get rice() { return rd.rice; },
    set rice(v) { rd.rice = v; },
  };
}
function armyFor(commanderId) {
  const found = playerArmyFor(commanderId);
  if (found) return found;
  const rd = ROSTER[commanderId];
  if (!rd) return null;
  if (!rd.army) rd.army = composeEnemyArmy(rd);
  return rd.army;
}
function isPlayerSide(commanderId) { return StatusEffects.isPlayerCommander(commanderId); }
// 사기(morale) 조회 - 플레이어 쪽은 GameState.morale 하나를 관우군/유비군이
// 같이 쓰고, 적은 각자 rd.morale을 따로 갖는다.
function moraleOf(id) {
  if (isSopaeSiege() && isPlayerSide(id)) return armyFor(id).morale ?? 100;
  return isPlayerSide(id) ? (GameState.morale != null ? GameState.morale : 100) : (ROSTER[id].morale != null ? ROSTER[id].morale : 100);
}
// 사기는 "군세 하나하나"가 아니라 "진영 하나"가 공유하는 값이다(플레이어
// 쪽 여러 군세는 GameState.morale 하나를 같이 쓴다) - 그래서 여러 id에
// 그대로 반복 적용하면 플레이어 쪽에서 중복 적용되는 버그가 생긴다.
// amount는 changeMorale과 같은 부호(양수=상승)로 받는다.
function boostSideMorale(ids, amount) {
  if (isSopaeSiege()) { ids.forEach(id=>StatusEffects.drainMorale(id,-amount)); return; }
  if (ids.some(isPlayerSide)) GameState.changeMorale(amount);
  ids.filter((id) => !isPlayerSide(id)).forEach((id) => StatusEffects.drainMorale(id, -amount));
}
// 사기 "조회/조건 판정"이 필요한 반복(적 전체 중 사기 50 이하만 혼란 등)에서도
// 같은 진영을 여러 번 세지 않도록, 플레이어 쪽이 섞여 있으면 대표 1개만 남긴다.
function dedupeByMoralePool(ids) {
  if (isSopaeSiege()) return [...new Set(ids)];
  let sawPlayerSide = false;
  const out = [];
  for (const id of ids) {
    if (isPlayerSide(id)) { if (sawPlayerSide) continue; sawPlayerSide = true; }
    out.push(id);
  }
  return out;
}

// ---- 이름 붙은 책략(S~D급) ----
// "적 전체/아군 전체"는 지금 전장(현재 지도) 안에 있는 군세 전체를 뜻한다 -
// 회남 벌판처럼 아군이 관우군+유비군 둘 다 있으면 둘 다, 적이 원술 진영
// 전부면 그 전부가 대상이다. 여러 군세를 동시에 편성/조작하는 구조를 그대로
// 반영한다(main.js가 "플레이어 군세는 1개"라고 가정하지 않도록 - playerArmies()
// 하나만 고치면 나중에 세 번째 군세 슬롯이 생겨도 전부 따라간다).
// 아래 두 함수는 "플레이어 시점" 원시 함수이고, 실제 책략 효과들은 대부분
// 그 아래의 caster 상대적인 alliesOf/enemiesOf/alliedCastersOf를 쓴다 -
// 적이 캐스터일 때는 "아군"과 "적"이 서로 뒤집혀야 하기 때문이다.
function alliesInScene() { return playerArmies().map((a) => a.commanderId); }
// 사령관뿐 아니라 부장(책사)까지 포함 - 신풍처럼 "아군 전체 지력 상승" 같은
// 효과가 그 책사 본인의 책략 성공률에도 실제로 반영되게 하기 위함.
function alliedCasterIds() {
  const ids = [];
  playerArmies().forEach((a) => { ids.push(a.commanderId); if (a.deputy) ids.push(a.deputy); });
  return [...new Set(ids)];
}
function enemiesInScene() {
  return MapView.liveNpcIds.filter((nid) => { const r = ROSTER[nid]; return r?.kind === 'enemy' && !isPlayerSide(nid) && (stage !== 'bogyang' || !!bogyangUnits()[nid]); });
}
function enemyCasterIds() {
  const ids = [];
  enemiesInScene().forEach((eid) => { ids.push(eid); const rd = ROSTER[eid]; if (rd.deputy) ids.push(rd.deputy); });
  return [...new Set(ids)];
}
// caster가 플레이어 쪽이면 원래 뜻 그대로, 적 쪽이면 뒤집는다 - 이제 모든
// 책략 효과가 "내 편/상대 편"을 이 두 함수로만 물어보면 캐스터가 어느
// 쪽이든 똑같이 동작한다.
function alliesOf(casterId) { return isPlayerSide(casterId) ? alliesInScene() : enemiesInScene(); }
function enemiesOf(casterId) { return isPlayerSide(casterId) ? enemiesInScene() : alliesInScene(); }
function alliedCastersOf(casterId) { return isPlayerSide(casterId) ? alliedCasterIds() : enemyCasterIds(); }
function npcMapPos(id) {
  if (MapView.currentMapId === 'warmap') return MapView.npcPos(id);
  const mapSpec = MAPS[MapView.currentMapId];
  const n = mapSpec && mapSpec.npcs.find((x) => x.id === id);
  return n ? { x: n.x, y: n.y } : null;
}
function tileDist(a, b) {
  return (a && b) ? Math.abs(a.x - b.x) + Math.abs(a.y - b.y) : Infinity;
}
// 사거리(공격 가능 거리) 판정 전용 - 실제 대각선 길이(유클리드 거리)로
// 잰다. 보병/기병(range=1)은 대각선 한 칸이 루트2(≈1.414)라 사거리 1
// 밖이라 십자 모양(상하좌우 4칸)만 닿고, 궁병(range=2)은 대각선 한 칸이
// 사거리 안(1.414<=2)이라 인접 8칸 + 상하좌우 2칸의 마름모꼴이 된다.
// 맨해튼/체스판 거리로는 이 두 모양을 하나의 공식으로 동시에 만족시킬
// 수 없다(맨해튼은 보병 사거리에서 대각선을 과대평가하고, 체스판 거리는
// 궁병 사거리를 5x5 정사각형까지 과대평가한다). 이동 소모량 계산은
// 이동이 4방향뿐이라 여전히 tileDist(맨해튼)를 그대로 쓴다.
function inAttackRange(a, b, range) {
  if (!a || !b) return false;
  const dx = a.x - b.x, dy = a.y - b.y;
  return dx * dx + dy * dy <= range * range;
}
// npcMapPos(id)는 지도 npc 목록에서만 찾으므로 문자 그대로의 조작 캐릭터
// (관우)는 못 찾는다 - 그쪽은 MapView.playerPos를 따로 봐야 한다. 궁병
// 사거리 판정(resolveArmyBattle)처럼 "관우군이든 유비군이든" 위치가
// 필요한 곳에서 이 함수 하나로 both를 처리한다.
function mapPosOf(id) {
  return id === GameState.mainHero ? MapView.playerPos : (isSopaeSiege() || stage === 'bogyang' || isNangyaBattle() || isSopaePass()) ? MapView.npcPos(id) : npcMapPos(id);
}
function shuffled(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
// "아군 1명"을 타겟으로 하는 책략(격려/견수 등)은 시전자 쪽 사령관에게
// 적용한다 - 아직 "여러 아군 중 하나를 직접 고르는" UI가 없어서, 그 전투를
// 치르고 있는 사령관으로 정한다. 예전에는 이걸 targetId(상대편)에서
// resolveWarArmy로 거꾸로 추측했는데, 그러면 "캐스터가 항상 플레이어"라고
// 가정하게 되어 적이 같은 책략을 쓰면 값이 꼬였다 - 이제는 호출부
// (castNamedStrategy/maybeEnemyCastsStrategy)가 caster의 사령관 id를 직접
// 알고 있으니 그걸 그대로 세 번째 인자(casterCommanderId)로 넘겨받는다.
// 이간계/반목처럼 "타겟 적이 인접한 다른 적을 공격하게" 만드는 책략의 공통
// 로직 - maxAttackers가 없으면(이간계) 인접한 적 전부, 있으면(반목) 그
// 수만큼만 무작위로 고른다. 서로 주고받는 피해는 기존 고정 데미지 산식
// (fixedHitDamage)을 그대로 재사용한다(일기토가 아닌 군세간 교전이므로).
// targetId와 "같은 편"(캐스터의 반대 편)인 다른 군세가 targetId를 공격하게
// 만든다 - pool은 enemiesOf(casterId)에서 구한다(캐스터가 적이면 이 pool은
// 플레이어 쪽이 된다). 플레이어 군세는 지도 위에 개별 좌표가 없어서(유비군은
// 별도 스프라이트가 없음) 인접 판정상 자연히 대상이 안 잡힐 수 있는데, 이는
// 실제 버그가 아니라 "플레이어 쪽엔 아직 걸 일이 없다"는 뜻이다.
function triggerEnemyInfighting(targetId, maxAttackers, casterId) {
  const positionOf = isSopaeSiege() ? mapPosOf : npcMapPos;
  const pos = positionOf(targetId);
  const pool = shuffled(enemiesOf(casterId).filter(eid=>eid !== targetId && tileDist(positionOf(eid),pos) <= 1));
  const attackers = maxAttackers ? pool.slice(0, maxAttackers) : pool;
  const target = armyFor(targetId);
  const targetName = ROSTER[targetId].name;
  if (!attackers.length) return `${targetName} 주변에 이간질할 다른 적이 없었다.`;
  const lines = attackers.map((eid) => {
    const other = armyFor(eid);
    const otherName = ROSTER[eid].name;
    const dmgToTarget = fixedHitDamage(other.troop, enemyArmyGrade(ROSTER[eid]), moraleOf(eid), false);
    const dmgToOther = fixedHitDamage(target.troop, enemyArmyGrade(ROSTER[targetId]), moraleOf(targetId), false);
    target.troop = Math.max(0, target.troop - dmgToTarget);
    other.troop = Math.max(0, other.troop - dmgToOther);
    return `${otherName}이(가) ${targetName}을(를) 공격해 서로 ${dmgToTarget}/${dmgToOther}명의 피해를 주고받았다`;
  });
  return lines.join('. ') + '.';
}

// S급은 "전투당(그 전장 씬) 1회", A급은 "이번 달 1회" - B~D급은 별도 제한이
// 명시되지 않아 자유롭게 쓸 수 있다(행동력 소모로만 자연히 제한됨). 허보만
// 예외로 "전투중 1회"라 S급과 같은 씬 단위 제한을 쓴다.
const SCENE_LIMITED_OVERRIDE = new Set(['heobo']);
function strategyIsUsable(sid, casterId = activeCommanderId || GameState.mainHero) {
  const key = isSopaeSiege() ? `${isPlayerSide(casterId) ? 'ally' : 'enemy'}:${sid}` : sid;
  const grade = STRATEGIES[sid].grade;
  if (grade === 'S' || SCENE_LIMITED_OVERRIDE.has(sid)) return StatusEffects.canUseThisScene(key);
  if (grade === 'A') return StatusEffects.canUseThisMonth(key);
  return true;
}
function markStrategyUsed(sid, casterId = activeCommanderId || GameState.mainHero) {
  const key = isSopaeSiege() ? `${isPlayerSide(casterId) ? 'ally' : 'enemy'}:${sid}` : sid;
  const grade = STRATEGIES[sid].grade;
  if (grade === 'S' || SCENE_LIMITED_OVERRIDE.has(sid)) StatusEffects.markUsedThisScene(key);
  else if (grade === 'A') StatusEffects.markUsedThisMonth(key);
}

// 각 책략의 실제 효과 구현. (targetId, deputyId) -> 결과 서술 문자열(내레이션에 씀).
// 여기 없으면 castGenericStrategy(범용 약화 책략)로 대신 나간다.
// 아래 모든 효과는 caster가 플레이어든 적이든 동일하게 동작한다 - "아군/적"은
// alliesOf(casterId)/enemiesOf(casterId)로, 병력·군량은 armyFor(id)로,
// 사기는 moraleOf/boostSideMorale로 조회·적용해서 어느 쪽이 캐스터인지
// 하드코딩하지 않는다.
const STRATEGY_EFFECTS = {
  // ---- S급 ----
  sinpung(targetId, deputyId, casterId) {
    alliedCastersOf(casterId).forEach((aid) => StatusEffects.applyArmyStatus(aid, 'gradeBoost', { turns: 5, magnitude: 1 }));
    boostSideMorale(enemiesOf(casterId), -20);
    return '아군 전체의 무력과 지력이 크게 오르고, 적 전체가 크게 동요했다.';
  },
  sinhwagye(targetId) {
    const target = ROSTER[targetId];
    const pos = mapPosOf(targetId);
    const boosted = StatusEffects.isConfused(targetId) ||
      StatusEffects.fireTilesForMap(MapView.currentMapId).some((t) => pos && t.x === pos.x && t.y === pos.y);
    if (pos) StatusEffects.igniteTile(MapView.currentMapId, pos.x, pos.y, { dps: boosted ? 300 : 200, ticks: 3 });
    return `${target.name}의 진영에 불길이 치솟았다${boosted ? ' (이미 혼란/화염 상태라 피해가 50% 더 커졌다)' : ''}.`;
  },
  sipmyeonmaebok(targetId, deputyId, casterId) {
    const enemies = enemiesOf(casterId);
    enemies.forEach((eid) => {
      const a = armyFor(eid);
      a.troop = Math.max(0, Math.round(a.troop * 0.8));
      StatusEffects.applyArmyStatus(eid, 'apMult', { turns: 2, magnitude: 0.5 });
    });
    const confused = shuffled(enemies).slice(0, 2);
    confused.forEach((eid) => StatusEffects.applyArmyStatus(eid, 'confuse', { turns: 3 }));
    return `적 전체가 큰 피해를 입고 행동이 크게 굼떠졌으며, ${confused.map((eid) => ROSTER[eid].name).join(', ') || '일부'}의 군세가 혼란에 빠졌다.`;
  },
  isagyeollyu(targetId, deputyId, casterId) {
    enemiesOf(casterId).forEach((eid) => {
      const a = armyFor(eid);
      a.troop = Math.max(0, Math.round(a.troop * 0.8));
      StatusEffects.applyArmyStatus(eid, 'apMult', { turns: 5, magnitude: 0.5 });
      StatusEffects.applyArmyStatus(eid, 'moveCostMult', { turns: 5, magnitude: 2 });
    });
    return '적 전체가 큰 피해를 입고, 앞으로 한동안 움직임이 크게 둔해졌다.';
  },
  gyeonbyeokgeosu(targetId, deputyId, casterId) {
    alliedCastersOf(casterId).forEach((aid) => StatusEffects.applyArmyStatus(aid, 'dmgTakenMult', { turns: 3, magnitude: 0.7 }));
    enemiesOf(casterId).forEach((eid) => {
      StatusEffects.applyArmyStatus(eid, 'stratSuccessMult', { turns: 3, magnitude: 0.5 });
      StatusEffects.applyArmyStatus(eid, 'moveMoraleCost', { turns: 3, magnitude: 1 });
    });
    return '아군 전체가 굳게 방비를 갖췄다. 적이 섣불리 움직이면 사기가 떨어질 것이다.';
  },
  jeonggunsuseup(targetId, deputyId, casterId) {
    alliesOf(casterId).forEach((aid) => {
      const a = armyFor(aid);
      const maxTroop = armyMaxTroop(ROSTER[aid]);
      a.troop = Math.min(maxTroop, Math.round(a.troop * 1.4));
      StatusEffects.clearArmyStatus(aid);
    });
    return '아군 군세 전원이 병력을 크게 수습하고, 온갖 이상 상태에서 벗어났다.';
  },

  // ---- A급 ----
  palmungeumswaejin(targetId, deputyId, casterId) {
    const positionOf = isSopaeSiege() ? mapPosOf : npcMapPos;
    const pos = positionOf(targetId);
    const affected = enemiesOf(casterId).filter(eid=>tileDist(positionOf(eid),pos) <= 3);
    affected.forEach((eid) => {
      StatusEffects.applyArmyStatus(eid, 'gradeBoost', { turns: 3, magnitude: -1 });
      StatusEffects.applyArmyStatus(eid, 'stratSuccessMult', { turns: 3, magnitude: 0.5 });
    });
    return `${ROSTER[targetId].name} 주변 적 군세 ${affected.length}개의 기세와 계책이 크게 꺾였다.`;
  },
  yeonhwangye(targetId, deputyId, casterId) {
    const chained = enemiesOf(casterId).slice(0, 5);
    if (chained.length >= 2) StatusEffects.linkChain(chained, 0.3, isSopaeSiege() ? 3 : undefined);
    return `적 군세 ${chained.length}개가 쇠사슬로 묶여 서로의 피해를 나눠 받게 되었다.`;
  },
  // 인접한 적 "전부"가 대상 - 반목(B급)은 같은 로직에서 1명만 고른다.
  igangye(targetId, deputyId, casterId) { return triggerEnemyInfighting(targetId, null, casterId); },
  ildaeilro(targetId, deputyId, casterId) {
    alliesOf(casterId).forEach((aid) => {
      StatusEffects.applyArmyStatus(aid, 'evade', { turns: 1, magnitude: 0.5 });
      StatusEffects.applyArmyStatus(aid, 'dmgDealtMult', { turns: 1, magnitude: 1.5 });
    });
    return '아군 전체가 회피 태세에 들어갔다. 회피에 성공하면 다음 공격이 더욱 매서워질 것이다.';
  },
  baesujin(targetId, deputyId, casterId) {
    alliesOf(casterId).forEach((aid) => {
      const morale = moraleOf(aid);
      const lowMoraleBoost = Math.max(1, 100 / Math.max(1, morale));
      StatusEffects.applyArmyStatus(aid, 'dmgDealtMult', { turns: 3, magnitude: 1.2 * lowMoraleBoost });
      StatusEffects.applyArmyStatus(aid, 'dmgTakenMult', { turns: 3, magnitude: 1.1 });
    });
    return '아군이 물러설 곳 없는 배수진을 쳤다. 사기가 낮을수록 오히려 더 거세게 맞받아칠 것이다.';
  },
  gunsimjangak(targetId, deputyId, casterId) {
    const allies = alliesOf(casterId);
    allies.forEach((aid) => {
      StatusEffects.clearArmyStatus(aid, 'confuse');
      StatusEffects.clearArmyStatus(aid, 'fear');
      StatusEffects.clearArmyStatus(aid, 'taunt');
      StatusEffects.applyArmyStatus(aid, 'immune', { turns: 3 });
    });
    boostSideMorale(allies, 40);
    return '아군 전체의 사기가 크게 오르고, 혼란·공포·도발에서 벗어나 당분간 그 어떤 것도 통하지 않게 되었다.';
  },

  // ---- B급 ----
  // (철벽수성/벽력거의 성·요새 타일 관련 절반은 성벽 내구도 시스템이 아직
  // 없어 병종 관련 부분만 구현했다.)
  // 반계/간파/책략봉쇄는 자기 자신(또는 상대)에게 상태를 걸어두는 것 자체는
  // 여기서 바로 끝나고, 실제 "무효화/반사/차단"은 그 상태를 확인하는
  // applyStrategyEffect(다음 책략이 걸릴 때 항상 거치는 관문 - main.js
  // castNamedStrategy/maybeEnemyCastsStrategy 양쪽 다 이 함수를 통해서만
  // STRATEGY_EFFECTS를 부른다)와 attemptStrategy/maybeEnemyCastsStrategy의
  // stratBlocked 확인에서 처리된다.
  bangye(targetId, deputyId, casterId) {
    StatusEffects.applyArmyStatus(casterId, 'bangye', { turns: 3 });
    return '다음에 아군에게 걸려오는 적의 책략을 그대로 되돌려줄 준비를 마쳤다.';
  },
  ganpa(targetId, deputyId, casterId) {
    StatusEffects.applyArmyStatus(casterId, 'ganpa', { turns: 2 });
    return '앞으로 2턴간 적의 어떤 책략도 미리 꿰뚫어보고 피할 수 있게 되었다.';
  },
  eungbyeonjin(targetId, deputyId, casterId) {
    StatusEffects.applyArmyStatus(casterId, 'forceTypeAdvantage', { turns: 3 });
    return '아군 진형이 상대 병종에 맞춰 즉각 바뀌어, 당분간 병종 상성에서 반드시 우위를 점한다.';
  },
  cheolbyeoksuseong(targetId, deputyId, casterId) {
    StatusEffects.applyArmyStatus(casterId, 'ignoreTypeDisadvantage', { turns: 3 });
    return '아군이 철벽같이 수비 태세를 갖춰, 당분간 병종 상성 불리를 받지 않는다.';
  },
  byeokryeokgeo(targetId, deputyId, casterId) {
    if (unitTypeOf(armyFor(casterId)) !== 'archer') return '궁병 군세가 아니라 벽력거를 배치할 수 없었다.';
    if (isSopaeSiege()) StatusEffects.applyArmyStatus(casterId,'sopaeArtillery',{turns:1});
    StatusEffects.applyArmyStatus(casterId, 'rangeOverride', { turns: 1, magnitude: 10 });
    StatusEffects.applyArmyStatus(casterId, 'dmgDealtMult', { turns: 1, magnitude: 1.3 });
    return '벽력거를 배치해 사거리가 크게 늘고, 다음 공격의 위력도 크게 강해졌다.';
  },
  yaseup(targetId, deputyId, casterId) {
    StatusEffects.applyArmyStatus(casterId, 'rangeOverride', { turns: 1, magnitude: 5 });
    StatusEffects.applyArmyStatus(targetId, 'noCounter', { turns: 1 });
    return `야습을 감행해 다음 공격은 병종에 상관없이 5칸까지 닿으며, ${ROSTER[targetId].name}은(는) 반격하지 못할 것이다.`;
  },
  // 퇴로봉쇄: [전투]의 "적 격파" 분기에는 guaranteedCapture를 확인해 포획을
  // 강제하도록 연결해뒀지만, "플레이어가 격파당하는" 분기에는 대응하는
  // 포획 판정 자체가 없다(그런 개념 자체가 아직 없음) - 그래서 적이 이걸
  // 플레이어에게 걸어도 위험하지 않고, 그냥 아직은 효과가 없을 뿐이다.
  toerobongswae(targetId) {
    StatusEffects.applyArmyStatus(targetId, 'guaranteedCapture', { turns: 2 });
    return `${ROSTER[targetId].name}의 퇴로를 끊었다. 2턴 안에 무너뜨리면 반드시 포박할 수 있을 것이다.`;
  },
  heosiljeonhwan(targetId, deputyId, casterId) {
    const BUFF_TYPES = ['dmgDealtMult', 'dmgTakenMult', 'gradeBoost', 'evade', 'immune', 'apMult', 'moveCostMult', 'stratSuccessMult', 'moveMoraleCost'];
    const stolen = StatusEffects.activeStatuses(targetId).filter((s) => BUFF_TYPES.includes(s.type));
    stolen.forEach((s) => {
      StatusEffects.applyArmyStatus(casterId, s.type, { turns: s.turnsLeft, magnitude: s.magnitude, untilUsed: s.untilUsed });
      StatusEffects.clearArmyStatus(targetId, s.type);
    });
    return stolen.length
      ? `${ROSTER[targetId].name}의 버프를 모두 빼앗아 아군에게 옮겨왔다.`
      : `${ROSTER[targetId].name}에게는 빼앗을 버프가 없었다.`;
  },
  yueonbieo(targetId, deputyId, casterId) {
    const enemies = enemiesOf(casterId);
    boostSideMorale(enemies, -10);
    const confused = [];
    dedupeByMoralePool(enemies).forEach((eid) => {
      if (moraleOf(eid) <= 50) {
        // 사기 풀을 공유하는 쪽(플레이어 쪽)이면 그 풀의 모든 군세에 함께 건다.
        (isPlayerSide(eid) ? enemies.filter(isPlayerSide) : [eid]).forEach((id) => StatusEffects.applyArmyStatus(id, 'confuse', { turns: 2 }));
        confused.push(ROSTER[eid].name);
      }
    });
    return `적 전체의 사기가 크게 흔들렸다${confused.length ? `. ${confused.join(', ')}의 군세가 혼란에 빠졌다` : ''}.`;
  },
  gongsimgye(targetId, deputyId, casterId) {
    const enemies = enemiesOf(casterId);
    boostSideMorale(enemies, -10);
    const fled = [];
    dedupeByMoralePool(enemies).forEach((eid) => {
      if (moraleOf(eid) <= 20 && !isPlayerSide(eid)) { // 플레이어 쪽 퇴각(패주) 개념은 아직 없다
        GameState.npcStatus[eid] = 'fled';
        MapView.removeNpc(eid);
        fled.push(ROSTER[eid].name);
      }
    });
    return `적 전체의 사기가 크게 흔들렸다${fled.length ? `. ${fled.join(', ')}의 군세는 그대로 퇴각했다` : ''}.`;
  },
  gomu(targetId, deputyId, casterId) {
    boostSideMorale(alliesOf(casterId), 20);
    return '아군 전체의 사기가 크게 올랐다.';
  },
  // 반목: 이간계와 같은 로직이지만 인접한 적 1명만 무작위로 고른다.
  banmok(targetId, deputyId, casterId) { return triggerEnemyInfighting(targetId, 1, casterId); },
  heobo(targetId) {
    const target = ROSTER[targetId];
    // 플레이어 쪽엔 "지도에서 퇴각시킨다"는 개념 자체가 없다(포획과 마찬가지로
    // 아직 플레이어가 패배하는 경로가 안 만들어져 있음) - 적이 이걸 걸어도
    // 안전하게 아무 일도 없을 뿐, 위험하지 않다.
    if (isPlayerSide(targetId)) return `${target.name}이(가) 겁을 먹었지만, 물러날 곳이 없어 그 자리를 지켰다.`;
    GameState.npcStatus[targetId] = 'fled';
    MapView.removeNpc(targetId);
    return `${target.name}의 군세가 겁을 먹고 그대로 퇴각했다.`;
  },
  gullyangbogeup(targetId, deputyId, casterId) {
    alliesOf(casterId).forEach((aid) => { const a = armyFor(aid); a.rice = Math.round(a.rice * 1.5); });
    return '아군 군세의 군량이 크게 늘었다.';
  },
  gullyangchadan(targetId) {
    const a = armyFor(targetId);
    a.rice = Math.max(0, Math.round(a.rice * 0.7));
    return `${ROSTER[targetId].name}의 군량 보급로를 끊어 군량이 크게 줄었다.`;
  },
  uibyeongmojip(targetId, deputyId, casterId) {
    const a = armyFor(casterId);
    const maxTroop = armyMaxTroop(ROSTER[casterId]);
    a.troop = Math.min(maxTroop, Math.round(a.troop * 1.2));
    boostSideMorale([casterId], 10);
    return '의병이 모여들어 병력이 늘고 사기도 올랐다.';
  },

  // ---- C급 ----
  chaeryakbongswae(targetId, deputyId, casterId) {
    StatusEffects.applyArmyStatus(targetId, 'stratBlocked', { turns: 2 });
    return `${ROSTER[targetId].name}의 책사를 옭아매, 앞으로 2턴간 책략을 쓰지 못하게 되었다.`;
  },
  yeonnojihwi(targetId, deputyId, casterId) {
    if (unitTypeOf(armyFor(casterId)) !== 'archer') return '궁병 군세가 아니라 연노를 갖출 수 없었다.';
    StatusEffects.applyArmyStatus(casterId, 'doubleAttack', { turns: 1 });
    return '연노를 갖춰 다음 궁병 공격이 두 번 발동될 것이다.';
  },
  giseup(targetId, deputyId, casterId) {
    StatusEffects.applyArmyStatus(casterId, 'forceFirstStrike', { turns: 1 });
    StatusEffects.applyArmyStatus(targetId, 'apMult', { turns: 2, magnitude: 0.5 });
    return `다음 교전에서 아군이 반드시 선제공격하며, ${ROSTER[targetId].name}의 행동력이 크게 줄었다.`;
  },
  sugong(targetId) {
    StatusEffects.applyArmyStatus(targetId, 'apMult', { turns: 3, magnitude: 0.7 });
    StatusEffects.applyArmyStatus(targetId, 'moveCostMult', { turns: 3, magnitude: 1.5 });
    return `${ROSTER[targetId].name}의 진영에 물난리가 나 움직임이 크게 둔해졌다.`;
  },
  hwagong(targetId) {
    const pos = mapPosOf(targetId);
    if (pos) StatusEffects.igniteTile(MapView.currentMapId, pos.x, pos.y, {});
    return `${ROSTER[targetId].name}의 진영에 불을 놓았다.`;
  },
  hollan(targetId, deputyId) {
    StatusEffects.applyArmyStatus(targetId, 'confuse', { turns: 2, sourceId: deputyId });
    return `${ROSTER[targetId].name}의 군세가 혼란에 빠졌다.`;
  },
  dobal(targetId, deputyId, casterId) {
    StatusEffects.applyArmyStatus(targetId, 'taunt', { turns: 2, sourceId: isSopaeSiege() ? casterId : deputyId });
    return `${ROSTER[targetId].name}의 군세가 도발에 넘어갔다.`;
  },
  heojangseongse(targetId, deputyId) {
    StatusEffects.applyArmyStatus(targetId, 'fear', { turns: 2, sourceId: deputyId });
    return `${ROSTER[targetId].name}의 군세가 공포에 질렸다.`;
  },
  // 매복: "다음 턴 공격"은 다음달이 아니라 다음 [전투] 교전 1회를 뜻해서,
  // resolveArmyBattle에서 실제로 반격을 막은 순간 즉시 소모(clear)된다.
  maebok(targetId) {
    StatusEffects.applyArmyStatus(targetId, 'noCounter', { turns: 1, untilUsed:true });
    return `${ROSTER[targetId].name}의 군세 배후에 매복했다. 다음 공격에는 반격당하지 않을 것이다.`;
  },
  gyeongryeo(targetId, deputyId, casterId) {
    StatusEffects.applyArmyStatus(casterId, 'dmgDealtMult', { turns: 2, magnitude: 1.1 });
    boostSideMorale([casterId], 15);
    return '아군의 사기가 오르고 다음 공격이 더 매서워질 것이다.';
  },
  gyeonsu(targetId, deputyId, casterId) {
    StatusEffects.applyArmyStatus(casterId, 'dmgTakenMult', { turns: 2, magnitude: 0.65 });
    return '아군의 방어 태세가 크게 강화되었다.';
  },
  wibo(targetId) {
    StatusEffects.applyArmyStatus(targetId, 'dmgDealtMult', { turns: 3, magnitude: 0.85 });
    StatusEffects.applyArmyStatus(targetId, 'stratSuccessMult', { turns: 3, magnitude: 0.85 });
    return `${ROSTER[targetId].name}의 공격력과 지략이 둔해졌다.`;
  },
  chiryo(targetId, deputyId, casterId) {
    alliesOf(casterId).forEach((aid) => {
      const a = armyFor(aid);
      const maxTroop = armyMaxTroop(ROSTER[aid]);
      a.troop = Math.min(maxTroop, Math.round(a.troop * 1.1));
    });
    return '아군이 병력을 수습했다.';
  },
  seondong(targetId) {
    const a = armyFor(targetId);
    a.troop = Math.max(0, Math.round(a.troop * 0.9));
    boostSideMorale([targetId], -10);
    return `${ROSTER[targetId].name}의 군세에서 동요가 일어나 병력이 줄고 사기가 떨어졌다.`;
  },
  // 질주: 플레이어는 행동력(GameState.ap)을 그 자리에서 즉시 늘려준다 - 적은
  // 이런 "당장 쓸 수 있는 포인트 자원" 개념이 없고 매달 계산되는 이동 예산
  // (apMult)만 있어서, 대신 그 예산에 1턴짜리 배율 버프를 걸어준다(다음
  // AI 이동에 바로 반영됨). 두 자원 모델 자체가 달라 완전히 같은 방식으로
  // 만들 수는 없지만, "이번 기회에 더 많이 움직인다"는 효과는 동일하다.
  jilju(targetId, deputyId, casterId) {
    if (isPlayerSide(casterId)) {
      const bonus = Math.round(effectiveApMax() * 0.5);
      if (isSopaeSiege() && casterId !== GameState.mainHero) GameState.allyAp += bonus;
      else GameState.ap += bonus;
      return `아군의 행동력이 즉시 ${bonus} 늘었다.`;
    }
    StatusEffects.applyArmyStatus(casterId, 'apMult', { turns: 1, magnitude: 1.5 });
    return `${ROSTER[casterId].name}의 군세가 크게 빨라졌다.`;
  },

  // ---- D급 ----
  gyeongmun(targetId, deputyId, casterId) {
    boostSideMorale(enemiesOf(casterId), -5);
    return '적 전체의 사기가 소폭 떨어졌다.';
  },
  eungwon(targetId, deputyId, casterId) {
    boostSideMorale([casterId], 10);
    return '아군의 사기가 소폭 올랐다.';
  },
  eunggeupcheochi(targetId, deputyId, casterId) {
    alliesOf(casterId).forEach((aid) => {
      const a = armyFor(aid);
      const maxTroop = armyMaxTroop(ROSTER[aid]);
      a.troop = Math.min(maxTroop, Math.round(a.troop * 1.05));
    });
    return '아군이 병력을 소폭 회복했다.';
  },
};

// 반계/간파처럼 "나에게 걸려오는 적 책략"에 반응하는 상태는 STRATEGY_EFFECTS를
// 직접 부르지 않고 항상 이 함수를 거쳐야 걸린다 - 플레이어 쪽(castNamedStrategy)과
// 적 AI 쪽(maybeEnemyCastsStrategy) 두 호출부 모두 이 함수 하나만 거치므로
// 어느 쪽이 캐스터든 대상의 방어 상태가 똑같이 확인된다. 책략봉쇄(stratBlocked)는
// "시전 자체를 막는" 효과라 이 함수보다 앞선 단계(attemptStrategy/
// maybeEnemyCastsStrategy가 애초에 시전을 시도하기 전)에서 따로 확인한다.
let strategyBannerTimer;
function showStrategyBanner({name, grade}) {
  const banner = document.getElementById('strategy-banner');
  const label = banner.firstElementChild;
  clearTimeout(strategyBannerTimer);
  banner.classList.add('hidden');
  banner.dataset.grade = grade;
  label.textContent = `[${name}]`;
  // 연달아 시전되더라도 새 책략의 등장 효과를 처음부터 재생한다.
  void banner.offsetWidth;
  banner.classList.remove('hidden');
  strategyBannerTimer = setTimeout(() => banner.classList.add('hidden'), 1500);
}

function applyStrategyEffect(sid, targetId, deputyId, casterId) {
  showStrategyBanner(STRATEGIES[sid]);
  if (StatusEffects.hasStatus(targetId, 'ganpa')) {
    return `${ROSTER[targetId].name}이(가) 계책을 미리 꿰뚫어보고 무효화했다!`;
  }
  if (StatusEffects.hasStatus(targetId, 'bangye')) {
    StatusEffects.clearArmyStatus(targetId, 'bangye');
    const reflected = STRATEGY_EFFECTS[sid](casterId, deputyId, targetId);
    return `${ROSTER[targetId].name}이(가) 반계로 계책을 그대로 되돌렸다! ${reflected}`;
  }
  return STRATEGY_EFFECTS[sid](targetId, deputyId, casterId);
}

function castNamedStrategy(sid, targetId, deputyId, casterCommanderId, engagementId = targetId) {
  const desc = applyStrategyEffect(sid, targetId, deputyId, casterCommanderId);
  markStrategyUsed(sid,casterCommanderId);
  Dialogue.show([{ speaker: ROSTER[deputyId].name, text: `${STRATEGIES[sid].name}!` }, { speaker: '내레이션', text: desc }], () => {
    updateHUD();
    // 허보/공심계처럼 대상이 그 자리에서 퇴각해버릴 수 있다 - 이미 지도에서
    // 사라진 상대에게는 다시 커맨드 메뉴를 띄우지 않는다(전투 종료/맵 클리어
    // 체크는 기존 퇴각 처리와 동일하게 넘긴다).
    if (stage === 'warmap') checkWarmapClear();
    if (isSopaeSiege() && checkSopaeBattle()) return;
    // 의병모집처럼 아군(자기 자신)을 대상으로 쓰는 책략은 targetId가 곧
    // casterCommanderId다 - 이 경우까지 그대로 openWarCommandMenu(targetId)를
    // 부르면 "유비 군세와 마주쳤다"는 메뉴가 뜨고, 여기서 [전투]를 고르면
    // resolveArmyBattle이 activeCommanderId(=유비 자신)로 유비군끼리
    // 싸우게 만드는 버그가 생긴다. 이 재오픈은 원래 "방금 책략을 쓴 그
    // 적과의 교전을 계속하라"는 뜻이므로 targetId가 실제 적일 때만 연다.
    if (engagementId !== casterCommanderId && MapView.liveNpcIds.includes(engagementId) && ROSTER[engagementId].kind === 'enemy') {
      openWarCommandMenu(engagementId);
    }
  });
}

function attemptStrategy(id) {
  const rd = ROSTER[id];
  const ctx = resolveWarArmy(rd);
  if (!ctx) { toast(`${rd.name}과(와) 싸우려면 먼저 맞설 군세를 편성해야 합니다.`); return; }
  const deputyId = ctx.army.deputy;
  const deputy = deputyId ? ROSTER[deputyId] : null;
  if (!deputy) {
    toast('책략을 쓰려면 군세 편성에서 책사를 부장으로 등용해야 합니다.');
    openWarCommandMenu(id);
    return;
  }
  if (StatusEffects.hasStatus(ctx.commanderId, 'stratBlocked')) {
    toast('책략봉쇄에 걸려 있어 지금은 책략을 쓸 수 없다.');
    openWarCommandMenu(id);
    return;
  }
  // 실제 효과가 구현된 책략 중, 지금 쓸 수 있는(전투당/월 1회 제한에 걸리지
  // 않은) 것만 골라 범용 책략과 함께 선택지로 보여준다.
  const castable = strategiesFor(deputyId).filter((sid) => STRATEGY_EFFECTS[sid] && strategyIsUsable(sid) &&
    (sid !== 'byeokryeokgeo' || !isSopaeSiege() || unitTypeOf(ctx.army) === 'archer'));
  const basic = () => {
    if (spendCombatAP(STRATEGY_AP_COST)) castGenericStrategy(id, ctx, deputy);
  };
  const options = castable.map((sid) => ({
    label: `${STRATEGIES[sid].name}(${STRATEGIES[sid].grade}급)`,
    cb: () => {
      if (!spendCombatAP(STRATEGY_AP_COST)) return;
      const target = STRATEGIES[sid].needsEnemy ? id : ctx.commanderId;
      castNamedStrategy(sid, target, deputyId, ctx.commanderId, id);
    },
  }));
  options.push({ label: genericStrategyLabel(id, deputy), cb: basic });
  options.push({ label: '그만두기', cb: () => {} });
  showChoice(`${deputy.name}의 책략 - 무엇을 쓰시겠습니까?`, options);
}

// 적을 직접 지정하지 않고 자기 군세만 클릭해 책략을 쓸 때, 적 대상 책략은
// 그 시점 사거리(궁병 2/보병·기병 1 등, armyAttackRange와 동일 기준) 안의
// 적 중 가장 가까운 하나를 자동으로 고른다.
function nearestEnemyInRange(commanderId) {
  const pos = mapPosOf(commanderId);
  const range = armyAttackRange(commanderId, armyFor(commanderId));
  const candidates = enemiesOf(commanderId).filter((eid) => inAttackRange(pos, mapPosOf(eid), range));
  if (!candidates.length) return null;
  candidates.sort((a, b) => {
    const da = mapPosOf(a), db = mapPosOf(b);
    return ((da.x - pos.x) ** 2 + (da.y - pos.y) ** 2) - ((db.x - pos.x) ** 2 + (db.y - pos.y) ** 2);
  });
  return candidates[0];
}

// 적을 직접 클릭하지 않고 "지금 행동 중인 내 군세 자신"을 클릭해도 책략을
// 쓸 수 있게 한다 - 의병모집/격려처럼 아군을 대상으로 하는 책략(strategies.js의
// needsEnemy가 없는 것들)은 적과 붙어있을 필요가 전혀 없다. 반대로 혼란/화공
// 처럼 적을 대상으로 하는 책략(needsEnemy:true)은 시전 순간 사거리 안의 적
// 중 가장 가까운 하나를 자동으로 골라 쓰고, 그런 적이 하나도 없으면
// "인접한 적이 없습니다"로 막는다 - AP는 실제로 시전이 이뤄질 때만 소모한다.
function attemptStrategySelf(commanderId) {
  if (!playerArmies().some((a) => a.commanderId === commanderId)) return;
  const army = armyFor(commanderId);
  const deputyId = army.deputy;
  const deputy = deputyId ? ROSTER[deputyId] : null;
  if (!deputy) {
    toast('책략을 쓰려면 군세 편성에서 책사를 부장으로 등용해야 합니다.');
    return;
  }
  if (StatusEffects.hasStatus(commanderId, 'stratBlocked')) {
    toast('책략봉쇄에 걸려 있어 지금은 책략을 쓸 수 없다.');
    return;
  }
  const withNearbyEnemy = (cb) => {
    const target = nearestEnemyInRange(commanderId);
    if (!target) { toast('인접한 적이 없습니다.'); return; }
    cb(target);
  };
  const castable = strategiesFor(deputyId).filter((sid) => STRATEGY_EFFECTS[sid] && strategyIsUsable(sid) &&
    (sid !== 'byeokryeokgeo' || !isSopaeSiege() || unitTypeOf(army) === 'archer'));
  const options = castable.map((sid) => ({
    label: `${STRATEGIES[sid].name}(${STRATEGIES[sid].grade}급)`,
    cb: () => {
      if (STRATEGIES[sid].needsEnemy) {
        withNearbyEnemy((target) => {
          if (!spendCombatAP(STRATEGY_AP_COST)) return;
          castNamedStrategy(sid, target, deputyId, commanderId);
        });
      } else {
        if (!spendCombatAP(STRATEGY_AP_COST)) return;
        castNamedStrategy(sid, commanderId, deputyId, commanderId);
      }
    },
  }));
  options.push({
    label: genericStrategyLabel(nearestEnemyInRange(commanderId), deputy),
    cb: () => withNearbyEnemy((target) => {
      if (!spendCombatAP(STRATEGY_AP_COST)) return;
      castGenericStrategy(target, { army, commanderId }, deputy);
    }),
  });
  options.push({ label: '그만두기', cb: () => {} });
  showChoice(`${deputy.name}의 책략 - 무엇을 쓰시겠습니까?`, options);
}

function warDuelAcceptance(id) {
  if (id === 'jangsun') return 0;
  if (StatusEffects.isTaunted(id)) return 100;
  const rd = ROSTER[id];
  const ctx = resolveWarArmy(rd);
  return duelAcceptChance(ctx?.army ? warArmyGrade(ctx) : 'D', enemyArmyGrade(rd));
}

function warDuelOption(commanderId, id) {
  if (isSopaePass() && id === SOPAE_PASS_WONSUL) return null;
  if (inAttackRange(mapPosOf(commanderId), mapPosOf(id), 1)) {
    const chance = warDuelAcceptance(id);
    const hint = chance ? `${chanceDescription(chance)} 수락` : '상대가 수락하지 않음';
    return { label:`일기토 (행동력 ${DUEL_AP_COST})`, hint, cb:() => attemptDuelChallenge(id) };
  }
  return null;
}

function attemptDuelChallenge(id) {
  const commanderId = (stage === 'bogyang' || isSopaePass()) && activeCommanderId === GameState.allyArmy?.commanderId
    ? activeCommanderId : GameState.mainHero;
  if (duelCurrentHp(commanderId) <= 0) { showDuelRecoveryNotice(commanderId); return; }
  const rd = ROSTER[id];
  if (!spendCombatAP(DUEL_AP_COST)) return;
  if (id === 'jangsun') { // 장순은 절대 일기토에 응하지 않는다 - 반드시 군세전투로 넘어간다
    Dialogue.show([{ speaker: rd.name, text: '흥, 필부의 결투 따위로 대세를 바꿀 성싶으냐! 전군으로 붙어보자!' }], () => {
      toast('장순이 일기토를 거절했다.');
      openWarCommandMenu(id);
    });
    return;
  }
  const chance = warDuelAcceptance(id);
  const roll = Math.random() * 100;
  if (roll < chance) {
    startFreeBattle(id, () => {
      if (stage === 'warmap') checkWarmapClear();
      if (stage === 'bogyang') finishBogyangBattle();
      if (stage === 'changan' && MapView.liveNpcIds.includes(id)) openWarCommandMenu(id);
    }, true, null, commanderId);
  } else {
    Dialogue.show([{ speaker: rd.name, text: '흥, 그런 도발에 넘어갈 성싶으냐! 정정당당히 전군으로 붙어보자!' }], () => {
      toast(`${rd.name}이(가) 일기토를 거절했다.`);
      openWarCommandMenu(id);
    });
  }
}

// 적이 자기 차례에 스스로 다가와 붙는 경우(engagementBudget 있음)는 플레이어가
// "공격 커맨드"를 찍는 게 아니라 적 쪽 판단으로 흘러가야 자연스럽다 - 적 군세
// 등급이 플레이어(또는 유비군)보다 높으면 반드시 일기토를 신청하고, 낮으면
// 그 등급차만큼 신청 확률이 떨어진다(duelAcceptChance를 그대로 재사용 -
// "이기는 쪽이 자신 있게 덤빈다"는 같은 의미라 새 공식이 필요 없다). 신청하지
// 않거나 신청했다가 거절당하면 유비군이 다가와 붙을 때(handleAllyEngage)와
// 완전히 같은 방식으로 자동 전투로 넘어간다 - 플레이어는 행동력을 쓰지 않는다.
function handleEnemyInitiatedEngagement(id, budget) {
  const rd = ROSTER[id];
  const ctx = resolveWarArmy(rd);
  if (!ctx) { openWarCommandMenu(id); return; }
  // 궁병 등 사거리 있는 적은 2칸 밖에서도 이 교전이 걸리는데, 일기토는
  // 육탄전이라 실제로 붙어 있을 때만 신청할 수 있어야 한다 - 플레이어가
  // 직접 메뉴를 여는 openWarCommandMenu와 같은 조건(inAttackRange range 1)
  // 이다. 안 붙어 있으면 신청 자체를 굴리지 않고 바로 원거리 자동전투로.
  if ((isNangyaBattle() && id === 'noebak') || !inAttackRange(mapPosOf(ctx.commanderId), mapPosOf(id), 1)) {
    handleAllyEngage(activeCommanderId, id, budget);
    return;
  }
  if (rd._duelOfferRolled == null) {
    // duelAcceptChance(challenger, defender)는 "defender가 challenger보다
    // 같거나 강하면 100%, 약할수록 등급차만큼 낮아진다"는 산식이라 - 여기서는
    // 그 "defender" 자리에 적을 넣어서(플레이어를 challenger 자리에) 그대로
    // 재사용한다: 적이 플레이어보다 강하면 반드시 신청하고, 약할수록 신청
    // 확률이 등급차만큼 떨어진다.
    const chance = duelAcceptChance(warArmyGrade(ctx), enemyArmyGrade(rd));
    rd._duelOfferRolled = Math.random() * 100 < chance;
  }
  if (rd._duelOfferRolled) {
    rd._duelOfferRolled = false; // 한 번 신청했으면 소모 - 거절당하면 이후로는 그냥 전군전투
    showChoice(`${rd.name}이(가) 일기토를 신청했다! 어떻게 하시겠습니까?`, [
      { label: '수락', cb: () => startFreeBattle(id, () => { if (stage === 'warmap') checkWarmapClear(); }, true) },
      { label: '거절', cb: () => {
        toast(`${rd.name}의 일기토 신청을 거절했다.`);
        handleAllyEngage(activeCommanderId, id, budget);
      } },
    ]);
    return;
  }
  handleAllyEngage(activeCommanderId, id, budget);
}

// StatusEffects(js/engine/status-effects.js)는 ROSTER/MapView를 모르는 순수
// 모듈이라, "화염 타일에 누가 서있는지"/"그 대상에게 피해를 입혀라"는 여기서
// 어댑터로 연결해준다. 아직 어떤 책략도 igniteTile을 호출하지 않으므로
// 실제 게임에서는 항상 빈 목록이 돌아와 아무 일도 일어나지 않는다.
function fireTileOccupantsAt(x, y) {
  const occ = [];
  const pos = MapView.playerPos;
  if (GameState.army && pos.x === x && pos.y === y) occ.push(GameState.army.commanderId);
  for (const id of MapView.liveNpcIds) {
    const position = MapView.npcPos(id);
    if (position?.x === x && position.y === y && armyFor(id)?.troop > 0) occ.push(id);
  }
  return occ;
}
function applyFireTileDamage(occId, dps) {
  const army = armyFor(occId);
  if (!army) return;
  army.troop = Math.max(0, army.troop - dps);
  MapView.showDamageFloat(occId, dps);
}

// [전투] 한 번 = 딱 한 교전. 속도가 빠른 쪽이 먼저 때리고, 그 한 방으로
// 상대가 쓰러지면 반격 없이 그대로 끝난다. 공격이 이번 행동의 마지막
// 액션이라 행동력을 2 소모하고, 양쪽 다 살아남으면 결과만 보여준 뒤
// 멈춘다 - 계속하려면 다시 [전투]를 눌러야 한다.
const ARMY_BATTLE_AP_COST = 2;
const DUEL_AP_COST = 1;
const STRATEGY_AP_COST = 1;
// opts.freeAction이면 행동력을 소모하지 않는다 - 플레이어가 직접 지시한
// 전투가 아니라, 유비군처럼 AI가 스스로 목표에 다가가 자동으로 붙는
// 전투(main.js의 handleAllyEngage)이기 때문에 플레이어 행동력과 무관하다.
// opts.onComplete(outcome)이 있으면 이 교전의 대사가 완전히 끝난 뒤(추가로
// 뜨는 후속 대사까지 전부) 정확히 한 번 호출된다 - outcome.concluded가
// true면 어느 한쪽 군세가 완전히 무너져 끝난 것이고, false면 "접전만 끝나고
// 양쪽 다 살아있는" 상태라 다시 [전투]를 걸면(또는 handleAllyEngage처럼
// 자동으로) 이어서 싸울 수 있다는 뜻이다.
function resolveArmyBattle(id, opts) {
  opts = opts || {};
  const nangya = isNangyaBattle();
  const complete = opts.onComplete || (() => {});
  const pass = isSopaePass();
  const onComplete = outcome => {
    if (nangya) checkNangyaBattle(()=>complete(outcome));
    else if (pass) checkSopaePass(()=>complete(outcome));
    else complete(outcome);
  };
  const rd = ROSTER[id];
  const ctx = opts.commanderId ? {army:armyFor(opts.commanderId),commanderId:opts.commanderId} : resolveWarArmy(rd);
  if (!ctx?.army?.troop) { toast(`${rd.name}과(와) 싸우려면 먼저 맞설 군세를 편성해야 합니다.`); return; }
  const siege = isSopaeSiege();
  const siegeMode = opts.engagement;
  const apCost = ARMY_BATTLE_AP_COST * (siegeMode === '공성교전' ? 2 : 1);
  if (!opts.freeAction && !spendCombatAP(apCost)) return;
  if (opts.initiator === 'enemy' && engagementBudget >= STRATEGY_AP_COST && maybeEnemyCastsStrategy(rd,ctx)) {
    engagementBudget -= STRATEGY_AP_COST;
  }
  const army = ctx.army;
  if (siegeMode === '성문 출격') MapView.showSopaeGateSortie(mapPosOf(ctx.commanderId));
  opts.onStart?.(army);
  const commanderName = ROSTER[ctx.commanderId].name;
  const playerKey = ctx.commanderId; // 유비군 전투는 유비 마커에, 관우군 전투는 관우 본인에 공격/피격 연출을 건다.

  const lock = opts.silent ? makeWarLock(id, ctx) : getWarLock(id, ctx);
  // 기습(forceFirstStrike)이 걸려 있으면 속도와 무관하게 반드시 선타를 친다.
  const ambushed = pass && StatusEffects.isConfused(id);
  const playerFirst = ambushed || StatusEffects.hasStatus(playerKey, 'forceFirstStrike') || warArmySpeed(ctx) >= rd.stats.spd;
  const lines = [{
    speaker: '내레이션',
    text: ambushed ? `${rd.name}의 군세가 혼란에 빠졌다. ${commanderName}군의 선제공격!`
      : playerFirst ? `${commanderName}군이 더 빨라 선제공격!` : `${rd.name}의 군세가 더 빨라 선제공격!`,
  }];
  let enemyDown = false, playerDown = false;

  // 궁병 사거리(2칸) 지원 - 이 교전이 실제로 몇 칸 거리에서 붙었는지에 따라
  // 인접칸에서만 반격 가능한 병종(보병/기병)은 반격을 못 할 수 있다.
  // initiator는 "누가 다가가 붙었는지"로, 그쪽은 거리와 무관하게 항상 자기
  // 몫의 공격이 나간다(다가갈 때 이미 자기 사거리 안으로 들어온 것이므로) -
  // opts.initiator를 안 넘기는 옛 호출부는 전부 플레이어 쪽이 다가간 경우다.
  const initiator = opts.initiator || 'player';
  const playerType = unitTypeOf(army);
  const enemyType = unitTypeOf(rd);
  const playerPos = mapPosOf(playerKey);
  const enemyPos = mapPosOf(id);
  const playerRange = armyAttackRange(playerKey, army);
  const enemyRange = armyAttackRange(id, rd);
  const playerCanReach = siege ? (siegeMode === '성문 출격' || !!sopaeEngagement(playerKey,id)) : initiator === 'player' || inAttackRange(playerPos, enemyPos, playerRange);
  const enemyCanReach = siege ? (siegeMode === '성문 출격' || !!sopaeEngagement(id,playerKey)) : initiator === 'enemy' || inAttackRange(playerPos, enemyPos, enemyRange);

  // 연환계로 묶인 군세끼리는 한쪽이 입는 피해의 일부를 나머지도 함께 입는다.
  function chainDamage(otherId, amount) {
    const other = siege ? armyFor(otherId) : ROSTER[otherId];
    if (!other) return;
    other.troop = Math.max(0, other.troop - amount);
    MapView.showDamageFloat(otherId, amount);
    lines.push({ speaker: '내레이션', text: `연환계로 묶인 ${ROSTER[otherId].name}의 군세에도 ${amount}명 피해가 전이되었다.` });
  }

  // 책략 버프(주는/받는피해 배율)는 새 시스템을 안 만들고 이 마지막 계산
  // 단계에서 고정 피해량에 배율만 곱해서 반영한다. 회피는 그 배율까지 다
  // 적용한 다음, 병력에 실제로 반영되기 직전 마지막 관문으로 판정한다
  // (일기토가 아니라 군세간 [전투]이므로 이 순서가 맞다).
  function finalDamage(baseDmg, attackerId, defenderId) {
    const attackerType = attackerId === playerKey ? playerType : enemyType;
    const defenderType = attackerId === playerKey ? enemyType : playerType;
    const typeMult = unitTypeDamageMult(attackerId, defenderId, attackerType, defenderType);
    const wallBonus = (sopaeStanding(attackerId)?.kind === 'wall' ? 1.3 : 1) *
      (sopaeStanding(defenderId)?.kind === 'wall' ? 0.8 : 1);
    const withMult = Math.max(1, Math.round(baseDmg * StatusEffects.dmgDealtMult(attackerId) * StatusEffects.dmgTakenMult(defenderId) * typeMult * wallBonus));
    return StatusEffects.rollEvade(defenderId) ? 0 : withMult;
  }

  function playerStrikes() {
    const dmg = finalDamage(lock.playerHit, playerKey, id);
    rd.troop = Math.max(0, rd.troop - dmg);
    MapView.showDamageFloat(id, dmg);
    MapView.showAttackBump(playerKey);
    lines.push({ speaker: '내레이션', text: dmg > 0 ? `${commanderName}군의 공격! ${rd.name}의 군세에 ${dmg}명 피해.` : `${commanderName}군의 공격! ${rd.name}의 군세가 완전히 회피했다.` });
    if (dmg > 0) StatusEffects.propagateDamage(id, dmg, chainDamage);
    if (rd.troop <= 0) enemyDown = true;
  }
  function enemyStrikes() {
    const dmg = finalDamage(lock.enemyHit, id, playerKey);
    army.troop = Math.max(0, army.troop - dmg);
    MapView.showDamageFloat(playerKey, dmg);
    MapView.showAttackBump(id);
    lines.push({ speaker: '내레이션', text: dmg > 0 ? `${rd.name}의 군세가 공격! ${commanderName}군이 ${dmg}명 피해를 입었다.` : `${rd.name}의 군세가 공격! ${commanderName}군이 완전히 회피했다.` });
    if (siege && dmg > 0) StatusEffects.propagateDamage(playerKey,dmg,chainDamage);
    if (army.troop <= 0) playerDown = true;
  }

  // 연노지휘(doubleAttack)는 궁병 군세에만 적용되며, 쓰이면 그 즉시 소모된다.
  function strikeThenMaybeDouble(strikerId, strikeFn) {
    strikeFn();
    const strikerType = strikerId === playerKey ? playerType : enemyType;
    const targetDown = strikerId === playerKey ? enemyDown : playerDown;
    if (!targetDown && strikerType === 'archer' && StatusEffects.hasStatus(strikerId, 'doubleAttack')) {
      StatusEffects.clearArmyStatus(strikerId, 'doubleAttack');
      lines.push({ speaker: '내레이션', text: '연노의 지휘로 화살이 한 번 더 날아간다!' });
      strikeFn();
    }
  }

  // 혼란에 걸린 쪽은 선타를 맞고도 반격하지 못한다. 매복(noCounter)은 그와
  // 별개로 "다음 교전 1회"만 막는 것이고, 거리가 자기 사거리 밖이면(궁병에게
  // 붙잡힌 보병/기병 등) 그와 별개로 아예 반격 자체가 불가능하다.
  if (playerFirst) {
    if (playerCanReach) strikeThenMaybeDouble(playerKey, playerStrikes);
    else lines.push({ speaker: '내레이션', text: `거리가 멀어 ${commanderName}군이 공격하지 못했다!` });
    if (!enemyDown) {
      if (!enemyCanReach) lines.push({ speaker: '내레이션', text: `거리가 멀어 ${rd.name}의 군세가 반격하지 못했다!` });
      else if (StatusEffects.isConfused(id)) lines.push({ speaker: '내레이션', text: `${rd.name}의 군세는 혼란에 빠져 반격하지 못했다!` });
      else if (StatusEffects.hasStatus(id, 'noCounter')) {
        lines.push({ speaker: '내레이션', text: `매복에 당한 ${rd.name}의 군세가 반격하지 못했다!` });
        StatusEffects.clearArmyStatus(id, 'noCounter');
      } else strikeThenMaybeDouble(id, enemyStrikes);
    }
  } else {
    if (enemyCanReach) strikeThenMaybeDouble(id, enemyStrikes);
    else lines.push({ speaker: '내레이션', text: `거리가 멀어 ${rd.name}의 군세가 공격하지 못했다!` });
    if (!playerDown) {
      if (!playerCanReach) lines.push({ speaker: '내레이션', text: `거리가 멀어 ${commanderName}군이 반격하지 못했다!` });
      else if (StatusEffects.isConfused(playerKey)) lines.push({ speaker: '내레이션', text: `${commanderName}군은 혼란에 빠져 반격하지 못했다!` });
      else if (StatusEffects.hasStatus(playerKey, 'noCounter')) {
        lines.push({ speaker: '내레이션', text: `매복에 당한 ${commanderName}군이 반격하지 못했다!` });
        StatusEffects.clearArmyStatus(playerKey, 'noCounter');
      } else strikeThenMaybeDouble(playerKey, playerStrikes);
    }
  }

  if (siege) {
    const capture = enemyDown && StatusEffects.hasStatus(id,'guaranteedCapture');
    if (enemyDown) {
      MapView.removeNpc(id);
      clearEnemyWarLocks(id);
      StatusEffects.clearArmyStatus(id);
      StatusEffects.unlinkChain(id);
    }
    if (playerDown && playerKey !== GameState.mainHero) MapView.removeNpc(playerKey);
    MapView.render();
    updateHUD();
    const finish = () => {
      if (capture) captureCommander(id,()=>onComplete({enemyDown,playerDown}),{defeated:true,silent:opts.silent});
      else onComplete({enemyDown,playerDown});
    };
    if (opts.silent) finish();
    else Dialogue.show(lines,finish);
    return;
  }
  if (opts.silent) {
    if (enemyDown) {
      MapView.removeNpc(id);
      clearEnemyWarLocks(id);
      StatusEffects.clearArmyStatus(id);
      StatusEffects.unlinkChain(id);
    }
    if (playerDown) MapView.removeNpc(playerKey);
    MapView.render();
    if (nangya || pass) onComplete({concluded:enemyDown || playerDown,enemyDown,playerDown});
    return;
  }
  updateHUD();
  MapView.render();

  // 퇴로봉쇄로 "2턴 내 격파시 반드시 포박"이 걸려 있었는지는 아래
  // clearArmyStatus가 지우기 전에 미리 기억해둔다.
  const wasGuaranteedCapture = enemyDown && StatusEffects.hasStatus(id, 'guaranteedCapture');
  Dialogue.show(lines, () => {
    if (!enemyDown && !playerDown) {
      toast('한 차례 접전이 끝났다. 계속하려면 다시 [전투]를 사용하자.');
      onComplete({ concluded: false });
      return;
    }
    if (enemyDown) clearEnemyWarLocks(id);
    else delete GameState.warLocks[warLockKey(id, playerKey)];
    delete rd._duelOfferRolled; // 전투가 끝났으니 나중에 다시 마주치면(기령처럼) 일기토 신청 여부를 새로 굴린다
    StatusEffects.clearArmyStatus(id);
    StatusEffects.unlinkChain(id);
    if (id === 'jangsun') {
      resolveJangsunBattle({ winner: enemyDown ? 'player' : 'enemy', playerTroopsLeft: army.troop });
      onComplete({ concluded: true, enemyDown, playerDown });
      return;
    }
    if (enemyDown && wasGuaranteedCapture) {
      captureCommander(id, () => { if (stage === 'warmap' && !nangya && !pass) checkWarmapClear(); onComplete({ concluded: true, enemyDown, playerDown }); });
    } else if (enemyDown) {
      Dialogue.show([{ speaker: '내레이션', text: `${rd.name}의 군세가 완전히 무너졌다! (아군 병력 ${army.troop}명 남음)` }], () => {
        // 포획(guaranteedCapture)이 아니라 그냥 병력이 무너져 패주한 것뿐이라
        // 죽거나 사로잡힌 게 아니다 - 'resolved'를 쓰면 mapview.js가 이 인물을
        // 앞으로 모든 지도에서 영구히 숨겨버려, 기령처럼 나중에 원문사극처럼
        // 다시 등장해야 하는 인물까지 막혀버린다. 'routed'는 이번 장면에서만
        // 사라지고(MapView.removeNpc) 이후 다른 장면에 새로 등장할 수 있다.
        GameState.npcStatus[id] = 'routed';
        MapView.removeNpc(id);
        toast(`${rd.name}이(가) 패주했다.`);
        if (stage === 'warmap' && !nangya && !pass) checkWarmapClear();
        onComplete({ concluded: true, enemyDown, playerDown });
      });
    } else {
      Dialogue.show([{ speaker: '내레이션', text: `아군이 ${rd.name}의 군세에 완전히 밀려 무너졌다.` }], () => {
        releaseCapturedOnDefeat();
        if (stage === 'warmap' && MapView.currentMapId === 'hoesu') handleHoesuArmyDown(army === GameState.army);
        else toast(opts.defeatMessage ?? '전열을 정비해 다시 도전하자.');
        onComplete({ concluded: true, enemyDown, playerDown });
      });
    }
  });
}

// discoverable(이름없이 있다가 근처에 가면 발견되는) 적장은 context로 discoveryText가
// 넘어온다 - challengeWarrior와 같은 이유로, 예전엔 이 함수가 context 자체를 받지
// 않아 kind:'enemy'인 태산군 오돈 등은 discoveryText를 설정해둬도 화면에 안 떴다.
function duelCurrentHp(commanderId) {
  if (commanderId === GameState.mainHero) return heroCurrentHp();
  return (GameState.flags.bogyangDuelHp?.[commanderId] ?? (commanderId === 'yeopo' ? GameState.flags.bogyangYeopoHp : null)) ?? Battle.maxHP(GameState.officerData(commanderId).stats);
}

function showDuelRecoveryNotice(commanderId) {
  const name = ROSTER[commanderId].name;
  const action = warRoundActive ? '군세 행동종료로 다음 달을 진행한 뒤' : '휴식한 뒤';
  toast(`${name}의 체력이 0입니다. ${action} 다시 도전하세요.`);
}

function startFreeBattle(id, afterCb, persistHp, context, commanderId = GameState.mainHero) {
  const isMainHero = commanderId === GameState.mainHero;
  const hp = duelCurrentHp(commanderId);
  if (persistHp && hp <= 0) {
    showDuelRecoveryNotice(commanderId);
    if (afterCb) afterCb();
    return;
  }
  const rd = ROSTER[id];
  const firstTime = !GameState.npcStatus[id];
  const openingLines = [];
  if (firstTime && context && context.discoveryText) {
    openingLines.push({ speaker: '내레이션', text: context.discoveryText });
  }
  openingLines.push({ speaker: rd.name, text: `${rd.name}이(가) 앞을 막아섰다!` });
  Dialogue.show(openingLines, () => {
    Battle.start({
      player: isMainHero ? GameState.heroData() : GameState.officerData(commanderId),
      enemy: rd,
      startHp: persistHp ? hp : undefined,
      onEnd: (result) => {
        if (!isMainHero && persistHp) (GameState.flags.bogyangDuelHp ??= {})[commanderId] = result.playerHp;
        onFreeBattleEnd(id, result, afterCb, persistHp && isMainHero);
      },
    });
  });
}

// 일기토는 항상 한쪽 체력이 0이 되어야 끝난다 - 승자(플레이어)가 자기 최대체력의 70%
// 이상을 남긴 압도적 승리라면, 적 사령관을 포획해 전쟁이 끝난 뒤 등용을 제안할 수 있다.
// 서사 강제(forced) 전투(화웅/여포/이각/곽사 등)는 이 메카닉에서 제외된다.
const CAPTURE_HP_RATIO = 0.7;

function canCaptureDuelCommander() {
  return stage === 'warmap' || (['changan','bogyang'].includes(stage) && !!GameState.army);
}

function isOverwhelmingWin(rd, result) {
  return canCaptureDuelCommander() && rd.kind === 'enemy' && !rd.forced &&
    !GameState.capturedCommanders.includes(rd.id) && result.playerMaxHp > 0 &&
    (result.playerHp / result.playerMaxHp) >= CAPTURE_HP_RATIO;
}

// 부장 1명당 20%p, 최대 60%(3명 이상) - 지휘관을 잃고 와해된 군세의 병력 중
// 이 비율만큼을 아군 세력 병력(예비 병력)으로 흡수한다.
function armyGeneralSalvagePct(count) {
  return Math.min(count, 3) * 20;
}

function captureCommander(id, afterCb, {defeated = false,silent = false} = {}) {
  const rd = ROSTER[id];
  GameState.npcStatus[id] = 'captured';
  if (!GameState.capturedCommanders.includes(id)) GameState.capturedCommanders.push(id);

  if (defeated) {
    const text = `퇴로가 막힌 ${rd.name}을(를) 사로잡았다!`;
    if (silent) { toast(text); afterCb?.(); }
    else Dialogue.show([{speaker:'내레이션',text}],afterCb);
    return;
  }

  const advisor = rd.deputy && ROSTER[rd.deputy];
  if (advisor) {
    // 군세장은 포로로 잡혔지만 책사가 지휘를 이어받는다 - 군세는 지도에 그대로
    // 남고 병력도 그대로지만, 이후 [전투]/일기토 계산에는 책사의 무력이
    // 대신 쓰여(대개 훨씬 낮다) 사실상 와해 수준으로 약해진다.
    rd.commanderCaptured = true;
    clearEnemyWarLocks(id); // 지휘관 교체로 다음 교전 피해량을 새로 계산해야 한다
    Dialogue.show([
      { speaker: '내레이션', text: `압도적인 실력차로 ${rd.name}을(를) 사로잡았다! 이번 전쟁이 끝나면 등용을 제안할 수 있을 것이다.` },
      { speaker: '내레이션', text: `지휘관을 잃은 ${rd.name}의 군세는 책사 ${advisor.name}이(가) 겨우 수습했지만, 사기가 크게 꺾여 오래 버티지 못할 것이다.` },
    ], () => {
      toast(`${rd.name}을(를) 포획! (군세는 ${advisor.name}이(가) 지휘)`);
      if (afterCb) afterCb();
    });
    return;
  }

  // 책사가 없으면 지휘 계통이 완전히 무너져 군세 자체가 와해된다 - 부장이
  // 있었다면 패잔병 일부를 그 자리에서 수습해 아군 세력 병력에 합류시킨다.
  const salvagePct = armyGeneralSalvagePct((rd.generals || []).length);
  const salvaged = salvagePct > 0 ? Math.round((rd.troop || 0) * salvagePct / 100) : 0;
  if (salvaged > 0) { GameState.addResource({ troop: salvaged }); updateHUD(); }
  StatusEffects.clearArmyStatus(id);
  StatusEffects.unlinkChain(id);
  MapView.removeNpc(id);

  const lines = [{ speaker: '내레이션', text: `압도적인 실력차로 ${rd.name}을(를) 사로잡았다! 이번 전쟁이 끝나면 등용을 제안할 수 있을 것이다.` }];
  lines.push(salvaged > 0
    ? { speaker: '내레이션', text: `지휘관을 잃은 ${rd.name}의 군세는 그 자리에서 무너졌지만, 부장들이 패잔병 ${salvaged}명을 수습해 아군에 합류시켰다.` }
    : { speaker: '내레이션', text: `지휘관을 잃은 ${rd.name}의 군세는 그 자리에서 완전히 무너졌다.` });
  Dialogue.show(lines, () => {
    toast(salvaged > 0 ? `${rd.name}을(를) 포획! 패잔병 ${salvaged}명 흡수. (병사 ${GameState.resources.troop})` : `${rd.name}을(를) 포획했다!`);
    if (afterCb) afterCb();
  });
}

// 포획한 적장을 데리고 있는 동안 아군이 다른 전투에서 패배하면, 혼란을 틈타 모두 풀려난다.
// 'resolved'를 쓰면 mapview.js가 이후 모든 지도에서 영구히 숨겨버리므로,
// 기령의 패주 판정과 같은 이유로 'routed'를 써서 나중 장면에 다시
// 등장할 수 있게 한다(예: 사로잡았던 장수가 있어도 후퇴전에는 다시 풀려나
// 추격해야 하는 경우).
function releaseCapturedOnDefeat() {
  if (!GameState.capturedCommanders.length) return;
  const names = GameState.capturedCommanders.map((id) => ROSTER[id].name).join(', ');
  for (const id of GameState.capturedCommanders) GameState.npcStatus[id] = 'routed';
  GameState.capturedCommanders = [];
  toast(`포획해두었던 ${names}이(가) 혼란을 틈타 달아났다.`);
}

function onFreeBattleEnd(id, result, afterCb, persistHp) {
  const rd = ROSTER[id];
  if (persistHp) { GameState.heroHp = result.playerHp; updateHUD(); }
  if (result.outcome === 'win') {
    if (isOverwhelmingWin(rd, result)) { captureCommander(id, afterCb); return; }
    if (rd.forced === 'escape' && stage !== 'changan') {
      GameState.npcStatus[id] = 'fled';
      MapView.removeNpc(id);
      Dialogue.show([{ speaker: '내레이션', text: `${rd.name}이(가) 승산이 없다고 보았는지 군세를 버리고 달아났다.` }], () => {
        toast(`${rd.name}이(가) 달아났다.`);
        if (afterCb) afterCb();
      });
      return;
    }
    if (['warmap', 'changan', 'bogyang'].includes(stage) && rd.kind === 'enemy') {
      // 일반 승리(포획엔 못 미침) - 적장은 개인전에서 밀려 진영으로 돌아갈
      // 뿐, 병력 손실 없이 군세는 그대로 남는다. 대신 사기가 크게 꺾여
      // 이후 [전투] 피해 계산에 그대로 반영된다(fixedHitDamage의 사기 보정).
      StatusEffects.drainMorale(id, 10);
      if (stage === 'changan') (GameState.flags.changanEnemyMorale ??= {})[id] = rd.morale;
      clearEnemyWarLocks(id); // 사기가 바뀌었으니 다음 교전 피해량을 새로 계산해야 한다
      Dialogue.show([{ speaker: '내레이션', text: `${rd.name}이(가) 밀려 진영으로 물러났다! 군세의 사기가 크게 떨어졌다.` }], () => {
        toast(`${rd.name}의 군세 사기가 떨어졌다(${rd.morale}). [전투]로 몰아붙이자.`);
        if (afterCb) afterCb();
      });
      return;
    }
    showChoice(rd.intro, [
      { label: '등용을 제안한다', cb: () => { attemptPersuadeCaptured(id); if (afterCb) afterCb(); } },
      { label: '그냥 보내준다', cb: () => {
          GameState.npcStatus[id] = 'resolved'; MapView.removeNpc(id);
          toast(`${rd.name}을(를) 놓아주었다.`);
          if (afterCb) afterCb();
        } },
    ]);
  } else if (result.outcome === 'lose') {
    toast(persistHp ? `${rd.name}에게 밀렸다. 휴식으로 체력을 회복한 뒤 다시 도전하자.` : `${rd.name}에게 밀렸다... 다시 도전할 수 있다.`);
    if (canCaptureDuelCommander()) releaseCapturedOnDefeat();
    if (afterCb) afterCb();
  }
}

// 전쟁이 끝나면 포획해두었던 적장들에게 순서대로 등용을 제안한다.
function offerCapturedRecruits(done) {
  const captured = GameState.capturedCommanders.slice();
  GameState.capturedCommanders = [];
  function next(i) {
    if (i >= captured.length) { done(); return; }
    const id = captured[i];
    const rd = ROSTER[id];
    Dialogue.show([{ speaker: '내레이션', text: `포로로 잡아두었던 ${rd.name}을(를) 마주했다.` }], () => {
      showChoice(rd.intro, [
        { label: '등용을 제안한다', cb: () => { attemptPersuadeCaptured(id); next(i + 1); } },
        { label: '그냥 풀어준다', cb: () => {
            GameState.npcStatus[id] = 'resolved'; MapView.removeNpc(id);
            toast(`${rd.name}을(를) 풀어주었다.`);
            next(i + 1);
          } },
      ]);
    });
  }
  next(0);
}

// ---------------- 스테이지 진행 ----------------
// ---- 체류 시한: 정해진 기간을 넘기면 서사적으로 다음 단계로 강제 진행 ----
function checkDeadlines() {
  const gs = GameState;
  if (stage === 'takhyeon_free' && gs.year > DEADLINES.takhyeon && !gs.flags.act1) {
    const jeongwonjiDone = ['recruited', 'resolved'].includes(gs.npcStatus['jeongwonji']);
    if (!jeongwonjiDone) {
      gs.npcStatus['jeongwonji'] = 'resolved';
      MapView.removeNpc('jeongwonji');
    }
    if (gs.flags.goseungEvent) {
      const goseungDone = ['recruited', 'resolved'].includes(gs.npcStatus['goseung']);
      if (!goseungDone) {
        gs.npcStatus['goseung'] = 'resolved';
        MapView.removeNpc('goseung');
      }
    }
    gs.flags.act1 = true;
    gs.addFame(30); // 메인퀘스트 완료 (관직 제수 서사는 생략되었으므로 그 명성은 제외)
    Dialogue.show(STORY.act1_forced, () => { goPyeongwonFree(); });
    return true;
  }
  if (stage === 'pyeongwon_free' && absMonth(gs.year, gs.month) > pyeongwonDeadlineAbsMonth()) {
    gs.flags.act2 = true;
    Dialogue.show(STORY.act2_forced, () => { captureCoalitionDepartCheckpoint(); openArmyBox(goCoalitionCamp); });
    return true;
  }
  if (stage === 'seoju_free' && !gs.flags.dogyeomDied
      && SEOJU_GREET_IDS.every((id) => !!gs.npcStatus[id])) {
    gs.flags.dogyeomDied = true;
    MapView.lockMovement(true);
    Dialogue.show(STORY.dogyeom_death, () => {
      MapView.removeNpc('dogyeom');
      MapView.lockMovement(false);
      gs.addFame(40);
      // 도겸의 옛 신하였던 미축·미방·진규·진등은 유언에 따라 별도의 등용
      // 절차 없이 그대로 유비를 섬기게 된다 (진규·진등은 도겸 생전에는
      // 대화만 나누고, 이 시점에야 비로소 실제로 합류한다).
      ['michuk', 'mibang', 'jingyu', 'jindeung'].forEach((id) => { if (!gs.recruited.includes(id)) gs.recruit(id, 0); });
      updateHUD();
      toast('유비가 서주목의 자리를 이어받았다. 미축·미방·진규·진등도 유비를 섬기게 되었다. 하비, 소패, 낭야, 광릉의 군량 생산량이 매달 반영됩니다.');
    });
    return true;
  }
  if (stage === 'habi_camp' && gs.flags.habiStep === 1 && gs.resources.troop >= HABI_RECRUIT_GOAL) {
    triggerHabiRecruitComplete();
    return true;
  }
  return false;
}

// 하비성 모병 목표(HABI_RECRUIT_GOAL) 달성 시의 컷신 - "다음달" 버튼을 눌렀을
// 때(checkDeadlines)뿐 아니라, 목표를 채운 채로 곧장 유비에게 말을 걸었을
// 때(handleHabiYubi)도 같은 흐름을 타야 "병사가 부족하다"는 낡은 대사가
// 나오지 않는다.
function triggerHabiRecruitComplete() {
  GameState.flags.habiStep = 1.5; // 컷신 진행 중 - 완료 후 2로 넘어간다 (중복 발동 방지)
  MapView.lockMovement(true);
  Dialogue.show(STORY.habi_xuchang_intercept, () => {
    Dialogue.show(STORY.habi_messenger_call, () => {
      MapView.lockMovement(false);
      GameState.flags.habiStep = 2;
      updateHUD();
      centerAlert('유비를 찾아가 회의에 참석하자.');
    });
  });
}

function onApBlocked() {
  centerAlert('행동력이 부족하다. 휴식하고 다음달에 다시 하자.');
}

function goTakhyeonFree() {
  stage = 'takhyeon_free';
  showScreen('screen-explore');
  loadTakhyeon();
  updateHUD();
}

function goPyeongwonFree() {
  stage = 'pyeongwon_free';
  showScreen('screen-explore');
  if (GameState.pyeongwonEnterAbsMonth == null) GameState.pyeongwonEnterAbsMonth = absMonth(GameState.year, GameState.month);
  if (!pyeongwonCheckpoint) pyeongwonCheckpoint = JSON.parse(JSON.stringify(GameState));
  MapView.load('pyeongwon', {
    onInteract: interactNPC,
    spawnDeadlineAbsMonth: pyeongwonDeadlineAbsMonth(),
    onApSpent: updateActionHud,
    onApBlocked,
    onAmbientInteract: runAmbientEvent,
    onStep: renderMinimap,
  });
  updateHUD();
  if (!GameState.flags.dokwooEvent) {
    GameState.flags.dokwooEvent = true;
    Dialogue.show(STORY.act1_dokwoo, () => centerAlert('관청 근처 유우를 찾아가자.'));
  }
}

// ---------------- 챕터2 (관우) : 서주 - 삼양서주 [장면1] ----------------
// 서주성 전용 지도 2장(seoju_siege=성문을 닫아건 대치 상태, seoju=조조군이
// 물러간 뒤 성문을 연 상태)을 쓴다 - 건물 배치는 완전히 동일하고 성문
// 통행 여부와 성벽 밖 진영 유무만 다르므로, js/data/maps.js에서 같은
// buildSeojuGrid() 함수로 함께 만든다.
const SEOJU_JOJO_ARMY_IDS = [
  'jojo_jungong', 'habudon_seoju', 'habuyeon_seoju', 'join_seoju',
  'johong_seoju', 'akjin_seoju', 'ugeum_seoju', 'ijeon_seoju',
];
// 자유탐방이 시작되면 곧바로(확률 없이) 등장하는 서주 사람들.
const SEOJU_FREEROAM_NPC_IDS = ['michuk', 'mibang', 'jingyu', 'jindeung', 'songgwan', 'jopyo', 'sangin'];
// 진군·서성은 도겸의 소개 없이 우연히 마주치는 희귀 출현 인재라, 자유탐방
// 시작 시점에 각자의 확률(ROSTER[id].chance)로 한 번만 등장 여부를 굴린다.
const SEOJU_RARE_RECRUIT_IDS = ['jingun', 'seoseong'];
// 손건과 달리 친밀도 없이 만나기만 하면 곧바로 등용되는 인물(가족·측근).
// 진규·진등은 도겸의 신하라, 도겸이 아직 살아있는 동안 유비 쪽으로
// 넘어오면 모양새가 좋지 않다 - 조표처럼 대화만 나누고, 실제 등용은
// 도겸의 죽음과 함께(다른 옛 신하들과 같은 시점에) 이뤄진다.
const SEOJU_INSTANT_JOIN_IDS = ['mibang'];
// "서주 인사 (0/3)" 임무 - 이 셋을 모두 만나면(등용 포함) 도겸이 서주를
// 넘기는 장면으로 이어진다. 미방은 유력 인사로 보기엔 무게감이 떨어져
// 조표로 바꿨다(미방은 여전히 SEOJU_INSTANT_JOIN_IDS로 찾아서 등용된다).
const SEOJU_GREET_IDS = ['jingyu', 'michuk', 'jopyo'];
// 다른 챕터 시작 컷신(예: STORY.intro)은 모두 MapView.load()로 지도를
// 먼저 깔아 explore-viewport 크기(모바일 회전 프리젠테이션의 실제 픽셀
// 크기)를 잡아둔 다음에 삽화 대사를 보여준다. 여기서 지도 로드를 대사
// 콜백 안(삽화가 다 끝난 뒤)으로 미뤘더니, 지도를 한 번도 로드한 적
// 없는 상태(예: 챕터2 미리보기로 곧장 진입한 경우)에서는 explore-viewport가
// 아직 크기를 잡지 못해 삽화가 작게 나오는 문제가 있었다. 삽화가 지도를
// 완전히 덮어버리므로(scene-illustration, z-index:2) 지도를 먼저 로드해도
// 화면상 보이는 건 똑같이 삽화뿐이라 순서를 바꿔도 안전하다.
function goSeojuFree() {
  stage = 'seoju_free';
  showScreen('screen-explore');
  GameState.flags.seojuArrived = true;
  MapView.load('seoju_siege', {
    onInteract: interactNPC,
    onApSpent: updateActionHud,
    onApBlocked,
    onAmbientInteract: runAmbientEvent,
    onStep: renderMinimap,
  });
  MapView.lockMovement(true);
  updateHUD();
  Dialogue.show(STORY.seoju_urgent_call, () => {
    // 카메라가 조조 진영(반달 대형) 쪽을 비춰주며 첫 대사와 자연스럽게
    // 이어지도록 한다 - 초승달 대형은 위쪽(우금 15)보다 아래쪽(조조/조인/조홍
    // 20~22)에 병력이 더 몰려 있어, 중앙(19)보다 살짝 아래(20)를 비추면
    // 좁은 모바일 화면에서도 병력이 더 많이 보인다.
    MapView.panCameraTo(15, 20, 700);
    // 대치 중인 군세는 자유롭게 돌아다니기보다 대열을 유지한 채 한두 칸
    // 정도만 자세를 바꾸는 편이 실제 진영다워 보인다 (radius:1).
    MapView.startNpcStir(SEOJU_JOJO_ARMY_IDS, { radius: 1, intervalMs: 900 });
    // seoju_wall_standoff_intro는 holdMs로 3초 뒤 자동 진행되고, 이어지는
    // seoju_wall_standoff(장비-우금 접전)까지는 계속 조조 진영을 비춰준다 -
    // "저것이 조조의 군세다" 같은 대사가 나오는 동안은 그걸 보고 있어야
    // 자연스럽다. 우금이 패퇴한 다음에야 성 안으로 들어가는 것이므로,
    // 그 시점에 플레이어를 성문 앞으로 옮기고 카메라도 되돌린다.
    Dialogue.show(STORY.seoju_wall_standoff_intro, () => {
      Dialogue.show(STORY.seoju_wall_standoff_pre, () => {
        startJangbiVsUgeumDuel();
      });
    });
  });
}

// 연의 그대로 장비가 우금을 가볍게 물리치는 장면 - 화웅전(goSasugwan)과 같은
// 패턴으로, 지면 재도전(승패가 뒤바뀌는 건 연의에 안 맞으므로 다시 시킨다).
function startJangbiVsUgeumDuel() {
  Battle.start({
    player: ROSTER.jangbi,
    enemy: ROSTER.ugeum_seoju,
    onEnd: (result) => {
      if (result.outcome !== 'win') {
        toast('우금에게 밀렸다... 다시 도전하자!');
        startJangbiVsUgeumDuel();
        return;
      }
      Dialogue.show(STORY.seoju_wall_standoff_result, () => {
        MapView.stopNpcStir();
        // 연의대로 이 시점에 관우(와 조운)는 성벽이 아니라 후방을 지키고 있어야
        // 하므로, 플레이어(관우)는 원래 대기 위치(후방)에 그대로 두고 카메라만
        // 유비·도겸이 서 있는 성벽 쪽(문루 오른쪽, 일부러 두껍게 만든 성벽
        // 구간)을 비춘다 - 예전에는 플레이어를 그 자리로 옮겨서 관우까지
        // 성벽 위에 서 있는 것처럼 보였다.
        MapView.setPlayerPos(29, 23);
        MapView.addNpc('yubi');
        MapView.addNpc('dogyeom');
        MapView.panCameraTo(23, 12, 500);
        Dialogue.show(STORY.seoju_wall_standoff_city, () => {
          // 편지를 받은 조조가 곽가와 상의하는 장면이므로, 다시 조조 진영을 비춰준다.
          MapView.panCameraTo(15, 20, 700);
          Dialogue.show(STORY.puyang_report_retreat, () => {
            // 조조군이 물러가며 그림 자체가 바뀐다(성문 닫힘 -> 열림, 진영
            // 철거) - 같은 지도에서 NPC만 지우는 대신 지도를 통째로 갈아
            // 끼운다. movementLocked 상태는 load()가 건드리지 않으므로
            // dogyeom_disband가 끝날 때까지 계속 잠겨 있다.
            MapView.load('seoju', {
              onInteract: interactNPC,
              onApSpent: updateActionHud,
              onApBlocked,
              onAmbientInteract: runAmbientEvent,
              onStep: renderMinimap,
            });
            if (!GameState.flags.seojuRetainedTroops) {
              GameState.flags.seojuRetainedTroops = true;
              GameState.addResource({troop:1000});
            }
            updateHUD();
            Dialogue.show(STORY.dogyeom_disband, () => {
              MapView.lockMovement(false);
              GameState.flags.seojuFreeRoam = true;
              SEOJU_FREEROAM_NPC_IDS.forEach((id) => MapView.addNpc(id));
              SEOJU_RARE_RECRUIT_IDS.forEach((id) => {
                if (Math.random() < (ROSTER[id].chance || 0.2)) MapView.addNpc(id);
              });
              toast('서주 성내를 둘러보자.');
            });
          });
        });
      });
    },
  });
}

// ---------------- 챕터2 (관우) : 하비성 관청 [장면2] ----------------
// 실제 하비 관청 배경/지도가 만들어지기 전까지는 반동탁연합 진영 지도를
// 임시로 재사용한다. habiStep으로 진행 단계를 추적한다:
// 0=유비를 아직 못 만남, 1=여포 정착 후 병사 모집 중, 1.5=밀서 컷신 진행 중
// (중복 발동 방지), 2=회의 대기, 3=원술 정벌 출정 완료.
function goHabiCamp() {
  stage = 'habi_camp';
  showScreen('screen-explore');
  MapView.load('habi', {
    onInteract: interactNPC,
    onApSpent: updateActionHud,
    onApBlocked,
    onAmbientInteract: runAmbientEvent,
    onStep: renderMinimap,
  });
  // 문에서부터 걸어오는 대신, 유비 집무실에 이미 도착해 유비 바로 옆에 있는
  // 것으로 시작한다(지도 기본 playerStart는 남쪽 대문 앞이라 너무 멀다).
  MapView.setPlayerPos(16, 7);
  updateHUD();
  Dialogue.show(STORY.habi_intro, () => {
    centerAlert('유비와 대화하자.');
  });
}

function handleHabiYubi() {
  const step = GameState.flags.habiStep || 0;
  if (step === 0) {
    Dialogue.show(STORY.habi_yeopo_debate, () => {
      showChoice('여포를 서주에 받아들이는 것을 어떻게 생각하는가?', [
        { label: '반대한다', cb: () => {
          Dialogue.show([{ speaker: '관우', text: '여포는 자기 군주도 해하고 배신하는 믿을 수 없는 자입니다.' }], () => {
            Dialogue.show(STORY.habi_yeopo_result, () => {
              GameState.flags.habiStep = 1;
              updateHUD();
              toast('성 안 사람들을 찾아가 병사를 모아 세력을 키우자.');
            });
          });
        } },
        { label: '찬성한다', cb: () => {
          Dialogue.show([{ speaker: '관우', text: '여포가 머문다면 조조도 쉽게 서주를 공격하진 못할 겁니다.' }], () => {
            Dialogue.show(STORY.habi_yeopo_result, () => {
              GameState.flags.habiStep = 1;
              updateHUD();
              toast('성 안 사람들을 찾아가 병사를 모아 세력을 키우자.');
            });
          });
        } },
      ]);
    });
    return;
  }
  if (step === 1) {
    if (GameState.resources.troop >= HABI_RECRUIT_GOAL) {
      triggerHabiRecruitComplete();
      return;
    }
    Dialogue.show([{ speaker: '유비', text: `아직 병사가 부족하네 (${GameState.resources.troop}/${HABI_RECRUIT_GOAL}). 진등을 찾아가 병사를 모아주게.` }]);
    return;
  }
  if (step === 2) {
    Dialogue.show(STORY.habi_council, () => {
      GameState.flags.habiStep = 3; // 회의 완료 - 이제 우측 상단 [원술 토벌 출전] 버튼으로 원할 때 출정한다
      updateHUD();
      centerAlert('준비되면 우측 상단 [원술 토벌 출전] 버튼으로 출정하자.');
    });
    return;
  }
  Dialogue.show([{ speaker: '유비', text: '채비는 끝났네. 준비되면 [원술 토벌 출전]으로 출정하세.' }]);
}

// 회남 벌판은 관우군(기령 담당)과 유비군(교유 담당)을 각각 편성해 따로
// 지휘한다 - 두 군세 모두 플레이어가 직접 짜므로, 같은 인물을 두 군세에
// 겹쳐 넣을 수 없도록 관우군에서 고른 부장/책사는 유비군 후보에서 뺀다.
// 회의(habiStep 3) 완료 후 우측 상단 [원술 토벌 출전] 버튼에서 호출된다.
function startWonsulExpedition() {
  openArmyBox(() => {
    Dialogue.show([{ speaker: '유비', text: '나도 따로 한 부대를 이끌고 교유를 치겠네. 내 군세도 좀 꾸려주게.' }], () => {
      openArmyBox(goHoenamBattle, {
        commanderId: 'yubi',
        field: 'allyArmy',
        excludeIds: [GameState.army.deputy, ...GameState.army.generals].filter(Boolean),
        desc: '교유를 상대할 유비군을 꾸리세요.',
        // 여기서 X를 누르면 방금 짠 관우군을 취소(자원 환불)하고 맨 처음부터
        // 다시 짤 수 있다 - 안 그러면 관우군에 넣은 병력/군량이 취소할 방법
        // 없이 그대로 묶여버린다.
        priorArmy: {
          label: '관우군',
          troop: GameState.army.troop,
          rice: GameState.army.rice,
          onCancel: () => {
            dissolveArmy('army');
            document.getElementById('army-box').classList.add('hidden');
            updateHUD();
            startWonsulExpedition();
          },
        },
      });
    });
  });
}

// ---- 조표: 여포를 받아준 것에 대한 감사로 사병 일부를 즉시 제공 (1회성) ----
function handleJopyoGift() {
  GameState.flags.habiJopyoDone = true;
  GameState.addResource({ troop: 500 });
  updateHUD();
  Dialogue.show([{ speaker: '조표', text: '내 사위 여포를 받아줬으니, 나도 사병 일부를 내놓겠소.' }], () => {
    toast(`병사 500명이 추가되었다. (병사 ${GameState.resources.troop})`);
  });
}

const MICHUK_TIERS = [
  { gold: 100, ap: 3, troop: 1500 },
  { gold: 200, ap: 6, troop: 3000 },
  { gold: 300, ap: 9, troop: 4500 },
];

// ---- 미축: 금을 낸 만큼 호위병을 모아준다 (1회성, 3단계 중 택1) ----
function handleMichukRecruit() {
  showChoice('미축: "저에게 금을 주시면 호위병들을 모아보겠습니다."', [
    ...MICHUK_TIERS.map((t) => ({
      label: `[금${t.gold} 제공]`,
      cb: () => {
        if (GameState.resources.gold < t.gold) { toast(`금이 부족합니다. (금 ${t.gold} 필요)`); return; }
        if (!spend(t.ap)) return;
        GameState.resources.gold -= t.gold;
        GameState.flags.habiMichukDone = true;
        GameState.addResource({ troop: t.troop });
        updateHUD();
        Dialogue.show([{ speaker: '미축', text: '주공께서 내려주신 금으로 호위병들을 모아왔습니다.' }], () => {
          toast(`병사 ${t.troop}명이 모였다. (금 ${t.gold} 소모, 병사 ${GameState.resources.troop})`);
        });
      },
    })),
    { label: '그만둔다', cb: () => {} },
  ]);
}

// ---- 장비: 황건적 잔당 두목 3인과 연속 일기토 (1회성) ----
function startJangbiHwangeonChallenge() {
  Dialogue.show([{ speaker: '장비', text: '형님, 황건적 잔당 일부가 싸움을 걸어왔는데, 제압하고 군세를 흡수하는건 어떻소?' }], () => {
    GameState.heroHp = null;
    updateHUD();
    fightHwangeonBoss(1);
  });
}

function fightHwangeonBoss(n) {
  const ids = ['hwangeonjan1', 'hwangeonjan2', 'hwangeonjan3'];
  const rd = ROSTER[ids[n - 1]];
  Dialogue.show([{ speaker: rd.name, text: rd.intro }], () => {
    Battle.start({
      player: GameState.heroData(), enemy: rd,
      startHp: heroCurrentHp(),
      onEnd: (result) => {
        GameState.heroHp = result.playerHp;
        updateHUD();
        if (result.outcome !== 'win') {
          toast(`${rd.name}에게 밀렸다... 다음에 다시 도전하자.`);
          return;
        }
        if (n < 3) { fightHwangeonBoss(n + 1); return; }
        GameState.flags.habiJangbiDone = true;
        GameState.addResource({ troop: 1000 });
        updateHUD();
        Dialogue.show([{ speaker: '장비', text: '이걸로 잔당은 끝이오! 남은 자들도 형님께 귀순하겠다는군.' }], () => {
          toast(`두목 3인을 제압하고 병사 1000명이 귀순했다. (병사 ${GameState.resources.troop})`);
        });
      },
    });
  });
}

// ---- 진규: 3달간 모병 방을 붙이고 기다리는 1회성 미션 (진행 중엔 머리 위에 표시가 뜬다) ----
// interactNPC에서 반환값으로 처리 여부를 판단한다: true면 이 함수가 처리했으니
// 그대로 끝내고, false면(이미 완료된 상태) 아래의 평범한 모병 NPC 처리로 넘긴다.
function handleJingyuRecruit() {
  if (GameState.flags.habiJingyuDone) return false;
  if (GameState.flags.habiJingyuAskedMonth == null) {
    GameState.flags.habiJingyuAskedMonth = absMonth(GameState.year, GameState.month);
    Dialogue.show([
      { speaker: '진규', text: '지금 서주에는 유비님의 명망이 아주 높습니다. 모집 방을 붙이시면 많은 백성들이 지원할 것입니다.' },
      { speaker: '진규', text: '3달의 시간을 주시면 성 곳곳에 방을 붙여 의병을 모아 보겠습니다.' },
    ]);
    return true;
  }
  const elapsed = absMonth(GameState.year, GameState.month) - GameState.flags.habiJingyuAskedMonth;
  if (elapsed < 3) {
    Dialogue.show([{ speaker: '진규', text: '아직 방을 붙이고 백성들의 지원을 기다리는 중입니다. 조금만 더 기다려 주십시오.' }]);
    return true;
  }
  GameState.flags.habiJingyuDone = true;
  GameState.addResource({ troop: 2000 });
  updateHUD();
  Dialogue.show([{ speaker: '진규', text: '2000명의 백성이 방을 보고 지원했습니다!' }], () => {
    toast(`병사 2000명이 모였다. (병사 ${GameState.resources.troop})`);
  });
  return true;
}

// mapview.js에서 NPC 라벨 옆에 진행 완료 표시([...] -> ❗)를 붙일 대상 목록.
// 하비 관청의 5인(조표/미축/장비/진규/진등) 머리 위에 뜨는 말풍선 표시.
// '?'는 아직 그 인물의 1회성 모병을 안 써봤다는 뜻이고, 진규만 3달을
// 기다린 뒤 '!'로 바뀌어 "가서 대화하면 결과를 받을 수 있다"를 알려준다.
function habiRecruitMark(id) {
  if (stage !== 'habi_camp') return null;
  if (id === 'jopyo') return GameState.flags.habiJopyoDone ? null : '?';
  if (id === 'michuk') return GameState.flags.habiMichukDone ? null : '?';
  if (id === 'jangbi') return GameState.flags.habiJangbiDone ? null : '?';
  if (id === 'jindeung') return GameState.flags.habiJindeungMinigameDone ? null : '?';
  if (id === 'jingyu') {
    if (GameState.flags.habiJingyuDone) return null;
    if (GameState.flags.habiJingyuAskedMonth == null) return '?';
    const elapsed = absMonth(GameState.year, GameState.month) - GameState.flags.habiJingyuAskedMonth;
    return elapsed >= 3 ? '!' : null;
  }
  return null;
}

// ---- 진등: 태산/낭야 군벌 설득 - 좌우로 움직이는 게이지에 타이밍을 맞추는 미니게임 (1회성) ----
function startJindeungMinigame() {
  if (!spend(5)) return;
  Dialogue.show([{ speaker: '진등', text: '태산과 낭야에 군벌 몇 명이 있다 들었습니다. 한번 설득해보겠습니다!' }], () => {
    startTimingMinigame({
      title: '태산·낭야 군벌 설득',
      zones: [
        { width: 10, result: 'critical' },
        { width: 50, result: 'success' },
      ],
      onResult: (result) => {
        GameState.flags.habiJindeungMinigameDone = true;
        if (result === 'critical') {
          GameState.addResource({ troop: 2000 });
          updateHUD();
          Dialogue.show([{ speaker: '진등', text: '군벌들이 흔쾌히 응했습니다! 2000명이 귀순했습니다.' }], () => {
            toast(`[대성공] 병사 2000명이 귀순했다. (병사 ${GameState.resources.troop})`);
          });
        } else if (result === 'success') {
          GameState.addResource({ troop: 1200 });
          updateHUD();
          Dialogue.show([{ speaker: '진등', text: '설득이 통했습니다. 1200명이 귀순했습니다.' }], () => {
            toast(`[성공] 병사 1200명이 귀순했다. (병사 ${GameState.resources.troop})`);
          });
        } else {
          Dialogue.show([{ speaker: '진등', text: '아쉽게도 이번엔 설득이 통하지 않았습니다…' }], () => {
            toast('[실패] 군벌 설득에 실패했다.');
          });
        }
      },
    });
  });
}

// 재사용 가능한 타이밍 미니게임 - 0~100을 왕복하는 표시자를 클릭/스페이스바로
// 멈춰 중앙(50)과의 거리로 결과를 가른다. zones는 [{width, result}, ...] 형태로
// 폭이 좁은 항목부터 넣으면 되고(중앙에 가까운 특수 구간이 먼저 매치), 어느
// zone에도 못 들면 'fail'을 결과로 넘긴다.
function startTimingMinigame({ title, zones, onResult }) {
  const box = document.getElementById('timing-minigame');
  const track = document.getElementById('timing-track');
  const marker = document.getElementById('timing-marker');
  document.getElementById('timing-title').textContent = title || '';
  box.classList.remove('hidden');

  let pos = 0;
  let dir = 1;
  const speed = 1.28; // %/프레임 (한 방향 왕복에 약 1.3초)
  let rafId = null;

  function tick() {
    pos += dir * speed;
    if (pos >= 100) { pos = 100; dir = -1; }
    if (pos <= 0) { pos = 0; dir = 1; }
    marker.style.left = pos + '%';
    rafId = requestAnimationFrame(tick);
  }
  rafId = requestAnimationFrame(tick);

  function finish() {
    cancelAnimationFrame(rafId);
    document.removeEventListener('keydown', onKey);
    track.removeEventListener('click', onClick);
    box.classList.add('hidden');
    const dist = Math.abs(pos - 50);
    const zone = zones.find((z) => dist <= z.width / 2);
    onResult(zone ? zone.result : 'fail');
  }
  function onKey(e) { if (e.code === 'Space') { e.preventDefault(); finish(); } }
  function onClick() { finish(); }

  document.addEventListener('keydown', onKey);
  track.addEventListener('click', onClick);
}

// 반동탁연합 출정(군세 편성) 직전 시점의 GameState를 남겨둔다 - 진행 버튼과
// 마감일 강제 이벤트, 두 출정 경로 모두에서 army-box를 열기 직전에 호출한다.
function captureCoalitionDepartCheckpoint() {
  const { coalitionDepartCheckpoint: previous, ...flags } = GameState.flags;
  GameState.flags.coalitionDepartCheckpoint = JSON.parse(JSON.stringify({ ...GameState, flags }));
}

// 장순전 패배(아직 반동탁연합 합류 전)와 여포전 등 호로관 이후 패배(합류해 출정한
// 이후) 양쪽에서 호출된다. 합류 이후 패배라면 너무 가혹하다는 피드백을 반영해
// "어양 도착 시점"이 아니라 "출정 직전" 스냅샷으로 되돌린다 - 장순의 난 진압과
// 반동탁연합 합류 준비(등용/자원/친밀도 등)는 그대로 유지된다.
function restoreToPyeongwonCheckpoint() {
  endWarInitiative();
  engagementBudget = null;
  MapView.lockMovement(false);
  const hadAct2 = GameState.flags.act2;
  const departure = GameState.flags.coalitionDepartCheckpoint;
  if (hadAct2 && departure) {
    const snap = structuredClone(departure);
    Object.keys(snap).forEach((k) => { GameState[k] = snap[k]; });
    dissolveArmy('army');
    dissolveArmy('allyArmy');
    MAPS.pyeongwon.apMovement = false;
    goPyeongwonFree();
    return;
  }
  // 출정 스냅샷이 없는 구버전 저장은 현재 병력과 자원을 가지고 어양으로 복귀한다.
  if (hadAct2) {
    dissolveArmy('army');
    dissolveArmy('allyArmy');
    MAPS.pyeongwon.apMovement = false;
    GameState.ap = effectiveApMax();
    goPyeongwonFree();
    return;
  }
  if (!pyeongwonCheckpoint) { location.reload(); return; }
  const hadDokwoo = GameState.flags.dokwooEvent;
  const snap = JSON.parse(JSON.stringify(pyeongwonCheckpoint));
  Object.keys(snap).forEach((k) => { GameState[k] = snap[k]; });
  if (hadDokwoo) GameState.flags.dokwooEvent = true;
  MAPS.pyeongwon.apMovement = false; // 장순의 난 출정 중 패배했다면 군세 이동모드도 함께 초기화
  goPyeongwonFree();
}

function goCoalitionCamp() {
  stage = 'camp';
  showScreen('screen-explore');
  MapView.load('camp', {
    onInteract: interactNPC,
    onApSpent: updateActionHud,
    onApBlocked,
    onStep: renderMinimap,
  });
  updateHUD();
  Dialogue.show(STORY.camp_arrive);
}

function startSongyeonBattleScene() {
  Dialogue.show(STORY.camp_songgyeon_battle, () => {
    Dialogue.show(STORY.camp_gwanwoo_volunteer, goSasugwan);
  });
}

function goSasugwan() {
  stage = 'sasugwan';
  Dialogue.show(STORY.sasugwan_pre, () => {
    Battle.start({
      player: GameState.heroData(),
      enemy: ROSTER.hwaung,
      onEnd: (result) => {
        if (result.outcome === 'win') {
          GameState.npcStatus['hwaung'] = 'dead';
          GameState.addFame(30); // 메인퀘스트: 온주참화웅
          updateHUD();
          Dialogue.show(STORY.sasugwan_post, goWarmap);
        } else {
          showChoice('화웅에게 패했다. 어떻게 할까?', [
            { label:'어양으로', cb:restoreToPyeongwonCheckpoint },
            { label:'처음으로', cb:() => showScreen('screen-title') },
          ]);
        }
      },
    });
  });
}

const hogwanEnemyTroops = Object.fromEntries(MAPS.warmap.npcs
  .filter(({id})=>ROSTER[id]?.kind === 'enemy')
  .map(({id})=>[id,ROSTER[id].troop]));

function goWarmap() {
  endWarInitiative();
  engagementBudget = null;
  for (const [id,troop] of Object.entries(hogwanEnemyTroops)) {
    Object.assign(ROSTER[id],{troop,rice:null,morale:100,commanderCaptured:false,army:null});
    delete ROSTER[id]._duelOfferRolled;
  }
  stage = 'warmap';
  GameState.ap = effectiveApMax(); // 전쟁맵 진입시 행동력 상한(8)에 맞춰 재보급
  showScreen('screen-explore');
  MapView.load('warmap', {
    onInteract: interactNPC,
    onApSpent: updateActionHud,
    onApBlocked,
    onStep: renderMinimap,
  });
  updateHUD();
  MapView.lockMovement(true);
  Dialogue.show(STORY.warmap_intro, showHogwanFront);
}

async function showHogwanFront() {
  mapBriefingActive = true;
  const pan = (point,duration) => new Promise(resolve=>
    MapView.panCameraTo(point.x,point.y,duration,resolve),
  );
  for (const {id} of MAPS.warmap.npcs) {
    if (!Object.hasOwn(hogwanEnemyTroops,id)) continue;
    const point = MapView.npcPos(id);
    if (!point) continue;
    await pan(point,850);
    await bogyangWait(id === 'yeopo' ? 900 : 450);
  }
  await pan(MapView.playerPos,1450);
  MapView.clearCameraFocus();
  mapBriefingActive = false;
  startWarRound();
}

function checkWarmapClear() {
  if (stage !== 'warmap') return;
  if (isNangyaBattle()) { checkNangyaBattle(); return; }
  if (isSopaePass()) { checkSopaePass(); return; }
  if (MapView.currentMapId !== 'warmap') {
    checkHoenamClear();
    return;
  }
  if (GameState.npcStatus.yeopo !== 'fled') return;

  stage = 'hogwan_epilogue';
  GameState.addFame(30); // 호로관 전투 공적
  endWarInitiative();
  MapView.lockMovement(true);
  dissolveArmy('army');
  updateHUD();
  offerCapturedRecruits(() => {
    Dialogue.show(STORY.warmap_yubi_assist, () => {
      Dialogue.show(STORY.warmap_yeopo_flee, () => {
        MapView.lockMovement(false);
        goEnding();
      });
    });
  });
}

// ---------------- 챕터2 (관우) : 회남 벌판 [장면3, 원술 정벌] ----------------
function goHoenamBattle() {
  stage = 'warmap';
  GameState.ap = effectiveApMax();
  showScreen('screen-explore');
  MapView.load('hoenam', {
    onInteract: interactNPC,
    onApSpent: updateActionHud,
    onApBlocked,
    onStep: renderMinimap,
    onAllyEngage: handleAllyEngage,
  });
  updateHUD();
  Dialogue.show(STORY.hoenam_intro, () => startWarRound());
}

// 적이 유비군(또는 앞으로 늘어날 다른 아군)에 다가가 붙었을 때도, 유비군이
// 먼저 적에게 다가가 붙을 때와 똑같이 이 함수를 거친다 - "누가 먼저
// 다가갔는지"는 결과에 영향이 없어야 하므로. resolveArmyBattle 내부의
// resolveWarArmy가 activeCommanderId를 최우선으로 보므로, 실제로 맞닥뜨린
// 쪽(allyId)의 군세로 정확히 싸우도록 활성화 전체 동안 그 값으로 바꿔둔다.
//
// remainingBudget이 있으면(회남 벌판의 속도순 전투) 적이 그 활성화에서
// 이동하고 남은 행동력이다 - 플레이어가 [전투]를 반복해서 누를 수 있는 것과
// 똑같이, 이 예산이 ARMY_BATTLE_AP_COST 이상 남아있고 양쪽이 다 살아있는
// 동안은 접전(freeAction, 행동력 소모 없음 - 예산 관리는 이 함수가 직접 함)을
// 계속 이어간다. 한 교전의 대사가 다 끝난 뒤(onComplete)에만 다음 교전을
// 걸어, 화면에 여러 전투가 동시에 겹쳐 뜨지 않게 한다.
function handleAllyEngage(allyId, targetId, remainingBudget) {
  const prev = activeCommanderId;
  activeCommanderId = allyId;
  const attemptOnce = (budgetLeft) => {
    const enemyAlive = MapView.liveNpcIds.includes(targetId);
    const allyArmyRef = armyFor(allyId);
    const allyAlive = allyArmyRef && allyArmyRef.troop > 0;
    if (budgetLeft == null || budgetLeft < ARMY_BATTLE_AP_COST || !enemyAlive || !allyAlive) {
      activeCommanderId = prev;
      return;
    }
    resolveArmyBattle(targetId, {
      freeAction: true,
      // remainingBudget이 있으면(runAiTurn이 넘겨준 경우) 적이 다가와 붙은
      // 것이고, 없으면(runAllyChases) 아군이 먼저 다가가 붙은 것이다.
      initiator: remainingBudget != null ? 'enemy' : 'player',
      onComplete: (outcome) => {
        if (outcome.concluded) {
          activeCommanderId = prev;
          if (stage === 'bogyang') finishBogyangBattle();
          return;
        }
        attemptOnce(budgetLeft - ARMY_BATTLE_AP_COST);
      },
    });
  };
  const army = armyFor(allyId);
  if (army?.troop > 0 && remainingBudget >= ARMY_BATTLE_AP_COST + STRATEGY_AP_COST &&
      maybeEnemyCastsStrategy(ROSTER[targetId], {army,commanderId:allyId})) {
    remainingBudget -= STRATEGY_AP_COST;
  }
  attemptOnce(remainingBudget);
}

// ---- 전쟁 지도 공통: 속도순으로 한 번에 하나씩만 움직이는 이니셔티브 전투 ----
// "플레이어 턴이 끝나면 적 전원이 동시에 움직이는" 기존 방식 대신, 관우군/
// 유비군/적 군세 각각의 속도(전투 선타 순서와 같은 armySpeedValue 산식)로
// 순서를 매겨 한 번에 하나씩만 움직이게 한다. 회남 벌판에서 먼저 시험해
// 검증했고, 이제 stage==='warmap'인 모든 전쟁 지도(호로관 등)에 똑같이
// 적용한다 - 유비군이 없는 지도(GameState.allyArmy가 null)에서는 그냥
// "관우군 + 살아있는 적 전원"이 속도순으로 도는 것으로 자연히 단순해진다.
let warRoundActive = false;
let warOrder = [];
let warIndex = 0;
// 예전엔 적이 한 턴에 3칸만 움직였는데(같이 움직이는 다른 적들과 애니메이션
// 박자를 맞추려던 임시값), 이제는 플레이어와 완전히 똑같은 조건으로 싸우도록
// 관우군/유비군과 같은 크기의 행동력 예산을 준다. computeAiPath는 목표에
// 인접할 때까지 필요한 만큼만 다가가고(그 이상 낭비하지 않는다), 남은
// 예산은 handleAllyEngage가 [전투] 1회당 ARMY_BATTLE_AP_COST씩 써가며 - 이동
// 없이 다 붙어있었다면 여러 번, 멀리서 다가왔다면 그만큼 적게 - 접전을
// 이어간다. 플레이어가 [전투]를 반복해서 누를 수 있는 것과 정확히 같은 예산.
const WAR_AI_MOVE_BUDGET = 8;

function warCombatantSpeed(id) {
  if (id === GameState.mainHero) return armySpeedValue(GameState.heroData(), (GameState.army && GameState.army.generals) || []);
  const army = playerArmyFor(id);
  if (army) return armySpeedValue(GameState.officerData(id), army.generals);
  return ROSTER[id].stats.spd;
}

function computeWarOrder() {
  const ids = [];
  ids.push(...playerArmies().filter(army => army.troop > 0).map(army => army.commanderId));
  if (stage === 'bogyang') ids.push(...bogyangIndependentArmies());
  // enemiesInScene()은 지도에 상관없이 "지금 살아있는 적 전원"을 돌려주는
  // 범용 함수라, 지도별 고유 id를 하드코딩할 필요가 없다.
  ids.push(...enemiesInScene());
  return ids.sort((a, b) => warCombatantSpeed(b) - warCombatantSpeed(a));
}

function startWarRound() {
  warRoundActive = true;
  warOrder = computeWarOrder();
  warIndex = 0;
  activateWarUnit();
}

// 일기토/전투 메뉴나 대사, 그리고 여포 원조전처럼 일기토가 별도의
// battle-screen(Battle.start)으로 넘어가는 경우까지 화면에 떠 있는 동안에는
// (적 차례가 자동으로 플레이어와 붙어버린 경우) 다음 차례로 자동 진행하지
// 않고 플레이어가 그 교전을 다 처리할 때까지 기다린다.
function warUiBusy() {
  return SceneAssets.waiting || Dialogue.isActive() ||
    !document.getElementById('choice-box').classList.contains('hidden') ||
    !document.getElementById('battle-screen').classList.contains('hidden') ||
    !document.getElementById('army-box').classList.contains('hidden');
}

function activateWarUnit({ preserveAp = false } = {}) {
  // 이 전쟁이 이미 끝나 endWarInitiative()가 불린 뒤라면, 지연되어 있던
  // (예: 적 차례가 플레이어와 붙어 메뉴가 뜬 채로 마무리 컷신까지 이어진 경우)
  // 호출이 뒤늦게 와도 아무 일도 하지 않는다.
  if (!warRoundActive) return;
  while (warIndex < warOrder.length) {
    const id = warOrder[warIndex];
    // 회수평야에서 관우가 미끼로 쓰이다 군세가 무너지면(handleHoesuArmyDown)
    // 더 이상 차례를 받지 않는다 - 유비군만으로 계속 진행한다.
    if (MapView.currentMapId === 'hoesu' && id === GameState.mainHero && GameState.flags.hoesuGwanwooDown) {
      warIndex++;
      continue;
    }
    const army = playerArmyFor(id);
    if (army ? army.troop > 0 : id === GameState.mainHero || MapView.liveNpcIds.includes(id)) break;
    warIndex++; // 이번 라운드 도중 이미 격파/포획된 대상은 건너뛴다
  }
  if (warIndex >= warOrder.length) { monthAdvanceClick(); return; }
  const id = warOrder[warIndex];
  if ((id === GameState.mainHero || isPlayerSide(id)) && !sopaeStoryArmy(id)) {
    const isAlly = id !== GameState.mainHero;
    // 여기서 null 대신 항상 GameState.mainHero를 명시해야 한다 - null로
    // 두면 resolveWarArmy가 activeCommanderId를 못 본 걸로 취급해 정적인
    // rd.warArmy 플래그(교유 등)로 새버려서, 관우가 자기 차례에 직접 교유를
    // 공격해도 유비군의 전투로 잘못 판정되는 버그가 생긴다.
    activeCommanderId = id;
    MapView.setControlledUnit(isAlly ? id : null);
    MapView.lockMovement(false);
    if (!preserveAp) {
      const ap = (stage === 'bogyang' || isSopaeSiege()) ? Math.floor(effectiveApMax() * StatusEffects.apMult(id)) : effectiveApMax();
      if (isAlly) { GameState.allyApMax = effectiveApMax(); GameState.allyAp = ap; }
      else GameState.ap = ap;
    }
    updateHUD();
    setWarTurnUi(id, true);
  } else {
    // 직전 차례가 유비군이었을 수 있으므로, 그 흔적(activeCommanderId/조작
    // 대상)이 이 적의 자동 교전 판정에 새지 않도록 여기서 확실히 초기화한다.
    activeCommanderId = null;
    MapView.setControlledUnit(null);
    setWarTurnUi(id, false);
    const round = warOrder;
    if (stage === 'bogyang' || MapView.currentMapId === 'warmap' || isNangyaBattle() || isSopaePass() || isSopaeSiege()) MapView.lockMovement(true);
    const next = (engaged) => {
      if (!warRoundActive || warOrder !== round) return;
      warIndex++;
      const advance = () => setTimeout(() => {
        if (warRoundActive && warOrder === round) activateWarUnit();
      }, engaged ? 450 : 150);
      (function waitThenAdvance() {
        if (!warRoundActive || warOrder !== round) return;
        if (warUiBusy()) { setTimeout(waitThenAdvance, 200); return; }
        advance();
      })();
    };
    if (isSopaeSiege()) runSopaeUnitTurn(id,next);
    else if (stage === 'bogyang') runBogyangUnitTurn(id, next);
    else if (isNangyaBattle()) runNangyaEnemyTurn(id, next);
    else if (isSopaePass()) runSopaePassEnemyTurn(id,next);
    else MapView.runAiTurn(next, [id], WAR_AI_MOVE_BUDGET);
  }
}

function setWarTurnUi(id, controllable) {
  const btn = document.getElementById('btn-nextmonth');
  const progress = document.getElementById('btn-progress');
  if (btn.parentElement !== progress.parentElement) progress.before(btn);
  if (controllable) {
    btn.textContent = '군세 행동종료';
    btn.classList.remove('hidden');
  } else {
    btn.classList.add('hidden');
  }
  const confused = stage === 'bogyang' && controllable && StatusEffects.isConfused(id);
  toast(confused ? bogyangConfusionNotice(id) : `${ROSTER[id].name}의 차례다.`);
}

function endWarUnitTurn() {
  warIndex++;
  activateWarUnit();
}

// 전쟁이 끝날 때(checkWarmapClear/checkHoenamClear) 호출해 이니셔티브
// 시스템을 완전히 끄고 버튼/조작 대상을 정상으로 되돌린다.
function endWarInitiative() {
  warRoundActive = false;
  activeCommanderId = null;
  MapView.setControlledUnit(null);
  const btn = document.getElementById('btn-nextmonth');
  const talk = document.getElementById('tp-action');
  if (btn.parentElement !== talk.parentElement) talk.before(btn);
  btn.textContent = '휴식';
  btn.classList.remove('hidden');
}

// 기령(관우군)과 교유(유비군)를 각각 실제로 격파해야 원술이 잔여 세력과
// 성에 틀어박힌다. 곧이어 장비가 하비 함락 소식을 갖고 도착하며 원술 정벌이
// 중단된다 - 챕터2의 결말이다.
// 성문 앞을 지키던 선봉 뇌박·진란을 둘 다 관우군이 무너뜨리면, 뒤에 있던
// 원술은 더 버티지 못하고 남은 병력을 이끌고 성 안으로 물러난다 - 원술
// 본인과는 이번 장면에서 싸우지 않는다(성벽에 남은 이는 장식용 서사뿐).
// afterCb는 항상(대사가 뜨든 안 뜨든) 정확히 한 번 호출된다 - checkHoenamClear가
// 이어서 기령/교유 완료 여부를 확인할 때 두 대사가 동시에 겹쳐 뜨지 않도록
// 순서를 맞추기 위함이다.
// 수춘성 서문(x=19~20, y=10~13)은 원래 buildup 단계에서 열어둔 통로다 -
// 원술이 퇴각해 들어간 뒤에는 다시 성벽으로 막아, 플레이어가 성 안으로
// 따라 들어가지 못하게 한다.
function sealHoenamWestGate() {
  for (let y = 10; y <= 13; y++) for (let x = 19; x <= 20; x++) MAPS.hoenam.tiles[y][x] = 4;
}

function checkWonsulRetreat(afterCb) {
  const done = (id) => ['resolved', 'routed', 'recruited', 'fled', 'captured'].includes(GameState.npcStatus[id]);
  if (GameState.flags.wonsulRetreated || !done('noebak') || !done('jinran')) {
    if (afterCb) afterCb();
    return;
  }
  GameState.flags.wonsulRetreated = true;
  // 순간이동으로 사라지는 대신 서문을 지나 성 안쪽까지 실제로 걸어 들어가는
  // 모습을 보여준 뒤에 지운다 - 카메라도 잠깐 그 쪽을 비춰준다.
  MapView.panCameraTo(20, 12, 400);
  MapView.walkNpcPath('wonsul', [
    { x: 18, y: 12 }, { x: 19, y: 12 }, { x: 20, y: 12 }, { x: 21, y: 12 }, { x: 22, y: 12 }, { x: 23, y: 12 },
  ], 180, () => {
    MapView.removeNpc('wonsul');
    sealHoenamWestGate();
    Dialogue.show([{ speaker: '내레이션', text: '앞서 나와 있던 뇌박과 진란이 무너지자, 원술은 남은 병력을 이끌고 성 안으로 황급히 물러났다.' }], () => {
      MapView.clearCameraFocus();
      toast('서주를 여포에게 빼앗겨, 더 이상 영지의 군량 생산량이 들어오지 않습니다.');
      updateHUD();
      if (afterCb) afterCb();
    });
  });
}

function checkHoenamClear() {
  if (MapView.currentMapId !== 'hoenam' || GameState.flags.hoenamCleared) return;
  checkWonsulRetreat(() => {
    const done = (id) => ['resolved', 'routed', 'recruited', 'fled', 'captured'].includes(GameState.npcStatus[id]);
    if (!done('giryeong') || !done('gyoyu')) return;
    GameState.flags.hoenamCleared = true;
    endWarInitiative();
    MapView.lockMovement(true);
    Dialogue.show(STORY.hoenam_giryeong_win, () => {
      Dialogue.show(STORY.hoenam_jangbi_arrives, () => {
        Dialogue.show(STORY.gwangneung_intro, () => goGwangneungRetreat());
      });
    });
  });
}

// ---------------- 챕터2 (관우) : 광릉 도주 [장면4] ----------------
// 하비 함락 소식에 회남에서 발길을 돌렸지만, 원술이 여포에게 뒤를 쳐달라
// 협공을 청하며 유비는 앞뒤로 포위된 신세가 된다(js/data/story.js
// gwangneung_wonsul_yeopo_deal 참고). 회남 벌판과 똑같은 크기의 빈 벌판
// (js/data/maps.js MAPS.hoesu, "회수평야")에 관우군/유비군을 그대로 옮겨오고,
// 좌상단에 고순(여포군), 좌하단에 원술군 잔여 4개 부대를 새로 배치한다.
// 회수평야 진입 시점의 관우군/유비군 병력·군량과 지도상 npc 위치를 한 번만
// 저장해둔다 - handleHoesuDefeat의 "다시 도전한다"는 이 스냅샷으로 되돌려야
// 한다. 안 그러면 (1) 직전 시도에서 깎인 병력이 재도전에도 그대로 남고
// (2) mapview.js가 MAPS.hoesu.npcs 객체를 직접 이동시켜 두므로(참조 공유)
// 적/유비가 직전 시도에서 멈춘 자리 그대로 재도전에도 남는다.
let hoesuEntrySnapshot = null;
function goGwangneungRetreat() {
  stage = 'warmap';
  if (!hoesuEntrySnapshot) {
    hoesuEntrySnapshot = {
      armyTroop: GameState.army.troop, armyRice: GameState.army.rice,
      allyTroop: GameState.allyArmy.troop, allyRice: GameState.allyArmy.rice,
      npcPos: Object.fromEntries(MAPS.hoesu.npcs.map((n) => [n.id, { x: n.x, y: n.y }])),
    };
  } else {
    GameState.army.troop = hoesuEntrySnapshot.armyTroop;
    GameState.army.rice = hoesuEntrySnapshot.armyRice;
    GameState.allyArmy.troop = hoesuEntrySnapshot.allyTroop;
    GameState.allyArmy.rice = hoesuEntrySnapshot.allyRice;
  }
  MAPS.hoesu.npcs.forEach((n) => {
    const pos = hoesuEntrySnapshot.npcPos[n.id];
    if (pos) { n.x = pos.x; n.y = pos.y; }
  });
  // 앞선 수춘성 전투에서 패주(routed)/포획됐던 흔적(낮아진 병력, 지휘관
  // 교체 등)이 이 장면까지 이어지지 않도록, 등장하는 5개 부대를 모두
  // 정해진 병력으로 리젠한다.
  const regenTroop = { gosun: 10000, giryeong: 5000, janghun: 3000, akchwi: 3000, jingi: 3000 };
  Object.keys(regenTroop).forEach((id) => {
    ROSTER[id].troop = regenTroop[id];
    delete ROSTER[id].commanderCaptured;
    delete GameState.npcStatus[id];
    delete GameState.warLocks[id];
    delete ROSTER[id]._duelOfferRolled;
    StatusEffects.clearArmyStatus(id);
  });
  releaseCapturedForRetreat();
  GameState.ap = effectiveApMax();
  showScreen('screen-explore');
  GameState.flags.hoesuCleared = false;
  GameState.flags.hoesuGwanwooDown = false;
  MapView.load('hoesu', {
    onInteract: interactNPC,
    onApSpent: updateActionHud,
    onApBlocked,
    onStep: () => { renderMinimap(); checkHoesuRetreat(); },
    onAllyEngage: handleAllyEngage,
  });
  updateHUD();
  Dialogue.show(STORY.gwangneung_wonsul_yeopo_deal, () => {
    MapView.lockMovement(false);
    centerAlert('원술과 여포 군대를 피해 유비군세를 광릉으로 무사히 탈출시켜라', 4000);
    // 이 씬도 회남 벌판처럼 속도순 이니셔티브 전투다 - 이걸 빼먹으면 "휴식"
    // 버튼이 초기화 전의 기본 동작(월간 진행 + 행동력 재보급)으로 남아,
    // 관우가 자유 이동으로 한 번 움직인 뒤 휴식을 눌러 행동력을 통째로 다시
    // 받는 이중 행동 버그가 생긴다.
    startWarRound();
  });
}

// 지도 우상단 관문 - 배경 그림(assets/field/hoesu_map_v1.jpg)에서 실제 성문
// 구조물(지붕+성벽)이 그려진 자리를 타일 좌표로 환산해 직접 확인했다
// (이미지 1295x906, 지도 36x25칸이므로 1칸≈36x36px). 성문 지붕/통로가 걸쳐
// 있는 칸은 대략 x 31~35 · y 0~4 범위였다 - 그 아래(y 5 이상)는 아직 성문
// 앞 벌판일 뿐이라 성공 판정에서 뺐다. mapview.js의 drawHoesuGateZone()이
// 이 함수와 똑같은 판정으로 그 타일들을 파랗게 칠해 눈에 보이게 한다.
//
// 판정은 유비군만 본다 - 관우는 뒤에서 적을 막고 유비군을 호위하는 역할이지,
// 관우 자신이 관문까지 갈 필요는 없다(위에서 여러 번 확인한 설계). 매 이동
// (onStep)마다 확인하며, 전투 승패와는 무관한 "도착 여부"만 보는 별개의 판정이다.
const HOESU_GATE = { x: 33, y: 3 }; // 미니맵 파란 점 표시용 좌표
function isHoesuGateTile(x, y) {
  return x >= 31 && y <= 4;
}
function nearHoesuGate(pos) {
  return !!pos && isHoesuGateTile(pos.x, pos.y);
}
function checkHoesuRetreat() {
  if (stage !== 'warmap' || MapView.currentMapId !== 'hoesu' || GameState.flags.hoesuCleared) return;
  if (!nearHoesuGate(MapView.npcPos('yubi'))) return;
  GameState.flags.hoesuCleared = true;
  endWarInitiative();
  MapView.lockMovement(true);
  Dialogue.show(STORY.hoesu_escape_win, () => {
    Dialogue.show(STORY.hoesu_yeopo_betrayal, () => {
      GameState.flags.sopaeGranted = true;
      toast('소패의 군량 생산량이 매달 반영됩니다.');
      updateHUD(); // btn-progress에 [소패성으로 이동]을 띄운다
      centerAlert('유비 일행이 소패에 몸을 의탁하게 되었다. 우측 상단 [소패성으로 이동]으로 계속하자.', 4000);
    });
  });
}

// ---------------- 챕터2 (관우) : 소패성 ----------------
// 서주의 유력 가문이던 진규·진등 부자는 여포가 있는 서주에 남기로 하며
// 유비 곁을 떠난다 - 등용 목록에서 제외한다(재등용/재등장 없음, 서주 지도로는
// 다시 돌아가지 않으므로 상태값 자체는 크게 중요하지 않지만 'left'로 남겨둔다).
function sopaeJinguJindeungDepart() {
  ['jingyu', 'jindeung'].forEach((id) => {
    GameState.recruited = GameState.recruited.filter((rid) => rid !== id);
    GameState.npcStatus[id] = 'left';
  });
}
function goSopaeCamp() {
  stage = 'sopae_free';
  // 회수평야 탈출 컷신(checkHoesuRetreat)이 "[소패성으로 이동] 버튼을 누를
  // 때까지" MapView.lockMovement(true)를 걸어둔 채 끝나서, 그 잠금을 풀지
  // 않으면 새 지도(소패)에 들어와도 관우가 움직이지 않는다.
  MapView.lockMovement(false);
  // 회수평야에서 쓰고 남은 병력·군량이 그냥 증발하지 않도록, 관우군/유비군
  // 두 군세를 모두 해산해 town 자원(GameState.resources)에 합쳐 넘긴다.
  dissolveArmy('army');
  dissolveArmy('allyArmy');
  sopaeJinguJindeungDepart();
  // 간옹·손건은 반드시 재등장해야 하므로(둘 다 ROSTER에 chance가 걸려있어 -
  // 손건은 서주 자유탐방용, 간옹은 챕터1 탁현/평원용 - 그 확률에 걸려 못
  // 만났을 수 있다) 캐시된 등장 여부를 강제로 덮어쓴다. 서성·진군은
  // "여전히 낮은 확률"로 다시 판정받아야 하므로, 서주에서 이미 실패로
  // 굳어버린 캐시가 있다면 지워서 소패에서 새로 굴리게 한다.
  if (!GameState.recruited.includes('ganong')) GameState.npcVisible.ganong = true;
  if (!GameState.recruited.includes('songgeon')) GameState.npcVisible.songgeon = true;
  if (!GameState.recruited.includes('seoseong')) delete GameState.npcVisible.seoseong;
  if (!GameState.recruited.includes('jingun')) delete GameState.npcVisible.jingun;
  // "소패를 탐색하여 장수 등용 (0/3)" 임무 - 도착 시점 이후 새로 등용한
  // 인원만 센다(서주 등에서 이미 데려온 인원은 포함하지 않는다).
  GameState.sopaeRecruitedAtArrival = GameState.recruited.slice();
  showScreen('screen-explore');
  MapView.load('sopae', {
    onInteract: interactNPC,
    onApSpent: updateActionHud,
    onApBlocked,
    onAmbientInteract: runAmbientEvent,
    onStep: () => { renderMinimap(); checkJegalgeunEscort(); },
  });
  updateHUD();
  Dialogue.show(STORY.sopae_arrival, () => updateHUD());
}

// ---- 미축: 소패에 몸을 의탁한 직후, 사재를 털어 군자금을 보태는 1회성 이벤트 ----
function handleSopaeMichukDonation() {
  GameState.flags.sopaeMichukDonated = true;
  GameState.addResource({ troop: 2000, gold: 500 });
  updateHUD();
  Dialogue.show([{ speaker: '미축', text: '주공이 궁핍해지셨으니, 제 노객 2000명과 가진 재물들을 군자금으로 내어드리겠습니다.' }], () => {
    toast(`병사 2000명, 금 500이 추가되었다. (병사 ${GameState.resources.troop}, 금 ${GameState.resources.gold})`);
  });
}

// ---- 간옹: 챕터1에서 못 만났더라도 소패에서는 반드시 재회하고, 곧바로(친밀도
// 없이) 등용된다. 유비와의 옛 인연을 확인하는 짧은 재회 장면. ----
function triggerGanongReunion() {
  GameState.npcStatus['ganong'] = 'met';
  Dialogue.show([
    { speaker: '간옹', text: '관공 오랜만이오, 현덕 잘 지내는가?' },
    { speaker: '유비', text: '헌화! 자네가 어찌 여기까지 왔는가?' },
    { speaker: '간옹', text: '난처한 상황인듯 한데, 쓰임이 있다면 함께하겠네.' },
  ], () => {
    GameState.recruit('ganong', 0);
    stationRecruitOrRemove('ganong');
    toast('간옹이(가) 합류했다. (명성 +10)');
    updateHUD();
  });
}

// ---- 제갈근: 성문 근처에서 피난민을 돕는 모습을 보고 남쪽 물가까지 호위한다.
// 등용은 되지 않지만(연의에서도 이 시점엔 서로 다른 길을 가는 사이), 끝까지
// 도와주면 명성만 오른다. 도착 판정은 연못 근처 3x3(9칸) 구역 중 아무 곳이나. ----
const JEGALGEUN_SHORE_TILES = (() => {
  const tiles = [];
  for (let y = 24; y <= 26; y++) for (let x = 28; x <= 30; x++) tiles.push({ x, y });
  return tiles;
})();
function triggerJegalgeunEscort() {
  GameState.npcStatus['jegalgeun'] = 'met';
  Dialogue.show([
    { speaker: '피난민', text: '저리 비켜. 여기엔 우리가 먼저 탈거야.' },
    { speaker: '제갈근', text: '모두가 살려고 떠나는 길인데 서로 싸워 무엇하겠소. 노인과 아이부터 태우시오. 나머지는 내가 함께 걷겠소.' },
    { speaker: '관우', text: '난세에 보기 드문 처신이군. 이름이 무엇이오?' },
    { speaker: '제갈근', text: '낭야 양도 사람, 제갈근이라 하오. 장군, 이들을 좀 도와주시겠소?' },
  ], () => {
    GameState.flags.jegalgeunEscorting = true;
    updateHUD();
    centerAlert('제갈근 일행과 함께 남쪽 물가까지 이동하자.', 4000);
  });
}
function checkJegalgeunEscort() {
  if (!GameState.flags.jegalgeunEscorting) return;
  const p = MapView.playerPos;
  if (!p || !JEGALGEUN_SHORE_TILES.some((t) => t.x === p.x && t.y === p.y)) return;
  GameState.flags.jegalgeunEscorting = false;
  MapView.lockMovement(true);
  Dialogue.show([
    { speaker: '제갈근', text: '감사합니다. 덕분에 여기까지 무사히 왔소.' },
    { speaker: '관우', text: '그대 같은 인재라면 우리 형님께서도 반기실 것이오. 함께하지 않겠습니까?' },
    { speaker: '제갈근', text: '말씀은 감사하오나, 이 난세에 가족을 두고 주군을 만들고 싶지않소, 우선 어딘가 정착한다면 그때 다시 고민해보겠소.' },
    { speaker: '관우', text: '아쉽군요. 무운을 빕니다.' },
    { speaker: '제갈근', text: '고향에 어린 아우들이 있는데… 그중 하나는 나보다 훨씬 총명하오. 크게 쓸만 할것이니 만나거든 중히 쓰십시오.' },
  ], () => {
    MapView.lockMovement(false);
    GameState.npcStatus['jegalgeun'] = 'resolved';
    MapView.removeNpc('jegalgeun');
    GameState.addFame(20);
    updateHUD();
    toast('제갈근 일행을 무사히 배웅했다. (명성 +20)');
  });
}

// ---------------- 소패성 원술 침공 ~ 원문사극(연의 16회) ----------------
// "장수 등용 (0/3)" 임무를 채우면 발동. 원술군 5개 부대가 남쪽 대로로
// 처들어와 3칸 전진한 뒤 멈추고, 유비가 여포에게 구원을 청하면 여포·장료
// 군세가 등장해 원문사극(방천화극을 활로 맞혀 화친시키는 장면)으로
// 마무리된다. 실제 삽화 4컷(진궁·여포 대화, 원문사극 준비/화살/명중)은
// assets/illust/sopae_wonmun_{debate,ready,arrow,hit}.jpg.
// 사용자 확인: 다섯 부대를 넓게 흩어두지 말고 1칸 간격의 지그재그(W자
// 모양)로 붙여 세운다.
const SOPAE_WONSUL_ARMIES = [
  { id: 'gyoyu', troop: 8000, x: 17, startY: 24 },
  { id: 'jinran', troop: 8000, x: 18, startY: 26 },
  { id: 'giryeong', troop: 10000, x: 19, startY: 24 },
  { id: 'noebak', troop: 8000, x: 20, startY: 26 },
  { id: 'janghun', troop: 8000, x: 21, startY: 24 },
];
const SOPAE_YEOPO_ARMIES = [
  { id:'yeopo', troop:10000, x:15, endX:17 },
  { id:'jangryo', troop:10000, x:24, endX:21 },
].map(army => ({
  ...army,
  y:26,
  approach:[
    ...Array.from({length:7}, (_, i) => ({x:army.x, y:25-i})),
    ...Array.from({length:Math.abs(army.endX-army.x)}, (_, i) => ({
      x:army.x + Math.sign(army.endX-army.x)*(i+1), y:19,
    })),
  ],
}));

function sopaeFlankRetreat(army) {
  return [...army.approach.slice(0,-1).reverse(), {x:army.x,y:army.y}];
}
function checkSopaeInvasionTrigger() {
  if (GameState.flags.sopaeInvasionStarted) return;
  const newRecruits = GameState.recruited.filter((id) => !(GameState.sopaeRecruitedAtArrival || []).includes(id)).length;
  if (newRecruits < 3) return;
  GameState.flags.sopaeInvasionStarted = true;
  startSopaeWonsulInvasion();
}
function startSopaeWonsulInvasion() {
  MapView.lockMovement(true);
  SOPAE_WONSUL_ARMIES.forEach((a) => {
    ROSTER[a.id].troop = a.troop;
    delete GameState.npcStatus[a.id];
    delete ROSTER[a.id].commanderCaptured;
    MapView.addNpc(a.id, { x:a.x, y:a.startY });
  });
  MapView.panCameraTo(19, 23, 1800);
  setTimeout(() => {
    let remaining = SOPAE_WONSUL_ARMIES.length;
    SOPAE_WONSUL_ARMIES.forEach((a) => {
      const path = [0, 1, 2, 3].map((i) => ({ x: a.x, y: a.startY - i }));
      MapView.walkNpcPath(a.id, path, 260, () => {
        remaining--;
        if (remaining === 0) sopaeInvasionAfterApproach();
      });
    });
  }, 2200);
}
function sopaeInvasionAfterApproach() {
  centerAlert('원술군이 쳐들어온다. 유비를 찾아간다.', 3000);
  setTimeout(() => {
    MapView.setPlayerPos(19, 11);
    MapView.panCameraTo(19, 11, 1500);
    Dialogue.show(STORY.sopae_wonsul_report, () => {
      Dialogue.show(STORY.sopae_jingung_yeopo_debate, () => {
        sopaeSummonYeopoArmies();
      });
    });
  }, 1500);
}
async function sopaeSummonYeopoArmies() {
  SOPAE_YEOPO_ARMIES.forEach((a) => {
    ROSTER[a.id].troop = a.troop;
    delete GameState.npcStatus[a.id];
    delete ROSTER[a.id].commanderCaptured;
    MapView.addNpc(a.id, { x:a.x, y:a.y });
  });
  await bogyangPan(19, 20);
  await Promise.all(SOPAE_YEOPO_ARMIES.map(army => habiWalk(army.id, army.approach, 145)));
  Dialogue.show(STORY.sopae_giryeong_jangbi_standoff, () => {
    Dialogue.show(STORY.sopae_wonmunsageuk, sopaeInvasionRetreat);
  });
}
function sopaeInvasionRetreat() {
  const allArmies = [...SOPAE_WONSUL_ARMIES, ...SOPAE_YEOPO_ARMIES];
  let remaining = allArmies.length;
  allArmies.forEach((a) => {
    const path = a.approach ? sopaeFlankRetreat(a) :
      [1,2,3].map(i => ({x:a.x,y:a.startY-3+i}));
    MapView.walkNpcPath(a.id, path, 200, () => {
      MapView.removeNpc(a.id);
      remaining--;
      if (remaining === 0) {
        MapView.lockMovement(false);
        // panCameraTo로 고정해뒀던 카메라 초점을 풀어, 평소처럼 다시 관우(조작
        // 캐릭터)를 따라가도록 되돌린다 - 안 그러면 컷신 마지막 장면 위치에
        // 카메라가 그대로 멈춰있는다.
        MapView.clearCameraFocus();
        GameState.flags.sopaeInvasionResolved = true;
        updateHUD();
        toast('원술군과 여포군이 물러갔다. 준비되면 유비와 이야기하자.');
      }
    });
  });
}

const SOPAE_SIEGE_FORMATION = [
  {id:'yeopo',x:19,y:22,startY:26,troop:10000},
  {id:'gosun',x:19,y:19,startY:23,troop:5000},
  {id:'jangpae',x:16,y:19,startY:24,troop:5000},
  {id:'songheon',x:17,y:21,startY:26,troop:5000},
  {id:'wisok',x:23,y:20,startY:26,troop:5000},
  {id:'jangryo',x:21,y:21,startY:26},
];

function placeSopaeSiegeArmies(playerIsJangryo = false, approaching = false) {
  for (const army of SOPAE_SIEGE_FORMATION) {
    if (playerIsJangryo && army.id === 'jangryo') continue;
    // 관우 편의 장료군은 편성 기록이 없으므로 다른 부장과 같은 병력을 쓴다.
    const troop = army.troop ?? 5000;
    MapView.addNpc(army.id,{
      x:army.x,y:approaching ? army.startY : army.y,
      label:`${ROSTER[army.id].name} 군세 · 병${troop.toLocaleString()}`,
      sceneArmy:true,personOnly:true,fixed:true,
    });
  }
}

function playSopaeExhibition(onEnd) {
  Battle.showExhibition({
    player: ROSTER.jangbi,
    enemy: ROSTER.yeopo,
    dodgeRounds: [
      [true,false],[false,true],[false,false],[true,false],[true,true],
      [false,true],[true,false],[false,true],[false,false],[true,true],
    ],
    resultLabel: '승부를 가리지 못했다',
    onEnd,
  });
}

function startSopaeFinale() {
  clearTimeout(centerAlertTimer);
  document.getElementById('center-alert').classList.add('hidden');
  stage = 'sopae_finale';
  MapView.lockMovement(true);
  updateHUD();
  Dialogue.show(STORY.sopae_horse_seizure, () => {
    Dialogue.show(STORY.sopae_yeopo_report, () => {
      Dialogue.show(STORY.sopae_siege_standoff, () => {
        playSopaeExhibition(showSopaeSiege);
      });
    });
  });
}

function showSopaeSiege() {
  GameState.flags.sopaeBesieged = true;
  MapView.setPlayerPos(19, 15, 'down');
  for (const [id, x, y] of [['yubi', 18, 15], ['jangbi', 20, 15]]) {
    MapView.removeNpc(id);
    MapView.addNpc(id, { x, y });
  }
  MapView.shelterResidents();
  MapView.setSceneGateClosed('south', true);
  MapView.setSceneGateClosed('north', true);
  placeSopaeSiegeArmies();
  const soldiers = [
    [14,19], [16,19], [18,20], [20,20], [22,19], [24,19],
    [17,23], [21,23], [4,10], [4,16], [35,12], [35,17],
  ];
  MapView.setSceneExtras(soldiers.map(([x, y]) => ({ x, y, archetype:'guard', palette:'iron', _dir:'up' })));
  MapView.panCameraTo(19, 18, 1000);
  Dialogue.show(STORY.sopae_siege_aftermath, goSopaeNorthGate);
}

function placeSopaeNorthGate(playerIsJangryo = false) {
  document.getElementById('screen-explore').classList.add('sopae-night');
  MapView.setSceneGateClosed('south',true);
  MapView.setSceneGateClosed('north',false);
  const opponent = playerIsJangryo ? ['gwanwoo',8,6] : ['jangryo',8,8];
  for (const [id,x,y] of [['jangbi',9,4],['yubi',9,5],opponent]) {
    MapView.removeNpc(id);
    const sprite = id === 'gwanwoo' ? {key:'hero_gwanwoo',fw:136,fh:144,sx:.43,sy:.445} : undefined;
    MapView.addNpc(id,{x,y,sprite,label:ROSTER[id].name,personOnly:true,formation:true,fixed:true});
  }
  drawSopaeRefugees(0);
}

function goSopaeNorthGate() {
  MapView.setPlayerPos(8,6,'down');
  placeSopaeNorthGate();
  MapView.clearCameraFocus();
  MapView.walkNpcPath('jangryo', [{ x:8, y:7 }], 220, () => {
    Dialogue.show(STORY.sopae_north_gate, startSopaeGateDuel);
  });
}

function drawSopaeRefugees(steps) {
  const refugees = [
    { x:9, y:6, archetype:'woman', palette:'dust', _dir:'up' },
    { x:9, y:7, archetype:'child', palette:'ash', _dir:'up' },
    { x:9, y:8, archetype:'porter', palette:'earth', _dir:'up' },
  ];
  MapView.setSceneExtras(refugees.map((person) => ({ ...person, y:person.y - steps })).filter((person) => person.y >= 2));
}

function evacuateSopaeParty(onDone) {
  const exits = [['jangbi',3],['yubi',4]].map(([id,fromY]) => new Promise(resolve => {
    const path = Array.from({length:fromY-1},(_,i)=>({x:9,y:fromY-i}));
    MapView.walkNpcPath(id,path,220,() => { MapView.removeNpc(id); resolve(); });
  }));
  const refugees = new Promise(resolve => {
    let steps = 0;
    const timer = setInterval(() => {
      drawSopaeRefugees(++steps);
      if (steps < 7) return;
      clearInterval(timer);
      resolve();
    }, 190);
  });
  Promise.all([...exits,refugees]).then(onDone);
}

function startSopaeGateDuel() {
  const playerIsJangryo = GameState.mainHero === 'jangryo';
  const enemy = ROSTER[playerIsJangryo ? 'gwanwoo' : 'jangryo'];
  Battle.start({
    player:GameState.heroData(), enemy, night:true,
    goal:`${enemy.name}와 승부를 겨루세요.`,
    onEnd:({outcome,playerHp}) => {
      GameState.heroHp = playerHp;
      const gwanwooWon = (outcome === 'win') !== playerIsJangryo;
      const lines = gwanwooWon ? STORY.sopae_north_gate_gwanwoo_win : STORY.sopae_north_gate_jangryo_win;
      evacuateSopaeParty(() => Dialogue.show(lines, () => {
        if (!playerIsJangryo) { leaveSopae(); return; }
        MapView.walkNpcPath('gwanwoo',[{x:8,y:5},{x:8,y:4},{x:8,y:3}],220,finishJangryoSopaeSiege);
      }));
    },
  });
}

function leaveSopae() {
  const explore = document.getElementById('screen-explore');
  MapView.setPlayerPos(8, 5, 'up');
  setTimeout(() => {
    MapView.setPlayerPos(8, 4);
    explore.classList.add('sopae-blackout');
    setTimeout(() => {
      MapView.setPlayerPos(8, 3);
      GameState.flags.sopaeLost = true;
      stage = 'heodo_departure';
      updateHUD();
      showSopaeOwnership('yubi','yeopo');
      explore.classList.remove('sopae-blackout', 'sopae-night');
      setTimeout(()=>Dialogue.show(STORY.sopae_heodo_departure, startHeodoAudience),1300);
    }, 550);
  }, 300);
}

// 회수평야에서 관우군/유비군 중 어느 쪽이든 전투에서 완전히 무너지면(resolveArmyBattle의
// playerDown 분기) 협공을 뚫지 못한 것으로 보고 이 장면을 처음부터 다시 시도하게 한다.
function handleHoesuDefeat() {
  if (GameState.flags.hoesuCleared) return;
  endWarInitiative();
  MapView.lockMovement(true);
  Dialogue.show([{ speaker: '내레이션', text: '결국 원술과 여포의 협공에 무너지고 말았다...' }], () => {
    showChoice('전열을 가다듬어 다시 시도해야 한다.', [
      { label: '다시 도전한다', cb: () => goGwangneungRetreat() },
    ]);
  });
}

// 관우군이 무너져도 유비군이 살아있다면 곧바로 재도전시키지 않는다 - 관우가
// 미끼로 적을 붙잡아준 사이 유비군만 무사히 관문까지 가면 되는 구도라, 이
// 경우는 관우를 이후 턴에서 빼고(activateWarUnit) 유비군 호위만 계속한다.
// 유비군이 무너진 경우(관우 생사 무관)에는 호위 대상을 잃은 것이므로 그대로
// 재도전(handleHoesuDefeat)으로 넘어간다.
function handleHoesuArmyDown(wasGwanwooArmy) {
  if (GameState.flags.hoesuCleared) return;
  const yubiAlive = GameState.allyArmy && GameState.allyArmy.troop > 0;
  if (wasGwanwooArmy && yubiAlive) {
    GameState.flags.hoesuGwanwooDown = true;
    StatusEffects.clearArmyStatus(GameState.mainHero);
    StatusEffects.unlinkChain(GameState.mainHero);
    updateHUD();
    MapView.render();
    toast('관우군이 무너졌다! 하지만 유비군은 아직 무사하다 - 유비군만이라도 관문까지 이끌자.');
    return;
  }
  if (!yubiAlive) MapView.removeNpc('yubi');
  handleHoesuDefeat();
}

// 수춘성에서 사로잡아 등용 대기 중이던 적장이 있어도, 광릉 도주 중까지
// 계속 붙잡아둘 상황이 아니다 - 이 장면 시작과 함께 모두 풀려나 원술에게
// 돌아간 것으로 처리한다. releaseCapturedOnDefeat와 달리 아군이 진 것도
// 아니라 문구만 다르다 - 상태값은 똑같이 'routed'를 써서, 이번 장면에서
// 추격자로 다시 등장해도 서사적으로 어긋나지 않게 한다.
function releaseCapturedForRetreat() {
  if (!GameState.capturedCommanders.length) return;
  const names = GameState.capturedCommanders.map((id) => ROSTER[id].name).join(', ');
  for (const id of GameState.capturedCommanders) GameState.npcStatus[id] = 'routed';
  GameState.capturedCommanders = [];
  toast(`사로잡아 두었던 ${names}이(가) 혼란을 틈타 모두 원술에게 돌아갔다.`);
}

// ---------------- 유주 어양 : 장순의 난 (군세전투 튜토리얼) ----------------
// 유우의 천거 -> 유비 막사에서 군세 편성(관우군) -> 유비군이 먼저 출발해 패퇴 ->
// 관우군이 행동력을 소모해 뒤따라가 [일기토(무조건 거절)]/[전투]로 격파 ->
// 막사로 복귀해 군세 해산 -> 공손찬이 죄를 사면하고 평원현령으로 천거(메시지) ->
// 곧바로 반동탁연합 소집 소식. 군세로 전환된 동안에는 (장수 혼자 돌아다닐 때와
// 달리) 한 칸 이동할 때마다 행동력을 소모한다.
function handleYuwoo() {
  if (!GameState.flags.jangsunStarted) {
    Dialogue.show(STORY.jangsun_call, () => {
      GameState.flags.jangsunStarted = true;
      updateHUD();
    });
  } else if (GameState.npcStatus['jangsun'] === 'resolved') {
    Dialogue.show([{ speaker: '유우', text: '그대 덕분에 이 땅에 다시 평화가 찾아왔네. 참으로 고맙네.' }]);
  } else if (!GameState.army) {
    Dialogue.show([{ speaker: '유우', text: '어서 막사로 가서 유비 공과 상의하시게.' }]);
  } else {
    Dialogue.show([{ speaker: '유우', text: '장순의 반란군이 아직 근방에 있다 하네. 부디 조심하시게.' }]);
  }
}

function offerJangsunArmyGuide() {
  const openFormation = () => openArmyBox(startJangsunCampaign);
  if (GameState.flags.jangsunArmyGuideDone) { openFormation(); return; }
  const finish = () => {
    GameState.flags.jangsunArmyGuideDone = true;
    openFormation();
  };
  Dialogue.show([{
    speaker:'공손찬',
    text:'관우, 혼자 무기를 들고 나설 때와 군사를 이끌 때는 다르네. 출정하기 전에 군세를 꾸리는 법부터 짚어주랴?',
    choices:[
      {label:'설명을 듣는다',cb:()=>showJangsunArmyGuide(finish)},
      {label:'설명을 생략한다',cb:finish},
    ],
  }]);
}

function showJangsunArmyGuide(onDone) {
  const box = document.getElementById('army-box');
  const scroll = document.getElementById('army-formation-body');
  const dialogue = document.getElementById('dialogue-box');
  const explore = document.getElementById('screen-explore');
  const line = (text, target) => ({speaker:'공손찬',text,target});
  let highlighted = null;
  const highlight = id => {
    highlighted?.classList.remove('army-guide-highlight');
    const target = id ? document.getElementById(id) : null;
    highlighted = target?.closest('.army-formation-row') || target;
    highlighted?.classList.add('army-guide-highlight');
  };

  openArmyBox(null,{preview:true});
  Dialogue.show([
    line('여기서 출전할 병사의 수를 정하게. 편성할 수 있는 병력과 최소 인원은 아래에 적혀 있네.','army-troop-slider'),
    line('보병은 활이나 말 없이도 꾸릴 수 있네. 궁병은 떨어진 곳에서도 적을 쏠 수 있고, 기병은 같은 행동력으로 더 멀리 움직이지.','army-unittype-list'),
    line('궁병 한 명에 활 하나, 기병 한 명에 말 한 필이 필요하네.','army-unittype-list'),
    line('활과 군마는 장터 상인에게서 살 수 있네. 원하는 만큼 편성되지 않으면 여기 적힌 보유량을 살펴보게.','army-unittype-list'),
    line('보병은 궁병에게, 궁병은 기병에게, 기병은 보병에게 유리하네. 사거리와 이동 거리도 함께 살펴서 유리한 자리에서 맞붙게.','army-unittype-list'),
    line('군세장은 부대를 직접 이끄는 장수일세. 통솔이 높을수록 더 많은 병사를 거느릴 수 있지.','army-title'),
    line('부장은 군세장과 함께 싸우네. 무예가 뛰어난 부장은 군세의 무력을 높이고, 발 빠른 부장은 먼저 공격하는 데도 보탬이 되지.','army-generals-list'),
    line('책사는 계책을 맡네. 누구를 데려가느냐에 따라 전장에서 쓸 수 있는 책략이 달라지지. 후보 이름 옆에 어떤 책략을 쓰는지 살펴보게.','army-deputy-toggle'),
    line('무력 등급은 맞붙었을 때의 전력, 지력 등급은 책략을 다루는 데 얼마나 유리한지 보여주네. 등급이 같아도 병력과 사기에 따라 싸움은 달라지지.','army-power'),
  ],()=>{
    highlight();
    box.classList.add('hidden');
    box.classList.remove('army-guide-preview');
    box.style.removeProperty('--army-guide-height');
    box.inert = false;
    Dialogue.show([
      line('군세는 움직일 때도, 싸울 때도 행동력을 쓰네. 적 앞에 닿았을 때 싸울 여력을 남겨두게.','hud-ap'),
      line('바닥에 빛나는 칸이 그대 군세의 사거리일세. 적군이 그 안에 들어오면 맞붙을 수 있지.','game-canvas'),
      line('그럼, 승전보를 기다리지!'),
    ],()=>{
      highlight();
      explore.classList.remove('army-range-guide');
      MapView.render();
      onDone();
    },({target})=>{
      highlight(target === 'game-canvas' ? null : target);
      explore.classList.toggle('army-range-guide',target === 'game-canvas');
      MapView.render();
    });
  },({target})=>{
    const height = MapView.isRotatedPresentation() ? window.innerWidth : window.innerHeight;
    box.style.setProperty('--army-guide-height',`${height-dialogue.offsetHeight-48}px`);
    highlight(target);
    if (highlighted && scroll.contains(highlighted)) {
      scroll.scrollTop = highlighted.offsetTop - scroll.offsetTop
        - (scroll.clientHeight - highlighted.offsetHeight) / 2;
    }
  });
}

function startJangsunCampaign() {
  Dialogue.show(STORY.jangsun_yubi_depart, () => {
    MAPS.pyeongwon.apMovement = true; // 군세로 전환되면 이동에 행동력을 소모한다
    GameState.ap = effectiveApMax();
    GameState.flags.jangsunAppeared = true;
    MapView.addNpc('jangsun');
    updateHUD();
    toast('유비군이 먼저 앞서나갔다. 서둘러 뒤따르자.');
    // 안내 메시지가 화면에 떠 있는 동안(약 2.2초)에는 플레이어가 먼저 움직여버릴 수
    // 있어, 메시지가 꺼지기 직전에 유비가 남쪽으로 떠나는 모습을 보여준다. 그동안
    // 플레이어 이동은 잠가, 유비가 앞서 나가는 장면에 자연히 시선이 가게 한다.
    MapView.lockMovement(true);
    setTimeout(() => {
      animateYubiDeparture(() => MapView.lockMovement(false));
    }, 1500);
  });
}

// 유비가 선봉대를 이끌고 먼저 출발하는 모습을 보여준 뒤(남쪽 출정로 방향으로
// 최대 8칸, 지도 끝을 넘지 않는 선에서 이동) 막사에서 사라진다 - 다음 턴에
// 유비군 패퇴 소식이 오는 것과 맞물려, "유비가 먼저 갔다"는 대사만 있고 정작
// 화면에는 그대로 서 있는 어색함을 없앤다. 관우가 장순을 처치하면 다시
// 이 자리(원래 좌표)로 불러온다.
function animateYubiDeparture(onDone) {
  const n = MAPS.pyeongwon.npcs.find((npc) => npc.id === 'yubi');
  if (!n) { if (onDone) onDone(); return; }
  const homeX = n.x, homeY = n.y;
  MapView.removeNpc('yubi');
  MapView.addNpc('yubi',{x:homeX,y:homeY,sceneArmy:true,label:'유비군'});
  const steps = Math.max(1, Math.min(8, MAPS.pyeongwon.height - 1 - homeY));
  const path = Array.from({length:steps},(_,i)=>({x:homeX,y:homeY+i+1}));
  MapView.walkNpcPath('yubi',path,150,()=>{
    MapView.removeNpc('yubi');
    if (onDone) onDone();
  });
}

function disbandJangsunArmy() {
  dissolveArmy('army');
  MAPS.pyeongwon.apMovement = false;
  updateHUD();
  Dialogue.show(STORY.jangsun_victory, () => {
    GameState.addFame(60); // 메인퀘스트: 장순의 난 평정
    toast('명성 +60');
    updateHUD();
    Dialogue.show(STORY.jangsun_aftermath, () => {
      GameState.flags.pyeongwonGranted = true;
      toast('평원의 군량 생산량이 매달 반영됩니다.');
      updateHUD();
      Dialogue.show(STORY.act2_call, () => {
        GameState.flags.act2 = true;
        updateHUD();
      });
    });
  });
}

function resolveJangsunBattle(result) {
  if (result.winner === 'player') {
    Dialogue.show([{ speaker: '내레이션', text: `치열한 접전 끝에 장순의 반란군을 격파했다! (아군 병력 ${result.playerTroopsLeft}명)` }], () => {
      GameState.npcStatus['jangsun'] = 'resolved';
      MapView.removeNpc('jangsun');
      MapView.addNpc('yubi'); // 반란이 진압되었으니 막사로 돌아온 유비를 다시 보여준다
      toast('막사로 돌아가 유비에게 보고하고 군세를 해산하자.');
    });
  } else {
    Dialogue.show([{ speaker: '내레이션', text: `아군이 장순의 반란군에 크게 밀려 무너졌다. (아군 병력 ${result.playerTroopsLeft}명 남음)` }], () => {
      showChoice('아직 힘이 부족한 것 같다. 어떻게 할까?', [
        { label: '처음부터 다시 시작', cb: () => showScreen('screen-title') },
        { label: '어양에서 다시 시작', cb: () => restoreToPyeongwonCheckpoint() },
      ]);
    });
  }
}

function startYeopoAssistScene() {
  Dialogue.show(STORY.warmap_yeopo_taunt, () => {
    Dialogue.show(STORY.warmap_jangbi_out, () => {
      Dialogue.show(STORY.warmap_jangbi_push, () => {
        showChoice('장비를 도와야 한다!', [
          { label: '도와준다', cb: () => {
            Battle.start({
              player: GameState.heroData(),
              enemy: ROSTER.yeopo,
              startHp: heroCurrentHp(),
              retreatAt: 0.3,
              onEnd: (result) => {
                GameState.heroHp = result.playerHp;
                updateHUD();
                if (result.outcome === 'lose') {
                  endWarInitiative();
                  engagementBudget = null;
                  MapView.lockMovement(true);
                  releaseCapturedOnDefeat();
                  Dialogue.show(STORY.warmap_yeopo_defeat, () => {
                    showChoice(`${GameState.heroData().name}이(가) 여포 저지에 실패했다. 어떻게 할까?`, [
                      { label: '어양에서 다시 시작', cb: () => restoreToPyeongwonCheckpoint() },
                      { label: '메인 화면으로', cb: () => showScreen('screen-title') },
                    ]);
                  });
                  return;
                }
                GameState.npcStatus['yeopo'] = 'fled';
                MapView.removeNpc('yeopo');
                checkWarmapClear();
              },
            });
          } },
        ]);
      });
    });
  });
}

function goEnding(chapter = 1) {
  document.getElementById('ending-title').textContent =
    stage === 'hanae_departed' ? '장료 편 · 하내 완료'
      : stage === 'changan_departed' ? '장료 편 · 장안 탈출 완료'
      : chapter === 2 ? '챕터 2 · 군웅할거 완료' : '챕터1 클리어';
  const continueButton = document.getElementById('btn-ending-continue');
  const canEnterChapter3 = chapter === 2 && GameState.mainHero === 'gwanwoo' && GameState.flags.sopaeRecoveryComplete;
  continueButton.classList.toggle('hidden', chapter === 2 && !canEnterChapter3);
  continueButton.textContent = canEnterChapter3 ? '계승하여 챕터3로' : '계승하여 챕터2로';
  continueButton.onclick = canEnterChapter3 ? continueToChapter3 : continueToChapter2;
  document.getElementById('btn-ending-map').hidden = chapter !== 2;
  showScreen('screen-ending');
  const list = GameState.recruited.map((id) => ROSTER[id].name).join(', ') || '없음';
  document.getElementById('ending-summary').innerHTML =
    `플레이 장수: ${ROSTER[GameState.mainHero].name}<br>` +
    `최종 날짜: ${GameState.dateLabel()}<br>` +
    `등용한 장수 (${GameState.recruited.length}명): ${list}<br>` +
    `자원 — 쌀 ${GameState.resources.rice.toLocaleString()} · 금 ${GameState.resources.gold} · 병사 ${GameState.resources.troop}`;
}

// 일기토 승리(패배가 아닌 모든 종료)시 명성 +10 — 등용/메인퀘스트 명성과 별개로 항상 적용
BattleEvents.on('battleEnd', (payload) => {
  if (!payload.exhibition && payload.outcome !== 'lose') {
    GameState.addFame(10);
    updateHUD();
  }
});

// 전쟁맵에서의 일기토 승패는 군세 사기에 반영된다 (승 +10, 패 -10)
BattleEvents.on('battleEnd', (payload) => {
  if (stage !== 'warmap') return;
  if (payload.outcome === 'win') GameState.changeMorale(10);
  else if (payload.outcome === 'lose') GameState.changeMorale(-10);
});

// ---------------- 부팅 ----------------
// 인트로(타이틀) -> 챕터 고르기 -> 당시 세력 설명 -> 장수 고르기 순서로 진행한다.
function enterFullscreen() {
  if (!document.fullscreenElement && document.fullscreenEnabled) {
    return document.documentElement.requestFullscreen().catch(() => {});
  }
}

document.getElementById('btn-start').onclick = () => {
  enterFullscreen();
  showScreen('screen-chapter');
};
document.getElementById('btn-chapter-back').onclick = () => {
  showScreen('screen-title');
  document.getElementById('btn-start').focus();
};

const chapterPreviewArt = document.getElementById('chapter-preview-art');
const chapterNextButton = document.getElementById('btn-chapter-next');
const chapterChoices = [
  {id:'chapter-card-1', art:'assets/illust/dowon_oath.jpg', next:'screen-factions', maps:['takhyeon']},
  {id:'chapter-card-2', art:'assets/illust/habi_yeopo_march.jpg', next:'screen-factions-2', maps:['seoju','changan']},
  {id:'chapter-card-3', art:'assets/illust/guandu-chapter-preview.webp', next:'screen-factions-3', maps:['sopae_chapter3']},
];
for (const choice of chapterChoices) {
  const card = document.getElementById(choice.id);
  card.onclick = () => {
    for (const entry of chapterChoices) {
      document.getElementById(entry.id).setAttribute('aria-pressed', String(entry === choice));
    }
    if (chapterPreviewArt.getAttribute('src') !== choice.art) {
      chapterPreviewArt.src = choice.art;
      chapterPreviewArt.parentElement.style.setProperty('--illustration-fill', `url(${JSON.stringify(chapterPreviewArt.src)})`);
      chapterPreviewArt.hidden = false;
      chapterPreviewArt.getAnimations().forEach(animation => animation.cancel());
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        chapterPreviewArt.animate([{opacity:0, transform:'translateY(5px)'},{opacity:1, transform:'none'}], 240);
      }
    }
    chapterNextButton.disabled = false;
    chapterNextButton.onclick = () => {
      choice.maps.forEach(warmFieldMap);
      showScreen(choice.next);
    };
  };
}
document.querySelectorAll('#screen-chapter .pick-card[data-ready="false"]').forEach((btn) => {
  btn.onclick = () => toast('준비 중인 챕터입니다.');
});

for (const reader of document.querySelectorAll('.faction-reader')) {
  const buttons = [...reader.querySelectorAll('.faction-row')];
  const fields = ['.fname','.floc','.fdetail'];
  const output = ['.faction-reading-name','.faction-reading-place','.faction-reading-text']
    .map(selector => reader.querySelector(selector));
  const showFaction = button => {
    for (const item of buttons) item.setAttribute('aria-pressed',String(item === button));
    fields.forEach((selector,i) => {
      output[i].textContent = button.querySelector(selector).textContent;
    });
    reader.querySelector('.faction-reading').scrollTop = 0;
  };
  for (const button of buttons) button.onclick = () => showFaction(button);
  showFaction(buttons[0]);
}

document.getElementById('btn-faction-back').onclick = () => showScreen('screen-chapter');
document.getElementById('btn-faction-next').onclick = () => showScreen('screen-select');
document.getElementById('btn-faction2-back').onclick = () => showScreen('screen-chapter');
document.getElementById('btn-faction2-next').onclick = () => showScreen('screen-select-2');
document.getElementById('btn-faction3-back').onclick = () => showScreen('screen-chapter');
document.getElementById('btn-faction3-next').onclick = () => showScreen('screen-select-3');
document.getElementById('btn-select3-back').onclick = () => showScreen('screen-factions-3');

document.querySelectorAll('.hero-card').forEach((card) => {
  if (card.dataset.ready === 'false') {
    card.onclick = () => toast('준비 중인 장수입니다.');
    return;
  }
  card.onclick = () => {
    if (card.dataset.chapter === '3') {
      enterChapter3();
      return;
    }
    if (card.dataset.chapter === '2') {
      enterChapter2(card.dataset.hero);
      return;
    }
    restoreSopaeRoster();
    GameState.reset(card.dataset.hero);
    MAPS.pyeongwon.apMovement = false; // 이전 회차의 장순의 난 군세 이동모드가 남아있지 않도록 초기화
    GameState.flags.takhyeonOpening = 'rescue';
    goTakhyeonFree();
    Dialogue.show(STORY.intro, startTakhyeonMarket);
  };
});

// ---------------- 챕터 2 (장료) · 장안 ----------------
const CHANGAN_RESIDENTS = Object.keys(STORY.changan_residents);
const CHANGAN_GUARDS = Object.keys(CHANGAN_GUARD_TROOPS);
const CHANGAN_ENEMY_ID = 'gwaksa';
const CHANGAN_PURSUER = 'igak';
const CHANGAN_PURSUER_START = { x:12, y:36 };
const CHANGAN_ENEMIES = { jangje:200, beonjo:200, igak:5000, gwaksa:2000 };
const CHANGAN_VICTORY_RECRUITS = { jangje:50, beonjo:40 };
const CHANGAN_ORIGINAL_ARMIES = Object.fromEntries(
  Object.keys(CHANGAN_ENEMIES).map((id) => [id, { troop:ROSTER[id].troop, morale:ROSTER[id].morale, rice:ROSTER[id].rice }]),
);

function restoreChanganEnemyArmies() {
  for (const [id, army] of Object.entries(CHANGAN_ORIGINAL_ARMIES)) Object.assign(ROSTER[id], army);
}

function remainingChanganGuards() {
  return CHANGAN_GUARDS.filter((id) => GameState.npcStatus[id] !== 'resolved');
}

function migrateChanganEscape() {
  const { flags, npcStatus, warLocks } = GameState;
  if (flags.changanEscapeRevision) return;
  flags.changanEscapeRevision = true;
  if (npcStatus.gwaksa === 'routed' || npcStatus.changan_patrol === 'routed') npcStatus.jangje = 'routed';
  if (npcStatus.changan_igak === 'routed') npcStatus.beonjo = 'routed';
  if (flags.changanPhase === 'escape') {
    for (const id of CHANGAN_GUARDS) npcStatus[id] = 'resolved';
    npcStatus.gwaksa = 'routed';
  } else {
    delete npcStatus.gwaksa;
    if (flags.changanPhase === 'battle') {
      flags.changanPhase = 'muster';
      if (GameState.army && npcStatus.changan_market_guard === 'resolved') GameState.army.troop += 270;
    }
  }
  delete flags.changanEnemyTroops;
  delete flags.changanRetryTroops;
  for (const id of [...Object.keys(CHANGAN_ENEMIES), 'changan_patrol', 'changan_igak', 'changan_vanguard']) {
    delete warLocks[id];
  }
}

function addChanganPursuer() {
  const point = GameState.flags.changanPursuerPos ?? CHANGAN_PURSUER_START;
  MapView.removeNpc(CHANGAN_PURSUER);
  if (GameState.flags.changanSkirmishReady && GameState.npcStatus.igak !== 'routed') {
    MapView.addNpc(CHANGAN_PURSUER, point);
  }
}

function marchChanganPursuer() {
  if (!MapView.npcPos(CHANGAN_PURSUER)) return;
  changanPursuerMarching = true;
  MapView.lockMovement(true);
  const moveBudget = 6;
  engagementBudget = null;
  MapView.runAiTurn((engaged, meta) => {
    changanPursuerMarching = false;
    if (stage !== 'changan') return;
    GameState.flags.changanPursuerPos = MapView.npcPos(CHANGAN_PURSUER);
    MapView.lockMovement(false);
    updateHUD();
    if (engaged && meta) {
      engagementBudget = Math.max(0, moveBudget - meta.apUsed);
      openChanganBattleMenu(CHANGAN_PURSUER);
    }
  }, [CHANGAN_PURSUER], moveBudget);
}

function igniteChangan() {
  for (const [x, y] of [[17,18], [44,24], [46,32], [62,31], [77,23], [84,31], [88,32]]) {
    StatusEffects.igniteTile('changan', x, y, { ticks: 1 });
  }
}
const CHANGAN_RECRUITS = {
  janggi: '낙양에서 온 피란민들의 명단을 챙겼습니다. 장군께서 사람들을 돌보신다면 저도 돕겠습니다.',
  dugi: '길을 잃은 사람들에게 장안 길을 알려주고 있었소. 장군 곁에서 도울 일이 있다면 함께 가겠소.',
  wangneung: '왕윤 어른의 집안도 피해야 하오. 나와 한 합 겨뤄, 믿고 따라갈 장수인지 보여주시오.',
};

function unheardChanganResidents() {
  return CHANGAN_RESIDENTS.filter((id) => !GameState.npcStatus[id]);
}

function loadChangan() {
  engagementBudget = null;
  migrateChanganEscape();
  if (GameState.flags.changanPhase === 'palace') GameState.flags.changanPhase = 'rumors';
  // 이전 장안 저장본은 고순 합류 이후에도 장터에 도착하기 전까지 군세가 없었다.
  if (GameState.flags.changanPhase === 'muster' && !GameState.army) prepareChanganArmy();
  GameState.flags.changanAlarm = !['rumors', 'report'].includes(GameState.flags.changanPhase);
  GameState.flags.changanReportReady = GameState.flags.changanPhase === 'report';
  GameState.flags.changanGuardReady = ['orders', 'muster'].includes(GameState.flags.changanPhase);
  GameState.flags.changanSkirmishReady = ['orders', 'muster', 'battle'].includes(GameState.flags.changanPhase);
  if (GameState.army && !GameState.flags.changanCavalry) equipChanganCavalry();
  if (GameState.army) supplyChanganArmy();
  if (['changan_adviser', 'dugi'].includes(GameState.army?.deputy)) {
    GameState.army.deputy = GameState.heroData().routeAdviser;
  }
  if (GameState.flags.changanAlarm) igniteChangan();
  MAPS.changan.apMovement = !!GameState.army;
  MapView.lockMovement(false);
  for (const [id, troop] of Object.entries(CHANGAN_ENEMIES)) {
    ROSTER[id].troop = GameState.flags.changanEnemyTroops?.[id] ?? troop;
    ROSTER[id].morale = GameState.flags.changanEnemyMorale?.[id] ?? 100;
    ROSTER[id].rice = GameState.flags.changanEnemyRice?.[id];
  }
  MapView.load('changan', {
    onInteract: interactChangan,
    onAmbientInteract: runAmbientEvent,
    onApSpent: updateActionHud,
    onApBlocked: () => centerAlert('행동력이 부족하다. 휴식해서 회복하자.'),
    onStep: () => {
      renderMinimap();
      const { x, y } = MapView.playerPos;
      const gate = MAPS.changan.exit;
      if (x < gate.x || y < gate.top || y > gate.bottom) return;
      if (GameState.flags.changanPhase === 'escape') finishChangan();
    },
  });
  addChanganPursuer();
  MapView.setSceneGateClosed('east', GameState.flags.changanPhase !== 'escape');
  if (GameState.flags.changanAlarm) closeChanganExploration();
  for (const id of Object.keys(CHANGAN_ENEMIES)) {
    const status = GameState.npcStatus[id];
    if (status === 'routed' || (status === 'captured' && !ROSTER[id].deputy)) MapView.removeNpc(id);
  }
}

function closeChanganExploration() {
  for (const id of [...CHANGAN_RESIDENTS, 'sangin', 'seongryeom', 'wisok', ...Object.keys(CHANGAN_RECRUITS)]) MapView.removeNpc(id);
}

function startChangan() {
  stage = 'changan';
  GameState.year = 192;
  GameState.month = 4;
  GameState.resources.troop = 340;
  GameState.flags.changanPhase = 'rumors';
  loadChangan();
  updateHUD();
  Dialogue.show(STORY.changan_arrival);
}

function showFocusedMapDialogue(lines, onDone) {
  mapBriefingActive = true;
  MapView.lockMovement(true);
  function showShot(index) {
    const line = lines[index];
    if (!line) {
      MapView.clearCameraFocus();
      mapBriefingActive = false;
      MapView.lockMovement(false);
      onDone?.();
      return;
    }
    const showLine = () => Dialogue.show([line], () => showShot(index + 1));
    const point = line.focus === GameState.mainHero ? MapView.playerPos : MapView.npcPos(line.focus);
    if (point) MapView.panCameraTo(point.x, point.y, 480, showLine);
    else showLine();
  }
  showShot(0);
}

function interactChangan(id, context) {
  if (mapBriefingActive || changanPursuerMarching || Dialogue.isActive() || !document.getElementById('choice-box').classList.contains('hidden')) return;
  engagementBudget = null;
  if (ROSTER[id]?.kind === 'merchant') { openMerchantShop(id); return; }
  const flags = GameState.flags;
  if (flags.changanPhase === 'rumors' && CHANGAN_RESIDENTS.includes(id)) {
    const firstMeeting = !GameState.npcStatus[id];
    Dialogue.show(STORY.changan_residents[id], () => {
      GameState.npcStatus[id] = 'met';
      if (firstMeeting && id === 'changan_merchant') {
        GameState.addResource({ gold:50 });
        toast('낙양에서 온 상인에게 금 50을 받았다.');
      }
      if (firstMeeting && id === 'changan_refugee') {
        GameState.addFame(10);
        toast('피란민을 도와 명성이 10 올랐다.');
      }
      updateHUD();
      if (unheardChanganResidents().length === 0) {
        flags.changanPhase = 'report';
        flags.changanReportReady = true;
        MapView.addNpc('isuk');
        updateHUD();
        Dialogue.show([{ speaker:'장료', text:'이야기를 다 들었으니, 동쪽 병영 근처의 이숙에게 알리자.' }]);
      }
    });
    return;
  }
  if (id === GameState.mainHero && context?.selfClick && GameState.army) {
    attemptStrategySelf(id);
    return;
  }
  if (id === 'isuk' && flags.changanPhase === 'report') {
    Dialogue.show(STORY.changan_coup, () => {
      flags.changanPhase = 'orders';
      flags.changanReportReady = false;
      flags.changanOrdersReady = true;
      flags.changanAlarm = true;
      flags.changanGuardReady = true;
      flags.changanSkirmishReady = true;
      MapView.removeNpc('isuk');
      MapView.clearAmbientEvents();
      igniteChangan();
      closeChanganExploration();
      for (const target of ['gosun', ...CHANGAN_GUARDS, ...Object.keys(CHANGAN_ENEMIES)]) MapView.addNpc(target);
      updateHUD();
      Dialogue.show(STORY.changan_alarm, () => showFocusedMapDialogue(STORY.changan_briefing));
    });
    return;
  }
  if (GameState.army && Object.hasOwn(CHANGAN_ENEMIES, id)) {
    openChanganBattleMenu(id);
    return;
  }
  if (CHANGAN_GUARDS.includes(id)) {
    if (flags.changanPhase !== 'muster' || GameState.npcStatus[id] === 'resolved') return;
    const last = remainingChanganGuards().length === 1;
    const troop = CHANGAN_GUARD_TROOPS[id];
    const text = last
      ? `장군! 기다리고 있었습니다. 수비대 ${troop}명이 합류합니다!`
      : `장군, 수비대 ${troop}명이 합류합니다! 남은 수비대도 구해 주십시오.`;
    const lines = [{ speaker:ROSTER[id].name, text }, ...(last ? STORY.changan_muster : [])];
    Dialogue.show(lines, () => {
      GameState.army.troop += troop;
      GameState.ap = GameState.apMax;
      GameState.npcStatus[id] = 'resolved';
      MapView.removeNpc(id);
      if (last) {
        flags.changanPhase = 'battle';
        flags.changanGuardReady = false;
      }
      updateHUD();
    });
    return;
  }
  switch (id) {
    case 'gosun':
      if (flags.changanPhase === 'orders') musterChanganArmy();
      return;
    case 'wisok':
      if (heroCurrentHp() <= 0) { toast('휴식으로 체력을 회복한 뒤 다시 도전하자.'); return; }
      challengeWarrior(id, context, { guaranteedRecruit:true });
      return;
    case 'seongryeom':
      Dialogue.show(STORY.changan_seongryeom, () => recruitChangan('seongryeom', 100));
      return;
    default:
      if (Object.hasOwn(CHANGAN_RECRUITS, id)) meetChanganRecruit(id, context);
  }
}

function musterChanganArmy() {
  Dialogue.show(STORY.changan_orders, () => {
    GameState.recruit('gosun', 0);
    prepareChanganArmy();
    MAPS.changan.apMovement = true;
    MapView.removeNpc('gosun');
    GameState.flags.changanGuardReady = true;
    GameState.flags.changanSkirmishReady = true;
    for (const id of Object.keys(CHANGAN_ENEMIES)) MapView.addNpc(id);
    GameState.flags.changanPhase = 'muster';
    for (const id of CHANGAN_GUARDS) MapView.addNpc(id);
    updateHUD();
    toast('고순이 합류하고 이숙이 책사를 맡았습니다. 기병은 행동력 2로 길 3칸을 이동합니다.');
  });
}

function recruitChangan(id, troop) {
  const army = GameState.army;
  GameState.recruit(id, army ? 0 : troop);
  if (army) {
    army.troop += troop;
    if (!isScholarType(ROSTER[id])) army.generals.push(id);
  }
  MapView.removeNpc(id);
  updateHUD();
  toast(`${ROSTER[id].name}이(가) 여포군에 합류했습니다!`);
}

function meetChanganRecruit(id, context) {
  const candidate = ROSTER[id];
  const lines = [];
  if (context?.firstDiscovery && context.discoveryText) {
    lines.push({ speaker:'내레이션', text:context.discoveryText });
  }
  GameState.npcStatus[id] = 'met';
  lines.push({ speaker:candidate.name, text:CHANGAN_RECRUITS[id] });
  if (id !== 'wangneung') {
    Dialogue.show(lines, () => {
      showChoice(`${candidate.name}에게 함께 가자고 할까요?`, [
        { label:'함께 가자', cb:() => recruitChangan(id, 0) },
        { label:'나중에 오겠다', cb:() => {} },
      ]);
    });
    return;
  }
  Dialogue.show(lines, () => {
    showChoice('왕릉과 가볍게 겨뤄볼까요?', [
      { label:`일기토 (행동력 ${DUEL_AP_COST})`, cb:() => {
        if (!spend(DUEL_AP_COST)) return;
        Battle.start({
          player:GameState.heroData(), enemy:candidate, maxRounds:3,
          onEnd:({ outcome }) => {
            if (outcome === 'lose') {
              toast('왕릉은 이곳에서 기다립니다.');
              return;
            }
            recruitChangan(id, 60);
          },
        });
      } },
      { label:'나중에 오겠다', cb:() => {} },
    ]);
  });
}

function equipChanganCavalry() {
  const army = GameState.army;
  army.unitType = 'cavalry';
  army.deputy = GameState.heroData().routeAdviser;
  army.troop += 660;
  GameState.flags.changanCavalry = true;
  GameState.ap = GameState.apMax;
}

function supplyChanganArmy() {
  if (GameState.flags.changanArmySupplied) return;
  const army = GameState.army;
  const rice = Math.min(GameState.resources.rice, monthlyRiceUpkeep(army.troop) * 10);
  army.rice = (army.rice || 0) + rice;
  GameState.resources.rice -= rice;
  GameState.flags.changanArmySupplied = true;
}

function prepareChanganArmy() {
  const troop = GameState.resources.troop;
  GameState.resources.troop = 0;
  GameState.army = {
    commanderId:'jangryo', generals:GameState.recruited.filter((id) => !isScholarType(ROSTER[id])),
    troop, rice:0,
  };
  equipChanganCavalry();
  supplyChanganArmy();
}

function openChanganBattleMenu(id) {
  const intercepted = engagementBudget != null;
  const duel = warDuelOption(GameState.mainHero, id);
  if (duel) Battle.prepare(GameState.heroData(),ROSTER[id]);
  showChoice(warCommandSummary(id,intercepted ? `추격군 도착 · 적 행동력 ${Math.floor(engagementBudget)}` : ''),[
    ...(duel ? [duel] : []),
    { label:`전투 (행동력 ${ARMY_BATTLE_AP_COST})`, cb:() => fightChanganEnemy(id) },
    { label:'책략 (행동력 1)', cb:() => attemptStrategy(id) },
    { label:'물러서기', cb:() => { engagementBudget = null; } },
  ]);
}

function fightChanganEnemy(id) {
  const flags = GameState.flags;
  const enemyTroops = flags.changanEnemyTroops ??= {};
  const retryTroops = flags.changanRetryTroops ??= {};
  resolveArmyBattle(id, {
    initiator: engagementBudget != null ? 'enemy' : 'player',
    onStart: (army) => { retryTroops[id] ??= army.troop; },
    defeatMessage: id === CHANGAN_ENEMY_ID ? '장안 탈출에 실패했습니다.' : undefined,
    onComplete:({ enemyDown, playerDown }) => {
      engagementBudget = null;
      enemyTroops[id] = ROSTER[id].troop;
      if (enemyDown) {
        GameState.ap = GameState.apMax;
        if (id === CHANGAN_ENEMY_ID) {
          flags.changanPhase = 'escape';
          flags.changanSkirmishReady = false;
          for (const target of [...Object.keys(CHANGAN_ENEMIES), ...remainingChanganGuards()]) MapView.removeNpc(target);
          MapView.setSceneGateClosed('east', false);
          Dialogue.show(STORY.changan_gate_open);
        }
        const recruits = CHANGAN_VICTORY_RECRUITS[id];
        if (recruits) {
          GameState.army.troop += recruits;
          Dialogue.show([{ speaker:'내레이션', text:`${ROSTER[id].name}의 패잔병 ${recruits}명이 장료군에 합류했다.` }]);
        }
      } else if (playerDown) {
        if (id === CHANGAN_ENEMY_ID) {
          stage = 'changan_failed';
          MapView.lockMovement(true);
          showChoice('곽사에게 패해 장안 탈출에 실패했습니다.', [
            { label:'장안에서 다시 시작', cb:() => enterChapter2('jangryo') },
            { label:'메인 화면으로', cb:() => { MapView.lockMovement(false); showScreen('screen-title'); } },
          ]);
          return;
        }
        GameState.army.troop = retryTroops[id];
        ROSTER[id].troop = enemyTroops[id] = CHANGAN_ENEMIES[id];
        if (id === CHANGAN_PURSUER) {
          flags.changanPursuerPos = CHANGAN_PURSUER_START;
          addChanganPursuer();
          MapView.setPlayerPos(80, 20);
          toast('이각에게 밀려 동쪽 병영으로 후퇴했다.');
        }
      }
      updateHUD();
    },
  });
}

function finishChangan() {
  stage = 'changan_departed';
  restoreChanganEnemyArmies();
  MapView.lockMovement(true);
  dissolveArmy('army');
  GameState.addFame(30);
  updateHUD();
  Dialogue.show(STORY.changan_departure, () => offerCapturedRecruits(() => {
    startHanae();
  }));
}

// ---------------- 챕터 2 (장료) · 하내 ----------------
const HANAE_RECRUITS = ['hakmaeng', 'joseong', 'wiwol', 'dongso'];
const HANAE_RECRUIT_GOAL = 3;

function hanaeRecruitCount() {
  return HANAE_RECRUITS.filter((id) => GameState.recruited.includes(id)).length;
}

function loadHanae() {
  MapView.lockMovement(false);
  MapView.load('hanae', {
    onInteract: interactHanae,
    onAmbientInteract: runAmbientEvent,
    onApSpent: updateActionHud,
    onApBlocked,
    onStep: renderMinimap,
  });
  placeReturningHabiOfficer('wisok',17,15);
}

function startHanae() {
  stage = 'hanae';
  if (GameState.year < 193) { GameState.year = 193; GameState.month = 1; }
  GameState.heroHp = null;
  GameState.ap = GameState.apMax;
  GameState.flags.hanaePhase = 'welcome';
  loadHanae();
  updateHUD();
  MapView.lockMovement(true);
  Dialogue.show(STORY.hanae_intro, () => MapView.lockMovement(false));
}

function checkHanaeRecruitment() {
  if (GameState.flags.hanaePhase !== 'recruit' || hanaeRecruitCount() < HANAE_RECRUIT_GOAL) return;
  GameState.flags.hanaePhase = 'family';
  MapView.lockMovement(true);
  Dialogue.show(STORY.hanae_family, () => {
    GameState.flags.hanaePhase = 'council';
    MapView.lockMovement(false);
    updateHUD();
  });
}

function interactHanae(id, context) {
  if (isScriptedScenePlaying() || Dialogue.isActive() || !document.getElementById('choice-box').classList.contains('hidden')) return;
  if (ROSTER[id]?.kind === 'merchant') { openMerchantShop(id); return; }
  if (id === 'yeopo') { offerYeopoTraining(); return; }
  if (id === 'wisok') { offerReturningHabiOfficer(id,context); return; }
  const flags = GameState.flags;
  if (id === 'jangyang' && flags.hanaePhase === 'welcome') {
    Dialogue.show(STORY.hanae_welcome, () => {
      flags.hanaePhase = 'recruit';
      flags.hanaeRecruitOpen = true;
      for (const candidate of HANAE_RECRUITS) {
        if (!GameState.recruited.includes(candidate) && GameState.npcVisible[candidate] !== false) MapView.addNpc(candidate);
      }
      updateHUD();
    });
    return;
  }
  if (id === 'jangyang' && flags.hanaePhase === 'council') {
    showFocusedMapDialogue(STORY.hanae_council, () => {
      flags.hanaePhase = 'prepare';
      updateHUD();
    });
    return;
  }
  if (flags.hanaeRecruitOpen && HANAE_RECRUITS.includes(id) && !GameState.recruited.includes(id)) {
    if (isScholarType(ROSTER[id])) visitScholar(id, context);
    else if (heroCurrentHp() <= 0) toast('휴식으로 체력을 회복한 뒤 다시 도전하자.');
    else challengeWarrior(id, context, { guaranteedRecruit:true });
    return;
  }
  if (id === 'seohwang' && !GameState.recruited.includes(id)) {
    if (heroCurrentHp() <= 0) toast('휴식으로 체력을 회복한 뒤 다시 도전하자.');
    else challengeWarrior(id, context);
    return;
  }
  Dialogue.show([{ speaker:ROSTER[id].name, text:ROSTER[id].intro }]);
}

function prepareHanaeArmies(scene = 'hanae') {
  if (Dialogue.isActive() || isScriptedScenePlaying()) return;
  const flags = GameState.flags;
  const rescue = scene === 'bogyangRescue';
  const partner = rescue ? 'gosun' : 'yeopo';
  const phaseKey = scene === 'hanae' ? 'hanaePhase' : 'bogyangPhase';
  if (flags[phaseKey] !== (rescue ? 'rescueMuster' : 'prepare')) return;
  const need = GameState.army ? ARMY_MIN_TROOP : ARMY_MIN_TROOP * 2;
  if (GameState.resources.troop < need) {
    toast('두 부대를 편성하려면 부대마다 병사 500명이 필요합니다.');
    return;
  }
  if (!GameState.army) {
    openArmyBox(() => prepareHanaeArmies(scene), {
      excludeIds:[partner],
      reserveTroops:ARMY_MIN_TROOP,
      reserveRice:monthlyRiceUpkeep(ARMY_MIN_TROOP) * 5,
      desc:`장료군을 꾸리세요. ${ROSTER[partner].name}군에 병사 500명과 기본 군량을 남겨 둡니다.`,
    });
    return;
  }
  const army = GameState.army;
  openArmyBox(() => {
    if (rescue) { startBogyangRescueBattle(); return; }
    flags[phaseKey] = 'ready';
    updateHUD();
  }, {
    commanderId:partner, field:'allyArmy',
    excludeIds:[army.deputy, ...army.generals].filter(Boolean),
    priorArmy:{
      label:'장료군', troop:army.troop, rice:army.rice,
      onCancel:() => {
        dissolveArmy('army');
        document.getElementById('army-box').classList.add('hidden');
        updateHUD();
        prepareHanaeArmies(scene);
      },
    },
  });
}

function departHanae() {
  if (Dialogue.isActive() || GameState.flags.hanaePhase !== 'ready' || !GameState.army || !GameState.allyArmy) return;
  delete GameState.flags.bogyangRetry;
  GameState.flags.bogyangRetry = buildSaveSnapshot();
  stage = 'hanae_departed';
  MapView.lockMovement(true);
  if (GameState.year < 194) { GameState.year = 194; GameState.month = 1; }
  updateHUD();
  Dialogue.show(STORY.hanae_departure, () => {
    MapView.lockMovement(false);
    startBogyang();
  });
}

// 챕터2 시작 공통 처리 - 챕터 선택 화면에서 장수를 새로 고를 때(carry 없음)와
// 챕터1 엔딩에서 "계승하여 챕터2로"를 고를 때(carry 있음) 둘 다 이 함수를
// 거친다. carry가 있으면 이어서 applyChapter2Inheritance가 금/쌀/명성/
// 등용장수를 넘겨받는다.
function enterChapter2(heroId, carry) {
  restoreSopaeRoster();
  // 챕터1도 전쟁맵마다 이니셔티브 엔진(warRoundActive/activeCommanderId 등)을
  // 쓰므로, 챕터1 엔딩 직후 곧바로 이어서 들어오는 이 경로에서도 혹시 남아
  // 있을 흔적을 확실히 걷어내고 시작한다 - 이미 꺼져 있으면 아무 일도
  // 하지 않는 안전한 호출이다.
  endWarInitiative();
  GameState.reset(heroId);
  if (heroId === 'jangryo') {
    showScreen('screen-explore');
    startChangan();
    return;
  }
  // 연의 기준 유비의 서주 지원(도겸의 요청)은 194년 무렵이다 - 챕터1
  // 기본값(184년)을 그대로 이어받지 않고 챕터 시작 연도로 맞춰준다.
  GameState.year = 194;
  GameState.month = 3;
  GameState.npcStatus['deungmu'] = 'resolved';
  GameState.flags.act1 = true;
  MAPS.pyeongwon.apMovement = false;
  showScreen('screen-explore');
  const deceased = carry ? applyChapterInheritance(carry) : [];
  if (deceased.length) {
    Dialogue.show([{
      speaker: '내레이션',
      text: `그 사이 세월이 흘러, 지난 이야기에서 등용했던 장수 중 ${deceased.join(', ')}은(는) 천수를 다해 세상을 떠났다는 소식이 들려왔다.`,
      scene: 'assets/illust/worldmap.jpg',
    }], goSeojuFree);
  } else {
    goSeojuFree();
  }
}

// 챕터1 엔딩의 "계승하여 챕터2로"에서 넘어온 금/쌀/명성/등용장수를 반영한다.
// 능력치와 필살기도 함께 계승한다. 등용장수 중에는, 챕터 사이 흐른
// 10년(184~194년) 동안 실제(deathReal, 연의 기준 우선) 천수를 다한 이가
// 있을 수 있어 그런 이는 자동으로 이탈시키고 이름을 돌려준다.
function applyChapterInheritance(carry) {
  GameState.resources.gold = carry.gold;
  GameState.resources.rice = carry.rice;
  GameState.addFame(carry.fame);
  GameState.restoreHeroGrowth(carry.heroGrowth);
  GameState.ownedWeapons = carry.ownedWeapons ?? [];
  const deceased = [];
  carry.recruited.forEach((id) => {
    const rd = ROSTER[id];
    if (!rd) return;
    if (rd.deathReal != null && GameState.year >= rd.deathReal) { deceased.push(rd.name); return; }
    GameState.recruited.push(id);
    GameState.npcStatus[id] = 'recruited';
  });
  return deceased;
}

function loadChapter3Sopae() {
  const scene = sopaeScene();
  if (scene.phase === 'battle') { loadSopaeBattle(); return; }
  const officers = ['yubi', 'jangbi', 'michuk', 'ganong', 'songgeon', 'sangin'];
  MapView.load('sopae_chapter3', {
    npcFilter: npc => officers.includes(npc.id) && (npc.id !== 'ganong' || scene.phase === 'council'),
    onInteract: interactNPC,
    onApSpent: updateActionHud,
    onApBlocked,
    onStep: sopaeExploreStep,
  });
  MapView.removeNpc('songgeon');
  if (GameState.npcStatus.songgeon !== 'dead') MapView.addNpc('songgeon',{x:21,y:10,fixed:true,residence:null});
  if (scene.phase !== 'council') {
    MapView.removeNpc('jangbi');
    MapView.addNpc('jangbi',{x:18,y:16,fixed:true});
    MapView.shelterResidents();
  }
  if (GameState.npcStatus.mibang !== 'dead') MapView.addNpc('mibang', {x:26, y:15, label:'미방', fixed:true});
  if (scene.phase === 'council' && scene.scoutArrived !== false) {
    MapView.addNpc('sopaeScout',{x:20,y:10,fixed:true});
  }
  if (scene.phase === 'wall' || scene.phase === 'report') placeSopaeVanguard('gosun',19,20,'up');
  if (scene.phase === 'wall') placeSopaeVanguard('jangryo',4,11,'right');
  MapView.lockMovement(false);
}

function enterChapter3(carry) {
  restoreSopaeRoster();
  endWarInitiative();
  engagementBudget = null;
  GameState.reset('gwanwoo');
  GameState.year = 198;
  GameState.month = 1;
  Object.assign(GameState.resources, {troop:10000, bow:4000, horse:3000});

  const deceased = carry ? applyChapterInheritance(carry) : [];
  if (carry) {
    GameState.trainingEv = carry.trainingEv;
    GameState.combatStatUps = carry.combatStatUps;
    GameState.skillThreshold = carry.skillThreshold;
  } else {
    for (const id of ['michuk', 'mibang', 'ganong', 'songgeon']) GameState.recruit(id, 0);
  }
  stage = 'chapter3_sopae';
  sopaeScene().scoutArrived = false;
  showScreen('screen-explore');
  loadChapter3Sopae();
  updateHUD();
  sopaeOpening(deceased);
}

function learnRandomSkill(hero) {
  if (!hero.skills) hero.skills = [];
  if (hero.skills.length >= 4) return null;
  const available = Object.keys(SKILL_POOL).filter((id) => !hero.skills.includes(id));
  if (!available.length) return null;
  const pick = available[Math.floor(Math.random() * available.length)];
  hero.skills.push(pick);
  return SKILL_POOL[pick].name;
}

// ---- 개인훈련 (세력 막사, 유비) - 필살공격은 오직 이 경로로만 습득할 수 있다 ----
function trainWithHero(instructor) {
  if (!spend(2)) return;
  const hero = GameState.trainableHeroData();
  const gainedEv = 25 + Math.floor(Math.random() * 26); // 25~50
  GameState.trainingEv += gainedEv;
  const greatSession = gainedEv >= 40;
  if (greatSession) GameState.addFame(5);
  const results = [];

  while (GameState.trainingEv >= 100) {
    GameState.trainingEv -= 100;
    const keys = Object.keys(STAT_LABELS);
    const key = keys[Math.floor(Math.random() * keys.length)];
    const previous = hero.stats[key];
    hero.stats[key] = Math.min(100, previous + 1);
    results.push(hero.stats[key] > previous ? `${STAT_LABELS[key]} +1 (현재 ${hero.stats[key]})` : `${STAT_LABELS[key]}은 이미 최고치에 도달했다.`);

    if (hero.stats[key] > previous && COMBAT_STATS.includes(key)) {
      GameState.combatStatUps++;
      if (GameState.combatStatUps >= GameState.skillThreshold) {
        GameState.combatStatUps = 0;
        GameState.skillThreshold = 2 + Math.floor(Math.random() * 2);
        const learned = learnRandomSkill(hero);
        if (learned) results.push(`새 필살공격 【${learned}】을(를) 익혔다!`);
      }
    }
  }

  const summary = `노력치 +${gainedEv} (현재 ${GameState.trainingEv}/100)${greatSession ? ' · 명성 +5' : ''}`;
  const reaction = greatSession
    ? {speaker:instructor,text:'괄목상대라더니, 정말 훌륭하군.'}
    : {speaker:hero.name,text:gainedEv >= 33
      ? `${instructor} 장군과 함께하니 효과가 좋군요.`
      : '흠… 생각처럼 되지 않는군요.'};
  Dialogue.show([reaction, ...[summary, ...results].map(text => ({speaker:'내레이션',text}))]);
  updateHUD();
}

// ---- 등용된 무력형 장수와 함께하는 훈련 - 노력치/스탯은 오르지만 필살공격 습득에는 관여하지 않는다 ----
function trainWithGeneral(id) {
  const rd = ROSTER[id];
  if (!spend(2)) return;
  const hero = GameState.trainableHeroData();
  const gainedEv = 25 + Math.floor(Math.random() * 26);
  GameState.trainingEv += gainedEv;
  let msg = `${rd.name}과(와) 함께 훈련했다. (노력치 ${GameState.trainingEv}/100)`;

  while (GameState.trainingEv >= 100) {
    GameState.trainingEv -= 100;
    const keys = Object.keys(STAT_LABELS);
    const key = keys[Math.floor(Math.random() * keys.length)];
    hero.stats[key] = Math.min(100, hero.stats[key] + 1);
    msg = `${rd.name}과(와)의 훈련 끝에 ${hero.name}의 ${STAT_LABELS[key]}이(가) 1 올랐다! (${STAT_LABELS[key]} ${hero.stats[key]})`;
  }

  Dialogue.show([{ speaker: rd.name, text: '자, 한 수 배워봅시다!' }], () => {
    toast(msg);
    updateHUD();
  });
}

// ---- 등용된 지력형 장수를 통한 모병 - 장수 본인의 매력에 따라 모병량이 달라진다 ----
function conscriptViaGeneral(id) {
  const rd = ROSTER[id];
  if (GameState.resources.gold < 30) { toast('금이 부족합니다. (금 30 필요)'); return; }
  if (!spend(2)) return;
  const gained = 300 + rd.stats.cha * 2;
  GameState.resources.gold -= 30;
  GameState.resources.troop += gained;
  if (stage === 'jangryo_habi_taken' && habiPhase() === 'muster') {
    GameState.flags.jangryoHabiMuster = (GameState.flags.jangryoHabiMuster || 0) + gained;
  }
  Dialogue.show([{ speaker: rd.name, text: '우리 세력의 금으로 병사를 모아보겠습니다.' }], () => {
    toast(`${rd.name}이(가) 병사 ${gained}명을 모병했다. (금 30 소모, 병사 ${GameState.resources.troop})`);
    updateHUD();
  });
}

// ---- 등용된 장수와의 상시 상호작용 (등용 지역에 남아 훈련/모병을 돕는다) ----
function interactRecruitedGeneral(id, extraOptions = []) {
  const rd = ROSTER[id];
  if (isScholarType(rd)) {
    showChoice(`${rd.name}: "무슨 일로 오셨습니까?" (${rd.name} 매력 ${rd.stats.cha})`, [
      { label: '모병을 부탁한다 (AP2, 금30)', cb: () => conscriptViaGeneral(id) },
      ...extraOptions,
      { label: '그냥 안부만 묻는다', cb: () => Dialogue.show([{ speaker: rd.name, text: '언제든 불러주십시오.' }]) },
    ]);
  } else {
    showChoice(`${rd.name}: "무슨 일로 오셨습니까?"`, [
      { label: '함께 훈련한다 (AP2)', cb: () => trainWithGeneral(id) },
      ...extraOptions,
      { label: '그냥 안부만 묻는다', cb: () => Dialogue.show([{ speaker: rd.name, text: '언제든 불러주십시오.' }]) },
    ]);
  }
}

// 등용 완료 시 호출 - 마을(탁현/평원/서주)에서는 그 자리에 남아 훈련/모병역을 맡고, 그 외(전장 등)에서는 기존처럼 퇴장한다.
function stationRecruitOrRemove(id) {
  if (['takhyeon_free','pyeongwon_free','seoju_free','sopae_free','jangryo_sopae','jangryo_habi_taken','bogyang'].includes(stage)) { MapView.render(); return; }
  MapView.removeNpc(id);
}

function rosterArt(rd) {
  const portrait = RenewalPortraits.url(rd.id);
  if (portrait) {
    const img = document.createElement('img');
    img.alt = '';
    img.src = portrait;
    return img;
  }
  const {key, fw, fh} = rd.sprite || (isScholarType(rd) ? SPRITE_ELDER : SPRITE_COALITION);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  canvas.setAttribute('aria-hidden','true');
  const sprite = FieldAssets.get(key);
  const draw = () => FieldAssets.draw(canvas.getContext('2d'),key,0,0,96,96,0,0,fw,fh,false);
  if (FieldAssets.ready(sprite)) draw();
  else sprite?.addEventListener('load',draw,{once:true});
  return canvas;
}

function renderRosterPanel() {
  const wrap = document.getElementById('roster-list');
  wrap.replaceChildren();
  const hero = GameState.heroData();
  const core = Object.values(ROSTER)
    .filter((rd) => rd.affiliation === hero.affiliation && (rd.role === '주군' || rd.kind === 'playable'))
    .map((rd) => rd.id);
  const lordId = hero.routeLord;
  if (lordId && !core.includes(lordId)) core.unshift(lordId);
  const armies = playerArmies();
  const entries = new Set([
    ...core,
    hero.id,
    ...availableOfficerIds(),
    ...armies.map(army => army.deputy),
    ...armies.flatMap(army => [army.commanderId, ...(army.generals || [])]),
  ]);
  for (const id of entries) {
    const rd = GameState.officerData(id);
    if (!rd) continue;
    const isLord = id === lordId || rd.role === '주군';
    const label = isLord ? '군주' : isScholarType(rd) ? '책사' : '장수';
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'roster-row';
    row.dataset.officer = id;
    const title = document.createElement('span');
    title.innerHTML = `<strong>${rd.name}</strong><small>${label}</small>`;
    row.append(rosterArt(rd),title);
    row.onclick = () => {
      wrap.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed','false');
      row.setAttribute('aria-pressed','true');
      renderRosterDetail(rd,label);
      document.querySelector('#roster-box .inventory-paper').scrollTop = 0;
    };
    row.setAttribute('aria-pressed','false');
    wrap.appendChild(row);
  }
  const selected = [...wrap.children].find(row => row.dataset.officer === hero.id) || wrap.firstElementChild;
  selected?.click();
}

const playerPanel = document.getElementById('player-panel');
playerPanel.onclick = () => {
  if (isScriptedScenePlaying() || warUiBusy()) return;
  openRosterPanel();
};
playerPanel.onkeydown = event => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  event.stopPropagation();
  playerPanel.click();
};

function renderRosterDetail(rd, label) {
  const id = rd.id;
  document.getElementById('roster-art').replaceChildren(rosterArt(rd));
  document.getElementById('hero-detail-name').textContent = rd.name;
  document.getElementById('hero-detail-role').textContent = id === 'jangpae' ? `태산의 장수 · ${label}` : label;
  document.getElementById('roster-stats').innerHTML = Object.entries(STAT_LABELS)
    .map(([key,name]) => `<div><dt>${name}</dt><dd>${rd.stats?.[key] ?? '–'}</dd></div>`).join('');
  const isPlayer = id === GameState.mainHero;
  const growth = document.getElementById('hero-detail-growth');
  growth.textContent = isPlayer
    ? `체력 ${heroCurrentHp()} / ${heroMaxHp()}　·　수련 노력치 ${GameState.trainingEv ?? 0} / 100` : '';
  growth.classList.toggle('hidden',!isPlayer);
  document.getElementById('hero-detail-bio').textContent = rd.bio || '아직 소개 문구가 준비되지 않았습니다.';
  const skillLines = [];
  if (rd.skills && rd.skills.length) {
    skillLines.push(...rd.skills.map((sid) => SKILL_POOL[sid]).filter(Boolean).map((s) => `필살기: ${s.name} - ${s.desc}`));
  }
  if (isPlayer && !skillLines.length) skillLines.push('아직 배운 필살기가 없습니다.');
  const sids = strategiesFor(id);
  skillLines.push(...sids.map((sid) => `책략: ${STRATEGIES[sid].name}(${STRATEGIES[sid].grade}급) - ${STRATEGIES[sid].desc}`));
  const skillsEl = document.getElementById('hero-detail-skills');
  skillsEl.innerHTML = skillLines.length ? skillLines.map((l) => `<div>${l}</div>`).join('') : '';
}

// ---- 가방(인벤토리) ----
const BAG_SLOTS = 10;
const discoveredWeapons = new Set();
try {
  const stored = JSON.parse(localStorage.getItem('samgukji_discovered_weapons_v1') || '[]');
  if (Array.isArray(stored)) stored.filter(name => WEAPON_ITEMS[name]?.art).forEach(name => discoveredWeapons.add(name));
} catch {}

function rememberWeapons(names) {
  const before = discoveredWeapons.size;
  for (const name of names) if (WEAPON_ITEMS[name]?.art) discoveredWeapons.add(name);
  if (before === discoveredWeapons.size) return;
  try {
    localStorage.setItem('samgukji_discovered_weapons_v1', JSON.stringify([...discoveredWeapons]));
  } catch {}
}

function weaponBonusText(bonus = {}) {
  return Object.entries(bonus).map(([stat,value]) => `${STAT_LABELS[stat]} +${value}`).join(' · ');
}

function weaponArtSrc(weapon) {
  return weapon?.art ? `assets/ui/renewal/items/${weapon.art}.webp` : '';
}

function renderBagWeapon(name, hero) {
  const weapon = WEAPON_ITEMS[name];
  const starter = !!name && name === hero?.weapon;
  document.getElementById('bag-equipment-card').classList.toggle('hidden', !name);
  document.getElementById('bag-empty').classList.toggle('hidden', !!name);
  document.getElementById('bag-item-name').textContent = name || '';
  document.getElementById('bag-equipped').textContent = [
    starter ? '기본 무기' : '', weapon ? `${weapon.grade}급` : '',
  ].filter(Boolean).join(' · ');
  document.getElementById('bag-item-bonus').textContent = weaponBonusText(weapon?.bonus);
  document.getElementById('bag-item-description').textContent = weapon?.description || '';
  const art = document.getElementById('bag-weapon-image');
  const artSrc = weaponArtSrc(weapon);
  const script = document.getElementById('bag-weapon-script');
  script.textContent = (starter && hero.battleArt?.weapon) || name || '';
  art.classList.toggle('hidden', !artSrc);
  script.classList.toggle('hidden', !!artSrc);
  if (artSrc && art.getAttribute('src') !== artSrc) art.src = artSrc;
  if (!artSrc) art.removeAttribute('src');
  const owner = ROSTER[weapon?.owner];
  const ownerName = document.getElementById('bag-original-owner');
  document.getElementById('bag-original-owner-row').classList.toggle('hidden', !owner);
  ownerName.replaceChildren();
  if (owner) ownerName.append(rosterArt(owner), owner.name);
  document.querySelector('#bag-box .inventory-paper').scrollTop = 0;
}

function renderBagPanel(view = 'inventory') {
  const grid = document.getElementById('bag-grid');
  const fromTitle = document.getElementById('screen-title').classList.contains('active');
  const hero = fromTitle ? null : GameState.heroData();
  const catalog = fromTitle || view === 'catalog';
  const owned = fromTitle ? [] : GameState.ownedWeaponNames();
  rememberWeapons(owned);
  document.getElementById('bag-title').textContent = fromTitle ? '보물 도감' : '가방';
  document.getElementById('bag-views').classList.toggle('hidden', fromTitle);
  document.getElementById('bag-empty').textContent = catalog ? '게임에서 무기를 발견하면 그림이 열립니다.' : '보유한 소지품이 없습니다.';
  const names = catalog ? Object.keys(WEAPON_ITEMS)
    : [...owned, ...Array(Math.max(0,BAG_SLOTS-owned.length)).fill(null)];
  document.querySelectorAll('[data-bag-view]').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.bagView === view));
  });
  const bonusText = fromTitle ? '' : weaponBonusText(GameState.weaponBonuses());
  document.getElementById('bag-total-bonus').textContent = bonusText ? `적용 중 · ${bonusText}` : '';
  document.getElementById('bag-owner').textContent = catalog ? `발견 ${discoveredWeapons.size} / ${names.length}` : `${hero.name}의 소지품`;
  grid.classList.toggle('bag-catalog', catalog);
  grid.replaceChildren();
  for (const name of names) {
    if (!name) {
      const empty = document.createElement('div');
      empty.className = 'bag-slot';
      grid.append(empty);
      continue;
    }
    if (catalog && !discoveredWeapons.has(name)) {
      const locked = document.createElement('div');
      locked.className = 'bag-slot locked';
      locked.innerHTML = '<span aria-hidden="true">?</span><small>미발견</small>';
      grid.append(locked);
      continue;
    }
    const weapon = WEAPON_ITEMS[name];
    const slot = document.createElement('button');
    slot.type = 'button';
    slot.className = 'bag-slot filled';
    slot.setAttribute('aria-pressed', String(name === hero?.weapon));
    const src = weaponArtSrc(weapon);
    if (src) {
      const img = document.createElement('img');
      img.src = src;
      img.alt = '';
      img.loading = 'lazy';
      slot.append(img);
    }
    const title = document.createElement('strong');
    title.textContent = name;
    const state = document.createElement('small');
    state.textContent = name === hero?.weapon ? '기본 무기' : weapon ? `${weapon.grade}급` : '';
    slot.append(title,state);
    slot.onclick = () => {
      grid.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
      slot.setAttribute('aria-pressed', 'true');
      renderBagWeapon(name, hero);
    };
    grid.append(slot);
  }
  const selected = grid.querySelector('[aria-pressed="true"]') || grid.querySelector('button');
  if (selected) selected.click();
  else renderBagWeapon(null, hero);
  grid.closest('.inventory-sidebar').scrollTop = 0;
}

document.querySelectorAll('[data-bag-view]').forEach(button => {
  button.onclick = () => renderBagPanel(button.dataset.bagView);
});

function openBagBox() {
  renderBagPanel();
  document.getElementById('bag-box').classList.remove('hidden');
}

function openRosterPanel() {
  renderRosterPanel();
  document.getElementById('roster-box').classList.remove('hidden');
  document.getElementById('roster-close').focus();
}

const ARMY_MIN_TROOP = 500;
const ARMY_TROOP_PER_LEAD = 200; // 군세 최대 병력 = 사령관 통솔 × 200 (통솔 100이면 최대 2만명)
const ARMY_GENERAL_BONUS_PCT = 0.10; // 부장 1명당 자신의 무력3스텟합 × 10%를 가산, 최대 3명
const ARMY_MAX_GENERALS = 3;

function armyMaxTroop(commanderRd) { return (commanderRd.stats.lead || 0) * ARMY_TROOP_PER_LEAD; }

// 병사 100명이 한 달에 쌀 200석을 먹는다(1인당 월 2석) - 15000명 군세면 한
// 달에 30000석, 10달이면 300000석을 소비한다. 아군·적 군세 모두 같은
// 기준으로 계산한다.
const RICE_PER_TROOP_PER_MONTH = 2;
function monthlyRiceUpkeep(troop) { return Math.ceil(troop * RICE_PER_TROOP_PER_MONTH); }
const ENEMY_RICE_MONTHS_BUFFER = 10; // 적 군세가 처음 등장할 때 자동으로 챙겨오는 군량(개월 수 기준)
// 적 군세는 로스터 데이터에 미리 rice 값을 넣어두지 않는다 - 이걸 처음
// 필요로 하는 순간(다음달 소모 계산이든, 군량차단 책략이든)에 자기 병력
// 기준 10달치를 스스로 챙겨온 것으로 본다.
function ensureEnemyRice(rd) {
  if (rd.rice == null) rd.rice = monthlyRiceUpkeep(rd.troop) * ENEMY_RICE_MONTHS_BUFFER;
  return rd.rice;
}

let armySelectedGenerals = [];
let armySelectedUnitType = 'infantry';
let armySliders = {};
// 지금 편성 중인 군세가 누구 것인지(관우군/유비군)와, 이미 다른 군세에
// 배정되어 이 군세에는 중복으로 넣을 수 없는 인물 목록을 담아둔다.
let armyComposingCtx = { commanderId: null, excludeIds: [] };

function makeArmySlider(key, maxGetter, step) {
  const input = document.getElementById(`${key}-slider`);
  const valueEl = document.getElementById(`${key}-value`);
  // <input>의 실제 step은 항상 1로 둔다 - step을 100/1000처럼 크게 주면
  // 슬라이더가 그 칸 단위로만 뚝뚝 끊어져 손가락을 매끄럽게 못 따라온다.
  // 인자로 받는 step은 set()으로 기본값을 계산할 때만(예: 병사 수를
  // 100 단위 딱 떨어지는 값으로) 쓴다.
  input.step = 1;
  // openArmyBox는 열릴 때마다 이 함수를 새로 호출하지만(회남 벌판처럼 관우군/
  // 유비군을 연달아 편성할 때 등), <input> 엘리먼트 자체는 매번 같은 DOM
  // 노드라 리스너를 매번 추가하면 열 때마다 중복으로 쌓인다 - 한 번만 붙인다.
  if (!input.dataset.wired) {
    input.dataset.wired = '1';
    input.addEventListener('input', () => {
      valueEl.textContent = input.value;
      updateArmyPower();
    });
  }
  return {
    get() { return Number(input.value); },
    set(v) {
      input.max = maxGetter();
      input.value = clamp(Math.round(v / step) * step, 0, Number(input.max));
      valueEl.textContent = input.value;
      updateArmyPower();
    },
  };
}

function renderArmyGenerals() {
  const wrap = document.getElementById('army-generals-list');
  wrap.innerHTML = '';
  // 지휘관 본인은 자기 군세의 부장(일반 장수) 후보에서 항상 제외한다 - 안
  // 그러면 고순처럼 등용된 장수가 자기 자신이 지휘관인 군세를 편성할 때
  // 스스로를 부장으로 고를 수 있는 모순이 생긴다(excludeIds는 "다른 군세에
  // 이미 배정된 인물"만 가리지, 지금 군세의 지휘관 자신은 가리지 않았다).
  const candidates = GameState.recruited.filter((id) => ROSTER[id] && !isScholarType(ROSTER[id])
    && id !== armyComposingCtx.commanderId && !armyComposingCtx.excludeIds.includes(id));
  if (!candidates.length) {
    wrap.innerHTML = '<div class="army-empty-hint">등용한 무력형 장수가 없습니다.</div>';
    return;
  }
  candidates.forEach((id) => {
    const rd = ROSTER[id];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'army-general-chip' + (armySelectedGenerals.includes(id) ? ' selected' : '');
    btn.textContent = `${rd.name} (무력 ${muryeok3(rd)})`;
    btn.onclick = () => {
      const idx = armySelectedGenerals.indexOf(id);
      if (idx >= 0) {
        armySelectedGenerals.splice(idx, 1);
      } else {
        if (armySelectedGenerals.length >= ARMY_MAX_GENERALS) {
          toast(`부장은 최대 ${ARMY_MAX_GENERALS}명까지 선택할 수 있습니다.`);
          return;
        }
        armySelectedGenerals.push(id);
      }
      renderArmyGenerals();
      updateArmyPower();
    };
    wrap.appendChild(btn);
  });
}

// 병종 선택 칩 - 궁병/기병은 활/군마 보유량만큼만 편성 가능하므로, 고르는 즉시
// 병사 스테퍼를 그 상한으로 다시 clamp해준다(활 2000개인데 궁병으로 바꾸면
// 병사가 이미 2000명을 넘던 경우 자동으로 줄어드는 식).
function renderArmyUnitTypes() {
  const wrap = document.getElementById('army-unittype-list');
  wrap.innerHTML = '';
  ['infantry', 'archer', 'cavalry'].forEach((type) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'army-general-chip' + (armySelectedUnitType === type ? ' selected' : '');
    let label = UNIT_TYPE_NAMES[type];
    if (type === 'archer') label += ` (보유 활 ${GameState.resources.bow.toLocaleString()})`;
    else if (type === 'cavalry') label += ` (보유 군마 ${GameState.resources.horse.toLocaleString()})`;
    btn.textContent = label;
    btn.onclick = () => {
      armySelectedUnitType = type;
      renderArmyUnitTypes();
      if (armySliders['army-troop']) armySliders['army-troop'].set(armySliders['army-troop'].get());
      updateArmyPower();
    };
    wrap.appendChild(btn);
  });
}

function muryeok3(rd) { return rd.stats.atk + rd.stats.def + rd.stats.spd; }

const MURYEOK_GRADES = [[300, 'S'], [250, 'A'], [200, 'B'], [150, 'C']];
const JIRYEOK_GRADES = [[90, 'S'], [80, 'A'], [70, 'B'], [60, 'C']];

function gradeFor(value, thresholds) {
  for (const [min, grade] of thresholds) {
    if (value >= min) return grade;
  }
  return 'D';
}

// 사령관(또는 포획시 책사) 무력3스텟 + 부장(최대 3명) 무력3스텟×10%의 합 - 군세 전투 계산에도 재사용된다
function armyMuryeokValue(commanderRd, generalIds) {
  const base = muryeok3(commanderRd);
  const bonus = (generalIds || []).reduce((sum, id) => {
    const rd = ROSTER[id];
    return sum + (rd ? muryeok3(rd) * ARMY_GENERAL_BONUS_PCT : 0);
  }, 0);
  return Math.round(base + bonus);
}

function playerArmyMuryeok() {
  const hero = GameState.heroData();
  return armyMuryeokValue(hero, GameState.army ? GameState.army.generals : []);
}

function playerArmyGrade() { return gradeFor(playerArmyMuryeok(), MURYEOK_GRADES); }

function updateArmyPower() {
  const deputyId = document.getElementById('army-deputy').value;
  const deputy = deputyId ? ROSTER[deputyId] : null;
  const commanderRd = GameState.officerData(armyComposingCtx.commanderId) || GameState.heroData();
  const muryeok = armyMuryeokValue(commanderRd, armySelectedGenerals);
  const jiryeok = deputy ? deputy.stats.int : 0;
  const el = document.getElementById('army-power');
  el.textContent = `군세 능력치 — 무력 ${gradeFor(muryeok, MURYEOK_GRADES)} · 지력 ${gradeFor(jiryeok, JIRYEOK_GRADES)}`;
  el.title = `무력 ${muryeok} · 지력 ${jiryeok}`;
  updateArmyRiceHint();
}

// 지금 스테퍼에 세팅된 병사 수 기준으로 고른 군량이 몇 달을 버티는지 보여준다
// (1인당 월 2석 소비, monthlyRiceUpkeep 기준) - 병사/군량 스테퍼 둘 다
// updateArmyPower를 거치므로 어느 쪽을 바꿔도 여기서 같이 갱신된다.
function updateArmyRiceHint() {
  const hintEl = document.getElementById('army-rice-hint');
  if (!hintEl) return;
  const troop = armySliders['army-troop'] ? armySliders['army-troop'].get() : 0;
  const rice = armySliders['army-rice'] ? armySliders['army-rice'].get() : 0;
  if (troop <= 0) { hintEl.textContent = ''; return; }
  const months = Math.floor(rice / monthlyRiceUpkeep(troop));
  hintEl.textContent = `병사 ${troop.toLocaleString()}명 기준 약 ${months}개월분 (월 ${monthlyRiceUpkeep(troop).toLocaleString()}가마 소비)`;
}

function openArmyCommanderPicker(onConfirm, {slots,excludeIds,initialTroops,onBack}) {
  const candidates = availableOfficerIds().filter(id=>
    id !== GameState.mainHero && ROSTER[id]?.stats && !isScholarType(ROSTER[id]) &&
    armyMaxTroop(GameState.officerData(id)) >= ARMY_MIN_TROOP &&
    !excludeIds.includes(id) && !['dead','departed','fled'].includes(GameState.npcStatus[id]),
  );
  const reopen = () => openArmyCommanderPicker(onConfirm,{slots,excludeIds,initialTroops,onBack});
  const options = candidates.map(id=>({
    label:ROSTER[id].name,
    cb:()=>openArmyBox(onConfirm,{
      commanderId:id,field:id,slots,excludeIds,initialTroops,onCancel:reopen,
    }),
  }));
  options.push({label:'뒤로',cb:onBack});
  showChoice(candidates.length ? '군세장을 선택하세요.' : '편성 가능한 군세장이 없습니다.',options);
}

// opts: { commanderId(기본 관우), field('army' 기본 | 'allyArmy'), excludeIds(다른 군세에
// 이미 배정되어 중복 선택할 수 없는 인물), desc(안내 문구) } - 회남 벌판처럼 관우군과
// 유비군을 각각 편성해야 하는 장면에서는 이 창을 커맨더/대상 필드만 바꿔 두 번 연다.
function openArmyBox(onConfirm, opts) {
  opts = opts || {};
  const commanderId = opts.commanderId || GameState.mainHero;
  const targetField = opts.field || 'army';
  const excludeIds = opts.excludeIds || [];
  armyComposingCtx = { commanderId, excludeIds };
  const commanderRd = GameState.officerData(commanderId);

  RenewalPortraits.set(document.getElementById('army-portrait'),commanderId);
  document.getElementById('army-title').textContent = `${commanderRd.name}군 편성`;
  document.getElementById('army-desc').textContent = opts.desc
    || `${commanderRd.name}${subjectParticle(commanderRd.name)} 이끌 군세를 꾸리세요.`;

  // 회남 벌판처럼 두 군세를 연달아 짤 때, 이미 확정한 앞 군세를 보여주고
  // X로 취소(자원 환불 + 처음부터 다시)할 수 있게 한다.
  const priorEl = document.getElementById('army-prior');
  if (opts.priorArmy) {
    document.getElementById('army-prior-label').textContent =
      `${opts.priorArmy.label} 편성 완료 · 병 ${opts.priorArmy.troop} · 군량 ${opts.priorArmy.rice} (다시 짜려면 ✕)`;
    priorEl.classList.remove('hidden');
    document.getElementById('army-prior-cancel').onclick = opts.priorArmy.onCancel;
  } else {
    priorEl.classList.add('hidden');
  }

  const select = document.getElementById('army-deputy');
  const toggle = document.getElementById('army-deputy-toggle');
  const list = document.getElementById('army-deputy-list');
  const setDeputyListOpen = open => {
    list.hidden = !open;
    toggle.setAttribute('aria-expanded',String(open));
    if (open) list.scrollIntoView({block:'nearest'});
  };
  select.value = '';
  toggle.textContent = '없음';
  setDeputyListOpen(false);
  toggle.onclick = () => setDeputyListOpen(list.hidden);
  list.replaceChildren();
  const addDeputy = (id,label) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.setAttribute('aria-pressed',String(!id));
    button.onclick = () => {
      select.value = id;
      toggle.textContent = label;
      for (const item of list.children) item.setAttribute('aria-pressed',String(item === button));
      setDeputyListOpen(false);
      toggle.focus({preventScroll:true});
      updateArmyPower();
    };
    list.appendChild(button);
  };
  addDeputy('','없음');
  for (const id of availableOfficerIds()) {
    const rd = ROSTER[id];
    if (!rd || !isScholarType(rd) || id === commanderId || excludeIds.includes(id)) continue;
    const topStrategy = strategiesFor(id)[0];
    const strategyLabel = topStrategy ? ` · 책략: ${STRATEGIES[topStrategy].name}` : '';
    addDeputy(id,`${rd.name} (지력 ${rd.stats.int}${strategyLabel})`);
  }

  armySelectedGenerals = [];
  renderArmyGenerals();
  armySelectedUnitType = 'infantry';
  renderArmyUnitTypes();

  const maxTroopByLead = armyMaxTroop(commanderRd);
  // 궁병/기병 선택 시 병사 수는 "병사 보유량"뿐 아니라 활/군마 보유량으로도
  // 상한이 걸린다(예: 병사 2만, 활 2000개면 궁병은 최대 2000명).
  const troopCapByUnitType = () => {
    if (armySelectedUnitType === 'archer') return GameState.resources.bow;
    if (armySelectedUnitType === 'cavalry') return GameState.resources.horse;
    return Infinity;
  };
  const availableTroops = Math.max(0, GameState.resources.troop - (opts.reserveTroops || 0));
  const availableRice = Math.max(0, GameState.resources.rice - (opts.reserveRice || 0));
  const troopMax = Math.min(maxTroopByLead, availableTroops);
  document.getElementById('army-troop-max').textContent = troopMax;
  document.getElementById('army-rice-max').textContent = GameState.resources.rice.toLocaleString();
  armySliders = {
    'army-troop': makeArmySlider('army-troop', () => Math.min(troopMax, troopCapByUnitType()), 100),
    'army-rice': makeArmySlider('army-rice', () => availableRice, 1000),
  };
  const initialTroop = Math.min(troopMax, opts.initialTroops ?? troopMax);
  armySliders['army-troop'].set(initialTroop);
  // 기본값은 지금 고른 병력 기준 5달치 군량(1인당 월 2석) - 보유량이 부족하면 그만큼만.
  armySliders['army-rice'].set(Math.min(monthlyRiceUpkeep(initialTroop) * 5, availableRice));
  document.getElementById('army-hint').textContent = '';
  updateArmyPower();

  const box = document.getElementById('army-box');
  box.classList.remove('hidden');
  box.classList.toggle('army-guide-preview',!!opts.preview);
  box.inert = !!opts.preview;
  document.getElementById('army-formation-body').scrollTop = 0;

  document.getElementById('army-close').onclick = () => {
    if (opts.preview) return;
    box.classList.add('hidden');
    opts.onCancel?.();
  };

  document.getElementById('army-confirm').onclick = () => {
    if (opts.preview) return;
    const troop = armySliders['army-troop'].get();
    const rice = armySliders['army-rice'].get();
    if (troop < ARMY_MIN_TROOP) {
      document.getElementById('army-hint').textContent = `병사가 부족합니다. 최소 ${ARMY_MIN_TROOP}명이 필요합니다. (탁현/어양에서 징병하기를 이용하세요)`;
      return;
    }
    const deputy = select.value || null;
    GameState.resources.troop -= troop;
    GameState.resources.rice -= rice;
    if (armySelectedUnitType === 'archer') GameState.resources.bow -= troop;
    else if (armySelectedUnitType === 'cavalry') GameState.resources.horse -= troop;
    const slots = opts.slots || GameState;
    slots[targetField] = { commanderId, deputy, generals: armySelectedGenerals.slice(), troop, rice, unitType: armySelectedUnitType };
    if (targetField === 'army') {
      GameState.morale = 100; // 출정시 사기 초기화 (유비군 등 보조 군세는 별도 사기를 추적하지 않는다)
      GameState.capturedCommanders = [];
      StatusEffects.resetSceneUsage(); // S급 책략의 "전투당 1회" 제한도 새 전장 씬 시작으로 초기화한다
    }
    document.getElementById('army-box').classList.add('hidden');
    updateHUD();
    onConfirm();
  };
}

function closeRosterPanel() {
  document.getElementById('roster-box').classList.add('hidden');
}

document.getElementById('roster-close').onclick = closeRosterPanel;
window.addEventListener('keydown', (ev) => {
  if (ev.key !== 'Escape') return;
  closeRosterPanel();
  document.getElementById('bag-box').classList.add('hidden');
});

// ---------------- 저장/불러오기 ----------------
// 마을/진영을 자유롭게 돌아다니는 지도 화면에서만 저장할 수 있다 - 전투나
// 대사, 장순의 난 행군(군세 이동모드) 중에는 되돌릴 상태가 애매해 제외한다.
const SAVE_KEY = 'samgukji_saves_v1';
const SAVE_SLOT_COUNT = 10;
const SAVE_RESUMABLE_STAGES = ['takhyeon_free', 'pyeongwon_free', 'camp', 'warmap', 'seoju_free', 'habi_camp', 'sopae_free', 'changan', 'hanae', 'bogyang','jangryo_sopae','jangryo_habi_taken','jangryo_sopae_siege','sopae_recovery','chapter3_sopae'];
// seoju_free는 도겸이 소환한 서주 대치(seoju_siege) 또는 그 뒤의 서주 자유탐방(seoju)
// 둘 중 하나라 고정 매핑이 안 된다 - buildSaveSnapshot에서 MapView.currentMapId로 대신 구한다.
const STAGE_MAP_ID = { takhyeon_free: 'takhyeon', pyeongwon_free: 'pyeongwon', camp: 'camp', warmap: 'warmap', habi_camp: 'habi' };

function loadSaveSlots() {
  try {
    const arr = JSON.parse(localStorage.getItem(SAVE_KEY) || '[]');
    const slots = new Array(SAVE_SLOT_COUNT).fill(null);
    for (let i = 0; i < SAVE_SLOT_COUNT; i++) if (arr[i]) slots[i] = arr[i];
    return slots;
  } catch (e) {
    return new Array(SAVE_SLOT_COUNT).fill(null);
  }
}

function writeSaveSlots(slots) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(slots));
    return true;
  } catch (e) {
    toast('저장에 실패했습니다 (브라우저 저장공간 문제일 수 있어요).');
    return false;
  }
}

function canSaveNow() {
  if (!SAVE_RESUMABLE_STAGES.includes(stage)) return false;
  if (isScriptedScenePlaying() || (stage === 'chapter3_sopae' && sopaeCutscene)) return false;
  if (!document.getElementById('screen-explore').classList.contains('active')) return false;
  if (Dialogue.isActive() || !document.getElementById('choice-box').classList.contains('hidden')) return false;
  if (stage === 'chapter3_sopae' && (!document.getElementById('army-box').classList.contains('hidden') || SceneAssets.waiting)) return false;
  if (isSopaeSiege() && (!warRoundActive || !activeCommanderId || warUiBusy())) return false;
  if (stage === 'warmap' && warRoundActive && !isPlayerSide(warOrder[warIndex])) return false;
  // 일기토 화면은 #screen-explore 위에 별도로 떠 있는 오버레이라 화면 전환
  // 시스템(showScreen)을 거치지 않는다 - 전투 중인지는 직접 확인해야 한다.
  if (!document.getElementById('battle-screen').classList.contains('hidden')) return false;
  // 장순의 난 행군 중(군세 이동모드)에는 지도 자체의 특수 상태(apMovement)가
  // 저장 데이터에 담기지 않으므로 제외한다.
  if (stage === 'bogyang' && (GameState.flags.bogyangPhase === 'failed' ||
      (warRoundActive && document.getElementById('btn-nextmonth').classList.contains('hidden')))) return false;
  if (stage === 'pyeongwon_free' && MAPS.pyeongwon.apMovement && !!GameState.army) return false;
  return true;
}

// stage만으로는 실제 지도를 못 정하는 경우가 있다 - warmap 스테이지는 호로관
// 전선/회남 벌판 둘 다 쓰고, seoju_free는 서주 대치/서주 자유탐방 둘 다 쓴다.
// 그래서 STAGE_MAP_ID 대신 항상 MapView.currentMapId(실제 로드돼 있는 지도)를
// 그대로 저장해뒀다가 불러올 때 그 지도로 정확히 복원한다.
function buildSaveSnapshot() {
  if (stage === 'bogyang') bogyangSync();
  if (isSopaeSiege()) sopaeRememberEnemyState();
  const mapId = MapView.currentMapId;
  const pos = MapView.playerPos;
  return {
    savedAt: Date.now(),
    label: `${GameState.dateLabel()} · ${GameState.heroData().name}`,
    location: LOCATION_NAMES[mapId] || mapId,
    stage,
    mapId,
    playerPos: { x: pos.x, y: pos.y },
    gameState: JSON.parse(JSON.stringify(GameState)),
    warTurn: isSopaeSiege() && warRoundActive ? {order:[...warOrder],index:warIndex} : stage === 'bogyang' && warRoundActive ? {order:[...warOrder],index:warIndex} : stage === 'warmap' && warRoundActive ? {
      order:[...warOrder], index:warIndex,
      npcs: MapView.liveNpcIds.map((id) => {
        const rd = ROSTER[id];
        const army = rd.kind === 'enemy' && !isPlayerSide(id) ? {
          troop:rd.troop, rice:rd.rice ?? null, morale:rd.morale ?? null, commanderCaptured:!!rd.commanderCaptured,
          _duelOfferRolled:rd._duelOfferRolled ?? null,
        } : null;
        return { id, pos:MapView.npcPos(id), army };
      }),
    } : null,
  };
}

// go_____Free류 진입 함수를 그대로 쓰면 첫 도착 안내 대사나 행동력 재보급 같은
// 1회성 연출/부수효과가 다시 발동해버려서, 저장 불러오기 전용으로 지도만 조용히
// 다시 그려주는 경로를 따로 둔다. mapId는 buildSaveSnapshot이 저장해둔 실제
// 지도(옛 저장 데이터라 없으면 undefined) - warmap/seoju_free처럼 스테이지 하나가
// 지도 두 개를 오가는 경우를 정확히 구분하는 데 쓴다.
function resumeExploreStage(targetStage, playerPos, mapId) {
  if (MapView.currentMapId === 'nangya' && mapId !== 'nangya') restoreNangyaArmies();
  if (targetStage !== 'changan' && MapView.currentMapId === 'changan') restoreChanganEnemyArmies();
  stage = targetStage;
  showScreen('screen-explore');
  const opts = { onInteract: interactNPC, onApSpent: updateActionHud, onApBlocked, onStep: renderMinimap };
  if (targetStage === 'jangryo_seoju') {
    startJangryoHabiReception();
    return;
  } else if (targetStage === 'jangryo_sopae') {
    loadJangryoSopae();
  } else if (targetStage === 'jangryo_habi_taken') {
    if (['sopae_muster','sopae_ready','habi_after_envoy','nangya_muster'].includes(habiPhase())) {
      loadHabiSopaeCouncil();
      MapView.lockMovement(false);
    } else loadJangryoHabiCity();
  } else if (targetStage === 'jangryo_sopae_siege') {
    loadJangryoSopaeSiege();
  } else if (targetStage === 'bogyang') {
    loadBogyang();
  } else if (targetStage === 'hanae') {
    loadHanae();
  } else if (targetStage === 'changan') {
    loadChangan();
  } else if (targetStage === 'takhyeon_free') {
    loadTakhyeon();
  } else if (targetStage === 'pyeongwon_free') {
    MapView.load('pyeongwon', { ...opts, spawnDeadlineAbsMonth: pyeongwonDeadlineAbsMonth(), onAmbientInteract: runAmbientEvent });
  } else if (targetStage === 'camp') {
    MapView.load('camp', opts);
  } else if (targetStage === 'warmap') {
    // mapId === 'hoenam'만 따로 봐주던 시절 코드가 남아있어, 그 뒤에 추가된
    // 회수평야(hoesu)를 저장하고 불러오면 항상 호로관(warmap)으로 잘못
    // 복원되는 버그가 있었다 - 저장된 mapId가 실존하는 지도면 그대로 쓰고,
    // (없거나 옛 저장 데이터라 비어있을 때만) 호로관으로 되돌아간다.
    if (mapId === 'nangya') loadNangyaBattle();
    else if (mapId === 'sopae_pass') loadSopaePass();
    else MapView.load(MAPS[mapId] ? mapId : 'warmap', { ...opts, onAllyEngage: handleAllyEngage });
  } else if (targetStage === 'habi_camp') {
    MapView.load('habi', { ...opts, onAmbientInteract: runAmbientEvent });
  } else if (targetStage === 'seoju_free') {
    // v273에서 저장한 관우 편 성내 기록은 서주성의 시작 위치로 되돌린다.
    const wasRiverCity = mapId === 'habi_river_city';
    MapView.load(mapId === 'seoju' || wasRiverCity ? 'seoju' : 'seoju_siege', { ...opts, onAmbientInteract:runAmbientEvent });
    if (wasRiverCity) playerPos = null;
  } else if (targetStage === 'chapter3_sopae') {
    loadChapter3Sopae();
  } else if (targetStage === 'sopae_recovery') {
    loadSopaeRecovery();
  } else if (targetStage === 'sopae_free') {
    MapView.load('sopae', { ...opts, onAmbientInteract: runAmbientEvent, onStep: () => { renderMinimap(); checkJegalgeunEscort(); } });
  }
  // 이전 장안 지도에서 저장했다면 새 길 위의 유효한 좌표만 복원한다.
  const habiTile = MAPS.habi_river_city.tiles[playerPos?.y]?.[playerPos?.x];
  if (playerPos && (MapView.currentMapId !== 'habi_river_city' ||
      (mapId === 'habi_river_city' && (habiTile === 0 || habiTile === 1))) && (targetStage !== 'changan' || (
    MAPS.changan.tiles[playerPos.y]?.[playerPos.x] === 1 &&
    (GameState.flags.changanPhase === 'escape' || playerPos.x < MAPS.changan.sceneGates.east.tiles[0])
  ))) MapView.setPlayerPos(playerPos.x, playerPos.y);
  updateHUD();
  checkRecruitmentProgress();
  if (stage === 'jangryo_habi_taken' && habiPhase() === 'sopae_complete') announceHabiEdict();
}

function restoreSavedWarTurn(turn) {
  if (turn && stage === 'bogyang') {
    warRoundActive = true;
    warOrder = turn.order;
    warIndex = turn.index;
    activateWarUnit({preserveAp:true});
  } else if (turn) {
    for (const id of MapView.liveNpcIds) MapView.removeNpc(id);
    for (const { id, pos, army } of turn.npcs) {
      if (army) Object.assign(ROSTER[id], army);
      MapView.addNpc(id, pos);
    }
    warRoundActive = true;
    warOrder = [...turn.order];
    if (isNangyaBattle()) {
      ensureNangyaAlly();
      if (MapView.npcPos('jangpae') && !warOrder.includes('jangpae')) warOrder.push('jangpae');
    }
    warIndex = turn.index;
    activateWarUnit({ preserveAp:true });
  } else {
    for (const id of enemiesInScene()) {
      const status = GameState.npcStatus[id];
      if (status === 'routed' || (status === 'captured' && !ROSTER[id].deputy)) MapView.removeNpc(id);
    }
    const order = computeWarOrder();
    const firstPlayer = order.findIndex(isPlayerSide);
    if (firstPlayer < 0) return;
    warOrder = order;
    warIndex = firstPlayer;
    warRoundActive = true;
    activateWarUnit({ preserveAp:true });
  }
}

function applySaveSnapshot(snap) {
  restoreSopaeRoster();
  endWarInitiative();
  engagementBudget = null;
  GameState.clearBattleEffects();
  Object.keys(snap.gameState).forEach((k) => {
    if (k !== 'equippedWeapon') GameState[k] = snap.gameState[k];
  });
  GameState.weaponShop = snap.gameState.weaponShop ?? null;
  GameState.ownedWeapons = snap.gameState.ownedWeapons ?? [];
  GameState.restoreHeroGrowth(snap.gameState.heroGrowth);
  // 기존 소패 저장에는 원문사극 발동 여부만 기록되어 있었다.
  if (snap.stage === 'sopae_free' && GameState.flags.sopaeInvasionStarted && GameState.flags.sopaeInvasionResolved == null) {
    GameState.flags.sopaeInvasionResolved = true;
  }
  const playerPos = snap.stage === 'bogyang' ? migrateBogyangSave(snap.playerPos) : snap.playerPos;
  MapView.restoreMap(() => resumeExploreStage(snap.stage, playerPos, snap.mapId));
  if (stage === 'bogyang' && isBogyangBattle()) {
    if (snap.warTurn) restoreSavedWarTurn(snap.warTurn);
    else startWarRound();
  }
  closeSaveBox();
  if (stage === 'chapter3_sopae' && sopaeScene().phase === 'report') sopaeBattleDispatch();
  if (isSopaeSiege() && snap.warTurn) {
    warRoundActive = true;
    warOrder = snap.warTurn.order;
    warIndex = snap.warTurn.index;
    activateWarUnit({preserveAp:true});
  }
  if (stage === 'warmap' && MapView.currentMapId === 'warmap' && GameState.npcStatus.yeopo === 'fled') {
    checkWarmapClear();
  } else {
    if (stage === 'warmap') restoreSavedWarTurn(snap.warTurn);
    toast('불러오기 완료.');
  }
}

function saveToSlot(index) {
  if (!canSaveNow()) {
    toast('마을이나 진영을 자유롭게 돌아다닐 때만 저장할 수 있습니다.');
    return;
  }
  const slots = loadSaveSlots();
  const doSave = () => {
    slots[index] = buildSaveSnapshot();
    if (writeSaveSlots(slots)) { toast(`${index + 1}번 칸에 저장했습니다.`); renderSaveBox(); }
  };
  if (slots[index]) {
    showChoice(`${index + 1}번 칸에 이미 저장된 기록이 있습니다. 덮어쓸까요?`, [
      { label: '덮어쓰기', cb: doSave },
      { label: '취소', cb: () => {} },
    ]);
  } else {
    doSave();
  }
}

function loadFromSlot(index) {
  const slots = loadSaveSlots();
  const snap = slots[index];
  if (!snap) return;
  showChoice(`${index + 1}번 칸의 기록을 불러올까요? 지금 진행 상황은 저장해두지 않으면 사라집니다.`, [
    { label: '불러오기', cb: () => applySaveSnapshot(snap) },
    { label: '취소', cb: () => {} },
  ]);
}

function deleteSlot(index) {
  const slots = loadSaveSlots();
  if (!slots[index]) return;
  showChoice(`${index + 1}번 칸의 저장 기록을 삭제할까요?`, [
    { label: '삭제', cb: () => { slots[index] = null; writeSaveSlots(slots); renderSaveBox(); toast('삭제했습니다.'); } },
    { label: '취소', cb: () => {} },
  ]);
}

function renderSaveBox() {
  const slots = loadSaveSlots();
  const wrap = document.getElementById('save-slots');
  wrap.innerHTML = '';
  slots.forEach((snap, i) => {
    const row = document.createElement('div');
    row.className = 'save-slot';
    const info = document.createElement('div');
    info.className = 'save-slot-info';
    if (snap) {
      const d = new Date(snap.savedAt);
      const timeLabel = `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      info.innerHTML = `<div class="save-slot-label">${i + 1}. ${snap.label}</div><div class="save-slot-sub">${snap.location} · ${timeLabel} 저장</div>`;
    } else {
      info.innerHTML = `<div class="save-slot-empty">${i + 1}. 비어있음</div>`;
    }
    row.appendChild(info);
    const saveBtn = document.createElement('button');
    saveBtn.textContent = '저장';
    saveBtn.onclick = () => saveToSlot(i);
    row.appendChild(saveBtn);
    if (snap) {
      const loadBtn = document.createElement('button');
      loadBtn.textContent = '불러오기';
      loadBtn.className = 'secondary';
      loadBtn.onclick = () => loadFromSlot(i);
      row.appendChild(loadBtn);
      const delBtn = document.createElement('button');
      delBtn.textContent = '삭제';
      delBtn.className = 'danger';
      delBtn.onclick = () => deleteSlot(i);
      row.appendChild(delBtn);
    }
    wrap.appendChild(row);
  });
}

// ---------------- 대지도 ----------------
let worldMapMode = 'faction'; // 'faction' | 'troops' | 'rice'

function worldMapMarkerColor(loc, faction) {
  if (worldMapMode === 'troops') return worldmapTierColor(loc.troops, WORLDMAP_TROOPS_THRESHOLDS, WORLDMAP_TROOPS_COLORS);
  if (worldMapMode === 'rice') return worldmapTierColor(loc.rice, WORLDMAP_RICE_THRESHOLDS, WORLDMAP_RICE_COLORS);
  return WORLDMAP_FACTION_COLORS[faction] || WORLDMAP_FACTION_COLORS.neutral;
}

let worldMapTerritoryPixels;

function renderWorldMapTerritories(owners) {
  const canvas = document.getElementById('worldmap-territories');
  canvas.hidden = worldMapMode !== 'faction';
  if (canvas.hidden) return;
  const {width, height, locations, runs} = WORLDMAP_TERRITORIES;
  if (!worldMapTerritoryPixels) {
    const packed = atob(runs);
    worldMapTerritoryPixels = new Uint8Array(width * height);
    let start = 0;
    for (let i = 0; i < packed.length; i += 2) {
      const end = start + packed.charCodeAt(i);
      worldMapTerritoryPixels.fill(packed.charCodeAt(i + 1), start, end);
      start = end;
    }
    canvas.width = width;
    canvas.height = height;
  }

  const pixels = worldMapTerritoryPixels;
  const factions = [null, ...locations.map(id => owners[id])];
  const palette = factions.map(faction => {
    const hex = WORLDMAP_FACTION_COLORS[faction] || WORLDMAP_FACTION_COLORS.neutral;
    const value = Number.parseInt(hex.slice(1), 16);
    return [value >> 16, (value >> 8) & 255, value & 255, faction === 'hanna' ? 35 : 83];
  });
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(width, height);
  const {data} = image;
  for (let i = 0; i < pixels.length; i++) {
    const region = pixels[i];
    if (!region) continue;
    const east = i % width < width - 1 ? pixels[i + 1] : 0;
    const south = pixels[i + width];
    const faction = factions[region];
    const border = (east && factions[east] !== faction) || (south && factions[south] !== faction);
    data.set(border ? [242, 221, 177, 210] : palette[region], i * 4);
  }
  ctx.putImageData(image, 0, 0);
}

function renderWorldMap() {
  const wrap = document.getElementById('worldmap-markers');
  wrap.innerHTML = '';
  const { factions, labels, notes, flag:flagLocId } = worldMapTimeline(stage, MapView.currentMapId, GameState.flags, GameState.recruited);
  const owners = Object.fromEntries(WORLDMAP_LOCATIONS.map(loc => [loc.id, factions[loc.id] || loc.faction]));
  renderWorldMapTerritories(owners);
  WORLDMAP_LOCATIONS.forEach((loc) => {
    const el = document.createElement('div');
    el.className = `wm-marker ${loc.type}`;
    el.style.left = `${loc.x}%`;
    el.style.top = `${loc.y}%`;
    const faction = owners[loc.id];
    el.style.setProperty('--wm-color', worldMapMarkerColor(loc, faction));
    const label = document.createElement('div');
    label.className = 'wm-label';
    label.textContent = labels[loc.id] || loc.name;
    el.appendChild(label);
    if (loc.id === flagLocId) {
      const flag = document.createElement('div');
      flag.className = 'wm-flag';
      flag.textContent = '🚩';
      el.appendChild(flag);
    }
    el.onclick = () => openCityCard(loc, faction, label.textContent, notes[loc.id]);
    wrap.appendChild(el);
  });
  renderWorldMapLegend(factions);
}

function tierLegendRows(thresholds, colors, unit) {
  const rows = [];
  for (let i = 0; i < colors.length; i++) {
    let label;
    if (i === 0) label = `${thresholds[0].toLocaleString()}${unit} 이하`;
    else if (i === colors.length - 1) label = `${thresholds[i - 1].toLocaleString()}${unit} 초과`;
    else label = `${(thresholds[i - 1] + 1).toLocaleString()}~${thresholds[i].toLocaleString()}${unit}`;
    rows.push({ color: colors[i], label });
  }
  return rows;
}

function renderWorldMapLegend(factions) {
  const wrap = document.getElementById('worldmap-legend');
  wrap.innerHTML = '';
  let title;
  let rows;
  if (worldMapMode === 'troops') {
    title = '병력';
    rows = tierLegendRows(WORLDMAP_TROOPS_THRESHOLDS, WORLDMAP_TROOPS_COLORS, '명');
  } else if (worldMapMode === 'rice') {
    title = '월간 군량 생산량';
    rows = tierLegendRows(WORLDMAP_RICE_THRESHOLDS, WORLDMAP_RICE_COLORS, '석');
  } else {
    title = '세력';
    const seen = [];
    WORLDMAP_LOCATIONS.forEach((loc) => {
      const f = factions[loc.id] || loc.faction;
      if (!seen.includes(f)) seen.push(f);
    });
    rows = seen.map((f) => ({
      color: WORLDMAP_FACTION_COLORS[f] || WORLDMAP_FACTION_COLORS.neutral,
      label: WORLDMAP_FACTION_NAMES[f] || f,
    }));
  }
  const titleEl = document.createElement('div');
  titleEl.className = 'wm-legend-title';
  titleEl.textContent = title;
  wrap.appendChild(titleEl);
  rows.forEach((r) => {
    const row = document.createElement('div');
    row.className = 'wm-legend-row';
    const sw = document.createElement('div');
    sw.className = 'wm-legend-swatch';
    sw.style.background = r.color;
    const lbl = document.createElement('span');
    lbl.className = 'wm-legend-label';
    lbl.textContent = r.label;
    row.appendChild(sw);
    row.appendChild(lbl);
    wrap.appendChild(row);
  });
}

function setWorldMapMode(mode) {
  worldMapMode = mode;
  document.querySelectorAll('.wm-mode-btn').forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
  renderWorldMap();
}

document.querySelectorAll('.wm-mode-btn').forEach((btn) => {
  btn.onclick = () => setWorldMapMode(btn.dataset.mode);
});

// 세로 모바일(웹뷰 포함)에서는 CSS의 vh/vw 값이 실기기에서 실제 화면 크기와
// 다르게 계산되는 경우가 있어(explore-viewport와 같은 문제), 여기서도
// window.innerWidth/innerHeight로 직접 계산한 픽셀 값을 강제 적용한다.
function applyWorldMapMobileSize() {
  const box = document.getElementById('worldmap-box');
  const isRotated = window.innerWidth > 0 && window.innerHeight > 0 &&
    window.innerWidth < window.innerHeight && window.innerWidth <= 1024;
  if (isRotated) {
    box.style.width = Math.min(1100, Math.round(window.innerHeight * 0.93)) + 'px';
    box.style.maxHeight = Math.min(760, Math.round(window.innerWidth * 0.94)) + 'px';
  } else {
    box.style.width = '';
    box.style.maxHeight = '';
  }
}

window.addEventListener('resize', () => {
  if (!document.getElementById('worldmap-box').classList.contains('hidden')) applyWorldMapMobileSize();
});

function openWorldMapBox() {
  setWorldMapMode('faction');
  applyWorldMapMobileSize();
  const box = document.getElementById('worldmap-box');
  box.classList.remove('hidden');
  box.querySelector('.inventory-paper').scrollTop = 0;
}

function closeWorldMapBox() {
  document.getElementById('worldmap-box').classList.add('hidden');
}

document.getElementById('worldmap-close').onclick = closeWorldMapBox;

function contrastTextColor(hex) {
  const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? '#2b2620' : '#fff8ea';
}

function openCityCard(loc, faction, name, note) {
  document.getElementById('citycard-title').textContent = name;
  const noteEl = document.getElementById('citycard-note');
  noteEl.textContent = note || '';
  noteEl.hidden = !note;
  const factionEl = document.getElementById('citycard-faction');
  factionEl.textContent = WORLDMAP_FACTION_NAMES[faction] || faction;
  const color = WORLDMAP_FACTION_COLORS[faction] || WORLDMAP_FACTION_COLORS.neutral;
  factionEl.style.setProperty('--wm-color', color);
  factionEl.style.color = contrastTextColor(color);
  document.getElementById('citycard-troops').textContent = `${loc.troops.toLocaleString()}명`;
  document.getElementById('citycard-defense').textContent = `${loc.defCur.toLocaleString()} / ${loc.defMax.toLocaleString()}`;
  document.getElementById('citycard-rice').textContent = `${loc.rice.toLocaleString()}석`;
  document.getElementById('citycard-box').classList.remove('hidden');
}

function closeCityCard() {
  document.getElementById('citycard-box').classList.add('hidden');
}

document.getElementById('citycard-close').onclick = closeCityCard;

function openSaveBox() {
  renderSaveBox();
  document.getElementById('save-box').classList.remove('hidden');
}

function closeSaveBox() {
  document.getElementById('save-box').classList.add('hidden');
}

document.getElementById('save-close').onclick = closeSaveBox;

function confirmGoTitle() {
  showChoice('처음 화면으로 돌아갈까요? 저장하지 않은 진행 상황은 사라집니다.', [
    { label: '처음으로', cb: () => showScreen('screen-title') },
    { label: '취소', cb: () => {} },
  ]);
}

function confirmQuit() {
  showChoice('게임을 종료할까요?', [
    { label: '종료', cb: () => {
      toast('창을 닫아도 좋습니다. 다음에 또 만나요!');
      window.close();
    } },
    { label: '취소', cb: () => {} },
  ]);
}

function openSettingsMenu() {
  document.getElementById('settings-box').classList.remove('hidden');
}

function closeSettingsMenu() {
  document.getElementById('settings-box').classList.add('hidden');
}

document.getElementById('settings-close').onclick = closeSettingsMenu;
document.getElementById('settings-save').onclick = () => { closeSettingsMenu(); openSaveBox(); };
document.getElementById('settings-gotitle').onclick = () => { closeSettingsMenu(); confirmGoTitle(); };
document.getElementById('settings-quit').onclick = () => { closeSettingsMenu(); confirmQuit(); };

document.getElementById('btn-continue').onclick = () => {
  enterFullscreen();
  openSaveBox();
};

const fullscreenButton = document.getElementById('settings-fullscreen');
fullscreenButton.hidden = !document.fullscreenEnabled;
fullscreenButton.onclick = () => {
  if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  } else {
    enterFullscreen();
  }
};
document.addEventListener('fullscreenchange', () => {
  fullscreenButton.textContent = document.fullscreenElement ? '전체화면 해제' : '전체화면';
});
document.getElementById('btn-catalog').onclick = () => {
  for (const save of loadSaveSlots()) {
    if (!save?.gameState) continue;
    const { mainHero, ownedWeapons } = save.gameState;
    rememberWeapons([ROSTER[mainHero]?.weapon, ...(ownedWeapons ?? [])]);
  }
  renderBagPanel('catalog');
  document.getElementById('bag-box').classList.remove('hidden');
  document.getElementById('bag-close').focus();
};

// ---------------- 대화 기록 ----------------
// 휙 지나가버린 NPC 대사나 어르신의 이야기 등을 다시 볼 수 있게, 실제로 화면에
// 표시된 대사를 Dialogue 모듈이 순서대로 쌓아두고(js/engine/dialogue.js) 여기서
// 그대로 보여준다.
function renderLogBox() {
  const wrap = document.getElementById('log-list');
  wrap.innerHTML = '';
  const history = Dialogue.getHistory();
  if (!history.length) {
    wrap.innerHTML = '<div class="log-empty">아직 나눈 대화가 없습니다.</div>';
    return;
  }
  history.forEach((line) => {
    const row = document.createElement('div');
    row.className = 'log-entry';
    const narration = line.speaker === '내레이션';
    row.innerHTML = `<div class="log-speaker${narration ? ' narration' : ''}">${line.speaker}</div><div class="log-text">${line.text}</div>`;
    wrap.appendChild(row);
  });
}

function openLogBox() {
  renderLogBox();
  document.getElementById('log-box').classList.remove('hidden');
  const wrap = document.querySelector('#log-box .inventory-paper');
  wrap.scrollTop = wrap.scrollHeight; // 가장 최근 대사가 바로 보이게 아래로 스크롤
}

function closeLogBox() {
  document.getElementById('log-box').classList.add('hidden');
}

document.getElementById('log-close').onclick = closeLogBox;

document.querySelectorAll('#bottom-menu button').forEach((btn) => {
  btn.onclick = () => {
    if (isScriptedScenePlaying()) return;
    if (btn.dataset.menu === 'generals') { openRosterPanel(); return; }
    if (btn.dataset.menu === 'bag') { openBagBox(); return; }
    if (btn.dataset.menu === 'settings') { openSettingsMenu(); return; }
    if (btn.dataset.menu === 'log') { openLogBox(); return; }
    if (btn.dataset.menu === 'map') { openWorldMapBox(); return; }
    toast('준비 중인 기능입니다.');
  };
});
document.getElementById('bag-close').onclick = () => {
  document.getElementById('bag-box').classList.add('hidden');
};

// ---- 마을 체류 중 다음달로 넘길 때 가끔 발생하는 돌발 이벤트 ----
const RANDOM_EVENT_CHANCE = 0.3;
const RANDOM_EVENT_BANDITS = ['gwakseung', 'yeosang']; // 정원지는 탁현 2번째 두목 퀘스트로 승격되어 여기서 제외
const FLAVOR_EVENT_LINES = [
  '거리에서 아이들이 무예 놀이를 하며 뛰노는 모습이 보인다.',
  '저잣거리에 이상한 소문이 돌고 있다 - 낙양에서 큰 난리가 났다는데...',
  '오늘따라 하늘이 유난히 붉게 물들었다.',
  '지나가던 노인이 그대들을 보고 흐뭇하게 웃는다.',
];

function triggerBanditEvent() {
  const available = RANDOM_EVENT_BANDITS.filter((id) => !GameState.npcStatus[id]);
  if (!available.length) { triggerFlavorEvent(); return; }
  const id = available[Math.floor(Math.random() * available.length)];
  startFreeBattle(id, undefined, true);
}

function triggerMerchantEvent() {
  const rice = Math.random() < 0.5;
  const goldAmount = 20 + Math.floor(Math.random() * 41); // 20~60
  const riceAmount = 200 + Math.floor(Math.random() * 201); // 200~400
  Dialogue.show([{ speaker: '떠돌이 상인', text: '마침 지나던 길이오. 필요한 물자가 있으면 나눠드리리다.' }], () => {
    GameState.addResource(rice ? { rice: riceAmount } : { gold: goldAmount });
    toast(`떠돌이 상인에게서 ${rice ? `쌀 ${riceAmount}` : `금 ${goldAmount}`}을(를) 얻었다.`);
    updateHUD();
  });
}

// ---- 도시맵(탁현/평원/서주) 상주 상인 - 금으로 군량/활/군마를 구매 ----
// unit/cost = 슬라이더 한 칸(step)당 수량/금값, monthlyCap = 이번 달에 살 수 있는
// 최대 수량 - 다음달 버튼을 누르면 GameState.merchantBought가 초기화되며 다시 채워진다.
const MERCHANT_DEALS = [
  { key: 'rice', label: '군량', unit: 300, cost: 10, monthlyCap: 6000 },
  { key: 'bow', label: '활', unit: 100, cost: 10, monthlyCap: 3000 },
  { key: 'horse', label: '군마', unit: 50, cost: 10, monthlyCap: 1000 },
];

let merchantSliders = {};

function merchantMaxUnits(deal) {
  const remainingMonthly = Math.max(0, deal.monthlyCap - GameState.merchantBought[deal.key]);
  const affordableUnits = Math.floor(GameState.resources.gold / deal.cost) * deal.unit;
  return Math.min(remainingMonthly, affordableUnits);
}

function merchantCostFor(deal, qty) {
  return Math.round((qty / deal.unit) * deal.cost);
}

function makeMerchantSlider(deal) {
  const input = document.getElementById(`merchant-${deal.key}-slider`);
  const valueEl = document.getElementById(`merchant-${deal.key}-value`);
  // step을 deal.unit(300/100/50)으로 두면 슬라이더가 그 칸 단위로만 뚝뚝
  // 끊어져 움직여 "밀듯이" 자연스럽게 안 끌린다 - step은 1로 둬서 손가락을
  // 그대로 따라오는 매끄러운 드래그가 되게 하고, 수량 단위(unit)는 비용
  // 계산(merchantCostFor)에서 비례로만 반영한다.
  input.step = 1;
  input.addEventListener('input', () => updateMerchantRow(deal));
  return {
    get() { return Number(input.value); },
    set(v) {
      input.max = merchantMaxUnits(deal);
      input.value = clamp(Math.round(v), 0, Number(input.max));
      valueEl.textContent = Number(input.value).toLocaleString();
      updateMerchantRow(deal);
    },
  };
}

function updateMerchantRow(deal) {
  const row = document.querySelector(`.merchant-row[data-key="${deal.key}"]`);
  const remainingMonthly = Math.max(0, deal.monthlyCap - GameState.merchantBought[deal.key]);
  row.querySelector('.merchant-owned').textContent = GameState.resources[deal.key].toLocaleString();
  row.querySelector('.merchant-left').textContent = remainingMonthly.toLocaleString();
  row.querySelector('.merchant-cap').textContent = deal.monthlyCap.toLocaleString();
  const qty = merchantSliders[deal.key].get();
  document.getElementById(`merchant-${deal.key}-value`).textContent = qty.toLocaleString();
  row.querySelector('.merchant-cost').textContent = qty > 0 ? `금 ${merchantCostFor(deal, qty)} 소비` : '';
}

function wireMerchantBuyButtons() {
  document.querySelectorAll('.merchant-buy-btn').forEach((btn) => {
    if (btn.dataset.wired) return;
    btn.dataset.wired = '1';
    btn.addEventListener('click', () => buyFromMerchant(MERCHANT_DEALS.find((d) => d.key === btn.dataset.key)));
  });
  document.querySelectorAll('.merchant-buymax-btn').forEach((btn) => {
    if (btn.dataset.wired) return;
    btn.dataset.wired = '1';
    btn.addEventListener('click', () => {
      const deal = MERCHANT_DEALS.find((d) => d.key === btn.dataset.key);
      merchantSliders[deal.key].set(merchantMaxUnits(deal));
      buyFromMerchant(deal);
    });
  });
}

const MERCHANT_WEAPON_CHANCES = { C:0.20, B:0.05, A:0.01 };
const MERCHANT_WEAPON_PRICES = { C:100, B:200, A:500, S:1000 };

function weaponOwnerDied(owner) {
  if (!owner || owner === GameState.mainHero) return false;
  if (GameState.npcStatus[owner] === 'dead') return true;
  const deathYear = ROSTER[owner]?.deathReal;
  return deathYear != null && GameState.year >= deathYear;
}

function refreshMerchantWeapons() {
  const month = GameState.year * 12 + GameState.month;
  if (GameState.weaponShop?.month === month) return;
  const owned = new Set(GameState.ownedWeaponNames());
  const available = Object.entries(WEAPON_ITEMS).filter(([name]) => !owned.has(name));
  const deadOwners = new Set(available.filter(([, weapon]) => weaponOwnerDied(weapon.owner)).map(([name]) => name));
  const stock = [];
  for (const [grade, chance] of Object.entries(MERCHANT_WEAPON_CHANCES)) {
    if (Math.random() >= chance) continue;
    const pool = available.filter(([name, weapon]) => weapon.grade === grade && !deadOwners.has(name));
    if (pool.length) stock.push(pool[Math.floor(Math.random() * pool.length)][0]);
  }
  for (const name of deadOwners) {
    if (Math.random() < 0.05) stock.push(name);
  }
  GameState.weaponShop = { month, stock };
}

function renderMerchantWeapons() {
  refreshMerchantWeapons();
  const section = document.getElementById('merchant-weapons');
  const list = document.getElementById('merchant-weapon-list');
  const stock = GameState.weaponShop.stock;
  rememberWeapons(stock);
  section.classList.toggle('hidden', stock.length === 0);
  list.replaceChildren();
  for (const name of stock) {
    const weapon = WEAPON_ITEMS[name];
    const price = MERCHANT_WEAPON_PRICES[weapon.grade];
    const row = document.createElement('div');
    row.className = 'merchant-weapon-row';
    const img = document.createElement('img');
    img.src = weaponArtSrc(weapon);
    img.alt = '';
    const detail = document.createElement('div');
    const bonus = weaponBonusText(weapon.bonus);
    detail.textContent = `${name} · ${weapon.grade}급 · ${bonus}`;
    const buy = document.createElement('button');
    buy.type = 'button';
    buy.className = 'big-btn small-btn';
    buy.textContent = `금 ${price} · 구매`;
    buy.onclick = () => {
      if (!GameState.weaponShop.stock.includes(name) || GameState.ownedWeaponNames().includes(name)) return;
      if (GameState.resources.gold < price) {
        document.getElementById('merchant-hint').textContent = '금이 부족합니다.';
        return;
      }
      GameState.resources.gold -= price;
      GameState.ownedWeapons.push(name);
      GameState.weaponShop.stock = GameState.weaponShop.stock.filter(item => item !== name);
      document.getElementById('merchant-gold').textContent = GameState.resources.gold.toLocaleString();
      document.getElementById('merchant-hint').textContent = `${name}을(를) 가방에 넣었습니다.`;
      renderMerchantWeapons();
      updateHUD();
      MERCHANT_DEALS.forEach(updateMerchantRow);
    };
    row.append(img,detail,buy);
    list.append(row);
  }
}

function renderMerchantBox() {
  document.getElementById('merchant-gold').textContent = GameState.resources.gold.toLocaleString();
  MERCHANT_DEALS.forEach((deal) => {
    if (!merchantSliders[deal.key]) merchantSliders[deal.key] = makeMerchantSlider(deal);
    merchantSliders[deal.key].set(0);
  });
  document.getElementById('merchant-hint').textContent = '';
  wireMerchantBuyButtons();
  renderMerchantWeapons();
}

function openMerchantShop(id, greeting = ROSTER[id].intro) {
  const rd = ROSTER[id];
  Dialogue.show([{ speaker: rd.name, text: greeting }], () => {
    renderMerchantBox();
    document.getElementById('merchant-box').classList.remove('hidden');
  });
}

function buyFromMerchant(deal) {
  const qty = merchantSliders[deal.key].get();
  const hintEl = document.getElementById('merchant-hint');
  if (qty <= 0) { hintEl.textContent = '구매할 수량을 먼저 골라주세요.'; return; }
  const cost = merchantCostFor(deal, qty);
  if (GameState.resources.gold < cost) { hintEl.textContent = '금이 부족합니다.'; return; }
  GameState.resources.gold -= cost;
  GameState.addResource({ [deal.key]: qty });
  GameState.merchantBought[deal.key] += qty;
  if (deal.key === 'bow' && stage === 'jangryo_habi_taken' && habiPhase() === 'muster') {
    GameState.flags.jangryoHabiBows = (GameState.flags.jangryoHabiBows || 0) + qty;
  }
  hintEl.textContent = '';
  toast(`${deal.label} ${qty.toLocaleString()}을(를) 구매했다. (금 ${cost} 소비, 보유 ${deal.label} ${GameState.resources[deal.key].toLocaleString()})`);
  updateHUD();
  document.getElementById('merchant-gold').textContent = GameState.resources.gold.toLocaleString();
  MERCHANT_DEALS.forEach((d) => merchantSliders[d.key].set(0));
}

document.getElementById('merchant-close').onclick = () => {
  document.getElementById('merchant-box').classList.add('hidden');
};

function triggerHarvestEvent() {
  const good = Math.random() < 0.5;
  const amount = 200 + Math.floor(Math.random() * 201); // 200~400
  if (good) {
    GameState.addResource({ rice: amount });
    Dialogue.show([{ speaker: '내레이션', text: `이번 달은 날씨가 좋아 인근 농가에서 곡식을 나눠주었다. (쌀 +${amount})` }], () => updateHUD());
  } else {
    GameState.resources.rice = Math.max(0, GameState.resources.rice - amount);
    Dialogue.show([{ speaker: '내레이션', text: `가뭄으로 곡식 사정이 어려워졌다. (쌀 -${amount})` }], () => updateHUD());
  }
}

function triggerFlavorEvent() {
  const line = FLAVOR_EVENT_LINES[Math.floor(Math.random() * FLAVOR_EVENT_LINES.length)];
  Dialogue.show([{ speaker: '내레이션', text: line }]);
}

// 마을 체류 중 휴식(다음달)마다 일정 확률로 발생 - 이벤트가 발생하면 true를 반환한다.
function maybeRandomEvent() {
  if (Math.random() >= RANDOM_EVENT_CHANCE) return false;
  const kind = ['bandit', 'merchant', 'harvest', 'flavor'][Math.floor(Math.random() * 4)];
  if (kind === 'bandit') triggerBanditEvent();
  else if (kind === 'merchant') triggerMerchantEvent();
  else if (kind === 'harvest') triggerHarvestEvent();
  else triggerFlavorEvent();
  return true;
}

// 서주 자유탐방 전용 돌발 이벤트 - 챕터1의 RANDOM_EVENT_BANDITS/checkScheduledSpawns는
// 같은 지도를 챕터1과 공유하는 탓에 그대로 재사용하면 챕터1 인물들까지 되살아날
// 위험이 있어 경량 버전을 따로 둔다. 오돈은 이제 지도에 직접 배치돼 있어
// (태산군 일당) 이 돌발 이벤트 대상에서는 뺐다.
function maybeSeojuRandomEvent() {
  if (Math.random() >= RANDOM_EVENT_CHANCE) return false;
  const kind = ['merchant', 'harvest', 'flavor'][Math.floor(Math.random() * 3)];
  if (kind === 'merchant') triggerMerchantEvent();
  else if (kind === 'harvest') triggerHarvestEvent();
  else triggerFlavorEvent();
  return true;
}

// ---- 지나가는 백성 - 가끔 "…" 말풍선을 달고 나타나 말을 걸면 짧은 대화를 나눈다 ----
// 매달 자동으로 뜨는 안내문구 대신, 돌아다니다 우연히 마주치는 이런 짧은 상호작용이
// 마을에 더 살아있는 느낌을 준다.

// 어르신에게 들을 수 있는 세상 돌아가는 이야기 - 지금 시점까지 실제로 벌어진 일만
// 들려준다 (아직 일어나지 않은 이후 전개는 언급하지 않는다). act1/act2 진행에 따라
// 들을 수 있는 이야기 풀이 점점 넓어진다.
const LORE_EVENT_LINES = {
  base: [
    '원소와 원술은 사촌 형제간인데, 두 집안 모두 대대로 삼공을 배출한 명문가라고 하오.',
    '손견이라는 장수가 여러 전장에서 크게 이름을 떨치고 있다고 하오.',
    '낙양 조정에서는 십상시라는 환관 무리가 국정을 어지럽히고 있다는 소문이 파다하오.',
    '황건적의 우두머리 장각 삼형제는 이미 토벌되었지만, 잔당이 아직 곳곳에 남아있다는군.',
  ],
  act1: [
    '한당이라는 장수가 손견을 주군으로 모시고 있다고 하오.',
    '동탁이라는 자가 낙양으로 들어와 어린 황제를 폐하고 진류왕을 새 황제로 세웠다는 소식이오.',
    '동탁의 횡포에 낙양 백성들의 원성이 자자하다는군.',
    '상산 땅에 조자룡이라는 젊은 장수가 무예가 뛰어나다고 소문이 자자하오.',
  ],
  act2: [
    '조조가 진류에서 사재를 털어 의병을 모았다고 하오.',
    '동탁의 폭정을 더는 두고 볼 수 없다며 각지 제후들이 힘을 합치려 한다는군.',
    '서량 쪽에서 마등과 한수가 병사를 일으켰다는 소문이 있소.',
    '원소가 맹주로 추대되어 제후 연합을 이끌게 되었다고 하오.',
  ],
};

// 연도가 붙은 어르신 이야기 - 현재 GameState.year(게임 속 실제 연도)가 그 해에
// 이르러야만 들을 수 있다. 아직 벌어지지 않은 미래의 일을 미리 듣는 일이 없도록,
// 반드시 해당 연도 이후에만 후보 풀에 들어간다.
const LORE_YEAR_LINES = [
  { year: 185, text: '강동의 손견이라는 장수 곁에는 정보, 황개, 한당, 조무라는 네 장수가 따른답니다. 모두 오래전부터 그를 모신 용장들이지요.' },
  { year: 186, text: '조조라는 젊은 장수도 황보숭을 따라 곡양에서 장량의 황건군을 토벌했다더군요. 그때부터 범상치 않았답니다.' },
  { year: 187, text: '어양에서 장거와 장순이 큰 반란을 일으켰답니다. 장거는 스스로 천자라 칭하고 장순은 대장군이라 했다지요.' },
  { year: 188, text: '유우라는 분이 유주목이 되어 장순을 토벌했답니다. 평원현령 유비도 그 싸움에서 큰 공을 세웠다고 하지요.' },
  { year: 189, text: '영제께서 돌아가신 뒤 궁궐이 피바다가 되었다더군요. 대장군 하진도 죽고, 그 악명 높던 십상시도 그때 몰락했답니다.' },
  { year: 189, text: '여포라는 장수가 적토마 한 필을 받고 제 주군 정원을 죽였다지 뭡니까. 무예는 천하에 드물다지만 참 무서운 사내입니다.' },
  { year: 190, text: '사수관에서 화웅이 연합군 장수들을 연달아 베어 쓰러뜨렸는데, 관우가 나서더니 술이 식기도 전에 그 목을 가져왔다더군요.' },
  { year: 190, text: '호로관에서는 유비의 세 형제가 한꺼번에 여포에게 달려들었다지요. 그래도 여포가 쉽게 쓰러지지 않았다니 그 무예가 얼마나 대단했겠습니까.' },
  { year: 190, text: '동탁이 낙양을 버리면서 궁궐과 민가에 불을 질렀답니다. 그 뒤 손견이 궁궐 우물에서 전국옥새를 찾아냈다더군요.' },
  { year: 192, text: '왕윤이 초선이라는 여인을 이용해 동탁과 여포 사이를 갈라놓았답니다. 결국 여포가 제 손으로 동탁을 찔러 죽였다지요.' },
  { year: 195, text: '이각과 곽사가 장안에서 서로 싸우는 바람에 황제께서 직접 난리를 피해 달아나셨답니다. 천자가 길 위를 떠도는 세상이 되었지요.' },
  { year: 196, text: '조조가 황제를 모셔 허도로 옮겼답니다. 이제 천하의 명령이 모두 그곳에서 나온다는군요.' },
  { year: 196, text: '유비가 원술을 막으러 나간 틈에 장비가 서주를 지키고 있었는데, 여포에게 그만 성을 빼앗겼답니다.' },
  { year: 196, text: '강동의 손책과 태사자가 신정에서 단둘이 맞붙었다더군요. 싸우다 서로의 무기와 투구까지 빼앗았을 정도였답니다.' },
  { year: 197, text: '여포가 군영 문밖의 화극 가지를 화살 한 발로 맞혔다더군요. 그 한 발 때문에 원술군과 유비군의 싸움이 멈췄답니다.' },
  { year: 197, text: '완성에서 조조가 큰 화를 당했답니다. 전위라는 장수가 홀로 문을 막아 싸우다가 주군을 살리고 죽었다지요.' },
  { year: 198, text: '하후돈은 싸우다 눈에 화살을 맞았는데, 화살촉에 딸려 나온 제 눈을 그대로 삼켜버렸답니다. 듣기만 해도 섬뜩한 사내지요.' },
  { year: 198, text: '천하를 떨게 하던 여포도 결국 하비에서 붙잡혔답니다. 백문루에서 조조에게 목숨을 구걸했지만 살아나지는 못했다지요.' },
  { year: 200, text: '원소군의 안량이 그렇게 용맹하다더니 관우가 말을 달려 단숨에 목을 베었다더군요. 문추 또한 오래 버티지 못했다지요.' },
  { year: 200, text: '관도에서 병력이 훨씬 적던 조조가 원소를 크게 이겼답니다. 허유가 원소를 떠나 조조에게 오소의 군량창고를 알려준 것이 결정적이었다더군요.' },
  { year: 207, text: '유비가 제갈량이라는 젊은 선비를 만나려고 초가집을 세 번이나 찾아갔다더군요. 장비는 그게 영 못마땅했다지요.' },
  { year: 208, text: '제갈량이 유비의 군사를 맡고 처음 싸운 박망파에서 하후돈의 대군을 불로 크게 깨뜨렸답니다. 그래서 관우와 장비도 그제야 군사의 재주를 인정했다지요.' },
  { year: 208, text: '장판에서 조운이 혼자 조조군 속으로 뛰어들어 어린 아두를 품에 안고 돌아왔다더군요. 조조조차 그 장수를 탐냈답니다.' },
  { year: 208, text: '장비가 장판교 위에서 혼자 창을 들고 조조의 대군을 막았답니다. 고함을 몇 번 질렀을 뿐인데 적장 하나가 놀라 죽었다는 이야기도 있지요.' },
  { year: 208, text: '제갈량이 사흘 안에 화살 십만 개를 마련하겠다더니, 안개 낀 강 위에서 조조군에게 화살을 얻어왔다지 뭡니까. 참 기막힌 꾀지요.' },
  { year: 208, text: '주유가 적벽에서 조조의 대함대를 불태웠답니다. 황개의 거짓 항복과 동남풍이 맞아떨어져 강물이 온통 불바다가 되었다더군요.' },
  { year: 209, text: '관우가 장사에서 노장 황충과 싸웠답니다. 황충의 말이 넘어졌는데도 관우가 베지 않고 보내주었다니, 두 사람 모두 대단한 장수였지요.' },
  { year: 210, text: '유비가 강동으로 장가를 갔다더군요. 손권은 계책으로 그를 붙잡으려 했다는데, 도리어 손부인을 데리고 무사히 돌아왔다지요.' },
  { year: 211, text: '서량의 마초가 조조를 몰아붙여 조조가 수염을 자르고 옷까지 바꿔 입으며 도망쳤답니다. 사람들이 "금마초"라 부를 만하지요.' },
  { year: 214, text: '낙봉파에서 봉추 방통이 주군의 말인 적로를 타고 화살을 맞아 죽었다더군요. 제갈량과 나란히 이름 높던 인재였는데, 참 아까운 일입니다.' },
  { year: 215, text: '관우가 노숙의 초청을 받고 칼 한 자루만 든 채 강동 진영에 들어갔다더군요. 수많은 군사가 둘러싸고 있었는데도 전혀 두려워하지 않았다지요.' },
  { year: 215, text: '합비에서 장료가 겨우 팔백 기병을 이끌고 손권의 대군 속으로 뛰어들었다더군요. 강동 아이들도 장료 이름만 들으면 울음을 그쳤다는 이야기가 있답니다.' },
  { year: 219, text: '정군산에서 노장 황충이 높은 곳에서 단숨에 내리쳐 하후연을 베었다더군요. 늙었다고 얕볼 장수가 아니지요.' },
  { year: 219, text: '유비가 한중을 얻고 한중왕의 자리에 올랐답니다. 관우, 장비, 조운, 마초, 황충 같은 장수들이 모두 그의 휘하에 있지요.' },
  { year: 219, text: '관우가 번성을 치다가 큰비를 이용해 우금의 일곱 군을 물에 잠기게 했다더군요. 우금은 항복하고 방덕은 끝까지 굴복하지 않았다지요.' },
  { year: 219, text: '여몽이 병사들을 상인처럼 꾸며 흰옷을 입히고 강을 건넜답니다. 관우가 북쪽 전쟁에 정신이 팔린 틈에 형주가 순식간에 넘어갔다더군요.' },
  { year: 220, text: '조조가 세상을 떠난 뒤 아들 조비가 그 자리를 이었답니다. 얼마 지나지 않아 한나라 황제에게서 제위를 넘겨받아 위나라 황제가 되었다는군요.' },
  { year: 221, text: '유비가 촉에서 황제의 자리에 올랐답니다. 그런데 오나라를 치러 가려던 장비가 출정도 하기 전에 부하 장달과 범강에게 죽임을 당했다지요.' },
  { year: 223, text: '이릉에서 크게 패한 유비가 백제성에서 병이 깊어졌답니다. 마지막에 제갈량에게 어린 황제와 나라를 부탁하고 눈을 감았다더군요.' },
  { year: 225, text: '남쪽에서 맹획이라는 자가 여러 부족을 모아 난을 일으켰답니다. 제갈량이 직접 남쪽으로 내려가 그를 여러 번 잡았다 놓아주며 마음까지 굴복시키려 한다는군요.' },
];

function availableLoreLines() {
  let pool = LORE_EVENT_LINES.base.slice();
  if (GameState.flags.act1) pool = pool.concat(LORE_EVENT_LINES.act1);
  if (GameState.flags.act2) pool = pool.concat(LORE_EVENT_LINES.act2);
  pool = pool.concat(LORE_YEAR_LINES.filter((l) => l.year <= GameState.year).map((l) => l.text));
  return pool;
}

// 아직 만나지 않은 발견형 NPC에 대한 귀띔 - discoveryText(가까이 가면 보이는 묘사)와는
// 달리, 다른 사람에게서 전해 들은 소문 형태라 근처에 가지 않아도 들을 수 있다.
const RUMOR_HINTS = {
  noshik: '장터 근처에 학식이 깊어 보이는 노학자가 나타났다는 소문이오.',
  jeonju: '마을 사람들이 어느 은둔 선비에게 자꾸 세상에 나오라 권하고 있다던데.',
  songgeon: '주막 앞에서 떠도는 소문을 죽간에 옮겨 적는 사람이 있다고 하오.',
  jeonye: '유비 장군 진영 근처를 서성이는 낯선 학자를 봤다는 소문이오.',
  yeomyu: '성벽 밖에서 오환족 얘기를 하는 병사들 무리를 봤다고 하오.',
  choeyeom: '거리의 풍속을 유심히 살피는 수염 기른 선비를 봤다고 하오.',
  jingun: '주막 근처에서 단정한 차림의 선비를 봤다는 사람이 있소.',
  seoseong: '창을 손질하는 덩치 큰 사내를 봤다는 소문이오.',
};

function rumorCandidates() {
  const map = MAPS[MapView.currentMapId];
  if (!map) return [];
  return map.npcs.filter((n) => n.discoverable && RUMOR_HINTS[n.id] && !GameState.npcStatus[n.id]);
}

// 마을 체류 중(취락지) 상황에 따라 지금 뽑을 수 있는 말풍선 종류 목록.
// 마을 지도 진입시/이동 중/다음달 넘길 때 모두 이 함수로 매번 새로 계산한다.
function availableAmbientKinds() {
  // 장순의 난 진압을 위해 군세로 전환되어 행군 중일 때는(관우군이 유비를 뒤따라
  // 이동력을 소모해가며 급히 쫓아가는 상황) 한가한 백성과의 잡담은 어울리지 않는다.
  const inJangsunMarch = stage === 'pyeongwon_free' && MAPS.pyeongwon.apMovement && !!GameState.army;
  if (inJangsunMarch) return [];
  const kinds = ['beggar', 'thanks', 'festival', 'lore', 'recruit', 'lostitem'];
  if (rumorCandidates().length) kinds.push('rumor');
  if (GameState.flags.helpedVillagerOnce) kinds.push('gratitude');
  return kinds;
}

const AMBIENT_EVENTS = {
  beggar: {
    run: () => {
      Dialogue.show([{ speaker: '가난한 백성', text: '나리, 부디 금 5냥만 도와주십시오...' }], () => {
        const amount = Math.min(5, GameState.resources.gold);
        GameState.resources.gold -= amount;
        if (amount > 0) GameState.flags.helpedVillagerOnce = true;
        toast(amount > 0 ? `가엾은 백성에게 금 ${amount}을(를) 나누어 주었다.` : '가진 금이 없어 도와주지 못했다.');
        updateHUD();
      });
    },
  },
  thanks: {
    run: () => {
      Dialogue.show([{ speaker: '낯익은 백성', text: '나리, 항상 감사합니다. 이것 좀 받으십시오.' }], () => {
        GameState.addResource({ rice: 300 });
        toast('백성에게서 쌀 300을 받았다.');
        updateHUD();
      });
    },
  },
  festival: {
    run: () => {
      Dialogue.show([{ speaker: '마을 사람들', text: '나리! 마침 잘 오셨소, 우리와 함께 축제를 즐겨주시오!' }], () => {
        GameState.addFame(5);
        toast('마을 사람들과 즐거운 시간을 보냈다. (명성 +5)');
        updateHUD();
      });
    },
  },
  lore: {
    run: () => {
      const pool = availableLoreLines();
      const line = pool[Math.floor(Math.random() * pool.length)];
      Dialogue.show([{ speaker: '나이 지긋한 어르신', text: line }]);
    },
  },
  rumor: {
    run: () => {
      const candidates = rumorCandidates();
      if (!candidates.length) { triggerFlavorEvent(); return; } // 안전망 - 통상 availableAmbientKinds에서 이미 걸러짐
      const target = candidates[Math.floor(Math.random() * candidates.length)];
      Dialogue.show([{ speaker: '지나가던 백성', text: RUMOR_HINTS[target.id] }]);
    },
  },
  recruit: {
    run: () => {
      const amount = 10 + Math.floor(Math.random() * 21); // 10~30
      Dialogue.show([{ speaker: '마을 청년', text: '나리, 저도 나리 밑에서 한번 싸워보고 싶습니다!' }], () => {
        GameState.resources.troop += amount;
        toast(`마을 청년들이 병사 ${amount}명을 자청해 보탰다.`);
        updateHUD();
      });
    },
  },
  lostitem: {
    run: () => {
      const rice = 200 + Math.floor(Math.random() * 201); // 200~400
      Dialogue.show([{ speaker: '허둥대는 짐꾼', text: '아이고, 제가 방금 봇짐을 흘렸었나 봅니다... 아, 여기 있었군요! 감사합니다, 나리 덕에 찾았습니다.' }], () => {
        GameState.flags.helpedVillagerOnce = true;
        GameState.addResource({ rice });
        toast(`짐꾼에게서 사례로 쌀 ${rice}을(를) 받았다.`);
        updateHUD();
      });
    },
  },
  gratitude: {
    run: () => {
      Dialogue.show([{ speaker: '낯선 백성', text: '나리가 예전에 도와주셨던 그분이, 늘 고마워하며 안부를 전해달라 하셨습니다.' }], () => {
        GameState.addFame(3);
        toast('훈훈한 소문이 퍼지고 있다. (명성 +3)');
        updateHUD();
      });
    },
  },
};

function runAmbientEvent(kind) {
  const ev = AMBIENT_EVENTS[kind];
  if (ev) ev.run();
}

// 전쟁 지도의 속도순 전투가 진행 중일 때는 이 버튼이 "군세 행동종료"로
// 바뀌어(endWarUnitTurn) 라운드 도중 한 유닛의 차례만 끝내고, 그 라운드가
// 다 돌고 나서야 실제로 이 달의 마무리 처리(monthAdvanceClick)를 부른다 -
// activateWarUnit이 라운드 끝에서 직접 호출한다.
function monthAdvanceClick() {
  if (isScriptedScenePlaying() || (stage === 'chapter3_sopae' && (sopaeCutscene || warUiBusy()))) return;
  if (stage === 'jangryo_sopae_siege' || (stage === 'jangryo_habi_taken' && ['chase','return'].includes(habiPhase()))) return;
  if (['changan', 'hanae', 'bogyang', 'jangryo_habi', 'jangryo_sopae', 'jangryo_habi_taken'].includes(stage) && (Dialogue.isActive() || !document.getElementById('choice-box').classList.contains('hidden'))) return;
  const triggerBogyangRescue = stage === 'bogyang' && GameState.flags.bogyangPhase === 'supplies' && GameState.resources.rice >= BOGYANG_FOOD_TRIGGER;
  GameState.nextMonth();
  refreshMerchantWeapons();
  GameState.merchantBought = { rice: 0, bow: 0, horse: 0 }; // 상인의 월간 판매 한도 초기화
  // 체력은 병사와 달리 매달 휴식하면서 회복된다 (병사수/군량처럼 전쟁 중 손실이 누적되지는 않음).
  // 같은 달 안에서 연달아 전투를 치를 때만 체력이 그대로 이어진다 - 휴식(다음달)을 거치면 항상 완전 회복.
  const inCampaign = stage === 'warmap' || isSopaeSiege();
  if (stage === 'bogyang') { GameState.flags.bogyangYeopoHp = null; GameState.flags.bogyangDuelHp = {}; }
  const inBogyangBattle = stage === 'bogyang' && isBogyangBattle();
  const inChanganBattle = stage === 'changan' && !!GameState.army;
  // 장순의 난: 군세로 전환된 뒤에는 어양이라도 warmap처럼 매달 행동력을 재보급받는다.
  const inJangsunMarch = stage === 'pyeongwon_free' && MAPS.pyeongwon.apMovement && !!GameState.army;
  GameState.heroHp = null;
  if (inCampaign || inJangsunMarch || inChanganBattle || inBogyangBattle) {
    // 십면매복/이사결류 같은 행동력 디버프가 걸려 있으면(apMult) 이번 달
    // 재보급량 자체가 그만큼 줄어든다 - 적 AI의 이동 예산(mapview.js
    // computeAiPath)과 완전히 동일한 배율 방식이다.
    const apScale = GameState.army ? StatusEffects.apMult(GameState.army.commanderId) : 1;
    GameState.ap = Math.max(0, Math.floor(effectiveApMax() * apScale));
  }
  if ((inCampaign || inChanganBattle) && GameState.army) {
    GameState.army.rice = Math.max(0, GameState.army.rice - monthlyRiceUpkeep(GameState.army.troop));
    if (GameState.army.rice <= 0) StatusEffects.drainMorale(GameState.mainHero,1); // 군량 고갈시 매턴 사기 하락
  }
  // 적 군세도 아군과 같은 기준(1인당 월 2석)으로 군량을 소모한다 - 로스터
  // 데이터에 미리 값을 넣어두는 대신, 이 전장에서 처음 맞닥뜨리는 순간
  // 자기 병력 기준 10달치를 스스로 챙겨온 것으로 본다.
  const additionalArmies = (isSopaeSiege() || isNangyaBattle()) ? playerArmies().filter(army => army !== GameState.army) : inBogyangBattle ? playerArmies() : [];
  for (const army of additionalArmies) {
    army.rice = Math.max(0, army.rice - monthlyRiceUpkeep(army.troop));
    if (army.rice <= 0) StatusEffects.drainMorale(army.commanderId, 1);
  }
  if (inCampaign || inChanganBattle || inBogyangBattle) enemiesInScene().forEach((eid) => {
    const rd = ROSTER[eid];
    ensureEnemyRice(rd);
    rd.rice = Math.max(0, rd.rice - monthlyRiceUpkeep(rd.troop));
    if (inChanganBattle) (GameState.flags.changanEnemyRice ??= {})[eid] = rd.rice;
    if (rd.rice <= 0) StatusEffects.drainMorale(eid, 1); // 아군과 동일하게 고갈시 매턴 사기 하락
  });
  // 책략 상태이상(혼란/공포/도발)의 "턴"은 이 1달 휴식 하나를 가리킨다 -
  // 공포의 사기 드레인도 여기서 함께 처리된다. 화염 타일은 지금 지도가
  // 전쟁맵일 때만(그 타일 위 군세가 실제로 존재할 때만) 의미가 있다.
  StatusEffects.tickAllArmyStatus();
  if (inCampaign || inBogyangBattle) {
    StatusEffects.tickFireTiles(MapView.currentMapId, fireTileOccupantsAt, applyFireTileDamage);
    MapView.render();
  }
  const income = scholarGoldIncome();
  if (income > 0) GameState.addResource({ gold: income });
  const riceIncome = territoryRiceIncome();
  if (riceIncome > 0) GameState.addResource({ rice: riceIncome });
  updateHUD();
  if (stage !== 'chapter3_sopae' && checkDeadlines()) return;

  // 관우군이 첫 휴식을 취하는 순간, 먼저 앞서갔던 유비군이 장순과 격돌해 패퇴한다 (1회성 서사).
  if (inJangsunMarch && !GameState.flags.yubiArmyDefeated) {
    GameState.flags.yubiArmyDefeated = true;
    Dialogue.show(STORY.jangsun_yubi_defeat, () => {
      toast(`${GameState.dateLabel()}이(가) 되었다. 행동력이 재보급되었다.`);
    });
    return;
  }

  const incomeParts = [];
  if (income > 0) incomeParts.push(`금 ${income}(책사)`);
  if (riceIncome > 0) incomeParts.push(`군량 ${riceIncome}(영지)`);
  const incomeMsg = incomeParts.length ? ` (${incomeParts.join(', ')} 획득)` : '';
  const hpMsg = inCampaign || inJangsunMarch ? '체력과 행동력이 재보급되었다.' : '휴식을 취해 체력과 행동력이 모두 회복되었다.';
  const inTown = (stage === 'takhyeon_free' || stage === 'pyeongwon_free') && !inJangsunMarch;
  // 서주 자유탐방도 마을 체류와 같은 결이지만, 챕터1과 지도를 공유하는 탓에
  // checkScheduledSpawns()/RANDOM_EVENT_BANDITS를 그대로 재사용하면 챕터1
  // 인물들까지 되살아날 위험이 있어 spawned 계산에서는 제외하고, 돌발 이벤트만
  // 별도의 경량 버전(maybeSeojuRandomEvent)으로 처리한다.
  const inSeojuTown = stage === 'seoju_free';
  const spawned = inTown || stage === 'hanae' ? MapView.checkScheduledSpawns() : [];
  const spawnMsg = spawned.length ? ' 마을에 낯선 인물이 나타났다는 소문이 돈다. 돌아다니다 보면 마주칠지도 모른다.' : '';
  // 마을 체류 중에는 매달 뜨는 정형화된 안내문구를 없애고, 대신 지나가던 백성에게
  // 가끔 말풍선이 걸려 돌아다니다 우연히 마주치는 편이 더 재미있다.
  const finishTurn = () => {
    if (inTown || inSeojuTown) {
      const extra = `${incomeMsg}${spawnMsg}`.trim();
      if (extra) toast(`${GameState.dateLabel()}이(가) 되었다. ${extra}`);
      return;
    }
    toast(`${GameState.dateLabel()}이(가) 되었다. ${hpMsg}${incomeMsg}${spawnMsg}`);
  };
  if (inCampaign) {
    // 이번 라운드가 끝났으니(전원이 한 번씩 움직였으니) 다음 라운드를 속도
    // 순서대로 새로 시작한다 - "적 전원 동시 이동"하던 예전 방식은 이제
    // 전쟁 지도 어디에도 쓰지 않는다. 각 유닛의 "~의 차례다" 토스트가
    // 턴 진행 피드백을 대신하므로, 예전의 "이 달이 되었다" 안내는 여기서는 생략한다.
    if (isSopaeSiege()) finishSopaeRound();
    else if (isNangyaBattle()) checkNangyaBattle(startWarRound);
    else if (isSopaePass()) checkSopaePass(startWarRound);
    else startWarRound();
  } else if (stage === 'changan') {
    finishTurn();
    if (GameState.army) marchChanganPursuer();
    else if (!GameState.flags.changanAlarm) MapView.rollAmbientEvent(availableAmbientKinds());
  } else if (stage === 'bogyang') {
    const phase = GameState.flags.bogyangPhase;
    if (triggerBogyangRescue) { announceBogyangRescue(); return; }
    if (phase === 'ready') bogyangApproach();
    else if (inBogyangBattle) {
      upkeepBogyangAllies();
      finishBogyangBattle();
      if (isBogyangBattle()) startWarRound();
    }
    else MapView.rollAmbientEvent(availableAmbientKinds());
    finishTurn();
  } else if (['hanae','jangryo_sopae','jangryo_habi_taken'].includes(stage)) {
    MapView.rollAmbientEvent(availableAmbientKinds());
    finishTurn();
    if (stage === 'jangryo_habi_taken') remindHabiSopaeCouncil();
  } else if (inTown) {
    MapView.rollAmbientEvent(availableAmbientKinds());
    if (!maybeRandomEvent()) finishTurn();
    // maybeRandomEvent가 발생했다면 그 자체의 대사/토스트가 턴 진행 피드백을 대신한다.
  } else if (inSeojuTown) {
    MapView.rollAmbientEvent(availableAmbientKinds());
    if (!maybeSeojuRandomEvent()) finishTurn();
  } else {
    finishTurn();
  }
}

document.getElementById('btn-nextmonth').onclick = () => {
  if (warRoundActive) {
    if (!warUiBusy() && !document.getElementById('btn-nextmonth').classList.contains('hidden')) endWarUnitTurn();
    return;
  }
  monthAdvanceClick();
};

function chapterCarry() {
  return {
    gold: GameState.resources.gold,
    rice: GameState.resources.rice,
    fame: GameState.fame,
    heroGrowth: GameState.heroGrowth,
    ownedWeapons: [...GameState.ownedWeapons],
    recruited: [...GameState.recruited],
  };
}

function continueToChapter2() {
  enterChapter2(GameState.mainHero, chapterCarry());
}

function continueToChapter3() {
  const carry = chapterCarry();
  carry.recruited = [...new Set(carry.recruited)].filter(id => GameState.npcStatus[id] !== 'dead');
  carry.trainingEv = GameState.trainingEv;
  carry.combatStatUps = GameState.combatStatUps;
  carry.skillThreshold = GameState.skillThreshold;
  enterChapter3(carry);
}
document.getElementById('btn-ending-map').onclick = openWorldMapBox;
document.getElementById('btn-ending-chapters').onclick = () => showScreen('screen-chapter');

// 조이스틱은 기존 한 칸 이동을 반복해 이동 비용과 전투 규칙을 그대로 적용한다.
const movementStick = document.getElementById('tp-stick');
const movementOverlays = [...document.querySelectorAll('[id$="-box"], #battle-screen, #timing-minigame')];
let stickPointer = null;

function fieldControlsBlocked() {
  return !document.getElementById('screen-explore').classList.contains('active')
    || isScriptedScenePlaying() || Dialogue.isActive()
    || movementOverlays.some((overlay) => !overlay.classList.contains('hidden'));
}

function stopJoystick() {
  const pointer = stickPointer;
  stickPointer = null;
  MapView.setStickDirection(null);
  movementStick.style.removeProperty('--stick-x');
  movementStick.style.removeProperty('--stick-y');
  if (pointer !== null && movementStick.hasPointerCapture(pointer)) {
    movementStick.releasePointerCapture(pointer);
  }
}

function aimJoystick(event) {
  if (event.pointerId !== stickPointer) return;
  const rect = movementStick.getBoundingClientRect();
  const dx = event.clientX - (rect.left + rect.width / 2);
  const dy = event.clientY - (rect.top + rect.height / 2);
  const rotated = MapView.isRotatedPresentation();
  const x = rotated ? dy : dx;
  const y = rotated ? -dx : dy;
  const distance = Math.hypot(x, y);
  const activationRadius = rect.width * .44;
  const maxOffset = rect.width * .26;
  const scale = maxOffset / Math.max(distance, activationRadius);
  movementStick.style.setProperty('--stick-x', `${x * scale}px`);
  movementStick.style.setProperty('--stick-y', `${y * scale}px`);

  // 대각선 입력은 그리드에서 가장 크게 기운 축으로 해석한다.
  const direction = distance < activationRadius ? null
    : Math.abs(x) >= Math.abs(y) ? [Math.sign(x), 0] : [0, Math.sign(y)];
  MapView.setStickDirection(direction);
}

movementStick.addEventListener('pointerdown', (event) => {
  if (stickPointer !== null || event.button !== 0 || fieldControlsBlocked()) return;
  stickPointer = event.pointerId;
  movementStick.setPointerCapture(event.pointerId);
  aimJoystick(event);
});
movementStick.addEventListener('pointermove', aimJoystick);
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  movementStick.addEventListener(type, (event) => {
    if (event.pointerId === stickPointer) stopJoystick();
  });
}
window.addEventListener('blur', stopJoystick);
window.addEventListener('resize', stopJoystick);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopJoystick();
});
document.getElementById('tp-action').onclick = () => {
  stopJoystick();
  if (!fieldControlsBlocked()) MapView.interactFacing();
};
