/* JOYN — Sales pages layout helper (presentation only).
   On New / Edit / Details the page has two columns. Whichever column is shorter is pinned (position:sticky)
   so it stays in view while the longer one scrolls — no empty space under it. No data or behaviour is touched. */
(function(){
 'use strict';
 var GAP=16,raf=0;
 function clear(c){c.classList.remove('slx-stick');c.style.top=''}
 function apply(){
  raf=0;
  var grids=document.querySelectorAll('.pu-form.slx2 .pu-grid');
  for(var i=0;i<grids.length;i++){
   var g=grids[i],cols=[].filter.call(g.children,function(c){return c.classList&&c.classList.contains('pu-col')});
   cols.forEach(clear);
   if(cols.length!==2)continue;
   var tracks=getComputedStyle(g).gridTemplateColumns.split(' ').length;
   if(tracks<2)continue;                       /* single column on phones: nothing to pin */
   var h0=cols[0].offsetHeight,h1=cols[1].offsetHeight;
   if(Math.abs(h0-h1)<32)continue;             /* about equal: no gap worth filling */
   var s=h0<h1?cols[0]:cols[1],sh=Math.min(h0,h1),vh=window.innerHeight;
   s.classList.add('slx-stick');
   /* if the pinned column is taller than the screen, pin its bottom edge instead so all of it can be reached */
   s.style.top=(sh+GAP>vh?vh-sh-GAP:GAP)+'px';
  }
 }
 function queue(){if(!raf)raf=requestAnimationFrame(apply)}
 new MutationObserver(queue).observe(document.documentElement,{childList:true,subtree:true});
 window.addEventListener('resize',queue);
 window.addEventListener('load',queue);
 queue();
})();