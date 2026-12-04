// With Playwright installed: node tests/nangya-regression.cjs http://127.0.0.1:8144
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

async function run() {
  const url = process.argv[2] || 'http://127.0.0.1:8144';
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
  });
  try {
    const page = await browser.newPage({ reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(url);
    await page.evaluate(() => {
      GameState.reset('jangryo');
      GameState.recruited = ['jangpae', 'songgwan', 'odon', 'yunrye'];
      Object.assign(GameState.resources, { troop: 12000, rice: 120000 });
      GameState.flags.jangryoHabiPhase = 'nangya_muster';
      resumeExploreStage('jangryo_habi_taken', { x:16, y:9 }, 'habi');
      prepareNangyaArmies();
    });

    for (const name of ['장료', '장패', '손관', '오돈']) {
      assert.match(await page.locator('#army-title').textContent(), new RegExp('^' + name));
      assert.match(await page.locator('#army-desc').textContent(), /7부대 격파/);
      if (name === '장패') {
        await page.evaluate(() => {
          const saved = buildSaveSnapshot();
          document.getElementById('army-close').click();
          applySaveSnapshot(saved);
          prepareNangyaArmies();
        });
        assert.match(await page.locator('#army-title').textContent(), /^장패/);
      }
      await page.locator('#army-confirm').click();
    }

    async function finishOpening() {
      for (const speaker of ['뇌박', '내레이션', '장패', '장료', '전령']) {
        await page.waitForFunction(name =>
          document.querySelector('#dialogue-name').textContent === name &&
          MapView.currentMapId === 'nangya' && Dialogue.isActive(), speaker);
        await page.locator('#dialogue-box').evaluate(box => box.click());
      }
      await page.waitForFunction(() => warRoundActive);
    }
    await finishOpening();

    const restored = await page.evaluate(() => {
      warIndex = warOrder.indexOf('odon');
      activateWarUnit();
      const pos = MapView.npcPos('odon');
      MapView.removeNpc('odon');
      MapView.addNpc('odon', { x:13, y:12 });
      MapView.setControlledUnit('odon');
      const before = MapView.playerPos;
      openNangyaPalisadeAttack(13,13);
      [...document.querySelectorAll('#choice-buttons button')].find(button=>button.textContent==='목책 공격').click();
      const hp = GameState.flags.nangyaPalisadeHp[13];
      const saved = buildSaveSnapshot();
      applySaveSnapshot(saved);
      return {
        hp, restoredHp:GameState.flags.nangyaPalisadeHp[13],
        current:MapView.controlledUnitId, position:MapView.npcPos('odon'),
        hud:document.getElementById('hud-army').textContent,
        playerStayed: before.x === MapView.playerPos.x && before.y === MapView.playerPos.y,
        moved:pos.x !== 13 || pos.y !== 12,
      };
    });
    assert(restored.hp > 0 && restored.hp < 3000);
    assert.equal(restored.restoredHp, restored.hp);
    assert.equal(restored.current, 'odon');
    assert.deepEqual(restored.position, { x:13, y:12 });
    assert.match(restored.hud, /^오돈군/);
    assert(restored.playerStayed && restored.moved);

    await page.evaluate(() => {
      GameState.army.troop = 0;
      checkNangyaBattle();
      [...document.querySelectorAll('#choice-buttons button')]
        .find(button=>button.textContent==='출진 전으로 돌아간다').click();
    });
    await finishOpening();
    assert.deepEqual(await page.evaluate(() => ({
      player: playerArmies().map(army => army.commanderId),
      enemy: enemiesInScene().length,
      wall: nangyaPalisadeHp(nangyaPalisadeAt(13,13),13),
    })), {player:['jangryo','jangpae','songgwan','odon'],enemy:7,wall:3000});
    const route = await page.evaluate(async () => {
      endWarInitiative();
      for (const id of MapView.liveNpcIds) MapView.removeNpc(id);
      MapView.setPlayerPos(13,11);
      const moveIppung = async budget => {
        MapView.removeNpc('ipung');
        MapView.addNpc('ipung', { x:13, y:14 });
        await new Promise(resolve=>MapView.runAiTurn(resolve,['ipung'],budget));
        return MapView.npcPos('ipung');
      };
      const around = await moveIppung(8);
      GameState.flags.nangyaPalisadeHp = {13:0};
      const through = await moveIppung(1);
      return {around,through};
    });
    assert.equal(route.around.y,12);
    assert.deepEqual(route.through,{ x:13, y:13 });
    assert.deepEqual(errors, []);
    console.log('낭야 편성·저장 복원, 오돈군 HUD, 목책 피해 복원, 패배 후 재출진 및 목책 AI 경로 확인');
  } finally {
    await browser.close();
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
