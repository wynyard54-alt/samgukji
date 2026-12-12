const SOPAE_ASSAULT = {
  gosun: [6000,'infantry',19,21],
  jangryo: [5000,'archer',2,11],
  huseong: [4000,'cavalry',21,22],
  songheon: [3000,'archer',37,10],
  wisok: [3000,'infantry',2,13],
  seongryeom: [3000,'infantry',37,13],
  sopaeArchers: [3000,'archer',16,22],
  yeopo: [8000,'cavalry',20,25],
  sopaeReserve: [8000,'cavalry',20,25],
};
ROSTER.sopaeArchers = {
  id:'sopaeArchers', name:'궁병대', kind:'enemy', affiliation:'여포군',
  stats:{atk:65,def:56,spd:62,int:45,cha:45,lead:62},
};
ROSTER.sopaeReserve = {
  id:'sopaeReserve',name:'여포군 후속대',kind:'enemy',affiliation:'여포군',
  stats:{...ROSTER.yeopo.stats},
};
ROSTER.sopaeScout = {id:'sopaeScout',name:'정찰병',kind:'flavor',stats:{}};
let sopaeCutscene = false;
const sopaeRosterBeforeBattle = new Map();
const sopaeScene = () => GameState.flags.sopaeChapter3 ??= {phase:'council',round:0,support:{}};
const isSopaeSiege = () => stage === 'chapter3_sopae' &&
  GameState.flags.sopaeChapter3?.phase === 'battle' && MapView.currentMapId === 'sopae_chapter3_battle';
const SOPAE_WEST_WALL_TARGET = {x:8,y:11};
const sopaeStoryArmy = id => isSopaeSiege() && (id === 'yubi' || id === 'jangbi');
const sopaeLines = (lines, art) => lines.map(([speaker,text]) => ({
  speaker,text,...(art ? {scene:`assets/illust/sopae-ch3-${art}.webp`} : {}),
}));

function sopaeObjective() {
  const scene = sopaeScene();
  return {
    council:'유비 형님을 만나시오',
    muster:scene.briefed ? '소패성 방어 준비 · 군세를 편성하고 유비에게 보고' : '소패성 방어 준비 · 손건과 대화',
    wall:'성벽 아래의 장료 · 서쪽 성벽으로 이동',
    report:'구원군의 패배 · 소패성 방어전',
    battle:scene.round < 3 ? `소패성 방어전 · ${scene.round}/3라운드 · 관우군과 유비군 생존`
      : `여포의 총공격 · ${scene.round-3}/2라운드 · 관우군과 유비군 생존`,
    complete:'SCENE 1 완료 · 다음 장면 황제가 있는 도시, 허도',
  }[scene.phase];
}

function sopaeTalk(lines, done, art) {
  sopaeCutscene = true;
  MapView.lockMovement(true);
  Dialogue.show(sopaeLines(lines,art), () => {
    sopaeCutscene = false;
    MapView.lockMovement(false);
    done?.();
    updateHUD();
  });
}

async function sopaeSceneTransition(changeScene) {
  sopaeCutscene = true;
  MapView.lockMovement(true);
  await sopaeRecoveryFade(changeScene);
}

function sopaeOpening(deceased = []) {
  sopaeTalk([
    ['내레이션','원술의 침공을 막아낸 유비와 여포. 서주는 잠시 평온을 되찾았다.'],
    ['내레이션','그러나 조조와 유비가 주고받은 밀서가 진궁에게 발각되면서 다시 전운이 감돌기 시작했다.'],
    ['내레이션','CHAPTER 3 · 관도대전 / SCENE 1 · 소패에 감도는 전운 / 198년, 소패'],
    ...(deceased.length ? [['내레이션',`그 사이 ${deceased.join(', ')}의 부고가 전해졌다.`]] : []),
  ], () => {
    sopaeCutscene = true;
    MapView.lockMovement(true);
    MapView.addNpc('sopaeScout',{x:20,y:19,fixed:true});
    MapView.walkNpcPath('sopaeScout',Array.from({length:9},(_,i)=>({x:20,y:18-i})),115,async ()=>{
      await bogyangPan(MapView.playerPos.x,MapView.playerPos.y);
      sopaeScene().scoutArrived = true;
      MapView.clearCameraFocus();
      sopaeCutscene = false;
      MapView.lockMovement(false);
    },true);
  });
}

function sopaeCouncil() {
  sopaeTalk([
    ['정찰병','주공! 고순과 장료가 대군을 이끌고 소패로 향하고 있습니다!'],
    ['유비','결국 봉선이 군사를 일으켰구나.'],
    ['장비','형님, 우선 성 밖의 백성들을 성 안으로 들여보내겠습니다.'],
    ['유비','그래, 익덕. 백성들의 안전을 먼저 살펴다오.'],
    ['손건','주공, 우리 병력만으로 여포군을 오래 막기는 어렵습니다. 조공에게 구원을 청해야 합니다.'],
    ['유비','헌화, 그대가 허도로 가주겠소?'],
    ['간옹','맡겨주십시오. 서둘러 원군을 요청하겠습니다.'],
    ['유비','운장, 원군이 도착할 때까지 성을 지킬 준비를 해다오.'],
    ['관우','예, 형님. 군사들을 정비하겠습니다.'],
  ], async () => {
    sopaeCutscene = true;
    MapView.lockMovement(true);
    MapView.removeNpc('sopaeScout');
    await sopaeScriptWalk('ganong',[[15,10],[9,10],[9,5],[9,2]],true);
    MapView.removeNpc('ganong');
    await sopaeScriptWalk('jangbi',[[18,11],[18,16]],true);
    await bogyangPan(19,18);
    await bogyangWait(500);
    await MapView.shelterResidentsThroughSouthGate();
    await bogyangWait(600);
    await bogyangPan(MapView.playerPos.x,MapView.playerPos.y);
    sopaeScene().phase = 'muster';
    MapView.clearCameraFocus();
    sopaeCutscene = false;
    MapView.lockMovement(false);
    updateHUD();
  });
}

