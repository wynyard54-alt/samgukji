const Battle = (function () {
  const screen = document.getElementById('battle-screen');
  const logEl = document.getElementById('battle-log');
  const actionsEl = document.getElementById('battle-actions');

  const pPortrait = document.getElementById('battle-p-portrait');
  const pName = document.getElementById('battle-p-name');
  const pHpFill = document.getElementById('battle-p-hpfill');
  const pHpText = document.getElementById('battle-p-hptext');
  const pGaugeFill = document.getElementById('battle-p-gaugefill');

  const ePortrait = document.getElementById('battle-e-portrait');
  const eName = document.getElementById('battle-e-name');
  const eHpFill = document.getElementById('battle-e-hpfill');
  const eHpText = document.getElementById('battle-e-hptext');
  const eGaugeFill = document.getElementById('battle-e-gaugefill');

  let safeRetreatAt, safeRetreating;
  let p, e, round, maxRounds, retreatAt, onEnd, locked, exhibition, resultLabel;

  function maxHP(stats) { return Math.round(60 + stats.def * 2); }

  function initFighter(charData, startHp) {
    const mh = maxHP(charData.stats);
    return {
      data: charData,
      hp: startHp != null ? Math.max(0, Math.min(mh, startHp)) : mh,
      maxHp: mh,
      gauge: 0,
      defending: false,
      passiveStreak: 0,
      evasionBuff: 0, // 선풍참류 - 다음 피격 판정에 1회만 더해지고 소모된다
      dmgReduceBuff: 0, // 철벽태세류 - 다음에 받는 피해 1회에 곱해지고 소모된다
    };
  }

  // 명시적으로 빈 목록을 받은 장수는 기본 필살기가 없다.
  // 등급표 밖의 기존 NPC는 기력 100의 범용 필살기를 계속 쓸 수 있다.
  function skillPoolOf(actor) {
    return actor.data.skills || [];
  }
  function affordableSkills(actor) {
    return skillPoolOf(actor).filter((id) => SKILL_POOL[id] && actor.gauge >= SKILL_POOL[id].cost);
  }
  function cheapestSkillCost(actor) {
    const pool = skillPoolOf(actor);
    if (!pool.length) return actor.data.skills ? Infinity : 100;
    return Math.min(...pool.map((id) => (SKILL_POOL[id] ? SKILL_POOL[id].cost : 100)));
  }

  function log(msg) {
    const li = document.createElement('div');
    li.textContent = msg;
    logEl.appendChild(li);
    logEl.scrollTop = logEl.scrollHeight;
    while (logEl.children.length > 40) logEl.removeChild(logEl.firstChild);
  }

  function render() {
    pName.textContent = p.data.name;
    renderPortrait(pPortrait, p.data);
    pHpFill.style.width = Math.max(0, (p.hp / p.maxHp) * 100) + '%';
    pHpText.textContent = `${Math.max(0, p.hp)} / ${p.maxHp}`;
    pGaugeFill.style.width = Math.min(100, p.gauge) + '%';

    eName.textContent = e.data.name;
    renderPortrait(ePortrait, e.data);
    eHpFill.style.width = Math.max(0, (e.hp / e.maxHp) * 100) + '%';
    eHpText.textContent = `${Math.max(0, e.hp)} / ${e.maxHp}`;
    eGaugeFill.style.width = Math.min(100, e.gauge) + '%';

    const pThreshold = cheapestSkillCost(p);
    document.getElementById('btn-ultimate').disabled = p.gauge < pThreshold || locked;
    document.getElementById('btn-ultimate').textContent =
      p.gauge >= pThreshold ? '필살공격 선택 (4)' : `필살공격 (기력 ${Math.floor(p.gauge)}%) (4)`;

    if (!locked) {
      const attackBtn = actionsEl.querySelector('[data-action="attack"]');
      if (attackBtn) attackBtn.focus();
    }
  }

  function renderPortrait(el, data) {
    const available = ['gwanwoo','jangbi','yubi','hwaung','yeopo','jangryo'];
    if (available.includes(data.id)) {
      el.style.background = `#201b16 url("assets/ui/portrait_${data.id}.png") center 18% / cover no-repeat`;
      el.textContent = '';
    } else {
      el.style.background = colorFor(data.id);
      el.textContent = data.name[0];
    }
  }

  // renderPortrait의 available 목록(초상화 이미지가 있는 인물)에 없는
  // id에만 호출되므로, gwanwoo/jangbi 전용 팔레트를 따로 둘 필요가 없다.
  function colorFor(id) {
    let h = 0;
    for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 360;
    return `hsl(${h},45%,38%)`;
  }

  // 선풍참류로 쌓인 evasionBuff(%p)는 그 다음 피격 판정 딱 한 번에만 더해지고
  // 결과(회피 성공/실패)와 무관하게 그 자리에서 소모된다.
  function evasionRoll(defender, attacker) {
    const chance = evasionChance(defender, attacker);
    defender.evasionBuff = 0;
    return Math.random() < chance;
  }

  function evasionChance(defender, attacker) {
    const chance = (defender.data.stats.spd - attacker.data.stats.spd) * 0.3 + 5 + defender.evasionBuff;
    return Math.max(0, Math.min(90, chance)) / 100;
  }

  // 방어 태세 시 피해 배율 - 방어 스탯 55을 기준으로 높을수록 더 막고 낮을수록 덜 막는다
  function defendMult(def) {
    return Math.min(0.70, Math.max(0.40, 0.55 - (def - 55) * 0.002));
  }

  function damageFor(attacker, defender, mode, skillDef, variance = 1, guarding = false) {
    const ignoreDef = mode === 'ultimate' && skillDef && skillDef.ignoreDef;
    let base = attacker.data.stats.atk * 0.6 - (ignoreDef ? 0 : defender.data.stats.def * 0.3);
    base = Math.max(attacker.data.stats.atk * 0.2, base);
    const normalAttackMult = 1.3;
    let mult = mode === 'ultimate' && !skillDef ? 2.3 : normalAttackMult;
    // 맹호격(자신 체력 기준)/갈기갈기(상대 체력 기준)처럼 조건부로 배율이
    // 바뀌는 필살기 - 조건 충족시 dmgMult 대신 condMult를 그대로 쓴다.
    if (mode === 'ultimate' && skillDef) {
      const subject = skillDef.condType === 'selfHp' ? attacker : defender;
      const conditionMet = skillDef.condType && subject.hp / subject.maxHp <= skillDef.condPct;
      mult *= conditionMet ? skillDef.condMult : skillDef.dmgMult;
    }
    let damage = Math.round(base * mult * variance);
    if (guarding && !ignoreDef) damage = Math.round(damage * defendMult(defender.data.stats.def));
    return Math.round(damage * (1 - defender.dmgReduceBuff));
  }

  function dealDamage(attacker, defender, mode, skillDef, scriptedDodge) {
    const side = attacker === p ? 'player' : 'enemy';
    const oppSide = side === 'player' ? 'enemy' : 'player';

    if (mode === 'attack' && (scriptedDodge ?? evasionRoll(defender, attacker))) {
      log(`${defender.data.name}이(가) ${attacker.data.name}의 공격을 회피했다!`);
      BattleEvents.emit('dodge', {
        attackerSide: side, defenderSide: oppSide,
        attackerId: attacker.data.id, defenderId: defender.data.id,
      });
      return;
    }
    const dmg = damageFor(attacker, defender, mode, skillDef, 0.85 + Math.random() * 0.3, defender.defending);
    defender.dmgReduceBuff = 0;
    if (safeRetreatAt && defender.hp - dmg <= defender.maxHp * safeRetreatAt) {
      safeRetreating = defender === p ? 'lose' : 'win';
      log(`${defender.data.name}이(가) 마지막 일격을 피하고 퇴각했다!`);
      BattleEvents.emit('dodge', {attackerSide:side, defenderSide:oppSide,
        attackerId:attacker.data.id, defenderId:defender.data.id});
      return;
    }
    defender.hp -= dmg;

    let extra = '';
    if (mode === 'ultimate' && skillDef) {
      if (skillDef.healSelfPct) {
        attacker.hp = Math.min(attacker.maxHp, attacker.hp + Math.round(attacker.maxHp * skillDef.healSelfPct));
        extra = ' (체력 회복!)';
      }
      if (skillDef.healFromDmgPct) {
        attacker.hp = Math.min(attacker.maxHp, attacker.hp + Math.round(dmg * skillDef.healFromDmgPct));
        extra = ' (체력 회복!)';
      }
      if (skillDef.selfCostPct) {
        attacker.hp = Math.max(1, attacker.hp - Math.round(attacker.hp * skillDef.selfCostPct));
        extra = ' (반동으로 체력 소모)';
      }
      if (skillDef.drainGaugePct) {
        defender.gauge = Math.max(0, defender.gauge - skillDef.drainGaugePct);
        extra += ' (상대 기력 감소!)';
      }
      if (skillDef.nextEvasionBonus) attacker.evasionBuff = skillDef.nextEvasionBonus;
      if (skillDef.nextDmgReducePct) attacker.dmgReduceBuff = skillDef.nextDmgReducePct;
    }

    const skillName = mode === 'ultimate' ? (skillDef ? skillDef.name : '필살공격') : null;
    log(mode === 'ultimate'
      ? `${attacker.data.name}의 필살공격 【${skillName}】! ${defender.data.name}에게 ${dmg} 피해!${extra}`
      : `${attacker.data.name}의 공격! ${defender.data.name}에게 ${dmg} 피해.`);
    BattleEvents.emit('hit', {
      attackerSide: side, defenderSide: oppSide,
      attackerId: attacker.data.id, defenderId: defender.data.id,
      damage: dmg, isUltimate: mode === 'ultimate', skillName,
    });
  }

  function actGeneric(actor, opponent, action, skillId) {
    if (actor.hp <= 0) return;
    const side = actor === p ? 'player' : 'enemy';
    const cost = skillId ? SKILL_POOL[skillId].cost : 100;
    if (action === 'ultimate' && actor.gauge < cost) {
      log(`${actor.data.name}의 기력이 부족해 일반 공격으로 바꿨다.`);
      action = 'attack';
    }
    if (action === 'attack') {
      actor.gauge += 10;
      dealDamage(actor, opponent, 'attack');
    } else if (action === 'defend') {
      actor.gauge += 30;
    } else if (action === 'skill') {
      actor.gauge += 15;
      const heal = Math.min(actor.maxHp - actor.hp, Math.round(actor.maxHp * 0.10));
      actor.hp += heal;
      log(`${actor.data.name}이(가) 숨을 골라 체력을 회복했다. (HP +${heal})`);
      BattleEvents.emit('special', { side, actorId: actor.data.id, heal });
    } else if (action === 'ultimate') {
      const skillDef = skillId ? SKILL_POOL[skillId] : null;
      actor.gauge = Math.max(0, actor.gauge - cost);
      BattleEvents.emit('ultimateStart', { side, actorId: actor.data.id, skillName: skillDef ? skillDef.name : '필살공격' });
      dealDamage(actor, opponent, 'ultimate', skillDef);
    }
  }

  function readyUltimates(actor) {
    const ids = affordableSkills(actor);
    return !actor.data.skills && actor.gauge >= 100 ? [null] : ids;
  }

  function enemyChoose() {
    if (e.data.id === 'deungmu') return {action:'attack'};

    const first = e.data.stats.spd > p.data.stats.spd;
    const strike = damageFor(e, p, 'attack');
    const playerStrike = damageFor(p, e, 'attack');
    const playerSkills = readyUltimates(p).map(id => SKILL_POOL[id]);
    const guardedStrike = damageFor(p, e, 'attack', null, 1, true);
    const threat = Math.max(playerStrike, ...playerSkills.map(skill => damageFor(p, e, 'ultimate', skill)));
    const guardedThreat = Math.max(guardedStrike,
      ...playerSkills.map(skill => damageFor(p, e, 'ultimate', skill, 1, true)));
    const incoming = threat > playerStrike ? (playerStrike + threat) / 2 : playerStrike;
    const guardSaving = incoming - (threat > playerStrike ? (guardedStrike + guardedThreat) / 2 : guardedStrike);
    const heal = Math.min(e.maxHp - e.hp, Math.round(e.maxHp * 0.10));
    const urgency = e.hp <= threat * 1.15 ? 1.5 : 1;
    const fatalPenalty = (damage, hp = e.hp) => damage >= hp ? strike * .9 : 0;
    const gaugeValue = gain => {
      const needed = Math.max(0, cheapestSkillCost(e) - e.gauge);
      if (!Number.isFinite(needed)) return 0;
      const unlock = needed > 0 && gain >= needed ? strike * .24 : 0;
      return Math.min(needed, gain) * strike / 75 + unlock;
    };
    const playerCanLead = !first || playerSkills.some(skill => skill?.forceFirst);
    const targetEvasion = evasionChance(p, e);
    if (!playerCanLead && targetEvasion <= .1 && damageFor(e, p, 'attack', null, .85) >= p.hp) {
      return {action:'attack'};
    }
    const finishValue = (damage, leads) => damage >= p.hp
      ? strike * (leads ? 2.5 : e.hp > threat ? 1.5 : .5)
      : 0;
    const actions = [
      {action:'attack', score:(strike + finishValue(strike, !playerCanLead)) * (1 - targetEvasion)
        + gaugeValue(10) - fatalPenalty(threat) * (playerCanLead ? 1 : .4)},
    ];
    if (heal > 0 && e.passiveStreak < 2) actions.push({action:'skill', score:heal * urgency + gaugeValue(15)
      - fatalPenalty(threat, playerCanLead ? e.hp : e.hp + heal) - (incoming < heal ? strike * .15 : 0)});

    for (const skillId of readyUltimates(e)) {
      const skill = SKILL_POOL[skillId];
      const damage = damageFor(e, p, 'ultimate', skill);
      const guarded = damageFor(e, p, 'ultimate', skill, 1, true);
      const leads = skill?.forceFirst ? !playerSkills.some(item => item?.forceFirst) || first : !playerCanLead;
      const sustain = Math.min(e.maxHp - e.hp,
        e.maxHp * (skill?.healSelfPct || 0) + damage * (skill?.healFromDmgPct || 0));
      const utility = sustain + (skill?.drainGaugePct ? Math.min(p.gauge, skill.drainGaugePct) * .3 : 0)
        + (skill?.nextDmgReducePct || 0) * incoming * .6
        + (skill?.nextEvasionBonus || 0) * playerStrike / 100
        - e.hp * (skill?.selfCostPct || 0);
      const finishesFirst = leads && damageFor(e, p, 'ultimate', skill, .85, true) >= p.hp;
      actions.push({action:'ultimate', skillId, finishesFirst, score:(damage * .8 + guarded * .2) + utility
        + finishValue(damage, leads) - (skill?.cost ?? 100) * strike / 140
        - (finishesFirst ? 0 : fatalPenalty(threat) * (leads ? .35 : 1))});
    }

    const canSurviveByGuarding = guardedThreat < e.hp && playerCanLead && threat >= e.hp;
    const finishers = actions.filter(move => move.finishesFirst);
    if (finishers.length) return finishers.reduce((best, move) => move.score > best.score ? move : best);
    // 방어와 회복을 번갈아 하더라도 두 합 뒤엔 공격 기회를 잡는다. 세 번째 방어는 당장 쓰러질
    // 공격을 한 합 버틸 수 있고 먼저 끝낼 필살기도 없을 때만 허용한다.
    if (e.passiveStreak < 2 || (e.passiveStreak === 2 && canSurviveByGuarding)) {
      const repetitionCost = canSurviveByGuarding ? 0 : e.passiveStreak * Math.max(5,strike*.35);
      actions.push({action:'defend', score:guardSaving * urgency + gaugeValue(30)
        - fatalPenalty(guardedThreat) - repetitionCost});
    }
    // 점수가 비슷한 수는 섞되, 확실히 유리한 수는 흔들지 않는다.
    const best = Math.max(...actions.map(move => move.score));
    const plausible = actions.filter(move => best - move.score <= Math.max(2, strike * .12));
    return plausible[Math.floor(Math.random() * plausible.length)];
  }

  function emitStatus() {
    BattleEvents.emit('hpChange', { side: 'player', actorId: p.data.id, hp: Math.max(0, p.hp), maxHp: p.maxHp });
    BattleEvents.emit('hpChange', { side: 'enemy', actorId: e.data.id, hp: Math.max(0, e.hp), maxHp: e.maxHp });
    BattleEvents.emit('gaugeChange', { side: 'player', actorId: p.data.id, gauge: Math.min(100, p.gauge) });
    BattleEvents.emit('gaugeChange', { side: 'enemy', actorId: e.data.id, gauge: Math.min(100, e.gauge) });
  }

  function resolveRound(playerAction, skillId) {
    if (locked) return;
    locked = true;
    const {action:eAction, skillId:eSkillId} = enemyChoose();
    e.passiveStreak = eAction === 'defend' || eAction === 'skill' ? e.passiveStreak + 1 : 0;

    BattleEvents.emit('actionStart', { side: 'player', action: playerAction, actorId: p.data.id });
    BattleEvents.emit('actionStart', { side: 'enemy', action: eAction, actorId: e.data.id });

    // 방어 태세는 속도와 무관하게 공격 판정 전에 발동한다.
    for (const [actor, action, side] of [[p, playerAction, 'player'], [e, eAction, 'enemy']]) {
      actor.defending = action === 'defend';
      if (!actor.defending) continue;
      log(`${actor.data.name}이(가) 방어 태세를 갖췄다.`);
      BattleEvents.emit('defend', { side, actorId: actor.data.id });
    }

    const pSkillDef = playerAction === 'ultimate' && skillId ? SKILL_POOL[skillId] : null;
    const eSkillDef = eSkillId ? SKILL_POOL[eSkillId] : null;
    const pForceFirst = !!(pSkillDef && pSkillDef.forceFirst);
    const eForceFirst = !!(eSkillDef && eSkillDef.forceFirst);
    let order;
    if (pForceFirst && !eForceFirst) order = ['p', 'e'];
    else if (eForceFirst && !pForceFirst) order = ['e', 'p'];
    else order = p.data.stats.spd >= e.data.stats.spd ? ['p', 'e'] : ['e', 'p'];
    for (const who of order) {
      if (who === 'p') { if (p.hp > 0) actGeneric(p, e, playerAction, skillId); }
      else { if (e.hp > 0) actGeneric(e, p, eAction, eSkillId); }
      if (safeRetreating || p.hp <= 0 || e.hp <= 0) break;
    }

    round++;
    const retreatReady = retreatAt != null && e.hp > 0 && e.hp <= e.maxHp * retreatAt;
    const battleEnding = safeRetreating || p.hp <= 0 || e.hp <= 0 || retreatReady || (maxRounds && round >= maxRounds);
    if (!battleEnding) locked = false; // render()가 disabled 상태를 계산하기 전에 풀어야 필살공격 버튼이 실제로 눌린다
    render();
    emitStatus();
    BattleEvents.emit('roundEnd', { round });

    if (safeRetreating) { finish(safeRetreating); return; }
    if (p.hp <= 0) { finish('lose'); return; }
    if (e.hp <= 0) { finish('win'); return; }
    if (retreatReady) { finish('retreat'); return; }
    if (maxRounds && round >= maxRounds) { finish('scripted-end'); return; }
  }

  function finish(outcome) {
    // hold: 연출 레이어가 battleEnd 리스너 안에서 동기적으로 payload.hold(ms)를
    // 늘려두면, 승리/패배 연출이 끝날 때까지 화면이 안 닫히고 기다려준다.
    // 아무도 손대지 않으면 기존과 동일하게 즉시 닫힘(hold 기본값 0).
    const payload = {
      outcome, playerId: p.data.id, enemyId: e.data.id,
      playerHp: Math.max(0, p.hp), enemyHp: Math.max(0, e.hp),
      hold: 0, exhibition, resultLabel,
    };
    BattleEvents.emit('battleEnd', payload);
    setTimeout(() => {
      screen.classList.add('hidden');
      actionsEl.classList.remove('hidden');
      const cb = onEnd;
      onEnd = null;
      if (cb) cb({ outcome, playerHp: Math.max(0, p.hp), playerMaxHp: p.maxHp });
    }, Math.max(0, payload.hold));
  }

  const art = (player,enemy)=>['assets/battle/duel_bg_hulao_v1.jpg',
    BattleVFX.artSource(player),BattleVFX.artSource(enemy)];
  function prepare(player,enemy) { SceneAssets.warm(art(player,enemy)); }

  function start(opts) {
    const pending = SceneAssets.wait(art(opts.player,opts.enemy));
    if (pending) return pending.then(()=>startReady(opts));
    startReady(opts);
  }

  function startReady(opts) {
    p = initFighter(opts.player, opts.startHp);
    e = initFighter(opts.enemy);
    round = 0;
    maxRounds = opts.maxRounds || null;
    retreatAt = opts.retreatAt || null;
    safeRetreatAt = opts.safeRetreatAt || null;
    safeRetreating = null;
    onEnd = opts.onEnd;
    exhibition = !!opts.exhibition;
    resultLabel = opts.resultLabel;
    locked = exhibition || !!opts.guide;
    actionsEl.inert = !!opts.guide;
    screen.classList.toggle('duel-guide', !!opts.guide);
    actionsEl.classList.toggle('hidden', exhibition);
    screen.classList.toggle('night-duel', !!opts.night);
    screen.classList.toggle('sopae-duel', exhibition || !!opts.night);
    logEl.replaceChildren();
    closeSkillMenu();
    screen.classList.remove('hidden');
    log(opts.goal || `— ${e.data.name}와(과)의 일기토 시작 —`);
    render();
    BattleEvents.emit('battleStart', { player: p.data, enemy: e.data, playerMaxHp: p.maxHp, enemyMaxHp: e.maxHp });
    emitStatus();
    if (opts.guide) {
      Dialogue.show(opts.guide, () => {
        delete actionsEl.dataset.guideAction;
        actionsEl.inert = false;
        screen.classList.remove('duel-guide');
        locked = false;
        render();
      }, line => {
        actionsEl.dataset.guideAction = line.action || '';
      });
    }
  }

  async function showExhibition(opts) {
    await start({ ...opts, exhibition: true });
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    await wait(1100);
    rounds: for (const dodge of opts.dodgeRounds) {
      const separateDodges = Array.isArray(dodge);
      const [enemyDodges, playerDodges] = separateDodges ? dodge : [dodge, dodge];
      const exchanges = [[p, e, enemyDodges], [e, p, playerDodges]];
      if (separateDodges && round % 2 === 1) exchanges.reverse();
      for (const [attacker, defender, evaded] of exchanges) {
        dealDamage(attacker, defender, 'attack', null, evaded);
        render();
        emitStatus();
        await wait(650);
        if (opts.stopAtHpRatio && [p,e].some(fighter => fighter.hp / fighter.maxHp <= opts.stopAtHpRatio)) break rounds;
      }
      BattleEvents.emit('roundEnd', { round: ++round });
    }
    finish('scripted-end');
  }

  const skillMenu = document.getElementById('battle-skill-menu');
  const skillList = document.getElementById('battle-skill-list');

  function openSkillMenu() {
    skillList.innerHTML = '';
    // 배운 필살기 중 지금 기력으로 실제로 쓸 수 있는 것만 보여준다 - 버튼이
    // 활성화된 시점(기력이 제일 싼 필살기의 cost 이상)이라도, 더 비싼 필살기는
    // 아직 감당이 안 될 수 있다.
    readyUltimates(p).slice(0, 4).forEach((id) => {
      const def = id ? SKILL_POOL[id] : {name:'필살공격', desc:'기력 100% 소모'};
      const btn = document.createElement('button');
      btn.innerHTML = `<strong>${def.name}</strong><span>${def.desc}</span>`;
      btn.onclick = () => { closeSkillMenu(); resolveRound('ultimate', id); };
      skillList.appendChild(btn);
    });
    skillMenu.classList.remove('hidden');
    const first = skillList.querySelector('button');
    if (first) first.focus();
  }

  function closeSkillMenu() {
    skillMenu.classList.add('hidden');
  }

  document.getElementById('battle-skill-cancel').onclick = closeSkillMenu;

  actionsEl.addEventListener('click', (ev) => {
    const btn = ev.target.closest('button');
    if (exhibition || locked || !btn || btn.disabled) return;
    if (btn.dataset.action === 'ultimate') { openSkillMenu(); return; }
    resolveRound(btn.dataset.action);
  });

  const KEY_ACTION = { '1': 'attack', '2': 'defend', '3': 'skill', '4': 'ultimate' };
  window.addEventListener('keydown', (ev) => {
    if (exhibition || locked || screen.classList.contains('hidden')) return;
    if (!skillMenu.classList.contains('hidden')) {
      if (ev.key === 'Escape') { closeSkillMenu(); return; }
      const idx = Number(ev.key) - 1;
      const buttons = skillList.querySelectorAll('button');
      if (idx >= 0 && idx < buttons.length) { ev.preventDefault(); buttons[idx].click(); }
      return;
    }
    const action = KEY_ACTION[ev.key];
    if (!action) return;
    const btn = actionsEl.querySelector(`[data-action="${action}"]`);
    if (btn && !btn.disabled) {
      ev.preventDefault();
      if (action === 'ultimate') { openSkillMenu(); } else { resolveRound(action); }
    }
  });

  return { start, showExhibition, maxHP, prepare };
})();
