                                                                                                                                   (() => {const t
                                                                                                                                 =  t  => document .
                                                                                                                              querySelector (t), e = t
                                                                                                                             (     "canvas.living-raven"
                                                                                                                           ) , n = e ?. getContext ( "2d"
                                                                                                                          ) ; if (!n)       return ; const {
                                                                                                                        sin :o, cos           : i, exp : c, min:
                                                                                                                       s , max : l,     PI     : r, abs : a} =Math, h
                                                                                                                      = (t, e, n) =>          t + (e - t) *n, u=t=>(1-
                                                                                                                     i(r * l(0, s(1, t      )))) / 2, d = t=>t>0?
                                                                                                                  o(6 * t) * c( - 1.8 * t) : 0, f=matchMedia(
                                                                                                               "(prefers-reduced-motion: reduce)" ) , m =
                                                                                                            t( ".raven-motion" ), g=t(".home-thread"
                                                                                                          ), w=t(".home-intro"), p=-7, v=42,b=v+
                                                                                                       4, y =b+7, L=new Path2D("M -30 -6 Q "
                                                                                                    +   "-30 -11 -24 "  +  "-14 L 4 -29 "  +
                                                                                                 "Q 10 -37 15 " + "-31 L 18 " + "-30 L 11 "+
                                                                                               "-27 Q 11 "  + "-17 -2 -10 " + "L -3 -6 L 5 "
                                                                                            +  "0 L 1 0 L " + "-5 -2 L -4 " + "-4 L -8 -10 "
                                                                                         + "Q -14 -13 " + "-21 -10 Z" ) ,  x = new  Path2D (
                                                                                      "M -16 -13 Q "   +  "-7 -20 2 "  +  "-23 Q 2 -17 "  +
                                                                                   "-16 -13" ), P = []; for(     let t =-34; t<=0; t++)for(
                                                                                 let e=-30; e<=18; e++          ) {if(!n.isPointInPath(L, e
                                                                              , t)||e ===10&&t===-      30      )continue; const o = t<-28
                                                                           || n .isPointInPath      (x,e,      t); P.push({x:e, y:t,color:
                                                                        o ?"light":"mid"})}      const  M     = {water :"", bark:"", mid:
                                                                     "", light:""}, R=[      [p, .88]];      let k, Q, A, C,E,I,S,q,B=p,z
                                                                   =0, D=0, O=!1,Y=!      0; const F=(      ) =>O||f.matches; function H
                                                                (t){D =0; const e=      z&&!F() ?s(.05     , (t - z)/1e3):0; if(B<b&&B+
                                                             e >= b )R.push([b,      .82]); B+=e;z=t      ; n.clearRect(0, 0, k,Q);j();
                                                          const o =f.matches      ? 3:B; if(o<y)J(      o ); if(!F()&&(o < y||R.length
                                                       ) ) V()}function V      ( ) {if(Y&&!D)D =       requestAnimationFrame ( H ) }g
                                                     . onpointerdown  =      g  . onpointermove      = t => {if(F())return; R.push([
                                                  B, (t.clientX - S.      x) / S.width]); if       ( R .length > 5)R.shift(); V()};
                                               for ( const t of w.      querySelectorAll  (      ".home-link" ) ){t.onpointerenter
                                            = t.onfocus=()=>W(t      ); t.onpointerleave      = t.onblur = ()=>W(null)}function W
                                         ( t ){if(F())return;      const  e  =  t  ?.       getBoundingClientRect ( ); q = e&&e.
                                       left + e.width/2; V(      ) } t("nav#main").      append(m); m.hidden=!1;m.onclick=()=>{
                                    O=!O; m.setAttribute      (  "aria-pressed"       , String(O)); m.title = m.ariaLabel = O
                                 ?  "Resume motion"  :      "Hold still";z=0      ; V()};new IntersectionObserver((([t])=>{Y
                              =t.isIntersecting;z=0;      V()})).observe(      e); new ResizeObserver(X).observe(w);window
                            .  addEventListener  (      "resize", X);      matchMedia ( "(prefers-color-scheme: dark)" ).
                         onchange=X; f.onchange      =V;document      . documentElement . dataset .ravenLiving = "true"
                      ; X ( ) ; function X(){      const o =      t( ".hero-portrait" ).getBoundingClientRect(), i =g
                   .  getBoundingClientRect      (); k=      document . documentElement . clientWidth; Q = Math.ceil
                (i.bottom + scrollY); E =      o.      width/2; A=o.left+E; C=o.bottom+scrollY; I=l(1, s(E, (A-E-6
              )/1.72)); S={x:i.left, y:          Q - i.height/2, width:i.width}; const r=s(devicePixelRatio, 3);
            e.width =k*r; e.height=Q      * r; e.style.height =Q+"px"; n.scale(r, r); const c=getComputedStyle
          ( document . documentElement ) ; for (const t in M)M[t] = c.getPropertyValue( "--raven-" + t); V(
        )}function Z(t, e, o, i, c = .88){const s = (E + 9) **2-(t-A)**2; if(s>0)e=l(e, C-E+Math.sqrt(s))
       ; n .fillStyle = M[i]; n.globalAlpha                     = c; n.beginPath(); n.arc(t, e, o, 0, 2
      * r ) ; n .fill()}function j(){                                while ( R . length &&(f.matches
     || B - R[0][0] > 4))R.shift(                                        ) ; const t = Array.from(
    {length : 12}, ((t, e) =>{                                              const n = (e +1)*r;
   return  R . reduce(((t,                                                  [e, i]) => {const r
  = B - e; return t+16*                                                      o(n * i) *o(n*.52
 * r) * c(-1.5*r)/n                                                           }), 0)})), e =s
 (92, l(1, Math.                                                              round ( S.width
 /7.4))); for                                                                  (let n = 0; n
<= e; n++                                                                       ) { const i
= n/e,                                                                           l = S.x+i
* S                                                                              . width ,
                                                                                  h =o(r*
                                                                                  i), u=t.
                                                                                  reduce  (
                                                                                  ((t, e, n
                                )=>                                               t +e*o((n+                                                                    1) *
           r *i                 )),                                                0), d =q?4*                                                               c( -
              ( ((             l-q                                                   ) / 37)**2)                                                          ) :0
                 , f=         s(1                                                      , a(u) /6+d                                         /4)         ; Z(l
                    , S.y    +13                                                         * Math.tanh                                        (u/     13) -
                        d, 1+.5                                                            * h, f >.2?                                       "water" :
                           "mid"                                                             , .05 + .43                                      * h+.5
                              * f)}}                                                           function G(                                 t){if(t
                                 >=0&&t                                             <=v)return Z;let e=0;return(n                       ,c,l,a  )=>
{const d=e++,f=37*d%157/156,m=d*.618033989                                      % 1, g=t<0?t-p-2.3*(1-f):b-t+1.5*(1-f)+              .55*m,w=g/(b-v),y=2*r*(3*f+d/5)+2.4
*t, L=o(r*f)*u(1+g/(t<0?.9:4)), x=s(k-6, A+390)-m*s(40,k*                        .023), P=C+I*(.2+.15*m),M=h(S.x+       f*S.width, x,u(w/.35)),R=h(S.y+15*L*o(y),P,u((w-
.24)/.38)), Q=u((w-.55)/.45), E=h((.51+.34*i(y))*L,.88,Q);Z(h(M,n,Q),h(R,c,Q),h(1,l,Q),Q<.6?"water":a,E)}}function J(t){const e=G(t),n=e=>u((t-e)/.55),c=n(9)-n(15.6)+n(
31.2), s=o(r*c),a=u((t-40.3)/1.2)-u((t-41.8)/.25),f=.08*u((t-24.3)/.5)+.14*d(t-24.6)-.12*d(t-v+.1),m=E+1.64*I;function g(t){const e=t/(E+.65*I)
, n=(.28-f-.08*a)*l(0,e)**2.6;return C+I*(.22-.37*o(1.62*e)**2-n+.01*o(12*e))}for(let t=0;t<190;t++){const n=t/190,o=m*(2*n-1);e(A+o,g(o),I*h
                                    (.02, .011,n),"bark")}for(const[t,n]of[[-.89,-1],[-.56,1],[.36,1],[.65,1],[.88,-1]])
                                                         {const i


                                                   =t*m,c=g(i);for(let t=0;t                                                           <16;t++){const s=t/15,l=o
                                             (r*s)*(t%2?1:-1); e(A+i+I*.22*n*s,c-I                                               *(.19*s+.05*l),.87,t<6?"bark":"light"
)}}                                     const w=E+I*(.76+.2*c), p=i(r*c), b=.32*o(t*1.4                                     ), y=.08*o(t*1.6)+.47*a+(q?.15:0);P.forEach(
(({x:n,y:                         i, color:c},l)=>{                         const a =o(u((-i-                         14)/10)*y), h=n-(                         i+25)*a,
d=i+(n-8)*a+b*i/34, f=h*p+6*s*o(l*37),m=u((t-                                     21.5-.013*(18-n)-.21*o(l*37))/2.5), v=o(r*m), L                                     =2
   *m-1, x=A+L*(w-I*.031*f),P=g(w*L)+I*(                                               .031*d*(1-v)-.07*s),M=v*I*(.06+.09*o(
         l*19+6*t));e(x,P+M,I*.015                                                           ,v>.3?"water":c)}))}})();