function sopaeMuster() {
  const scene = sopaeScene();
  const used = playerArmies().flatMap(army => [army.commanderId,army.deputy,...army.generals]);
  const excluded = ['yubi','jangbi','ganong',...used];
  const options = [];
  if (!GameState.army) {
    options.push({label:'관우군 편성',cb:()=>openArmyBox(sopaeMuster,{excludeIds:excluded,
      initialTroops:4000})});
  } else {
    options.push({label:'다른군세 편성',cb:()=>openArmyCommanderPicker(sopaeMuster,{
      slots:scene.support,excludeIds:excluded,initialTroops:3000,onBack:sopaeMuster,
    })});
    for (const army of playerArmies()) {
      options.push({label:`${ROSTER[army.commanderId].name}군 해산`,cb:()=>{
        if (army === GameState.army) dissolveArmy('army');
        else dissolveArmy(army.commanderId,scene.support);
        updateHUD();
        sopaeMuster();
      }});
    }
  }
  options.push({label:'닫기'});
  showChoice('소패 방어군 편성 · 지원군 수는 자유롭게 정할 수 있습니다.',options);
}

function interactSopaeChapter3(id, context) {
  if (sopaeCutscene) return true;
  const scene = sopaeScene();
  if (scene.phase === 'battle') {
    if (!activeCommanderId || warUiBusy()) return true;
    if (context?.selfClick || id === activeCommanderId) sopaeOwnArmyMenu(id);
    else if (Object.hasOwn(SOPAE_ASSAULT,id) && ROSTER[id].kind === 'enemy') openSopaeTarget(mapPosOf(id),id);
    return true;
  }
  if (id === 'gosun' || id === 'jangryo') {
    if ((scene.phase === 'wall' || scene.phase === 'report') && MapView.npcPos(id)) {
      if (scene.phase === 'wall') toast('서쪽 성벽에서 장료군의 동향을 확인하자.');
    }
    return true;
  }
  if (id === 'jangbi') {
    offerBarracksTraining('나랑 같이 몸 좀 풀어볼텐가?', '장비');
    return true;
  }
  if (id === 'songgeon' && scene.phase === 'muster') {
    const prepare = () => {
      if (scene.briefed) { sopaeMuster(); return; }
      sopaeTalk([
        ['손건','관장군, 궁병을 성벽 위에 배치하면 멀리서부터 적을 공격할 수 있습니다. 보병도 성벽 위에서 적의 접근을 막을 수 있지요.'],
        ['손건','기병은 성벽에 오를 수 없지만 성문을 지키는 데 활용할 수 있습니다.'],
        ['관우','성벽과 성문에 군사를 나누어 배치해야겠군.'],
      ],()=>{ scene.briefed = true; sopaeMuster(); });
    };
    interactRecruitedGeneral(id,[{label:'소패성 방어 준비',cb:prepare}]);
    return true;
  }
  if (['michuk','mibang','ganong','songgeon'].includes(id) && MapView.liveNpcIds.includes(id)) {
    interactRecruitedGeneral(id);
    return true;
  }
  if (id !== 'yubi') return false;
  const storyLabel = {
    council:'정찰병의 보고를 듣는다',
    muster:'방어 준비를 보고한다',
    complete:'다음 장면을 확인한다',
  }[scene.phase];
  showChoice('유비: “운장아, 무슨 일인가?”',[
    ...(storyLabel ? [{label:storyLabel,cb:sopaeYubiStory}] : []),
    {label:'훈련하기 (AP2)',cb:()=>trainWithHero('유비')},
    {label:'그만두기'},
  ]);
  return true;
}

function sopaeYubiStory() {
  const scene = sopaeScene();
  if (scene.phase === 'council') sopaeCouncil();
  if (scene.phase === 'muster') {
    if (!scene.briefed || !GameState.army?.troop) {
      sopaeTalk([['유비','손건과 의논하여 관우군을 편성한 뒤 다시 오너라.']]);
    } else sopaeTalk([
      ['유비','운장, 준비는 마쳤느냐?'],
      ['관우','예, 형님. 군사들의 준비가 끝났습니다.'],
      ['유비','운장, 원군이 도착할 때까지 군사를 지켜야 한다. 함부로 성 밖으로 나가지 마라.'],
    ],showSopaeVanguard);
  }
  if (scene.phase === 'complete') sopaeTalk([['내레이션','SCENE 1 완료. 다음 장면은 황제가 있는 도시, 허도입니다.']]);
}

