// Trusted template only. Text crosses the boundary as React children.
import React from 'react';
import {AbsoluteFill,Composition,registerRoot,useCurrentFrame,interpolate} from 'remotion';
const h=React.createElement;
function Brief({pages}){
 const frame=useCurrentFrame(),index=Math.floor(frame/300),t=frame%300;
 const opacity=interpolate(t,[0,18,280,299],[0,1,1,0],{extrapolateRight:'clamp'});
 const stripe={background:'#48d5ed',height:8,width:(frame+1)*100/(300*pages.length)+'%'};
 return h(AbsoluteFill,{style:{background:'#091522',color:'#edf7ff',fontFamily:'DejaVu Sans',padding:124}},
  h('div',{style:{fontSize:30,letterSpacing:6,color:'#48d5ed'}},'ROVOR DIGITAL'),
  h('div',{style:{opacity,display:'flex',flex:1,alignItems:'center',fontSize:50,lineHeight:1.4,
   overflowWrap:'anywhere',transform:'translateY('+Math.round((1-opacity)*30)+'px)'}},pages[index]),
  h('div',{style:{fontSize:26,marginBottom:18}},(index+1)+' / '+pages.length),h('div',{style:stripe}));
}
registerRoot(()=>h(Composition,{id:'Brief',component:Brief,width:1920,height:1080,fps:60,
 durationInFrames:1800,defaultProps:{pages:[]},
 calculateMetadata:({props})=>({durationInFrames:300*props.pages.length})}));
