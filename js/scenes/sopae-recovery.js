const SOPAE_SCATTERED = [
  {id:'sopae_remnant_1',x:6,y:21,call:'형님께서 다시 소패로 돌아오셨다. 자네들도 함께 가세!',reply:'관우 장군! 무사하셨군요! 유비 장군께서는 어디 계십니까?'},
  {id:'sopae_remnant_2',x:21,y:24,call:'이곳에 형님을 따르던 무리가 있다고 들었다! 나오거라.',reply:'여포군에게 쫓겨 이곳에 숨어 있었습니다. 다시 장군을 따르겠습니다!'},
  {id:'sopae_remnant_3',x:33,y:20,call:'여포군이 물러갔소. 유비 장군님을 아직 따른다면 성으로 들어오시오!',reply:'유비 장군께서 돌아오셨다는 소식만 기다리고 있었습니다. 저희도 데려가 주십시오!'},
];

const SOPAE_PASS_ARMIES = [
  {base:'akchwi',troop:3000,x:11,y:7},
  {base:'wonyun',troop:2000,x:13,y:7},
  {base:'ipung',troop:3000,x:10,y:6},
  {base:'yanggang',troop:3000,x:14,y:6},
  {base:'janghun',troop:3000,x:9,y:8},
  {base:'wonsul',troop:7000,x:12,y:8},
  {base:'giryeong',troop:7000,x:14,y:8},
].map(unit => ({...unit,id:`sopae_pass_${unit.base}`}));
const SOPAE_PASS_ROCKS = [9,10,11,12,13,14].map((x,i) => ({x,y:13+i%2}));
const SOPAE_PASS_ROCK_HP = 3000;
const SOPAE_PASS_SCRIPTED_BREACH_HIT = 1000;
const SOPAE_PASS_BREACH = SOPAE_PASS_ROCKS[3];
const SOPAE_PASS_WONSUL = 'sopae_pass_wonsul';
const SOPAE_PASS_GIRYEONG = 'sopae_pass_giryeong';
const SOPAE_PASS_MIBANG = {x:7,y:8};

let sopaeRecoveryBusy = false;

function sopaeRecoveryObjective() {
  const count = GameState.flags.sopaeRemnants?.length || 0;
  if (GameState.flags.sopaeRecoveryPhase === 'muster') return '관우군과 미방군을 편성해 출진하라';
  return count < 3 ? `흩어진 유비군 병사들을 찾아라 (${count}/3)` : '흩어진 병사들을 모두 모았다 · 유비에게 보고하라';
}

function sopaeRecoveryWalkPlayer(path) {
  return new Promise(resolve => MapView.walkPlayerPath(path,150,resolve));
}

