const STORY = {
  intro: [
    { speaker: '관우', text: '이 어지러운 세상, 뜻을 함께할 이가 있다면 얼마나 좋겠소.', scene: 'assets/illust/dowon_market.jpg' },
    { speaker: '장비', text: '나 장익덕, 재물은 있어도 함께 큰일을 할 사람이 없어 답답했소!', scene: 'assets/illust/dowon_market.jpg' },
    { speaker: '유비', text: '나 유현덕이오. 가진 것은 없으나 한실을 다시 일으키고픈 뜻만은 크외다.', scene: 'assets/illust/dowon_market.jpg' },
    { speaker: '관우', text: '그 뜻, 나 관운장이 함께하겠소.', scene: 'assets/illust/dowon_market.jpg' },
    { speaker: '장비', text: '복숭아나무 아래서 의형제를 맺읍시다! 한날한시에 나지 못했으나, 죽을 땐 한날한시에 죽기를!', scene: 'assets/illust/dowon_market.jpg' },
    { speaker: '내레이션', text: '184년, 탁현의 어느 봄날. 세 사람은 하늘에 제를 올리고 의형제를 맺었다.', scene: 'assets/illust/dowon_oath.jpg', holdMs: 3500 },
  ],

  // 도원결의 직후 유비를 처음 찾아갔을 때 받는 첫 임무 설명.
  takhyeon_market_alarm: [
    {speaker:'장비',text:'형님, 저쪽 골목에서 사람들이 뛰어오고 있소!'},
    {speaker:'주민',text:'황건적입니다! 골목에 아직 사람들이 남아 있어요!'},
  ],
  takhyeon_market_duel: [
    {speaker:'등무',text:'이 장터는 우리가 접수했다! 목숨이 아깝거든 비켜라!'},
    {speaker:'관우',text:'백성을 괴롭히는 게 네가 하는 일이냐? 관운장이 상대해 주겠소!'},
  ],
  takhyeon_duel_guide: [
    {speaker:'마대',text:'일기토에서 공격은 피해량, 방어는 최대 체력과 받는 피해, 속도는 누가 먼저 행동하는지에 영향을 줍니다.'},
    {speaker:'마대',action:'attack',text:'공격중시는 기본 공격을 하면서 소량의 기력을 얻습니다.'},
    {speaker:'마대',action:'defend',text:'방어중시는 그 합에 받는 피해를 줄이고 다량의 기력을 얻습니다.'},
    {speaker:'마대',action:'skill',text:'회복중시는 체력을 일부 회복하면서 일정량의 기력을 얻습니다.'},
    {speaker:'마대',action:'ultimate',text:'필살공격은 기력을 소모해 강력한 공격을 펼칩니다. 필요한 기력은 기술마다 다릅니다.'},
    {speaker:'마대',text:'주군과 훈련하다 보면 능력이 성장하고, 일정 조건을 채웠을 때 새 필살기를 배울 수 있습니다.'},
    {speaker:'마대',text:'그럼 무운을 빕니다.'},
  ],
  takhyeon_market_tip: [
    {speaker:'주민',text:'장군, 덕분에 모두 무사합니다! 등무의 두목 정원지는 남동쪽 숲에 숨어 있습니다.'},
  ],
  takhyeon_market_order: [
    {speaker:'유비',text:'아우, 장터를 지켜주었구나. 정원지를 물리치면 이 고을도 한숨 돌릴 수 있겠네.'},
    {speaker:'유비',text:'은신처는 지도에 표시해 두었네. 준비가 되면 그곳으로 가세.'},
  ],

  act1_briefing: [
    { speaker: '유비', text: '아우, 왔는가.' },
    { speaker: '유비', text: '탁현에 황건적 무리가 날뛰고 있다 하네. 그 두목이 정원지라는 자라더군.' },
    { speaker: '유비', text: '아우들이 나서서 저 자를 처치해 주게.' },
  ],

  act1_report: [
    { speaker: '추정', text: '그대들의 공이 크오. 조정에 보고해 상을 내리겠소.' },
    { speaker: '유비', text: '관직보다, 이 세상을 바로잡을 힘을 얻고 싶을 뿐이오.' },
    { speaker: '내레이션', text: '황건적을 물리친 이야기가 탁현 곳곳에 퍼지면서 유비의 이름이 널리 알려졌다.' },
    { speaker: '내레이션', text: '그 소문을 들은 장정 500여 명이 유비 휘하에 들어오기를 자청했다. — 184년 여름' },
  ],

  goseung_incident: [
    { speaker: '유비', text: '한데 아직 마음을 놓기는 이르오.' },
    { speaker: '유비', text: '방금 전갈이 왔는데, 시장 한복판에 황건적 잔당 하나가 또 나타나 행패를 부리고 있다 하오.' },
    { speaker: '유비', text: '고승이라는 자라 들었소. 아우가 가서 처리해주겠소?' },
  ],

  act1_appointment: [
    { speaker: '유비', text: '두 황건적 잔당을 모두 처치했으니, 이제 이 공을 조정에 알릴 수 있겠소.' },
    { speaker: '내레이션', text: '탁현 일대의 황건적을 평정한 공으로, 유비는 안희현위에 제수되었다.' },
    { speaker: '유비', text: '아우들, 이제 안희로 떠날 준비를 하세.' },
  ],

  // 안희현위가 된 유비가 감찰관 독우에게 뇌물을 요구받고, 장비가 매질하는 사건.
  act1_dokwoo: [
    { speaker: '내레이션', text: '안희현위가 된 유비는 백성들을 잘 챙겼지만, 감찰관 독우가 뇌물을 요구하며 괴롭히기 시작했다.', scene: 'assets/illust/anhee_dokwoo.jpg?v=3' },
    { speaker: '내레이션', text: '이를 참다못한 장비가 크게 화를 내며 독우를 버드나무에 묶고 매질하였다.', scene: 'assets/illust/anhee_dokwoo.jpg?v=3' },
    { speaker: '유비', text: '놓아 주거라, 모든 것이 이 벼슬로부터 난 일이다. 차라리 내가 벼슬을 내려놓겠다.', scene: 'assets/illust/anhee_dokwoo.jpg?v=3' },
    { speaker: '장비', text: '어렵게 얻은 우리 형님 관직인데…', scene: 'assets/illust/anhee_dokwoo.jpg?v=3' },
    { speaker: '관우', text: '네 잘못이 아니다. 저런 탐관오리는 다시는 허튼짓 못하게 엄히 다스리는 게 맞다.', scene: 'assets/illust/anhee_dokwoo.jpg?v=3' },
    { speaker: '유비', text: '대주성으로 가서 우선 몸을 피하자.' },
    { speaker: '내레이션', text: '대주성으로 피신한 유비 일행은 대주 태수 유회의 병력 지원을 받아 어양으로 향했다.' },
  ],

  jangsun_call: [
    { speaker: '유우', text: '자네가 유회 태수가 보낸 원군인가?' },
    { speaker: '관우', text: '관운장이오.' },
    { speaker: '유우', text: '고작 그 정도 병력으로 어찌 10만 반군을 막는단 말이오.' },
    { speaker: '유우', text: '이 근방의 유력한 인사들을 찾아가 병사를 좀 더 모으시오. 최소 2000은 넘어야 승산이 있을 것이오.' },
    { speaker: '유우', text: '성안 왼쪽 민가에서 백성들에게 명망 높은 인재가 있다 들었소.' },
  ],

  jangsun_yubi_join: [
    { speaker: '유비', text: '유우 공에게 이야기는 들었네.' },
    { speaker: '유비', text: '나도 장비와 함께 군세를 이끌고 가겠네, 아우도 얼른 따라와 주게!' },
  ],

  jangsun_yubi_depart: [
    { speaker: '내레이션', text: '유비와 장비가 이끄는 선봉대가 먼저 말을 몰아 앞서나갔다.' },
    { speaker: '관우', text: '형님, 너무 서두르지 마십시오! 나도 뒤따르겠소!' },
  ],

  jangsun_yubi_defeat: [
    { speaker: '전령', text: '급보요! 유비 공의 선봉대가 장순의 반란군과 먼저 부딪혔으나 크게 패퇴했다 하오!' },
    { speaker: '전령', text: '유비 공께서 화살을 맞고 쓰러지셨으나, 다행히 병사들이 구해내 목숨은 건지셨다 하오.' },
    { speaker: '관우', text: '형님이…! 이제라도 서둘러야겠다.' },
  ],

  jangsun_victory: [
    { speaker: '유우', text: '그대의 공이 참으로 크네. 이 땅의 백성들이 두 발 뻗고 잘 수 있게 됐어.' },
    { speaker: '내레이션', text: '장순의 난이 평정되었다는 소식이 각지에 전해졌다.' },
  ],

  // 장순의 난 진압 직후, 별도 삽화·장면전환 없이 메시지만으로 처리하는 관직 승진.
  // 공손찬은 유우 휘하 지휘관으로 이 싸움에 함께 있었으므로, 전해들은 것이 아니라
  // 직접 지켜본 것으로 서술한다.
  jangsun_aftermath: [
    { speaker: '공손찬', text: '이 눈으로 직접 지켜보았네, 오늘 그대들의 활약을.' },
    { speaker: '공손찬', text: '독우를 매질한 죄는 내가 나서서 무마해두었네. 자네 같은 인재를 썩힐 수야 있나.' },
    { speaker: '내레이션', text: '공손찬의 천거로, 유비는 평원현령에 제수되었다.' },
  ],

  act1_forced: [
    { speaker: '내레이션', text: '어느덧 186년, 더는 지체할 수 없는 때가 되었다.' },
    { speaker: '유비', text: '아우들, 이만 이곳을 정리하고 안희로 떠나야겠소.' },
    { speaker: '내레이션', text: '황건적 잔당은 뒤이어 온 관군에 의해 소탕되었다는 소식이 전해졌다.' },
  ],

  act2_forced: [
    { speaker: '유비', text: '아우들, 더는 지체할 수 없소. 지금 당장 사수관으로 출정해야겠소!' },
  ],

  act2_call: [
    { speaker: '전령', text: '낙양에서 급보요! 하진 대장군이 살해되고, 동탁이란 자가 황제를 갈아치웠다 하오!', scene: 'assets/illust/pyeongwon_urgent.jpg' },
    { speaker: '관우', text: '나라의 근본을 뒤흔드는 자로군.', scene: 'assets/illust/pyeongwon_urgent.jpg' },
    { speaker: '전령', text: '원소를 비롯한 제후들이 토벌군을 일으켰고, 공손찬 어른도 격문을 보내셨소.', scene: 'assets/illust/pyeongwon_urgent.jpg' },
    { speaker: '장비', text: '드디어 우리도 나설 때다!', scene: 'assets/illust/pyeongwon_urgent.jpg' },
    { speaker: '내레이션', text: '유비 삼형제는 공손찬의 깃발 아래 반동탁 연합에 합류했다. — 189~190년' },
  ],

  sasugwan_pre: [
    { speaker: '내레이션', text: '사수관. 동탁의 맹장 화웅이 제후군을 연파하며 기세등등해 있었다.' },
    { speaker: '화웅', text: '이런 촌뜨기들까지 나선단 말이냐? 목이나 내놓아라!' },
    { speaker: '관우', text: '말이 많구나. 술 한 잔 데워질 시간이면 충분하다.' },
  ],
  sasugwan_post: [
    { speaker: '내레이션', text: '관우가 돌아왔을 때, 조조가 데워준 술은 아직 따뜻했다.', scene: 'assets/illust/sasugwan_victory.jpg' },
    { speaker: '장비', text: '형님, 정말 술이 식기도 전에 돌아오셨소!', scene: 'assets/illust/sasugwan_victory.jpg' },
    { speaker: '내레이션', text: '관우가 화웅의 목을 장막 앞에 내려놓자, 좌중이 찬물을 끼얹은 듯 조용해졌다.', scene: 'assets/illust/sasugwan_victory.jpg' },
    { speaker: '조조', text: '하하! 내 사람 보는 눈이 틀리지 않았소!', scene: 'assets/illust/sasugwan_victory.jpg' },
    { speaker: '내레이션', text: '원술은 아무 말도 하지 못한 채 낯빛만 붉어졌다.', scene: 'assets/illust/sasugwan_victory.jpg' },
  ],

  camp_arrive: [
    { speaker: '내레이션', text: '유비 삼형제는 공손찬의 깃발 아래 낙양 인근 반동탁연합 진영에 도착했다.' },
    { speaker: '공손찬', text: '자, 원소 어른께 인사드리세. 이들이 내가 말한 현덕의 아우들이오.' },
    { speaker: '원소', text: '흠, 이름 없는 의용군이라… 두고 보겠소.' },
  ],
  camp_songgyeon_battle: [
    { speaker: '내레이션', text: '손견이 선봉을 자원해 사수관으로 나섰으나, 동탁의 맹장 화웅에게 크게 밀리고 있다는 전갈이 왔다.' },
    { speaker: '손견', text: '크윽… 이 화웅이란 놈, 보통내기가 아니구나!' },
    { speaker: '원소', text: '손견 공이 밀릴 정도라니… 누가 나가 저 화웅을 처치하겠소?', scene: 'assets/illust/sasugwan_pledge.jpg' },
    { speaker: '내레이션', text: '원소 휘하의 장수 유섭이 자신 있게 나섰다.', scene: 'assets/illust/sasugwan_pledge.jpg' },
    { speaker: '유섭', text: '제가 나가 화웅의 목을 베어오겠습니다!', scene: 'assets/illust/sasugwan_pledge.jpg' },
    { speaker: '내레이션', text: '그러나 유섭은 화웅과 몇 합 겨루지도 못하고 목숨을 잃고 말았다.', scene: 'assets/illust/sasugwan_pledge.jpg' },
    { speaker: '한복', text: '제 상장 반봉이라면 화웅을 이길 수 있을 것입니다!', scene: 'assets/illust/sasugwan_pledge.jpg' },
    { speaker: '내레이션', text: '반봉이 도끼를 들고 나섰지만, 그 역시 화웅의 상대가 되지 못했다.', scene: 'assets/illust/sasugwan_pledge.jpg' },
    { speaker: '원소', text: '허어… 내 아끼는 장수 안량과 문추가 이 자리에 없는 것이 참으로 안타깝구나!', scene: 'assets/illust/sasugwan_pledge.jpg' },
    { speaker: '내레이션', text: '장막 안이 무겁게 가라앉았다. 아무도 선뜻 나서지 못했다.', scene: 'assets/illust/sasugwan_pledge.jpg' },
    { speaker: '관우', text: '제가 나가 화웅의 목을 베어 바치겠습니다.', scene: 'assets/illust/sasugwan_pledge.jpg' },
  ],
  camp_gwanwoo_volunteer: [
    { speaker: '원술', text: '네놈은 뭐하는 자이기에 감히 나선단 말이냐?', scene: 'assets/illust/sasugwan_pledge.jpg' },
    { speaker: '공손찬', text: '제 아우 되는 사람으로, 마궁수 관우라 하오.', scene: 'assets/illust/sasugwan_pledge.jpg' },
    { speaker: '원술', text: '흥, 겨우 활 쏘는 병졸 주제에! 저놈을 당장 끌어내라!', scene: 'assets/illust/sasugwan_pledge.jpg' },
    { speaker: '조조', text: '잠깐! 이 사람의 생김새가 예사롭지 않은데, 화웅이 이 사람의 신분을 물어보기야 하겠소? 한번 내보내 봅시다.', scene: 'assets/illust/sasugwan_pledge.jpg' },
    { speaker: '원소', text: '말단 궁수를 내보냈다가 화웅에게 비웃음만 사면 어찌하오?', scene: 'assets/illust/sasugwan_pledge.jpg' },
    { speaker: '조조', text: '이 사람의 기개를 보니 범상치 않소. 만약 이기지 못하거든, 그때 책망해도 늦지 않을 것이오.', scene: 'assets/illust/sasugwan_pledge.jpg' },
    { speaker: '내레이션', text: '조조가 손수 데운 술 한 잔을 관우에게 건넸다.', scene: 'assets/illust/sasugwan_pledge.jpg' },
    { speaker: '조조', text: '우선 이 술 한 잔 들고 나가시게.', scene: 'assets/illust/sasugwan_pledge.jpg' },
    { speaker: '관우', text: '술은 잠시 두십시오. 다녀와서 마시겠습니다.', scene: 'assets/illust/sasugwan_pledge.jpg' },
  ],

  warmap_intro: [
    { speaker: '내레이션', text: '사수관이 뚫리자 동탁군은 호로관으로 물러나 진을 쳤다. 제후 연합군도 뒤이어 진격했다.' },
    { speaker: '관우', text: '아직 끝나지 않았다. 호로관까지 밀어붙인다!' },
  ],
  warmap_yeopo_taunt: [
    { speaker: '여포', text: '흥, 사수관 하나 넘었다고 우쭐대지 마라! 이 여포가 살아있는 한 호로관은 못 넘는다!' },
  ],
  warmap_jangbi_out: [
    { speaker: '장비', text: '내가 먼저 붙어보겠소!' },
    { speaker: '내레이션', text: '장비가 장팔사모를 들고 여포에게 달려들었다.' },
  ],
  warmap_jangbi_push: [
    { speaker: '내레이션', text: '몇 합 겨루지도 못하고 장비가 밀리기 시작했다.' },
    { speaker: '관우', text: '(장비와 이 정도로 호각을 이루는 장수가 있다니…!)' },
  ],
  warmap_yubi_assist: [
    { speaker: '유비', text: '아우 혼자 두어선 안 되겠소, 나도 돕겠소!' },
  ],
  warmap_yeopo_defeat: [
    { speaker: '내레이션', text: '여포의 창끝이 매섭게 파고들었다. 도저히 버텨낼 수 없었다.' },
    { speaker: '내레이션', text: '유비군은 크게 밀려나 호로관 앞에서 물러섰다.' },
  ],
  warmap_yeopo_flee: [
    { speaker: '여포', text: '흥, 오늘은 이만하지. 다음에 또 보자!', scene: 'assets/illust/hogwan_yeopo_retreat.jpg' },
    { speaker: '내레이션', text: '여포는 방천화극을 거두고 관 안으로 사라졌다. 호로관에서 삼형제가 여포를 물리쳤다는 이야기는 제후들의 진영에 퍼졌다.', scene: 'assets/illust/hogwan_yeopo_retreat.jpg', holdMs: 4000 },
    { speaker: '내레이션', text: '여포가 물러나자 제후들의 군세가 호로관 앞에 다시 모였다.', scene: 'assets/illust/worldmap.jpg', coalitionBeat:0 },
    { speaker: '내레이션', text: '제후 연합군은 마침내 낙양에 들어섰다. 동탁은 황제를 데리고 이미 장안으로 떠났고, 불탄 도성에는 잿더미만 남아 있었다.', scene: 'assets/illust/worldmap.jpg', coalitionBeat:1 },
    { speaker: '내레이션', text: '낙양에 이른 뒤 제후들의 뜻은 갈라졌다. 연합군은 흩어지고, 제후들은 저마다 자기 땅으로 돌아갔다.', scene: 'assets/illust/worldmap.jpg', coalitionBeat:2 },
    { speaker: '내레이션', text: '한 깃발 아래 모였던 제후들은 이제 저마다 다른 꿈을 꾸었다. 각자의 땅에서 군사를 모으고 세력을 키우니, 천하의 패권을 다투는 군웅할거의 시대가 열렸다.', scene: 'assets/illust/worldmap.jpg', coalitionBeat:3, holdMs: 5200 },
  ],
  // ---- 챕터2 (관우) : 서주 - 삼양서주 [장면1] ----
  // 정사와 연의가 갈리는 지점부터는 이후 쭉 연의를 기준으로 삼는다.
  // 삽화가 화면을 가리는 동안 자연스럽게 담현(서주) 지도로 넘어가므로,
  // 이어지는 seoju_wall_standoff_intro에는 별도 화면전환 연출이 없어도 된다.
  seoju_urgent_call: [
    { speaker: '내레이션', text: '미축은 황건적으로부터 북해태수 공융을 도우러 온 유비를 만난다.', scene: 'assets/illust/seoju_urgent.jpg' },
    { speaker: '미축', text: '유비 장군님… 제발 서주를 도와주십시오!', scene: 'assets/illust/seoju_urgent.jpg' },
    { speaker: '유비', text: '(서신을 펼쳐 읽는다) …조조가 부친의 원수를 갚는다며 서주를 침공했다는구나.', scene: 'assets/illust/seoju_urgent.jpg' },
    { speaker: '유비', text: '도겸 어른께서 오해를 받고 계시다니, 제가 도와드리겠습니다.', scene: 'assets/illust/seoju_urgent.jpg' },
    { speaker: '미축', text: '‘조조와 적이 되는 것을 마다 않고 우리 서주를 도와주신다니!’', scene: 'assets/illust/seoju_urgent.jpg' },
  ],

  // 도착과 동시에 카메라가 조조 군세 쪽으로 올라가며 3초간 비춰준다
  // (holdMs로 자동 진행 - main.js에서 이 대사와 함께 panCameraTo를 건다).
  seoju_wall_standoff_intro: [
    { speaker: '내레이션', text: '유비 삼형제는 공손찬에게 빌린 병사를 이끌고 조운과 함께 서주 담현에 다다랐다. 성 밖은 이미 조조군에 포위되어 있었다.', holdMs: 3000 },
  ],

  // 연의에서는 대치만 하다 끝나지 않는다 - 성미 급한 장비가 우금과 붙어
  // 가볍게 물리친다. 이 대사 다음에 실제 일기토(장비 vs 우금)가 재생되고,
  // 승리하면 seoju_wall_standoff_result로 이어진다. 그 뒤로도 아직 성벽
  // 밖(카메라도 조조 진영 쪽)이고, 다음 배열(seoju_wall_standoff_city)부터
  // 성 안으로 들어간 뒤라 main.js에서 그 사이에 플레이어를 성문 쪽으로
  // 옮기고 카메라도 되돌린다.
  seoju_wall_standoff_pre: [
    { speaker: '관우', text: '저것이 조조의 군세입니까…! 듣던 것보다 훨씬 많군요.' },
    { speaker: '장비', text: '치, 숫자만 많으면 다냐! 한번 붙어보자고! 이몸이 나가신다!' },
  ],
  seoju_wall_standoff_result: [
    { speaker: '내레이션', text: '조조군에서 우금이 나섰지만 장비의 적수는 되지 못했다.' },
  ],

  // 성 안으로 들어간 뒤, 도겸과 만나 편지를 보내기로 한다.
  seoju_wall_standoff_city: [
    { speaker: '도겸', text: '힘든 길을 와 주셨군요. 참으로 고맙소, 이 늙은 몸으로는 도저히 감당이 안 되는구려.' },
    { speaker: '유비', text: '인사올립니다, 도겸님. 우선 조조에게 편지를 보내 싸움을 멈추자고 설득해 보겠습니다.' },
    { speaker: '도겸', text: '그렇게만 된다면 더 바랄 게 없습니다.' },
    { speaker: '도겸', text: '…유비는 참 영웅이다. 저런 사람이 서주를 맡아준다면 걱정이 없을 텐데…' },
  ],

  // 연의 원문 그대로: 조조는 편지를 읽고 크게 노하지만, 곽가가 저들을
  // 방심케 한 뒤 치자고 진언한다. 그 직후 연주 급보가 날아들자, 곽가는
  // 다시 "이 기회에 유비에게 인심이나 쓰는 셈 치고 물러나자"고 권해
  // 조조가 그 말을 따른다 - 편지는 명분일 뿐, 실제로 물러나는 이유는
  // 어디까지나 연주(복양)를 잃을 위기 때문이다.
  puyang_report_retreat: [
    { speaker: '내레이션', text: '전령이 서신을 조조에게 전했다.' },
    { speaker: '조조', text: '…뭐라? 이 유비란 자가 감히 나를 훈계하려 드는구나!' },
    { speaker: '곽가', text: '주공, 잠시 노여움을 거두십시오. 차라리 저들을 방심케 한 뒤, 그 틈을 타 성을 치는 것이 상책입니다.' },
    { speaker: '전령', text: '주공! 급보입니다! 연주의 복양에서 장막과 진궁이 여포를 끌어들여 성을 빼앗았다 하옵니다!' },
    { speaker: '조조', text: '…뭐라? 여포가? 연주를 잃으면 내 돌아갈 곳이 없어진다!' },
    { speaker: '곽가', text: '주공, 오히려 잘 되었습니다. 이 기회에 유비에게 인심이나 쓰는 셈 치고, 군을 물려 연주부터 되찾으시지요.' },
    { speaker: '조조', text: '…좋다, 그리하자. 전군, 회군한다! 서주는…다음에 다시 온다!' },
    { speaker: '내레이션', text: '조조의 대군이 썰물처럼 물러가기 시작했다.' },
    { speaker: '미축', text: '물러갑니다! 서주가…살았습니다!' },
  ],

  dogyeom_disband: [
    { speaker: '내레이션', text: '조조군이 완전히 물러가자, 도겸은 유비에게 서주를 맡기려 했다.' },
    { speaker: '도겸', text: '유 사군 덕분에 서주가 살았소. 이 은혜, 어찌 갚아야 할지 모르겠구려.' },
    { speaker: '유비', text: '당치 않습니다. 마땅히 해야 할 일을 했을 뿐입니다.' },
    { speaker: '도겸', text: '…실은 진작부터 생각해온 일이오. 이 서주, 그대가 맡아주지 않겠소?' },
    { speaker: '유비', text: '그건 안 됩니다. 제가 서주를 차지하면, 전 흑심을 품고 서주에 온 사람이 되어 버립니다.' },
    { speaker: '도겸', text: '정 그렇다면 이 늙은이의 마지막 소원이라도 들어주시오.' },
    { speaker: '도겸', text: '서주 가까운 곳에 소패라는 지역이 있습니다. 그곳에 머물며 간간이 서주를 살펴주십시오.' },
    { speaker: '내레이션', text: '유비 일행은 도겸의 청을 정중히 사양하고, 소패에 머물게 되었다.' },
    { speaker: '내레이션', text: '조운은 공손찬에게 돌아갔고, 서주를 구하러 왔던 병사 중 천 명은 유비 휘하에 남았다.' },
  ],

  // 자유탐방이 일정 기간 지나면 발동되는 도겸의 죽음과 유비의 서주 계승.
  // 삽화 한 장이 계속 화면을 덮은 채로 이어지는 하나의 연속된 장면이다.
  dogyeom_death: [
    { speaker: '내레이션', text: '서주에 자리를 잡은 지 얼마 지나지 않아, 도겸이 자리보전하고 눕고 말았다.', scene: 'assets/illust/dogyeom_deathbed.jpg' },
    { speaker: '전령', text: '유 사군! 도겸 어르신께서 위중하시다 합니다! 어서 처소로 와주십시오!', scene: 'assets/illust/dogyeom_deathbed.jpg' },
    { speaker: '내레이션', text: '유비 삼형제가 서둘러 도겸의 처소로 향했다.', scene: 'assets/illust/dogyeom_deathbed.jpg' },
    { speaker: '유비', text: '어찌 이런 일이! 괜찮으십니까?', scene: 'assets/illust/dogyeom_deathbed.jpg' },
    { speaker: '도겸', text: '…어서 오셨구려, 유 사군. 이 늙은 몸이 이제 다한 모양이오.', scene: 'assets/illust/dogyeom_deathbed.jpg' },
    { speaker: '도겸', text: '마지막으로 장군께 부탁이 있습니다. 부디 서주를 맡아주세요.', scene: 'assets/illust/dogyeom_deathbed.jpg' },
    { speaker: '유비', text: '두 아드님도 계신데 어찌 제게…', scene: 'assets/illust/dogyeom_deathbed.jpg' },
    { speaker: '도겸', text: '모두들 듣거라… 내 아들들은 재주가 모자라 서주를 다스릴 수 없다.', scene: 'assets/illust/dogyeom_deathbed.jpg' },
    { speaker: '도겸', text: '유 장군만이 서주를 맡을 분이니, 모두 유 장군을 따르거라. 내 마지막 유언이다.', scene: 'assets/illust/dogyeom_deathbed.jpg' },
    { speaker: '내레이션', text: '그 말을 끝으로, 도겸은 눈을 감았다.', scene: 'assets/illust/dogyeom_deathbed.jpg' },
    { speaker: '미축', text: '유 장군, 도겸 어른의 뜻일 뿐 아니라 서주 백만 백성이 원하고 있습니다. 부디 헤아려 주십시오.', scene: 'assets/illust/dogyeom_deathbed.jpg' },
    { speaker: '내레이션', text: '결국 유비는 오랜 고민 끝에 서주를 다스리게 되었다.' },
  ],

  // ---- 챕터2 (관우) : 하비성 관청 [장면2] ----
  // 연의 원문 기준(이호경식지계 -> 구호탄랑지계). 계책 이름 자체는 10세
  // 눈높이에 어려워 대사에는 쓰지 않고 여기 주석에만 남긴다.
  jangryo_habi_reception: [
    { focus:'yubi', speaker:'장비', text:'형님! 절대 안돼요!' },
    { focus:'yubi', speaker:'미축', text:'맞습니다. 절대 받아주면 안 됩니다.' },
    { focus:'yeopo', speaker:'여포', text:'현덕공, 정도에서도 밀려 이리 왔소. 내 군사들과 머물 곳을 청하오.' },
    { focus:'yubi', speaker:'유비', text:'지난날 여포 장군이 연주를 치셨기에 조조가 군을 돌렸소. 그 덕에 우리가 서주를 지킬 수 있었지요.' },
    { focus:'yubi', speaker:'유비', text:'소패성을 내어드리겠소. 군사들과 그곳에 머무르시오.' },
    { focus:'yeopo', speaker:'여포', text:'고맙소, 현덕공. 이 은혜는 잊지 않겠소.' },
  ],

  jangryo_sopae_arrival: [
    { speaker:'내레이션', text:'여포와 장료는 남은 군사를 이끌고 소패에 들어섰다.' },
    { speaker:'여포', text:'문원, 군사들이 쉴 곳부터 살펴보시오.' },
    { speaker:'장료', text:'알겠습니다. 성 안을 한번 둘러보겠습니다.' },
  ],

  habi_intro: [
    { speaker: '내레이션', text: '조조에게 연주 일대를 되빼앗기고, 복양과 정도에서도 패한 여포는 유비가 있는 서주로 향했다.', scene: 'assets/illust/habi_yeopo_march.jpg' },
    { speaker: '내레이션', text: '여포가 서주로 온다는 소식은 유비에게도 전해졌다.', scene: 'assets/illust/habi_yeopo_march.jpg' },
  ],

  habi_yeopo_debate: [
    { speaker: '장비', text: '형님! 절대 안돼요!' },
    { speaker: '미축', text: '맞습니다. 절대 받아주면 안됩니다.' },
  ],

  habi_yeopo_result: [
    { speaker: '유비', text: '지난날 여포가 연주를 공격해주어 우리가 서주를 지킬 수 있지 않았느냐.' },
    { speaker: '내레이션', text: '결국 유비는 여포를 맞이하여 소패성을 내어주었다.' },
    { speaker: '유비', text: '정세가 혼란하니 병력을 강화해야 한다! 성 안 사람들에게 부탁하여 병사들을 모아보자.' },
  ],

  // 조조가 헌제를 허도로 옮긴 뒤 유비를 정식 서주목에 봉하면서, 동시에
  // 은밀한 밀서로 여포를 죽이라 명한다. 연의에서는 장비가 여포 앞에서
  // 이 사실을 그냥 폭로해버리고, 유비가 밀서 자체를 보여주며 수습한다.
  habi_xuchang_intercept: [
    { speaker: '내레이션', text: '그 무렵, 조조는 황제를 허도로 모셔 조정을 손에 넣었다.' },
    { speaker: '내레이션', text: '조조는 유비와 여포가 힘을 합칠 것을 두려워했다.' },
    { speaker: '내레이션', text: '그는 유비를 정식 서주목으로 봉하게 한 뒤, 별도의 밀서를 보내 여포를 죽이라 명했다.' },
    { speaker: '장비', text: '잘됐습니다! 그 의리 없는 놈을 지금 당장 베어버리죠!' },
    { speaker: '유비', text: '아니다. 궁지에 몰려 나를 찾아온 사람을 죽이는 것은 의롭지 못하다.' },
    { speaker: '내레이션', text: '이튿날, 여포가 유비의 서주목 임명을 축하하러 찾아왔다.' },
    { speaker: '내레이션', text: '여포를 본 장비가 여포를 치려 하자, 유비는 여포를 조용히 불러 조조가 보낸 밀서를 직접 보여주었다.', scene: 'assets/illust/habi_secret_letter.jpg' },
    { speaker: '여포', text: '…조조가 우리 둘을 서로 죽이게 하려는 것이었군.', scene: 'assets/illust/habi_secret_letter.jpg' },
    { speaker: '유비', text: '안심하시오. 나는 그런 불의를 행하지 않겠소.', scene: 'assets/illust/habi_secret_letter.jpg' },
    { speaker: '여포', text: '…고맙소, 현덕 공. 이 은혜는 잊지 않겠소.', scene: 'assets/illust/habi_secret_letter.jpg' },
    { speaker: '내레이션', text: '조조는 유비를 통해 여포 제거가 실패하자, 유비에게 원술과 싸우라는 황명을 보낸다.' },
  ],

  habi_messenger_call: [
    { speaker: '전령', text: '관우 장군님! 유비님께서 회의실로 부르십니다!' },
  ],

  habi_council: [
    { speaker: '미축', text: '주공, 이것도 조조의 계책인 듯합니다.' },
    { speaker: '유비', text: '나도 그렇게 생각하네. 하지만 황명을 어길 수는 없지.' },
    { speaker: '관우', text: '출전을 준비할까요?' },
    { speaker: '장비', text: '제가 남아서 지키겠소!' },
    { speaker: '유비', text: '서주성은 우리에게 너무나 중요한 곳이다. 술을 좋아하는 네가 괜찮겠느냐?' },
    { speaker: '장비', text: '그럼 형님이 올 때까지 이번에는 절대로 술을 마시지 않겠소! 걱정마시오!' },
    { speaker: '내레이션', text: '유비는 장비에게 금주할 것을 당부하며 관우와 함께 원술 토벌에 나섰다.' },
  ],

  // ---- 챕터2 (관우) : 회남 벌판 [장면3, 원술 정벌] ----
  hoenam_intro: [
    { speaker: '내레이션', text: '유비와 관우는 대군을 이끌고 회남 벌판에 이르렀다.' },
    { speaker: '관우', text: '원술의 군세가 곳곳에 진을 치고 있습니다. 하나씩 쳐부수며 나아가겠습니다.' },
  ],

  // 기령(관우군)과 교유(유비군)를 각각 실제로 격파해야 나온다 - 두 군세
  // 모두 플레이어가 직접 편성하고 [일기토]/[전투]/[책략]으로 지휘하며,
  // 어느 쪽이 먼저 끝나든 나머지 하나까지 끝나야 이 대사로 이어진다.
  hoenam_giryeong_win: [
    { speaker: '내레이션', text: '관우가 기령의 군세를 격파하는 동안, 반대편에서는 유비의 군세가 교유의 군세를 무너뜨렸다.' },
    { speaker: '내레이션', text: '기세가 꺾인 원술은 남은 군세를 이끌고 성 안에 틀어박혀 나오지 않았다.' },
  ],

  hoenam_jangbi_arrives: [
    { speaker: '내레이션', text: '대치가 이어지던 그때, 장비가 다급히 말을 몰아 달려왔다.', scene: 'assets/illust/hoenam_jangbi_kneel.jpg' },
    { speaker: '장비', text: '형님! 관우! 큰일 났수! 하비성이… 하비성이 여포에게 넘어갔수!', scene: 'assets/illust/hoenam_jangbi_kneel.jpg' },
    { speaker: '유비', text: '…뭐라? 익덕, 그게 무슨 소리인가!', scene: 'assets/illust/hoenam_jangbi_kneel.jpg' },
    { speaker: '장비', text: '형님이 당부한 금주령을 어겼소. 조표가 성문을 열고 여포가 하비성을 차지해 버렸수다.', scene: 'assets/illust/hoenam_jangbi_kneel.jpg' },
    { speaker: '장비', text: '면목없소. 죽음으로 용서를 빌겠소.', scene: 'assets/illust/hoenam_jangbi_kneel.jpg' },
    { speaker: '유비', text: '그만하거라 장비야. 우린 같은날 죽기로 맹세한 몸 아니냐.', scene: 'assets/illust/hoenam_jangbi_kneel.jpg' },
    { speaker: '장비', text: '형님...!', scene: 'assets/illust/hoenam_jangbi_kneel.jpg' },
    { speaker: '유비', text: '…원술은 나중에 다시 도모하자. 지금은 하비로 돌아가야 한다!', scene: 'assets/illust/hoenam_jangbi_kneel.jpg' },
    { speaker: '내레이션', text: '유비 일행은 원술 정벌을 포기하고, 서둘러 하비로 발길을 돌렸다.' },
  ],

  // 유비 일행이 하비로 발길을 돌렸지만, 원술과 여포 사이의 밀약으로 앞뒤가
  // 막힌 상황을 관우가 먼저 보고한다 - 아직 화면은 회남 벌판이고, 이어서
  // main.js goGwangneungRetreat가 광릉 도주 지도로 넘겨준다.
  gwangneung_intro: [
    { speaker: '관우', text: '앞에는 원술, 뒤에는 여포입니다. 병사들이 크게 동요하고 있습니다.' },
  ],

  // 연의 12회 - 원술이 사자를 보내 여포에게 곡식·군마·금은·비단을 약속하며
  // 유비를 앞뒤로 협공하자 청하고, 여포가 이를 받아들여 고순을 보내 유비의
  // 후방을 치게 하는 장면. 관우/유비 시점이 아니라 원술-여포 진영을 비추는
  // 컷씬이다.
  gwangneung_wonsul_yeopo_deal: [
    { speaker: '내레이션', text: '한편, 원술의 사자가 은밀히 여포의 진영을 찾았다.', scene: 'assets/illust/wonsul_yeopo_deal.jpg' },
    { speaker: '원술', text: '유비를 도모해주면 곡식 5만 곡과 말 500필, 금은 1만 냥과 비단 1천 필을 보내겠다 전하라.', scene: 'assets/illust/wonsul_yeopo_deal.jpg' },
    { speaker: '여포', text: '하하, 이리 후하게 나온다면야 마다할 까닭이 없지!', scene: 'assets/illust/wonsul_yeopo_deal.jpg' },
    { speaker: '여포', text: '고순, 군사를 이끌고 가서 유비의 뒤를 쳐라.', scene: 'assets/illust/wonsul_yeopo_deal.jpg' },
    { speaker: '내레이션', text: '고순이 여포의 명을 받들어 대군을 이끌고 유비의 뒤를 노리기 시작했다.', scene: 'assets/illust/wonsul_yeopo_deal.jpg' },
  ],

  // 회수평야 탈출씬(main.js checkHoesuRetreat)에서 관우/유비 두 군세가 모두
  // 광릉行 관문에 도달하면 재생되는 승리 컷씬.
  hoesu_escape_win: [
    { speaker: '내레이션', text: '유비 일행은 마침내 추격을 뿌리치고 광릉 방면으로 무사히 빠져나갔다.' },
    { speaker: '유비', text: '다들 고생했네. 일단 몸을 추스르고 다음을 도모하세.' },
  ],

  // 연의 14회 - 원술이 유비를 아직 죽이지 못했다는 핑계로 여포와의 약조(보상)를
  // 어기고, 이에 분노한 여포를 진궁이 만류하며 "유비를 죽이지 말고 방패로
  // 삼으라" 권한다. 여포가 하비를 차지한 뒤 유비의 처자식을 돌려주고 소패에
  // 머물게 하는 것으로 이어진다 - 관우/유비 시점이 아니라 여포 진영을 비추는
  // 컷씬(gwangneung_wonsul_yeopo_deal과 같은 구성).
  hoesu_yeopo_betrayal: [
    { speaker: '내레이션', text: '한편, 하비의 여포 진영에는 원술이 보낸 답신이 도착해 있었다.', scene: 'assets/illust/hoesu_yeopo_betrayal.jpg' },
    { speaker: '원술', text: '유비를 아직 죽이지 못했다 들었소. 약조를 지키지 못했으니 보상도 없소이다.', scene: 'assets/illust/hoesu_yeopo_betrayal.jpg' },
    { speaker: '여포', text: '이런 괘씸한 놈을 보았나! 감히 나를 속이려 들어?', scene: 'assets/illust/hoesu_yeopo_betrayal.jpg' },
    { speaker: '진궁', text: '주공, 화만 내실 일이 아닙니다. 원술도 원소도 호락호락한 상대가 아니니, 차라리 유비를 살려두어 우리의 방패로 삼는 것이 낫습니다.', scene: 'assets/illust/hoesu_yeopo_betrayal.jpg' },
    { speaker: '여포', text: '방패라… 그도 그렇군. 좋다, 유비를 불러오너라.', scene: 'assets/illust/hoesu_yeopo_betrayal.jpg' },
    { speaker: '내레이션', text: '여포가 사람을 보내 유비를 불렀다.', scene: 'assets/illust/yubi_family_reunite.jpg' },
    { speaker: '여포', text: '그대의 처자식은 내가 잘 돌보고 있었소. 이제 데려가시오.', scene: 'assets/illust/yubi_family_reunite.jpg' },
    { speaker: '유비', text: '고맙소, 여 장군. 이 은혜는 잊지 않겠소.', scene: 'assets/illust/yubi_family_reunite.jpg' },
    { speaker: '여포', text: '대신 서주는 이미 내 것이 되었으니, 그대는 소패에 머물도록 하시오.', scene: 'assets/illust/yubi_family_reunite.jpg' },
    { speaker: '내레이션', text: '유비 일행은 결국 소패성에 몸을 의탁하게 되었다.', scene: 'assets/illust/yubi_family_reunite.jpg' },
  ],

  sopae_arrival: [
    { speaker: '장비', text: '다시 또 이렇게 쫓기는 신세가 되다니...' },
    { speaker: '유비', text: '그런 말 말거라. 그래도 소패에라도 머물 수 있어 다행이다. 여기서 다시 재개해보자꾸나.' },
  ],

  sopae_wonsul_report: [
    { speaker: '관우', text: '형님, 원술이 대군을 이끌고 소패성 앞까지 왔다 합니다.' },
    { speaker: '장비', text: '잘됐군! 이번에야말로 내가 싹 다 쓸어버리고 오겠수다.' },
    { speaker: '손건', text: '소패의 병력으로는 무리입니다. 여포에게 구원을 청하시지요.' },
    { speaker: '장비', text: '그 배신자에게 무슨 도움이야!' },
    { speaker: '유비', text: '지금은 백성들을 지키는 게 먼저다. 여포에게 서신을 보내게.' },
  ],

  sopae_jingung_yeopo_debate: [
    { speaker: '진궁', text: '원술은 장군께서 움직이지 않기를 바라고 양곡까지 보내왔습니다.', scene: 'assets/illust/sopae_wonmun_debate.jpg' },
    { speaker: '여포', text: '하지만 원술이 유비를 삼키면 다음은 나겠지.', scene: 'assets/illust/sopae_wonmun_debate.jpg' },
    { speaker: '진궁', text: '둘이 싸우게 두는 것도 방법입니다.', scene: 'assets/illust/sopae_wonmun_debate.jpg' },
    { speaker: '여포', text: '아니다. 어느 한쪽이 너무 커져선 안 돼. 내가 직접 가겠다.', scene: 'assets/illust/sopae_wonmun_debate.jpg' },
  ],

  sopae_giryeong_jangbi_standoff: [
    { speaker: '기령', text: '여포 장군, 원술님의 곡식을 받아놓고 어찌 유비를 돕는 것이오?' },
    { speaker: '장비', text: '시끄럽다 기령, 싸우러 왔으면 덤벼라!' },
    { speaker: '여포', text: '그만! 둘 다 멈춰보시게!' },
  ],

  // 원문사극(연의 16회) - 방천화극의 곁가지를 활로 맞혀 화친시키는 장면.
  sopae_wonmunsageuk: [
    { speaker: '여포', text: '저 원문 밖에 내 방천화극을 세워라! 기 장군, 내가 여기서 저 화극의 작은 구멍을 화살로 맞추겠소.', scene: 'assets/illust/sopae_wonmun_ready.jpg' },
    { speaker: '기령', text: '저 거리에서 말이오?', scene: 'assets/illust/sopae_wonmun_ready.jpg' },
    { speaker: '여포', text: '맞히면 하늘이 오늘 싸우지 말라는 뜻이다. 자네는 군사를 물리시오!', scene: 'assets/illust/sopae_wonmun_ready.jpg' },
    { speaker: '장비', text: '못 맞춘다면?', scene: 'assets/illust/sopae_wonmun_ready.jpg' },
    { speaker: '여포', text: '그땐 싸우든 말든 알아서 하시오!', scene: 'assets/illust/sopae_wonmun_ready.jpg' },
    { speaker: '내레이션', text: '쐐액—!', scene: 'assets/illust/sopae_wonmun_arrow.jpg', holdMs: 3000 },
    { speaker: '병사들', text: '오오오오!!!', scene: 'assets/illust/sopae_wonmun_hit.jpg', holdMs: 3000 },
    { speaker: '여포', text: '하늘의 뜻이로군.', scene: 'assets/illust/sopae_wonmun_hit.jpg' },
    { speaker: '기령', text: '……할 말이 없으니, 오늘은 물러가겠소.', scene: 'assets/illust/sopae_wonmun_hit.jpg' },
    { speaker: '여포', text: '유현덕, 내가 아니었으면 오늘 위험했을 것이오.', scene: 'assets/illust/sopae_wonmun_hit.jpg' },
    { speaker: '유비', text: '장군, 큰 은혜를 입었습니다.', scene: 'assets/illust/sopae_wonmun_hit.jpg' },
  ],

  habi_sopae_horse_report: [
    {speaker:'송헌',text:'주공! 군마 300여 필을 구해 돌아오던 중 절반을 빼앗겼습니다!'},
    {speaker:'여포',text:'어떤 놈들이 감히 내 말을 빼앗았느냐!'},
    {speaker:'위속',text:'소패의 장비가 산적으로 위장하여 저지른 일이라고 합니다.'},
    {speaker:'여포',text:'또 그놈이냐! 장료, 군사를 준비하라! 소패로 간다!'},
  ],
  nangya_epilogue: [
    {speaker:'내레이션',text:'한섬과 양봉은 원술군의 깃발을 내리고 여포에게 합류했다. 각지에서 원술의 군세가 무너졌다.',scene:'assets/illust/worldmap.jpg',nangyaBeat:'collapse',holdMs:4500},
    {speaker:'내레이션',text:'관우는 소패에서 나와 서주에서 수춘으로 이어지는 길목을 먼저 막았다.',scene:'assets/illust/worldmap.jpg',nangyaBeat:'blockade',holdMs:3900},
    {speaker:'내레이션',text:'서주에서 퇴각하던 원술군은 길목에서 관우군과 맞닥뜨렸다. 이십만 대군은 크게 무너졌고, 원술은 남은 병사를 거두어 수춘성으로 돌아갔다.',scene:'assets/illust/worldmap.jpg',nangyaBeat:'retreat',holdMs:5600},

    {speaker:'원술',text:'손책에게 원군을 청하라. 내가 군사를 내준 은혜를 기억한다면 모른 체하지는 못할 것이다.',scene:'assets/illust/shouchun_four_armies.jpg'},
    {speaker:'손책',text:'한실의 신하로서 황제를 자칭한 이를 도울 수는 없습니다. 앞으로는 장군의 명도 받들지 않겠습니다.',scene:'assets/illust/shouchun_four_armies.jpg'},
    {speaker:'내레이션',text:'원술과 결별한 손책은 강동의 군사를 이끌고 나섰다. 조조·여포·유비의 군세도 진격하여 사방에서 수춘성을 포위했다.',scene:'assets/illust/shouchun_four_armies.jpg'},
    {speaker:'내레이션',text:'원술은 수춘성에 틀어박혀 끝까지 저항했다. 교유는 하후돈과 싸우다 전사했다.',scene:'assets/illust/wonsul_shouchun_fall.jpg'},
    {speaker:'내레이션',text:'이풍·악취·양강·진기는 붙잡혀 처형되었다. 원술 휘하의 장수들은 하나둘 자취를 감췄다.',scene:'assets/illust/wonsul_shouchun_fall.jpg'},
    {speaker:'내레이션',text:'수춘성마저 잃은 원술은 남은 사람들을 이끌고 회수를 건너 피신했다.',scene:'assets/illust/wonsul_shouchun_fall.jpg'},

    {speaker:'내레이션',text:'원술을 물리친 네 세력은 군사를 거두어 각자의 땅으로 돌아갔다.',scene:'assets/illust/worldmap.jpg',nangyaBeat:'dispersal',holdMs:4100},
    {speaker:'전령',text:'원소가 북쪽의 공손찬을 치려고 군사를 일으켰습니다.',scene:'assets/illust/worldmap.jpg',nangyaBeat:'north',holdMs:3900},
    {speaker:'곽가',text:'원소의 군세가 북쪽으로 향한 지금이 기회입니다. 이 틈에 여포를 치시지요.',scene:'assets/illust/worldmap.jpg',nangyaBeat:'north_hold'},
    {speaker:'순욱',text:'소패의 유비와 뜻을 맞추십시오. 안팎에서 함께 움직이면 여포도 버티기 어려울 것입니다.',scene:'assets/illust/worldmap.jpg',nangyaBeat:'north_hold'},
    {speaker:'조조',text:'유비에게 밀서를 보내라. 함께 여포를 도모하자고 전하라.',scene:'assets/illust/worldmap.jpg',nangyaBeat:'pact',holdMs:4100},
    {speaker:'내레이션',text:'그러나 조조와 유비가 손을 잡았다는 사실이 하비의 여포에게 알려졌다.',scene:'assets/illust/worldmap.jpg',nangyaBeat:'discovery'},
    {speaker:'여포',text:'함께 원술을 물리친 게 얼마 전인데, 조조와 유비가 이제 나를 도모한다고?!',scene:'assets/illust/worldmap.jpg',nangyaBeat:'discovery_hold'},
    {speaker:'내레이션',text:'원술로부터 독립한 손책도 강동에서 독자적인 세력을 확장해 갔다.',scene:'assets/illust/worldmap.jpg',nangyaBeat:'gangdong',holdMs:4800},
    {speaker:'내레이션',text:'어제의 편이 오늘의 적이 되는 군웅의 시대. 서주에 다시 전운이 감돌았다.',scene:'assets/illust/worldmap.jpg',nangyaBeat:'discovery_hold',holdMs:7200},
  ],

  habi_sopae_victory: [
    {speaker:'여포',text:'고순은 소패를 지키도록 하라! 나머지는 하비로 돌아간다!'},
  ],
  sopae_horse_seizure: [
    { speaker:'내레이션', text:'며칠 뒤, 여포의 부장 송헌과 위속이 사들인 말 삼백여 필을 이끌고 소패 밖을 지나고 있었다.', scene:'assets/illust/sopae_horse_seizure.jpg' },
    { speaker:'송헌', text:'장비 장군, 여포 장군께 가져가는 말입니다. 고삐를 놓아주십시오.', scene:'assets/illust/sopae_horse_seizure.jpg' },
    { speaker:'관우', text:'익덕아, 놓아라. 얼마 전 여포가 우리를 도와준 일을 잊었느냐?', scene:'assets/illust/sopae_horse_seizure.jpg' },
    { speaker:'장비', text:'형님, 우리한테도 말이 필요하잖소. 절반만 데려가겠소.', scene:'assets/illust/sopae_horse_seizure.jpg' },
    { speaker:'위속', text:'송헌, 우선 장군께 알려야겠소.', scene:'assets/illust/sopae_horse_seizure.jpg' },
    { speaker:'내레이션', text:'관우가 거듭 말렸지만, 장비는 말 백오십여 필을 소패로 끌고 갔다.', scene:'assets/illust/sopae_horse_seizure.jpg' },
  ],
  sopae_yeopo_report: [
    { speaker:'여포', text:'내가 기령을 물리쳐 소패를 지켜줬거늘, 장비가 내 말을 빼앗았다고?' },
    { speaker:'진궁', text:'장군, 이대로 넘어가면 다음에도 그럴 겁니다. 직접 소패로 가시지요.' },
  ],
  sopae_siege_standoff: [
    { speaker:'내레이션', text:'여포가 군사를 이끌고 소패성을 에워쌌다. 장비는 성문 밖으로 나가 여포 앞에 섰다.', scene:'assets/illust/sopae_siege_standoff.jpg' },
    { speaker:'여포', text:'장비! 내가 너희를 구해준 것이 며칠 전인데, 이제는 내 말까지 빼앗느냐?', scene:'assets/illust/sopae_siege_standoff.jpg' },
    { speaker:'장비', text:'내가 네 말 좀 가져가니 그렇게 화가 나나? 그럼 네가 우리 형님의 서주를 빼앗은 건 어찌할 건데!', scene:'assets/illust/sopae_siege_standoff.jpg' },
    { speaker:'유비', text:'익덕아, 그만하거라!', scene:'assets/illust/sopae_siege_standoff.jpg' },
  ],
  sopae_siege_aftermath: [
    { speaker:'내레이션', text:'두 장수는 백여 합을 겨루고도 승부를 내지 못했다. 유비는 관우와 장비를 데리고 성 안으로 물러났다.' },
    { speaker:'유비', text:'말은 모두 돌려보내라. 내가 여포에게 사과하고 군사를 물려달라 청하겠다.' },
    { speaker:'내레이션', text:'여포는 잠시 물러날 생각도 했다. 그러나 진궁이 지금 군사를 거두면 유비가 다시 힘을 모을 것이라며 만류했다.' },
    { speaker:'손건', text:'주공, 고순의 군세가 남문을 치고 있습니다. 동쪽과 서쪽도 막혔습니다!' },
    { speaker:'미축', text:'허도로 가시지요. 조조라면 여포의 군사를 막을 힘이 있습니다.' },
    { speaker:'유비', text:'좋다. 오늘 밤 북문으로 나간다. 익덕이 앞길을 열어라. 내가 가족과 백성을 데리고 가겠다.' },
    { speaker:'관우', text:'형님은 먼저 가십시오. 뒤는 제가 맡겠습니다.' },
  ],
  sopae_north_gate: [
    { speaker:'장료', text:'관공, 이제 그만하시오. 더 이상의 희생은 막아야 하지 않겠소?' },
    { speaker:'관우', text:'아직 성을 빠져나가지 못한 사람들이 있소. 그들이 모두 지나갈 때까지 나는 이 길을 지킬 것이오!' },
    { speaker:'장료', text:'정녕 물러설 뜻이 없으시오? 그렇다면 어쩔 수 없군!' },
  ],
  sopae_north_gate_gwanwoo_win: [
    { speaker:'장료', text:'역시 대단한 무용이오… 내 패배를 인정하겠소.' },
    { speaker:'관우', text:'장료 장군… 다음에는 서로 칼을 겨누지 않는 자리에서 만납시다.' },
  ],
  sopae_north_gate_jangryo_win: [
    { speaker:'관우', text:'내 비록 패하였으나 이 길을 내어줄 수는 없소!' },
    { speaker:'장료', text:'이미 유비 장군은 멀리 떠났소. 관공도 어서 주군을 챙기시오. 더 이상 쫓지 않겠소.' },
    { speaker:'관우', text:'…오늘의 일은 잊지 않겠소.' },
  ],
  sopae_heodo_departure: [
    { speaker:'내레이션', text:'동이 틀 무렵, 유비 일행은 소패성을 뒤로하고 조조에게 의탁하기 위해 허도로 향했다.', scene:'assets/illust/sopae_heodo_departure.jpg' },
    { speaker:'장비', text:'형님. 제가 그 말들을 빼앗지만 않았어도… 백성들까지 이 고생을 하진 않았을 텐데요.', scene:'assets/illust/sopae_heodo_departure.jpg' },
    { speaker:'유비', text:'지난 일이다. 지금은 살아남는 게 먼저다.', scene:'assets/illust/sopae_heodo_departure.jpg' },
    { speaker:'관우', text:'형님, 뒤처졌던 사람들도 모두 따라왔습니다.', scene:'assets/illust/sopae_heodo_departure.jpg' },
    { speaker:'유비', text:'그래. 그럼 아이들 걸음에 맞춰 가자.', scene:'assets/illust/sopae_heodo_departure.jpg' },
  ],
  changan_arrival: [
    { speaker:'내레이션', text:'192년 봄, 장안. 불탄 낙양을 떠나온 사람들은 이곳에 새로 살림을 꾸렸다. 황제가 머무는 궁성은 여전히 동탁이 쥐고 있었다.' },
    { speaker:'장료', text:'장터가 다시 북적이는군. 장안 사람들은 어떻게 지내는지 들어볼까.' },
  ],
  changan_residents: {
    changan_merchant: [
      { speaker:'낙양에서 온 상인', text:'낙양에 두고 온 가게는 불탔소. 여기서 겨우 좌판을 폈는데, 동탁의 병사들이 외상으로 물건을 가져가니 장사가 되겠소?' },
      { speaker:'낙양에서 온 상인', text:'황궁에 보고 좀 해주시오. 부탁 좀 드리겠소.' },
    ],
    changan_refugee: [
      { speaker:'피란민', text:'장안까지는 왔지만, 낙양을 떠나던 날 헤어진 동생 소식은 아직도 없어요.' },
      { speaker:'장료', text:'장터에 낙양에서 온 사람들이 많더군요. 혹시 아는 사람이 있을지도 모르겠습니다.' },
      { speaker:'장료', text:'제가 한번 수소문해 보겠습니다.' },
      { speaker:'피란민', text:'정말 감사합니다, 장군.' },
    ],
    changan_soldier: [
      { speaker:'여포군 병사', text:'장군, 여포 장군께서 오늘도 왕윤 어른 댁에 들르셨답니다. 동탁 어른은 그게 영 못마땅하신 모양입니다.' },
      { speaker:'장료', text:'성내가 혼란하니 여러 소문들이 무성하구나. 누구에게 들었느냐?' },
      { speaker:'여포군 병사', text:'송구합니다. 성렴 장군께서 하시는 말을 들었습니다.' },
      { speaker:'장료', text:'성렴 장군은 어디 계시느냐?' },
      { speaker:'여포군 병사', text:'병영 오른편에 계셨는데, 지금도 계시는지는 모릅니다.' },
    ],
  },
  changan_coup: [
    { speaker:'장료', text:'성 안 사람들의 불안이 큽니다. 여포 장군과 동탁 사이에 무슨 일이 있었던 겁니까?' },
    { speaker:'이숙', text:'며칠 전부터 둘 사이가 심상치 않습니다. 장군만 알고 계십시오.' },
    ...[
      { speaker:'내레이션', text:'사도 왕윤은 스스로 상부를 자처하는 폭군 동탁을 처리하기 위해 초선으로 여포와 동탁 사이를 이간질한다.' },
      { speaker:'여포', text:'동탁 그자가 당신과 함께했다는 말이 사실이오?' },
      { speaker:'초선', text:'소녀 여포 장군님과의 약조를 어기고 더럽혀졌으니 차라리 죽겠습니다.' },
      { speaker:'여포', text:'내가 반드시 그자의 손에서 당신을 구해주겠소.' },
      { speaker:'동탁', text:'여포! 네가 여기서 무엇을 하는 게냐!' },
      { speaker:'내레이션', text:'동탁은 화를 내며 여포를 쫓아냈다. 그날 이후, 두 사람은 서로를 믿지 못했다.' },
    ].map((line) => ({ ...line, scene:'assets/illust/changan_fengyi.jpg' })),
      { speaker:'내레이션', text:'얼마 뒤 왕윤은 여포를 찾아갔다. 여포는 왕윤과 뜻을 모아 동탁을 치기로 했고, 이숙이 동탁을 궁으로 데려오기로 했다.' },
    ...[
      { speaker:'이숙', text:'태사, 황제께서 안에서 기다리십니다.' },
      { speaker:'동탁', text:'여포야, 마침 잘 왔다. 나를 호위하라!' },
      { speaker:'여포', text:'동탁, 황제의 명을 받들러 왔소.' },
      { speaker:'내레이션', text:'여포는 궁성 앞에서 동탁을 베었다. 동탁이 죽었다는 소식은 곧 장안에 퍼졌다.' },
    ].map((line) => ({ ...line, scene:'assets/illust/changan_palace.jpg' })),
  ],
  changan_alarm: [
    { speaker:'내레이션', text:'동탁이 죽자, 그의 부하 이각과 곽사는 서량군을 모았다. 얼마 뒤, 그 군세가 장안으로 들이닥쳤다.' },
  ],
  changan_briefing: [
    { speaker:'전령', text:'장료 장군! 이각과 곽사를 막으러 여포 장군이 출정하신 사이, 장제와 번조가 이미 성내로 진입했습니다.' },
    { focus:'gosun', speaker:'전령', text:'먼저 동쪽 병영으로 가십시오. 고순 장군이 기병 천 명을 모아 기다리고 있습니다.' },
    { speaker:'전령', text:'따르는 자와 식솔들을 데리고 동문으로 퇴각하셔야 합니다.' },
    { speaker:'전령', text:'동문을 지키는 곽사를 상대하시려면 장안 수비대들과 합류하시지요.' },
    { focus:'changan_market_guard', speaker:'전령', text:`남쪽 골목의 수비대 ${CHANGAN_GUARD_TROOPS.changan_market_guard}명이 갇혔습니다.` },
    { focus:'changan_east_guard', speaker:'전령', text:`동쪽 골목에도 수비대 ${CHANGAN_GUARD_TROOPS.changan_east_guard}명이 남았습니다.` },
    { focus:'igak', speaker:'전령', text:'서쪽 대로의 이각은 오천입니다! 대군이라 정면 승부는 불가능합니다.' },
    { focus:'gwaksa', speaker:'전령', text:'동문은 곽사의 이천 병력이 막고 있습니다. 두 수비대를 구하시면 능히 곽사의 군세를 뚫으실 수 있을 것입니다.' },
  ],
  changan_orders: [
    { speaker:'고순', text:'장료 장군, 기다렸소. 기병은 출발할 준비가 됐소.' },
    { speaker:'여포', text:'장료, 고순! 장료, 고순! 흩어진 병사들을 부탁한다!' },
    { speaker:'내레이션', text:'여포는 왕윤에게도 함께 떠나자고 권했다. 왕윤은 황제를 두고 갈 수 없다며 장안에 남았다.' },
    { speaker:'이숙', text:'제가 장군 곁에서 길을 살피겠소. 싸워야 한다면 적의 허점을 노립시다.' },
  ],
  changan_muster: [
    { speaker:'장료', text:'대열을 맞추고 나를 따르라. 목적지는 동문이다.' },
    { speaker:'고순', text:'두 수비대가 모두 모였소. 동문을 막고 있는 곽사를 물리칩시다.' },
  ],
  changan_seongryeom: [
    { speaker:'성렴', text:'장료 장군! 제 휘하에도 병사들이 있소. 장군과 함께 움직이겠습니다.' },
  ],
  changan_gate_open: [
    { speaker:'병사', text:'서량군이 물러났습니다! 이제 동문으로 갈 수 있습니다!' },
  ],
  changan_departure: [
    { speaker:'내레이션', text:'장료는 병사들을 이끌고 동문을 빠져나갔다. 여포군은 무관 방면으로 장안을 떠났다.' },
    { speaker:'내레이션', text:'이각과 곽사는 장안을 차지했다. 뒤늦게 왕윤이 죽었다는 소식이 여포군에 전해졌다.' },
    { speaker:'장료', text:'부상병부터 살펴라. 흩어진 사람들도 끝까지 찾는다.' },
  ],
  hanae_intro: [
    ...[
      { speaker:'내레이션', text:'무관을 빠져나온 여포는 완성의 원술에게 몸을 의탁하려 했다.' },
      { speaker:'문지기', text:'원술 장군께서 그대를 받아들일 수 없다고 하셨소.' },
      { speaker:'내레이션', text:'원술은 여포가 섬기던 주군에게 거듭 등을 돌린 일을 들어, 그를 믿기 어렵다고 보았다.' },
    ].map((line) => ({ ...line, scene:'assets/illust/hanae_wan.jpg' })),
    ...[
      { speaker:'내레이션', text:'원술에게 거절당한 여포는 기주의 원소를 찾아갔다. 원소는 여포를 받아들였다.' },
      { speaker:'내레이션', text:'여포는 상산에서 기병을 이끌고 흑산적 장연을 크게 물리쳤다.' },
      { speaker:'내레이션', text:'그러나 승리한 여포가 원소의 장수와 병사들을 업신여기자, 원소는 여포를 없애려 했다.' },
      { speaker:'내레이션', text:'이를 알아챈 여포는 원소를 떠나 하내의 장양에게 향했다.' },
    ].map((line) => ({ ...line, scene:'assets/illust/hanae_changshan.jpg' })),
  ],
  hanae_welcome: [
    { speaker:'장양', text:'봉선, 잘 오셨소. 먼 길에 고생이 많았겠구려.' },
    { speaker:'장양', text:'병사들과 함께 이곳에서 편히 쉬시오.' },
    { speaker:'장양', text:'머무르는 동안 군량은 하내에서 대겠소.' },
    { speaker:'여포', text:'갈 곳을 찾지 못하던 참에 받아주시니 고맙소. 신세를 잊지 않겠소.' },
    { speaker:'장료', text:'성 안을 돌아보고 함께할 장수들을 찾아보겠습니다.' },
  ],
  hanae_family: [
    ...[
      { speaker:'여포의 아내', text:'장안에 남았을 때 방서 어른이 저희를 숨겨 주셨어요.' },
      { speaker:'여포의 아내', text:'장군이 하내에 계신다는 소식을 듣고, 저희를 이곳으로 보내 주셨습니다.' },
      { speaker:'여포', text:'무사했구려. 방서에게 큰 빚을 졌소.' },
    ].map((line) => ({ ...line, scene:'assets/illust/hanae_family.jpg' })),
    { speaker:'전령', text:'장군, 이각과 곽사가 방서 어른을 처형했습니다.' },
    { speaker:'전령', text:'장양 장군에게도 서신을 보냈습니다. 여포 장군을 죽이라는 요구입니다.' },
    { speaker:'장료', text:'장양 장군의 뜻을 들어봐야겠군. 관청으로 가자.' },
  ],
  hanae_council: [
    { focus:'yangchu_hanae', speaker:'양추', text:'여포 한 사람 때문에 장안 조정과 적이 되시겠습니까?' },
    { speaker:'양추', text:'서신의 요구를 들어 화를 피해야 합니다.' },
    { focus:'sugo', speaker:'수고', text:'의탁해 온 사람을 해친다면, 천하의 누가 다시 주공을 믿겠습니까?' },
    { focus:'jangyang', speaker:'장양', text:'봉선은 나의 오랜 벗이다. 결코 그를 해치지 않겠다.' },
    { focus:'yeopo', speaker:'여포', text:'나를 지켜 주겠다는 말, 잊지 않겠소. 마침 진류의 장막에게서 연락이 왔소.' },
    { speaker:'여포', text:'더 머물면 그대에게 화가 미칠 것이오. 병사들을 거두어 떠나겠소.' },
    { speaker:'장료', text:'그럼 병사들을 모으겠습니다. 두 부대로 나누어 움직이시지요.' },
  ],
  hanae_departure: [
    { speaker:'내레이션', text:'여포군과 장료군은 하내를 떠나 장막이 기다리는 연주로 향했다.' },
  ],
};
