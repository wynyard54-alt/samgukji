const HABI_RETURNING_OFFICERS = ['songheon', 'wisok'];
const HABI_LOCAL_OFFICERS = ['jingyu', 'jindeung'];
const HABI_EDICT = {x:28,y:6};
const HABI_ENVOY = [['jindeung',19,14],['habi_hanyun',20,13],['habi_muster_guard',20,12]];
const HABI_AFTER_SOPAE = ['sopae_complete','habi_envoy','habi_envoy_departed','habi_after_envoy_free'];
const HABI_CART = 'habi_wedding_cart';
const HABI_CART_PATH = [
  ...Array.from({length:6}, (_,i) => ({x:20,y:18+i})),
  ...Array.from({length:16}, (_,i) => ({x:21+i,y:23})),
];
let habiSceneBusy = false;

function habiPhase() { return GameState.flags.jangryoHabiPhase || 'welcome'; }

function offerReturningHabiOfficer(id, context, guaranteedRecruit = true) {
  if (GameState.recruited.includes(id)) { interactRecruitedGeneral(id); return; }
  if (heroCurrentHp() <= 0) { toast('휴식으로 체력을 회복한 뒤 다시 도전하자.'); return; }
  challengeWarrior(id, context, {guaranteedRecruit});
}

function placeReturningHabiOfficer(id, x, y) {
  if (!GameState.recruited.includes(id)) MapView.addNpc(id, {
    x,y,fixed:true,personOnly:true,discoverable:true,discoveryRange:1,
    discoveryText:`${ROSTER[id].name}이(가) 장료를 알아보고 걸음을 멈춘다.`,
  });
}

function habiRecruitCount() {
  const prior = GameState.flags.jangryoHabiPriorRecruits || [];
  return [...HABI_RETURNING_OFFICERS,...HABI_LOCAL_OFFICERS]
    .filter(id => GameState.recruited.includes(id) && !prior.includes(id)).length;
}

function habiReady() {
  return (GameState.flags.jangryoHabiMuster || 0) >= 3000 &&
    (GameState.flags.jangryoHabiBows || 0) >= 3000 && habiRecruitCount() >= 2;
}

function habiObjectives() {
  switch (habiPhase()) {
    case 'muster': return [
      '하비성의 군세를 정비하라',
      `신규 모병 · ${(GameState.flags.jangryoHabiMuster || 0).toLocaleString()} / 3,000명`,
      `군비 확보 · 활 ${(GameState.flags.jangryoHabiBows || 0).toLocaleString()} / 3,000`,
      `재야장수 등용 · ${habiRecruitCount()} / 2`,
      habiReady() ? '여포에게 보고하라' : '저잣거리 상인에게 활을 사고, 진궁 등 책사에게 모병을 부탁하라',
    ];
    case 'wonmun': return ['원술군과 여포군의 대치'];
    case 'marriage': return ['하비 관청 · 원술의 혼인 제안'];
    case 'chase': return ['혼인 행렬을 따라잡아라', `이동 · ${GameState.flags.habiChaseSteps || 0} / 40걸음`];
    case 'return': return ['혼인 행렬을 데리고 남문 안으로 복귀하라'];
    case 'done': return ['혼인 행렬을 하비로 데려왔다','여포를 만나러 관청으로 가라'];
    case 'sopae_muster':
    case 'sopae_ready': return [habiSopaeArmyReady() ? '소패성으로 이동하라' : '출정 군세를 편성하라'];
    case 'sopae_complete': return ['관청 앞에 붙은 조정의 방을 확인하라'];
    case 'habi_envoy': return ['남문에서 허도로 떠나는 진등을 만나라'];
    case 'habi_envoy_departed': return ['관청에서 허도의 소식을 들어라'];
    case 'habi_after_envoy':
    case 'habi_after_envoy_free': return ['유비가 소패로 돌아왔다'];
    default: return ['여포를 찾아가 대화하라'];
  }
}

