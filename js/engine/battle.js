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
      evasionBuff: 0, // 선풍참류 - 다음 피격 판정에 1회만 더해지고 소모된다
      dmgReduceBuff: 0, // 철벽태세류 - 다음에 받는 피해 1회에 곱해지고 소모된다
    };
  }

  // 이 전투원이 가진 필살기 중 지금 기력으로 실제로 쓸 수 있는 것들 - 없으면
  // (필살기를 하나도 안 배웠으면) 예전처럼 기력 100%가 꽉 차야 쓰는 이름 없는
  // 범용 필살기(dealDamage의 기본값 2.3배) 하나만 있는 것으로 취급한다.
  function skillPoolOf(actor) {
    return (actor.data.skills && actor.data.skills.length) ? actor.data.skills : [];
  }
  function affordableSkills(actor) {
    return skillPoolOf(actor).filter((id) => SKILL_POOL[id] && actor.gauge >= SKILL_POOL[id].cost);
  }
  function cheapestSkillCost(actor) {
    const pool = skillPoolOf(actor);
    if (!pool.length) return 100;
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
    const bonus = defender.evasionBuff || 0;
    if (bonus) defender.evasionBuff = 0;
    const chance = Math.max(0, Math.min(90, (defender.data.stats.spd - attacker.data.stats.spd) * 0.3 + 5 + bonus));
    return Math.random() * 100 < chance;
  }

  // 방어 태세 시 피해 배율 - 방어 스탯 55을 기준으로 높을수록 더 막고 낮을수록 덜 막는다
  function defendMult(def) {
    return Math.min(0.70, Math.max(0.40, 0.55 - (def - 55) * 0.002));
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
    const variance = 0.85 + Math.random() * 0.3;
    let dmg = Math.round(base * mult * variance);
    if (defender.defending && mode !== 'ultimate') dmg = Math.round(dmg * defendMult(defender.data.stats.def));
    // 철벽태세류로 걸린 dmgReduceBuff는 이 히트가 필살공격이든 일반공격이든
    // 상관없이 다음 피격 1회에 그대로 적용되고 소모된다.
    if (defender.dmgReduceBuff) {
      dmg = Math.round(dmg * (1 - defender.dmgReduceBuff));
      defender.dmgReduceBuff = 0;
    }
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
    if (action === 'attack') {
      actor.gauge += 10;
      dealDamage(actor, opponent, 'attack');
    } else if (action === 'defend') {
      actor.gauge += 30;
    } else if (action === 'skill') {
      actor.gauge += 15;
      const heal = Math.round(actor.maxHp * 0.05);
      actor.hp = Math.min(actor.maxHp, actor.hp + heal);
      log(`${actor.data.name}이(가) 특기를 사용해 숨을 골랐다. (HP +${heal})`);
      BattleEvents.emit('special', { side, actorId: actor.data.id, heal });
    } else if (action === 'ultimate') {
      // 플레이어는 openSkillMenu에서 이미 감당 가능한 필살기만 골라 skillId로
      // 넘겨준다 - 적은 skillId 없이 들어오므로 지금 감당되는 것 중 무작위로
      // 하나 고른다(감당되는 게 하나도 없으면(필살기를 안 배운 적) 기존처럼
      // 이름 없는 범용 필살기를 100% 기력으로 쓴다).
      const pick = skillId || affordableSkills(actor)[Math.floor(Math.random() * affordableSkills(actor).length)] || null;
      const skillDef = pick ? SKILL_POOL[pick] : null;
      actor.gauge = Math.max(0, actor.gauge - (skillDef ? skillDef.cost : 100));
      BattleEvents.emit('ultimateStart', { side, actorId: actor.data.id, skillName: skillDef ? skillDef.name : '필살공격' });
      dealDamage(actor, opponent, 'ultimate', skillDef);
    }
  }

  function enemyChoose() {
    if (e.gauge >= cheapestSkillCost(e) && Math.random() < 0.6) return 'ultimate';
    if (e.hp / e.maxHp < 0.3 && Math.random() < 0.5) return 'defend';
    const r = Math.random();
    if (r < 0.65) return 'attack';
    if (r < 0.85) return 'skill';
    return 'defend';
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
    const eAction = enemyChoose();
    // 전광석화(forceFirst) 판정을 위해 적이 이번에 실제로 쓸 필살기를 미리
    // 정해둔다 - actGeneric 안에서 그때그때 무작위로 고르면 아직 행동 순서를
    // 정하기 전인 지금 시점엔 뭘 쓸지 알 수 없다.
    const eSkillId = eAction === 'ultimate'
      ? (affordableSkills(e)[Math.floor(Math.random() * affordableSkills(e).length)] || null)
      : null;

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

  function start(opts) {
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
    locked = exhibition;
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
  }

  async function showExhibition(opts) {
    start({ ...opts, exhibition: true });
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
    affordableSkills(p).slice(0, 4).forEach((id) => {
      const def = SKILL_POOL[id];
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
    if (exhibition || !btn || btn.disabled) return;
    if (btn.dataset.action === 'ultimate') { openSkillMenu(); return; }
    resolveRound(btn.dataset.action);
  });

  const KEY_ACTION = { '1': 'attack', '2': 'defend', '3': 'skill', '4': 'ultimate' };
  window.addEventListener('keydown', (ev) => {
    if (exhibition || screen.classList.contains('hidden')) return;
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

  return { start, showExhibition, maxHP };
})();
