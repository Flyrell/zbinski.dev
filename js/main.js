/* night-shift-diorama :: main.js
   Glue: camera, input, labels, menu, panel, intro, progress, secrets, loop. */
(function () {
    'use strict';
    var ND = window.ND, U = ND.U, M = ND.M, W = ND.World, Act = ND.Actors, S = ND.Sound;
    var $ = function (s) { return document.querySelector(s); };
    var $$ = function (s) { return [].slice.call(document.querySelectorAll(s)); };
    var PI = Math.PI;

    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    ND.reduced = reduced;
    var touch = window.matchMedia('(hover: none)').matches;
    document.documentElement.classList.toggle('is-touch', touch);
    document.documentElement.classList.toggle('is-reduced', reduced);
    var qs = new URLSearchParams(location.search);

    var SECTIONS = W.ZONES.map(function (z) { return z.id; });
    var Z = {};
    W.ZONES.concat(W.EXTRAS).forEach(function (z) { Z[z.id] = z; });
    function hashSection() { var h = location.hash.replace('#', ''); return SECTIONS.indexOf(h) >= 0 ? h : null; }
    var deep = hashSection();
    var skipIntro = qs.has('skipintro') || reduced || !!deep;

    function load(k) { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch (e) { return []; } }
    function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } }
    var visited = load('nd-visited').filter(function (v) { return SECTIONS.indexOf(v) >= 0; });
    var secrets = load('nd-secrets');
    var SECRET_NAMES = { dog: 'You petted the dog', coffee: 'Coffee brewed: walking speed up', lights: 'Cozy mode: lights switched', arcade: 'Hidden arcade cabinet found' };

    /* ------------------------------------------------------------ build */
    ND.Atlas.paint();
    var scene = W.build();
    Act.build(scene.dyn);
    scene.dynData = scene.dyn.g.build();
    var R = ND.Renderer.create($('#scene'), scene, qs.get('gl') === '0');
    var canvas = R.canvas;
    document.documentElement.classList.toggle('no-webgl', R.kind !== 'webgl');
    var nodes = scene.dyn.by;
    var ch = Act.ch, dog = Act.dog;

    // images (generated media). Skipped silently if the browser treats them as cross-origin (file://)
    function usable(img) {
        try { var c = document.createElement('canvas'); c.width = c.height = 2; var x = c.getContext('2d'); x.drawImage(img, 0, 0, 2, 2); x.getImageData(0, 0, 1, 1); return true; } catch (e) { return false; }
    }
    function loadImg(src, cb) { var i = new Image(); i.decoding = 'async'; i.onload = function () { if (usable(i)) cb(i); }; i.src = src; }
    loadImg('assets/city.jpg', function (img) { R.setCity(img); kick(); });
    loadImg('assets/poster.jpg', function (img) { ND.Atlas.images.poster = img; ND.Atlas.paint(); if (R.kind === 'webgl') R.updateAtlas('all'); kick(); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { ND.Atlas.paint(); if (R.kind === 'webgl') R.updateAtlas('all'); kick(); });

    /* ------------------------------------------------------------ light rig */
    var LIGHTS = W.lights();
    var LP = new Float32Array(48), LC = new Float32Array(36), LS = new Float32Array(48);
    var grp = new Float32Array(16), grpT = new Float32Array(16);
    var lightsOn = true;
    function setGroupTargets(intro) {
        grpT[0] = 1; grpT[1] = 1; grpT[2] = 1; grpT[3] = 1; grpT[5] = 1; grpT[8] = 1; grpT[10] = 1; grpT[11] = 1;
        grpT[4] = lightsOn ? 0.75 : 1.15;
        grpT[7] = lightsOn ? 1 : 0;
        grpT[6] = secrets.indexOf('arcade') >= 0 ? 1 : 0.25;
        grpT[12] = 0;
    }
    setGroupTargets();

    /* ------------------------------------------------------------ state */
    var t = 0, lastNow = performance.now(), raf = 0, paused = false;
    var introT = skipIntro ? 99 : 0;
    var current = null, pendingZone = null, hoverN = 0, hi = 0, flash = 0, fire = 0, rainK = 0.7, rainT = 0;
    var rip = new Float32Array([0, 0, -9, 0]);
    var anim = { door: 0, drawer: 0, paper: 0, flag: 1, sw: 0, cup: 0, sheet: secrets.indexOf('arcade') >= 0 ? 1 : 0, turn: 0.35, chair: 0, brew: 0, screens: 1 };
    var animT = {}; for (var ak in anim) animT[ak] = anim[ak];
    var buffUntil = 0, keys = {}, lastPad = null, busy = 0, quality = 1;
    var Wd = innerWidth, Hd = innerHeight, rect = { x: 0, y: 0, w: Wd, h: Hd };

    /* ------------------------------------------------------------ camera */
    var FOV = 22 * PI / 180;
    var cam = { view: new Float32Array(16), proj: new Float32Array(16), vp: new Float32Array(16), inv: new Float32Array(16), eye: new Float32Array(3) };
    var cc = { yaw: 1.05, pitch: 0.85, tx: 0, ty: 1.2, tz: 0, dist: 60, rx: 0, ry: 0, rw: Wd, rh: Hd, init: false };
    var drag = { on: false, yaw: 0, pitch: 0, sx: 0, sy: 0, moved: false, release: 0, id: null };
    var ROOM_BOX = [-6.35, -0.8, -5.35, 6.0, 4.9, 5.0];

    function basis(yaw, pitch) {
        var e = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)]; // camera direction from target
        var f = [-e[0], -e[1], -e[2]];
        var r = [f[2] * 0 - f[1] * 0, 0, 0];
        r = [-f[2], 0, f[0]]; var rl = Math.hypot(r[0], r[2]); r = [r[0] / rl, 0, r[2] / rl];
        var u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
        return { e: e, r: r, u: u };
    }
    function fit(box, yaw, pitch, rw, rh) {
        var b = basis(yaw, pitch);
        var c = [(box[0] + box[3]) / 2, (box[1] + box[4]) / 2, (box[2] + box[5]) / 2];
        var th = Math.tan(FOV / 2) * rh / Hd, tw = Math.tan(FOV / 2) * (Wd / Hd) * rw / Wd;
        var D = 0;
        for (var i = 0; i < 8; i++) {
            var p = [(i & 1 ? box[3] : box[0]) - c[0], (i & 2 ? box[4] : box[1]) - c[1], (i & 4 ? box[5] : box[2]) - c[2]];
            var x = p[0] * b.r[0] + p[1] * b.r[1] + p[2] * b.r[2];
            var y = p[0] * b.u[0] + p[1] * b.u[1] + p[2] * b.u[2];
            var z = p[0] * b.e[0] + p[1] * b.e[1] + p[2] * b.e[2];
            D = Math.max(D, z + Math.abs(x) / tw, z + Math.abs(y) / th);
        }
        return { c: c, d: D };
    }
    function baseAngles() {
        var portrait = Wd < Hd * 0.9;
        return { yaw: portrait ? 0.7 : 0.78, pitch: portrait ? 0.8 : 0.6, crop: portrait ? 1.22 : 1 };
    }
    function updateCamera(dt) {
        var base = baseAngles();
        if (!drag.on && t > drag.release) {
            drag.yaw = reduced ? 0 : U.damp(drag.yaw, 0, 3.2, dt);
            drag.pitch = reduced ? 0 : U.damp(drag.pitch, 0, 3.2, dt);
        }
        var yaw = base.yaw + drag.yaw, pitch = base.pitch + drag.pitch;
        var f, box = ROOM_BOX, margin = 1.04;
        if (current) {
            var zb = Z[current].box;
            box = [Math.min(zb[0], ch.x - 0.6) - 0.9, -0.2, Math.min(zb[2], ch.z - 0.6) - 0.9, Math.max(zb[3], ch.x + 0.6) + 0.9, Math.max(zb[4], 2.4) + 0.5, Math.max(zb[5], ch.z + 0.6) + 0.9];
            margin = 1.18;
        }
        var fr = rect;
        if (!current && base.crop > 1 && rect.h > rect.w * 1.1) fr = { x: rect.x, y: rect.y + (rect.h - rect.w * 1.1) * 0.38, w: rect.w, h: rect.w * 1.1 };
        f = fit(box, yaw, pitch, fr.w * (current ? 1 : base.crop), fr.h);
        var D = f.d * margin;
        if (current) {
            // zoom only half way from the whole-room view to the tight zone view, still centred on the zone
            var whole = fit(ROOM_BOX, yaw, pitch, fr.w, fr.h).d * 1.04;
            if (whole > D) D += (whole - D) * 0.5;
        }
        if (introT < 4.2 && !reduced) {
            var k = U.easeInOut(introT / 4.2);
            yaw += (1 - k) * 0.55; pitch += (1 - k) * 0.25; D *= 1 + (1 - k) * 0.55;
        }
        var snap = reduced || !cc.init;
        var kk = snap ? 1 : 1 - Math.exp(-dt * (drag.on ? 14 : 3.6));
        cc.yaw += (yaw - cc.yaw) * kk; cc.pitch += (pitch - cc.pitch) * kk;
        cc.tx += (f.c[0] - cc.tx) * kk; cc.ty += (f.c[1] - cc.ty) * kk; cc.tz += (f.c[2] - cc.tz) * kk;
        cc.dist += (D - cc.dist) * kk;
        cc.rx += (fr.x - cc.rx) * kk; cc.ry += (fr.y - cc.ry) * kk; cc.rw += (fr.w - cc.rw) * kk; cc.rh += (fr.h - cc.rh) * kk;
        cc.init = true;
        var b = basis(cc.yaw, cc.pitch);
        cam.eye[0] = cc.tx + b.e[0] * cc.dist; cam.eye[1] = cc.ty + b.e[1] * cc.dist; cam.eye[2] = cc.tz + b.e[2] * cc.dist;
        M.lookAt(cam.view, cam.eye, [cc.tx, cc.ty, cc.tz], [0, 1, 0]);
        M.persp(cam.proj, FOV, Wd / Hd, Math.max(0.5, cc.dist - 25), cc.dist + 40);
        cam.proj[8] -= ((cc.rx + cc.rw / 2) / Wd) * 2 - 1;
        cam.proj[9] -= 1 - ((cc.ry + cc.rh / 2) / Hd) * 2;
        M.mul(cam.vp, cam.proj, cam.view);
        M.invert(cam.inv, cam.vp);
        cam.yaw = cc.yaw;
        return Math.abs(D - cc.dist) > 0.02 || Math.abs(yaw - cc.yaw) > 0.001;
    }
    var tp = [0, 0, 0, 0];
    function project(x, y, z) {
        M.xf(cam.vp, x, y, z, tp);
        if (tp[3] <= 0) return null;
        return [(tp[0] / tp[3] * 0.5 + 0.5) * Wd, (1 - (tp[1] / tp[3] * 0.5 + 0.5)) * Hd];
    }
    function ray(px, py) {
        var nx = px / Wd * 2 - 1, ny = 1 - py / Hd * 2;
        var a = M.xf(cam.inv, nx, ny, -1, [0, 0, 0, 0]), b = M.xf(cam.inv, nx, ny, 1, [0, 0, 0, 0]);
        var o = [a[0] / a[3], a[1] / a[3], a[2] / a[3]], e = [b[0] / b[3], b[1] / b[3], b[2] / b[3]];
        var d = [e[0] - o[0], e[1] - o[1], e[2] - o[2]], l = Math.hypot(d[0], d[1], d[2]);
        return { o: o, d: [d[0] / l, d[1] / l, d[2] / l] };
    }
    function rayBox(r, b) {
        var tmin = -1e9, tmax = 1e9;
        for (var i = 0; i < 3; i++) {
            var inv = 1 / (r.d[i] || 1e-9);
            var t0 = (b[i] - r.o[i]) * inv, t1 = (b[i + 3] - r.o[i]) * inv;
            if (t0 > t1) { var s = t0; t0 = t1; t1 = s; }
            tmin = Math.max(tmin, t0); tmax = Math.min(tmax, t1);
        }
        return tmax >= tmin && tmax > 0 ? tmin : -1;
    }
    function pick(px, py) {
        var r = ray(px, py), best = { t: 1e9, kind: null };
        W.ZONES.concat(W.EXTRAS).forEach(function (z) {
            var h = rayBox(r, z.box);
            if (h > 0 && h < best.t) best = { t: h, kind: 'zone', id: z.id, n: z.n };
        });
        var hc = rayBox(r, [dog.x - 0.35, 0, dog.z - 0.35, dog.x + 0.35, 0.6, dog.z + 0.35]);
        if (hc > 0 && hc < best.t) best = { t: hc, kind: 'zone', id: 'dog', n: W.Z.dog };
        var hm = rayBox(r, [ch.x - 0.35, 0, ch.z - 0.35, ch.x + 0.35, 1.9, ch.z + 0.35]);
        if (hm > 0 && hm < best.t) best = { t: hm, kind: 'me' };
        if (r.d[1] < 0) {
            var tf = -r.o[1] / r.d[1];
            var fx = r.o[0] + r.d[0] * tf, fz = r.o[2] + r.d[2] * tf;
            if (tf < best.t && fx > -6 && fx < 6 && fz > -5 && fz < 5) {
                best = { t: tf, kind: 'floor', x: fx, z: fz };
                // the glowing floor marker in front of a zone belongs to that zone: clicking it opens the zone
                var md = 0.7 * 0.7;
                W.ZONES.concat(W.EXTRAS).forEach(function (z) {
                    if (z.id === 'window' || z.id === 'plant' || !z.at) return;
                    var dx = fx - z.at[0], dz = fz - z.at[1], d = dx * dx + dz * dz;
                    if (d < md) { md = d; best = { t: tf, kind: 'zone', id: z.id, n: z.n }; }
                });
            }
        }
        return best.kind ? best : null;
    }

    /* ------------------------------------------------------------ layout */
    var panel = $('#panel'), menu = $('#menu');
    function mobile() { return Wd < 820; }
    function layout() {
        Wd = innerWidth; Hd = innerHeight;
        var mob = mobile();
        var pw = Math.round(Math.min(660, Math.max(400, Wd * 0.42)));
        var sh = Math.round(Hd * (mob ? 0.75 : 0.56));
        document.documentElement.style.setProperty('--pw', pw + 'px');
        document.documentElement.style.setProperty('--sh', sh + 'px');
        var mr = menu.getBoundingClientRect();
        if (mob) mr = { right: 0, bottom: 52 }; // phones: menu is a dropdown behind the hamburger, only the top bar takes room
        document.documentElement.style.setProperty('--mb', Math.round(mr.bottom) + 'px');
        if (!mob) {
            var left = mr.right + 12, right = Wd - 12;
            if (current) right = Wd - pw - 28;
            rect = { x: left, y: 70, w: Math.max(200, right - left), h: Hd - 70 - 50 };
        } else {
            var top = mr.bottom + 6, bottom = Hd - 34;
            if (current) bottom = Hd - sh - 6;
            rect = { x: 6, y: top, w: Wd - 12, h: Math.max(120, bottom - top) };
        }
        document.documentElement.style.setProperty('--sc', Math.round(rect.x + rect.w / 2) + 'px');
        var dpr = Math.min(window.devicePixelRatio || 1, 2) * quality;
        R.resize(Wd, Hd, R.kind === 'webgl' ? Math.max(0.75, dpr) : Math.min(dpr, 1.5));
        canvas.style.width = Wd + 'px'; canvas.style.height = Hd + 'px';
        var cf = $('#confetti'); cf.width = Wd; cf.height = Hd;
        kick(1);
    }

    /* ------------------------------------------------------------ tags (world labels) */
    var tagsEl = $('#tags'), tags = [];
    var CHECK = '<svg class="tag-check" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
    function mkTag(id, text, kind, aria) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'tag tag-' + kind;
        b.dataset.id = id;
        b.setAttribute('aria-label', aria);
        b.innerHTML = '<span class="tag-in"><span class="tag-dot" aria-hidden="true"></span><span class="tag-text">' + text + '</span>' + (kind === 'zone' ? CHECK : '') + '</span><span class="tag-stem" aria-hidden="true"></span>';
        tagsEl.appendChild(b);
        var tg = { el: b, id: id, kind: kind, x: -1, y: -1, vis: null };
        tags.push(tg);
        b.addEventListener('click', function () { S.click(); if (kind === 'zone') visit(id, 'world'); else interact(id); });
        b.addEventListener('pointerenter', function () { setHover(id); });
        b.addEventListener('pointerleave', function () { setHover(null); });
        b.addEventListener('focus', function () { setHover(id); });
        b.addEventListener('blur', function () { setHover(null); });
        return tg;
    }
    W.ZONES.forEach(function (z) { mkTag(z.id, z.label, 'zone', 'Walk to ' + z.label); });
    mkTag('coffee', 'Coffee', 'mini', 'Brew a coffee');
    mkTag('lights', 'Lights', 'mini', 'Switch the lights');
    mkTag('dog', 'Dog', 'mini', 'Pet the dog');
    mkTag('window', 'Window', 'mini', 'Look out of the window');
    var arcadeTag = mkTag('arcade', secrets.indexOf('arcade') >= 0 ? 'Arcade' : '???', 'mini', 'Something under a dust sheet');
    function tagAnchor(id) {
        if (id === 'dog') return [dog.x, 0.75, dog.z];
        return Z[id].anchor;
    }
    function placeTags() {
        var hideAll = document.body.classList.contains('is-intro');
        tags.forEach(function (tg) {
            var a = tagAnchor(tg.id), p = project(a[0], a[1], a[2]);
            var vis = !hideAll && p && p[0] > rect.x - 10 && p[0] < rect.x + rect.w + 10 && p[1] - 40 > rect.y && p[1] < rect.y + rect.h + 30;
            if (current && tg.kind === 'mini') vis = false;
            if (tg.id === 'window' && mobile()) vis = false;
            if (current && mobile() && tg.id !== current) vis = false;
            tg.px = p ? p[0] : 0; tg.py = p ? p[1] : 0; tg.on = vis;
            if (vis !== tg.vis) { tg.el.classList.toggle('is-off', !vis); tg.el.tabIndex = vis ? 0 : -1; tg.vis = vis; }
            tg.el.classList.toggle('is-current', current === tg.id);
            tg.el.classList.toggle('is-visited', visited.indexOf(tg.id) >= 0);
        });
        // simple label de-overlap: nudge later labels upward
        var on = tags.filter(function (tg) { return tg.on; });
        on.forEach(function (tg) { if (!tg.w || tg.wText !== tg.el.textContent) { var r = tg.el.querySelector('.tag-in').getBoundingClientRect(); tg.w = r.width; tg.h = r.height; tg.wText = tg.el.textContent; } });
        on.sort(function (a, b) { return (a.kind === 'zone' ? 0 : 1) - (b.kind === 'zone' ? 0 : 1) || b.py - a.py; });
        var placed = [];
        on.forEach(function (tg) {
            var y = tg.py, off = tg.kind === 'zone' ? 14 : 11;
            for (var pass = 0; pass < 4; pass++) {
                var hit = false;
                for (var i = 0; i < placed.length; i++) {
                    var o = placed[i];
                    if (Math.abs(o.px - tg.px) < (o.w + tg.w) / 2 + 4 && Math.abs((o.ly) - (y - off - tg.h / 2)) < (o.h + tg.h) / 2 + 3) {
                        y = o.ly + off + tg.h / 2 - (o.h + tg.h) / 2 - 4; hit = true;
                    }
                }
                if (!hit) break;
            }
            tg.ly = y - off - tg.h / 2;
            if (y - off - tg.h < rect.y + 4) { tg.el.classList.add('is-off'); tg.el.tabIndex = -1; tg.vis = false; return; }
            placed.push(tg);
            var lift = tg.py - y;
            if (Math.abs(tg.px - tg.x) > 0.25 || Math.abs(y - tg.y) > 0.25 || lift !== tg.lift) {
                tg.x = tg.px; tg.y = y; tg.lift = lift;
                tg.el.style.transform = 'translate3d(' + tg.px.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
                tg.el.style.setProperty('--lift', lift.toFixed(1) + 'px');
            }
            // keep the label body inside the viewport; the pin stays on the object
            var half = tg.w / 2 + 6, sx = Math.max(half - tg.px, Math.min(0, Wd - half - tg.px));
            if (sx !== tg.sx) { tg.sx = sx; tg.el.style.setProperty('--sx', sx.toFixed(1) + 'px');
            }
        });
    }

    /* ------------------------------------------------------------ hover */
    function setHover(id) {
        var n = id ? (id === 'dog' ? W.Z.dog : Z[id] ? Z[id].n : 0) : 0;
        if (n !== hoverN) {
            hoverN = n;
            if (n) S.hover();
            tags.forEach(function (tg) { tg.el.classList.toggle('is-hover', tg.id === id); });
            $$('.mi').forEach(function (m) { m.classList.toggle('is-hover', m.dataset.zone === id); });
            kick();
        }
    }

    /* ------------------------------------------------------------ toasts, bubble, sparkles */
    var toastsEl = $('#toasts');
    function toast(html, kind, ms) {
        var d = document.createElement('div');
        d.className = 'toast ' + (kind || '');
        d.innerHTML = html;
        toastsEl.appendChild(d);
        while (toastsEl.children.length > 3) toastsEl.removeChild(toastsEl.firstChild);
        void d.offsetWidth; d.classList.add('in');
        setTimeout(function () { d.classList.remove('in'); setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 400); }, ms || 3400);
        return d;
    }
    var bubbleEl = $('#bubble'), bubbleUntil = 0;
    function say(text, ms) { bubbleEl.innerHTML = ''; var sp = document.createElement('span'); sp.className = 'bubble-in'; sp.textContent = text; bubbleEl.appendChild(sp); bubbleEl.classList.add('in'); bubbleUntil = t + (ms || 2600) / 1000; kick(); }
    function placeBubble() {
        if (t > bubbleUntil) { bubbleEl.classList.remove('in'); return; }
        var p = project(ch.x, ch.y + 2.35 + (ch.seat ? -0.2 : 0), ch.z);
        if (p) bubbleEl.style.transform = 'translate3d(' + p[0].toFixed(1) + 'px,' + p[1].toFixed(1) + 'px,0)';
    }
    function pop(x, y, z, kind, n) {
        var p = project(x, y, z);
        if (!p || reduced) return;
        for (var i = 0; i < (n || 6); i++) {
            var s = document.createElement('span');
            s.className = 'pop pop-' + kind;
            s.style.left = p[0] + 'px'; s.style.top = p[1] + 'px';
            s.style.setProperty('--dx', ((Math.random() - 0.5) * 90).toFixed(0) + 'px');
            s.style.setProperty('--dy', (-40 - Math.random() * 70).toFixed(0) + 'px');
            s.style.animationDelay = (i * 0.06) + 's';
            document.body.appendChild(s);
            s.addEventListener('animationend', function () { this.remove(); });
        }
    }

    /* ------------------------------------------------------------ progress */
    function renderProgress() {
        $('#prog-n').textContent = visited.length;
        $('#prog-n2').textContent = visited.length;
        $('#prog-bar').style.width = (visited.length / SECTIONS.length * 100) + '%';
        $$('.mi').forEach(function (m) { m.classList.toggle('is-visited', visited.indexOf(m.dataset.zone) >= 0); });
        $('#secret-n').textContent = secrets.length;
        $('#secret-dots').innerHTML = ['dog', 'coffee', 'lights', 'arcade'].map(function (s) { return '<i class="' + (secrets.indexOf(s) >= 0 ? 'on' : '') + '"></i>'; }).join('');
    }
    function markVisited(id) {
        if (visited.indexOf(id) >= 0) return;
        visited.push(id);
        save('nd-visited', visited);
        renderProgress();
        S.discover();
        var z = Z[id];
        pop(z.anchor[0], z.anchor[1], z.anchor[2], 'star', 8);
        toast('<b>Discovered:</b> ' + z.label + ' <span class="toast-n">' + visited.length + '/' + SECTIONS.length + '</span>', 'ok');
        if (visited.length === SECTIONS.length) setTimeout(celebrate, 900);
        if (visited.length >= 2) $('#hint').classList.add('is-gone');
    }
    function secret(id) {
        if (secrets.indexOf(id) >= 0) return;
        secrets.push(id);
        save('nd-secrets', secrets);
        renderProgress();
        S.discover();
        toast('<b>Secret ' + secrets.length + '/4:</b> ' + SECRET_NAMES[id], 'secret');
    }
    function celebrate() {
        S.win();
        fire = 1;
        Act.setPose('dance');
        setTimeout(function () { if (ch.pose === 'dance') Act.setPose(current && Z[current].pose ? Z[current].pose : 'stand'); }, 3600);
        say('You saw everything. Thank you!', 3600);
        var d = toast('<b>All 8 places visited.</b> Thanks for exploring! <a class="toast-btn" href="assets/CV.pdf" download>Download CV</a>', 'win', 9000);
        confetti();
    }
    function confetti() {
        if (reduced) return;
        var cv = $('#confetti'), cx = cv.getContext('2d'), ps = [], start = performance.now();
        var cols = ['#ffb45e', '#5ef2c6', '#ff8fa3', '#82aaff', '#ffe27a'];
        for (var i = 0; i < 160; i++) ps.push({ x: Wd / 2 + (Math.random() - 0.5) * 200, y: Hd * 0.45, vx: (Math.random() - 0.5) * 900, vy: -300 - Math.random() * 700, r: Math.random() * 6, c: cols[i % 5], s: 4 + Math.random() * 5 });
        (function f(now) {
            var e = (now - start) / 1000, dt = 1 / 60;
            cx.clearRect(0, 0, Wd, Hd);
            ps.forEach(function (p) { p.vy += 900 * dt; p.vx *= 0.99; p.x += p.vx * dt; p.y += p.vy * dt; p.r += 0.2; cx.save(); cx.translate(p.x, p.y); cx.rotate(p.r); cx.fillStyle = p.c; cx.globalAlpha = Math.max(0, 1 - e / 3.2); cx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); cx.restore(); });
            if (e < 3.3) requestAnimationFrame(f); else cx.clearRect(0, 0, Wd, Hd);
        })(start);
    }

    /* ------------------------------------------------------------ zone actions */
    function resetZoneAnim() {
        animT.drawer = 0; animT.paper = 0; animT.door = 0; animT.turn = 0.35; animT.screens = 1;
    }
    function zoneAction(id) {
        resetZoneAnim();
        if (id === 'cv') { animT.drawer = 1; setTimeout(function () { if (current === 'cv' || pendingZone === 'cv') animT.paper = 1; }, 500); }
        if (id === 'contact') { animT.flag = 0; animT.door = 0.25; }
        if (id === 'upcoming') animT.turn = 1.6;
        if (id === 'career') { animT.screens = 1.35; anim.chair = 0.6; }
    }
    function arriveAt(z, instant) {
        Act.settleInto(z, instant);
        zoneAction(z.id);
        if (!instant) S.arrive();
        busy = t + 1.2;
        kick();
    }

    /* ------------------------------------------------------------ movement helpers */
    function walk(x, z, opts) {
        resetZoneAnim();
        if (reduced) {
            Act.teleport(x, z, opts.face);
            if (opts.onArrive) opts.onArrive();
            kick(1);
            return;
        }
        Act.goTo(x, z, opts);
        busy = t + 30;
        kick();
    }
    function walkZone(z, run, cb) { walk(z.at[0], z.at[1], { run: run, face: z.face, onArrive: cb }); }

    function visit(id, via) {
        var z = Z[id];
        if (!z) return;
        hideOnboard(true);
        pendingZone = id;
        if (via === 'menu' || via === 'hash' || via === 'key') {
            openPanel(id);
            if (via === 'hash' || reduced) { Act.teleport(z.at[0], z.at[1], z.face); arriveAt(z, true); }
            else walkZone(z, true, function () { if (pendingZone === id) arriveAt(z, false); });
        } else {
            if (current && current !== id) closePanel(true);
            walkZone(z, false, function () {
                if (pendingZone !== id) return;
                arriveAt(z, false);
                setTimeout(function () { if (pendingZone === id) openPanel(id); }, reduced ? 0 : 520);
            });
        }
    }

    function interact(id) {
        hideOnboard(true);
        pendingZone = id;
        if (current) closePanel(true);
        if (id === 'dog') {
            dog.path = []; if (dog.state !== 'petted') { dog.state = 'sit'; dog.t = 0; dog.next = 9; }
            var ang = Math.atan2(ch.x - dog.x, ch.z - dog.z);
            var tx = dog.x + Math.sin(ang) * 0.6, tz = dog.z + Math.cos(ang) * 0.6;
            if (!Act.freeAt(tx, tz)) { tx = dog.x + 0.6; tz = dog.z; ang = PI / 2; }
            walk(tx, tz, { face: ang + PI, onArrive: function () {
                if (pendingZone !== 'dog') return;
                Act.setPose('pet'); Act.petDog(); S.bark();
                var hearts = function () { pop(dog.x, 0.8, dog.z, 'heart', 5); };
                hearts(); setTimeout(hearts, 700);
                say(['Woof!', 'Who’s a good dog?', 'Best coworker.'][(Math.random() * 3) | 0]);
                secret('dog');
                setTimeout(function () { if (ch.pose === 'pet') Act.setPose('stand'); }, 2600);
            } });
            return;
        }
        if (id === 'me') {
            Act.setPose('wave');
            say(['Hi! Have a look around.', 'Pick any place from the menu.', 'Coffee helps. Try the machine.', 'The dog likes you.'][(Math.random() * 4) | 0]);
            setTimeout(function () { if (ch.pose === 'wave') Act.setPose('stand'); }, 1800);
            busy = t + 2.5; kick();
            return;
        }
        var z = Z[id];
        walkZone(z, false, function () {
            if (pendingZone !== id) return;
            Act.settleInto(z, reduced);
            busy = t + 4; kick();
            if (id === 'coffee') {
                Act.setPose('switch');
                S.brew();
                animT.cup = 1; animT.brew = 1;
                say('One more coffee...', 1800);
                setTimeout(function () {
                    animT.brew = 0; animT.cup = 0;
                    Act.setPose('brew');
                    buffUntil = t + 30; ch.mult = 1.6;
                    secret('coffee');
                    say('Ahh. Feeling faster.', 2000);
                    setTimeout(function () { if (ch.pose === 'brew') Act.setPose('stand'); }, 2400);
                }, reduced ? 200 : 2200);
            } else if (id === 'lights') {
                Act.setPose('switch');
                setTimeout(function () {
                    lightsOn = !lightsOn; animT.sw = lightsOn ? 0 : 1; setGroupTargets(); S.switchClick();
                    say(lightsOn ? 'Lights on.' : 'Better. Cozy mode.', 1600);
                    secret('lights');
                    setTimeout(function () { if (ch.pose === 'switch') Act.setPose('stand'); }, 600);
                }, reduced ? 0 : 350);
            } else if (id === 'arcade') {
                Act.setPose('arcade');
                var first = animT.sheet < 1;
                if (first) {
                    animT.sheet = 1; S.sheet();
                    pop(5.4, 1.6, 0.5, 'star', 10);
                    arcadeTag.el.querySelector('.tag-text').textContent = 'Arcade';
                    arcadeTag.el.setAttribute('aria-label', 'Play the arcade game');
                    secret('arcade'); setGroupTargets();
                    say('An old arcade cabinet!', 1600);
                }
                setTimeout(function () {
                    if (pendingZone !== 'arcade') return;
                    setPaused(true, 'arcade');
                    ND.Arcade.open(function () {
                        setPaused(false, 'arcade');
                        Act.setPose('stand');
                        arcadeTag.el.focus();
                    });
                }, first && !reduced ? 1100 : 300);
            } else if (id === 'window') {
                Act.setPose('look');
                setTimeout(function () { flash = 1.4; S.thunder(); rainT = t + 12; }, reduced ? 0 : 300);
                say('Still raining. Good night to code.', 2400);
                setTimeout(function () { if (ch.pose === 'look') Act.setPose('stand'); }, 2600);
            } else if (id === 'plant') {
                Act.setPose('water');
                say('There you go, little monstera.', 2000);
                setTimeout(function () { if (ch.pose === 'water') Act.setPose('stand'); }, 1800);
            }
        });
    }

    /* ------------------------------------------------------------ panel */
    var lastFocus = null, closeTimer = 0;
    function openPanel(id) {
        var z = Z[id];
        clearTimeout(closeTimer);
        var was = current;
        current = id;
        panel.hidden = false;
        $$('.sec').forEach(function (s) { s.hidden = s.dataset.sec !== id; });
        $('#panel-kicker').textContent = z.flavour;
        $('#panel-title').textContent = z.label;
        var ni = (SECTIONS.indexOf(id) + 1) % SECTIONS.length;
        $('#next-name').textContent = Z[SECTIONS[ni]].label;
        $('#panel-body').scrollTop = 0;
        document.body.classList.add('panel-open');
        document.body.classList.remove('sheet-full');
        void panel.offsetWidth; panel.classList.add('is-open');
        $$('.mi').forEach(function (m) { if (m.dataset.zone === id) m.setAttribute('aria-current', 'location'); else m.removeAttribute('aria-current'); });
        try { history.replaceState(null, '', location.pathname + location.search + '#' + id); } catch (e) { /* file:// quirks */ }
        if (!was) lastFocus = document.activeElement;
        setTimeout(function () { $('#panel-title').focus({ preventScroll: true }); }, 60);
        markVisited(id);
        if (!was) S.open();
        layout();
    }
    function closePanel(silent) {
        if (!current) return;
        var id = current;
        current = null;
        panel.classList.remove('is-open');
        document.body.classList.remove('panel-open', 'sheet-full');
        setPaused(false, 'sheet');
        closeTimer = setTimeout(function () { if (!current) panel.hidden = true; }, 480);
        $$('.mi').forEach(function (m) { m.removeAttribute('aria-current'); });
        try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ignore */ }
        if (!silent) {
            S.close();
            pendingZone = null;
            resetZoneAnim();
            if (ch.seat) { var h = ch.home; walk(h[0], h[1], { face: Z[id].face }); }
            else if (!ch.path.length) Act.setPose('stand');
            var f = lastFocus && document.contains(lastFocus) && lastFocus.offsetParent ? lastFocus : $('.mi[data-zone="' + id + '"]');
            if (f) f.focus({ preventScroll: true });
        }
        layout();
    }
    $('#panel-close').addEventListener('click', function () { closePanel(); });
    $('#panel-next').addEventListener('click', function () {
        var ni = (SECTIONS.indexOf(current) + 1) % SECTIONS.length;
        S.click();
        visit(SECTIONS[ni], 'menu');
    });
    $('#sheet-toggle').addEventListener('click', function () {
        var full = document.body.classList.toggle('sheet-full');
        this.setAttribute('aria-label', full ? 'Shrink panel' : 'Expand panel');
        setTimeout(function () { setPaused(full, 'sheet'); }, full ? 350 : 0);
    });
    $$('.toc a').forEach(function (a) {
        a.addEventListener('click', function (e) {
            e.preventDefault();
            var el = document.querySelector(a.getAttribute('href'));
            if (el) { $('#panel-body').scrollTo({ top: el.offsetTop - 16, behavior: reduced ? 'auto' : 'smooth' }); el.querySelector('h3').setAttribute('tabindex', '-1'); el.querySelector('h3').focus({ preventScroll: true }); }
        });
    });

    /* ------------------------------------------------------------ menu */
    $$('.mi').forEach(function (a) {
        a.addEventListener('click', function (e) {
            e.preventDefault();
            S.click();
            if (current === a.dataset.zone) { $('#panel-title').focus(); return; }
            visit(a.dataset.zone, 'menu');
        });
        a.addEventListener('pointerenter', function () { setHover(a.dataset.zone); });
        a.addEventListener('pointerleave', function () { setHover(null); });
    });
    window.addEventListener('hashchange', function () {
        var h = hashSection();
        if (h && h !== current) visit(h, 'menu');
        else if (!location.hash && current) closePanel();
    });

    /* ------------------------------------------------------------ onboarding */
    var onboard = $('#onboard');
    function showOnboard() {
        onboard.hidden = false;
        void onboard.offsetWidth; onboard.classList.add('in');
        setTimeout(function () { $('#ob-go').focus({ preventScroll: true }); }, 80);
    }
    function hideOnboard(quiet) {
        if (onboard.hidden) return;
        onboard.classList.remove('in');
        setTimeout(function () { onboard.hidden = true; }, 300);
        try { localStorage.setItem('nd-onboarded', '1'); } catch (e) { /* ignore */ }
        if (!quiet) {
            var first = tags.filter(function (tg) { return tg.vis; })[0];
            if (first && !touch) first.el.focus({ preventScroll: true });
        }
    }
    $('#ob-go').addEventListener('click', function () { S.click(); hideOnboard(); Act.setPose('wave'); say('Click a label to follow me!', 2200); setTimeout(function () { if (ch.pose === 'wave') Act.setPose('stand'); }, 1500); });
    $('#ob-skip').addEventListener('click', function () { hideOnboard(); });
    $('#btn-help').addEventListener('click', function () { S.click(); if (current) closePanel(true); showOnboard(); });
    function onboarded() { try { return localStorage.getItem('nd-onboarded') === '1'; } catch (e) { return false; } }

    /* ------------------------------------------------------------ sound toggle */
    $('#btn-sound').addEventListener('click', function () {
        var on = S.toggle();
        this.setAttribute('aria-pressed', on ? 'true' : 'false');
        this.querySelector('.tool-text').textContent = on ? 'Sound on' : 'Sound off';
        this.classList.toggle('is-on', on);
    });
    Act.ch.stepCb = function () { S.step(); };

    /* ------------------------------------------------------------ phone menu (hamburger, top right) */
    var btnMenu = $('#btn-menu');
    function setMenu(open) {
        document.body.classList.toggle('menu-open', open);
        btnMenu.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
    btnMenu.addEventListener('click', function () {
        var open = !document.body.classList.contains('menu-open');
        if (open) S.open(); else S.close();
        setMenu(open);
    });
    menu.addEventListener('click', function (e) { if (e.target.closest('.mi')) setMenu(false); });
    document.addEventListener('pointerdown', function (e) {
        if (!document.body.classList.contains('menu-open')) return;
        if (menu.contains(e.target) || btnMenu.contains(e.target)) return;
        setMenu(false);
    }, true);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && document.body.classList.contains('menu-open')) { setMenu(false); btnMenu.focus(); } });

    /* ------------------------------------------------------------ UI sound: every control ticks on hover/focus and confirms on press */
    var UI_SEL = 'a, button, .mi';
    var lastUi = null;
    document.addEventListener('pointerover', function (e) {
        if (e.pointerType !== 'mouse') return;
        var el = e.target.closest && e.target.closest(UI_SEL);
        if (el === lastUi) return;
        lastUi = el;
        if (el && !el.classList.contains('tag')) S.hover(); // world labels already tick through the scene hover
    });
    document.addEventListener('focusin', function (e) {
        var el = e.target.closest && e.target.closest(UI_SEL);
        if (el && el.matches(':focus-visible')) S.hover();
    });
    // runs after the control's own handler: stays silent if that handler already made a sound
    document.addEventListener('click', function (e) {
        var el = e.target.closest && e.target.closest(UI_SEL);
        if (el) S.ui();
    });

    /* ------------------------------------------------------------ pointer input on the scene */
    var stage = $('#stage');
    var hoverQueued = null;
    canvas.addEventListener('pointerdown', function (e) {
        if (e.button !== 0) return;
        drag.on = true; drag.moved = false; drag.sx = e.clientX; drag.sy = e.clientY; drag.id = e.pointerId;
        drag.y0 = drag.yaw; drag.p0 = drag.pitch;
        try { canvas.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ }
    });
    canvas.addEventListener('pointermove', function (e) {
        if (drag.on && e.pointerId === drag.id) {
            var dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
            if (!drag.moved && Math.hypot(dx, dy) > 7) { drag.moved = true; document.body.classList.add('is-dragging'); }
            if (drag.moved) {
                drag.yaw = U.clamp(drag.y0 - dx * 0.0045, -0.6, 0.55);
                drag.pitch = U.clamp(drag.p0 + dy * 0.003, -0.22, 0.32);
                kick();
            }
            return;
        }
        if (e.pointerType === 'mouse') { hoverQueued = [e.clientX, e.clientY]; kick(); }
    });
    function endDrag(e) {
        if (!drag.on) return;
        drag.on = false;
        document.body.classList.remove('is-dragging');
        if (drag.moved) { drag.release = t + 0.9; kick(); return; }
        var h = pick(e.clientX, e.clientY);
        if (!h) return;
        S.click();
        if (h.kind === 'zone') { if (SECTIONS.indexOf(h.id) >= 0) visit(h.id, 'world'); else interact(h.id); }
        else if (h.kind === 'me') interact('me');
        else if (h.kind === 'floor') {
            hideOnboard(true);
            pendingZone = null;
            if (current) closePanel(true);
            rip[0] = h.x; rip[1] = h.z; rip[2] = t; rip[3] = 1;
            walk(h.x, h.z, {});
        }
    }
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', function () { drag.on = false; drag.release = t + 0.5; document.body.classList.remove('is-dragging'); });
    canvas.addEventListener('pointerleave', function () { if (!drag.on) setHover(null); });

    /* ------------------------------------------------------------ keyboard */
    var KEYMAP = { ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' };
    document.addEventListener('keydown', function (e) {
        if (!$('#arcade').hidden) return;
        if (e.key === 'Escape') {
            if (!onboard.hidden) { hideOnboard(); return; }
            if (!document.body.classList.contains('is-intro') && current) { closePanel(); return; }
        }
        if (document.body.classList.contains('is-intro')) { if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); finishIntro(); } return; }
        var inPanel = panel.contains(document.activeElement);
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        if (inPanel && /^Arrow/.test(e.key)) return; // let the panel scroll
        var k = KEYMAP[e.code];
        if (k) {
            keys[k] = 1; e.preventDefault();
            if (ch.path.length) { ch.path = []; ch.onArrive = null; }
            if (ch.seat) { Act.teleport(ch.home[0], ch.home[1]); }
            pendingZone = null;
            busy = t + 30; kick();
            return;
        }
        if (/^[1-8]$/.test(e.key)) { visit(SECTIONS[+e.key - 1], 'key'); }
    });
    document.addEventListener('keyup', function (e) { var k = KEYMAP[e.code]; if (k) keys[k] = 0; });
    window.addEventListener('blur', function () { keys = {}; });

    function keyVelocity() {
        var fx = (keys.u ? 1 : 0) - (keys.d ? 1 : 0), rx = (keys.r ? 1 : 0) - (keys.l ? 1 : 0);
        if (!fx && !rx) { ch.keyVel[0] = ch.keyVel[1] = 0; return false; }
        var y = cam.yaw || 0.78;
        var f = [-Math.sin(y), -Math.cos(y)], r = [Math.cos(y), -Math.sin(y)];
        ch.keyVel[0] = f[0] * fx + r[0] * rx; ch.keyVel[1] = f[1] * fx + r[1] * rx;
        if (reduced) { // calm: hop one step per frame tick without animation
            ch.keyVel[0] *= 1; ch.keyVel[1] *= 1;
        }
        return true;
    }
    function checkPads() {
        var list = W.ZONES.concat(W.EXTRAS.filter(function (e) { return e.id !== 'window' && e.id !== 'plant'; }));
        var near = null;
        for (var i = 0; i < list.length; i++) {
            var z = list[i];
            if (Math.hypot(ch.x - z.at[0], ch.z - z.at[1]) < 0.42) { near = z; break; }
        }
        if (lastPad && Math.hypot(ch.x - Z[lastPad].at[0], ch.z - Z[lastPad].at[1]) > 0.8) lastPad = null;
        if (near && near.id !== lastPad) {
            lastPad = near.id;
            keys = {};
            ch.keyVel[0] = ch.keyVel[1] = 0;
            if (SECTIONS.indexOf(near.id) >= 0) {
                pendingZone = near.id;
                arriveAt(near, false);
                setTimeout(function () { if (pendingZone === near.id) openPanel(near.id); }, 450);
            } else interact(near.id);
        }
    }

    /* ------------------------------------------------------------ intro */
    function finishIntro() {
        if (!document.body.classList.contains('is-intro')) return;
        introT = 99;
        animT.door = 0; anim.door = 0;
        document.body.classList.remove('is-intro');
        $('#intro').classList.add('is-gone');
        setTimeout(function () { $('#intro').hidden = true; }, 700);
        if (ch.z < -4.9 || ch.path.length) { Act.teleport(3.35, -2.85, 0.6); }
        for (var i = 0; i < 16; i++) grp[i] = grpT[i];
        Act.setPose('stand');
        if (!deep && !onboarded()) setTimeout(showOnboard, reduced ? 0 : 350);
        kick(1);
    }
    $('#btn-skip').addEventListener('click', finishIntro);
    $('#intro').addEventListener('click', function (e) { if (e.target.id !== 'btn-skip') finishIntro(); });
    var introStage = 0;
    function introTick() {
        if (introT >= 99) return;
        // lights come on one by one (with a little flicker)
        var on = [[1.3, 7], [1.6, 4], [1.9, 2], [2.0, 1], [2.25, 3], [2.4, 5], [2.5, 0], [2.6, 6]];
        on.forEach(function (o) { if (introT > o[0]) grp[o[1]] = U.clamp((introT - o[0]) * 4, 0, 1) * (introT - o[0] < 0.25 ? (Math.sin(introT * 90) > 0 ? 1 : 0.2) : 1) * grpT[o[1]]; });
        grp[8] = grpT[8]; grp[10] = 1;
        if (introStage === 0 && introT > 2.5) {
            introStage = 1;
            animT.door = 1; S.door();
            Act.teleport(4.7, -5.75, 0);
            Act.goTo(3.35, -2.85, { onArrive: function () { animT.door = 0; } });
        }
        if (introStage === 1 && introT > 4.3) {
            introStage = 2;
            ch.yaw = 0.5;
            Act.setPose('wave');
            say('Hi! Make yourself at home.', 2600);
        }
        if (introStage === 2 && introT > 5.4) { introStage = 3; finishIntro(); }
    }

    /* ------------------------------------------------------------ pause / visibility */
    var pauseReasons = {};
    function setPaused(p, why) {
        if (p) pauseReasons[why] = 1; else delete pauseReasons[why];
        var now = Object.keys(pauseReasons).length > 0;
        if (now === paused) return;
        paused = now;
        document.documentElement.classList.toggle('is-paused', paused);
        S.suspend(paused);
        if (paused) { cancelAnimationFrame(raf); raf = 0; }
        else { lastNow = performance.now(); kick(1); }
    }
    document.addEventListener('visibilitychange', function () { setPaused(document.hidden, 'hidden'); });

    /* ------------------------------------------------------------ frame */
    var frameTimes = [], st = {
        cam: cam, t: 0, fxT: 0, intro: 99, LP: LP, LC: LC, LS: LS, keyDir: null, keyCol: new Float32Array(3), moonCol: new Float32Array(3),
        sky: new Float32Array(3), ground: new Float32Array(3), blob0: new Float32Array(3), blob1: new Float32Array(3),
        hover: 0, hi: 0, flash: 0, expo: 1.1, led: 1, screens: 1, rain: 0.7, fire: 0, motion: 1, grp: grp, mk: new Float32Array(16), mv: new Float32Array(16), rip: rip
    };
    var KEY = (function () { var v = [0.62, -1.0, -0.32], l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; })();
    st.keyDir = KEY;

    function updateNodes(dt) {
        var k = reduced ? 1 : 1 - Math.exp(-dt * 6);
        for (var a in anim) if (a !== 'chair') anim[a] += (animT[a] - anim[a]) * k;
        anim.chair = U.damp(anim.chair, 0, 2.5, dt);
        var n = nodes;
        n.door.yaw = -anim.door * 1.3;
        n.drawer.ox = anim.drawer * 0.42;
        n.paper.ox = anim.paper * 0.32; n.paper.visible = anim.paper > 0.02;
        n.flag.rz = -(1 - anim.flag) * 1.4;
        n['switch'].rx = (anim.sw - 0.5) * 0.6;
        n.cup.visible = anim.cup > 0.05; n.cup.s = Math.max(0.01, anim.cup);
        var sh = anim.sheet;
        n.sheet.visible = sh < 0.98;
        n.sheet.oy = sh * sh * 2.6; n.sheet.rz = sh * 0.4; n.sheet.s = 1 - sh * 0.9;
        n.turntable.yaw += dt * anim.turn * (reduced ? 0 : 1);
        n.chair.yaw = (ch.seat && current === 'career' ? 0 : 0) + Math.sin(t * 3) * anim.chair * 0.3;
        if (ch.seat && ch.home && Z.career.seat === ch.seat) { n.chair.x = ch.x; n.chair.z = ch.z; } else { n.chair.x = -1.95; n.chair.z = -3.3; }
                var d = new Date(), mins = d.getMinutes() + d.getSeconds() / 60, hrs = (d.getHours() % 12) + mins / 60;
        n.hourHand.rx = -hrs / 12 * PI * 2; n.minHand.rx = -mins / 60 * PI * 2;
        scene.dyn.list.forEach(function (nd) { if (!nd.custom) scene.dyn.update(nd); });
        grpT[9] = anim.door;
        grpT[12] = anim.brew;
    }

    function updateLights(dt) {
        var k = reduced ? 1 : 1 - Math.exp(-dt * 5);
        if (introT >= 99) for (var i = 0; i < 16; i++) grp[i] += (grpT[i] - grp[i]) * k;
        else grp[9] += (grpT[9] - grp[9]) * k;
        var flick = reduced ? 1 : 1 - 0.035 * Math.max(0, Math.sin(t * 13.1) * Math.sin(t * 7.3 + 1));
        for (i = 0; i < LIGHTS.length; i++) {
            var L = LIGHTS[i], lv = grp[L.grp];
            if (L.id === 'hall') lv = grp[9] * 1.6;
            if (L.id === 'monitors') lv *= anim.screens;
            if (L.id === 'desklamp' || L.id === 'floorlamp') lv *= flick;
            LP[i * 4] = L.p[0]; LP[i * 4 + 1] = L.p[1]; LP[i * 4 + 2] = L.p[2]; LP[i * 4 + 3] = L.r;
            LC[i * 3] = L.c[0] * L.k * lv; LC[i * 3 + 1] = L.c[1] * L.k * lv; LC[i * 3 + 2] = L.c[2] * L.k * lv;
            if (L.spot) { LS[i * 4] = L.spot[0]; LS[i * 4 + 1] = L.spot[1]; LS[i * 4 + 2] = L.spot[2]; LS[i * 4 + 3] = L.spot[3]; }
            else { LS[i * 4 + 3] = -2; }
        }
        var lo = lightsOn ? 1 : 0.6;
        var ki = U.clamp(introT / 1.5, 0.25, 1);
        st.keyCol[0] = 0.2 * lo * ki; st.keyCol[1] = 0.23 * lo * ki; st.keyCol[2] = 0.34 * lo * ki;
        var m = grp[8] * (1 + flash * 0.8);
        st.moonCol[0] = 0.38 * m; st.moonCol[1] = 0.52 * m; st.moonCol[2] = 1.05 * m;
        var am = lightsOn ? 1 : 0.8;
        st.sky[0] = 0.075 * am; st.sky[1] = 0.085 * am; st.sky[2] = 0.14 * am;
        st.ground[0] = 0.05 * am; st.ground[1] = 0.038 * am; st.ground[2] = 0.034 * am;
        grp[8] = grpT[8] * (1 + flash * 1.5);
    }

    function update(dt) {
        t += dt;
        if (introT < 99) { introT += dt; introTick(); }
        st.intro = introT < 99 ? Math.max(0, introT - 0.55) : 99;
        // keyboard walking
        var kv = keyVelocity();
        if (kv) busy = t + 1;
        Act.update(dt, t, reduced);
        if (kv || (ch.keyVel[0] || ch.keyVel[1])) checkPads();
        if (buffUntil) {
            var left = Math.ceil(buffUntil - t);
            $('#buff').hidden = left <= 0;
            if (left > 0) $('#buff-t').textContent = left;
            else { buffUntil = 0; ch.mult = 1; say('Coffee wore off.', 1500); }
        }
        updateNodes(dt);
        updateLights(dt);
        flash = Math.max(0, flash - dt * 2.2);
        if (flash > 0.3 && flash < 0.5 && Math.random() < 0.08) flash = 1.1;
        fire = Math.max(0, fire - dt * 0.22);
        rainK = U.damp(rainK, t < rainT ? 1 : 0.7, 1, dt);
        S.rain(rainK);
        var hov = hoverN || 0;
        var hiT = hov ? 1 : 0;
        if (!hov && current) { hov = Z[current].n; hiT = 0.25; }
        st.hover = hov;
        hi = U.damp(hi, hiT, 10, dt);
        st.hi = hi * (0.85 + 0.15 * Math.sin(t * 5));
        var inIntro = introT < 4.5;
        W.ZONES.forEach(function (z) {
            var v = inIntro ? 0 : current ? (current === z.id ? 1 : 0.22) : 0.55;
            if (hoverN === z.n) v = 1;
            st.mk[z.n] = U.damp(st.mk[z.n], v, 8, dt);
            st.mv[z.n] = visited.indexOf(z.id) >= 0 ? 1 : 0;
        });
        [['coffee', 0.3], ['lights', 0.3], ['arcade', 0]].forEach(function (e) {
            var n = Z[e[0]].n, v = inIntro || current ? 0 : e[1];
            if (hoverN === n) v = 0.9;
            st.mk[n] = U.damp(st.mk[n], v, 8, dt);
            st.mv[n] = 0;
        });
        st.t = t; st.fxT = reduced ? 3 : t; st.motion = reduced ? 0 : 1;
        st.flash = flash; st.fire = fire; st.rain = rainK;
        st.led = reduced ? 0 : 1; st.screens = anim.screens;
        st.blob0[0] = ch.x; st.blob0[1] = ch.z; st.blob0[2] = 0.55;
        st.blob1[0] = dog.x; st.blob1[1] = dog.z; st.blob1[2] = 0.4;
        rip[3] = t - rip[2] < 0.8 ? 1 : 0;
        if (!reduced) { var ch2 = ND.Atlas.tick(t * 1000); if (ch2.length && R.kind === 'webgl') R.updateAtlas(ch2); }
    }

    var inFrame = false;
    function frame(now) {
        raf = 0;
        if (paused) return;
        inFrame = true;
        var dt = Math.min(0.05, Math.max(0, (now - lastNow) / 1000));
        lastNow = now;
        if (hoverQueued) {
            var h = pick(hoverQueued[0], hoverQueued[1]);
            hoverQueued = null;
            var id = h && h.kind === 'zone' ? h.id : null;
            canvas.style.cursor = h && (h.kind === 'zone' || h.kind === 'me') ? 'pointer' : h && h.kind === 'floor' ? 'crosshair' : 'default';
            setHover(id);
        }
        update(dt);
        var moving = updateCamera(dt);
        R.render(st);
        placeTags();
        placeBubble();
        // adaptive resolution
        if (R.kind === 'webgl' && !reduced && dt > 0) {
            frameTimes.push(dt);
            if (frameTimes.length > 90) {
                var avg = frameTimes.reduce(function (a, b) { return a + b; }, 0) / frameTimes.length;
                frameTimes = [];
                if (avg > 0.024 && quality > 0.55) { quality = Math.max(0.5, quality - 0.2); layout(); }
            }
        }
        var keepGoing = !reduced || moving || t < busy || ch.path.length || ch.settle || introT < 99 || drag.on || t < bubbleUntil;
        if (R.kind !== 'webgl' && !moving && !ch.path.length && !ch.settle && !drag.on && introT >= 99 && t > busy) keepGoing = false;
        inFrame = false;
        if (keepGoing || wantFrame) raf = requestAnimationFrame(frame);
        wantFrame = false;
    }
    var wantFrame = false;
    function kick(extra) {
        if (extra) busy = Math.max(busy, t + 0.6);
        if (inFrame) { wantFrame = true; return; }
        if (!raf && !paused) { lastNow = performance.now(); raf = requestAnimationFrame(frame); }
    }
    ND.kick = kick;

    /* ------------------------------------------------------------ boot */
    ND.Arcade.init();
    renderProgress();
    window.addEventListener('resize', layout);
    layout();
    if (skipIntro) {
        Act.teleport(3.35, -2.85, 0.6);
        finishIntro();
        $('#intro').hidden = true;
    } else {
        for (var i = 0; i < 16; i++) grp[i] = 0;
        grp[8] = 1; grp[10] = 1;
        Act.teleport(4.7, -5.75, 0);
    }
    if (deep) visit(deep, 'hash');
    if (reduced) busy = t + 1;
    kick(1);
    ND.debug = { visit: visit, interact: interact, closePanel: closePanel, finishIntro: finishIntro, state: function () { return { t: t, current: current, ch: [ch.x, ch.z, ch.pose], visited: visited, secrets: secrets, quality: quality, renderer: R.kind }; } };
})();
