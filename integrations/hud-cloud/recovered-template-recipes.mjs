// Fixed public template recipes. Deterministic data, not a model result,
// customer data or a completed inspection. Actual observation fields stay blank.
import {supervisorQualityRule} from './supervisor-quality.mjs';
export const RECOVERY_RECIPE_VERSION='v1';
const MANIFEST='rovor-video-asset-manifest-20261228',QC='rovor-video-export-qc-20261228',ROUNDTRIP='rovor-composite-roundtrip-20261228';
const cell=x=>/[,\r\n"]/.test(x)?'"'+x.replaceAll('"','""')+'"':x;
const csv=rows=>rows.map(r=>r.map(x=>cell(String(x))).join(',')).join('\r\n')+'\r\n';
const manifestRows=[
 ['asset_id','asset_role','filename','format','aspect_ratio','duration','rights_status','version','delivery_location','notes'],
 ['SRC','Source footage','','','','','','','','Record each source asset separately; duplicate this row as needed.'],
 ['AUD','Audio','','','','','','','','Record source, permitted usage and final mix reference when confirmed.'],
 ['BRAND','Brand artwork','','','','','','','','Record the approved mark and usage evidence when supplied.'],
 ['CAP','Caption file','','','','','','','','Record the approved transcript and timing version when confirmed.'],
 ['MASTER','Master video export','','','','','','','','Record exact approved delivery specifications after export.'],
 ['SOCIAL','Social cut','','','','','','','','Record each platform-specific deliverable and version after approval.']
];
const qcChecks=[
 ['Picture','Compare the exported frame size and aspect ratio with approved project specifications.'],
 ['Picture','Compare actual frame rate with the approved delivery specification.'],
 ['Timing','Compare export duration and first/last intended frames with the approved cut.'],
 ['Encoding','Inspect the master codec, container and version against approved requirements.'],
 ['Audio','Measure peaks and compare them with the agreed audio specification.'],
 ['Audio','Listen for intelligibility, clipping, missing channels, noise and intended balance.'],
 ['Captions','Proofread spelling, names and punctuation against the approved transcript.'],
 ['Captions','Check caption in/out timing and reading order against the picture and audio.'],
 ['Layout','Compare titles and graphics with the approved title-safe layout.'],
 ['Brand','Compare logo, colors and visual treatment with the approved brand reference.'],
 ['Rights','Check the actual asset manifest and recorded source rights before release.'],
 ['Playback','Play the complete export and check for missing frames, visual errors and audio discontinuities.'],
 ['Delivery','Compare the final filename, version and intended delivery destination with the approved handoff.']
];
const qcRows=[['check_id','asset_id','category','inspection','evidence','result','notes','reviewer'],...qcChecks.map(([category,inspection],i)=>['Q'+String(i+1).padStart(2,'0'),'',category,inspection,'','','',''])];
const registrationChecks=[
 ['Canvas aspect','Source design: 1920 by 1080','Check the source chart first; compare source and exported canvas pixel width, height, and aspect ratio at native resolution.'],
 ['Center cross','Source design: center at x 960, y 540','Compare source and exported center-cross pixel coordinates measured from the same top-left origin.'],
 ['100 unit square','Source design: equal square side proportions','Compare the source and exported horizontal and vertical square side lengths at native resolution; retain the source proportions.'],
 ['Corner orientation','Source design: distinct labeled corners','Compare source and exported corner markers and orientation, checking for mirroring, cropping or rotation.'],
 ['Concentric circles','Source design: common center, distinct ring diameters','Compare each source ring to the export: measure horizontal and vertical diameters for that ring and its center. All rings share the center and each retains its own source diameter.'],
 ['5% inset','Source design: 5 percent inset','Measure source and exported left/right/top/bottom inset distances at native resolution and compare against the source canvas dimensions.'],
 ['10% inset','Source design: 10 percent inset','Measure source and exported left/right/top/bottom inset distances at native resolution and compare against the source canvas dimensions.']
];
const roundtripRows=[['application','check','expected_reference','measurement_method','observed','result','evidence'],...['Blender','Moho'].flatMap(application=>registrationChecks.map(row=>[application,...row,'','','']))];
const recipes=Object.freeze({
 [MANIFEST]:{title:'Video asset and delivery manifest',rows:manifestRows},
 [QC]:{title:'Video export quality-control worksheet',rows:qcRows},
 [ROUNDTRIP]:{title:'Blender and Moho registration round-trip worksheet',rows:roundtripRows}
});
export const RECOVERABLE_TASKS=Object.freeze(Object.keys(recipes));
export function recoveredTemplate(taskId){
 const recipe=recipes[taskId];if(!recipe||!Object.hasOwn(recipes,taskId))return null;
 const text=csv(recipe.rows);
 if(supervisorQualityRule(taskId,text)!==null)return null;
 return {title:recipe.title,text,rows:recipe.rows.length-1,recipe_version:RECOVERY_RECIPE_VERSION};
}
