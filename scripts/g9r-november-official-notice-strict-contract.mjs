import assert from 'node:assert/strict';
import {assertOfficialArticleHeading} from './g9r-official-article-heading-guard.mjs';
import {
  NOVEMBER_OFFICIAL_NOTICE_URLS,parseVerifiedNovemberOfficialNotice,MEAL_PREP_OFFICIAL_CAMP_SPECIES,
  MEAL_PREP_POST_EVENT_INCENSE_SPECIES,
  MEAL_PREP_BOOSTED_TARGET_INGREDIENTS,MEAL_PREP_BOOSTED_GLOBAL_SPECIES,
} from './g9r-november-official-notice-strict-parser.mjs';
import {
  PUBLIC_EVENT_MASTER_SCHEMA,validatePublicEventPayload,resolvePublicEventProjection,
} from '../assets/js/public-event-master-contract.js';

// These are explicitly OFFLINE official-text excerpts transcribed from the
// separately verified 2026-10-30/28 zh-TW notices, NOT live network fetches.
// Source changes must fail closed until a human reviews the new official text.
const newMoonLines=[
  '在當天第1次的點心時間，寶可夢會變得不容易吃飽。',
  '幸運的話，也許還能遇見異色的寶可夢。',
  '幻之寶可夢的特別機率提升。',
  '每次在睡眠研究遇見特別機率提升的寶可夢時，該寶可夢的友情點數皆會提升3。',
];
const prepLines=[
  '睡眠研究時，特定寶可夢的出現機率提升。',
  '不論研究者當天的睡眠類型為何，都也能遇見其他睡眠類型的寶可夢。',
  '可以使用期間限定的「迷你糖果增強」。',
  '透過料理可獲得的能量會變成1.25倍。',
  '研究專長為食材的寶可夢時，糖果獲得量變成1.5倍。',
  '研究專長為食材的寶可夢時，夢之碎片獲得量變成1.5倍。',
  '※糖果與夢之碎片獲得量的獎勵若遇到重複的情況，僅適用倍率最大的獎勵。',
  '研究主技能是「食材精選S」的寶可夢時，糖果獲得量變成1.5倍。',
  '研究主技能是「食材精選S」的寶可夢時，夢之碎片獲得量變成1.5倍。',
  '※「怪力鉗（食材精選S）」等名稱中包含「食材精選S」的主技能也同樣適用。',
];
function fixture({title,published,period,lines,details,noticeExtra=''}){
  return '<html><body><h1>'+title+'</h1><p>'+published+'</p>'
    +'<h2>〖舉辦期間〗</h2><p>・'+period+'</p>'
    +'<h2>〖活動營地〗</h2><p>・所有營地</p>'
    +'<h2>獎勵</h2><h3>〖所有日子〗</h3>'
    +lines.map(line=>'<p>・'+line+'</p>').join('')
    +'<h2>機率提升</h2>'+details
    +'<h2>注意事項</h2>'+noticeExtra+'<p>・〖重要〗活動、企畫舉辦日期的切換時間為每日4:00。</p>'
    +'<p>・相同的獎勵在不同的活動、企畫中同時登場時，僅適用倍率最大的獎勵。</p>'
    +'<p>・獎勵僅適用於活動／企畫期間內開始測量的睡眠資料。</p>'
    +'<p>・若將「活動／企畫開始前測量的睡眠資料」留到活動／企畫期間內進行「稍後再報告」，則不適用獎勵。</p>'
    +'<p>・若將「活動／企畫期間內測量的睡眠資料」留到活動／企畫結束後進行「稍後再報告」，則會適用獎勵。</p>'
    +'<p>・'+(title.includes('第19次')?'活動獎勵':'獎勵')+'不適用於新手教學中的睡眠測量。</p>'
    +'</body></html>';
}
const moonHtml=fixture({
  title:'〖活動〗第19次「新月日」',published:'2026/10/30',
  period:'11/8 (週日) 4:00～11/11 (週三) 3:59',lines:newMoonLines,
  details:'<h3>特別機率提升</h3><p>・達克萊伊</p>'
    +'<p>※機率提升的寶可夢會出現在所有的活動營地。</p>'
    +'<h2>各項目詳情</h2><p>關於特別機率提升</p>'
    +'<p>特別機率提升的寶可夢只有可能會在當天第1次的睡眠研究中出現，並不會在當天第2次的睡眠研究中出現。</p>'
    +'<p>此外，若未能在睡眠研究中遇見特別機率提升的寶可夢，在新月日的睡眠研究中能遇見牠們的機率將會漸漸提升，直到遇見特別機率提升的寶可夢為止。</p>'
    +'<p>當特別機率提升的寶可夢出現時，在睡眠研究中能遇見的寶可夢會增加1隻。</p>'
    +'<p>若同時使用「寶可夢的薰香」和「好露營券」，則最多可遇見11隻寶可夢。</p>',
  // Research-reward threshold is a conditional, source-only mechanic.
  // It is not a global research candy/shard multiplier.
  noticeExtra:'<p>・在平時，1天進行2次睡眠研究，且1天一共研究了11隻以上的寶可夢時，自第11隻寶可夢起研究的報酬量會減少；但若特別機率提升的寶可夢出現，則自第12隻寶可夢起研究的報酬量會減少。</p>'
    +'<p>・〖重要〗活動結束後，在所有活動營地皆無法遇見特別機率提升的寶可夢。</p>',
});
const prepHtml=fixture({
  title:'〖企畫〗「備料週vol.1」',published:'2026/10/28',
  period:'11/9 (週一) 4:00～11/16 (週一) 3:59',lines:prepLines,
  details:'<p>把握能比平時更常遇見下列寶可夢的好機會吧！</p>'
    +'<p>※適用於會撿來許多下列食材的寶可夢。</p>'
    +'<p>'+MEAL_PREP_BOOSTED_TARGET_INGREDIENTS+'</p>'
    +'<h3>〖機率小幅提升〗</h3><p>'+MEAL_PREP_BOOSTED_GLOBAL_SPECIES+'</p>'
    +'<h2>各營地能遇見的寶可夢</h2>'
    +Object.entries(MEAL_PREP_OFFICIAL_CAMP_SPECIES).map(([camp,roster])=>
      '<h3>〖'+camp+'〗</h3><p>'+roster+'</p>').join('')
    +'<h2>各項目詳情</h2><p>期間限定「迷你糖果增強」</p>'
    +'<p>使用「迷你糖果增強」後，幫手寶可夢在使用糖果時可獲得的EXP會變成2倍，但使用1個糖果所需的夢之碎片消耗量會是平時的4倍。每天最多可使用50個糖果。</p>'
    +'<p>此功能可透過點擊「等級提升」畫面右上角的按鈕來自由切換ON/OFF。想提升幫手寶可夢的等級時，就試著使用「迷你糖果增強」吧！</p>'
    +'<p>※此功能在企畫期間的預設為ON。</p>'

    +'<p>・企畫結束後，將無法使用期間限定「迷你糖果增強」。</p>',
  noticeExtra:'<p>・〖重要〗企畫結束後，就無法在萌綠之島的睡眠研究中遇見下列寶可夢，但仍可以透過在2026/11/23 3:59前使用寶可夢的薰香，在萌綠之島與牠們相遇。</p>'
    +'<p>'+MEAL_PREP_POST_EVENT_INCENSE_SPECIES['萌綠之島']+'</p>'
    +'<p>・〖重要〗企畫結束後，就無法在萌綠之島EX的睡眠研究中遇見下列寶可夢，但仍可以透過在2026/11/23 3:59前使用寶可夢的薰香，在萌綠之島EX與牠們相遇。</p>'
    +'<p>'+MEAL_PREP_POST_EVENT_INCENSE_SPECIES['萌綠之島EX']+'</p>'
});
const parse=(html,url)=>parseVerifiedNovemberOfficialNotice(html,url,{verifiedAt:'2026-11-02T02:58:00.000Z'});
const moon=parse(moonHtml,NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon);
const prep=parse(prepHtml,NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep);
assert.equal(moon.event_id,'new_moon_day_19_2026_11');
assert.equal(prep.event_id,'meal_prep_week_vol1_2026_11');
assert.deepEqual(moon.camp_scope,['*']);
assert.deepEqual(prep.camp_scope,['*']);
assert.notEqual(moon.source.source_ref,prep.source.source_ref);
assert.equal(moon.source.source_ref,NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon);
assert.equal(prep.source.source_ref,NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep);
assert.equal(moon.start_at,'2026-11-08T04:00:00+08:00');
assert.equal(moon.end_at,'2026-11-11T04:00:00+08:00');
assert.equal(prep.start_at,'2026-11-09T04:00:00+08:00');
assert.equal(prep.end_at,'2026-11-16T04:00:00+08:00');
assert.equal(prep.effects.recipe_final_energy_multiplier,1.25);
assert.equal(prep.effects.cross_sleep_type_encounters,true);
assert.equal(moon.effects.shiny_encounter_possible,true);
for(const e of [moon,prep]){
  assert.equal(e.authority_status,'PARTIAL_VERIFIED');
  assert.equal(e.field_provenance.period.end_exclusive,true);
  assert.equal(e.field_provenance.event_effects.conditional_research_rewards_not_global,true);
  assert.equal(e.field_provenance.event_effects.verification_method,
    'EXACT_OFFICIAL_ZH_TW_NOVEMBER_2026_NOTICE_CONTRACT');
  for(const forbidden of ['pokemon_candy_multiplier','dream_shards_multiplier','research_exp_multiplier',
    'drowsy_power_multiplier','main_skill_trigger_multiplier'])
    assert.equal(e.effects[forbidden],undefined,'Conditional/unknown reward MUST NOT be global: '+forbidden);
}
console.log('PASS G9R_NOVEMBER_STRICT_TWO_DISTINCT_OFFICIAL_SOURCES_0400_SCOPE_AND_CONDITIONAL_EFFECTS');