function sopaeBattleDispatch() {
  sopaeScene().phase = 'report';
  const {x,y} = MapView.playerPos;
  const messenger = [[x+1,y],[x,y+1],[x,y-1],[x-1,y]].find(([px,py])=>
    MapView.isWalkable(px,py) && !MapView.liveNpcIds.some(id=>{
      const pos = MapView.npcPos(id);
      return pos?.x === px && pos?.y === py;
    }),
  );
  if (messenger) {
    MapView.removeNpc('sopaeScout');
    MapView.addNpc('sopaeScout',{x:messenger[0],y:messenger[1],fixed:true});
  }
  sopaeTalk([
    ['정찰병','관장군! 구원군이 물러났습니다. 고순군은 다시 남문으로, 장료군은 서쪽으로 진군 중입니다!'],
    ['정찰병','장비 장군은 동쪽을 맡았습니다. 유비 주공께서는 지금 자리에서 방어하시고 군사를 보존하라 하셨습니다.'],
    ['관우','알겠다. 전군, 방어 위치로!'],
  ],startSopaeBattle);
}

function placeSopaeVanguard(id,x,y,dir) {
  if (GameState.recruited.includes(id)) return;
  MapView.addNpc(id,{x,y,dir,fixed:true,personOnly:true,sceneArmy:true,label:`${ROSTER[id].name}군`});
}

async function showSopaeVanguard() {
  sopaeCutscene = true;
  MapView.lockMovement(true);
  placeSopaeVanguard('gosun',19,24,'up');
  await bogyangPan(19,20);
  await sopaeScriptWalk('gosun',[[19,20]]);
  sopaeTalk([
    ['고순','조조와 손을 잡고 우리 주공을 치려 하셨으니, 군령을 받은 이상 물러설 수 없소.'],
    ['고순','전군, 공격을 준비하라!'],
  ],async ()=>{
    sopaeCutscene = true;
    MapView.lockMovement(true);
    placeSopaeVanguard('jangryo',2,11,'right');
    await bogyangPan(4,11);
    await sopaeScriptWalk('jangryo',[[4,11]]);
    sopaeTalk([['전령','관장군! 서쪽 성벽에 장료군이 나타났습니다!']],async ()=>{
      sopaeCutscene = true;
      MapView.lockMovement(true);
      await bogyangPan(MapView.playerPos.x,MapView.playerPos.y);
      sopaeScene().phase = 'wall';
      MapView.clearCameraFocus();
      sopaeCutscene = false;
      MapView.lockMovement(false);
      updateHUD();
    });
  });
}

function sopaeScriptWalk(id,waypoints,follow=false) {
  if (!MapView.npcPos(id)) return Promise.resolve();
  const path = [];
  let {x,y} = MapView.npcPos(id);
  for (const [tx,ty] of waypoints) {
    while (x !== tx) { x += Math.sign(tx-x); path.push({x,y}); }
    while (y !== ty) { y += Math.sign(ty-y); path.push({x,y}); }
  }
  return new Promise(resolve=>MapView.walkNpcPath(id,path,155,resolve,follow));
}

function sopaeExploreStep() {
  renderMinimap();
  if (sopaeScene().phase !== 'wall' || MapView.playerPos.x > SOPAE_WEST_WALL_TARGET.x ||
      MapView.playerPos.y < 6 || MapView.playerPos.y > 16 || Dialogue.isActive()) return;
  sopaeTalk([
    ['장료','관공, 그대와 또다시 마주하게 되었구려.'],
    ['관우','장료 장군, 그대의 무용과 인품이라면 더 큰 뜻을 이룰 수도 있을 것이오.'],
    ['장료','관공의 뜻은 알겠소. 허나 나 역시 섬기는 주군이 있소.'],
    ['관우','그대의 충의만큼은 나 또한 존중하오.'],
    ['장료','지금은 군을 물리겠소.'],
  ],async ()=>{
    sopaeCutscene = true;
    MapView.lockMovement(true);
    await sopaeScriptWalk('jangryo',[[1,11]],true);
    MapView.removeNpc('jangryo');
    MapView.clearCameraFocus();
    sopaeTalk([
    ['장비','둘째 형님, 장료군이 물러났으니 서쪽 병력을 조금 돌려 남문을 지원하는 게 어떻겠소?'],
    ['관우','좋은 생각이다. 서쪽의 경계도 늦추어서는 안 된다.'],
    ['전령','관장군! 하후돈 장군이 구원군을 이끌고 오고 있습니다!'],
  ],()=>sopaeTalk([
    ['내레이션','하후돈은 고순과 교전하던 중 조성의 화살에 왼쪽 눈을 맞고 말았다.'],
    ['하후돈','부모께서 주신 피와 살을 어찌 버리겠느냐!'],
    ['내레이션','하후돈은 조성을 쓰러뜨렸으나, 구원군은 고순의 공세를 견디지 못하고 패퇴하였다.'],
  ],()=>{
    GameState.flags.habudonEyeInjured = true;
    sopaeRemoveOfficer('joseong','dead');
    sopaeBattleDispatch();
  },'reinforcement'));
  },'standoff');
}

function sopaeFacilityAt(x,y) {
  return MAPS.sopae_chapter3_battle.facilities.find(f=>f.cells.some(([cx,cy])=>cx===x && cy===y));
}

function sopaeFacilityHp(f,x,y) {
  return sopaeScene().hp?.[`${x},${y}`] ?? (f.kind === 'wall' ? 30000 : f.id === 'south-gate' ? 6000 : 4000);
}

function sopaeGateOutside(f,pos) {
  return f.id === 'south-gate' ? pos.y > 17 : pos.y < 4;
}