async function startHeodoAudience() {
  if (sopaeRecoveryBusy) return;
  sopaeRecoveryBusy = true;
  showScreen('screen-explore');
  MapView.load('heodo_court');
  MapView.lockMovement(true);
  for (const [id,x,y] of [
    ['jojo',12,7],['sunwook',10,7],['gwakga',14,7],['jeongwook',9,8],['sunyu',15,8],['jeonwi',13,6],
  ]) addHabiStoryPerson(id,x,y);
  const entry = [10,9];
  async function enterParty() {
    MapView.setPlayerPos(12,11,'up');
    addHabiStoryPerson('yubi',11,11);
    addHabiStoryPerson('jangbi',13,11);
    await Promise.all([
      sopaeRecoveryWalkPlayer(entry.map(y=>({x:12,y}))),
      habiWalk('yubi',entry.map(y=>({x:11,y}))),
      habiWalk('jangbi',entry.map(y=>({x:13,y}))),
    ]);
  }
  updateHUD();
  await bogyangPan(12,5);
  await bogyangWait(650);
  await bogyangPan(12,8);
  await enterParty();
  await bogyangTalk(bogyangLines(
    ['유비','여포에게 서주를 빼앗기고 이제 소패마저 잃었습니다. 부디 힘을 빌려주십시오.'],
    ['조조','여포는 참으로 의리를 모르는 자요! 내가 그대와 힘을 합쳐 여포를 물리치겠소!'],
  ));
  await Promise.all([
    sopaeRecoveryWalkPlayer([10,11].map(y=>({x:12,y}))),
    habiWalk('yubi',[10,11].map(y=>({x:11,y}))),
    habiWalk('jangbi',[10,11].map(y=>({x:13,y}))),
  ]);
  MapView.removeNpc('yubi');
  MapView.removeNpc('jangbi');
  await bogyangPan(12,7);
  await bogyangTalk(bogyangLines(
    ['순욱','유비는 영웅입니다. 지금 제거하지 않으면 훗날 반드시 화근이 될 것입니다.'],
    ['곽가','어려움에 처해 찾아온 영웅을 죽인다면 천하의 인재들이 주공을 멀리할 것입니다.'],
    ['정욱','하지만 유비는 결코 남의 밑에 있을 사람이 아닙니다!'],
    ['조조','지금은 천하의 영웅을 모아야 할 때다. 한 사람을 죽여 천하의 인심을 잃을 수는 없지!'],
    ['조조','유비를 예주목에 임명하고 병사 3천 명과 군량 1만 곡을 지원하도록 하지.'],
  ));
  dissolveArmy('army');
  dissolveArmy('allyArmy');
  GameState.addResource({troop:3000,rice:10000});
  GameState.heroHp = null;
  updateHUD();
  await bogyangPan(12,8);
  addHabiStoryPerson('habi_muster_guard',12,12);
  await habiWalk('habi_muster_guard',[11,10,9].map(y=>({x:12,y})),160);
  await bogyangTalk(bogyangLines(
    ['전령','장수가 유표와 손을 잡고 완성에서 군사를 일으키려 한다는 소식입니다!'],
    ['조조','이런! 여포를 치려 했건만 장수가 먼저 움직이는구나!'],
    ['순욱','여포에게 관직을 내리고 유비와 화친하도록 명하시지요. 그동안 장수를 토벌하시면 됩니다.'],
    ['조조','좋다! 왕칙을 사신으로 보내도록 하라! 유비를 불러오도록 하라.'],
  ));
  MapView.removeNpc('habi_muster_guard');
  await sopaeRecoveryFade();
  await bogyangPan(12,9);
  await enterParty();
  await bogyangTalk(bogyangLines(
    ['조조','유공, 장수가 군사를 일으켜 당장은 여포를 치기 어렵게 되었소.'],
    ['조조','내가 여포와의 화친을 주선할 테니 다시 소패로 돌아가시오. 그동안 흩어진 옛 병사들을 모아 군세를 키워두시오.'],
    ['유비','이 은혜를 어찌 잊겠습니까. 부디 무운을 빌겠습니다.'],
    ['내레이션','조정은 여포를 평동장군에 임명하고 유비와 화친할 것을 명하였다. 이에 고순이 소패에서 물러나고 유비는 다시 소패로 돌아갈 수 있게 되었다.'],
  ));
  showSopaeOwnership('yeopo','yubi');
  stage = 'sopae_recovery';
  GameState.flags.sopaeRecoveryPhase = 'search';
  GameState.flags.sopaeLost = false;
  GameState.flags.sopaeRemnants = [];
  loadSopaeRecovery();
  MapView.setPlayerPos(19,12,'up');
  MapView.lockMovement(true);
  updateHUD();
  await bogyangTalk(bogyangLines(
    ['장비','형님! 그 여포 놈에게 빼앗겼던 소패를 다시 되찾았군요!'],
    ['유비','익덕아, 이번에는 제발 말썽을 일으키지 말거라!'],
    ['장비','크흠… 알겠습니다, 형님.'],
    ['유비','운장, 지난 전투에서 흩어진 우리 병사들이 아직 소패 인근에 남아 있을 것이다.'],
    ['관우','제가 직접 찾아 나서겠습니다.'],
    ['유비','그래. 다시 우리 군세를 일으켜 보자꾸나!'],
  ));
  endSopaeRecoveryScene();
}