const payload=validatePublicEventPayload({
  schema:PUBLIC_EVENT_MASTER_SCHEMA,master_version:'synthetic-november-strict-parser',
  locale:'zh-TW',region:'TW',events:[moon,prep],
});
const at=(iso,camp)=>resolvePublicEventProjection(payload,{date:new Date(iso),camp});
for(const camp of ['黃金舊發電廠','萌綠之島','萌綠之島EX']){
  assert.equal(at('2026-11-08T03:59:59+08:00',camp).active_event_count,0);
  assert.equal(at('2026-11-08T04:00:00+08:00',camp).active_event_count,1);
  const both=at('2026-11-09T04:00:00+08:00',camp);
  assert.equal(both.active_event_count,2);
  assert.equal(both.camp,camp,'Event overlay MUST NOT mutate player camp authority');
  assert.equal(both.strategy_event_effects.recipe_final_energy_multiplier,1.25);
  assert.equal(both.feature_only_event_effects.cross_sleep_type_encounters,true);
  assert.equal(both.event_effects.pokemon_candy_multiplier,undefined);
  assert.equal(both.event_effects.dream_shards_multiplier,undefined);
  assert.equal(both.review_event_effects.length,4);
  assert.deepEqual(both.effect_conflicts,[]);
  assert.equal(at('2026-11-11T03:59:59+08:00',camp).active_event_count,2);
  assert.equal(at('2026-11-11T04:00:00+08:00',camp).active_event_count,1);
  assert.equal(at('2026-11-16T04:00:00+08:00',camp).active_event_count,0);
}
console.log('PASS G9R_NOVEMBER_STRICT_PARSED_SCHEMA_CAMP_INDEPENDENT_OVERLAP_AND_HALF_OPEN');

const rejects=(html,url,marker)=>assert.throws(()=>parse(html,url),
  error=>error?.message?.startsWith('G9R_NOVEMBER_OFFICIAL_REVIEW_REQUIRED:'),
  'Must fail closed: '+marker);