function sopaeInside(pos) {
  return pos.x > 5 && pos.x < 34 && pos.y > 4 && pos.y < 17;
}

function sopaeCanStep(f,id,from) {
  if (!isSopaeSiege()) return f.kind === 'gate';
  if (f.kind === 'gate' && sopaeScene().openGates?.includes(f.id)) return true;
  if (!id || !isPlayerSide(id) || !from) return false;
  if (!sopaeInside(from)) {
    const source = sopaeFacilityAt(from.x,from.y);
    if (!source || sopaeFacilityHp(source,from.x,from.y) <= 0) return false;
  }
  return f.kind === 'gate' || unitTypeOf(armyFor(id)) !== 'cavalry';
}

function sopaeCanLeave(id,from,to) {
  if (!isSopaeSiege() || !id || !from) return true;
  const f = sopaeFacilityAt(from.x,from.y);
  if (!f || sopaeFacilityHp(f,from.x,from.y) <= 0 || sopaeScene().openGates?.includes(f.id)) return true;
  if (f.kind === 'gate') return !sopaeGateOutside(f,to);
  return sopaeInside(to) || !!sopaeFacilityAt(to.x,to.y);
}

function sopaeStanding(id) {
  if (!isSopaeSiege()) return null;
  const pos = mapPosOf(id);
  if (!pos) return null;
  const f = sopaeFacilityAt(pos.x,pos.y);
  return f && sopaeFacilityHp(f,pos.x,pos.y) > 0 ? f : null;
}

function sopaeEngagement(attacker, defender) {
  const a = mapPosOf(attacker), d = mapPosOf(defender);
  const army = armyFor(attacker);
  if (!inAttackRange(a,d,armyAttackRange(attacker,army))) return null;
  const from = sopaeStanding(attacker), to = sopaeStanding(defender);
  if (from?.kind === 'gate' && !sopaeScene().openGates?.includes(from.id) && sopaeGateOutside(from,d)) {
    return tileDist(a,d) === 1 ? '성문 출격' : null;
  }
  if (to?.kind === 'gate' && !sopaeScene().openGates?.includes(to.id) && sopaeGateOutside(to,a)) return null;
  if (to?.kind === 'wall' && unitTypeOf(army) === 'cavalry') return null;
  if (to?.kind === 'wall' && !isPlayerSide(attacker) && unitTypeOf(army) === 'infantry') return '공성교전';
  if (from?.kind === 'wall' && unitTypeOf(army) === 'infantry' && !sopaeInside(d) &&
      to?.kind !== 'wall') return '투석';
  return '일반 교전';
}

function sopaeCanAttackFacility(id,pos) {
  const f = sopaeFacilityAt(pos.x,pos.y);
  const army = armyFor(id);
  if (!f || !army?.troop || sopaeFacilityHp(f,pos.x,pos.y) <= 0 || StatusEffects.isConfused(id)) return false;
  const type = unitTypeOf(army);
  const artillery = StatusEffects.hasStatus(id,'sopaeArtillery');
  if (f.kind === 'wall' ? !artillery : type === 'archer' && !artillery) return false;
  return inAttackRange(mapPosOf(id),pos,armyAttackRange(id,army));
}

function sopaeHitFacility(id,pos) {
  if (!sopaeCanAttackFacility(id,pos)) return;
  const f = sopaeFacilityAt(pos.x,pos.y);
  const army = armyFor(id);
  const base = fixedHitDamage(army.troop,warArmyGrade({commanderId:id,army}),moraleOf(id),false);
  const cavalry = unitTypeOf(army) === 'cavalry' ? 1.1 : 1;
  const artillery = StatusEffects.hasStatus(id,'sopaeArtillery') ? 1.5 : 1;
  const damage = Math.max(1,Math.round(base * StatusEffects.dmgDealtMult(id) * cavalry * artillery));
  const hp = Math.max(0,sopaeFacilityHp(f,pos.x,pos.y)-damage);
  (sopaeScene().hp ??= {})[`${pos.x},${pos.y}`] = hp;
  MapView.showAttackBump(id);
  MapView.render();
  renderMinimap();
  toast(hp ? `시설 내구도 ${hp.toLocaleString()} (−${damage.toLocaleString()})` : '시설이 파괴되어 이 타일이 열렸습니다.');
}

function sopaeHint(key,text) {
  const hints = sopaeScene().hints ??= {};
  if (hints[key]) return;
  hints[key] = true;
  toast(text);
}

