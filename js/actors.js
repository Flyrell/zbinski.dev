/* night-shift-diorama :: actors.js
   The developer (a blocky chibi in a hoodie and headphones) and the dog.
   Both are hierarchies of boxes drawn with their own matrices. Includes the
   walk cycle, a small pose library and grid A* pathfinding with string pulling. */
(function () {
    'use strict';
    var ND = (window.ND = window.ND || {});
    var M = ND.M, U = ND.U, W = ND.World;

    /* =====================================================================
       PATHFINDING
       ===================================================================== */
    var CELL = 0.2, X0 = -6, Z0 = -5, NX = 60, NZ = 50, RAD = 0.3;
    var blocked = new Uint8Array(NX * NZ);
    function cellOf(x, z) { return [U.clamp(Math.floor((x - X0) / CELL), 0, NX - 1), U.clamp(Math.floor((z - Z0) / CELL), 0, NZ - 1)]; }
    function centre(i, j) { return [X0 + (i + 0.5) * CELL, Z0 + (j + 0.5) * CELL]; }
    function buildGrid() {
        blocked.fill(0);
        for (var j = 0; j < NZ; j++) {
            for (var i = 0; i < NX; i++) {
                var c = centre(i, j), x = c[0], z = c[1];
                var b = x < X0 + RAD + 0.05 || z < Z0 + RAD + 0.05 || x > 6 - RAD || z > 5 - RAD;
                for (var k = 0; !b && k < W.OBST.length; k++) {
                    var o = W.OBST[k];
                    if (x > o[0] - RAD && x < o[2] + RAD && z > o[1] - RAD && z < o[3] + RAD) b = true;
                }
                blocked[j * NX + i] = b ? 1 : 0;
            }
        }
    }
    function free(i, j) { return i >= 0 && j >= 0 && i < NX && j < NZ && !blocked[j * NX + i]; }
    function freeAt(x, z) { var c = cellOf(x, z); return free(c[0], c[1]); }
    function nearestFree(i, j) {
        if (free(i, j)) return [i, j];
        for (var r = 1; r < 30; r++) {
            var best = null, bd = 1e9;
            for (var dj = -r; dj <= r; dj++) {
                for (var di = -r; di <= r; di++) {
                    if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
                    if (free(i + di, j + dj)) { var d = di * di + dj * dj; if (d < bd) { bd = d; best = [i + di, j + dj]; } }
                }
            }
            if (best) return best;
        }
        return [i, j];
    }
    function los(ax, az, bx, bz) {
        var d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / (CELL * 0.4));
        for (var s = 1; s < n; s++) {
            var t = s / n;
            if (!freeAt(ax + (bx - ax) * t, az + (bz - az) * t)) return false;
        }
        return true;
    }
    function findPath(sx, sz, tx, tz) {
        var s = cellOf(sx, sz), t = cellOf(tx, tz);
        s = nearestFree(s[0], s[1]);
        var tFree = free(t[0], t[1]);
        t = nearestFree(t[0], t[1]);
        var end = tFree ? [tx, tz] : centre(t[0], t[1]);
        if (los(sx, sz, end[0], end[1]) && freeAt(sx, sz)) return [end];
        var N = NX * NZ, g = new Float32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
        var si = s[1] * NX + s[0], ti = t[1] * NX + t[0];
        var open = [si];
        g[si] = 0;
        var f = new Float32Array(N);
        function h(i) { var x = i % NX, z = (i / NX) | 0, dx = Math.abs(x - t[0]), dz = Math.abs(z - t[1]); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); }
        f[si] = h(si);
        var it = 0;
        while (open.length && it++ < 6000) {
            var bi = 0;
            for (var q = 1; q < open.length; q++) if (f[open[q]] < f[open[bi]]) bi = q;
            var cur = open[bi];
            open[bi] = open[open.length - 1]; open.pop();
            if (cur === ti) break;
            closed[cur] = 1;
            var cx = cur % NX, cz = (cur / NX) | 0;
            for (var dz = -1; dz <= 1; dz++) {
                for (var dx = -1; dx <= 1; dx++) {
                    if (!dx && !dz) continue;
                    var nx = cx + dx, nz = cz + dz;
                    if (!free(nx, nz)) continue;
                    if (dx && dz && (!free(cx + dx, cz) || !free(cx, cz + dz))) continue;
                    var ni = nz * NX + nx;
                    if (closed[ni]) continue;
                    var ng = g[cur] + (dx && dz ? 1.414 : 1);
                    if (ng < g[ni]) {
                        if (g[ni] === 1e9) open.push(ni);
                        g[ni] = ng; f[ni] = ng + h(ni); from[ni] = cur;
                    }
                }
            }
        }
        if (from[ti] < 0 && ti !== si) return [end];
        var cells = [];
        for (var c = ti; c !== -1 && c !== si; c = from[c]) cells.push(c);
        cells.reverse();
        var pts = cells.map(function (i) { return centre(i % NX, (i / NX) | 0); });
        pts[pts.length - 1] = end;
        // string pulling
        var out = [], ax = sx, az = sz, k = 0;
        while (k < pts.length) {
            var far = k;
            for (var m = pts.length - 1; m > k; m--) if (los(ax, az, pts[m][0], pts[m][1])) { far = m; break; }
            out.push(pts[far]);
            ax = pts[far][0]; az = pts[far][1];
            k = far + 1;
        }
        return out;
    }

    /* =====================================================================
       BUILD
       ===================================================================== */
    var S = 1.25; // character scale
    var parts = {}, cparts = {};
    function part(dyn, name, fn, store) {
        var n = dyn.node(name, 0, 0, 0);
        n.custom = true;
        fn(dyn.g);
        dyn.end(n);
        (store || parts)[name] = n;
        return n;
    }

    function buildChar(dyn) {
        var HOOD = '#e07a3a', HOOD2 = '#c9652c', JEANS = '#34425e', SKIN = '#f0c6a0', HAIR = '#3a2a20', SHOE = '#ece6da';
        part(dyn, 'pelvis', function (g) { g.set({ col: JEANS, seed: 0 }).bx(-0.21, -0.06, -0.12, 0.21, 0.08, 0.12); });
        part(dyn, 'torso', function (g) {
            g.set({ col: HOOD, mat: 10 }).bx(-0.25, 0, -0.15, 0.25, 0.52, 0.15);
            g.set({ col: HOOD2 }).bx(-0.17, 0.06, 0.15, 0.17, 0.22, 0.165);     // pocket
            g.set({ col: HOOD2 }).bx(-0.23, 0.32, -0.21, 0.23, 0.56, -0.13);    // hood
            g.set({ col: HOOD2 }).bx(-0.25, 0, -0.152, 0.25, 0.05, 0.152);      // hem
            g.set({ col: '#f2ece0', mat: 0 }).bx(-0.07, 0.3, 0.15, -0.05, 0.46, 0.16).bx(0.05, 0.3, 0.15, 0.07, 0.46, 0.16);
            g.set({ col: SKIN }).bx(-0.08, 0.5, -0.06, 0.08, 0.56, 0.07);      // neck
        });
        part(dyn, 'head', function (g) {
            g.set({ col: SKIN, mat: 0 }).bx(-0.26, 0.02, -0.22, 0.26, 0.5, 0.24);
            g.set({ col: HAIR }).bx(-0.28, 0.36, -0.25, 0.28, 0.58, 0.26);      // hair top
            g.bx(-0.28, 0.08, -0.25, 0.28, 0.4, -0.1);                          // back
            g.bx(-0.28, 0.2, -0.2, -0.24, 0.4, 0.15).bx(0.24, 0.2, -0.2, 0.28, 0.4, 0.15);
            g.bx(-0.24, 0.38, 0.24, 0.1, 0.46, 0.28);                           // fringe
            g.bx(0.04, 0.34, 0.24, 0.18, 0.44, 0.27);
            g.set({ col: '#f29a8a' }).bx(-0.2, 0.13, 0.24, -0.12, 0.17, 0.245).bx(0.12, 0.13, 0.24, 0.2, 0.17, 0.245); // cheeks
            g.set({ col: '#7a3d2e' }).bx(-0.04, 0.1, 0.24, 0.04, 0.115, 0.245);  // mouth
            // headphones
            g.set({ col: '#22232a' }).bx(-0.31, 0.55, -0.05, 0.31, 0.6, 0.05);
            g.bx(-0.31, 0.3, -0.05, -0.28, 0.58, 0.05).bx(0.28, 0.3, -0.05, 0.31, 0.58, 0.05);
            g.push().t(-0.3, 0.27, 0).rz(Math.PI / 2);
            g.set({ col: '#2a2b33' }).cyl(0, -0.04, 0, 0.11, 0.08, 10, { bot: true, capCol: '#5ef2c6', capEmi: 1.6 });
            g.pop();
            g.push().t(0.3, 0.27, 0).rz(-Math.PI / 2);
            g.set({ col: '#2a2b33' }).cyl(0, -0.04, 0, 0.11, 0.08, 10, { bot: true, capCol: '#5ef2c6', capEmi: 1.6 });
            g.pop();
            g.set({ emi: 0 });
        });
        part(dyn, 'eyes', function (g) {
            g.set({ col: '#1d1714' }).bx(-0.15, -0.045, 0, -0.08, 0.045, 0.012).bx(0.08, -0.045, 0, 0.15, 0.045, 0.012);
            g.set({ col: '#ffffff' }).bx(-0.13, 0.015, 0.012, -0.105, 0.035, 0.015).bx(0.1, 0.015, 0.012, 0.125, 0.035, 0.015);
        });
        ['L', 'R'].forEach(function (s) {
            part(dyn, 'arm' + s, function (g) { g.set({ col: HOOD, mat: 10 }).bx(-0.075, -0.29, -0.08, 0.075, 0.03, 0.08); });
            part(dyn, 'fore' + s, function (g) {
                g.set({ col: HOOD, mat: 10 }).bx(-0.07, -0.2, -0.075, 0.07, 0.0, 0.075);
                g.set({ col: HOOD2 }).bx(-0.075, -0.25, -0.08, 0.075, -0.2, 0.08);
                g.set({ col: SKIN, mat: 0 }).bx(-0.06, -0.36, -0.06, 0.06, -0.25, 0.06);
            });
            part(dyn, 'thigh' + s, function (g) { g.set({ col: JEANS, mat: 10 }).bx(-0.095, -0.29, -0.1, 0.095, 0.0, 0.1); });
            part(dyn, 'shin' + s, function (g) {
                g.set({ col: JEANS, mat: 10 }).bx(-0.09, -0.22, -0.095, 0.09, 0.0, 0.095);
                g.set({ col: SHOE, mat: 0 }).bx(-0.1, -0.3, -0.11, 0.1, -0.22, 0.16);
                g.set({ col: '#c9c2b4' }).bx(-0.105, -0.32, -0.115, 0.105, -0.29, 0.165);
                g.set({ col: '#d9663a' }).bx(-0.101, -0.27, -0.05, 0.101, -0.25, 0.1);
            });
        });
        // props held in the right hand
        part(dyn, 'pBook', function (g) {
            g.set({ col: '#28406a' }).bx(-0.16, -0.01, -0.12, 0.16, 0.02, 0.12);
            g.set({ col: '#f3e8cf' }).bx(-0.15, 0.02, -0.11, 0.15, 0.035, 0.11);
            g.set({ col: '#1d1a16' }).bx(-0.004, 0.02, -0.11, 0.004, 0.04, 0.11);
        });
        part(dyn, 'pMug', function (g) {
            g.set({ col: '#f1ece2' }).cyl(0, -0.06, 0, 0.06, 0.13, 10, { capCol: '#3b2414' });
            g.bx(0.05, -0.02, -0.015, 0.09, 0.05, 0.015);
        });
        part(dyn, 'pPhone', function (g) {
            g.set({ col: '#c23b2e' }).bx(-0.03, -0.12, -0.03, 0.03, 0.12, 0.03).bx(-0.04, 0.08, -0.04, 0.04, 0.14, 0.05).bx(-0.04, -0.14, -0.04, 0.04, -0.08, 0.05);
        });
        part(dyn, 'pCart', function (g) {
            g.set({ col: '#2b2a33' }).bx(-0.1, -0.12, -0.03, 0.1, 0.16, 0.03);
            g.set({ col: '#ffcc66', emi: 0.4 }).bx(-0.08, -0.06, 0.03, 0.08, 0.1, 0.035);
            g.set({ emi: 0 });
        });
        part(dyn, 'pCan', function (g) {
            g.set({ col: '#3f8a9a' }).cyl(0, -0.08, 0, 0.08, 0.16, 8, { capCol: '#357480' });
            g.push().t(0.06, 0.02, 0).rz(-0.9);
            g.bx(-0.015, 0, -0.015, 0.015, 0.2, 0.015);
            g.pop();
        });
        ['pBook', 'pMug', 'pPhone', 'pCart', 'pCan'].forEach(function (k) { parts[k].visible = false; });
    }

    function buildDog(dyn) {
        // a small blocky mutt: caramel coat, dark floppy ears and saddle, cream chest, snout and paws
        var FUR = '#c98a4b', FUR2 = '#74452a', BELLY = '#f6ead6', NOSE = '#1b1512';
        part(dyn, 'cBody', function (g) {
            g.set({ col: FUR, mat: 10, seed: 0.4, zone: W.Z.dog }).bx(-0.14, -0.1, -0.3, 0.14, 0.14, 0.28);
            g.set({ col: FUR2 }).bx(-0.141, 0.04, -0.2, 0.141, 0.141, 0.06);                 // saddle patch
            g.set({ col: BELLY }).bx(-0.11, -0.101, -0.22, 0.11, -0.09, 0.24).bx(-0.1, -0.1, 0.2, 0.1, 0.06, 0.285); // belly + chest
            g.set({ col: '#d8553f', mat: 0 }).bx(-0.145, 0.02, 0.235, 0.145, 0.15, 0.275);   // collar
            g.set({ col: '#ffd166' }).bx(-0.025, -0.02, 0.275, 0.025, 0.03, 0.29);            // tag
        }, cparts);
        part(dyn, 'cHead', function (g) {
            g.set({ col: FUR, mat: 0, zone: W.Z.dog }).bx(-0.13, -0.08, -0.09, 0.13, 0.14, 0.12);
            g.set({ col: BELLY }).bx(-0.075, -0.08, 0.12, 0.075, 0.035, 0.25);                // snout
            g.set({ col: NOSE }).bx(-0.035, 0.0, 0.25, 0.035, 0.04, 0.27);                    // nose
            g.set({ col: '#e2707a' }).bx(-0.03, -0.1, 0.16, 0.03, -0.08, 0.245);              // tongue
            g.set({ col: FUR2 });
            g.bx(-0.175, -0.1, -0.06, -0.13, 0.13, 0.06).bx(0.13, -0.1, -0.06, 0.175, 0.13, 0.06); // floppy ears
            g.bx(-0.13, 0.14, -0.06, -0.06, 0.155, 0.06).bx(0.06, 0.14, -0.06, 0.13, 0.155, 0.06);
        }, cparts);
        part(dyn, 'cEyes', function (g) {
            g.set({ col: '#fff6e0', emi: 0.5, zone: W.Z.dog }).bx(-0.09, -0.022, 0, -0.04, 0.022, 0.01).bx(0.04, -0.022, 0, 0.09, 0.022, 0.01);
            g.set({ col: NOSE, emi: 0 }).bx(-0.075, -0.022, 0.008, -0.048, 0.018, 0.014).bx(0.048, -0.022, 0.008, 0.075, 0.018, 0.014);
        }, cparts);
        for (var i = 0; i < 4; i++) {
            part(dyn, 'cLeg' + i, function (g) { g.set({ col: FUR, zone: W.Z.dog }).bx(-0.042, -0.22, -0.042, 0.042, 0, 0.042); g.set({ col: BELLY }).bx(-0.045, -0.22, -0.045, 0.045, -0.17, 0.055); }, cparts);
        }
        for (i = 0; i < 4; i++) {
            part(dyn, 'cTail' + i, function (g) { g.set({ col: i === 3 ? BELLY : FUR, zone: W.Z.dog }).bx(-0.028, -0.028, -0.075, 0.028, 0.028, 0.0); }, cparts);
        }
    }

    /* =====================================================================
       POSES
       ===================================================================== */
    // joint set: y (root offset), lean, thL thR knL knR, arL arR (forward swing), alL alR (sideways out), elL elR, hy hp (head yaw, pitch)
    var J = ['y', 'lean', 'thL', 'thR', 'knL', 'knR', 'arL', 'arR', 'alL', 'alR', 'elL', 'elR', 'hy', 'hp'];
    function P(o) { var r = {}; J.forEach(function (k) { r[k] = o[k] || 0; }); return r; }
    var SIT = { y: -0.12, thL: 1.5, thR: 1.5, knL: 1.45, knR: 1.45, elL: 0.2, elR: 0.2 };
    function sitPlus(o) { var r = {}; for (var k in SIT) r[k] = SIT[k]; for (k in o) r[k] = o[k]; return P(r); }
    var POSES = {
        stand: function (t) { return P({ elL: 0.15, elR: 0.15, alL: 0.06, alR: 0.06, hp: Math.sin(t * 0.4) * 0.03 }); },
        type: function (t) { return sitPlus({ arL: 0.75, arR: 0.75, elL: 0.75, elR: 0.75, alL: -0.12, alR: -0.12, lean: 0.12, hp: -0.05 + Math.sin(t * 0.7) * 0.03, y: -0.12 + Math.abs(Math.sin(t * 9)) * 0.004, _jit: 1 }); },
        read: function (t) { return sitPlus({ y: -0.1, arL: 0.6, arR: 0.6, elL: 1.25, elR: 1.25, alL: -0.18, alR: -0.18, hp: 0.32, lean: -0.08, prop: 'pBook' }); },
        point: function (t) { return P({ arR: 1.55 + Math.sin(t * 2.4) * 0.05, elR: 0.1, alR: 0.05, elL: 0.2, alL: 0.08, hp: -0.15, hy: -0.12 }); },
        reach: function (t) { return P({ arR: 2.5, elR: 0.25, alR: -0.05, elL: 0.2, hp: -0.3, prop: t > 0.9 ? 'pCart' : null, lean: -0.05 }); },
        tinker: function (t) { return P({ arL: 0.9, elL: 0.6, arR: 1.0 + Math.max(0, Math.sin(t * 8)) * 0.55, elR: 0.6, lean: 0.18, hp: 0.35, alL: -0.1, alR: -0.1 }); },
        drawer: function (t) { return P({ arL: 1.0, arR: 1.1, elL: 0.3, elR: 0.3, lean: 0.25, hp: 0.3, thL: 0.25, thR: 0.25, knL: 0.4, knR: 0.4, y: -0.04 }); },
        phone: function (t) { return P({ arR: 0.5, elR: 2.35, alR: 0.35, elL: 0.3, arL: 0.2, hp: 0.08, hy: 0.15 + Math.sin(t * 1.3) * 0.08, prop: 'pPhone', _talk: 1 }); },
        brew: function (t) { var s = (Math.sin(t * 1.5) + 1) / 2; return P({ arR: 0.5 + s * 0.4, elR: 1.6 + s * 0.5, alR: 0.1, arL: 0.1, elL: 0.2, hp: -0.15 * s, prop: 'pMug' }); },
        switch: function (t) { return P({ arR: 1.35, elR: 0.2, hp: 0.1 }); },
        arcade: function (t) { return P({ arL: 0.85, arR: 0.85, elL: 0.55 + Math.sin(t * 13) * 0.12, elR: 0.55 + Math.cos(t * 11) * 0.12, lean: 0.1, y: Math.abs(Math.sin(t * 4)) * 0.03 }); },
        pet: function (t) { return P({ y: -0.32, thL: 1.15, thR: 1.15, knL: 2.25, knR: 2.25, lean: 0.4, arR: 1.1 + Math.sin(t * 5) * 0.12, elR: 0.25, arL: 0.2, elL: 0.3, hp: 0.4 }); },
        wave: function (t) { return P({ alR: 2.6, elR: 0.35 + Math.sin(t * 11) * 0.45, elL: 0.2, alL: 0.08, hp: -0.08, hy: 0.1 }); },
        look: function (t) { return P({ hp: -0.35, elL: 0.2, elR: 0.2, alL: 0.08, alR: 0.08 }); },
        water: function (t) { return P({ arR: 1.0, elR: 0.3, alR: -0.05, lean: 0.12, hp: 0.25, prop: 'pCan' }); },
        stretch: function (t) { return P({ alL: 2.9, alR: 2.9, elL: 0.3, elR: 0.3, hp: -0.25, lean: -0.08 }); },
        dance: function (t) { var b = Math.sin(t * 9); return P({ y: Math.abs(b) * 0.12, alL: 1.6 + b * 1.0, alR: 1.6 - b * 1.0, elL: 0.5, elR: 0.5, hy: b * 0.25, lean: b * 0.05 }); }
    };

    /* =====================================================================
       CHARACTER STATE
       ===================================================================== */
    var ch = {
        x: 4.7, z: -4.2, yaw: Math.PI, y: 0,
        path: [], speed: 2.6, mult: 1, run: false, phase: 0, moving: 0,
        pose: 'stand', poseT: 0, cur: P({}), blend: 1, onArrive: null,
        settle: null, idleT: 0, blinkT: 2, blink: 0, keyVel: [0, 0], stepCb: null, lastStepSide: 0,
        seat: null, home: null
    };
    var dog = {
        x: 0.9, z: 1.0, yaw: 2.2, path: [], state: 'sleep', t: 0, next: 35, phase: 0, moving: 0, wag: 0, sit: 0.0, look: 0
    };

    function setPose(name, settle) {
        if (ch.pose !== name) { ch.pose = name; ch.poseT = 0; ch.blend = 0; }
        if (settle) ch.settle = settle;
    }

    function goTo(x, z, opts) {
        opts = opts || {};
        ch.onArrive = opts.onArrive || null;
        ch.run = !!opts.run;
        ch.targetYaw = opts.face;
        // stand up first if seated (start from the approach point we came from)
        var sx = ch.x, sz = ch.z;
        if (ch.seat) {
            var h = ch.home;
            ch.settle = { fx: ch.x, fz: ch.z, tx: h[0], tz: h[1], t: 0, d: 0.3, yaw: null };
            sx = h[0]; sz = h[1];
            ch.seat = null;
        }
        setPose('stand');
        ch.path = findPath(sx, sz, x, z);
        ch.dest = [x, z];
        return ch.path;
    }
    function teleport(x, z, yaw) {
        ch.x = x; ch.z = z; ch.path = []; ch.settle = null;
        if (yaw != null) ch.yaw = yaw;
        ch.seat = null;
    }
    // walk into a pose position (sit down, step to the cabinet...)
    function settleInto(zone, instant) {
        var seat = zone.seat;
        ch.home = zone.at.slice();
        if (seat) {
            ch.seat = seat;
            if (instant) { ch.x = seat[0]; ch.z = seat[1]; ch.yaw = zone.face; }
            else ch.settle = { fx: ch.x, fz: ch.z, tx: seat[0], tz: seat[1], t: 0, d: 0.45, yaw: zone.face };
        } else {
            if (instant) { ch.x = zone.at[0]; ch.z = zone.at[1]; }
            ch.settle = { fx: ch.x, fz: ch.z, tx: ch.x, tz: ch.z, t: instant ? 1 : 0, d: 0.25, yaw: zone.face };
            if (instant) ch.yaw = zone.face;
        }
        setPose(zone.pose);
        if (instant) { ch.cur = POSES[zone.pose](0); ch.blend = 1; }
    }

    /* =====================================================================
       UPDATE
       ===================================================================== */
    var tmp = new Float32Array(16);
    function moveAlong(o, dt, speed) {
        if (!o.path.length) return 0;
        var p = o.path[0];
        var dx = p[0] - o.x, dz = p[1] - o.z, d = Math.hypot(dx, dz);
        var step = speed * dt;
        if (d <= step) {
            o.x = p[0]; o.z = p[1];
            o.path.shift();
            return d;
        }
        o.x += dx / d * step; o.z += dz / d * step;
        var want = Math.atan2(dx, dz);
        o.yaw += U.angDiff(o.yaw, want) * Math.min(1, dt * 12);
        return step;
    }

    function updateChar(dt, t, reduced) {
        var moved = 0;
        var speed = ch.speed * ch.mult * (ch.run ? 2.1 : 1);
        if (ch.settle) {
            var s = ch.settle;
            s.t = Math.min(1, s.t + dt / s.d);
            var e = U.easeInOut(s.t);
            ch.x = U.lerp(s.fx, s.tx, e); ch.z = U.lerp(s.fz, s.tz, e);
            if (s.yaw != null) ch.yaw += U.angDiff(ch.yaw, s.yaw) * Math.min(1, dt * 10);
            if (s.t >= 1) { if (s.yaw != null) ch.yaw = s.yaw; ch.settle = null; }
        } else if (ch.path.length) {
            moved = moveAlong(ch, dt, speed);
            if (!ch.path.length) {
                var cb = ch.onArrive; ch.onArrive = null;
                if (ch.targetYaw != null) ch.settle = { fx: ch.x, fz: ch.z, tx: ch.x, tz: ch.z, t: 0, d: 0.2, yaw: ch.targetYaw };
                if (cb) cb();
            }
        } else if (ch.keyVel[0] || ch.keyVel[1]) {
            var kx = ch.keyVel[0], kz = ch.keyVel[1], kl = Math.hypot(kx, kz);
            var st = speed * dt;
            var nx = ch.x + kx / kl * st, nz = ch.z + kz / kl * st;
            if (freeAt(nx, nz)) { ch.x = nx; ch.z = nz; moved = st; }
            else if (freeAt(nx, ch.z)) { ch.x = nx; moved = st * 0.7; }
            else if (freeAt(ch.x, nz)) { ch.z = nz; moved = st * 0.7; }
            ch.yaw += U.angDiff(ch.yaw, Math.atan2(kx, kz)) * Math.min(1, dt * 14);
            if (ch.pose !== 'stand') setPose('stand');
            if (ch.seat) ch.seat = null;
        }
        ch.moving = U.damp(ch.moving, moved > 0 ? 1 : 0, 12, dt);
        var prevPh = ch.phase;
        ch.phase += moved / (ch.run ? 1.15 : 0.82) * Math.PI;
        if (moved && Math.floor(ch.phase / Math.PI) !== Math.floor(prevPh / Math.PI) && ch.stepCb) ch.stepCb();

        // idle behaviour
        if (moved || ch.pose !== 'stand' || ch.settle) ch.idleT = 0;
        else {
            ch.idleT += dt;
            if (ch.idleT > 14 && !reduced) { setPose('stretch'); ch.idleEnd = t + 2.2; ch.idleT = -20; }
        }
        if (ch.pose === 'stretch' && t > (ch.idleEnd || 0)) setPose('stand');

        // blink
        ch.blinkT -= dt;
        if (ch.blinkT < 0) { ch.blink = 0.14; ch.blinkT = 2.5 + Math.random() * 3; }
        ch.blink = Math.max(0, ch.blink - dt);

        // pose blend
        ch.poseT += dt;
        ch.blend = Math.min(1, ch.blend + dt * 4.5);
        var target = POSES[ch.pose] ? POSES[ch.pose](reduced ? 0 : ch.poseT) : POSES.stand(t);
        var k = reduced ? 1 : 1 - Math.exp(-dt * 10);
        J.forEach(function (j) { ch.cur[j] = U.lerp(ch.cur[j], target[j], ch.blend >= 1 ? k : k * 0.8); });
        ch.prop = target.prop || null;
        ch.jit = target._jit ? t : 0;
        ch.talk = target._talk ? 1 : 0;
        poseChar(t);
    }

    function poseChar(t) {
        var c = ch.cur, mv = ch.moving, ph = ch.phase;
        var sw = Math.sin(ph) * 0.62 * mv;
        var bob = Math.abs(Math.cos(ph)) * 0.05 * mv;
        var thL = c.thL + sw, thR = c.thR - sw;
        var knL = c.knL + Math.max(0, -Math.sin(ph + 0.4)) * 0.9 * mv;
        var knR = c.knR + Math.max(0, Math.sin(ph + 0.4)) * 0.9 * mv;
        var arL = c.arL - sw * 0.85, arR = c.arR + sw * 0.85;
        var elL = c.elL + 0.3 * mv, elR = c.elR + 0.3 * mv;
        var lean = c.lean + 0.1 * mv * (ch.run ? 1.8 : 1);
        if (ch.jit) { elL += Math.sin(t * 23) * 0.05; elR += Math.sin(t * 19 + 1) * 0.05; }
        var breathe = 1 + Math.sin(t * 2.1) * 0.012;

        var root = M.ident(parts.pelvis.m);
        M.translate(root, ch.x, c.y + bob, ch.z);
        M.rotY(root, ch.yaw);
        M.scale(root, S, S, S);
        M.translate(root, 0, 0.58, 0);
        M.rotZ(root, Math.sin(ph) * 0.04 * mv);
        var pelvis = parts.pelvis.m; // already the pelvis
        var torso = M.copy(parts.torso.m, pelvis);
        M.translate(torso, 0, 0.06, 0); M.rotX(torso, lean); M.scale(torso, 1, breathe, 1);
        var head = M.copy(parts.head.m, torso);
        M.translate(head, 0, 0.53, 0);
        M.rotY(head, c.hy + Math.sin(t * 0.37) * 0.05 * (1 - mv));
        M.rotX(head, c.hp - lean * 0.5 + (ch.talk ? Math.sin(t * 6) * 0.04 : 0));
        var eyes = M.copy(parts.eyes.m, head);
        M.translate(eyes, 0, 0.24, 0.242);
        M.scale(eyes, 1, ch.blink > 0 ? 0.15 : 1, 1);

        function arm(side, ar, al, el) {
            var sx = side === 'L' ? 1 : -1;
            var a = M.copy(parts['arm' + side].m, torso);
            M.translate(a, 0.32 * sx, 0.45, 0);
            M.rotZ(a, al * sx);
            M.rotX(a, -ar);
            var f = M.copy(parts['fore' + side].m, a);
            M.translate(f, 0, -0.27, 0);
            M.rotX(f, -el);
            return f;
        }
        arm('L', arL, c.alL, elL);
        var fr = arm('R', arR, c.alR, elR);
        function leg(side, th, kn) {
            var sx = side === 'L' ? 1 : -1;
            var a = M.copy(parts['thigh' + side].m, pelvis);
            M.translate(a, 0.11 * sx, 0, 0);
            M.rotX(a, -th);
            var s = M.copy(parts['shin' + side].m, a);
            M.translate(s, 0, -0.27, 0);
            M.rotX(s, kn);
        }
        leg('L', thL, knL);
        leg('R', thR, knR);
        ['pBook', 'pMug', 'pPhone', 'pCart', 'pCan'].forEach(function (k) {
            var p = parts[k];
            p.visible = ch.prop === k;
            if (!p.visible) return;
            M.copy(p.m, fr);
            M.translate(p.m, 0, -0.33, 0.04);
            if (k === 'pBook') { M.translate(p.m, 0.16, 0.02, 0.02); M.rotX(p.m, -0.5); }
            if (k === 'pMug') M.rotX(p.m, Math.PI / 2 * 0.0);
            if (k === 'pPhone') { M.rotX(p.m, 0.3); }
        });
    }

    /* ---------------- dog ---------------- */
    var DOG_SPOTS = [[0.9, 1.0], [-1.2, -2.8], [-3.4, -3.6], [3.7, -0.9], [-0.8, 2.6], [1.4, -2.3], [-2.6, 2.9]];
    function updateDog(dt, t, reduced, charPos) {
        dog.t += dt;
        var moved = 0;
        if (dog.state === 'sleep') {
            if (dog.t > dog.next && !reduced) {
                dog.state = 'walk'; dog.t = 0;
                var sp = DOG_SPOTS[1 + ((Math.random() * (DOG_SPOTS.length - 1)) | 0)];
                dog.path = findPath(dog.x, dog.z, sp[0], sp[1]);
                dog.home = false;
            }
        } else if (dog.state === 'walk') {
            moved = moveAlong(dog, dt, 1.4);
            if (!dog.path.length) {
                dog.t = 0;
                if (dog.home) { dog.state = 'sleep'; dog.next = 40 + Math.random() * 30; dog.yaw = 2.2; }
                else { dog.state = 'sit'; dog.next = 7 + Math.random() * 6; }
            }
        } else if (dog.state === 'sit' || dog.state === 'petted') {
            if (dog.state === 'petted') {
                var dx = charPos[0] - dog.x, dz = charPos[1] - dog.z;
                dog.yaw += U.angDiff(dog.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 6);
            }
            if (dog.t > dog.next) {
                dog.state = 'walk'; dog.t = 0; dog.home = true;
                dog.path = findPath(dog.x, dog.z, DOG_SPOTS[0][0], DOG_SPOTS[0][1]);
            }
        }
        dog.moving = U.damp(dog.moving, moved ? 1 : 0, 10, dt);
        dog.phase += moved / 0.3 * Math.PI;
        dog.sit = U.damp(dog.sit, dog.state === 'sleep' ? 2 : (dog.state === 'walk' ? 0 : 1), 5, dt);
        dog.wag = Math.max(0, dog.wag - dt);
        poseDog(t, reduced);
    }
    function poseDog(t, reduced) {
        var sleep = U.clamp(dog.sit - 1, 0, 1), sit = U.clamp(dog.sit, 0, 1) - sleep;
        var mv = dog.moving, ph = dog.phase;
        var breathe = 1 + Math.sin(t * (sleep ? 1.4 : 2.4)) * 0.025;
        var root = M.ident(cparts.cBody.m);
        M.translate(root, dog.x, 0.31 - sleep * 0.15 + Math.abs(Math.sin(ph)) * 0.015 * mv, dog.z);
        M.rotY(root, dog.yaw);
        M.rotX(root, -sit * 0.45);
        M.translate(root, 0, sit * 0.05, -sit * 0.03);
        M.scale(root, 1 + sleep * 0.1, breathe * (1 - sleep * 0.15), 1 - sleep * 0.2);
        var head = M.copy(cparts.cHead.m, root);
        M.translate(head, 0, 0.17 - sleep * 0.17, 0.3 - sleep * 0.05);
        M.scale(head, 1 / (1 + sleep * 0.1), 1 / (breathe * (1 - sleep * 0.15)), 1 / (1 - sleep * 0.2));
        M.rotX(head, sit * 0.45 + sleep * 0.3);
        M.rotY(head, sleep * 0.8 + Math.sin(t * 0.6) * 0.15 * (1 - sleep));
        var eyes = M.copy(cparts.cEyes.m, head);
        M.translate(eyes, 0, 0.06, 0.12);
        M.scale(eyes, 1, sleep > 0.5 || dog.wag > 0 ? 0.12 : 1, 1);
        for (var i = 0; i < 4; i++) {
            var front = i < 2, sx = i % 2 ? 1 : -1;
            var l = M.copy(cparts['cLeg' + i].m, root);
            M.translate(l, 0.09 * sx, -0.08, front ? 0.2 : -0.21);
            var sw = Math.sin(ph + (front ? 0 : Math.PI) + (sx > 0 ? Math.PI : 0)) * 0.6 * mv;
            M.rotX(l, sw + (front ? sit * 0.45 : sit * -0.9 - sleep * 1.4));
            M.scale(l, 1, 1 - sleep * 0.7, 1);
        }
        var tail = root;
        for (var j = 0; j < 4; j++) {
            var tm = M.copy(cparts['cTail' + j].m, tail);
            M.translate(tm, 0, j === 0 ? 0.09 : 0, j === 0 ? -0.29 : -0.07);
            var sway = reduced ? 0 : Math.sin(t * (dog.wag > 0 ? 22 : 3) - j * 0.5) * (dog.wag > 0 ? 0.55 : 0.12);
            M.rotY(tm, sway * (1 - sleep * 0.7) + sleep * 0.55);
            M.rotX(tm, j === 0 ? 0.9 * (1 - sleep) + sit * 0.2 : 0.18 * (1 - sleep));
            tail = tm;
        }
    }

    ND.Actors = {
        build: function (dyn) {
            buildGrid();
            buildChar(dyn);
            buildDog(dyn);
            return { parts: parts, cparts: cparts };
        },
        ch: ch,
        dog: dog,
        goTo: goTo,
        teleport: teleport,
        settleInto: settleInto,
        setPose: setPose,
        findPath: findPath,
        freeAt: freeAt,
        petDog: function () {
            dog.state = 'petted'; dog.t = 0; dog.next = 4.5; dog.wag = 3.2; dog.path = [];
        },
        dogWake: function () { if (dog.state === 'sleep') { dog.state = 'sit'; dog.t = 0; dog.next = 6; } },
        update: function (dt, t, reduced) {
            updateChar(dt, t, reduced);
            updateDog(dt, t, reduced, [ch.x, ch.z]);
        },
        allParts: function () { var a = []; for (var k in parts) a.push(parts[k]); for (k in cparts) a.push(cparts[k]); return a; }
    };
})();