async function sopaeRecoveryFade() {
  const screen = document.getElementById('screen-explore');
  screen.classList.add('sopae-blackout');
  await bogyangWait(500);
  screen.classList.remove('sopae-blackout');
}

function sopaeRecoveryMessenger(x,y) {
  addHabiStoryPerson('habi_muster_guard',x+3,y);
  return habiWalk('habi_muster_guard',[2,1,0].map(dx=>({x:x+dx,y})),115);
}

function endSopaeRecoveryScene() {
  sopaeRecoveryBusy = false;
  MapView.clearCameraFocus();
  MapView.lockMovement(false);
  updateHUD();
}

function loadSopaeRecovery() {
  MapView.load('sopae',{
    npcFilter:n=>n.id === 'sangin',
    onInteract:interactSopaeRecovery,onApSpent:updateActionHud,onApBlocked,onStep:renderMinimap,
    freeFootMovement:()=>true,
  });
  addHabiStoryPerson('yubi',19,10);
  addHabiStoryPerson('jangbi',17,10);
  addHabiStoryPerson('songgeon',21,10);
  for (const {id,x,y} of SOPAE_SCATTERED) {
    if (GameState.flags.sopaeRemnants.includes(id)) continue;
    ROSTER[id] ??= {id,name:'유비군 잔병',kind:'flavor',sprite:ROSTER.habi_muster_guard.sprite};
    MapView.addNpc(id,{x,y,label:'유비군 잔병',fixed:true,sceneArmy:true});
  }
}

function interactSopaeRecovery(id,context) {
  if (sopaeRecoveryBusy || warUiBusy()) return;
  const remnant = SOPAE_SCATTERED.find(group=>group.id === id);
  if (remnant) { rallySopaeRemnant(remnant); return; }
  if (id === 'yubi') {
    if (GameState.flags.sopaeRecoveryPhase === 'muster') bogyangTalk(bogyangLines(['유비','군세가 준비되면 수춘으로 향하는 길목으로 출진하거라.']));
    else if (GameState.flags.sopaeRemnants.length === 3) reportSopaeRecovery();
    else bogyangTalk(bogyangLines(['유비','성 밖에 흩어진 우리 병사들을 찾아주겠느냐?']));
    return;
  }
  interactNPC(id,context);
}

async function rallySopaeRemnant(group) {
  if (GameState.flags.sopaeRemnants.includes(group.id)) return;
  sopaeRecoveryBusy = true;
  MapView.lockMovement(true);
  await bogyangTalk(bogyangLines(['관우',group.call],['잔병',group.reply]));
  startTimingMinigame({
    title:'흩어진 병사들을 수습하라',
    zones:[{width:10,result:2000},{width:50,result:1400},{width:100,result:1000}],
    onResult:troop=>{
      GameState.flags.sopaeRemnants.push(group.id);
      GameState.addResource({troop});
      MapView.removeNpc(group.id);
      endSopaeRecoveryScene();
      centerAlert(`병사 +${troop.toLocaleString()}명`);
    },
  });
}

