/* night-shift-diorama :: render.js
   Raw WebGL1 renderer: shadow-mapped key light, 12 point/spot lights, moonlight
   "cookie" through the windows, baked contact shadows, procedural floor/walls/rug,
   emissive atlas screens, additive FX (glows, god rays, dust, rain, steam, markers)
   and a rain-on-glass window shader. Falls back to a canvas 2D painter's renderer. */
(function () {
    'use strict';
    var ND = (window.ND = window.ND || {});
    var M = ND.M, U = ND.U, W = ND.World;
    var NL = 12;

    /* ===================================================================== shaders */
    var COMMON_V = [
        'attribute vec3 aPos;attribute vec3 aNor;attribute vec3 aCol;attribute vec2 aUv;attribute vec4 aExt;',
        'uniform mat4 uVP;uniform mat4 uM;uniform float uT;uniform float uIntro;',
        'float bOut(float t){if(t<1./2.75)return 7.5625*t*t;if(t<2./2.75){t-=1.5/2.75;return 7.5625*t*t+.75;}if(t<2.5/2.75){t-=2.25/2.75;return 7.5625*t*t+.9375;}t-=2.625/2.75;return 7.5625*t*t+.984375;}',
        'vec3 disp(vec3 wp){',
        '  if(abs(aExt.y-6.)<.5){float w=aUv.y;wp.x+=sin(uT*1.1+wp.y*1.7+wp.z*.9)*.035*w;wp.z+=cos(uT*.9+wp.x*1.3+wp.y)*.03*w;}',
        '  if(uIntro<4.&&aExt.w>0.){float u=clamp((uIntro-aExt.w*1.5)/.6,0.,1.);wp.y+=(1.-bOut(u))*7.;}',
        '  return wp;}'
    ].join('\n');

    var MAIN_V = COMMON_V + [
        'uniform mat4 uShM;',
        'varying vec3 vPos;varying vec3 vNor;varying vec3 vCol;varying vec2 vUv;varying vec4 vExt;varying vec4 vSh;',
        'void main(){vec4 wp=uM*vec4(aPos,1.);wp.xyz=disp(wp.xyz);',
        ' vPos=wp.xyz;vNor=(uM*vec4(aNor,0.)).xyz;vCol=aCol;vUv=aUv;vExt=aExt;',
        ' vSh=uShM*vec4(wp.xyz+normalize(vNor)*.04,1.);',
        ' gl_Position=uVP*wp;}'
    ].join('\n');

    var MAIN_F = [
        'precision highp float;',
        'varying vec3 vPos;varying vec3 vNor;varying vec3 vCol;varying vec2 vUv;varying vec4 vExt;varying vec4 vSh;',
        'uniform vec3 uCam;uniform float uT;',
        'uniform vec4 uLP[' + NL + '];uniform vec3 uLC[' + NL + '];uniform vec4 uLS[' + NL + '];',
        'uniform vec3 uKeyDir;uniform vec3 uKeyCol;uniform sampler2D uShadow;uniform float uShSize;',
        'uniform vec3 uMoon;uniform vec3 uMoonCol;uniform sampler2D uAtlas;uniform sampler2D uAO;',
        'uniform vec3 uBlob0;uniform vec3 uBlob1;uniform float uHover;uniform float uHi;',
        'uniform vec3 uSky;uniform vec3 uGround;uniform float uFlash;uniform float uExpo;uniform float uLed;uniform float uScreens;',
        'float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}',
        'float nz(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x),mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.,1.)),f.x),f.y);}',
        'float unpk(vec4 c){return dot(c,vec4(1.,1./255.,1./65025.,1./16581375.));}',
        'float shad(){vec3 p=vSh.xyz/vSh.w*.5+.5;if(p.x<0.||p.x>1.||p.y<0.||p.y>1.||p.z>1.)return 1.;',
        ' float s=0.;float px=1.25/uShSize;',
        ' for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){s+=step(p.z-.0018,unpk(texture2D(uShadow,p.xy+vec2(float(i),float(j))*px)));}',
        ' return s/9.;}',
        'float win(float a,float b,float a0,float a1,float b0,float b1){',
        ' float e=.06;float m=smoothstep(a0+.06,a0+.06+e,a)*smoothstep(a1-.06,a1-.06-e,a)*smoothstep(b0+.06,b0+.06+e,b)*smoothstep(b1-.06,b1-.06-e,b);',
        ' m*=smoothstep(.03,.07,abs(a-(a0+a1)*.5));m*=smoothstep(.02,.06,abs(b-3.23));return m;}',
        'float moon(vec3 p){float c=0.;',
        ' if(p.z>-5.1){float t=(p.z+5.12)/uMoon.z;vec3 h=p-uMoon*t;c+=win(h.x,h.y,-3.2,-.4,1.9,4.1);}',
        ' if(p.x>-6.1){float t=(p.x+6.12)/uMoon.x;vec3 h=p-uMoon*t;c+=win(h.z,h.y,-3.9,-1.5,1.9,4.1);}',
        ' return c;}',
        'vec3 tl(vec3 c){return pow(c,vec3(2.2));}',
        'void main(){',
        ' vec3 N=normalize(vNor);vec3 V=normalize(uCam-vPos);if(dot(N,V)<0.)N=-N;',
        ' float mat=vExt.y;float emi=vExt.x;vec3 alb=vCol;float spec=.04;float gl=12.;',
        ' vec3 E=vec3(0.);',
        ' if(mat>.5&&mat<1.5){',
        '  float bw=.42;float bi=floor(vPos.x/bw);float off=h21(vec2(bi,3.1))*3.;float zl=(vPos.z+off)/2.6;float bj=floor(zl);',
        '  float r=h21(vec2(bi,bj));alb*=.78+.38*r;alb*=mix(vec3(1.),vec3(1.06,.95,.86),h21(vec2(bj,bi+.5)));',
        '  float gr=nz(vec2(vPos.x*16.,vPos.z*1.4+bi*7.));alb*=.86+.24*gr;',
        '  float sx=fract(vPos.x/bw);float sz=fract(zl);',
        '  float seam=smoothstep(0.,.03,sx)*smoothstep(1.,.97,sx)*smoothstep(0.,.008,sz)*smoothstep(1.,.992,sz);',
        '  alb*=.5+.5*seam;spec=.22;gl=40.;',
        ' }else if(mat>1.5&&mat<2.5){',
        '  float tg=abs(N.x)>.5?vPos.z:vPos.x;',
        '  alb*=.93+.1*nz(vec2(tg*4.,vPos.y*4.))+.03*nz(vec2(tg*40.,vPos.y*40.));',
        '  if(vPos.y<1.12){alb*=vec3(.82,.9,1.)*.85;float g=fract(tg/.55);alb*=.72+.28*smoothstep(0.,.05,g)*smoothstep(1.,.95,g);}',
        ' }else if(mat>2.5&&mat<3.5){',
        '  vec3 t=tl(texture2D(uAtlas,vUv).rgb);float sl=.9+.1*sin(vUv.y*1400.);',
        '  E=t*emi*sl*uScreens;alb=t*.15;',
        ' }else if(mat>3.5&&mat<4.5){alb*=tl(texture2D(uAtlas,vUv).rgb);',
        ' }else if(mat>4.5&&mat<5.5){emi*=mix(1.,.15+.85*step(.4,fract(uT*vUv.y+vUv.x)),uLed);',
        ' }else if(mat>6.5&&mat<7.5){',
        '  vec2 q=vUv-.5;vec2 a=abs(q);float b=max(a.x,a.y);',
        '  vec3 c1=tl(vec3(.55,.2,.18)),c2=tl(vec3(.85,.62,.36)),c3=tl(vec3(.18,.3,.35)),c4=tl(vec3(.92,.84,.7));',
        '  vec3 c=c1;',
        '  if(b>.46)c=c3;else if(b>.43)c=c4;else if(b>.40)c=c1;else if(b>.37)c=c2;',
        '  float dm=a.x*1.3+a.y*1.7;',
        '  if(b<.34){c=mix(c1,c2,step(.5,fract(dm*7.)));if(dm<.18)c=c3;if(dm<.1)c=c4;}',
        '  float f=nz(vPos.xz*60.);alb=c*(.85+.25*f);',
        '  if(b>.495)alb*=.6;',
        ' }else if(mat>7.5&&mat<8.5){emi*=.55+.45*sin(uT*vUv.y*2.+vUv.x*6.283);',
        ' }else if(mat>9.5&&mat<10.5){alb*=.88+.22*nz(vPos.xz*30.+vPos.y*30.);',
        ' }else if(mat>10.5){float g=nz(vec2((vPos.x+vPos.z)*2.5,vPos.y*28.+(vPos.x-vPos.z)*3.));alb*=.82+.3*g;spec=.1;gl=24.;}',
        ' if(mat>5.5&&mat<6.5){alb*=.9+.15*nz(vPos.xy*9.);}',
        // ambient + contact shadows
        ' vec2 auv=vec2((vPos.x+6.)/12.,(vPos.z+5.)/10.);',
        ' float ao=mix(1.,texture2D(uAO,auv).r,smoothstep(1.2,0.,vPos.y));',
        ' float bl=1.-.55*smoothstep(uBlob0.z,0.,length(vPos.xz-uBlob0.xy))*smoothstep(.6,0.,vPos.y);',
        ' bl*=1.-.5*smoothstep(uBlob1.z,0.,length(vPos.xz-uBlob1.xy))*smoothstep(.4,0.,vPos.y);',
        ' ao*=bl;',
        ' vec3 Lt=mix(uGround,uSky,N.y*.5+.5)*ao;',
        ' float nk=max(dot(N,-uKeyDir),0.);',
        ' if(nk>0.)Lt+=uKeyCol*nk*shad()*mix(1.,ao,.5);',
        ' Lt+=uMoonCol*moon(vPos)*max(dot(N,-uMoon),0.);',
        ' vec3 S=vec3(0.);',
        ' for(int i=0;i<' + NL + ';i++){',
        '  vec3 d=uLP[i].xyz-vPos;float dist=length(d);',
        '  if(dist>uLP[i].w||dot(uLC[i],uLC[i])<1e-5)continue;',
        '  vec3 l=d/max(dist,.001);',
        '  float at=1.-dist/uLP[i].w;at*=at;',
        '  if(uLS[i].w>-1.5){float cd=dot(-l,normalize(uLS[i].xyz));at*=smoothstep(uLS[i].w,uLS[i].w+.3,cd)*.9+.1;}',
        '  float nl=dot(N,l);float w=max(nl,0.)*.8+max(nl*.5+.5,0.)*.2;',
        '  vec3 c=uLC[i]*at;Lt+=c*w*mix(1.,ao,.6);',
        '  vec3 H=normalize(l+V);S+=c*pow(max(dot(N,H),0.),gl)*spec*max(nl,0.)*(gl*.12);',
        ' }',
        ' vec3 col=alb*Lt+S+E+vCol*emi;',
        ' col+=alb*uFlash*vec3(.55,.65,1.)*(.35+.65*max(dot(N,normalize(vec3(.6,.3,.7))),0.));',
        ' if(abs(vExt.z-uHover)<.5&&uHover>.5){float fr=1.-max(dot(N,V),0.);col+=vec3(1.,.72,.4)*uHi*(.06+.55*fr*fr)+alb*uHi*.35;}',
        ' col*=uExpo;',
        ' col=(col*(2.51*col+.03))/(col*(2.43*col+.59)+.14);',
        ' gl_FragColor=vec4(pow(clamp(col,0.,1.),vec3(1./2.2)),1.);}'
    ].join('\n');

    var SH_V = COMMON_V + 'varying float vZ;void main(){vec4 wp=uM*vec4(aPos,1.);wp.xyz=disp(wp.xyz);gl_Position=uVP*wp;vZ=gl_Position.z*.5+.5;}';
    var SH_F = 'precision highp float;varying float vZ;vec4 pk(float d){vec4 e=fract(d*vec4(1.,255.,65025.,16581375.));e-=e.yzww*vec4(1./255.,1./255.,1./255.,0.);return e;}void main(){gl_FragColor=pk(clamp(vZ,0.,1.));}';

    var FX_V = [
        'attribute vec3 aCen;attribute vec2 aCor;attribute vec3 aCol;attribute vec4 aPar;',
        'uniform mat4 uV;uniform mat4 uP;uniform float uT;uniform float uGrp[16];uniform float uMk[16];uniform float uMv[16];uniform vec4 uRip;uniform float uMo;',
        'varying vec2 vC;varying vec3 vCol;varying float vK;varying float vA;',
        'void main(){float k=aPar.y;float sz=aPar.x;float ph=aPar.z;int g=int(aPar.w+.5);',
        ' vec3 c=aCen;vCol=aCol;vK=k;vC=aCor;vA=uGrp[g];vec4 vp;',
        ' if(k<.5){vp=uV*vec4(c,1.);vp.xy+=aCor*sz;vp.z+=sz*.6;vA*=.93+.07*sin(uT*7.+ph)*uMo;}',
        ' else if(k<1.5){float m=uMk[g];float pu=1.+.08*sin(uT*3.+ph)*uMo;',
        '  vec3 p=c+vec3(aCor.x,0.,aCor.y)*sz*pu*(.9+m*.25);vp=uV*vec4(p,1.);vA=m;',
        '  vCol=mix(vec3(1.,.66,.3),vec3(.35,1.,.75),uMv[g]);}',
        ' else if(k<2.5){vp=uV*vec4(c,1.);}',
        ' else if(k<3.5){vec3 p=c+vec3(sin(uT*.31+ph)*.18,sin(uT*.23+ph*1.3)*.22,cos(uT*.27+ph)*.18)*uMo;vp=uV*vec4(p,1.);vp.xy+=aCor*sz;vA*=.5+.5*sin(uT*1.7+ph*3.);}',
        ' else if(k<4.5){vec3 p=c;p.y=mod(c.y-uT*(8.+ph*5.),12.)-2.;p.x+=p.y*.06;vp=uV*vec4(p,1.);vp.xy+=vec2(aCor.x*sz,aCor.y*sz*16.);vA*=.55*smoothstep(-2.,-1.,p.y);}',
        ' else if(k<5.5){float lf=fract(uT*.33*uMo+ph);vec3 p=c+vec3(sin(lf*6.+ph*20.)*.05,lf*.6,cos(lf*5.+ph*10.)*.04);',
        '  vp=uV*vec4(p,1.);vp.xy+=aCor*sz*(.4+lf*1.5);vA*=sin(lf*3.1416)*.32;}',
        ' else {float age=uT-uRip.z;vec3 p=vec3(uRip.x,.035,uRip.y)+vec3(aCor.x,0.,aCor.y)*sz*(.25+age*1.7);vp=uV*vec4(p,1.);vA=uRip.w*clamp(1.-age/.7,0.,1.);}',
        ' gl_Position=uP*vp;}'
    ].join('\n');
    var FX_F = [
        'precision mediump float;varying vec2 vC;varying vec3 vCol;varying float vK;varying float vA;',
        'void main(){float a;',
        ' if(vK<.5){float r=dot(vC,vC);a=exp(-r*4.2)*(1.-smoothstep(.8,1.,r));}',
        ' else if(vK<1.5||vK>5.5){float r=length(vC);a=smoothstep(.72,.84,r)*smoothstep(1.,.9,r)+smoothstep(.9,.0,r)*.18;}',
        ' else if(vK<2.5){a=.11*pow(1.-vC.x,1.3)*smoothstep(0.,.35,vC.y)*smoothstep(1.,.65,vC.y);}',
        ' else if(vK<3.5){float r=dot(vC,vC);a=(1.-smoothstep(.2,1.,r));}',
        ' else if(vK<4.5){a=(1.-abs(vC.x))*(1.-smoothstep(.2,1.,abs(vC.y)));}',
        ' else{float r=dot(vC,vC);a=exp(-r*3.);}',
        ' gl_FragColor=vec4(vCol*a*vA,0.);}'
    ].join('\n');

    var WIN_V = 'attribute vec3 aPos;attribute vec3 aUvA;uniform mat4 uVP;uniform vec3 uCam;varying vec2 vUv;varying vec3 vV;varying float vAx;void main(){vUv=aUvA.xy;vAx=aUvA.z;vV=aPos-uCam;gl_Position=uVP*vec4(aPos,1.);}';
    var WIN_F = [
        'precision mediump float;',
        'uniform float uT;uniform sampler2D uTex;uniform sampler2D uBlur;uniform float uHasTex;uniform float uRain;uniform float uFlash;uniform float uFire;',
        'varying vec2 vUv;varying vec3 vV;varying float vAx;',
        'float h2(vec2 p){p=fract(p*vec2(233.34,851.73));p+=dot(p,p+23.45);return fract(p.x*p.y);}',
        'vec3 city(vec2 uv,float blur){vec3 col=mix(vec3(.012,.02,.05),vec3(.03,.05,.12),uv.y);col+=vec3(.14,.07,.03)*smoothstep(.7,0.,uv.y);',
        ' for(int i=0;i<3;i++){float fi=float(i);vec2 g=uv*vec2(6.+fi*5.,4.+fi*3.)+vec2(fi*3.7,fi*1.3);vec2 id=floor(g);vec2 f=fract(g)-.5;',
        '  float r=h2(id+fi*17.);vec2 o=vec2(h2(id*1.31+2.),h2(id*2.17+5.))-.5;float sz=.12+.16*h2(id*3.7);float soft=mix(.02,sz*.9,blur);',
        '  float m=smoothstep(sz,sz-soft,length(f-o*.35))*step(.45,r);float pk=h2(id*5.9);',
        '  vec3 c=pk<.5?vec3(1.,.62,.25):pk<.72?vec3(.3,.85,1.):vec3(.95,.9,.8);',
        '  col+=c*m*(.35+.6*h2(id*7.3))*smoothstep(1.05,.25,uv.y)*(1.-fi*.15);}',
        ' return col;}',
        'vec4 runner(vec2 p,float cols,float t,float seed){float cx=floor(p.x*cols);float n=h2(vec2(cx,seed));if(n>uRain*.85+.1)return vec4(0.);',
        ' float sp=.05+.07*h2(vec2(cx,seed+1.));float yd=1.15-fract(t*sp+n*9.)*1.35;float fx=fract(p.x*cols)-.5;',
        ' float xd=(h2(vec2(cx,seed+2.))-.5)*.5+sin(p.y*23.+n*6.)*.06;vec2 q=vec2(fx-xd,(p.y-yd)*cols);',
        ' float d=length(q*vec2(1.,q.y<0.?.75:1.15));float m=smoothstep(.2,.13,d);float L=7.*(.5+n);',
        ' float w=max(.004,.07*(1.-clamp(q.y/L,0.,1.)));float tr=smoothstep(w,w*.4,abs(q.x))*step(0.,q.y)*smoothstep(L,0.,q.y);',
        ' return vec4(q/.2*m,m,tr);}',
        'void main(){vec2 uv=vUv;vec2 p=uv*vec2(1.3,1.);',
        ' vec2 off=vec2(0.);float mask=0.;',
        ' vec2 g=p*16.;vec2 id=floor(g);vec2 f=fract(g)-.5;float n=h2(id);vec2 c=(vec2(h2(id+3.1),h2(id+7.7))-.5)*.55;',
        ' float life=fract(uT*.07+n*7.);float rad=.26*smoothstep(0.,.08,life)*smoothstep(1.,.55,life)*step(1.-uRain*.7,h2(id+.5));',
        ' vec2 dd=f-c;float bm=rad>.002?smoothstep(rad,rad*.55,length(dd)):0.;off+=dd/max(rad,.02)*bm*.7;mask=max(mask,bm);',
        ' vec4 a=runner(p,8.,uT,1.);vec4 b=runner(p+vec2(.37,0.),14.,uT*1.15,7.);off+=a.xy+b.xy*.6;mask=max(mask,max(a.z,b.z));',
        ' float focus=clamp(mask+max(a.w,b.w)*.75,0.,1.);',
        ' vec3 V=normalize(vV);vec2 par=(vAx>.5?vec2(V.z,V.y):vec2(-V.x,V.y))*.12;',
        ' vec2 suv=uv-off*.035+par;',
        ' vec3 col;',
        ' if(uHasTex>.5){vec2 tuv=vec2(suv.x*.55+.22+vAx*.2,1.-(suv.y*.75+.18));col=mix(texture2D(uBlur,tuv).rgb,texture2D(uTex,tuv).rgb,focus)*1.1;}',
        ' else col=city(suv,mix(1.,.15,focus));',
        ' col*=1.+mask*.4;col+=vec3(.03,.035,.05)*(1.-focus);',
        ' col+=uFlash*vec3(.5,.55,.75)*(1.2-uv.y*.5);',
        ' col+=uFire*vec3(1.,.5,.8)*smoothstep(.2,1.,uv.y)*(.5+.5*sin(uT*9.+uv.x*12.));',
        ' gl_FragColor=vec4(col,1.);}'
    ].join('\n');

    /* ===================================================================== GL helpers */
    function compile(gl, vs, fs) {
        function sh(t, s) {
            var o = gl.createShader(t);
            gl.shaderSource(o, s);
            gl.compileShader(o);
            if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(o)); return null; }
            return o;
        }
        var v = sh(gl.VERTEX_SHADER, vs), f = sh(gl.FRAGMENT_SHADER, fs);
        if (!v || !f) return null;
        var p = gl.createProgram();
        gl.attachShader(p, v); gl.attachShader(p, f);
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(p)); return null; }
        var u = {}, a = {};
        var nu = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
        for (var i = 0; i < nu; i++) {
            var info = gl.getActiveUniform(p, i), name = info.name.replace('[0]', '');
            u[name] = gl.getUniformLocation(p, name);
        }
        var na = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES);
        for (i = 0; i < na; i++) { var ai = gl.getActiveAttrib(p, i); a[ai.name] = gl.getAttribLocation(p, ai.name); }
        return { p: p, u: u, a: a };
    }
    function vbo(gl, data) {
        var b = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        return b;
    }
    function tex(gl, src, opts) {
        opts = opts || {};
        var t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        if (src) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
        else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([6, 8, 16, 255]));
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, opts.mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        if (opts.mip && src) gl.generateMipmap(gl.TEXTURE_2D);
        return t;
    }

    /* ===================================================================== GL renderer */
    function GLR(canvas, scene) {
        var gl = null;
        try {
            gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' }) ||
                canvas.getContext('experimental-webgl');
        } catch (e) { gl = null; }
        if (!gl) throw new Error('no webgl');
        this.gl = gl;
        this.canvas = canvas;
        this.scene = scene;
        this.main = compile(gl, MAIN_V, MAIN_F);
        this.shp = compile(gl, SH_V, SH_F);
        this.fxp = compile(gl, FX_V, FX_F);
        this.winp = compile(gl, WIN_V, WIN_F);
        if (!this.main || !this.shp || !this.fxp || !this.winp) throw new Error('shader');
        this.bufStruct = vbo(gl, scene.struct); this.nStruct = scene.struct.length / 15;
        this.bufProps = vbo(gl, scene.props); this.nProps = scene.props.length / 15;
        this.bufDyn = vbo(gl, scene.dynData);
        this.bufFx = vbo(gl, scene.fx); this.nFx = scene.fx.length / 12;
        this.buildWindows();
        // atlas
        this.atlas = tex(gl, ND.Atlas.canvas, { mip: true });
        this.ao = tex(gl, scene.ao);
        this.city = tex(gl, null); this.cityBlur = tex(gl, null); this.hasCity = 0;
        // shadow target
        var big = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), 2048);
        this.shSize = (window.innerWidth < 700 ? 1024 : big);
        this.shTex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, this.shTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, this.shSize, this.shSize, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        this.shFb = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.shFb);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.shTex, 0);
        var rb = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
        gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, this.shSize, this.shSize);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
        this.shOk = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        this.shM = new Float32Array(16);
        this.ident = M.ident();
        this.lost = false;
        var self = this;
        canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); self.lost = true; });
        this.kind = 'webgl';
    }
    GLR.prototype.buildWindows = function () {
        var b = W.BACK_WIN, l = W.LEFT_WIN, z = -5.16, x = -6.16;
        var d = [];
        function v(p, u, vv, ax) { d.push(p[0], p[1], p[2], u, vv, ax); }
        function q(p0, p1, p2, p3, ax) { v(p0, 0, 0, ax); v(p1, 1, 0, ax); v(p2, 1, 1, ax); v(p0, 0, 0, ax); v(p2, 1, 1, ax); v(p3, 0, 1, ax); }
        q([b.x0, b.y0, z], [b.x1, b.y0, z], [b.x1, b.y1, z], [b.x0, b.y1, z], 0);
        q([x, l.y0, l.z0], [x, l.y0, l.z1], [x, l.y1, l.z1], [x, l.y1, l.z0], 1);
        this.bufWin = vbo(this.gl, new Float32Array(d));
    };
    GLR.prototype.setCity = function (img) {
        var gl = this.gl;
        try {
            var s = document.createElement('canvas'); s.width = 1024; s.height = 640;
            s.getContext('2d').drawImage(img, 0, 0, 1024, 640);
            var t = document.createElement('canvas'); t.width = 40; t.height = 25;
            t.getContext('2d').drawImage(s, 0, 0, 40, 25);
            var b = document.createElement('canvas'); b.width = 320; b.height = 200;
            var bc = b.getContext('2d'); bc.imageSmoothingQuality = 'high'; bc.drawImage(t, 0, 0, 320, 200);
            gl.bindTexture(gl.TEXTURE_2D, this.city);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, s);
            gl.bindTexture(gl.TEXTURE_2D, this.cityBlur);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, b);
            this.hasCity = 1;
        } catch (e) { this.hasCity = 0; }
    };
    GLR.prototype.updateAtlas = function (names) {
        var gl = this.gl, A = ND.Atlas;
        gl.bindTexture(gl.TEXTURE_2D, this.atlas);
        if (names === 'all') {
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, A.canvas);
        } else {
            var cx = A.canvas.getContext('2d');
            names.forEach(function (n) {
                var r = A.R[n];
                var img = cx.getImageData(r[0], r[1], r[2], r[3]);
                gl.texSubImage2D(gl.TEXTURE_2D, 0, r[0], r[1], gl.RGBA, gl.UNSIGNED_BYTE, img);
            });
        }
        gl.generateMipmap(gl.TEXTURE_2D);
    };
    GLR.prototype.resize = function (w, h, dpr) {
        this.canvas.width = Math.round(w * dpr);
        this.canvas.height = Math.round(h * dpr);
    };
    GLR.prototype.bindGeo = function (prog, buf) {
        var gl = this.gl, a = prog.a, st = 60;
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        function at(n, size, off) { if (a[n] == null || a[n] < 0) return; gl.enableVertexAttribArray(a[n]); gl.vertexAttribPointer(a[n], size, gl.FLOAT, false, st, off); }
        at('aPos', 3, 0); at('aNor', 3, 12); at('aCol', 3, 24); at('aUv', 2, 36); at('aExt', 4, 44);
    };
    GLR.prototype.drawScene = function (prog, shadowPass) {
        var gl = this.gl, sc = this.scene, u = prog.u;
        gl.uniformMatrix4fv(u.uM, false, this.ident);
        if (!shadowPass) { this.bindGeo(prog, this.bufStruct); gl.drawArrays(gl.TRIANGLES, 0, this.nStruct); }
        this.bindGeo(prog, this.bufProps); gl.drawArrays(gl.TRIANGLES, 0, this.nProps);
        this.bindGeo(prog, this.bufDyn);
        var list = sc.dyn.list;
        for (var i = 0; i < list.length; i++) {
            var n = list[i];
            if (!n.visible || !n.count || (shadowPass && !n.cast)) continue;
            gl.uniformMatrix4fv(u.uM, false, n.m);
            gl.drawArrays(gl.TRIANGLES, n.start, n.count);
        }
    };
    GLR.prototype.render = function (st) {
        if (this.lost) return;
        var gl = this.gl, cam = st.cam;
        // ---- shadow pass
        var kd = st.keyDir;
        var eye = [1 - kd[0] * 20, 1 - kd[1] * 20, 0 - kd[2] * 20];
        var lv = M.lookAt(new Float32Array(16), eye, [1, 1, 0], [0, 1, 0]);
        var lp = M.ortho(new Float32Array(16), -9.5, 9.5, -9, 9, 5, 40);
        M.mul(this.shM, lp, lv);
        if (this.shOk && st.shadowDirty !== false) {
            var sp = this.shp;
            gl.useProgram(sp.p);
            gl.bindFramebuffer(gl.FRAMEBUFFER, this.shFb);
            gl.viewport(0, 0, this.shSize, this.shSize);
            gl.clearColor(1, 1, 1, 1);
            gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
            gl.enable(gl.DEPTH_TEST);
            gl.disable(gl.BLEND);
            gl.uniformMatrix4fv(sp.u.uVP, false, this.shM);
            gl.uniform1f(sp.u.uT, st.t);
            gl.uniform1f(sp.u.uIntro, st.intro);
            this.drawScene(sp, true);
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        }
        // ---- main pass
        gl.viewport(0, 0, this.canvas.width, this.canvas.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.DEPTH_TEST);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
        gl.disable(gl.CULL_FACE);
        var p = this.main, u = p.u;
        gl.useProgram(p.p);
        gl.uniformMatrix4fv(u.uVP, false, cam.vp);
        gl.uniformMatrix4fv(u.uShM, false, this.shM);
        gl.uniform3fv(u.uCam, cam.eye);
        gl.uniform1f(u.uT, st.t);
        gl.uniform1f(u.uIntro, st.intro);
        gl.uniform4fv(u.uLP, st.LP);
        gl.uniform3fv(u.uLC, st.LC);
        gl.uniform4fv(u.uLS, st.LS);
        gl.uniform3fv(u.uKeyDir, kd);
        gl.uniform3fv(u.uKeyCol, st.keyCol);
        gl.uniform3fv(u.uMoon, W.MOON);
        gl.uniform3fv(u.uMoonCol, st.moonCol);
        gl.uniform3fv(u.uSky, st.sky);
        gl.uniform3fv(u.uGround, st.ground);
        gl.uniform3fv(u.uBlob0, st.blob0);
        gl.uniform3fv(u.uBlob1, st.blob1);
        gl.uniform1f(u.uHover, st.hover);
        gl.uniform1f(u.uHi, st.hi);
        gl.uniform1f(u.uFlash, st.flash);
        gl.uniform1f(u.uExpo, st.expo);
        gl.uniform1f(u.uLed, st.led);
        gl.uniform1f(u.uScreens, st.screens);
        gl.uniform1f(u.uShSize, this.shSize);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.atlas); gl.uniform1i(u.uAtlas, 0);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.ao); gl.uniform1i(u.uAO, 1);
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.shOk ? this.shTex : this.ao); gl.uniform1i(u.uShadow, 2);
        this.drawScene(p, false);
        this.disableAttrs(p);

        // ---- windows
        var w = this.winp;
        gl.useProgram(w.p);
        gl.uniformMatrix4fv(w.u.uVP, false, cam.vp);
        gl.uniform3fv(w.u.uCam, cam.eye);
        gl.uniform1f(w.u.uT, st.t);
        gl.uniform1f(w.u.uRain, st.rain);
        gl.uniform1f(w.u.uFlash, st.flash * 1.5);
        gl.uniform1f(w.u.uFire, st.fire);
        gl.uniform1f(w.u.uHasTex, this.hasCity);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.city); gl.uniform1i(w.u.uTex, 0);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.cityBlur); gl.uniform1i(w.u.uBlur, 1);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.bufWin);
        gl.enableVertexAttribArray(w.a.aPos); gl.vertexAttribPointer(w.a.aPos, 3, gl.FLOAT, false, 24, 0);
        gl.enableVertexAttribArray(w.a.aUvA); gl.vertexAttribPointer(w.a.aUvA, 3, gl.FLOAT, false, 24, 12);
        gl.drawArrays(gl.TRIANGLES, 0, 12);
        this.disableAttrs(w);

        // ---- additive fx
        var f = this.fxp;
        gl.useProgram(f.p);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.depthMask(false);
        gl.uniformMatrix4fv(f.u.uV, false, cam.view);
        gl.uniformMatrix4fv(f.u.uP, false, cam.proj);
        gl.uniform1f(f.u.uT, st.fxT);
        gl.uniform1f(f.u.uMo, st.motion);
        gl.uniform1fv(f.u.uGrp, st.grp);
        gl.uniform1fv(f.u.uMk, st.mk);
        gl.uniform1fv(f.u.uMv, st.mv);
        gl.uniform4fv(f.u.uRip, st.rip);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.bufFx);
        var a = f.a, s = 48;
        gl.enableVertexAttribArray(a.aCen); gl.vertexAttribPointer(a.aCen, 3, gl.FLOAT, false, s, 0);
        gl.enableVertexAttribArray(a.aCor); gl.vertexAttribPointer(a.aCor, 2, gl.FLOAT, false, s, 12);
        gl.enableVertexAttribArray(a.aCol); gl.vertexAttribPointer(a.aCol, 3, gl.FLOAT, false, s, 20);
        gl.enableVertexAttribArray(a.aPar); gl.vertexAttribPointer(a.aPar, 4, gl.FLOAT, false, s, 32);
        gl.drawArrays(gl.TRIANGLES, 0, this.nFx);
        this.disableAttrs(f);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
    };
    GLR.prototype.disableAttrs = function (p) {
        for (var k in p.a) if (p.a[k] >= 0) this.gl.disableVertexAttribArray(p.a[k]);
    };

    /* ===================================================================== 2D fallback */
    function C2R(canvas, scene) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.scene = scene;
        this.kind = '2d';
        this.struct = this.prepare(scene.struct, null);
        this.tris = this.prepare(scene.props, null);
        this.lightKey = '';
    }
    C2R.prototype.prepare = function (data, node) {
        var out = [];
        for (var i = 0; i < data.length; i += 45) {
            var t = { p: [], n: [data[i + 3], data[i + 4], data[i + 5]], c: [data[i + 6], data[i + 7], data[i + 8]], e: data[i + 11], mat: data[i + 12] };
            if (t.mat === 3 || t.mat === 4) { // flat colour from the atlas
                var px = [0, 0, 0], ns = 0;
                for (var bi = 0; bi <= 4; bi++) for (var bj = 0; bj <= 4 - bi; bj++) {
                    var w0 = bi / 4, w1 = bj / 4, w2 = 1 - w0 - w1;
                    var q = C2R.atlasPx(data[i + 9] * w0 + data[i + 24] * w1 + data[i + 39] * w2, data[i + 10] * w0 + data[i + 25] * w1 + data[i + 40] * w2);
                    px[0] += q[0]; px[1] += q[1]; px[2] += q[2]; ns++;
                }
                px = px.map(function (x) { return x / ns; });
                t.c = [Math.pow(px[0] / 255, 2.2), Math.pow(px[1] / 255, 2.2), Math.pow(px[2] / 255, 2.2)];
                if (t.mat === 3) { t.e = 1.2; t.c = t.c.map(function (x) { return x * 0.8 + 0.04; }); }
            }
            if (t.mat === 7) t.c = [0.32, 0.07, 0.05];
            for (var k = 0; k < 3; k++) t.p.push([data[i + k * 15], data[i + k * 15 + 1], data[i + k * 15 + 2]]);
            out.push(t);
        }
        return out;
    };
    C2R.prototype.shade = function (t, st, pos) {
        var n = t.n, c = t.c;
        var up = n[1] * 0.5 + 0.5;
        var L = [U.lerp(st.ground[0], st.sky[0], up), U.lerp(st.ground[1], st.sky[1], up), U.lerp(st.ground[2], st.sky[2], up)];
        var kd = st.keyDir, nk = Math.max(0, -(n[0] * kd[0] + n[1] * kd[1] + n[2] * kd[2]));
        for (var j = 0; j < 3; j++) L[j] += st.keyCol[j] * nk;
        for (var i = 0; i < st.LP.length / 4; i++) {
            var dx = st.LP[i * 4] - pos[0], dy = st.LP[i * 4 + 1] - pos[1], dz = st.LP[i * 4 + 2] - pos[2];
            var d = Math.hypot(dx, dy, dz) || 1;
            var at = Math.max(0, 1 - d / st.LP[i * 4 + 3]); at *= at;
            var nl = Math.max(0, (n[0] * dx + n[1] * dy + n[2] * dz) / d) * 0.8 + 0.2;
            for (j = 0; j < 3; j++) L[j] += st.LC[i * 3 + j] * at * nl;
        }
        var o = [];
        for (j = 0; j < 3; j++) {
            var v = (c[j] * L[j] + c[j] * t.e) * st.expo;
            v = (v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14);
            o.push(Math.round(Math.pow(U.clamp(v, 0, 1), 1 / 2.2) * 255));
        }
        return 'rgb(' + o.join(',') + ')';
    };
    C2R.atlasPx = function (u, v) {
        if (!C2R._ad) { var A = ND.Atlas; try { C2R._ad = A.canvas.getContext('2d').getImageData(0, 0, A.size, A.size).data; } catch (e) { C2R._ad = new Uint8ClampedArray(4).fill(128); } }
        var S = ND.Atlas.size, x = Math.min(S - 1, Math.max(0, Math.round(u * S))), y = Math.min(S - 1, Math.max(0, Math.round(v * S)));
        var i = C2R._ad.length > 4 ? (y * S + x) * 4 : 0;
        return [C2R._ad[i], C2R._ad[i + 1], C2R._ad[i + 2]];
    };
    C2R.prototype.resize = function (w, h, dpr) { this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr); };
    C2R.prototype.updateAtlas = function () {};
    C2R.prototype.setCity = function () {};
    C2R.prototype.render = function (st) {
        var ctx = this.ctx, W2 = this.canvas.width, H2 = this.canvas.height, vp = st.cam.vp, eye = st.cam.eye;
        var key = st.LC.join(',').slice(0, 200) + st.expo;
        if (key !== this.lightKey) {
            this.lightKey = key;
            var self = this;
            this.struct.concat(this.tris).forEach(function (t) {
                var c = [(t.p[0][0] + t.p[1][0] + t.p[2][0]) / 3, (t.p[0][1] + t.p[1][1] + t.p[2][1]) / 3, (t.p[0][2] + t.p[1][2] + t.p[2][2]) / 3];
                t.cen = c; t.fill = self.shade(t, st, c);
            });
        }
        var list = [];
        var tp = [0, 0, 0, 0];
        function add(t, m) {
            var pts = [], depth = 0;
            for (var k = 0; k < 3; k++) {
                var p = t.p[k];
                if (m) { M.xf(m, p[0], p[1], p[2], tp); p = [tp[0], tp[1], tp[2]]; }
                M.xf(vp, p[0], p[1], p[2], tp);
                if (tp[3] <= 0.01) return;
                pts.push((tp[0] / tp[3] * 0.5 + 0.5) * W2, (1 - (tp[1] / tp[3] * 0.5 + 0.5)) * H2);
                depth += tp[2] / tp[3];
            }
            // back-face cull in screen space (skip for leaves / thin double-sided stuff)
            var cr = (pts[2] - pts[0]) * (pts[5] - pts[1]) - (pts[3] - pts[1]) * (pts[4] - pts[0]);
            if (cr > 0 && t.mat !== 6) return;
            list.push([depth, pts, t.fill, t.n[1] > 0.9 && t.p[0][1] < 0.03 && !m ? 0 : 1]);
        }
        // floor and walls are always behind the furniture (the camera never enters the room)
        var bg = [];
        for (var i = 0; i < this.struct.length; i++) { add(this.struct[i], null); }
        bg = list; list = [];
        bg.sort(function (a, b) { return (a[3] - b[3]) || (b[0] - a[0]); });
        for (i = 0; i < this.tris.length; i++) add(this.tris[i], null);
        var sc = this.scene, data = sc.dynData;
        var self2 = this;
        sc.dyn.list.forEach(function (n) {
            if (!n.visible || !n.count) return;
            if (!n.tris) {
                n.tris = self2.prepare(data.subarray(n.start * 15, (n.start + n.count) * 15), n);
                n.tris.forEach(function (t) { t.fill = self2.shade(t, st, [n.x || 0, 1, n.z || 0]); });
            }
            for (var j = 0; j < n.tris.length; j++) add(n.tris[j], n.m);
        });
        list.sort(function (a, b) { return (a[3] - b[3]) || (b[0] - a[0]); });
        list = bg.concat(list);
        ctx.clearRect(0, 0, W2, H2);
        ctx.lineJoin = 'round';
        ctx.lineWidth = 0.6;
        for (i = 0; i < list.length; i++) {
            var q = list[i][1];
            ctx.fillStyle = ctx.strokeStyle = list[i][2];
            ctx.beginPath();
            ctx.moveTo(q[0], q[1]); ctx.lineTo(q[2], q[3]); ctx.lineTo(q[4], q[5]);
            ctx.closePath(); ctx.fill(); ctx.stroke();
        }
    };

    ND.Renderer = {
        create: function (canvas, scene, forceFallback) {
            if (!forceFallback) {
                try { return new GLR(canvas, scene); } catch (e) { console.warn('[diorama] WebGL unavailable, using 2D fallback:', e.message); }
            }
            var c2 = canvas.cloneNode(false);
            canvas.parentNode.replaceChild(c2, canvas);
            return new C2R(c2, scene);
        }
    };
})();
