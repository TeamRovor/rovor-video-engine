// Public-safe, finite options. No prompt, asset, path, shell or arbitrary code.
export const BLENDER_OPERATION='blender_studio_scene';
export const BLENDER_PROFILES=Object.freeze(['product_pedestal','editorial_tunnel']);
export const validBlenderProfile=p=>BLENDER_PROFILES.includes(p);
export function validTerminalProfile(body){
 return !Object.hasOwn(body,'profile')||body.operation===BLENDER_OPERATION&&validBlenderProfile(body.profile);
}
// Missing profile is the original orbital scene, including historic receipts.
export const profileSql=alias=>`COALESCE((SELECT profile FROM hud_blender_scene_profiles s WHERE s.id=${alias}.id),'orbital')`;
export const publicProfile=p=>validBlenderProfile(p)?p:null;