async function reportSopaeRecovery() {
  sopaeRecoveryBusy = true;
  MapView.lockMovement(true);
  await bogyangTalk(bogyangLines(
    ['관우','형님, 흩어졌던 병사들을 다시 모았습니다.'],
    ['유비','수고했다, 둘째야! 이제야 다시 일어설 힘이 생겼구나!'],
  ));
  await sopaeRecoveryMessenger(20,11);
  await bogyangTalk(bogyangLines(
    ['전령','급보입니다! 원술이 스스로 황제의 자리에 올랐다고 합니다!'],
    ['유비','무엇이?! 한나라 황제 폐하께서 엄연히 살아 계시거늘!'],
    ['전령','원술은 여포와의 혼인동맹이 깨진 것에 분노하여 20만 대군을 일곱 갈래로 나누어 서주를 공격하고 있습니다!'],
    ['전령','여포 장군 쪽에서도 서신이 왔습니다. 소패에서도 힘을 합쳐 원술을 물리치고자 하십니다.'],
    ['장비','얼마 전까지 우리를 죽이려던 놈이 이제 와서 도와달라고?!'],
    ['관우','장비야, 원술은 황제를 참칭한 역적이다. 지금은 사사로운 원한을 앞세울 때가 아니다.'],
    ['유비','운장의 말이 옳다. 함께 원술을 물리치겠다고 전하거라.'],
  ));
  await habiWalk('habi_muster_guard',[21,22,23].map(x=>({x,y:11})));
  MapView.removeNpc('habi_muster_guard');
  await sopaeRecoveryFade();
  await bogyangTalk(bogyangLines(
    ['손건','여포군이 원술의 주력을 상대하는 동안 우리는 적의 퇴로를 막는 것이 좋겠습니다.'],
    ['유비','둘째야, 군사를 이끌고 수춘으로 향하는 길목을 지켜라!'],
    ['관우','명을 받들겠습니다!'],
  ));
  GameState.flags.sopaeRecoveryPhase = 'muster';
  endSopaeRecoveryScene();
}

function prepareSopaePass() {
  if (stage !== 'sopae_recovery' || sopaeRecoveryBusy || warUiBusy() || GameState.flags.sopaeRecoveryPhase !== 'muster') return;
  const missing = ['gwanwoo','mibang'].filter(id=>!playerArmyFor(id)?.troop);
  if (!missing.length) { departSopaePass(); return; }
  const commanderId = missing[0];
  const reserveTroops = (missing.length-1)*ARMY_MIN_TROOP;
  if (GameState.resources.troop < missing.length*ARMY_MIN_TROOP) {
    toast('두 군세를 편성하려면 각 부대에 병사 500명 이상이 필요합니다.');
    return;
  }
  const used = playerArmies().flatMap(army=>[army.deputy,...army.generals]);
  openArmyBox(prepareSopaePass,{
    commanderId,field:commanderId === 'gwanwoo' ? 'army' : 'allyArmy',
    excludeIds:['gwanwoo','mibang',...used],
    initialTroops:Math.floor(GameState.resources.troop / missing.length / 100) * 100,
    reserveTroops,reserveRice:monthlyRiceUpkeep(reserveTroops),
    desc:`소패 출정 · ${3-missing.length} / 2부대 편성`,
    priorArmy:GameState.army && {label:'관우군',troop:GameState.army.troop,rice:GameState.army.rice,onCancel:()=>{
      dissolveArmy('army');
      document.getElementById('army-box').classList.add('hidden');
      updateHUD();
      prepareSopaePass();
    }},
  });
}

function isSopaePass() {
  return stage === 'warmap' && MapView.currentMapId === 'sopae_pass';
}

function sopaePassRockAt(x,y) {
  if (!GameState.flags.sopaePassRocks) return null;
  return SOPAE_PASS_ROCKS.find(rock=>rock.x === x && rock.y === y);
}

function sopaePassRockHp(rock) {
  return GameState.flags.sopaePassRocks?.[rock.x] ?? 0;
}

function drawSopaePassRock(ctx,rock,x,y,tile,showHealth = true) {
  const hp = sopaePassRockHp(rock);
  FieldAssets.draw(ctx,'sopaePassBoulder',x-tile*.31,y-tile*.12,tile*1.62,tile*1.08);
  if (showHealth && hp < SOPAE_PASS_ROCK_HP) {
    ctx.fillStyle = '#291f17';
    ctx.fillRect(x+tile*.15,y+2,tile*.7,6);
    ctx.fillStyle = '#92c75c';
    ctx.fillRect(x+tile*.15+1,y+3,(tile*.7-2)*hp/SOPAE_PASS_ROCK_HP,4);
  }
}

function sopaePassBreachOpened() {
  return GameState.flags.sopaePassBreachOpened === true;
}