const HABI_EPISODE = {
  order:bogyangLines(
    ['여포','드디어 우리에게도 제대로 된 근거지가 생겼구나! 이제 더 이상 남의 눈치를 볼 필요가 없겠어!'],
    ['전령','주공! 원술이 사신을 보내왔습니다.'],
    ['사신','유비를 함께 공격해 주신다면 군량 5만 곡과 말 500필, 금은과 비단을 보내드리겠습니다.'],
    ['여포','하하하! 군량과 말까지 얻을 수 있다니! 고순, 군사를 이끌고 유비를 치도록 하라!'],
    ['고순','명을 받들겠습니다!'],
    ['여포','장료는 하비에 남아 군세를 정비하도록 하라. 이제 서주를 지키는 것도 우리의 일이니라.'],
  ),
  report:bogyangLines(
    ['고순','주공! 유비가 광릉으로 달아났으나 원술이 약속한 물자를 내주지 않았습니다.','assets/illust/hoesu_yeopo_betrayal.jpg'],
    ['여포','뭐라?! 감히 나 여포를 속이다니! 당장 원술을 치겠다!','assets/illust/hoesu_yeopo_betrayal.jpg'],
    ['진궁','차라리 유비를 소패에 머물게 하여 원술을 견제하는 것이 어떻겠습니까?','assets/illust/hoesu_yeopo_betrayal.jpg'],
    ['여포','흠… 원술보다는 유비가 상대하기 편하겠지. 가족을 돌려주고 소패로 불러들이도록 하라.','assets/illust/hoesu_yeopo_betrayal.jpg'],
  ),
  provisions:bogyangLines(
    ['한윤','…광릉으로 도망쳤던 유비를 소패로 받으셨다 들었습니다.'],
    ['여포','내가 아직 원술과 할 말이 남아 있는가?'],
    ['한윤','원술 장군께서 약속했던 군량 5만에 15만을 더하여 군량 20만 곡을 보내셨습니다.'],
    ['한윤','이번에 유비를 공격하더라도 원군을 보내지 말아 주십시오.'],
    ['여포','하하하! 원술이 이제야 군량을 보내는군!'],
  ),
  debate:bogyangLines(
    ['진궁','유비 쪽에서도 원군을 지원해 달라는 요청이 왔습니다.','assets/illust/sopae_wonmun_debate.jpg'],
    ['여포','진궁 생각은 어떤가? 원술이 유비를 없앤다면 다음은 우리 차례가 아니겠나?','assets/illust/sopae_wonmun_debate.jpg'],
    ['진궁','둘이 싸우게 두는 것도 방법입니다.','assets/illust/sopae_wonmun_debate.jpg'],
    ['여포','아니다. 어느 한쪽이 너무 커지면 안 돼. 내가 직접 가겠다. 장료도 나를 따라와라.','assets/illust/sopae_wonmun_debate.jpg'],
  ),
  proposal:bogyangLines(
    ['한윤','원술 장군께서 주공의 아드님과 여포 장군의 따님을 혼인시키고자 하십니다.'],
    ['여포','원술과 사돈을 맺는다라…'],
    ['여포','나쁘지 않은 제안이군!'],
    ['진궁','다른 군웅들이 방해하기 전에 서둘러 따님을 수춘으로 보내시지요.'],
    ['여포','좋소! 송헌과 위속에게 호위를 맡기겠소.'],
    ['송헌·위속','명 받들겠습니다.'],
  ),
  warning:bogyangLines(
    ['여포','진규 선생 아니시오, 무슨 일로 찾아오셨소?'],
    ['진규','장군께서 죽을 때가 되었다기에 문상하러 왔습니다.'],
    ['여포','아니, 그게 무슨 말이오?!'],
    ['진규','원술은 따님을 인질로 삼고 유비를 없애려는 것입니다. 소패를 잃으면 서주도 위태로워집니다!'],
    ['진궁','원술과 동맹을 맺는다면 조조도 함부로 서주를 넘보지 못할 것입니다!'],
    ['진규','원술이 황제를 칭하면 장군 역시 역적으로 몰릴 텐데, 천하의 군웅들이 가만히 있겠습니까?'],
    ['여포','이런! 진궁이 나를 그르쳤구나! 장료! 어서 내 딸을 데려오너라!'],
  ),
  chase:bogyangLines(
    ['장료','여포 장군님의 따님이 타신 마차는 어디로 갔느냐?'],
    ['병사','행렬이 남문으로 향하는 것을 보았습니다.'],
  ),
  stop:bogyangLines(
    ['송헌','장료 장군? 어찌 여기까지 오셨소?'],
    ['장료','주공의 명이오! 혼인이 취소되었으니 모두 하비로 돌아가시오!'],
    ['한윤','아니! 이미 맺은 약속을 어찌 이리 쉽게 저버린단 말이오!'],
    ['장료','불만이 있다면 주공께 직접 말씀하시오! 마차를 돌려라!'],
  ),
  success:bogyangLines(
    ['장료','주공, 따님과 원술의 사신을 데려왔습니다.'],
    ['여포','잘했다! 한윤은 당분간 가두어 두도록 하라.'],
    ['진규','장군, 한윤을 허도로 보내 원술의 역모를 조정에 알리시는 것이 좋겠습니다.'],
  ),
};

const habiWalk = (id,path,stepMs = 140,follow = false) =>
  new Promise(resolve => MapView.walkNpcPath(id,path,stepMs,resolve,follow));
const habiSpeaker = {
  '여포':'yeopo','장료':'jangryo','진궁':'jingung','고순':'gosun',
  '위속':'wisok','진규':'jingyu','한윤':'habi_hanyun','병사':'habi_muster_guard','송헌':'songheon',
  '전령':'habi_muster_guard','사신':'habi_hanyun','송헌·위속':'songheon',
};
const habiFocused = lines => new Promise(resolve => showFocusedMapDialogue(
  lines.map(line => ({...line,focus:habiSpeaker[line.speaker]})),resolve));

function placeHabiChenFamily() {
  MapView.addNpc('jingyu',{
    x:13,y:14,fixed:true,personOnly:true,discoverable:true,discoveryRange:1,appearWithin:4,
    discoveryText:'담장 안 저택 앞에서 서주의 명사 진규를 만났다.',
  });
  MapView.addNpc('jindeung',{
    x:24,y:10,fixed:true,personOnly:true,discoverable:true,discoveryRange:1,appearWithin:4,
    sprite:{key:'npc_scholar',fw:96,fh:96,sx:.67,sy:.70},
    discoveryText:'저잣거리에서 상인들과 이야기를 나누던 젊은 선비가 진규의 아들 진등이라고 밝혔다.',
  });
}