// G9R independent Notice authority: the New Moon conditional research reward
// threshold must be a UNIQUE published Notice bullet. A valid historical
// quote, an identical duplicate, or a conflicting second threshold cannot
// authorize a 12th-encounter reward rule. No player data or numeric rates.
// Independent New Moon source authority: a valid historical first-study
// quote cannot certify a changed current published eligibility rule.
// The original whole-page two-substring check accepted all three negatives.
const researchScope='特別機率提升的寶可夢只有可能會在當天第1次的睡眠研究中出現，並不會在當天第2次的睡眠研究中出現。';
const researchScopeP='<p>'+researchScope+'</p>';
const contradictoryScopeP='<p>特別機率提升的寶可夢在當天第2次的睡眠研究中也可能出現。</p>';
assert.ok(moonHtml.includes(researchScopeP),'source-bound first/second research fixture');
const contradictoryStudy=moonHtml.replace(researchScopeP,researchScopeP+contradictoryScopeP);
assert.ok(contradictoryStudy.includes('第1次的睡眠研究中出現')
  &&contradictoryStudy.includes('並不會在當天第2次的睡眠研究中出現'),
  'legacy whole-page substring accepted contradictory second-study entitlement');
rejects(contradictoryStudy,NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,
  'contradictory second-study eligibility in current published details');
rejects(moonHtml.replace(researchScopeP,researchScopeP+researchScopeP),
  NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,
  'duplicated first/second research entitlement');
const changedResearchScopeP='<p>特別機率提升的寶可夢只有可能會在當天第2次的睡眠研究中出現。</p>';
const historicalScope=moonHtml.replace(researchScopeP,changedResearchScopeP)
  .replace('<h2>各項目詳情</h2>',
    '<p>歷史公告引用：'+researchScope+'</p><h2>各項目詳情</h2>');
assert.ok(historicalScope.includes(researchScope),'legacy body quote masks changed current rule');
rejects(historicalScope,NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,
  'historical first-study quote masks changed published research eligibility');
assert.equal(parse(moonHtml,NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon).event_id,
  'new_moon_day_19_2026_11','unchanged published first/second study rule accepted');
console.log('PASS G9R_DARKRAI_FIRST_SECOND_RESEARCH_UNIQUE_PUBLISHED_DETAIL_SOURCE');

// G9R source-only Darkrai pity entitlement: a whole-page includes() check
// can borrow a historical quote and accept a changed current detail, or
// silently accept duplicate/contradictory current details. Never infer rates.
const pitySource='此外，若未能在睡眠研究中遇見特別機率提升的寶可夢，在新月日的睡眠研究中能遇見牠們的機率將會漸漸提升，直到遇見特別機率提升的寶可夢為止。';
const pityP='<p>'+pitySource+'</p>';
assert.ok(moonHtml.includes(pityP),'source-bound Darkrai pity detail fixture');
const conflictingPity=pitySource.replace('機率將會漸漸提升','機率將會固定不變');
assert.ok(moonHtml.replace(pityP,pityP+'<p>'+conflictingPity+'</p>').includes(pitySource),
  'legacy whole-page check accepted contradictory pity detail');
