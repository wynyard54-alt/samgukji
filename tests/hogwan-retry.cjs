const assert = require('node:assert/strict');
const { chromium } = require('playwright');

async function run() {
  const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE});
  try {
    const page = await browser.newPage({reducedMotion:'reduce'});
    const errors = [];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(process.argv[2] || 'http://127.0.0.1:18358');
    const finishDialogue = async () => {
      while (await page.evaluate(()=>Dialogue.isActive())) {
        await page.waitForFunction(()=>!SceneAssets.waiting);
        await page.locator('#dialogue-box').evaluate(box=>box.click());
        await page.waitForTimeout(40);
      }
    };

    await page.evaluate(()=>{
      GameState.reset('gwanwoo');
      Object.assign(GameState.flags,{act2:true,dokwooEvent:true});
      Object.assign(GameState.resources,{troop:6000,rice:70000});
      captureCoalitionDepartCheckpoint();
      GameState.army={commanderId:'gwanwoo',deputy:null,generals:[],unitType:'infantry',troop:5800,rice:58000};
      goWarmap();
    });
    await page.waitForFunction(()=>!SceneAssets.waiting && !MapView.mediaReady);
    // Open the normal encounter through the NPC, then supply a deterministic
    // defeat so the test exercises the return button without playing every duel beat.
    await page.evaluate(()=>{
      warRoundActive = true;
      setWarTurnUi('gwanwoo',true);
      MapView.moveSceneNpcGroup({yeopo:{x:20,y:25}});
      ROSTER.yeopo.troop = 3200;
      ROSTER.yeopo.morale = 60;
      ROSTER.yeopo.rice = 1;
      Battle.start = options=>options.onEnd({outcome:'lose',playerHp:0});
      interactNPC('yeopo');
    });
    await finishDialogue();
    await page.getByRole('button',{name:'도와준다',exact:true}).click();
    await finishDialogue();
    await page.getByRole('button',{name:'어양에서 다시 시작',exact:true}).click();
    await page.waitForFunction(()=>!SceneAssets.waiting && !MapView.mediaReady);
    assert.deepEqual(await page.evaluate(()=>({
      stage,turn:warRoundActive,activeCommanderId,army:GameState.army,troop:GameState.resources.troop,
      map:MapView.currentMapId,armyMovement:!!MAPS.pyeongwon.apMovement,
      button:document.getElementById('btn-nextmonth').textContent,
    })),{
      stage:'pyeongwon_free',turn:false,activeCommanderId:null,army:null,troop:6000,
      map:'pyeongwon',armyMovement:false,button:'휴식',
    });
    const month = await page.evaluate(()=>GameState.month);
    await page.locator('#btn-nextmonth').click();
    assert.equal(await page.evaluate(()=>GameState.month),month === 12 ? 1 : month+1);

    await page.evaluate(()=>{
      GameState.army={commanderId:'gwanwoo',deputy:null,generals:[],unitType:'infantry',troop:5800,rice:58000};
      goWarmap();
    });
    await page.waitForFunction(()=>!SceneAssets.waiting && !MapView.mediaReady);
    assert.deepEqual(await page.evaluate(()=>({
      player:[MapView.playerPos.x,MapView.playerPos.y],yeopo:npcMapPos('yeopo'),
      troop:ROSTER.yeopo.troop,morale:ROSTER.yeopo.morale,
      atStart:MAPS.warmap.npcs.find(n=>n.id==='yeopo').y,
    })),{player:[20,26],yeopo:{x:20,y:7},troop:5000,morale:100,atStart:7});
    await page.evaluate(()=>{
      window.hogwanCameraShots = [];
      const pan = MapView.panCameraTo;
      MapView.panCameraTo = (x,y,duration,done)=>{
        window.hogwanCameraShots.push({x,y,turn:warRoundActive});
        pan(x,y,duration,done);
      };
    });
    await finishDialogue();
    await page.waitForFunction(()=>warRoundActive && activeCommanderId==='gwanwoo');
    assert.deepEqual(await page.evaluate(()=>window.hogwanCameraShots),
      [20,15,11,7,26].map(y=>({x:20,y,turn:false})));
    assert.deepEqual(errors,[]);
    console.log('Hogwan defeat and retry passed.');
  } finally {
    await browser.close();
  }
}

run().catch(error=>{console.error(error);process.exitCode=1;});