function placeHabiMusterNpcs() {
  addHabiStoryPerson('sangin',25,10);
  addHabiStoryPerson('habi_resident',23,8);
  placeHabiChenFamily();
  placeReturningHabiOfficer('songheon',26,7);
  placeReturningHabiOfficer('wisok',28,7);
}

function interactHabiEpisode(id, context) {
  if (habiSceneBusy || warUiBusy()) return;
  const phase = habiPhase();
  if (id === 'sangin') { openMerchantShop(id); return; }
  if (phase === 'habi_envoy' && id === 'jindeung') {
    sendHabiEnvoy();
    return;
  }
  if (['eomjun','wangsang'].includes(id)) {
    if (GameState.recruited.includes(id)) interactRecruitedGeneral(id);
    else visitScholar(id,context);
    return;
  }
  if (id === 'habi_resident' && HABI_AFTER_SOPAE.includes(phase)) {
    Dialogue.show(bogyangLines(['주민','서쪽 수문엔 물길을 살피는 선비가 있고, 남서쪽 담장집 부근엔 낭야에서 온 젊은이가 있더군요.']));
    return;
  }
  if (phase === 'chase') {
    if (id === HABI_CART || id === 'songheon' || id === 'wisok' || id === 'habi_hanyun') {
      checkHabiCartContact();
    }
    return;
  }
  if (id === 'yeopo') {
    if (phase === 'welcome') startHabiMuster();
    else if (phase === 'muster') {
      if (habiReady()) runHabiMarriageStory();
      else toast('병사 3,000명, 활 3,000개와 새 장수 2명을 확보하시오.');
    } else if (phase === 'return') checkHabiReturn();
    else offerYeopoTraining();
    return;
  }
  if (HABI_RETURNING_OFFICERS.includes(id) && (phase === 'muster' || GameState.recruited.includes(id))) {
    offerReturningHabiOfficer(id,context);
    return;
  }
  if (id === 'habi_resident') {
    Dialogue.show(bogyangLines(['주민','진규 선생은 서주에서 명망 높은 유지이십니다. 저택은 남문 안쪽에서 왼편으로 가시면 보이는 담장집입니다.']));
    return;
  }
  if (HABI_LOCAL_OFFICERS.includes(id)) {
    if (GameState.recruited.includes(id)) { interactRecruitedGeneral(id); return; }
    const text = id === 'jingyu'
      ? '유비 장군에게 받은 은혜는 잊지 않았소. 허나 지금 하비의 백성을 지키려면 이곳을 다스리는 분과 힘을 합쳐야겠지요.'
      : '아버님과 뜻을 같이하겠습니다. 서주의 백성이 평안할 수 있도록 힘을 보태겠습니다.';
    const lines = [{speaker:ROSTER[id].name,text}];
    if (context?.firstDiscovery) lines.unshift({speaker:'내레이션',text:context.discoveryText});
    Dialogue.show(lines, () => {
      GameState.recruit(id,0);
      toast(`${ROSTER[id].name}이(가) 등용되었습니다!`);
      updateHUD();
      if (id === 'jingyu') Dialogue.show(bogyangLines(
        ['진규','내 아들 진등은 저잣거리에 나갔소. 그 아이도 만나보시오.'],
      ));
    });
    return;
  }
  return false;
}

async function startHabiMuster() {
  habiSceneBusy = true;
  MapView.lockMovement(true);
  addHabiStoryPerson('gosun',24,7);
  addHabiStoryPerson('habi_hanyun',28,7);
  addHabiStoryPerson('habi_muster_guard',27,8);
  await habiFocused(HABI_EPISODE.order);
  MapView.lockMovement(true);
  MapView.removeNpc('habi_muster_guard');
  MapView.removeNpc('habi_hanyun');
  await habiWalk('gosun',[
    ...[23,22,21,20].map(x => ({x,y:7})),
    ...Array.from({length:12},(_,i) => ({x:20,y:8+i})),
  ],130,true);
  MapView.removeNpc('gosun');
  if (GameState.year < 196) { GameState.year = 196; GameState.month = 1; }
  Object.assign(GameState.flags,{
    jangryoHabiPhase:'muster',jangryoHabiMuster:0,jangryoHabiBows:0,
    jangryoHabiPriorRecruits:[...GameState.recruited],
  });
  placeHabiMusterNpcs();
  endHabiScene();
}

function endHabiScene() {
  MapView.clearCameraFocus();
  habiSceneBusy = false;
  MapView.lockMovement(false);
  updateHUD();
}

