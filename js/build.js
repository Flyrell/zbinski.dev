/* night-shift-diorama :: build.js
   Geo: a mesh builder with a transform stack (boxes, cylinders, cones, leaves).
   Atlas: one 1024px canvas holding every painted detail (screens, posters,
   book spines, cartridge labels...). Dynamic regions repaint into small canvases
   that the renderer uploads with texSubImage2D. */
(function () {
    'use strict';
    var ND = (window.ND = window.ND || {});
    var M = ND.M, U = ND.U;

    var STRIDE = 15; // pos3 nor3 col3 uv2 emi mat zone seed

    function Geo() {
        this.a = [];
        this.m = M.ident();
        this.stack = [];
        this.st = { col: [1, 1, 1], emi: 0, mat: 0, zone: 0, seed: 0, uv: [0, 0] };
    }
    Geo.STRIDE = STRIDE;
    var G = Geo.prototype;
    G.push = function () { this.stack.push(new Float32Array(this.m)); return this; };
    G.pop = function () { this.m = this.stack.pop(); return this; };
    G.t = function (x, y, z) { M.translate(this.m, x, y, z); return this; };
    G.rx = function (a) { M.rotX(this.m, a); return this; };
    G.ry = function (a) { M.rotY(this.m, a); return this; };
    G.rz = function (a) { M.rotZ(this.m, a); return this; };
    G.sc = function (x, y, z) { M.scale(this.m, x, y, z == null ? x : z); return this; };
    G.set = function (o) {
        for (var k in o) {
            if (k === 'col') this.st.col = typeof o.col === 'string' ? U.lin(o.col) : o.col;
            else this.st[k] = o[k];
        }
        return this;
    };
    G.count = function () { return this.a.length / STRIDE; };

    var tmpP = [0, 0, 0, 0];
    G.v = function (p, n, uv, st) {
        var m = this.m, a = this.a;
        M.xf(m, p[0], p[1], p[2], tmpP);
        var nx = m[0] * n[0] + m[4] * n[1] + m[8] * n[2];
        var ny = m[1] * n[0] + m[5] * n[1] + m[9] * n[2];
        var nz = m[2] * n[0] + m[6] * n[1] + m[10] * n[2];
        var l = Math.hypot(nx, ny, nz) || 1;
        a.push(tmpP[0], tmpP[1], tmpP[2], nx / l, ny / l, nz / l, st.col[0], st.col[1], st.col[2],
            uv ? uv[0] : st.uv[0], uv ? uv[1] : st.uv[1], st.emi, st.mat, st.zone, st.seed);
    };
    // face override: o = {col, emi, mat, uv:[u0,v0,u1,v1]}
    G._st = function (o) {
        if (!o) return this.st;
        var s = {};
        for (var k in this.st) s[k] = this.st[k];
        if (o.col) s.col = typeof o.col === 'string' ? U.lin(o.col) : o.col;
        if (o.emi != null) s.emi = o.emi;
        if (o.mat != null) s.mat = o.mat;
        if (o.zone != null) s.zone = o.zone;
        if (o.uvc) s.uv = o.uvc;
        return s;
    };
    // quad p0..p3 counter-clockwise: bottom-left, bottom-right, top-right, top-left
    G.quad = function (p0, p1, p2, p3, n, fo) {
        var st = this._st(fo);
        var r = fo && fo.uv;
        var u0 = r ? [r[0], r[3]] : null, u1 = r ? [r[2], r[3]] : null, u2 = r ? [r[2], r[1]] : null, u3 = r ? [r[0], r[1]] : null;
        this.v(p0, n, u0, st); this.v(p1, n, u1, st); this.v(p2, n, u2, st);
        this.v(p0, n, u0, st); this.v(p2, n, u2, st); this.v(p3, n, u3, st);
        return this;
    };
    G.tri = function (p0, p1, p2, n, fo) {
        var st = this._st(fo);
        this.v(p0, n, null, st); this.v(p1, n, null, st); this.v(p2, n, null, st);
        return this;
    };
    // axis aligned box from min/max (in the current transform)
    // o.f = { top:{...}, front:{...} } per-face overrides, o.skip = 'bottom,back'
    G.bx = function (x0, y0, z0, x1, y1, z1, o) {
        o = o || {};
        var f = o.f || {}, skip = o.skip || '';
        var base = o.col || o.emi != null || o.mat != null ? o : null;
        function fo(k) {
            var b = f[k];
            if (!base) return b;
            if (!b) return base;
            var r = {};
            for (var q in base) r[q] = base[q];
            for (q in b) r[q] = b[q];
            return r;
        }
        if (skip.indexOf('front') < 0) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], fo('front'));
        if (skip.indexOf('back') < 0) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], fo('back'));
        if (skip.indexOf('right') < 0) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], fo('right'));
        if (skip.indexOf('left') < 0) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], fo('left'));
        if (skip.indexOf('top') < 0) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], fo('top'));
        if (skip.indexOf('bottom') < 0) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], fo('bottom'));
        return this;
    };
    // centred box helper
    G.cb = function (x, y, z, w, h, d, o) {
        return this.bx(x - w / 2, y - h / 2, z - d / 2, x + w / 2, y + h / 2, z + d / 2, o);
    };
    // vertical cylinder / cone, base at y0. o: r1 (top radius), cap (top), bot, capCol, capMat, capEmi
    G.cyl = function (x, y0, z, r, h, seg, o) {
        o = o || {};
        var r1 = o.r1 != null ? o.r1 : r;
        var y1 = y0 + h, slope = (r - r1) / h;
        var side = o.col ? o : null;
        for (var i = 0; i < seg; i++) {
            var a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2, am = (a0 + a1) / 2;
            var c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
            var n = [Math.sin(am), slope, Math.cos(am)];
            this.quad([x + s0 * r, y0, z + c0 * r], [x + s1 * r, y0, z + c1 * r], [x + s1 * r1, y1, z + c1 * r1], [x + s0 * r1, y1, z + c0 * r1], n, side);
            if (o.cap !== false && r1 > 0) {
                this.tri([x, y1, z], [x + s0 * r1, y1, z + c0 * r1], [x + s1 * r1, y1, z + c1 * r1], [0, 1, 0],
                    { col: o.capCol || o.col, mat: o.capMat, emi: o.capEmi, uvc: o.capUv });
            }
            if (o.bot) this.tri([x, y0, z], [x + s1 * r, y0, z + c1 * r], [x + s0 * r, y0, z + c0 * r], [0, -1, 0], side);
        }
        return this;
    };
    // low poly sphere
    G.sph = function (x, y, z, r, seg, o) {
        seg = seg || 6;
        var rings = Math.max(3, Math.round(seg / 2));
        for (var j = 0; j < rings; j++) {
            var t0 = j / rings * Math.PI, t1 = (j + 1) / rings * Math.PI;
            for (var i = 0; i < seg; i++) {
                var p0 = i / seg * Math.PI * 2, p1 = (i + 1) / seg * Math.PI * 2;
                var P = function (t, p) { return [x + Math.sin(t) * Math.sin(p) * r, y + Math.cos(t) * r, z + Math.sin(t) * Math.cos(p) * r]; };
                var tm = (t0 + t1) / 2, pm = (p0 + p1) / 2;
                var n = [Math.sin(tm) * Math.sin(pm), Math.cos(tm), Math.sin(tm) * Math.cos(pm)];
                this.quad(P(t1, p0), P(t1, p1), P(t0, p1), P(t0, p0), n, o);
            }
        }
        return this;
    };
    // a leaf: diamond in the local XY plane pointing +Y, slightly folded
    G.leaf = function (len, wid, o) {
        var f = wid * 0.18;
        var b = [0, 0, 0], tip = [0, len, 0], l = [-wid / 2, len * 0.45, f], r = [wid / 2, len * 0.45, f], mid = [0, len * 0.5, -f * 0.4];
        this.tri(b, r, mid, [0.3, 0, 1], o);
        this.tri(mid, r, tip, [0.3, 0, 1], o);
        this.tri(b, mid, l, [-0.3, 0, 1], o);
        this.tri(mid, tip, l, [-0.3, 0, 1], o);
        return this;
    };
    G.build = function () { return new Float32Array(this.a); };

    ND.Geo = Geo;

    /* =====================================================================
       ATLAS
       ===================================================================== */
    var S = 1024;
    var R = {}; // name -> [x,y,w,h] in px
    var layout = {
        monA: [0, 0, 384, 240],
        monB: [384, 0, 160, 256],
        bench: [544, 0, 224, 128],
        posterA: [768, 0, 256, 352],
        pin: [0, 256, 512, 320],
        blue: [512, 256, 256, 160],
        marquee: [512, 416, 256, 96],
        arcade: [768, 352, 256, 192],
        spines1: [0, 576, 512, 64],
        spines2: [0, 640, 512, 64],
        carts: [0, 704, 640, 80],
        clock: [640, 544, 128, 128],
        posterB: [768, 544, 256, 160],
        coffee: [0, 784, 256, 128],
        door: [256, 784, 256, 128],
        notes: [512, 704, 256, 128],
        paper: [768, 704, 128, 160],
        lap: [512, 832, 256, 160],
        rugA: [0, 912, 128, 112],
        printer: [896, 704, 128, 128]
    };
    for (var k in layout) R[k] = layout[k];

    var cv = document.createElement('canvas');
    cv.width = cv.height = S;
    var cx = cv.getContext('2d', { willReadFrequently: true });
    var dirty = [];
    var images = {};

    function uv(name, inset) {
        var r = R[name];
        inset = inset == null ? 1 : inset;
        return [(r[0] + inset) / S, (r[1] + inset) / S, (r[0] + r[2] - inset) / S, (r[1] + r[3] - inset) / S];
    }
    // sub-rect of a region, fractions 0..1
    function uvSub(name, fx0, fy0, fx1, fy1) {
        var r = R[name];
        return [(r[0] + r[2] * fx0) / S, (r[1] + r[3] * fy0) / S, (r[0] + r[2] * fx1) / S, (r[1] + r[3] * fy1) / S];
    }

    var MONO = '"JetBrains Mono", ui-monospace, Menlo, monospace';
    var SANS = 'Inter, system-ui, sans-serif';

    function region(name, fn) {
        var r = R[name];
        cx.save();
        cx.beginPath();
        cx.rect(r[0], r[1], r[2], r[3]);
        cx.clip();
        cx.translate(r[0], r[1]);
        fn(cx, r[2], r[3]);
        cx.restore();
        dirty.push(name);
    }
    function rr(c, x, y, w, h, r) {
        c.beginPath();
        c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
        c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
    }

    /* ---------- code editor on the main monitor ---------- */
    var codeLines = [
        [['k', 'const '], ['v', 'night'], ['p', ' = '], ['f', 'shift'], ['p', '({']],
        [['p', '  coffee: '], ['n', '2'], ['p', ', lamp: '], ['s', "'on'"], ['p', ','], ['c', ' // cosy']],
        [['p', '  rain: '], ['k', 'true'], ['p', ', dog: '], ['s', "'asleep'"]],
        [['p', '});']],
        [],
        [['k', 'export function '], ['f', 'ship'], ['p', '('], ['v', 'idea'], ['p', ') {']],
        [['p', '  '], ['k', 'if '], ['p', '(!'], ['v', 'idea'], ['p', '.'], ['f', 'isSmall'], ['p', '()) '], ['k', 'return '], ['f', 'split'], ['p', '(idea);']],
        [['p', '  '], ['k', 'const '], ['v', 'build'], ['p', ' = '], ['f', 'make'], ['p', '(idea, { '], ['v', 'tests'], ['p', ': '], ['k', 'true'], ['p', ' });']],
        [['p', '  '], ['k', 'await '], ['f', 'review'], ['p', '(build);']],
        [['p', '  '], ['k', 'return '], ['f', 'deploy'], ['p', '(build);'], ['c', ' // boring on purpose']],
        [['p', '}']],
        [],
        [['c', '// TODO: go to sleep (eventually)']],
        [['k', 'for '], ['p', '('], ['k', 'const '], ['v', 'drop'], ['k', ' of '], ['v', 'rain'], ['p', ') '], ['f', 'listen'], ['p', '(drop);']],
        [['v', 'dog'], ['p', '.'], ['f', 'pet'], ['p', '();'], ['c', ' // wag++']],
        [['k', 'while '], ['p', '('], ['v', 'lamp'], ['p', '.on) '], ['f', 'focus'], ['p', '();']]
    ];
    var codeCol = { k: '#c792ea', v: '#e6e1cf', p: '#a6accd', f: '#82aaff', s: '#c3e88d', n: '#f78c6c', c: '#5c6a85' };
    var codeOff = 0, caret = true;
    function paintMonA() {
        region('monA', function (c, w, h) {
            c.fillStyle = '#0e1220'; c.fillRect(0, 0, w, h);
            c.fillStyle = '#151a2c'; c.fillRect(0, 0, w, 18);
            ['#ff6b6b', '#ffd166', '#06d6a0'].forEach(function (col, i) { c.fillStyle = col; c.beginPath(); c.arc(10 + i * 12, 9, 3.5, 0, 7); c.fill(); });
            c.fillStyle = '#7d86a8'; c.font = '10px ' + MONO; c.fillText('night.ts', 54, 13);
            c.fillStyle = '#121729'; c.fillRect(0, 18, 26, h);
            c.font = '11px ' + MONO;
            var lh = 14;
            for (var i = 0; i < 15; i++) {
                var li = (i + codeOff) % codeLines.length;
                var y = 34 + i * lh;
                c.fillStyle = '#3d4560'; c.fillText(String(li + 1), 4, y);
                var x = 34;
                var line = codeLines[li];
                for (var j = 0; j < line.length; j++) {
                    c.fillStyle = codeCol[line[j][0]];
                    c.fillText(line[j][1], x, y);
                    x += c.measureText(line[j][1]).width;
                }
                if (i === 9 && caret) { c.fillStyle = '#ffcc66'; c.fillRect(x + 2, y - 10, 6, 12); }
            }
            c.fillStyle = '#ffcc66'; c.fillRect(0, h - 14, w, 14);
            c.fillStyle = '#2a1d05'; c.font = '9px ' + MONO; c.fillText('main  ✓ tests passing   Ln 10, Col 22', 6, h - 4);
        });
    }
    /* ---------- portrait monitor: a git-graph timeline ---------- */
    var graphT = 0;
    function paintMonB() {
        region('monB', function (c, w, h) {
            c.fillStyle = '#0b1016'; c.fillRect(0, 0, w, h);
            c.fillStyle = '#4fd1c5'; c.font = '600 10px ' + MONO; c.fillText('$ git log --graph', 8, 16);
            var cols = ['#ffcc66', '#4fd1c5', '#c792ea', '#82aaff'];
            for (var i = 0; i < 13; i++) {
                var y = 34 + i * 17;
                var lane = (i * 7 + graphT) % 3;
                c.strokeStyle = 'rgba(79,209,197,.35)'; c.lineWidth = 2;
                c.beginPath(); c.moveTo(16, y - 10); c.lineTo(16, y + 8); c.stroke();
                if (lane === 1) { c.strokeStyle = 'rgba(199,146,234,.5)'; c.beginPath(); c.moveTo(16, y - 8); c.quadraticCurveTo(28, y - 4, 30, y + 4); c.stroke(); }
                c.fillStyle = cols[(i + graphT) % 4];
                c.beginPath(); c.arc(lane === 1 ? 30 : 16, y, 4, 0, 7); c.fill();
                c.fillStyle = 'rgba(230,225,207,' + (0.35 + 0.4 * ((i * 13) % 5) / 5) + ')';
                c.fillRect(42, y - 3, 30 + ((i * 37 + graphT * 11) % 70), 5);
            }
        });
    }
    /* ---------- workbench screen: Layiso 65% ---------- */
    var benchBlink = true;
    function paintBench() {
        region('bench', function (c, w, h) {
            c.fillStyle = '#071512'; c.fillRect(0, 0, w, h);
            c.fillStyle = '#5ef2c6'; c.font = '700 20px ' + MONO; c.fillText('LAYISO', 14, 32);
            c.font = '11px ' + MONO; c.fillStyle = '#3fb795'; c.fillText('build: almost beta', 14, 50);
            c.strokeStyle = '#5ef2c6'; c.lineWidth = 2; rr(c, 14, 62, w - 28, 22, 4); c.stroke();
            c.fillStyle = '#5ef2c6'; rr(c, 18, 66, (w - 36) * 0.65, 14, 2); c.fill();
            c.font = '700 14px ' + MONO; c.fillStyle = '#d9fff2'; c.fillText('65%', w - 54, 112);
            if (benchBlink) { c.fillStyle = '#5ef2c6'; c.fillRect(14, 100, 9, 14); }
        });
    }
    /* ---------- arcade attract screen ---------- */
    var arcT = 0;
    function paintArcade() {
        region('arcade', function (c, w, h) {
            var g = c.createLinearGradient(0, 0, 0, h);
            g.addColorStop(0, '#12052a'); g.addColorStop(1, '#2a0b3a');
            c.fillStyle = g; c.fillRect(0, 0, w, h);
            for (var i = 0; i < 14; i++) {
                var x = (i * 47 + arcT * 9) % w, y = (i * 29 + arcT * 23) % (h - 40);
                c.fillStyle = i % 3 ? '#ffb347' : '#5ef2c6';
                c.beginPath(); c.arc(x, y + 10, 4, 0, 7); c.fill();
            }
            c.fillStyle = '#ff5fa2'; c.fillRect(w / 2 - 22 + Math.sin(arcT * 0.7) * 60, h - 30, 44, 10);
            c.fillStyle = '#fff'; c.font = '700 14px ' + MONO; c.textAlign = 'center';
            if (arcT % 2 === 0) c.fillText('INSERT COIN', w / 2, h / 2);
            c.textAlign = 'left';
        });
    }

    function paintStatic() {
        // clear
        cx.fillStyle = '#808080'; cx.fillRect(0, 0, S, S);

        /* poster A: generated print if available, else procedural */
        region('posterA', function (c, w, h) {
            c.fillStyle = '#efe6d2'; c.fillRect(0, 0, w, h);
            if (images.poster) {
                c.drawImage(images.poster, 10, 10, w - 20, h - 20);
            } else {
                var g = c.createLinearGradient(0, 0, 0, h);
                g.addColorStop(0, '#13233a'); g.addColorStop(0.6, '#2b4a5e'); g.addColorStop(1, '#e0a060');
                c.fillStyle = g; c.fillRect(10, 10, w - 20, h - 20);
                c.fillStyle = '#f3e3c0'; c.beginPath(); c.arc(w * 0.68, h * 0.28, 26, 0, 7); c.fill();
                c.fillStyle = '#0f1b2a';
                c.beginPath(); c.moveTo(10, h - 10); c.lineTo(10, h * 0.7); c.lineTo(w * 0.35, h * 0.5); c.lineTo(w * 0.6, h * 0.68); c.lineTo(w - 10, h * 0.55); c.lineTo(w - 10, h - 10); c.fill();
            }
        });
        /* poster B: tiny mountain photo in a frame */
        region('posterB', function (c, w, h) {
            c.fillStyle = '#1a1410'; c.fillRect(0, 0, w, h);
            var g = c.createLinearGradient(0, 0, 0, h);
            g.addColorStop(0, '#f6c28b'); g.addColorStop(0.55, '#d9776b'); g.addColorStop(1, '#3b2a4a');
            c.fillStyle = g; c.fillRect(10, 10, w - 20, h - 20);
            c.fillStyle = '#2a1f38';
            c.beginPath(); c.moveTo(10, h - 10); c.lineTo(10, h * 0.62); c.lineTo(w * 0.3, h * 0.38); c.lineTo(w * 0.5, h * 0.58); c.lineTo(w * 0.72, h * 0.3); c.lineTo(w - 10, h * 0.6); c.lineTo(w - 10, h - 10); c.fill();
            c.fillStyle = '#fff3d6'; c.beginPath(); c.arc(w * 0.75, h * 0.2, 10, 0, 7); c.fill();
        });
        /* pinboard with the four freelance projects */
        region('pin', function (c, w, h) {
            c.fillStyle = '#b07a48'; c.fillRect(0, 0, w, h);
            for (var i = 0; i < 2200; i++) {
                c.fillStyle = 'rgba(' + (Math.random() < 0.5 ? '70,40,15' : '230,190,140') + ',' + (Math.random() * 0.25) + ')';
                c.fillRect(Math.random() * w, Math.random() * h, 2, 2);
            }
            var cards = [
                ['3D Configurators', 'Three.js · WebGL', '#fff4c2', -0.05],
                ['360° Virtual Showrooms', 'Marzipano · WebVR', '#d4f1ff', 0.04],
                ['Image-processing 3D', 'Canvas · WebGL', '#ffd9e1', 0.03],
                ['Maffia', 'Go · React Native · WebRTC', '#d9f7d0', -0.04]
            ];
            var pos = [[24, 24], [270, 30], [30, 172], [268, 170]];
            // red string between cards
            c.strokeStyle = '#d23b3b'; c.lineWidth = 2;
            c.beginPath(); c.moveTo(120, 34); c.lineTo(370, 40); c.lineTo(126, 182); c.lineTo(366, 180); c.stroke();
            cards.forEach(function (cd, i) {
                c.save();
                c.translate(pos[i][0] + 105, pos[i][1] + 62);
                c.rotate(cd[3]);
                c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(-101, -56, 210, 124);
                c.fillStyle = cd[2]; c.fillRect(-105, -62, 210, 124);
                c.fillStyle = '#231a12'; c.font = '700 17px ' + SANS; c.fillText(cd[0], -92, -30);
                c.font = '12px ' + MONO; c.fillStyle = '#5a4a3a'; c.fillText(cd[1], -92, -10);
                c.fillStyle = 'rgba(35,26,18,.25)';
                for (var l = 0; l < 3; l++) c.fillRect(-92, 6 + l * 14, 150 - l * 30, 5);
                c.fillStyle = '#d23b3b'; c.beginPath(); c.arc(0, -54, 6, 0, 7); c.fill();
                c.fillStyle = 'rgba(255,255,255,.6)'; c.beginPath(); c.arc(-2, -56, 2, 0, 7); c.fill();
                c.restore();
            });
        });
        /* blueprint on the drafting table */
        region('blue', function (c, w, h) {
            c.fillStyle = '#1d4f8f'; c.fillRect(0, 0, w, h);
            c.strokeStyle = 'rgba(255,255,255,.12)'; c.lineWidth = 1;
            for (var x = 0; x < w; x += 16) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
            for (var y = 0; y < h; y += 16) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
            c.strokeStyle = 'rgba(235,245,255,.85)'; c.lineWidth = 2;
            c.strokeRect(30, 30, 90, 60); c.strokeRect(140, 50, 80, 80);
            c.beginPath(); c.arc(180, 90, 26, 0, 7); c.stroke();
            c.beginPath(); c.moveTo(30, 110); c.lineTo(120, 110); c.lineTo(120, 140); c.stroke();
            c.fillStyle = 'rgba(235,245,255,.85)'; c.font = '10px ' + MONO; c.fillText('v2 — client draft', 30, 22);
        });
        /* arcade marquee */
        region('marquee', function (c, w, h) {
            c.fillStyle = '#16061f'; c.fillRect(0, 0, w, h);
            c.textAlign = 'center';
            c.font = '800 34px ' + SANS;
            c.shadowColor = '#ff5fa2'; c.shadowBlur = 14;
            c.fillStyle = '#ffd1e6'; c.fillText('NIGHT DRIP', w / 2, h / 2 + 12);
            c.shadowBlur = 0; c.textAlign = 'left';
        });
        /* book spines */
        function spines(name, seed) {
            region(name, function (c, w, h) {
                var r = U.rnd(seed), x = 0;
                var pal = ['#7a2f2c', '#28406a', '#b48b3c', '#2f5d4a', '#5b3b6e', '#c9653b', '#d8cfb8', '#3a3a44', '#8a9a5b', '#a23e48'];
                while (x < w) {
                    var bw = 14 + r() * 22;
                    c.fillStyle = pal[(r() * pal.length) | 0];
                    c.fillRect(x, 0, bw, h);
                    c.fillStyle = 'rgba(255,240,200,.55)';
                    c.fillRect(x + 3, h * 0.2, bw - 6, 3);
                    c.fillRect(x + 3, h * 0.75, bw - 6, 2);
                    c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(x + bw - 2, 0, 2, h);
                    x += bw;
                }
            });
        }
        spines('spines1', 7);
        spines('spines2', 19);
        /* open source cartridges: one label per project */
        region('carts', function (c, w, h) {
            var names = ['shortr', 'hourgit', 'axios-auth-refresh', 'html-attribute-folder', 'Image Processing in JS'];
            var cols = ['#ffcc66', '#5ef2c6', '#82aaff', '#ff8fa3', '#c3e88d'];
            names.forEach(function (n, i) {
                var x = i * 128;
                c.fillStyle = '#1d1b24'; c.fillRect(x, 0, 128, h);
                c.fillStyle = cols[i]; rr(c, x + 8, 8, 112, h - 16, 6); c.fill();
                c.fillStyle = '#16141c'; c.font = '800 ' + (n.length > 12 ? 11 : 17) + 'px ' + SANS;
                var words = n.length > 12 ? n.split(/[- ]/) : [n];
                words.forEach(function (wd, j) { c.fillText(wd, x + 16, 32 + j * 13 - (words.length > 1 ? 6 : -4)); });
                c.fillStyle = 'rgba(22,20,28,.5)'; c.fillRect(x + 16, h - 22, 60, 4);
            });
        });
        /* clock face */
        region('clock', function (c, w, h) {
            c.fillStyle = '#2a2530'; c.fillRect(0, 0, w, h);
            c.fillStyle = '#f2eadb'; c.beginPath(); c.arc(w / 2, h / 2, w / 2 - 4, 0, 7); c.fill();
            c.fillStyle = '#2a2530';
            for (var i = 0; i < 12; i++) {
                var a = i / 12 * Math.PI * 2;
                c.fillRect(w / 2 + Math.sin(a) * 50 - 2, h / 2 - Math.cos(a) * 50 - 2, 4, 4);
            }
        });
        /* coffee machine panel + filing label */
        region('coffee', function (c, w, h) {
            c.fillStyle = '#141414'; c.fillRect(0, 0, 128, 64);
            c.fillStyle = '#7dffb2'; c.font = '700 16px ' + MONO; c.fillText('READY', 18, 38);
            c.fillStyle = '#e8e2d6'; c.fillRect(128, 0, 128, 64);
            c.fillStyle = '#1d1a16'; c.font = '800 28px ' + SANS; c.fillText('CV', 172, 44);
            c.fillStyle = '#c9a96a'; c.fillRect(0, 64, 128, 64);
            c.fillStyle = '#2a1d0e'; c.font = '800 18px ' + SANS; c.fillText('MAIL', 40, 104);
            c.fillStyle = '#e8e2d6'; c.fillRect(128, 64, 128, 64);
            c.fillStyle = '#1d1a16'; c.font = '700 13px ' + SANS; c.fillText('PROJECTS', 150, 102);
        });
        /* door sign + phone keypad */
        region('door', function (c, w, h) {
            c.fillStyle = '#e8dcc2'; c.fillRect(0, 0, 128, 128);
            c.fillStyle = '#3a2a1e'; c.font = '700 15px ' + SANS; c.textAlign = 'center';
            c.fillText('HELLO', 64, 58); c.font = '11px ' + SANS; c.fillText('come in', 64, 78);
            c.textAlign = 'left';
            c.fillStyle = '#c23b2e'; c.fillRect(128, 0, 128, 128);
            c.fillStyle = '#f3e7d3';
            for (var i = 0; i < 12; i++) c.fillRect(150 + (i % 3) * 30, 30 + Math.floor(i / 3) * 22, 20, 14);
        });
        /* sticky notes */
        region('notes', function (c, w, h) {
            var n = [['#ffe27a', 'ship it ✓'], ['#9ff0c8', 'TODO:\nsleep?'], ['#ffb3c7', 'feed dog']];
            n.forEach(function (it, i) {
                var x = i * 85;
                c.fillStyle = it[0]; c.fillRect(x + 2, 2, 80, 80);
                c.fillStyle = '#2a2418'; c.font = '600 13px ' + SANS;
                it[1].split('\n').forEach(function (l, j) { c.fillText(l, x + 8, 30 + j * 17); });
            });
            c.fillStyle = '#f4efe4'; c.fillRect(0, 88, 256, 40);
            c.fillStyle = '#9a917f'; for (var j = 0; j < 4; j++) c.fillRect(8, 96 + j * 8, 200 - j * 30, 3);
        });
        /* printed CV page (abstract lines, no real content) */
        region('paper', function (c, w, h) {
            c.fillStyle = '#f7f3ea'; c.fillRect(0, 0, w, h);
            c.fillStyle = '#1d1a16'; c.fillRect(12, 14, 70, 8);
            c.fillStyle = '#b08b52'; c.fillRect(12, 26, 46, 4);
            c.fillStyle = '#b9b2a4';
            for (var i = 0; i < 12; i++) c.fillRect(12, 42 + i * 9, 100 - (i * 17) % 40, 3);
        });
        /* printer panel */
        region('printer', function (c, w, h) {
            c.fillStyle = '#2b2b30'; c.fillRect(0, 0, w, h);
            c.fillStyle = '#7dd3fc'; c.fillRect(10, 10, 50, 24);
            c.fillStyle = '#0b2030'; c.font = '700 11px ' + MONO; c.fillText('PDF', 22, 26);
            c.fillStyle = '#5ef2c6'; c.beginPath(); c.arc(90, 22, 6, 0, 7); c.fill();
        });
        /* laptop on the workbench / phone */
        region('lap', function (c, w, h) {
            c.fillStyle = '#10131c'; c.fillRect(0, 0, w, h);
            c.fillStyle = '#82aaff'; c.font = '10px ' + MONO;
            ['AVCaptureSession', '  .addInput(screen)', '  .addInput(camera)', '  .addInput(mic)', 'layers: 3 ✓'].forEach(function (l, i) { c.fillText(l, 12, 22 + i * 16); });
        });
        /* rug centre medallion */
        region('rugA', function (c, w, h) {
            c.fillStyle = '#7a2e2a'; c.fillRect(0, 0, w, h);
        });
        paintMonA(); paintMonB(); paintBench(); paintArcade();
    }

    var dyn = {};
    function tick(t) {
        var changed = [];
        var s = Math.floor(t / 900);
        if (s !== dyn.code) { dyn.code = s; codeOff = (codeOff + 1) % codeLines.length; caret = !caret; paintMonA(); changed.push('monA'); }
        var g = Math.floor(t / 2200);
        if (g !== dyn.graph) { dyn.graph = g; graphT = g; paintMonB(); changed.push('monB'); }
        var b = Math.floor(t / 600);
        if (b !== dyn.bench) { dyn.bench = b; benchBlink = !benchBlink; paintBench(); changed.push('bench'); }
        var a = Math.floor(t / 400);
        if (a !== dyn.arc) { dyn.arc = a; arcT = a; paintArcade(); changed.push('arcade'); }
        return changed;
    }

    ND.Atlas = {
        canvas: cv,
        size: S,
        R: R,
        uv: uv,
        uvSub: uvSub,
        paint: paintStatic,
        tick: tick,
        images: images,
        takeDirty: function () { var d = dirty; dirty = []; return d; },
        region: function (name) { return R[name]; }
    };
})();