function openSopaeTarget(pos,id) {
  if (!isSopaeSiege() || !pos || !activeCommanderId || warUiBusy()) return false;
  const commanderId = activeCommanderId;
  const options = [];
  const enemy = id && enemiesInScene().includes(id);
  const engagement = enemy && sopaeEngagement(commanderId,id);
  if (engagement) {
    options.push({label:engagement,cb:()=>resolveArmyBattle(id,{commanderId,engagement,onComplete:checkSopaeBattle})});
    options.push({label:'책략',cb:()=>attemptStrategy(id)});
  }
  const f = sopaeFacilityAt(pos.x,pos.y);
  if (sopaeCanAttackFacility(commanderId,pos)) options.push({
    label:`${f.kind === 'gate' ? '성문' : '성벽'} 시설 공격 · 내구도 ${sopaeFacilityHp(f,pos.x,pos.y).toLocaleString()}`,
    cb:()=>{ if (spendCombatAP(ARMY_BATTLE_AP_COST)) sopaeHitFacility(commanderId,pos); },
  });
  if (!options.length) {
    if (f?.kind === 'wall' && !id) sopaeHint('wallHp','성벽은 벽력거로 공격할 수 있습니다. 일반 군세는 성문이나 성벽 위 수비군을 노리세요.');
    else if (enemy && !inAttackRange(mapPosOf(commanderId),pos,armyAttackRange(commanderId,armyFor(commanderId)))) {
      toast('적군이 사거리 밖에 있습니다.');
    } else if (f || id) toast('이 위치나 병종에서는 해당 대상을 공격할 수 없습니다.');
    return !!(f || id);
  }
  options.push({label:'그만두기'});
  const notices = {
    '공성교전':'성벽에 오른 적군과 교전합니다. 행동력 4를 소모합니다.',
    '성문 출격':'성문 바로 바깥의 적과 교전한 뒤 성문으로 돌아옵니다.',
    '투석':'성벽 위에서 바로 바깥의 적에게 돌을 던집니다.',
  };
  if (notices[engagement]) sopaeHint(engagement,notices[engagement]);
  else if (f && !id) sopaeHint('facility','시설이 파괴되면 해당 타일이 열립니다. 적군이 남아 있으면 먼저 격파해야 합니다.');
  showChoice(enemy ? warCommandSummary(id) : '시설 공격',options);
  return true;
}

function sopaeOwnArmyMenu(id) {
  showChoice(`${ROSTER[id].name}군 명령`,[
    {label:'책략',cb:()=>attemptStrategySelf(id)},
    ...(id === GameState.mainHero ? [] : [{label:'군세 퇴각',cb:()=>{
      const scene = sopaeScene();
      (scene.withdrawn ??= []).push(id);
      MapView.removeNpc(id);
      endWarUnitTurn();
    }}]),
    {label:'그만두기'},
  ]);
}

function sopaeRememberEnemyState() {
  if (!isSopaeSiege()) return;
  sopaeScene().units = Object.fromEntries(MapView.liveNpcIds.filter(id=>id !== 'sopaeScout').map(id=>{
    const rd = ROSTER[id];
    const enemy = Object.hasOwn(SOPAE_ASSAULT,id) && !isPlayerSide(id);
    return [id,{...MapView.npcPos(id),...(enemy ? {troop:rd.troop,rice:rd.rice,morale:rd.morale,deputy:rd.deputy} : {})}];
  }));
}

function sopaeAddBattleUnit(id,pos) {
  const enemy = SOPAE_ASSAULT[id];
  if (enemy && !isPlayerSide(id)) {
    if (GameState.recruited.includes(id)) return;
    const rd = ROSTER[id];
    if (!sopaeRosterBeforeBattle.has(id)) {
      sopaeRosterBeforeBattle.set(id,Object.fromEntries(['kind','troop','rice','morale','unitType','deputy','generals','army']
        .map(key=>[key,rd[key]])));
    }
    const advisor = Object.hasOwn(pos,'deputy') ? pos.deputy : sopaeRosterBeforeBattle.get(id).deputy;
    const deputy = advisor && !GameState.recruited.includes(advisor) ? advisor : null;
    Object.assign(rd,{kind:'enemy',troop:pos.troop ?? enemy[0],unitType:enemy[1],
      rice:pos.rice ?? monthlyRiceUpkeep(enemy[0])*5,morale:pos.morale ?? 100,deputy,generals:[],army:null});
  }
  MapView.addNpc(id,{x:pos.x,y:pos.y,fixed:true,roadOnly:false,forceShow:true,dir:enemy ? 'up' : 'down',label:`${ROSTER[id].name}군`});
}

function loadSopaeBattle() {
  MapView.load('sopae_chapter3_battle',{npcFilter:()=>false,onInteract:interactNPC,
    onApSpent:updateActionHud,onApBlocked,onStep:renderMinimap});
  for (const [id,pos] of Object.entries(sopaeScene().units ?? {})) sopaeAddBattleUnit(id,pos);
  MapView.lockMovement(true);
}

