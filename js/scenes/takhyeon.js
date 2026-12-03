const TAKHYEON_MARKET_ENEMY = {x:21,y:16};
const TAKHYEON_MARKET_YUBI = {x:20,y:17};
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
    onAmbientInteract:runAmbientEvent,onApSpent:updateHUD,onApBlocked,
    onStep:() => {
      renderMinimap();
      if (GameState.flags.takhyeonOpening !== 'rescue') return;
      const {x,y} = MapView.playerPos;
      if (Math.abs(x-TAKHYEON_MARKET_ENEMY.x)+Math.abs(y-TAKHYEON_MARKET_ENEMY.y) === 1) fightTakhyeonMarket();
    },
  });
  if (marketRescue) {
    MapView.addNpc('deungmu',{...TAKHYEON_MARKET_ENEMY,label:'등무',personOnly:true,fixed:true});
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
    ['takhyeon_resident',29,17,17],
    ['takhyeon_fleeing_porter',32,17,16],
    ['takhyeon_fleeing_child',34,17,15],
  ];
  for (const [id,x,y] of runners) addHabiStoryPerson(id,x,y);
  await bogyangTalk(STORY.takhyeon_market_alarm);
  await bogyangPan(30,17);
  await Promise.all(runners.map(async ([id,startX,y,endX],index) => {
    await bogyangWait(index*240);
    await new Promise(resolve => MapView.walkNpcPath(id,
      Array.from({length:startX-endX},(_,i)=>({x:startX-i-1,y})),
      110,resolve,index === 1));
  }));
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
  Dialogue.show(STORY.takhyeon_market_duel,() => {
    const enemy = ROSTER.deungmu;
    Battle.start({
      player:GameState.heroData(),
      enemy:{...enemy,stats:{...enemy.stats,atk:46,def:40}},
      goal:'공격으로 싸우고, 방어로 버티세요. 기력이 차면 필살공격을 쓸 수 있습니다.',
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
  });
}

async function finishTakhyeonMarket() {
  GameState.npcStatus.deungmu = 'resolved';
  MapView.removeNpc('deungmu');
  if (!MapView.npcPos('takhyeon_resident')) addHabiStoryPerson('takhyeon_resident',17,17);
  await bogyangWalk('takhyeon_resident',[{x:18,y:17},{x:19,y:17}],true);
  await bogyangTalk(STORY.takhyeon_market_tip);
  addHabiStoryPerson('yubi',24,17);
  await bogyangWalk('yubi',[23,22,21,20].map(x=>({x,y:17})),true);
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