async function playHabiWonmun() {
  MapView.load('sopae',{npcFilter:() => false});
  MapView.setPlayerPos(22,27,'up');
  MapView.lockMovement(true);
  updateHUD();
  function place(army,y) {
    MapView.addNpc(army.id,{
      x:army.x,y,fixed:true,personOnly:true,label:`${ROSTER[army.id].name}군 · 병${army.troop}`,
    });
  }
  for (const army of SOPAE_WONSUL_ARMIES) place(army,army.startY);
  await bogyangPan(19,23);
  await Promise.all(SOPAE_WONSUL_ARMIES.map(a => habiWalk(a.id,
    [1,2,3].map(i => ({x:a.x,y:a.startY-i})),260)));
  const yeopo = SOPAE_YEOPO_ARMIES.find(a => a.id === 'yeopo');
  place(yeopo,27);
  await Promise.all([
    habiWalk('yeopo',[{x:yeopo.x,y:26},{x:yeopo.x,y:25}],200),
    new Promise(resolve => MapView.walkPlayerPath([{x:22,y:26},{x:22,y:25}],200,resolve)),
  ]);
  await bogyangPan(19,22);
  await bogyangTalk(STORY.sopae_giryeong_jangbi_standoff);
  await bogyangTalk(STORY.sopae_wonmunsageuk);
  await Promise.all([...SOPAE_WONSUL_ARMIES, yeopo].map(a => {
    const y = a.startY == null ? a.y : a.startY-3;
    return habiWalk(a.id,[1,2,3].map(i => ({x:a.x,y:y+i})),200);
  }).concat(new Promise(resolve => MapView.walkPlayerPath(
    [{x:22,y:26},{x:22,y:27},{x:22,y:28}],200,resolve))));
}

async function runHabiMarriageStory() {
  habiSceneBusy = true;
  MapView.lockMovement(true);
  MapView.setPlayerPos(27,6,'up');
  addHabiStoryPerson('gosun',20,17);
  await habiWalk('gosun',[...Array.from({length:11},(_,i) => ({x:20,y:16-i})),
    ...[21,22,23,24].map(x => ({x,y:6}))],100,true);
  await bogyangTalk(HABI_EPISODE.report);
  await bogyangTalk(STORY.hoesu_yeopo_betrayal.filter(line => line.scene.endsWith('yubi_family_reunite.jpg')));
  GameState.flags.habiYubiInSopae = true;
  MapView.removeNpc('gosun');
  MapView.removeNpc('habi_hanyun');
  addHabiStoryPerson('habi_hanyun',20,8);
  await habiWalk('habi_hanyun',[21,22,23,24,25,26].map(x=>({x,y:8})),120,true);
  await habiFocused(HABI_EPISODE.provisions);
  MapView.lockMovement(true);
  await habiWalk('habi_hanyun',[25,24,23,22,21,20].map(x=>({x,y:8})),110,true);
  MapView.removeNpc('habi_hanyun');
  if (!GameState.flags.habiProvisionsReceived) {
    GameState.flags.habiProvisionsReceived = true;
    GameState.addResource({rice:200000});
    centerAlert('군량 +200,000');
    updateHUD();
  }
  await bogyangTalk(HABI_EPISODE.debate);
  GameState.flags.jangryoHabiPhase = 'wonmun';
  await playHabiWonmun();

  GameState.flags.jangryoHabiPhase = 'marriage';
  MapView.load('habi',{npcFilter:() => false});
  MapView.setPlayerPos(16,9,'up');
  MapView.lockMovement(true);
  addHabiStoryPerson('yeopo',15,7);
  addHabiStoryPerson('jingung',14,9);
  addHabiStoryPerson('songheon',14,11);
  addHabiStoryPerson('wisok',16,11);
  addHabiStoryPerson('habi_hanyun',15,16);
  updateHUD();
  await habiWalk('habi_hanyun',[15,14,13,12].map(y => ({x:15,y})),130,true);
  await habiFocused(HABI_EPISODE.proposal);
  MapView.lockMovement(true);
  await Promise.all(['songheon','wisok'].map((id,i) => habiWalk(id,
    [12,13,14,15,16,17].map(y => ({x:14+i*2,y})),120).then(() => MapView.removeNpc(id))));
  MapView.removeNpc('habi_hanyun');
  addHabiStoryPerson('jingyu',15,16);
  await habiWalk('jingyu',[15,14,13,12,11].map(y => ({x:15,y})),90,true);
  await habiFocused(HABI_EPISODE.warning);
  await startHabiChase();
}

function habiFormation(center, previous, returning = false) {
  const dx = Math.sign(center.x - previous.x);
  const dy = Math.sign(center.y - previous.y);
  const direction = dx ? (dx>0?'right':'left') : (returning?'up':'down');
  const fx = dx || 0, fy = dy || (dx ? 0 : returning ? -1 : 1);
  const ahead = n => ({x:center.x+fx*n,y:center.y+fy*n});
  const wing = (n,side) => ({x:center.x+fx*n-fy*side,y:center.y+fy*n+fx*side});
  return {
    [HABI_CART]:{...center,direction},
    songheon:wing(1,-1),wisok:wing(1,1),
    habi_hanyun:ahead(-2),habi_cart_attendant:wing(-1,-1),habi_cart_attendant2:wing(-1,1),
  };
}

function placeHabiParty(positions, following) {
  for (const [id,point] of Object.entries(positions)) {
    MapView.addNpc(id,{...point,label:id === HABI_CART ? '혼인 행렬' : '',
      sceneProp:id === HABI_CART ? 'habiWeddingCart' : null,
      passThrough:following || id !== HABI_CART,personOnly:true,fixed:true});
  }
}

