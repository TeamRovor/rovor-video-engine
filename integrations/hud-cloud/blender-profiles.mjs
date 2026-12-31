// Public-safe, finite options. No prompt, asset, path, shell or arbitrary code.
export const BLENDER_OPERATION='blender_studio_scene';
export const COMPOSITE_PROFILE='product_composite_handoff';
export const MOTION_PROFILE='product_motion';
export const PORTRAIT_PROFILE='product_motion_portrait';
export const isMotionProfile=p=>p===MOTION_PROFILE||p===PORTRAIT_PROFILE;
export const CHARACTER_PROFILE='character';
export const BLENDER_PROFILES=Object.freeze(['product_pedestal','editorial_tunnel',CHARACTER_PROFILE]);
export const validBlenderProfile=p=>BLENDER_PROFILES.includes(p)||p===COMPOSITE_PROFILE||isMotionProfile(p);
export function validTerminalProfile(body){
 return !Object.hasOwn(body,'profile')||body.operation===BLENDER_OPERATION&&BLENDER_PROFILES.includes(body.profile);
}
// Missing profile is the original orbital scene, including historic receipts.
export const profileSql=alias=>`CASE WHEN EXISTS(SELECT 1 FROM hud_blender_character_profiles ch WHERE ch.id=${alias}.id) THEN 'character' WHEN EXISTS(SELECT 1 FROM hud_blender_portrait_profiles p WHERE p.id=${alias}.id) THEN 'product_motion_portrait' WHEN EXISTS(SELECT 1 FROM hud_blender_motion_profiles m WHERE m.id=${alias}.id) THEN 'product_motion' WHEN EXISTS(SELECT 1 FROM hud_blender_composite_profiles c WHERE c.id=${alias}.id) THEN 'product_composite_handoff' ELSE COALESCE((SELECT profile FROM hud_blender_scene_profiles s WHERE s.id=${alias}.id),'orbital') END`;
export const publicProfile=p=>validBlenderProfile(p)?p:null;