async function startSopaeBattle() {
  const scene = sopaeScene();
  const resources = {...GameState.resources};
  for (const army of playerArmies()) {
    resources.troop += army.troop;
    resources.rice += army.rice;
    if (army.unitType === 'archer') resources.bow += army.troop;
    if (army.unitType === 'cavalry') resources.horse += army.troop;
  }
  scene.retry = {
    resources,year:GameState.year,month:GameState.month,heroHp:GameState.heroHp,
    merchantBought:{...GameState.merchantBought},
    weaponShop:GameState.weaponShop && { ...GameState.weaponShop, stock:[...GameState.weaponShop.stock] },
    npcStatus:{...GameState.npcStatus},strategyUsedInMonth:{...GameState.strategyUsedInMonth},
  };
  scene.phase = 'battle';
  scene.round = 0;
  scene.hp = {};
  scene.openGates = [];
  scene.withdrawn = [];
  scene.story = Object.fromEntries(['yubi','jangbi'].map(id=>[id,{
    commanderId:id,troop:3000,rice:30000,generals:[],deputy:null,unitType:'infantry',
  }]));
  scene.units = {yubi:{x:19,y:17},jangbi:{x:34,y:12}};
  for (const [id,[,,x,y]] of Object.entries(SOPAE_ASSAULT)) {
    if (id === 'yeopo' || id === 'sopaeReserve' || GameState.recruited.includes(id) || isPlayerSide(id)) continue;
    scene.units[id] = {x,y};
  }
  await sopaeSceneTransition(async () => {
    loadSopaeBattle();
    MapView.setPlayerPos(unitTypeOf(GameState.army) === 'cavalry' ? 6 : 5,12);
    const occupied = new Set([12*40+MapView.playerPos.x,...Object.values(scene.units).map(p=>p.y*40+p.x)]);
    const candidates = [[11,17],[28,17],[10,16],[28,16],[12,17],[27,17]];
    for (let y=16;y>=5;y--) for (let x=7;x<=32;x++) candidates.push([x,y]);
    for (const army of Object.values(scene.support).filter(Boolean)) {
      const spot = candidates.find(([x,y])=>{
        if (occupied.has(y*40+x)) return false;
        const facility = sopaeFacilityAt(x,y);
        if (facility?.kind === 'wall') return unitTypeOf(army) !== 'cavalry';
        return MapView.isWalkable(x,y);
      });
      if (!spot) throw new Error('소패성 아군 배치 공간이 부족합니다.');
      const [x,y] = spot;
      occupied.add(y*40+x);
      sopaeAddBattleUnit(army.commanderId,{x,y});
    }
    MapView.lockMovement(true);
    await MapView.mediaReady;
  });
  sopaePanFronts([[19,17],[3,11],[21,22],[36,11]],()=>sopaeTalk([
    ['고순','함진영, 전진하라! 남문을 돌파한다!'],
    ['장료','궁병은 성벽을 압박하라!'],
    ['유비','전군, 방어 위치로!'],
    ['관우','원군은 오지 못했으나 우리 군사들은 아직 건재하다. 모두 자리를 지켜라!'],
  ],startWarRound));
}

async function sopaePanFronts(points, done) {
  sopaeCutscene = true;
  MapView.lockMovement(true);
  for (const point of points) {
    await bogyangPan(...point);
    await bogyangWait(260);
  }
  await bogyangPan(MapView.playerPos.x,MapView.playerPos.y);
  MapView.clearCameraFocus();
  sopaeCutscene = false;
  done();
}

async function runSopaeUnitTurn(id, done) {
  const pos = mapPosOf(id);
  const army = armyFor(id);
  const scene = sopaeScene();
  if (!pos || !army?.troop || StatusEffects.isConfused(id)) { done(false); return; }
  const ally = sopaeStoryArmy(id);
  const budget = Math.floor(WAR_AI_MOVE_BUDGET * StatusEffects.apMult(id));
  const range = armyAttackRange(id,army);
  const enemies = (ally ? enemiesInScene() : alliesInScene()).filter(target=>armyFor(target)?.troop && mapPosOf(target));
  const nearest = ids => ids.sort((a,b)=>tileDist(pos,mapPosOf(a))-tileDist(pos,mapPosOf(b)))[0];
  const gate = MAPS.sopae_chapter3_battle.facilities.find(f=>f.id === 'south-gate');
  const gateTiles = gate.cells.map(([x,y])=>({x,y})).filter(p=>sopaeFacilityHp(gate,p.x,p.y)>0);
  const siegeGate = !ally && ['gosun','huseong','yeopo','sopaeReserve'].includes(id) &&
    gateTiles.length === gate.cells.length;
  const facility = siegeGate ? gateTiles.sort((a,b)=>sopaeFacilityHp(gate,a.x,a.y) -
    sopaeFacilityHp(gate,b.x,b.y) || tileDist(pos,a)-tileDist(pos,b))[0] : null;
  const source = StatusEffects.tauntSourceId?.(id);
  const candidates = enemies.filter(target=>unitTypeOf(army) !== 'cavalry' || sopaeStanding(target)?.kind !== 'wall')
    .filter(target=>sopaeStanding(target)?.kind !== 'gate' || !sopaeGateOutside(sopaeStanding(target),pos) || ally);
  const target = candidates.includes(source) ? source : nearest(candidates);
  const breach = !ally && !target && gate.cells.map(([x,y])=>({x,y})).find(p=>sopaeFacilityHp(gate,p.x,p.y)===0);
  const goal = facility || (target && mapPosOf(target)) || breach;
  const assaultWall = !facility && target && unitTypeOf(army) === 'infantry' && sopaeStanding(target)?.kind === 'wall';
  const attackCost = ARMY_BATTLE_AP_COST * (assaultWall ? 2 : 1);
  let spent = 0;
  if (goal && !ally && budget > attackCost) {
    spent = await MapView.sopaeMarch(id,goal,budget-attackCost,breach ? 0 : range);
  }
  if (!isSopaeSiege() || scene !== sopaeScene() || !warRoundActive) return;
  const reachable = enemies.filter(other=>{
    const engagement = sopaeEngagement(id,other);
    // 유비군 생존이 방어 목표이므로 폐쇄된 남문에서는 엄폐를 유지한다.
    return engagement && (id !== 'yubi' || engagement !== '성문 출격');
  });
  const attack = reachable.includes(source) ? source : nearest(reachable);
  if (facility && budget-spent >= ARMY_BATTLE_AP_COST && sopaeCanAttackFacility(id,facility)) {
    sopaeHitFacility(id,facility);
  } else if (attack) {
    const engagement = sopaeEngagement(id,attack);
    const engagementCost = ARMY_BATTLE_AP_COST * (engagement === '공성교전' ? 2 : 1);
    if (budget-spent >= engagementCost) {
      if (!ally && budget-spent >= engagementCost + STRATEGY_AP_COST) {
        maybeEnemyCastsStrategy(ROSTER[id],{army:armyFor(attack),commanderId:attack});
        if (checkSopaeBattle()) { done(false); return; }
        if (!armyFor(attack)?.troop) { done(false); return; }
      }
      resolveArmyBattle(ally ? attack : id,{
        commanderId:ally ? id : attack,initiator:ally ? 'player' : 'enemy',
        engagement,freeAction:true,silent:true,
      });
    }
  }
  checkSopaeBattle();
  done(false);
}

