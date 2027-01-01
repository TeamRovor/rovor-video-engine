// Original deterministic recovery of the exact approved Jesse v2 worksheet.
// No Moho tool, inferred phoneme alignment, model receipt, or owner acceptance.
export const JESSE_RIG_TASK='rovor-jesse-mouth-shape-coverage-matrix-20261230';
export const JESSE_RIG_PROMPT="Build the actual editable CSV matrix for preparing ROVOR 2D rigs before Moho access is available. Columns: shape_or_expression, intended_visual, required_layer_or_drawing, transition_check, audio_marker_reference, source_art_reference, observed_result, correction_note. Include distinct closed, relaxed neutral, open, rounded, wide and teeth-visible mouth shapes, blink and brow change. Explain the observable shape and transition checks; all actual audio positions, source paths, evidence and results blank. This is a rig asset and expression coverage file, not phoneme alignment or a claim Moho was used. Return an actual editable CSV, not a plan.";
const columns=['shape_or_expression','intended_visual','required_layer_or_drawing','transition_check','audio_marker_reference','source_art_reference','observed_result','correction_note'];
const coverage=[
 ['Closed mouth','Lips meet in a continuous seam with the jaw in its resting position','Closed lip contour and matched jaw drawing','Move into relaxed neutral without the seam jumping or outline popping'],
 ['Relaxed neutral','Small comfortable lip separation; corners at rest; no visible teeth','Neutral lip and jaw drawing with a narrow interior fill','Blend from closed to open and back without corner drift'],
 ['Open mouth','Tall open aperture with lowered jaw and stable mouth corners','Open lip silhouette; mouth interior and lowered jaw drawing','Open and close the jaw smoothly; keep the interior inside the lip mask'],
 ['Rounded mouth','Compact circular or oval opening; corners draw inward','Rounded lip contour and matching interior drawing','Transition from open to rounded without a sudden center shift or mask break'],
 ['Wide mouth','Horizontal aperture with corners extended laterally','Wide lip contour; matched jaw and mouth interior drawing','Move from rounded to wide while maintaining lip volume and corner attachment'],
 ['Teeth-visible mouth','Upper tooth strip visible inside a controlled opening; lips define its edge','Teeth layer with lip occlusion and matched mouth interior','Pass through relaxed neutral and wide; teeth must remain clipped within the mouth'],
 ['Blink','Upper and lower eyelids close over the eye; eye outline does not shift','Open and closed eyelid drawings; eye mask and stable pupil anchor','Open to closed to open without exposed pupil during closure or eyelid popping'],
 ['Brow change','Brow inner and outer points shift from neutral toward raised or lowered expression','Neutral and alternate brow drawings or controlled brow layer handles','Return to neutral smoothly while the brow stays aligned to the eye and face']
];
const escapeCell=cell=>/[,"\r\n]/.test(cell)?'"'+cell.replaceAll('"','""')+'"':cell;
const text=[columns,...coverage.map(row=>[...row,'','','',''])].map(row=>row.map(escapeCell).join(',')).join('\r\n')+'\r\n';
export const JESSE_RIG_RECOVERY=Object.freeze({title:'2D rig expression and mouth-shape coverage matrix',artifact_type:'csv',text,recipe_version:'v1'});