rejects(moonHtml.replace(pityP,pityP+'<p>'+conflictingPity+'</p>'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,'contradictory current pity rule');
rejects(moonHtml.replace(pityP,pityP+pityP),
  NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,'duplicate current pity rule');
const stalePity=moonHtml.replace(pityP,'<p>'+conflictingPity+'</p>')
  .replace('<h2>各項目詳情</h2>',
    '<p>歷史公告引用：'+pitySource+'</p><h2>各項目詳情</h2>');
assert.ok(stalePity.includes(pitySource),'legacy historical quote masks changed current pity rule');
rejects(stalePity,NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,
  'historical pity quote cannot certify changed published detail');
assert.equal(parse(moonHtml,NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon).event_id,
  'new_moon_day_19_2026_11','unchanged source-proven pity detail accepted');
console.log('PASS G9R_DARKRAI_UNIQUE_PUBLISHED_PITY_DETAIL_SOURCE');

// G9R independent published-source authority: extra encounter (+1), combined
// incense/camp cap (11), and post-event Darkrai exclusion are THREE separate
// source-only rules. The legacy whole-page includes() can be satisfied by a
// stale historical quote even when the current section contradicts the rule.
const extraEncounter='當特別機率提升的寶可夢出現時，在睡眠研究中能遇見的寶可夢會增加1隻。';
const incenseCap='若同時使用「寶可夢的薰香」和「好露營券」，則最多可遇見11隻寶可夢。';
const darkraiEnd='・〖重要〗活動結束後，在所有活動營地皆無法遇見特別機率提升的寶可夢。';
const extraP='<p>'+extraEncounter+'</p>';
const capP='<p>'+incenseCap+'</p>';
const endP='<p>'+darkraiEnd+'</p>';
for(const [label,original,changed] of [
  ['extra encounter +2',extraP,extraP+'<p>'+extraEncounter.replace('增加1隻','增加2隻')+'</p>'],
  ['duplicate extra encounter',extraP,extraP+extraP],
  ['incense cap 12',capP,capP+'<p>'+incenseCap.replace('11隻','12隻')+'</p>'],
  ['duplicate post-event exclusion',endP,endP+endP],
]){
  assert.ok(moonHtml.includes(original),'official current fixture: '+label);
  rejects(moonHtml.replace(original,changed),NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,label);
}
const staleExtra=moonHtml.replace(extraP,'<p>'+extraEncounter.replace('增加1隻','增加2隻')+'</p>')
  .replace('<h2>各項目詳情</h2>',
    '<p>歷史公告引用：'+extraEncounter+'</p><h2>各項目詳情</h2>');
rejects(staleExtra,NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,
  'historical extra encounter quote cannot authorize changed current detail');
const staleCap=moonHtml.replace(capP,'<p>'+incenseCap.replace('11隻','12隻')+'</p>')
  .replace('<h2>各項目詳情</h2>',
    '<p>歷史公告引用：'+incenseCap+'</p><h2>各項目詳情</h2>');
rejects(staleCap,NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,
  'historical incense cap quote cannot authorize changed current detail');
const staleEnd=moonHtml.replace(endP,
    '<p>'+darkraiEnd.replace('所有活動營地','萌綠之島')+'</p>')
  .replace('<h2>注意事項</h2>',
    '<p>歷史公告引用：'+darkraiEnd+'</p><h2>注意事項</h2>');
rejects(staleEnd,NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,
  'historical end exclusion quote cannot authorize changed Notice');
assert.equal(parse(moonHtml,NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon).event_id,
  'new_moon_day_19_2026_11','unchanged source-bound encounter and exclusion accepted');
console.log('PASS G9R_DARKRAI_ENCOUNTER_CAP_END_CURRENT_SOURCE_UNIQUE_FAIL_CLOSED');

const darkraiThreshold='在平時，1天進行2次睡眠研究，且1天一共研究了11隻以上的寶可夢時，自第11隻寶可夢起研究的報酬量會減少；但若特別機率提升的寶可夢出現，則自第12隻寶可夢起研究的報酬量會減少';
const darkraiThresholdBullet='<p>・'+darkraiThreshold+'。</p>';
const changedThresholdBullet=darkraiThresholdBullet.replace('自第12隻','自第13隻');
assert.ok(moonHtml.includes(darkraiThresholdBullet),'source-bound threshold fixture required');
// Prior whole-page includes() accepted each of these stale-source scenarios.
assert.ok(moonHtml.replace(darkraiThresholdBullet,darkraiThresholdBullet+changedThresholdBullet)
  .includes(darkraiThreshold),'legacy substring proof of conflicting rule');
rejects(moonHtml.replace(darkraiThresholdBullet,darkraiThresholdBullet+changedThresholdBullet),
  NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,'conflicting second conditional research threshold');
rejects(moonHtml.replace(darkraiThresholdBullet,darkraiThresholdBullet+darkraiThresholdBullet),
  NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,'duplicate identical conditional research threshold');
rejects(moonHtml.replace(darkraiThresholdBullet,changedThresholdBullet)
  .replace('<h2>注意事項</h2>',
    '<p>歷史公告引用：'+darkraiThreshold+'</p><h2>注意事項</h2>'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,'historical body quote masks changed current threshold');
assert.equal(parse(moonHtml,NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon).event_id,
  'new_moon_day_19_2026_11','single published threshold remains valid');
console.log('PASS G9R_DARKRAI_UNIQUE_PUBLISHED_RESEARCH_THRESHOLD_FAIL_CLOSED');
rejects(moonHtml.replace('11/11 (週三) 3:59','11/12 (週四) 3:59'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,'end-exclusive drift');
// The zh-TW New Moon roster is exactly Darkrai. An extra Mew (retired
// from New Moon in official Ver.3.9.0), a second line, or an altered
// source boundary must fail closed rather than becoming a player effect.
rejects(moonHtml.replace('・達克萊伊</p>','・達克萊伊、夢幻</p>'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,'appended Mew in same boosted line');
rejects(moonHtml.replace('・達克萊伊</p>','・達克萊伊</p><p>・夢幻</p>'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,'extra boosted species line');
rejects(moonHtml.replace('・達克萊伊</p>','・夢幻</p>'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,'Darkrai replaced by Mew');
rejects(moonHtml.replace('※機率提升的寶可夢會出現在所有的活動營地。',
  '※機率提升的寶可夢只會出現在萌綠之島。'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,'boosted species camp scope changed');
rejects(moonHtml.replace('<h3>特別機率提升</h3>',
  '<h3>特別機率提升</h3><h3>特別機率提升</h3>'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,'duplicate boosted roster heading');
rejects(prepHtml.replace('・所有營地','・萌綠之島'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep,'camp narrowed');
rejects(prepHtml.replace('1.25倍','1.50倍'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep,'cooking numeric drift');
rejects(prepHtml.replace('1.5倍','2倍'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep,'conditional candy numeric drift');
rejects(moonHtml.replace('友情點數皆會提升3','友情點數皆會提升4'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,'friendship scoped amount drift');
rejects(prepHtml.replace('<h2>機率提升</h2>','<p>・所有研究糖果都加倍。</p><h2>機率提升</h2>'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep,'unknown bonus');
rejects(prepHtml.replace('每天最多可使用50個糖果','每天最多可使用60個糖果'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep,'mini candy consumption contract');
rejects(moonHtml,NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep,'cross-source identity');
rejects(moonHtml,'https://www.pokemonsleep.net/zh/news/343535303736323034303630333434333236/',
  'banquet preview is NOT a verified full event');
// Source-identity regression: the old whole-page substring check accepted a
// changed visible H1 if stale official title text survived elsewhere in the body.
const moonHeading='〖活動〗第19次「新月日」';
const prepHeading='〖企畫〗「備料週vol.1」';
// HTML numeric entities represent the SAME rendered official H1. This is
// semantic normalization, never a fallback to a stale title elsewhere.
const entityMoon=moonHeading.replace('〖','&#x3016;').replace('〗','&#12311;');
const entityPrep=prepHeading.replace('〖','&#12310;').replace('〗','&#x3017;');
assert.equal(parse(moonHtml.replace('<h1>'+moonHeading+'</h1>',
  '<h1>'+entityMoon+'</h1>'),NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon).event_id,
  'new_moon_day_19_2026_11');
assert.equal(parse(prepHtml.replace('<h1>'+prepHeading+'</h1>',
  '<h1>'+entityPrep+'</h1>'),NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep).event_id,
  'meal_prep_week_vol1_2026_11');
rejects(moonHtml.replace('<h1>'+moonHeading+'</h1>',
  '<h1>'+entityMoon+'</h1><h1>'+moonHeading+'</h1>'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,'encoded and literal duplicate article H1');
rejects(moonHtml.replace('<h1>'+moonHeading+'</h1>',
  '<h1>&#x3016;活動&#x3017;第20次「新月日」</h1><p>'+moonHeading+'</p>'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,'encoded changed H1 with stale body');
console.log('PASS G9R_NOVEMBER_HTML_ENTITY_VISIBLE_H1_EXACT_IDENTITY_AND_SPOOF_REJECTION');
rejects(moonHtml.replace('<h1>'+moonHeading+'</h1>',
  '<h1>〖活動〗第20次「新月日」</h1><p>'+moonHeading+'</p>'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,'changed New Moon H1 with stale body quote');
rejects(prepHtml.replace('<h1>'+prepHeading+'</h1>',
  '<h1>〖企畫〗「備料週vol.2」</h1><p>'+prepHeading+'</p>'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep,'changed Meal Prep H1 with stale body quote');
rejects(moonHtml.replace('<h1>'+moonHeading+'</h1>',
  '<h1>'+moonHeading+'</h1><h1>〖活動〗第20次「新月日」</h1>'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,'duplicate competing official H1');
assert.equal(parse(moonHtml.replace('<h1>'+moonHeading+'</h1>',
  '<h1>Pokémon Sleep</h1><h1><span>'+moonHeading+'</span></h1>'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon).event_id,'new_moon_day_19_2026_11',
  'unrelated site H1 and inline article span must not cause false HOLD');
// A stale H1 in non-rendered markup must not stand in for the visible official H1.
// This is a distinct shared-heading guard from the previously fixed 04:00/MAX body text.
for(const tag of ['noscript','textarea']){
  const hidden='<'+tag+'><h1>'+moonHeading+'</h1></'+tag+'>';
  rejects(moonHtml.replace('<h1>'+moonHeading+'</h1>',
    '<h1>Pokémon Sleep</h1>'+hidden+'<p>'+moonHeading+'</p>'),
    NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,'hidden '+tag+' H1 cannot certify changed visible article');
  assert.equal(parse(moonHtml.replace('<h1>'+moonHeading+'</h1>',
    '<h1>'+moonHeading+'</h1>'+hidden),
    NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon).event_id,'new_moon_day_19_2026_11',
    'non-rendered '+tag+' duplicate must not falsely reject valid visible article');
}
console.log('PASS G9R_NOVEMBER_NONRENDERED_ARTICLE_H1_SPOOF_AND_FALSE_HOLD_REGRESSION');
console.log('PASS G9R_NOVEMBER_VISIBLE_ARTICLE_H1_IDENTITY_BODY_SPOOF_FAIL_CLOSED');
rejects(moonHtml.replace('2026/10/30','2026/10/29'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,'publication drift');
// An obsolete date quoted in the visible body must not certify a changed
// current article publication date. These are isolated source fixtures only.
rejects(moonHtml.replace('<p>2026/10/30</p>','<p>2026/10/29</p>')
  .replace('</body>','<p>2026/10/30</p></body>'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,'New Moon stale publication quote');
rejects(prepHtml.replace('<p>2026/10/28</p>','<p>2026/10/27</p>')
  .replace('</body>','<p>2026/10/28</p></body>'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep,'Meal Prep stale publication quote');
rejects(moonHtml.replace('<p>2026/10/30</p>',
  '<p>2026/10/30</p><p>2026/10/29</p>'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,'competing header dates');
console.log('PASS G9R_NOVEMBER_ARTICLE_HEADER_PUBLICATION_DATE_BODY_SPOOF_FAIL_CLOSED');
rejects(moonHtml.replace('僅適用倍率最大的獎勵','將倍率相乘'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,'overlap authority drift');
// Official notice reward eligibility is determined by sleep-tracking START,
// including reports submitted after the event ends. Never infer entitlement
// from the report-submission time or treat tutorial sleep as eligible.
rejects(moonHtml.replace('獎勵僅適用於活動／企畫期間內開始測量的睡眠資料。',
  '獎勵僅適用於報告提交時位於活動期間的睡眠資料。'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,'sleep-measurement start vs submission');
rejects(prepHtml.replace('則不適用獎勵。','則適用獎勵。'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep,'pre-start measurement reported during event');
rejects(moonHtml.replace('則會適用獎勵。','則不適用獎勵。'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,'in-event measurement reported after end');
rejects(prepHtml.replace('獎勵不適用於新手教學中的睡眠測量。',
  '獎勵適用於新手教學中的睡眠測量。'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep,'tutorial measurement exclusion');
// Distinct from #773's 04:00/MAX checks: a valid sleep-start or late-report
// Notice bullet followed by a contradictory visible bullet was previously
// accepted by whole-Notice substring matching. The source must HOLD instead.
// These are isolated synthetic fixtures, never a player-data or live event write.
const duplicatedSleepAuthority=(html,valid,conflict)=>{
  const exact='<p>・'+valid+'</p>';
  assert.ok(html.includes(exact),'fixture must contain one official Notice bullet');
  return html.replace(exact,exact+'<p>・'+conflict+'</p>');
};
for(const [html,url,valid,conflict,label] of [
  [moonHtml,NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,
    '獎勵僅適用於活動／企畫期間內開始測量的睡眠資料。',
    '獎勵僅適用於活動／企畫期間內完成報告的睡眠資料。','start-vs-report'],
  [prepHtml,NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep,
    '若將「活動／企畫開始前測量的睡眠資料」留到活動／企畫期間內進行「稍後再報告」，則不適用獎勵。',
    '若將「活動／企畫開始前測量的睡眠資料」留到活動／企畫期間內進行「稍後再報告」，則適用獎勵。','pre-start-late-report'],
  [moonHtml,NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,
    '若將「活動／企畫期間內測量的睡眠資料」留到活動／企畫結束後進行「稍後再報告」，則會適用獎勵。',
    '若將「活動／企畫期間內測量的睡眠資料」留到活動／企畫結束後進行「稍後再報告」，則不適用獎勵。','post-end-late-report'],
  [prepHtml,NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep,
    '獎勵不適用於新手教學中的睡眠測量。',
    '獎勵適用於新手教學中的睡眠測量。','tutorial-exclusion'],
]){
  rejects(duplicatedSleepAuthority(html,valid,conflict),url,'contradictory Notice '+label);
  rejects(duplicatedSleepAuthority(html,valid,valid),url,'duplicated exact Notice '+label);
}
assert.equal(parse(moonHtml,NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon).event_id,
  'new_moon_day_19_2026_11');
assert.equal(parse(prepHtml,NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep).event_id,
  'meal_prep_week_vol1_2026_11');
console.log('PASS G9R_NOVEMBER_UNIQUE_SLEEP_START_LATE_REPORT_TUTORIAL_NOTICE_AUTHORITY');

// Official Darkrai pity/extra encounter and mini-candy post-event exceptions
// must not silently change, become global numeric multipliers, or extend bonuses.
rejects(moonHtml.replace('機率將會漸漸提升','機率將會固定不變'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,'Darkrai pity source drift');
rejects(moonHtml.replace('會增加1隻','會增加2隻'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,'Darkrai extra encounter count');
rejects(moonHtml.replace('最多可遇見11隻','最多可遇見12隻'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,'Darkrai incense/camp cap');
// A change in the second-study exclusion or the conditional research reward
// reduction threshold must HOLD; neither can be inferred from first-study
// wording or from the separate 11-encounter maximum.
rejects(moonHtml.replace('並不會在當天第2次的睡眠研究中出現','也會在當天第2次的睡眠研究中出現'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,'Darkrai second study eligibility reversed');
rejects(moonHtml.replace('，並不會在當天第2次的睡眠研究中出現',''),
  NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,'Darkrai second study exclusion removed');
rejects(moonHtml.replace('自第12隻寶可夢起研究的報酬量會減少','自第11隻寶可夢起研究的報酬量會減少'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,'Darkrai research reward reduction threshold changed');
rejects(moonHtml.replace('自第11隻寶可夢起研究的報酬量會減少','自第12隻寶可夢起研究的報酬量會減少'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,'normal research reward reduction threshold changed');
rejects(moonHtml.replace('皆無法遇見特別機率提升的寶可夢','仍可遇見特別機率提升的寶可夢'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,'Darkrai event end exclusion');
// Independent player-control authority: default ON does not mean forced use.
 // Keep the exact official level-up toggle evidence; no player data is touched.
rejects(prepHtml.replace('自由切換ON/OFF','只能維持ON'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep,'mini-candy player choice removed');
rejects(prepHtml.replace('「等級提升」畫面','「睡眠研究」畫面'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep,'mini-candy toggle screen changed');
rejects(prepHtml.replace('此功能可透過點擊「等級提升」畫面右上角的按鈕來自由切換ON/OFF。',''),
  NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep,'mini-candy toggle authority removed');
rejects(prepHtml.replace('預設為ON','預設為OFF'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep,'mini-candy default ON');
rejects(prepHtml.replace('將無法使用期間限定','仍可使用期間限定'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep,'mini-candy event end');
rejects(prepHtml.replaceAll('2026/11/23 3:59','2026/11/24 3:59'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep,'incense exception deadline');
rejects(prepHtml.replace('萌綠之島EX的睡眠研究','萌綠之島的睡眠研究'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep,'incense two camp independence');
assert.equal(Object.keys(MEAL_PREP_OFFICIAL_CAMP_SPECIES).length,9);
assert.ok(MEAL_PREP_OFFICIAL_CAMP_SPECIES['萌綠之島'].includes('童偶熊'));
assert.ok(!MEAL_PREP_OFFICIAL_CAMP_SPECIES['天青沙灘'].includes('童偶熊'));
rejects(prepHtml.replace('穿山鼠、穿山王、地鼠、三地鼠','穿山鼠、穿山王、地鼠、百變怪'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep,'Greengrass roster changed');
rejects(prepHtml.replace('〖黃金舊發電廠〗','〖天青沙灘〗'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep,'duplicate camp');
rejects(prepHtml.replace('〖天青沙灘EX〗','〖天青沙灘〗'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep,'EX camp lost');
// Official source declares a separate eight-ingredient / 46-species GLOBAL list.
// A change in this list or the "small boost" qualifier must not be hidden by
// nine unchanged camp rosters; no probability or player camp is inferred.
assert.equal(MEAL_PREP_BOOSTED_TARGET_INGREDIENTS.split('、').length,8);
assert.equal(MEAL_PREP_BOOSTED_GLOBAL_SPECIES.split('、').length,46);
rejects(prepHtml.replace('〖機率小幅提升〗','〖機率大幅提升〗'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep,'global boost tier drift');
rejects(prepHtml.replace('沉甸甸南瓜、 嫩亮酪梨','沉甸甸南瓜、 特選蘋果'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep,'eight target ingredient list drift');
rejects(prepHtml.replace('穿山鼠、 穿山王、 地鼠、 三地鼠、 喇叭芽','穿山鼠、 穿山王、 地鼠、 三地鼠、 夢幻'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep,'global species list drift with unchanged camp rosters');
rejects(prepHtml.replace('※適用於會撿來許多下列食材的寶可夢。','※適用於所有寶可夢。'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep,'source ingredient targeting scope drift');
console.log('PASS G9R_MEAL_PREP_GLOBAL_BOOST_SPECIES_INGREDIENT_SCOPE_AND_CAMP_PARITY_FAIL_CLOSED');
// Independently source-bound post-event incense lists: no general boosted
// encounter roster, player camp switch, or extended event bonus is implied.
assert.equal(Object.keys(MEAL_PREP_POST_EVENT_INCENSE_SPECIES).length,2);
assert.equal(MEAL_PREP_POST_EVENT_INCENSE_SPECIES['萌綠之島'].split('、').length,6);
assert.equal(MEAL_PREP_POST_EVENT_INCENSE_SPECIES['萌綠之島EX'].split('、').length,8);
rejects(prepHtml.replace(MEAL_PREP_POST_EVENT_INCENSE_SPECIES['萌綠之島'],
  '大顎蟻、 小貓怪、 魔尼尼、 雪笠怪、 石居蟹、 百變怪'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep,'Greengrass incense-only roster drift');
rejects(prepHtml.replace(MEAL_PREP_POST_EVENT_INCENSE_SPECIES['萌綠之島EX'],
  '地鼠、 喇叭芽、 小拳石、 大顎蟻、 小貓怪、 魔尼尼、 石居蟹、 百變怪'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep,'Greengrass EX incense-only roster drift');
rejects(prepHtml.replace(MEAL_PREP_POST_EVENT_INCENSE_SPECIES['萌綠之島'],
  MEAL_PREP_POST_EVENT_INCENSE_SPECIES['萌綠之島EX']),
  NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep,'EX incense roster wrongly copied to ordinary camp');
rejects(prepHtml.replace('<p>'+MEAL_PREP_POST_EVENT_INCENSE_SPECIES['萌綠之島EX']+'</p>',''),
  NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep,'missing EX incense exception list');
// The parser must never treat non-rendered HTML as current official authority.
// Prior generic tag stripping could leak stale text from comments containing
// nested tags and from <template>, masking a visibly changed official fact.
const withHiddenStaleFact=(html,oldFact,newFact,hiddenMarkup)=>{
  assert.ok(html.includes(oldFact),'fixture must replace a visible official fact');
  assert.ok(html.includes('</body>'),'fixture must be a complete HTML document');
  return html.replace(oldFact,newFact).replace('</body>',hiddenMarkup+'</body>');
};
rejects(withHiddenStaleFact(moonHtml,
  '活動、企畫舉辦日期的切換時間為每日4:00。',
  '活動、企畫舉辦日期的切換時間為每日5:00。',
  '<!-- <span>活動、企畫舉辦日期的切換時間為每日4:00。</span> -->'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,'hidden comment must not mask visible 04:00 drift');
rejects(withHiddenStaleFact(prepHtml,
  '相同的獎勵在不同的活動、企畫中同時登場時，僅適用倍率最大的獎勵。',
  '相同的獎勵在不同的活動、企畫中同時登場時，將倍率相乘。',
  '<template data-stale="overlap">相同的獎勵在不同的活動、企畫中同時登場時，僅適用倍率最大的獎勵。</template>'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep,'hidden template must not mask visible overlap rule drift');
rejects(withHiddenStaleFact(moonHtml,
  '第19次「新月日」','第20次「新月日」',
  '<template data-stale="title">第19次「新月日」</template>'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,'hidden template must not mask visible event identity drift');
// G9R independent visible-body spoof: a historical rule quoted before the
// article's Notice cannot certify a changed current 04:00 or MAX rule.
const visibleStaleRule=(html,original,revised)=>{
  assert.ok(html.includes(original),'official rule fixture must be present');
  return html.replace(original,revised).replace('<h2>注意事項</h2>',
    '<p>歷史公告引用：'+original+'</p><h2>注意事項</h2>');
};
rejects(visibleStaleRule(moonHtml,
  '活動、企畫舉辦日期的切換時間為每日4:00。',
  '活動、企畫舉辦日期的切換時間為每日5:00。'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,'stale visible 04:00 body quote');
rejects(visibleStaleRule(prepHtml,
  '相同的獎勵在不同的活動、企畫中同時登場時，僅適用倍率最大的獎勵。',
  '相同的獎勵在不同的活動、企畫中同時登場時，將倍率相乘。'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep,'stale visible MAX body quote');
console.log('PASS G9R_NOTICE_LOCAL_0400_AND_MAX_RULE_VISIBLE_BODY_SPOOF_FAIL_CLOSED');
// Independent published-Notice ambiguity: a second visible Notice section with
// a stale valid rule must never certify a changed rule in the current section.
// A conflicting second bullet within the ONE Notice is equally non-authoritative.
const oldBoundary='活動、企畫舉辦日期的切換時間為每日4:00。';
const newBoundary='活動、企畫舉辦日期的切換時間為每日5:00。';
const oldMax='相同的獎勵在不同的活動、企畫中同時登場時，僅適用倍率最大的獎勵。';
const newMax='相同的獎勵在不同的活動、企畫中同時登場時，將倍率相乘。';
const staleNoticeSection=(html,original,revised,bullet)=>{
  assert.ok(html.includes(original));
  return html.replace(original,revised).replace('<h2>注意事項</h2>',
    '<h2>注意事項</h2><p>'+bullet+original+'</p><h2>注意事項</h2>');
};
rejects(staleNoticeSection(moonHtml,oldBoundary,newBoundary,'・〖重要〗'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,'duplicate Notice masks changed New Moon 04:00');
rejects(staleNoticeSection(prepHtml,oldMax,newMax,'・'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep,'duplicate Notice masks changed Meal Prep MAX');
rejects(moonHtml.replace('<p>・〖重要〗'+oldBoundary+'</p>',
  '<p>・〖重要〗'+oldBoundary+'</p><p>・〖重要〗'+newBoundary+'</p>'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,'conflicting 04:00 and 05:00 bullets in one Notice');
rejects(prepHtml.replace('<p>・'+oldMax+'</p>',
  '<p>・'+oldMax+'</p><p>・'+newMax+'</p>'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep,'conflicting MAX and multiplication bullets in one Notice');
assert.equal(parse(moonHtml,NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon).event_id,
  'new_moon_day_19_2026_11','published unique New Moon Notice remains accepted');
assert.equal(parse(prepHtml,NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep).event_id,
  'meal_prep_week_vol1_2026_11','published unique Meal Prep Notice remains accepted');
console.log('PASS G9R_NOVEMBER_UNIQUE_PUBLISHED_NOTICE_0400_MAX_AMBIGUITY_FAIL_CLOSED');


// Synthetic source-authenticity regression: the old tag-only stripper kept
// non-rendered <noscript>/<textarea> text. A changed visible rule plus an
// obsolete hidden copy could therefore pass the strict November parser.
rejects(withHiddenStaleFact(moonHtml,
  '活動、企畫舉辦日期的切換時間為每日4:00。',
  '活動、企畫舉辦日期的切換時間為每日5:00。',
  '<noscript data-stale="boundary">活動、企畫舉辦日期的切換時間為每日4:00。</noscript>'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,'hidden noscript must not certify 04:00');
rejects(withHiddenStaleFact(prepHtml,
  '相同的獎勵在不同的活動、企畫中同時登場時，僅適用倍率最大的獎勵。',
  '相同的獎勵在不同的活動、企畫中同時登場時，將倍率相乘。',
  '<textarea hidden>相同的獎勵在不同的活動、企畫中同時登場時，僅適用倍率最大的獎勵。</textarea>'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep,'hidden textarea must not certify overlap MAX');
console.log('PASS G9R_NOVEMBER_NONRENDERED_NOSCRIPT_TEXTAREA_SOURCE_EVIDENCE_FAIL_CLOSED');

// Independent G9R source-identity gap: an explicit hidden H1 was previously
// accepted as the authoritative article title even if the visible H1 changed.
// Keep hidden duplicates out of identity counting, but never accept a hidden
// matching H1 as proof. No network, Master or player data is involved.
const h1Probe=html=>assertOfficialArticleHeading(html,moonHeading);
for(const attrs of ['hidden','inert','aria-hidden="true"','style="display:none"','style="visibility: hidden !important"']){
  const hidden='<h1 '+attrs+'>'+moonHeading+'</h1>';
  assert.throws(()=>h1Probe('<html><body>'+hidden+'<h1>〖活動〗未核定變更</h1></body></html>'),
    /G9R_OFFICIAL_ARTICLE_H1_REVIEW_REQUIRED/,'hidden H1 must not certify visible changed article: '+attrs);
  assert.equal(h1Probe('<html><body><h1>'+moonHeading+'</h1>'+hidden+'</body></html>'),true,
    'hidden duplicate must not mask exact visible title: '+attrs);
}
// Shared guard must fail closed even when a caller passes raw HTML directly.
for(const attrs of ['hidden','inert','aria-hidden="true"','style="display:none"','style="visibility:hidden"']){
  const hidden='<section '+attrs+'><div><h1>'+moonHeading+'</h1></div></section>';
  assert.throws(()=>h1Probe('<html><body>'+hidden+'</body></html>'),/G9R_OFFICIAL_ARTICLE_H1_REVIEW_REQUIRED/);
  assert.equal(h1Probe('<html><body>'+hidden+'<h1>'+moonHeading+'</h1></body></html>'),true);
}
// Independent November source provenance: hidden ANCESTORS were not filtered
// by the strict November parser (unlike Growth Week). A hidden copy of a
// stale 04:00/MAX rule could incorrectly certify changed visible rules.
for(const attrs of ['hidden','inert','aria-hidden="true"','style="display:none"','style="visibility:hidden"']){
  for(const [html,url] of [
    [moonHtml,NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon],
    [prepHtml,NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep],
  ]){
    rejects(html.replace('<body>','<body><section '+attrs+'>')
      .replace('</body>','</section></body>'),url,
      'hidden-ancestor entire official article cannot certify source: '+attrs);
  }
  rejects(withHiddenStaleFact(moonHtml,
    '活動、企畫舉辦日期的切換時間為每日4:00。',
    '活動、企畫舉辦日期的切換時間為每日5:00。',
    '<div '+attrs+'><p>活動、企畫舉辦日期的切換時間為每日4:00。</p></div>'),
    NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon,'hidden ancestor cannot mask visible 04:00 drift: '+attrs);
  rejects(withHiddenStaleFact(prepHtml,
    '相同的獎勵在不同的活動、企畫中同時登場時，僅適用倍率最大的獎勵。',
    '相同的獎勵在不同的活動、企畫中同時登場時，將倍率相乘。',
    '<section '+attrs+'><p>相同的獎勵在不同的活動、企畫中同時登場時，僅適用倍率最大的獎勵。</p></section>'),
    NOVEMBER_OFFICIAL_NOTICE_URLS.meal_prep,'hidden ancestor cannot mask visible MAX drift: '+attrs);
}
assert.equal(parse(moonHtml.replace('</body>',
  '<div hidden><p>unrelated menu fallback</p></div></body>'),
  NOVEMBER_OFFICIAL_NOTICE_URLS.new_moon).event_id,'new_moon_day_19_2026_11',
  'unrelated hidden UI must not reject genuine visible official source');
console.log('PASS G9R_NOVEMBER_HIDDEN_ANCESTOR_H1_AND_BODY_FACT_PROVENANCE_FAIL_CLOSED');

console.log('PASS G9R_HIDDEN_H1_ATTRIBUTE_SOURCE_IDENTITY_SPOOF_FAIL_CLOSED');

console.log('PASS G9R_NOVEMBER_NON_RENDERED_COMMENT_TEMPLATE_SOURCE_EVIDENCE_FAIL_CLOSED');

console.log('PASS G9R_MEAL_PREP_TWO_POST_EVENT_INCENSE_ONLY_CAMP_ROSTERS_FAIL_CLOSED');
console.log('PASS G9R_MEAL_PREP_NINE_OFFICIAL_CAMP_ROSTERS_SOURCE_SCOPE_FAIL_CLOSED');
console.log('PASS G9R_NEW_MOON_EXACT_DARKRAI_ONLY_ROSTER_MISSING_EXTRA_DUPLICATE_FAIL_CLOSED');
console.log('PASS G9R_NOVEMBER_DARKRAI_PITY_EXTRA_ENCOUNTER_AND_MINI_CANDY_END_SOURCE_FAIL_CLOSED');
console.log('PASS G9R_MEAL_PREP_MINI_CANDY_PLAYER_TOGGLE_SOURCE_FAIL_CLOSED');
console.log('PASS G9R_NEW_MOON_SECOND_RESEARCH_EXCLUSION_AND_REWARD_THRESHOLD_SOURCE_FAIL_CLOSED');
console.log('PASS G9R_NOVEMBER_OFFICIAL_SLEEP_START_LATE_REPORT_TUTORIAL_FAIL_CLOSED');
console.log('PASS G9R_NOVEMBER_STRICT_NEGATIVE_MUTATIONS_FAIL_CLOSED_NO_BANQUET_PROMOTION');
console.log('HOLD G9R_NOVEMBER_LIVE_HTML_REPLAY_DATA_ONLY_MASTER_MANIFEST_AND_ANDROID_OWNER_UAT');

// Explicit offline official excerpts reused by the independent append-only release guard.
export {moonHtml,prepHtml};