function checkSopaeBattle() {
  if (!isSopaeSiege()) return false;
  for (const id of MapView.liveNpcIds) {
    if (armyFor(id)?.troop === 0) MapView.removeNpc(id);
  }
  if (GameState.army?.troop && sopaeScene().story.yubi.troop > 0) return false;
  finishSopaeBattle(false);
  return true;
}

function finishSopaeRound() {
  const scene = sopaeScene();
  if (checkSopaeBattle()) return;
  scene.round++;
  if (scene.round === 5) { finishSopaeBattle(true); return; }
  if (scene.round === 3) {
    const positions = [[20,25],[19,25],[21,25],[20,26]];
    const [x,y] = positions.find(([cx,cy])=>!MapView.liveNpcIds.some(id=>{
      const p = MapView.npcPos(id);
      return p?.x===cx && p?.y===cy;
    })) ?? [20,27];
    const arrivalY = Math.min(27,y+1);
    const approach = !MapView.liveNpcIds.some(id=>{
      const p = MapView.npcPos(id);
      return p?.x === x && p?.y === arrivalY;
    });
    const commander = GameState.recruited.includes('yeopo') ? 'sopaeReserve' : 'yeopo';
    sopaeAddBattleUnit(commander,{x,y:approach ? arrivalY : y});
    sopaeCutscene = true;
    const announce = async () => {
      await bogyangPan(x,y);
      await bogyangWait(260);
      sopaeTalk([
        commander === 'yeopo' ? ['여포','아직도 소패를 함락하지 못했는가? 남문에 공격을 집중하라!']
          : ['전령','주공! 소패 남문으로 여포군의 후속대가 진군하고 있습니다!'],
        ['유비','여포의 본대까지 도착했구나. 운장, 무리하지 말고 군사를 지켜다오.'],
        ['관우','예, 형님. 남은 군사들을 모아 방어하겠습니다.'],
      ],async ()=>{
        sopaeCutscene = true;
        MapView.lockMovement(true);
        await bogyangPan(MapView.playerPos.x,MapView.playerPos.y);
        MapView.clearCameraFocus();
        sopaeCutscene = false;
        startWarRound();
      });
    };
    if (approach && arrivalY !== y) MapView.walkNpcPath(commander,[{x,y}],155,announce,true);
    else announce();
  } else startWarRound();
}

function sopaeRemoveOfficer(id,status) {
  GameState.recruited = GameState.recruited.filter(other=>other!==id);
  GameState.npcStatus[id] = status;
}

function restoreSopaeRoster() {
  sopaeCutscene = false;
  for (const [id,values] of sopaeRosterBeforeBattle) Object.assign(ROSTER[id],values);
  sopaeRosterBeforeBattle.clear();
}

function finishSopaeBattle(success) {
  const scene = sopaeScene();
  endWarInitiative();
  MapView.lockMovement(true);
  const troops = [GameState.army,...Object.values(scene.support)].filter(Boolean)
    .reduce((sum,army)=>sum+army.troop,0);
  const total = troops + Object.values(scene.story).reduce((sum,army)=>sum+army.troop,0);
  showChoice(success
    ? `방어 임무 성공 · 지휘 병력 ${troops.toLocaleString()}명 · 전체 아군 ${total.toLocaleString()}명 · 명성 +50`
    : '방어 임무 실패 · 관우군 또는 유비군이 전멸했습니다.',[
    {label:success ? '결과 확인' : '방어 준비로 돌아가기',cb:()=>{
      if (!success) {
        const retry = scene.retry;
        for (const id of Object.keys(scene.support)) dissolveArmy(id,scene.support,{refund:false});
        dissolveArmy('army',GameState,{refund:false});
        Object.assign(GameState.resources,retry.resources);
        GameState.year = retry.year;
        GameState.month = retry.month;
        GameState.heroHp = retry.heroHp ?? null;
        GameState.merchantBought = retry.merchantBought ?? {rice:0,bow:0,horse:0};
        GameState.weaponShop = retry.weaponShop ?? null;
        GameState.strategyUsedInMonth = retry.strategyUsedInMonth ?? {};
        if (retry.npcStatus) GameState.npcStatus = retry.npcStatus;
        else releaseCapturedOnDefeat();
        GameState.capturedCommanders = [];
        scene.phase = 'muster';
        scene.withdrawn = [];
        GameState.ap = effectiveApMax();
        restoreSopaeRoster();
        GameState.clearBattleEffects();
        loadChapter3Sopae();
        updateHUD();
        return;
      }
      sopaeWithdrawal();
    }},
  ]);
}

