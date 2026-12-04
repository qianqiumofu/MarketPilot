const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));

// Use SVG coordinates for panning/zooming; neither action moves shelves or the page.
export function createShelfMapControls(root,onZoom){
 let svg,zone,base,view,scale=1,gesture=null,suppressUntil=0;
 function viewport(){return root.querySelector('.zone-detail-map-viewport');}
 function limit(){
  const marginX=base.width*.15,marginY=base.height*.15;
  const bound=(position,start,size,visible,margin)=>{
   const min=start-margin,max=start+size-visible+margin;
   return min<=max?clamp(position,min,max):start+(size-visible)/2;
  };
  view.x=bound(view.x,base.x,base.width,view.width,marginX);
  view.y=bound(view.y,base.y,base.height,view.height,marginY);
 }
 function paint(){if(!svg)return;limit();svg.setAttribute('viewBox',`${view.x} ${view.y} ${view.width} ${view.height}`);svg.dataset.zoom=String(scale);onZoom(scale);}
 function refresh(target){
  const next=root.querySelector('.zone-detail-svg');if(!next)return;
  if(next!==svg){
   const nextZone=next.dataset.zoneId;const oldBase=base,oldView=view;const same=nextZone===zone;
   const b=next.viewBox.baseVal;svg=next;zone=nextZone;base={x:b.x,y:b.y,width:b.width,height:b.height};
   if(!same)scale=1;
   view={x:base.x,y:base.y,width:base.width/scale,height:base.height/scale};
   if(same&&oldBase&&oldView){view.x=base.x+(oldView.x+oldView.width/2-oldBase.x)/oldBase.width*base.width-view.width/2;view.y=base.y+(oldView.y+oldView.height/2-oldBase.y)/oldBase.height*base.height-view.height/2;}
   gesture=null;
  }
  if(target&&scale>1){view.x=target.x-view.width/2;view.y=target.y-view.height/2;}
  paint();
 }
 function zoomTo(next,anchor){
  if(!svg)return;next=clamp(next,.5,4);const ratio=scale/next;
  const p=anchor||{x:view.x+view.width/2,y:view.y+view.height/2};
  view={x:p.x-(p.x-view.x)*ratio,y:p.y-(p.y-view.y)*ratio,width:base.width/next,height:base.height/next};scale=next;paint();
 }
 function action(name){refresh();if(name==='reset'){scale=1;view={...base};paint();}else zoomTo(scale+(name==='in'?.25:-.25));}
 root.addEventListener('wheel',event=>{
  if(!event.target.closest('.zone-detail-map-viewport')||event.ctrlKey||event.metaKey)return;
  refresh();if(!svg)return;event.preventDefault();
  const matrix=svg.getScreenCTM();if(!matrix)return;
  const point=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
  zoomTo(scale*Math.exp(-clamp(event.deltaY,-200,200)*.003),point);
 },{passive:false});
 root.addEventListener('pointerdown',event=>{
  if(event.button!==0||!event.target.closest('.zone-detail-map-viewport')||gesture)return;
  suppressUntil=0;refresh();if(!svg)return;const matrix=svg.getScreenCTM();if(!matrix)return;
  gesture={id:event.pointerId,startX:event.clientX,startY:event.clientY,inverse:matrix.inverse(),view:{...view},dragged:false};
 });
 root.addEventListener('pointermove',event=>{
  const g=gesture;if(!g||g.id!==event.pointerId)return;
  if(!g.dragged&&Math.hypot(event.clientX-g.startX,event.clientY-g.startY)<4)return;
  if(!g.dragged){g.dragged=true;viewport()?.setPointerCapture(event.pointerId);viewport()?.classList.add('panning');}
  event.preventDefault();const a=new DOMPoint(g.startX,g.startY).matrixTransform(g.inverse),b=new DOMPoint(event.clientX,event.clientY).matrixTransform(g.inverse);
  view={...g.view,x:g.view.x+a.x-b.x,y:g.view.y+a.y-b.y};paint();
 });
 function finish(event){const g=gesture;if(!g||g.id!==event.pointerId)return;if(g.dragged)suppressUntil=Date.now()+350;gesture=null;const node=viewport();node?.classList.remove('panning');if(node?.hasPointerCapture(event.pointerId))node.releasePointerCapture(event.pointerId);}
 root.addEventListener('pointerup',finish);root.addEventListener('pointercancel',finish);
 root.addEventListener('pointerleave',event=>{if(gesture&&!gesture.dragged)finish(event);});
 root.addEventListener('lostpointercapture',()=>{gesture=null;viewport()?.classList.remove('panning');});
 root.addEventListener('click',event=>{if(Date.now()<suppressUntil&&event.target.closest('.zone-detail-map-viewport')){event.preventDefault();event.stopImmediatePropagation();}},{capture:true});
 const resizeSelector='[data-map-resize]';
 let resize;
 function resizeMap(height){
  const max=Math.max(180,Math.min(600,window.innerHeight*.6));
  root.style.setProperty('--shelf-map-height',`${Math.round(clamp(height,110,max))}px`);
 }
 root.addEventListener('pointerdown',event=>{
  const handle=event.target.closest(resizeSelector);
  if(!handle||event.button!==0||resize)return;
  resize={id:event.pointerId,y:event.clientY,height:viewport().clientHeight};
  handle.setPointerCapture(event.pointerId);
  event.preventDefault();
 });
 root.addEventListener('pointermove',event=>{
  if(resize?.id===event.pointerId)resizeMap(resize.height+event.clientY-resize.y);
 });
 root.addEventListener('lostpointercapture',event=>{
  if(resize?.id===event.pointerId)resize=null;
 });
 root.addEventListener('keydown',event=>{
  if(!event.target.matches(resizeSelector))return;
  if(event.key==='ArrowUp'||event.key==='ArrowDown'){
   event.preventDefault();
   resizeMap(viewport().clientHeight+(event.key==='ArrowUp'?-20:20));
  }
  if(event.key==='Home'){event.preventDefault();root.style.removeProperty('--shelf-map-height');}
 });
 return {refresh,action,setZoom(value){refresh();zoomTo(value);}};
}