function placeHabiChaseParty() {
  const index = GameState.flags.habiCartIndex || 0;
  placeHabiParty(habiFormation(HABI_CART_PATH[index],HABI_CART_PATH[Math.max(0,index-1)]),false);
}

function habiEscortFormation(center, previous) {
  const positions = habiFormation(center,previous,true);
  const {tiles} = MAPS.habi_river_city;
  for (const [id,point] of Object.entries(positions)) {
    if (![0,1].includes(tiles[point.y]?.[point.x])) positions[id] = [0,1].includes(tiles[previous.y]?.[previous.x]) ? previous : center;
  }
  return positions;
}

function restoreHabiEscort() {
  const trail = GameState.flags.habiEscortTrail;
  if (trail) placeHabiParty(habiEscortFormation(trail.cart,trail.previous),true);
}

function stepHabiEscort() {
  const trail = GameState.flags.habiEscortTrail;
  // v308 이전 저장본은 이미 행렬이 성문 안에 도착해 있다.
  if (!trail) return;
  const {x,y} = MapView.playerPos;
  trail.steps.push({x,y});
  if (trail.steps.length <= 2) return;
  trail.previous = trail.cart;
  trail.cart = trail.steps.shift();
  MapView.moveSceneNpcGroup(habiEscortFormation(trail.cart,trail.previous));
}

async function startHabiChase() {
  habiSceneBusy = true;
  Object.assign(GameState.flags,{jangryoHabiPhase:'chase',habiChaseSteps:0,habiCartIndex:0});
  loadJangryoHabiCity();
  MapView.setPlayerPos(27,6,'down');
  MapView.lockMovement(true);
  addHabiStoryPerson('habi_muster_guard',27,7);
  await bogyangTalk(HABI_EPISODE.chase);
  MapView.removeNpc('habi_muster_guard');
  await bogyangPan(20,18);
  await bogyangTalk(bogyangLines(['장료','이런, 서둘러야겠군! 말을 다오!']));
  endHabiScene();
}

async function checkHabiCartContact() {
  if (habiSceneBusy || habiPhase() !== 'chase' || !isBesideHabiCart()) return;
  const cart = MapView.npcPos(HABI_CART);
  habiSceneBusy = true;
  MapView.lockMovement(true);
  await bogyangTalk(HABI_EPISODE.stop);
  const f = GameState.flags;
  const {x,y} = MapView.playerPos;
  f.habiEscortTrail = {cart,previous:{x:2*cart.x-x,y:2*cart.y-y},steps:[{x,y}]};
  f.jangryoHabiPhase = 'return';
  for (const id of Object.keys(habiFormation(cart,cart))) MapView.removeNpc(id);
  restoreHabiEscort();
  MapView.removeNpc('yeopo');
  addHabiStoryPerson('yeopo',21,14);
  addHabiStoryPerson('jingyu',18,14);
  endHabiScene();
  checkHabiReturn();
}

function isBesideHabiCart() {
  const cart = MapView.npcPos(HABI_CART);
  const pos = MapView.playerPos;
  return !!cart && Math.abs(pos.x-cart.x)+Math.abs(pos.y-cart.y) <= 1;
}

async function stepHabiEpisode() {
  renderMinimap();
  if (habiSceneBusy) return;
  if (habiPhase() === 'muster') {
    const pos = MapView.playerPos;
    const met = GameState.flags.habiOfficerApproached ??= {};
    for (const id of HABI_RETURNING_OFFICERS) {
      const officer = MapView.npcPos(id);
      if (!officer || met[id] || GameState.recruited.includes(id)) continue;
      if (Math.abs(pos.x-officer.x)+Math.abs(pos.y-officer.y) > 2) continue;
      if (heroCurrentHp() <= 0 || GameState.ap < DUEL_AP_COST) return;
      met[id] = true;
      offerReturningHabiOfficer(id,{
        discoveryText:`${ROSTER[id].name}이(가) 관청 앞에서 장료를 알아보고 다가온다.`,
      });
      return;
    }
    return;
  }
  if (habiPhase() === 'return') {
    stepHabiEscort();
    checkHabiReturn();
    return;
  }
  updateHabiCouncilEntrance();
  if (habiPhase() !== 'chase') return;
  const f = GameState.flags;
  f.habiChaseSteps++;
  if (isBesideHabiCart()) { checkHabiCartContact(); return; }
  updateHUD();
  if (f.habiChaseSteps % 10 !== 0) return;
  habiSceneBusy = true;
  MapView.lockMovement(true);
  const from = f.habiCartIndex;
  const next = Math.min(from+6,HABI_CART_PATH.length-1);
  const poses = HABI_CART_PATH.slice(from+1,next+1).map((p,i) => habiFormation(p,HABI_CART_PATH[from+i]));
  await bogyangPan(HABI_CART_PATH[from].x,HABI_CART_PATH[from].y);
  await Promise.all(Object.keys(poses[0]).map(id => habiWalk(id,poses.map(p => p[id]),140,id === HABI_CART)));
  f.habiCartIndex = next;
  if (next === HABI_CART_PATH.length-1) {
    showChoice('혼인 행렬이 동쪽 길로 빠져나갔다.', [{label:'다시 쫓는다',cb:startHabiChase}]);
    return;
  }
  endHabiScene();
  if (isBesideHabiCart()) checkHabiCartContact();
}