async function openSopaePassBreach() {
  if (sopaePassBreachOpened()) return;
  GameState.flags.sopaePassBreachOpened = true;
  if (!MapView.npcPos(SOPAE_PASS_WONSUL)) return;
  await bogyangTalk(bogyangLines(['원술','드디어 길이 뚫렸다! 모두 정신 차리고 길을 열어라!']));
}

function openSopaePassRockAttack(x,y) {
  const rock = sopaePassRockAt(x,y);
  const id = activeCommanderId;
  const army = playerArmyFor(id);
  const canAttack = ()=>isSopaePass() && warRoundActive && id === activeCommanderId &&
    army?.troop > 0 && !StatusEffects.isConfused(id) && rock && sopaePassRockHp(rock)>0 &&
    inAttackRange(mapPosOf(id),rock,armyAttackRange(id,army));
  if (!canAttack() || warUiBusy()) return;
  showChoice('낙석을 공격하시겠습니까?',[
    {label:'낙석 공격',cb:async()=>{
      if (!canAttack() || !spendCombatAP(ARMY_BATTLE_AP_COST)) return;
      const key = `sopae-rock:${rock.x}:${id}`;
      const hit = GameState.warLocks[key] ??= {
        playerHit:fixedHitDamage(army.troop,warArmyGrade({commanderId:id,army}),moraleOf(id),false),
      };
      const damage = Math.max(1,Math.round(hit.playerHit*StatusEffects.dmgDealtMult(id)));
      const hp = strikeSopaePassRock(rock,id,damage);
      if (x === SOPAE_PASS_BREACH.x && !hp) await openSopaePassBreach();
    }},
    {label:'취소'},
  ]);
}

function strikeSopaePassRock(rock,attackerId,damage) {
  const hp = Math.max(0,sopaePassRockHp(rock)-damage);
  GameState.flags.sopaePassRocks[rock.x] = hp;
  MapView.showAttackBump(attackerId);
  MapView.render();
  renderMinimap();
  return hp;
}

function prepareSopaePassEnemy(unit) {
  const {id,base,troop} = unit;
  ROSTER[id] = {
    ...ROSTER[base],id,kind:'enemy',chance:undefined,forced:null,warArmy:undefined,deputy:null,
    troop,rice:monthlyRiceUpkeep(troop)*10,morale:base === 'wonsul' ? 100 : 72,
    commanderCaptured:false,_duelOfferRolled:null,
  };
}

function loadSopaePass({intro=false}={}) {
  for (const unit of SOPAE_PASS_ARMIES) prepareSopaePassEnemy(unit);
  MapView.load('sopae_pass',{
    onInteract:(id,context)=>{
      if (id === SOPAE_PASS_WONSUL && !sopaePassBreachOpened()) {
        toast('기령이 원술을 호위하고 있다.');
        return;
      }
      interactNPC(id,context);
    },
    onAllyEngage:handleAllyEngage,onApSpent:updateActionHud,onApBlocked,onStep:renderMinimap,
  });
  if (!intro) {
    MapView.addNpc('mibang',SOPAE_PASS_MIBANG);
    for (const {id,x,y} of SOPAE_PASS_ARMIES) MapView.addNpc(id,{x,y:y+3});
  }
}

async function rollSopaePassRocks() {
  const duration = 850;
  const start = performance.now();
  await new Promise(resolve=>{
    MapView.setSceneOverlay((ctx,camera)=>{
      const tile = 40;
      SOPAE_PASS_ROCKS.forEach((rock,index)=>{
        const progress = Math.max(0,Math.min(1,(performance.now()-start-index*45)/duration));
        const direction = index<3 ? -1 : 1;
        const x = (rock.x+direction*(3+index%3)* (1-progress))*tile-camera.x;
        const y = (rock.y-1.3*(1-progress))*tile-camera.y;
        ctx.save();
        ctx.translate(x+tile/2,y+tile/2);
        ctx.rotate(direction*progress*(1-progress)*5);
        drawSopaePassRock(ctx,rock,-tile/2,-tile/2,tile,false);
        ctx.restore();
      });
    });
    setTimeout(resolve,duration+225);
  });
  GameState.flags.sopaePassRocks = Object.fromEntries(SOPAE_PASS_ROCKS.map(rock=>[rock.x,SOPAE_PASS_ROCK_HP]));
  MapView.setSceneOverlay(null);
}

