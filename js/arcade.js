/* night-shift-diorama :: arcade.js
   "Night Drip": a 10-second toy game on the hidden cabinet.
   Catch falling coffee in the mug, golden beans are worth more, bugs cost points. */
(function () {
    'use strict';
    var ND = (window.ND = window.ND || {});
    var cv, cx, ui, best = 0, running = false, raf = 0, last = 0;
    var st, keys = { l: 0, r: 0 };
    var W = 320, H = 400, DUR = 10;
    var onClose = null;

    function reset() {
        st = { t: 0, score: 0, x: W / 2, vx: 0, items: [], parts: [], spawn: 0, shake: 0, combo: 0, pointer: null };
    }
    function spawn() {
        var r = Math.random(), k = r < 0.62 ? 'drop' : r < 0.74 ? 'bean' : 'bug';
        st.items.push({ k: k, x: 20 + Math.random() * (W - 40), y: -16, vy: 120 + Math.random() * 60 + st.t * 14, w: Math.random() * 6 });
    }
    function burst(x, y, col, n) {
        for (var i = 0; i < n; i++) st.parts.push({ x: x, y: y, vx: (Math.random() - 0.5) * 160, vy: -Math.random() * 160, l: 0.6, c: col });
    }
    function step(dt) {
        st.t += dt;
        st.spawn -= dt;
        if (st.spawn <= 0) { spawn(); st.spawn = Math.max(0.16, 0.42 - st.t * 0.025); }
        var target = st.pointer != null ? st.pointer : null;
        if (target != null) st.x += (target - st.x) * Math.min(1, dt * 14);
        else { st.vx += ((keys.r - keys.l) * 900 - st.vx * 6) * dt; st.x += st.vx * dt; }
        st.x = Math.max(28, Math.min(W - 28, st.x));
        for (var i = st.items.length - 1; i >= 0; i--) {
            var it = st.items[i];
            it.y += it.vy * dt;
            if (it.k === 'bug') it.x += Math.sin(st.t * 6 + it.w) * 40 * dt;
            if (it.y > H - 60 && it.y < H - 30 && Math.abs(it.x - st.x) < 30) {
                if (it.k === 'bug') { st.score = Math.max(0, st.score - 2); st.shake = 0.25; st.combo = 0; burst(it.x, it.y, '#7dff9a', 10); if (ND.Sound) ND.Sound.bad(); }
                else { st.combo++; st.score += it.k === 'bean' ? 3 : 1; burst(it.x, it.y, it.k === 'bean' ? '#ffd166' : '#d9a06b', 8); if (ND.Sound) ND.Sound.blip(it.k === 'bean' ? 1320 : 660 + Math.min(st.combo, 8) * 60); }
                st.items.splice(i, 1);
            } else if (it.y > H + 20) st.items.splice(i, 1);
        }
        for (i = st.parts.length - 1; i >= 0; i--) {
            var p = st.parts[i];
            p.l -= dt; p.vy += 400 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
            if (p.l <= 0) st.parts.splice(i, 1);
        }
        st.shake = Math.max(0, st.shake - dt);
    }
    function draw() {
        var c = cx;
        c.save();
        if (st.shake && !ND.reduced) c.translate((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);
        var g = c.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#12052a'); g.addColorStop(1, '#2a0b3a');
        c.fillStyle = g; c.fillRect(-10, -10, W + 20, H + 20);
        // skyline
        c.fillStyle = '#1b0d33';
        for (var b = 0; b < 9; b++) c.fillRect(b * 38, H - 120 - ((b * 53) % 70), 34, 200);
        c.fillStyle = 'rgba(255,209,102,.35)';
        for (b = 0; b < 30; b++) c.fillRect((b * 37) % W, H - 100 - ((b * 29) % 60), 3, 4);
        st.items.forEach(function (it) {
            if (it.k === 'drop') {
                c.fillStyle = '#c98a55';
                c.beginPath(); c.moveTo(it.x, it.y - 10); c.quadraticCurveTo(it.x + 8, it.y + 2, it.x, it.y + 8); c.quadraticCurveTo(it.x - 8, it.y + 2, it.x, it.y - 10); c.fill();
                c.fillStyle = 'rgba(255,255,255,.45)'; c.fillRect(it.x - 3, it.y - 2, 2, 4);
            } else if (it.k === 'bean') {
                c.fillStyle = '#ffd166'; c.beginPath(); c.ellipse(it.x, it.y, 8, 11, 0.4, 0, 7); c.fill();
                c.strokeStyle = '#8a5a1e'; c.lineWidth = 2; c.beginPath(); c.moveTo(it.x - 3, it.y - 8); c.quadraticCurveTo(it.x + 3, it.y, it.x - 2, it.y + 8); c.stroke();
            } else {
                c.fillStyle = '#5cff8a'; c.beginPath(); c.ellipse(it.x, it.y, 9, 7, 0, 0, 7); c.fill();
                c.strokeStyle = '#5cff8a'; c.lineWidth = 2;
                for (var l = -1; l <= 1; l++) { c.beginPath(); c.moveTo(it.x - 9, it.y + l * 4); c.lineTo(it.x - 14, it.y + l * 5 + 2); c.moveTo(it.x + 9, it.y + l * 4); c.lineTo(it.x + 14, it.y + l * 5 + 2); c.stroke(); }
                c.fillStyle = '#12052a'; c.fillRect(it.x - 4, it.y - 3, 2, 2); c.fillRect(it.x + 2, it.y - 3, 2, 2);
            }
        });
        // mug
        var mx = st.x, my = H - 50;
        c.fillStyle = '#f1ece2'; c.fillRect(mx - 24, my - 14, 48, 34);
        c.strokeStyle = '#f1ece2'; c.lineWidth = 5; c.beginPath(); c.arc(mx + 26, my + 2, 9, -1.4, 1.4); c.stroke();
        c.fillStyle = '#ff5fa2'; c.fillRect(mx - 24, my - 2, 48, 6);
        c.fillStyle = '#3b2414'; c.fillRect(mx - 21, my - 12, 42, 5);
        st.parts.forEach(function (p) { c.globalAlpha = Math.max(0, p.l / 0.6); c.fillStyle = p.c; c.fillRect(p.x - 2, p.y - 2, 4, 4); });
        c.globalAlpha = 1;
        // HUD
        c.fillStyle = '#fff'; c.font = '700 18px "JetBrains Mono", monospace';
        c.fillText(String(st.score).padStart(3, '0'), 14, 28);
        var left = Math.max(0, DUR - st.t);
        c.textAlign = 'right'; c.fillText(left.toFixed(1) + 's', W - 14, 28); c.textAlign = 'left';
        c.fillStyle = 'rgba(255,255,255,.15)'; c.fillRect(14, 38, W - 28, 4);
        c.fillStyle = '#5ef2c6'; c.fillRect(14, 38, (W - 28) * left / DUR, 4);
        c.restore();
    }
    function loop(now) {
        if (!running) return;
        var dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
        last = now;
        step(dt);
        draw();
        if (st.t >= DUR) return end();
        raf = requestAnimationFrame(loop);
    }
    function end() {
        running = false;
        var isBest = st.score > best;
        if (isBest) { best = st.score; try { localStorage.setItem('nd-arcade-best', String(best)); } catch (e) { /* private mode */ } }
        ui.hidden = false;
        ui.querySelector('.arc-h').textContent = 'Score: ' + st.score + (isBest ? '  (new best!)' : '');
        ui.querySelector('.arc-p').textContent = st.score >= 25 ? 'Fully caffeinated. Impressive.' : st.score >= 12 ? 'Solid shift. One more?' : 'The bugs got you this time.';
        document.getElementById('arc-best').textContent = 'Best: ' + best;
        document.getElementById('arc-start').textContent = 'Play again';
        document.getElementById('arc-start').focus();
        if (ND.Sound) ND.Sound.win();
    }
    function start() {
        reset();
        ui.hidden = true;
        running = true;
        last = performance.now();
        raf = requestAnimationFrame(loop);
        cv.focus();
    }
    function pointer(e) {
        var r = cv.getBoundingClientRect();
        st.pointer = (e.clientX - r.left) / r.width * W;
    }

    ND.Arcade = {
        init: function () {
            cv = document.getElementById('arc-canvas');
            cx = cv.getContext('2d');
            ui = document.getElementById('arc-ui');
            cv.tabIndex = 0;
            try { best = parseInt(localStorage.getItem('nd-arcade-best') || '0', 10) || 0; } catch (e) { best = 0; }
            reset(); draw();
            document.getElementById('arc-start').addEventListener('click', start);
            document.getElementById('arc-close').addEventListener('click', function () { ND.Arcade.close(); });
            cv.addEventListener('pointermove', function (e) { if (running) pointer(e); });
            cv.addEventListener('pointerdown', function (e) { if (running) pointer(e); });
            document.getElementById('arcade').addEventListener('keydown', function (e) {
                if (e.key === 'ArrowLeft' || e.key === 'a') { keys.l = 1; st.pointer = null; e.preventDefault(); }
                if (e.key === 'ArrowRight' || e.key === 'd') { keys.r = 1; st.pointer = null; e.preventDefault(); }
                if (e.key === 'Escape') { e.stopPropagation(); ND.Arcade.close(); }
                if (e.key === 'Tab') { // keep focus inside the cabinet
                    var f = [].slice.call(document.querySelectorAll('#arcade button:not([hidden]), #arcade canvas')).filter(function (el) { return el.offsetParent; });
                    var i = f.indexOf(document.activeElement);
                    if (e.shiftKey && i <= 0) { f[f.length - 1].focus(); e.preventDefault(); }
                    else if (!e.shiftKey && i === f.length - 1) { f[0].focus(); e.preventDefault(); }
                }
            });
            document.getElementById('arcade').addEventListener('keyup', function (e) {
                if (e.key === 'ArrowLeft' || e.key === 'a') keys.l = 0;
                if (e.key === 'ArrowRight' || e.key === 'd') keys.r = 0;
            });
        },
        open: function (cb) {
            onClose = cb;
            var el = document.getElementById('arcade');
            el.hidden = false;
            document.getElementById('arc-best').textContent = best ? 'Best: ' + best : '';
            requestAnimationFrame(function () { el.classList.add('is-open'); document.getElementById('arc-start').focus(); });
        },
        close: function () {
            running = false;
            cancelAnimationFrame(raf);
            var el = document.getElementById('arcade');
            el.classList.remove('is-open');
            el.hidden = true;
            if (onClose) onClose();
        },
        pause: function () { if (running) { running = false; cancelAnimationFrame(raf); ui.hidden = false; ui.querySelector('.arc-h').textContent = 'Paused'; document.getElementById('arc-start').textContent = 'Restart'; } }
    };
})();