async function checkHabiReturn() {
  if (habiSceneBusy || habiPhase() !== 'return') return;
  const {x,y} = MapView.playerPos;
  if (y < 13 || y > 15 || x < 19 || x > 20) return;
  const cart = GameState.flags.habiEscortTrail?.cart;
  if (cart && (cart.y > 16 || cart.x < 19 || cart.x > 20)) return;
  habiSceneBusy = true;
  MapView.lockMovement(true);
  await bogyangWait(400);
  await bogyangTalk(HABI_EPISODE.success);
  delete GameState.flags.habiEscortTrail;
  GameState.flags.jangryoHabiPhase = 'done';
  GameState.addFame(20);
  loadJangryoHabiCity();
  MapView.setPlayerPos(x,y,'up');
  centerAlert('혼인 행렬 저지 미션 성공 · 명성 +20');
  endHabiScene();
}

const HABI_SOPAE_COUNCIL = [
  ['yeopo',15,7], ['jingung',14,9], ['gosun',12,9],
  ['jangpae',18,9], ['songheon',14,12], ['wisok',18,12],
];

function habiSopaeArmyReady() {
  return GameState.army?.commanderId === 'jangryo' && GameState.army.troop > 0;
}

function habiSopaeCouncilActive() {
  return stage === 'jangryo_habi_taken' && ['sopae_muster','sopae_ready'].includes(habiPhase());
}

function habiSopaeProgressAction() {
  if (habiPhase() === 'habi_envoy_departed') return ['관청으로',openHabiAfterEnvoyCouncil];
  if (habiPhase() === 'habi_after_envoy') return ['하비성으로',leaveHabiAfterEnvoyCouncil];
  if (!habiSopaeCouncilActive()) return;
  return habiSopaeArmyReady()
    ? ['소패성으로 이동',departHabiSopaeSiege]
    : ['소패 출진',prepareHabiSopaeArmy];
}

function loadHabiSopaeCouncil() {
  MapView.load('habi',{
    npcFilter:() => false,
    onInteract:id => {
      if (habiSceneBusy || warUiBusy()) return;
      if (id === 'yeopo') {
        if (!habiSopaeCouncilActive()) return;
        if (habiSopaeArmyReady()) toast('소패성으로 이동할 준비가 끝났소.');
        else prepareHabiSopaeArmy();
      } else if (id === 'jingung' || GameState.recruited.includes(id)) interactRecruitedGeneral(id);
    },
    onApSpent:updateHUD,onApBlocked,onStep:renderMinimap,
  });
  for (const [id,x,y] of HABI_SOPAE_COUNCIL) addHabiStoryPerson(id,x,y);
  if (habiPhase() === 'habi_after_envoy') addHabiStoryPerson('habi_muster_guard',16,12);
}

function atHabiCouncilEntrance() {
  if (stage !== 'jangryo_habi_taken' || MapView.currentMapId !== 'habi_river_city' ||
      habiPhase() !== 'done' || habiSceneBusy) return false;
  const {x,y} = MapView.playerPos;
  return Math.abs(x-27)+Math.abs(y-6) <= 1;
}

function atHabiEdict() {
  if (stage !== 'jangryo_habi_taken' || MapView.currentMapId !== 'habi_river_city' ||
      habiPhase() !== 'sopae_complete' || !GameState.flags.habiEdictAnnounced || habiSceneBusy) return false;
  const {x,y} = MapView.playerPos;
  return Math.abs(x-HABI_EDICT.x)+Math.abs(y-HABI_EDICT.y) <= 1;
}

function updateHabiCouncilEntrance() {
  const button = document.getElementById('btn-habi-council');
  const edict = atHabiEdict();
  button.hidden = !edict && !atHabiCouncilEntrance();
  button.textContent = edict ? '조정의 방 읽기' : '관청으로';
  button.onclick = edict ? readHabiEdict : startHabiSopaeCouncil;
}

async function startHabiSopaeCouncil() {
  if (!atHabiCouncilEntrance() || warUiBusy()) return;
  habiSceneBusy = true;
  MapView.lockMovement(true);
  loadHabiSopaeCouncil();
  MapView.setPlayerPos(16,17,'up');
  updateHUD();
  await new Promise(resolve => MapView.walkPlayerPath(
    Array.from({length:8},(_,i)=>({x:16,y:16-i})),125,resolve));
  await habiFocused(STORY.habi_sopae_horse_report);
  GameState.flags.jangryoHabiPhase = 'sopae_muster';
  endHabiScene();
}

function remindHabiSopaeCouncil() {
  if (habiPhase() !== 'done') return;
  const flags = GameState.flags;
  flags.habiSopaeCouncilRests = (flags.habiSopaeCouncilRests || 0) + 1;
  if (flags.habiSopaeCouncilRests !== 2) return;
  Dialogue.show([{speaker:'전령',text:'장료 장군, 여포 장군께서 관청에서 찾으십니다.'}]);
}

function prepareHabiSopaeArmy() {
  if (!habiSopaeCouncilActive() || habiSceneBusy || warUiBusy() || habiSopaeArmyReady()) return;
  openArmyBox(departHabiSopaeSiege,{excludeIds:['yeopo','gosun','jangpae','songheon','wisok']});
}

