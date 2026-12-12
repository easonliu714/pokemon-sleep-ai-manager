// OFFLINE CANDIDATE ONLY. No production imports, DDL or writes.
// Source reference: analysis-target-identity.js blob 1445540874aed66986e2a4237945108f3482bf35.
// Caller must hold an admitted loaded-primary lease from read through durable ACK.
export function readDurableManualSaveTarget(expected,rows){
  const valid=v=>typeof v==='string'&&v.length>0&&v.trim()===v;
  const hold=status=>({ok:false,status});
  if(!expected||!valid(expected.analysis_id)||!Number.isSafeInteger(expected.revision_no)||expected.revision_no<1||!valid(expected.source_image_ref)||!valid(expected.image_sha256)||!/^[a-f0-9]{64}$/.test(expected.image_sha256)||!valid(expected.analysis_type))return hold('INVALID_EXPECTED');
  try{
    const revisions=rows('SELECT analysis_id,image_sha256,analysis_type,revision_no,source_image_ref FROM image_analysis_revision WHERE image_sha256=? AND analysis_type=? ORDER BY revision_no DESC LIMIT 2',[expected.image_sha256,expected.analysis_type]);
    if(!Array.isArray(revisions)||!revisions.length)return hold('REVISION_MISSING');
    const v=revisions[0];
    if(!v||v.analysis_id!==expected.analysis_id||v.image_sha256!==expected.image_sha256||v.analysis_type!==expected.analysis_type||v.revision_no!==expected.revision_no||v.source_image_ref!==expected.source_image_ref||revisions[1]&&(!Number.isSafeInteger(revisions[1].revision_no)||revisions[1].revision_no>=v.revision_no))return hold('REVISION_MISMATCH');
    const bindings=rows('SELECT analysis_id,target_mode,target_pokemon_id,target_pokemon_instance_id,capture_group_id FROM image_analysis_target_binding WHERE analysis_id=?',[v.analysis_id]);
    if(!Array.isArray(bindings)||bindings.length!==1||bindings[0]?.analysis_id!==v.analysis_id)return hold('BINDING_UNVERIFIED');
    const b=bindings[0];
    if(b.target_mode==='existing'){
      if(!valid(b.target_pokemon_id)||!valid(b.target_pokemon_instance_id)||b.capture_group_id!=null)return hold('TARGET_INVALID');
      const players=rows("SELECT pokemon_id,pokemon_instance_id FROM pokemon WHERE pokemon_id=? AND status='active'",[b.target_pokemon_id]);
      if(!Array.isArray(players)||players.length!==1||players[0]?.pokemon_id!==b.target_pokemon_id||players[0]?.pokemon_instance_id!==b.target_pokemon_instance_id)return hold('TARGET_INSTANCE_MISMATCH');
    }else if(b.target_mode==='new'){
      if(!valid(b.capture_group_id)||b.target_pokemon_id!=null||b.target_pokemon_instance_id!=null)return hold('TARGET_INVALID');
    }else return hold('TARGET_INVALID');
    const c=expected.identity_context;
    if(c&&(c.mode!==b.target_mode||(c.target_pokemon_id??null)!==(b.target_pokemon_id??null)||(c.target_pokemon_instance_id??null)!==(b.target_pokemon_instance_id??null)||(c.capture_group_id??null)!==(b.capture_group_id??null)))return hold('EVENT_BINDING_CONFLICT');
    return Object.freeze({ok:true,status:'BOUND_READ_ONLY',analysis_id:v.analysis_id,revision_no:v.revision_no,source_image_ref:v.source_image_ref,target_mode:b.target_mode,target_pokemon_id:b.target_pokemon_id??null,target_pokemon_instance_id:b.target_pokemon_instance_id??null,capture_group_id:b.capture_group_id??null});
  }catch{return hold('DURABLE_READ_FAILED');}
}
