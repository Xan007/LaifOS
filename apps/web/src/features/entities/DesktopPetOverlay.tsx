import {useState,useEffect,useRef} from 'react';
import {motion,useReducedMotion} from 'motion/react';
import {usePlatform,type DesktopPetVisualPayload} from '@laifos/platform';

export function DesktopPetOverlay(){
 const {windowControl:control}=usePlatform();
 const [visual,setVisual]=useState<DesktopPetVisualPayload|null>(null);
 const [pulse,setPulse]=useState(0);
 const image=useRef<HTMLImageElement>(null);
 const reduce=useReducedMotion();
 useEffect(()=>{
   const nodes=[document.documentElement,document.body,document.getElementById('root')!];
   const previous=nodes.map(node=>node.style.background);
   nodes.forEach(node=>{node.style.background='transparent'});
   void control.setIgnoreCursorEvents(true).catch(()=>undefined);
   const stop=control.onDesktopPetVisual(setVisual);
   const reactions=control.onDesktopPetReaction(()=>setPulse(n=>n+1));
   return ()=>{stop();reactions();nodes.forEach((node,i)=>{node.style.background=previous[i]})};
 },[control]);
 useEffect(()=>{
   if(!visual||!image.current||reduce||visual.frames<2)return;
   const animation=image.current.animate([{transform:'translateX(0)'},{transform:'translateX(-100%)'}],{
     duration:1000*visual.frames/visual.fps,easing:'steps('+visual.frames+')',iterations:Infinity
   });
   return ()=>animation.cancel();
 },[visual,reduce,pulse]);
 if(!visual)return null;
 const wander=!reduce && visual.movementMode==='wander';
 return <motion.main className="absolute bottom-4 left-1/2 -ml-16 size-32"
   animate={{x:wander?[-120,120,-120]:0}} transition={{duration:wander?18:0,repeat:wander?Infinity:0}}>
   <motion.div key={pulse} className="size-full overflow-hidden" animate={{y:!reduce&&pulse?[0,-16,0]:0}} transition={{duration:.48}}>
     <img ref={image} src={visual.spriteDataUrl} alt={visual.name} className="h-full max-w-none" style={{width:visual.frames*128}}/>
   </motion.div>
 </motion.main>;
}