function loadJangryoSopaeSiege() {
  const waitingAtNorth = GameState.flags.jangryoSopaeSiege === 'north';
  MapView.load('sopae',{
    npcFilter:() => false,
    onInteract:id => {
      if (waitingAtNorth && id === 'gwanwoo') startJangryoSopaeNorthDuel();
    },
    onStep:() => {
      renderMinimap();
      if (!waitingAtNorth) return;
      const pos = MapView.playerPos;
      if (Math.abs(pos.x-8)+Math.abs(pos.y-6) <= 1) startJangryoSopaeNorthDuel();
    },
    freeFootMovement:() => true,
  });
  document.getElementById('screen-explore').classList.toggle('sopae-night',waitingAtNorth);
  if (waitingAtNorth) placeSopaeNorthGate(true);
  if (GameState.flags.jangryoSopaeSiege === 'won') placeSopaeSiegeArmies(true);
  MapView.lockMovement(!waitingAtNorth);
}

async function departHabiSopaeSiege() {
  if (!habiSopaeCouncilActive() || habiSceneBusy || warUiBusy() || !habiSopaeArmyReady()) return;
  habiSceneBusy = true;
  GameState.flags.jangryoSopaeSiege = 'approach';
  stage = 'jangryo_sopae_siege';
  loadJangryoSopaeSiege();
  MapView.lockMovement(true);
  MapView.setPlayerPos(21,26,'up');
  updateHUD();
  placeSopaeSiegeArmies(true,true);
  await bogyangPan(19,22);
  await Promise.all(SOPAE_SIEGE_FORMATION.filter(army=>army.id !== 'jangryo').map(army =>
    habiWalk(army.id,Array.from({length:army.startY-army.y},(_,i) => ({x:army.x,y:army.startY-i-1})),200))
    .concat(new Promise(resolve => MapView.walkPlayerPath(
      [{x:21,y:25},{x:21,y:24},{x:21,y:23},{x:21,y:22},{x:21,y:21}],200,resolve))));
  await bogyangTalk(STORY.sopae_siege_standoff);
  await new Promise(resolve => playSopaeExhibition(resolve));
  MapView.setSceneGateClosed('south',true);
  MapView.setSceneGateClosed('north',true);
  const aftermath = STORY.sopae_siege_aftermath;
  const firstCouncilLine = aftermath.findIndex(line => line.speaker === '유비');
  await bogyangTalk(aftermath.slice(0,firstCouncilLine));
  for (const [id,x,y] of [
    ['yubi',19,14],['gwanwoo',18,15],['jangbi',20,15],['songgeon',17,14],['michuk',21,14],
  ]) addHabiStoryPerson(id,x,y);
  await bogyangPan(19,14);
  await bogyangTalk(aftermath.slice(firstCouncilLine));
  GameState.flags.jangryoSopaeSiege = 'north';
  loadJangryoSopaeSiege();
  MapView.setPlayerPos(8,9,'up');
  endHabiScene();
}

async function startJangryoSopaeNorthDuel() {
  if (stage !== 'jangryo_sopae_siege' || GameState.flags.jangryoSopaeSiege !== 'north' ||
      habiSceneBusy || warUiBusy()) return;
  habiSceneBusy = true;
  MapView.lockMovement(true);
  MapView.setPlayerPos(8,7,'up');
  await bogyangTalk(STORY.sopae_north_gate);
  startSopaeGateDuel();
}

async function finishJangryoSopaeSiege() {
  const explore = document.getElementById('screen-explore');
  explore.classList.remove('sopae-night');
  GameState.flags.jangryoSopaeSiege = 'victory';
  loadJangryoSopaeSiege();
  MapView.setPlayerPos(21,21,'up');
  placeSopaeSiegeArmies(true);
  await bogyangPan(19,19);
  await bogyangTalk(STORY.habi_sopae_victory);
  GameState.flags.habiYubiInSopae = false;
  GameState.flags.habiSopaeCaptured = true;
  GameState.flags.jangryoSopaeSiege = 'won';
  GameState.flags.jangryoHabiPhase = 'sopae_complete';
  centerAlert('소패성이 여포군의 영토가 되었습니다.');
  habiSceneBusy = false;
  updateHUD();
}

function placeHabiAfterSopae() {
  if (habiPhase() === 'habi_envoy') {
    for (const [id,x,y] of HABI_ENVOY) addHabiStoryPerson(id,x,y);
  }
  addHabiStoryPerson('habi_resident',23,8);
  for (const [id,x,y,discoveryText] of [
    ['eomjun',8,9,'서쪽 수문에서 물길을 살피던 선비가 자신을 엄준이라고 밝혔다.'],
    ['wangsang',12,14,'남서쪽 담장집 앞에서 낭야 출신의 젊은 왕상을 만났다.'],
  ]) {
    if (['dead','fled','resolved'].includes(GameState.npcStatus[id])) continue;
    MapView.addNpc(id,{x,y,personOnly:true,fixed:true,discoverable:true,appearWithin:4,discoveryRange:1,
      discoveryText,residence:{x,y,label:`${ROSTER[id].name}의 거처`}});
  }
}

