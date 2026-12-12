const assert = require('node:assert/strict');
const { chromium } = require('playwright');

async function run() {
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE });
  try {
    const page = await browser.newPage({ reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(process.argv[2] || 'http://127.0.0.1:8144');

    async function advanceDialogue() {
      while (await page.evaluate(() => Dialogue.isActive())) {
        await page.waitForFunction(() => !SceneAssets.waiting);
        await page.locator('#dialogue-box').evaluate(box => box.click());
        await page.waitForTimeout(35);
      }
    }

    await page.locator('#btn-start').click();
    await page.locator('#chapter-card-3').click();
    await page.locator('#btn-chapter-next').click();
    await page.locator('#btn-faction3-next').click();
    await page.locator('.hero-card[data-hero="gwanwoo"][data-chapter="3"]').click();
    await advanceDialogue();
    await page.waitForFunction(() => !sopaeCutscene);
    const beforeMarch = await page.evaluate(() => {
      const initial = GameState.ap;
      MapView.setPlayerPos(20,20);
      for (let i=0;i<10;i++) assertMove(i%2 ? -1 : 1);
      function assertMove(dx) {
        if (!MapView.tryMove(dx,0,{interactOnContact:false})) throw Error('소패 탐색 이동 실패');
      }
      return GameState.ap-initial;
    });
    assert.equal(beforeMarch,-1);
    assert(await page.evaluate(() => {
      applySaveSnapshot(buildSaveSnapshot());
      return MapView.liveNpcIds.includes('sopaeScout');
    }));
    await page.waitForFunction(() => !SceneAssets.waiting);
    await page.evaluate(() => interactNPC('yubi'));
    await page.getByRole('button', {name:'정찰병의 보고를 듣는다',exact:true}).click();
    await advanceDialogue();
    await page.waitForFunction(() => sopaeScene().phase === 'muster' && !sopaeCutscene);
    assert(await page.evaluate(() => {
      MapView.setPlayerPos(19,11);
      return MapView.tryMove(1,0,{interactOnContact:false});
    }));


    const resourcesBefore = await page.evaluate(() => ({
      ap:GameState.ap, gold:GameState.resources.gold, troops:GameState.resources.troop,
    }));
    await page.evaluate(() => interactNPC('mibang'));
    await page.getByRole('button',{name:'함께 훈련한다 (AP2)',exact:true}).click();
    await advanceDialogue();
    assert.equal(await page.evaluate(() => GameState.ap),resourcesBefore.ap-2);
    await page.evaluate(() => interactNPC('songgeon'));
    await page.getByRole('button',{name:'모병을 부탁한다 (AP2, 금30)',exact:true}).click();
    await advanceDialogue();
    const recruited = await page.evaluate(() => ({
      ap:GameState.ap, gold:GameState.resources.gold, troops:GameState.resources.troop,
      expected:300+2*ROSTER.songgeon.stats.cha,
    }));
    assert.equal(recruited.ap,resourcesBefore.ap-4);
    assert.equal(recruited.gold,resourcesBefore.gold-30);
    assert.equal(recruited.troops,resourcesBefore.troops+recruited.expected);
    await page.evaluate(() => interactNPC('sangin'));
    await advanceDialogue();
    await page.locator('#merchant-box').waitFor();
    await page.locator('#merchant-close').click();
    await page.locator('#btn-nextmonth').click();
    assert(await page.evaluate(() => GameState.ap === GameState.apMax));
    await page.evaluate(() => interactNPC('songgeon'));
    await page.getByRole('button', {name:'소패성 방어 준비',exact:true}).click();
    await advanceDialogue();
    await page.getByRole('button', { name: '관우군 편성', exact: true }).click();
    await page.getByRole('button',{name:/궁병.*보유 활/}).click();
    await page.locator('#army-confirm').click();
    const otherArmy = page.getByRole('button',{name:'다른군세 편성',exact:true});
    const mibang = page.getByRole('button',{name:'미방',exact:true});
    await otherArmy.click();
    await mibang.click();
    assert.equal(await page.locator('#army-title').textContent(),'미방군 편성');
    await page.locator('#army-close').click();
    await mibang.click();
    await page.getByRole('button',{name:/기병.*보유 군마/}).click();
    await page.locator('#army-confirm').click();
    await otherArmy.click();
    assert.equal(await page.locator('#choice-text').textContent(),'편성 가능한 군세장이 없습니다.');
    await page.getByRole('button',{name:'뒤로',exact:true}).click();
    await page.locator('#choice-buttons').getByRole('button', { name: '닫기', exact: true }).click();
    const marchCost = await page.evaluate(() => {
      const before = GameState.ap;
      if (!MapView.tryMove(1,0,{interactOnContact:false})) throw Error('관우군 이동 실패');
      return before-GameState.ap;
    });
    assert.equal(marchCost,1);
    await page.evaluate(() => interactNPC('yubi'));
    await page.getByRole('button', {name:'방어 준비를 보고한다',exact:true}).click();
    await advanceDialogue();
    await page.waitForFunction(() => Dialogue.isActive());
    assert.deepEqual(await page.evaluate(() => MapView.npcPos('gosun')),{x:19,y:20});
    await advanceDialogue();
    await page.waitForFunction(() => Dialogue.isActive());
    assert.deepEqual(await page.evaluate(() => MapView.npcPos('jangryo')),{x:4,y:11});
    await advanceDialogue();
    await page.waitForFunction(() => sopaeScene().phase === 'wall' && !sopaeCutscene);
    assert.equal(await page.locator('#minimap-title').textContent(),'목표 · 서쪽 성벽');
    assert(await page.evaluate(() => {
      applySaveSnapshot(buildSaveSnapshot());
      return MapView.liveNpcIds.includes('jangryo');
    }));
    await page.waitForFunction(() => !SceneAssets.waiting);
    const departure = await page.evaluate(() => {
      MapView.setPlayerPos(9,11);
      MapView.tryMove(-1,0);
      return {pos:MapView.playerPos,month:GameState.month};
    });
    await advanceDialogue();
    await page.waitForFunction(() => Dialogue.isActive() || sopaeScene().phase === 'report');
    // Finish the illustrated sequence, the dispatch, and the battlefield introduction.
    for (let i=0;i<6;i++) {
      await advanceDialogue();
      if (await page.evaluate(()=>warRoundActive)) break;
      await page.waitForFunction(()=>Dialogue.isActive() || warRoundActive);
    }
    assert(await page.evaluate(() => GameState.month === sopaeScene().retry.month));
    assert.equal(await page.evaluate(() => sopaeScene().retry.month),departure.month);
    assert.equal(departure.pos.x,8);
    await page.waitForFunction(() => activeCommanderId === 'gwanwoo');

    const start = await page.evaluate(() => ({
      fame: GameState.fame,
      troop: GameState.army.troop,
      units: MapView.liveNpcIds.length,
      map: MapView.currentMapId,
      support: MapView.npcPos('mibang'),
    }));
    assert.equal(start.troop, 4000);
    assert.equal(start.units,10);
    assert.deepEqual(start.support,{x:10,y:16});
    assert.equal(start.map, 'sopae_chapter3_battle');

    const effects = await page.evaluate(() => {
      const army = GameState.army;
      const initialAp = GameState.ap;
      const standingRange = armyAttackRange('gwanwoo',army);
      sopaeScene().hp['5,12'] = 0;
      sopaeScene().hp['19,17'] = 0;
      GameState.ap = 3;
      const snapshot = buildSaveSnapshot();
      applySaveSnapshot(snapshot);
      const state = {
        standingRange,
        breachedRange: armyAttackRange('gwanwoo',GameState.army),
        gateBreached: !sopaeStanding('yubi'),
        ap: GameState.ap,
      };
      delete sopaeScene().hp['5,12'];
      delete sopaeScene().hp['19,17'];
      GameState.ap = initialAp;
      return state;
    });
    assert.deepEqual(effects, { standingRange:4, breachedRange:2, gateBreached:true, ap:3 });

    async function attackInRange() {
      while (await page.evaluate(() => {
        const id = activeCommanderId;
        const ap = id === GameState.mainHero ? GameState.ap : GameState.allyAp;
        return id && ap >= 2 && enemiesInScene().some(enemy => sopaeEngagement(id,enemy));
      })) {
        await page.evaluate(() => MapView.interactFacing());
        await page.locator('#choice-buttons button').first().click();
        await advanceDialogue();
      }
    }

    for (let round = 0; round < 5; round++) {
      await page.waitForFunction(i => activeCommanderId === 'gwanwoo' && sopaeScene().round === i, round);
      await attackInRange();
      await page.locator('#btn-nextmonth').click();
      await page.waitForFunction(()=>activeCommanderId === 'mibang');
      assert.equal(await page.evaluate(()=>MapView.controlledUnitId),'mibang');
      await attackInRange();
      await page.locator('#btn-nextmonth').click();
      if (round === 2) {
        await page.waitForFunction(() => Dialogue.isActive());
        await advanceDialogue();
        await page.waitForFunction(() => activeCommanderId === 'gwanwoo');
        const reinforcements = await page.evaluate(() => {
          applySaveSnapshot(buildSaveSnapshot());
          return MapView.liveNpcIds.filter(id => id === 'yeopo').length;
        });
        assert.equal(reinforcements, 1);
      }
    }
    await page.getByRole('button', { name: '결과 확인', exact: true }).click();
    await advanceDialogue();
    await page.waitForFunction(() => Dialogue.isActive());
    await advanceDialogue();
    await page.waitForFunction(() => sopaeScene().phase === 'complete');
    assert.equal(await page.evaluate(() => GameState.fame), start.fame + 50);
    assert.equal(await page.evaluate(() => GameState.npcStatus.jingung), 'dead');

    const inherited = await page.evaluate(() => {
      const carry = chapterCarry();
      carry.recruited = ['mibang'];
      carry.gold = 527;
      carry.rice = 75000;
      enterChapter3(carry);
      return {
        troop:GameState.resources.troop,bow:GameState.resources.bow,horse:GameState.resources.horse,
        gold:GameState.resources.gold,rice:GameState.resources.rice,officers:GameState.recruited,
      };
    });
    assert.deepEqual(inherited, { troop:10000,bow:4000,horse:3000,gold:527,rice:75000,officers:['mibang'] });
    assert.deepEqual(errors, []);
    console.log('Chapter 3 Sopae regression passed.');
  } finally {
    await browser.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