function sopaeWithdrawal() {
  const scene = sopaeScene();
  sopaeTalk([
    ['전령','주공! 성 밖에서 적의 후속 병력이 계속 발견되고 있습니다!'],
    ['유비','군사들이 충분히 싸워주었다. 이제는 남은 병력을 보존해야 한다.'],
    ['관우','형님, 서북쪽 쪽문을 이용하면 성을 빠져나갈 수 있습니다.'],
    ['유비','그곳으로 철수하자. 백성들도 함께 대피시켜야 한다.'],
    ...(GameState.capturedCommanders.length ? [['유비','포로들은 풀어주어라. 백성과 군사들의 철수가 먼저다.']] : []),
    ...(scene.story.jangbi.troop > 0 ? [['장비','형님, 두 분이 먼저 가시오. 내가 뒤를 맡겠소.']] : []),
  ],()=>{
    sopaeCutscene = true;
    scene.openGates.push('north-gate');
    MapView.lockMovement(true);
    MapView.render();
    MapView.panCameraTo(8,4,550,async ()=>{
      for (let step=0;step<=6;step++) {
        drawSopaeRefugees(step);
        await bogyangWait(190);
      }
      const allies = ['yubi',...Object.keys(scene.support),'jangbi'];
      for (const id of allies) {
        if (!MapView.npcPos(id) || !armyFor(id)?.troop) continue;
        await MapView.sopaeMarch(id,{x:8,y:4},5,0,155);
        MapView.removeNpc(id);
      }
      const route = MapView.sopaeHeroRoute({x:8,y:4});
      if (route.length) await new Promise(resolve=>MapView.walkPlayerPath(route,155,resolve));
      MapView.setSceneExtras([]);
      await bogyangPan(19,20);
      await bogyangWait(260);
      for (const id of Object.keys(scene.support)) dissolveArmy(id,scene.support);
      dissolveArmy('army');
      GameState.addFame(50);
      for (const id of GameState.capturedCommanders) GameState.npcStatus[id] = 'routed';
      GameState.capturedCommanders = [];
      GameState.clearBattleEffects();
      restoreSopaeRoster();
      await sopaeSceneTransition(() => MapView.clearCameraFocus());
      sopaeAftermath();
    });
  });
}

function sopaeAftermath() {
  sopaeTalk([
    ['내레이션','유비군은 남은 군사를 보존했으나, 여포군의 증원으로 소패를 포기할 수밖에 없었다.'],
    ['내레이션','유비는 조조에게 다시 도움을 청했다. 조조는 직접 대군을 이끌고 여포 토벌에 나섰다.'],
    ['내레이션','여포는 하비성으로 퇴각했다. 조조군은 오랜 포위에도 성을 쉽게 함락하지 못했다.'],
    ['곽가','기수와 사수의 물을 끌어들이면 성 안의 군사들이 더는 버티기 어려울 것입니다.'],
    ['순유','지금이 여포를 토벌할 기회입니다.'],
    ['조조','좋다. 그 계책을 따르겠다.'],
    ['내레이션','수공으로 하비성이 침수되었다. 마침내 후성, 송헌, 위속이 여포를 배반하면서 하비성은 조조군의 손에 넘어갔다.'],
    ['내레이션','붙잡힌 고순은 끝까지 주군을 저버리지 않았다. 진궁 역시 뜻을 굽히지 않았고, 조조는 그의 가족을 돌보도록 명했다.'],
  ],()=>sopaeTalk([
    ['여포','명공께서 보병을 지휘하시고 제가 기병을 맡는다면 천하를 평정할 수 있을 것입니다.'],
    ['조조','현덕, 그대는 어찌 생각하는가?'],
    ['유비','공께서는 정원과 동탁의 일을 잊으셨습니까?'],
    ['여포','현덕, 그대마저 나를 저버리려는 것이오?'],
    ['조조','더 이상 할 말은 없겠군. 데려가거라.'],
    ['내레이션','천하무쌍이라 불리던 여포. 수많은 전장을 누비던 그의 삶은 백문루에서 끝을 맺었다.'],
  ],()=>sopaeTalk([
    ['장료','주군께서 돌아가셨으니 나 또한 죽음을 두려워하지 않소.'],
    ['관우','조공, 잠시만 기다려 주십시오. 장문원은 충의가 있는 장수입니다. 그 의리만큼은 높이 평가할 만합니다.'],
    ['유비','조공, 제 아우의 말이 옳습니다. 장료의 재능을 아깝게 버리지 마십시오.'],
    ['조조','장료의 결박을 풀어주어라.'],
    ['장료','관공, 그 은의를 잊지 않겠소.'],
    ['내레이션','장료는 조조에게 귀순하였다. 유비는 조조와 함께 허도로 향하게 되었다.'],
    ['유비','운장, 익덕. 이제 허도로 가자. 그곳에는 아직 한나라의 황제께서 계신다.'],
    ['관우','예, 형님. 허도로 가시지요.'],
    ['내레이션','SCENE 1 완료 / NEXT SCENE · 황제가 있는 도시, 허도'],
  ],()=>{
    for (const id of ['yeopo','gosun','jingung']) sopaeRemoveOfficer(id,'dead');
    sopaeRemoveOfficer('jangryo','departed');
    sopaeScene().phase = 'complete';
    loadChapter3Sopae();
  },'pardon'),'baimen'));
}