async function announceHabiEdict() {
  if (habiPhase() !== 'sopae_complete' || GameState.flags.habiEdictAnnounced) return;
  habiSceneBusy = true;
  MapView.lockMovement(true);
  const hadJangpae = !!MapView.npcPos('jangpae');
  MapView.removeNpc('jangpae');
  addHabiStoryPerson('jangpae',25,8);
  await Promise.all([
    habiWalk('jangpae',[{x:26,y:8},{x:26,y:7}],160),
    bogyangPan(26,7),
  ]);
  await bogyangTalk(bogyangLines(
    ['장패','조정에서 사신이 왔소. 유비가 조조에게 의탁한 뒤로, 조정에서도 두 분 사이를 중재하려는 모양이오.'],
    ['장패','사신이 전한 뜻을 관청 앞에 방으로 붙여 두었소. 돌아보시다 한 번 읽어보시오.'],
  ));
  GameState.flags.habiEdictAnnounced = true;
  await bogyangPan(HABI_EDICT.x,HABI_EDICT.y);
  await bogyangWait(450);
  MapView.removeNpc('jangpae');
  if (hadJangpae) addHabiStoryPerson('jangpae',5,9);
  endHabiScene();
}

async function readHabiEdict() {
  if (!atHabiEdict() || warUiBusy()) return;
  habiSceneBusy = true;
  MapView.lockMovement(true);
  await bogyangTalk(bogyangLines(
    ['조정의 방','조정은 여포 장군에게 평동장군의 관직을 내리고, 여포와 유비에게 화친하여 서로 침범하지 말 것을 명한다.'],
    ['병사','진등 선생이 조정에 올릴 답례 서찰을 챙겨 남문에 계십니다. 한윤도 그 일행과 함께 허도로 간다고 합니다.'],
  ));
  GameState.flags.jangryoHabiPhase = 'habi_envoy';
  const pos = MapView.playerPos;
  loadJangryoHabiCity();
  MapView.setPlayerPos(pos.x,pos.y,pos.dir);
  endHabiScene();
}

async function sendHabiEnvoy() {
  if (habiSceneBusy || habiPhase() !== 'habi_envoy' || warUiBusy()) return;
  habiSceneBusy = true;
  MapView.lockMovement(true);
  await bogyangPan(19,14);
  await bogyangTalk(bogyangLines(
    ['장료','선생, 조정의 방을 읽었소. 유비 장군이 조조에게 갔다더니, 그럼 소패는 이제 어찌 되는 거요?'],
    ['진등','조정에서 주공과 유비 장군이 화친하라 했습니다. 주공도 받아들이셨으니, 고순 장군이 물러나고 유비가 다시 소패에 들어갈 겁니다.'],
    ['장료','그렇군. 소패를 지키는 병사들에겐 내가 직접 알려야겠소.'],
    ['한윤','혼사 이야기를 전하러 온 내가, 이제는 그 혼사가 깨진 까닭을 허도에서 말하게 됐군.'],
    ['진등','허도에서 조정이 물으면, 있었던 일을 그대로 말씀하시오. 자, 출발합시다.'],
  ));
  await Promise.all(HABI_ENVOY.map(([id,x,y]) =>
    habiWalk(id,Array.from({length:19-y},(_,i)=>({x,y:y+i+1})),155,id==='jindeung')));
  for (const [id] of HABI_ENVOY) MapView.removeNpc(id);
  GameState.flags.jangryoHabiPhase = 'habi_envoy_departed';
  endHabiScene();
  centerAlert('임무 완료 · 진등을 배웅했다');
}

async function openHabiAfterEnvoyCouncil() {
  if (habiPhase() !== 'habi_envoy_departed' || habiSceneBusy || warUiBusy()) return;
  habiSceneBusy = true;
  GameState.flags.jangryoHabiPhase = 'habi_after_envoy';
  loadHabiSopaeCouncil();
  MapView.lockMovement(true);
  MapView.setPlayerPos(16,9,'up');
  updateHUD();
  await bogyangTalk(bogyangLines(
    ['내레이션','얼마 뒤, 허도에 간 진등에게서 소식이 닿았다.'],
    ['전령','고순 장군이 소패에서 물러났고, 유비 장군이 다시 들어갔습니다. 허도로 압송된 한윤은 처형되었다고 합니다.'],
    ['여포','알았다. 소패에서 돌아오는 병사들이 성에 들면 쉬게 하라.'],
  ));
  GameState.flags.habiYubiInSopae = true;
  GameState.flags.habiSopaeCaptured = false;
  endHabiScene();
}

function leaveHabiAfterEnvoyCouncil() {
  if (habiPhase() !== 'habi_after_envoy' || habiSceneBusy || warUiBusy()) return;
  GameState.flags.jangryoHabiPhase = 'habi_after_envoy_free';
  loadJangryoHabiCity();
  MapView.setPlayerPos(27,6,'down');
  endHabiScene();
}

function returnFromJangryoSopaeSiege() {
  if (stage !== 'jangryo_sopae_siege' || GameState.flags.jangryoSopaeSiege !== 'won' || habiSceneBusy || warUiBusy()) return;
  dissolveArmy('army');
  stage = 'jangryo_habi_taken';
  loadJangryoHabiCity();
  MapView.setPlayerPos(27,6,'up');
  announceHabiEdict();
}
