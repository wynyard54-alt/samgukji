const TAKHYEON_MARKET_ENEMY = {x:21,y:16};
const TAKHYEON_MARKET_YUBI = {x:20,y:16};
let takhyeonOpeningBusy = false;

function loadTakhyeon() {
  const opening = GameState.flags.takhyeonOpening;
  const marketRescue = opening === 'rescue';
  MapView.load('takhyeon',{
    npcFilter:npc => !marketRescue || !['yubi','deungmu','jeongwonji'].includes(npc.id),
    onInteract:(id,context) => {
      if (marketRescue && id === 'deungmu') { fightTakhyeonMarket(); return; }
      interactNPC(id,context);
    },
    spawnDeadlineAbsMonth:absMonth(DEADLINES.takhyeon,12)+1,
    onAmbientInteract:runAmbientEvent,onApSpent:updateActionHud,onApBlocked,
    onStep:() => {
      renderMinimap();
      if (GameState.flags.takhyeonOpening !== 'rescue') return;
      const {x,y} = MapView.playerPos;
      if (Math.abs(x-TAKHYEON_MARKET_ENEMY.x)+Math.abs(y-TAKHYEON_MARKET_ENEMY.y) === 1) fightTakhyeonMarket();
    },
  });
  if (marketRescue) {
    MapView.addNpc('deungmu',{...TAKHYEON_MARKET_ENEMY,label:'등무 · 황건적',personOnly:true,fixed:true});
    MapView.addNpc('jangbi',{x:18,y:17,label:'장비',personOnly:true,fixed:true});
  }
  if (opening === 'rescued' && !takhyeonDefeatedJeongwonji()) {
    MapView.removeNpc('yubi');
    MapView.addNpc('yubi',{...TAKHYEON_MARKET_YUBI,label:'유비',fixed:true});
  }
  MapView.lockMovement(false);
}

async function startTakhyeonMarket() {
  takhyeonOpeningBusy = true;
  MapView.lockMovement(true);
  const runners = [
    {id:'takhyeon_resident',x:29,y:17,endX:17,delay:0,stepMs:110},
    {id:'takhyeon_fleeing_porter',x:32,y:18,endX:16,delay:180,stepMs:148},
    {id:'takhyeon_fleeing_child',x:27,y:16,endX:16,delay:90,stepMs:95},
  ];
  for (const {id,x,y} of runners) addHabiStoryPerson(id,x,y);
  MapView.removeNpc('deungmu');
  MapView.addNpc('deungmu',{x:34,y:18,label:'등무 · 황건적',personOnly:true,fixed:true});
  await bogyangTalk(STORY.takhyeon_market_alarm);
  await bogyangPan(29,17);
  const flee = runners.map(async ({id,x,y,endX,delay,stepMs}) => {
    await bogyangWait(delay);
    await new Promise(resolve => MapView.walkNpcPath(id,
      Array.from({length:x-endX},(_,i)=>({x:x-i-1,y})),stepMs,resolve,id==='takhyeon_resident'));
  });
  const pursue = async () => {
    await bogyangWait(540);
    const path = [
      {x:34,y:17},
      ...Array.from({length:7},(_,i)=>({x:33-i,y:17})),
      {x:27,y:16},
      ...Array.from({length:6},(_,i)=>({x:26-i,y:16})),
    ];
    await new Promise(resolve => MapView.walkNpcPath('deungmu',path,155,resolve));
  };
  await Promise.all([...flee,pursue()]);
  MapView.removeNpc('takhyeon_fleeing_porter');
  MapView.removeNpc('takhyeon_fleeing_child');
  MapView.clearCameraFocus();
  takhyeonOpeningBusy = false;
  MapView.lockMovement(false);
  updateHUD();
}

function fightTakhyeonMarket() {
  if (takhyeonOpeningBusy || Dialogue.isActive() || GameState.flags.takhyeonOpening !== 'rescue') return;
  takhyeonOpeningBusy = true;
  MapView.lockMovement(true);
  const startDuel = (guide) => {
    const enemy = ROSTER.deungmu;
    Battle.start({
      player:GameState.heroData(),
      enemy:{...enemy,stats:{...enemy.stats,atk:46,def:40}},
      guide:guide ? STORY.takhyeon_duel_guide : undefined,
      onEnd:({outcome,playerHp}) => {
        if (outcome !== 'win') {
          showChoice('등무에게 밀렸다. 골목 입구에서 다시 도전하자.',[
            {label:'다시 도전',cb:() => {
              MapView.setPlayerPos(18,16,'right');
              takhyeonOpeningBusy = false;
              MapView.lockMovement(false);
            }},
          ]);
          return;
        }
        GameState.heroHp = playerHp;
        finishTakhyeonMarket();
      },
    });
  };
  Dialogue.show(STORY.takhyeon_market_duel, () => {
    if (GameState.flags.takhyeonDuelGuideSeen) {
      startDuel(false);
      return;
    }
    const choose = guide => {
      GameState.flags.takhyeonDuelGuideSeen = true;
      if (!guide) { startDuel(false); return; }
      Dialogue.show([{
        speaker:'마대',
        text:`먼저 일기토를 걸면 보통 행동력 ${DUEL_AP_COST}을 씁니다. 상대가 먼저 건 일기토를 수락하거나, 지금처럼 이야기에서 바로 시작할 때는 행동력이 들지 않습니다.`,
      }], () => startDuel(true));
    };
    Dialogue.show([{
      speaker:'마대',
      text:'장군, 일기토에 들어가기 전에 규칙을 설명해 드릴까요?',
      choices:[
        {label:'설명을 듣는다',cb:() => choose(true)},
        {label:'설명을 생략한다',cb:() => choose(false)},
      ],
    }]);
  });
}

async function finishTakhyeonMarket() {
  GameState.npcStatus.deungmu = 'resolved';
  MapView.removeNpc('deungmu');
  if (!MapView.npcPos('takhyeon_resident')) addHabiStoryPerson('takhyeon_resident',17,17);
  await bogyangWalk('takhyeon_resident',[{x:18,y:17},{x:19,y:17}],true);
  await bogyangTalk(STORY.takhyeon_market_tip);
  MapView.setPlayerPos(19,16,'right');
  addHabiStoryPerson('yubi',24,16);
  await bogyangWalk('yubi',[23,22,21,20].map(x=>({x,y:16})));
  await bogyangPan(19.5,16);
  await bogyangTalk(STORY.takhyeon_market_order);
  GameState.flags.takhyeonOpening = 'rescued';
  GameState.flags.act1Briefed = true;
  MapView.addNpc('jeongwonji');
  MapView.removeNpc('takhyeon_resident');
  MapView.removeNpc('jangbi');
  MapView.clearCameraFocus();
  takhyeonOpeningBusy = false;
  MapView.lockMovement(false);
  updateHUD();
}

function takhyeonDefeatedJeongwonji() {
  return ['recruited','resolved'].includes(GameState.npcStatus.jeongwonji);
}

function returnTakhyeonYubiToCamp() {
  if (!takhyeonDefeatedJeongwonji()) return;
  MapView.removeNpc('yubi');
  MapView.addNpc('yubi');
  updateHUD();
}