async function departSopaePass() {
  if (sopaeRecoveryBusy || stage !== 'sopae_recovery' ||
      !playerArmyFor('gwanwoo')?.troop || !playerArmyFor('mibang')?.troop) return;
  sopaeRecoveryBusy = true;
  delete GameState.flags.sopaePassCheckpoint;
  const checkpoint = buildSaveSnapshot();
  GameState.flags.sopaePassCheckpoint = checkpoint;
  GameState.flags.sopaePassRocks = null;
  GameState.flags.sopaePassBreachOpened = false;
  GameState.flags.sopaePassGiryeongRouted = false;
  GameState.warLocks = {};
  for (const {id} of SOPAE_PASS_ARMIES) {
    delete GameState.npcStatus[id];
    StatusEffects.clearArmyStatus(id);
    StatusEffects.unlinkChain(id);
  }
  stage = 'warmap';
  loadSopaePass({intro:true});
  MapView.setPlayerPos(17,10,'left');
  MapView.addNpc('mibang',{x:6,y:10});
  MapView.lockMovement(true);
  updateHUD();
  await bogyangPan(12,10);
  await bogyangTalk(bogyangLines(
    ['전령','관우 장군! 한섬과 양봉이 원술군 진영에 불을 지르고 여포군에 합류했습니다!'],
    ['전령','원술군이 크게 패하여 이곳으로 달아나고 있습니다!'],
    ['관우','좋다! 전군은 길목을 막고 적을 맞이하라!'],
  ));
  for (const {id,x,y} of SOPAE_PASS_ARMIES) MapView.addNpc(id,{x,y,dir:'down'});
  await bogyangPan(12,7);
  await bogyangTalk(bogyangLines(['원술','여포 그 배은망덕한 놈! 반드시 이 치욕을 갚아주겠다!']));
  await Promise.all(SOPAE_PASS_ARMIES.map(({id,x,y})=>habiWalk(id,[1,2,3].map(dy=>({x,y:y+dy})),190)));
  await bogyangPan(12,11);
  await rollSopaePassRocks();
  await Promise.all([
    habiWalk('mibang',[{x:6,y:9},{x:7,y:9},SOPAE_PASS_MIBANG],180),
    sopaeRecoveryWalkPlayer([{x:16,y:10},{x:16,y:9},{x:15,y:9}]),
  ]);
  await bogyangTalk(bogyangLines(
    ['관우','역적 원술! 아직도 목숨을 부지할 수 있을 줄 알았느냐!'],
    ['원술','관우가 어찌 이곳에 있단 말이냐?!'],
    ['기령','폐하께서는 먼저 몸을 피하십시오! 제가 적을 막겠습니다!'],
    ['장훈','큰일입니다! 군열이 무너지고 병사들이 달아나고 있습니다!'],
  ));
  for (const {id} of SOPAE_PASS_ARMIES) {
    if (id === SOPAE_PASS_WONSUL) continue;
    StatusEffects.applyArmyStatus(id,'confuse',{turns:3});
    StatusEffects.applyArmyStatus(id,'dmgTakenMult',{turns:3,magnitude:1.35});
    MapView.render();
    await bogyangWait(145);
  }
  await bogyangTalk(bogyangLines(
    ['원술','동요하지 마라! 적은 소수에 불과하다! 어서 길을 뚫어라!'],
  ));
  MapView.clearCameraFocus();
  centerAlert('회남 퇴로 차단전 시작');
  await bogyangWait(650);
  sopaeRecoveryBusy = false;
  startWarRound();
}

