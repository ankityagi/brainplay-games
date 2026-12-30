// draws a pretend child (plain clothes, no gloves) for the tracker to find. p in px (NOT mirrored: raw camera picture)
export function room(x,w,h){ const g=x.createLinearGradient(0,0,0,h); g.addColorStop(0,'#cfc6b8'); g.addColorStop(1,'#b8ac9a'); x.fillStyle=g; x.fillRect(0,0,w,h); x.fillStyle='#8d7358'; x.fillRect(0,h*.84,w,h*.16); x.fillStyle='#5d7f8f'; x.fillRect(w*.04,h*.5,w*.2,h*.36); x.fillStyle='#e9e4da'; x.fillRect(w*.74,h*.08,w*.18,h*.3); x.fillStyle='#87b3cc'; x.fillRect(w*.755,h*.1,w*.15,h*.26); x.fillStyle='#6b4f36'; x.fillRect(w*.8,h*.58,w*.17,h*.3); }
export function person(x,p,u,o={}){ const skin=o.skin||'#c98f6b', shirt=o.shirt||'#3f6fb5', pants=o.pants||'#3b3f4a';
 x.lineCap='round'; x.lineJoin='round'; const L=(a,b,w,c)=>{x.strokeStyle=c;x.lineWidth=w*u;x.beginPath();x.moveTo(a.x,a.y);x.lineTo(b.x,b.y);x.stroke();};
 for(const [h,k,a] of [[11,13,15],[12,14,16]]){L(p[h],p[k],.3,pants);L(p[k],p[a],.24,pants);x.fillStyle='#e8e8ea';x.beginPath();x.ellipse(p[a].x,p[a].y+.06*u,.17*u,.1*u,0,0,7);x.fill();}
 L(p[5],p[6],.2,shirt); x.fillStyle=shirt; x.beginPath(); x.moveTo(p[5].x+(p[5].x>p[6].x?.06:-.06)*u,p[5].y-.06*u); x.lineTo(p[6].x+(p[6].x>p[5].x?.06:-.06)*u,p[6].y-.06*u); x.lineTo(p[12].x+(p[12].x>p[11].x?.1:-.1)*u,p[12].y+.06*u); x.lineTo(p[11].x+(p[11].x>p[12].x?.1:-.1)*u,p[11].y+.06*u); x.closePath(); x.fill();
 const n={x:(p[5].x+p[6].x)/2,y:(p[5].y+p[6].y)/2}; L(n,{x:p[0].x,y:p[0].y+.2*u},.2,skin);
 x.fillStyle=skin;x.beginPath();x.ellipse(p[0].x,p[0].y-.04*u,.25*u,.32*u,0,0,7);x.fill();
 x.fillStyle='#2b1c14';x.beginPath();x.ellipse(p[0].x,p[0].y-.2*u,.27*u,.2*u,0,Math.PI,2*Math.PI);x.fill();
 for(const s of [-1,1]){x.fillStyle='#fff';x.beginPath();x.ellipse(p[0].x+s*.095*u,p[0].y-.08*u,.045*u,.03*u,0,0,7);x.fill();x.fillStyle='#20140f';x.beginPath();x.arc(p[0].x+s*.095*u,p[0].y-.08*u,.024*u,0,7);x.fill();}
 x.strokeStyle='#a06a4c';x.lineWidth=.03*u;x.beginPath();x.moveTo(p[0].x,p[0].y-.03*u);x.lineTo(p[0].x-.02*u,p[0].y+.05*u);x.stroke();x.strokeStyle='#8a3f38';x.beginPath();x.moveTo(p[0].x-.07*u,p[0].y+.13*u);x.quadraticCurveTo(p[0].x,p[0].y+.18*u,p[0].x+.07*u,p[0].y+.13*u);x.stroke();
 for(const [s,e,w] of [[5,7,9],[6,8,10]]){L(p[s],p[e],.18,shirt);L(p[e],p[w],.125,skin);const a=Math.atan2(p[w].y-p[e].y,p[w].x-p[e].x);x.fillStyle=skin;x.beginPath();x.ellipse(p[w].x+Math.cos(a)*.1*u,p[w].y+Math.sin(a)*.1*u,.13*u,.085*u,a,0,7);x.fill();}
}