async function runSopaePassEnemyTurn(id,done) {
  if (StatusEffects.isConfused(id)) { done(false); return; }
  if (id !== SOPAE_PASS_WONSUL || sopaePassBreachOpened()) {
    MapView.runAiTurn(done,[id],WAR_AI_MOVE_BUDGET);
    return;
  }
  const rock = SOPAE_PASS_BREACH;
  const pos = MapView.npcPos(id);
  if (pos && pos.y < rock.y-1) {
    await habiWalk(id,Array.from({length:rock.y-1-pos.y},(_,i)=>({x:rock.x,y:pos.y+i+1})),150);
  }
  const hp = strikeSopaePassRock(rock,id,SOPAE_PASS_SCRIPTED_BREACH_HIT);
  if (!hp) {
    await openSopaePassBreach();
    await habiWalk(id,[{x:rock.x,y:rock.y},{x:rock.x,y:rock.y+1}],180);
  }
  done(false);
}

function checkSopaePass(next=()=>{}) {
  if (!isSopaePass() || sopaeRecoveryBusy || !warRoundActive) return;
  if (!GameState.army?.troop) {
    endWarInitiative();
    MapView.lockMovement(true);
    showChoice('관우군이 무너져 퇴로를 차단하지 못했다.',[
      {label:'출진 전으로 돌아가기',cb:()=>applySaveSnapshot(structuredClone(GameState.flags.sopaePassCheckpoint))},
      {label:'처음으로',cb:()=>showScreen('screen-title')},
    ]);
    return;
  }
  if (!GameState.allyArmy?.troop) MapView.removeNpc('mibang');
  for (const {id} of SOPAE_PASS_ARMIES) {
    if (ROSTER[id].troop <= 0) MapView.removeNpc(id);
  }
  const continueBattle = ()=>{
    updateHUD();
    if (!SOPAE_PASS_ARMIES.some(({id})=>MapView.npcPos(id))) finishSopaePass();
    else next();
  };
  if (!MapView.npcPos(SOPAE_PASS_GIRYEONG) && !GameState.flags.sopaePassGiryeongRouted) {
    GameState.flags.sopaePassGiryeongRouted = true;
    Dialogue.show(bogyangLines(
      ['기령','크윽! 이미 지친 병사들로는 관우군을 당해낼 수 없다!'],
      ['관우','적의 주력이 무너졌다! 전군, 적을 몰아붙여라!'],
    ),continueBattle);
  } else continueBattle();
}

async function finishSopaePass() {
  sopaeRecoveryBusy = true;
  endWarInitiative();
  MapView.lockMovement(true);
  ROSTER.sopae_pass_retreat = {...ROSTER.wonsul,id:'sopae_pass_retreat'};
  MapView.addNpc('sopae_pass_retreat',{x:12,y:16,label:'원술',fixed:true,sceneArmy:true});
  await bogyangPan(12,15);
  await bogyangTalk(bogyangLines(['원술','내가 어찌 이런 수모를 당한단 말이냐! 회남으로 돌아간다!']));
  await habiWalk('sopae_pass_retreat',[17,18,19].map(y=>({x:12,y})),200);
  MapView.removeNpc('sopae_pass_retreat');
  await bogyangTalk(bogyangLines(['관우','원술의 대군도 결국 무너졌구나. 군사를 정비하고 형님께 돌아간다!']));
  centerAlert('회남 퇴로 차단전 승리');
  await bogyangWait(900);
  await bogyangTalk(STORY.nangya_epilogue);
  dissolveArmy('army');
  dissolveArmy('allyArmy');
  delete GameState.flags.sopaePassCheckpoint;
  GameState.flags.sopaeRecoveryComplete = true;
  const passCaptives = new Map(SOPAE_PASS_ARMIES.map(({id,base})=>[id,base]));
  GameState.capturedCommanders = [...new Set(GameState.capturedCommanders
    .filter(id=>id !== SOPAE_PASS_WONSUL)
    .map(id=>passCaptives.get(id) || id))]
    .filter(id=>!GameState.recruited.includes(id));
  sopaeRecoveryBusy = false;
  offerCapturedRecruits(()=>goEnding(2));
}
