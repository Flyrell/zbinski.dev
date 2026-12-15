/* night-shift-diorama :: world.js
   The apartment. Every object is built from low-poly primitives into three
   buffers: "struct" (floor + walls, receives shadows only), "props" (casts
   shadows) and "dyn" (parts that move: chair, door, drawer, clock hands...).
   Units: 1 = roughly 60 cm. Floor at y = 0, back wall at z = -5, left wall at x = -6.
   mat ids: 0 plain, 1 floor planks, 2 wall, 3 emissive atlas, 4 lit atlas,
   5 blinking LED, 6 foliage/fabric sway, 7 rug, 8 twinkle bulb, 10 fabric, 11 wood */
(function () {
    'use strict';
    var ND = (window.ND = window.ND || {});
    var U = ND.U, A = ND.Atlas, Geo = ND.Geo;

    var WALL_H = 4.6;
    var BACK_WIN = { x0: -3.2, x1: -0.4, y0: 1.9, y1: 4.1 };
    var LEFT_WIN = { z0: -3.9, z1: -1.5, y0: 1.9, y1: 4.1 };
    var DOOR = { x0: 4.1, x1: 5.3, h: 2.7 };

    // zone ids used by the shader highlight and by picking
    var Z = { career: 1, freelance: 2, opensource: 3, upcoming: 4, blog: 5, cv: 6, contact: 7, dog: 8, coffee: 9, lights: 10, arcade: 11, window: 12, plant: 13, ai: 14 };

    var ZONES = [
        { id: 'career', n: Z.career, label: 'Career', flavour: 'The desk', anchor: [-1.95, 2.75, -4.5], at: [-1.95, -2.55], face: Math.PI, pose: 'type', seat: [-1.95, -3.3], box: [-3.5, 0, -5, -0.2, 2.3, -3.0] },
        { id: 'ai', n: Z.ai, label: 'AI', flavour: 'The robot corner', anchor: [-2.0, 1.75, 3.9], at: [-0.85, 3.85], face: -Math.PI / 2, pose: 'point', box: [-3.5, 0, 3.3, -1.5, 1.7, 4.8] },
        { id: 'freelance', n: Z.freelance, label: 'Freelance projects', flavour: 'Pinboard & drafting table', anchor: [-5.85, 3.65, 0.5], at: [-3.75, 0.45], face: -Math.PI / 2, pose: 'point', box: [-6, 0, -0.9, -4.2, 3.4, 1.9] },
        { id: 'opensource', n: Z.opensource, label: 'Open source', flavour: 'Server rack & cartridge shelf', anchor: [2.15, 2.85, -4.7], at: [2.15, -3.65], face: Math.PI, pose: 'reach', box: [0.7, 0, -5, 3.6, 2.8, -4.1] },
        { id: 'upcoming', n: Z.upcoming, label: 'Upcoming', flavour: 'The workbench', anchor: [3.4, 2.05, 2.2], at: [3.5, 1.05], face: 0, pose: 'tinker', box: [2.3, 0, 1.7, 4.7, 1.8, 2.7] },
        { id: 'blog', n: Z.blog, label: 'Blog', flavour: 'Reading nook', anchor: [-4.85, 2.35, -3.2], at: [-3.85, -2.2], face: 0.8, pose: 'read', seat: [-4.8, -3.05], box: [-6, 0, -5, -4, 3.4, -2.4] },
        { id: 'cv', n: Z.cv, label: 'CV', flavour: 'Filing cabinet & printer', anchor: [-5.65, 2.15, 3.4], at: [-4.6, 3.4], face: -Math.PI / 2, pose: 'drawer', box: [-6, 0, 2.95, -5.25, 1.75, 3.8] },
        { id: 'contact', n: Z.contact, label: 'Contact', flavour: 'Front door, phone & mailbox', anchor: [4.7, 3.2, -4.9], at: [4.45, -3.95], face: Math.PI, pose: 'phone', box: [3.55, 0, -5.1, 6, 2.9, -4.3] }
    ];
    var EXTRAS = [
        { id: 'coffee', n: Z.coffee, label: 'Coffee machine', at: [4.05, -1.6], face: Math.PI / 2, pose: 'brew', anchor: [5.3, 1.95, -1.6], box: [4.6, 0, -2.6, 6, 1.7, -0.6] },
        { id: 'lights', n: Z.lights, label: 'Light switch', at: [3.75, -4.15], face: Math.PI, pose: 'switch', anchor: [3.78, 1.6, -4.95], box: [3.6, 0.9, -5.05, 3.95, 1.45, -4.8] },
        { id: 'arcade', n: Z.arcade, label: '???', at: [4.45, 0.5], face: Math.PI / 2, pose: 'arcade', anchor: [5.35, 2.55, 0.5], box: [4.95, 0, 0.1, 5.8, 2.2, 0.9] },
        { id: 'window', n: Z.window, label: 'Window', at: [-1.95, -2.55], face: Math.PI, pose: 'look', anchor: [-1.8, 4.3, -5], box: [-3.3, 1.8, -5.3, -0.3, 4.2, -4.85] },
        { id: 'plant', n: Z.plant, label: 'Monstera', at: [0.25, -3.55], face: Math.PI, pose: 'water', anchor: [0.25, 2.5, -4.4], box: [-0.15, 0, -4.85, 0.65, 2.4, -4.05] }
    ];

    // footprints that block walking (x0,z0,x1,z1)
    var OBST = [
        [-3.5, -5, -0.2, -3.85],     // desk
        [-0.1, -4.8, 0.6, -4.1],     // monstera
        [0.75, -5, 1.65, -4.2],      // rack
        [-6, -5, -4.0, -4.5],        // bookshelf
        [-5.35, -3.6, -4.35, -2.55], // armchair
        [-5.75, -4.45, -5.3, -3.95], // floor lamp
        [-5.8, -2.4, -5.2, -1.8],    // side table
        [-5.5, -0.35, -4.3, 1.25],   // drafting table
        [-6, 2.95, -5.25, 3.8],      // filing cabinet
        [-5.8, 4.2, -5.2, 4.8],      // snake plant
        [2.3, 1.7, 4.7, 2.7],        // workbench
        [4.6, -2.6, 6, -0.6],        // kitchen counter
        [4.95, 0.1, 6, 0.9],         // arcade
        [5.2, 1.1, 5.9, 1.8],        // fig
        [4.35, 3.55, 5.45, 4.65],    // beanbag
        [5.55, -4.85, 5.95, -4.35],  // coat rack
        [-4.4, 1.45, -3.95, 1.9],    // stool
        [-2.5, 3.4, -1.5, 4.4],      // robot on its charging pad
        [-3.45, 4.2, -2.55, 4.75]    // prototype board
    ];

    var seedN = 0;
    function nextSeed(g, s) { seedN++; g.set({ seed: s != null ? s : 0.12 + ((seedN * 0.137) % 1) * 0.95 }); }

    function zoneOf(g, n) { g.set({ zone: n }); }

    /* ---------------- structure: floor & walls ---------------- */
    function buildStruct(g) {
        g.set({ seed: 0, zone: 0, emi: 0, mat: 0 });
        // diorama base slab
        g.set({ col: '#221b22' }).bx(-6.35, -0.75, -5.35, 6.0, -0.06, 5.0, { skip: 'top' });
        g.set({ col: '#6b4a34' }).bx(-6.35, -0.06, -5.35, 6.0, 0, 5.0, { skip: 'top,bottom' });
        g.set({ col: '#140f16' }).bx(-6.6, -0.95, -5.6, 6.25, -0.75, 5.25);
        // floor planks
        g.set({ col: '#7d5236', mat: 1 }).quad([-6, 0, 5], [6, 0, 5], [6, 0, -5], [-6, 0, -5], [0, 1, 0]);

        // walls (mat 2). Back wall split around the window and the door
        var bw = { col: '#3d4658', mat: 2 };
        var cut = { top: { col: '#d8cdb8', mat: 0 }, back: { col: '#1a1820', mat: 0 } };
        g.set(bw);
        g.bx(-6.35, 0, -5.35, BACK_WIN.x0, WALL_H, -5, { f: cut });
        g.bx(BACK_WIN.x0, 0, -5.35, BACK_WIN.x1, BACK_WIN.y0, -5, { f: cut, skip: 'left,right' });
        g.bx(BACK_WIN.x0, BACK_WIN.y1, -5.35, BACK_WIN.x1, WALL_H, -5, { f: cut, skip: 'left,right' });
        g.bx(BACK_WIN.x1, 0, -5.35, DOOR.x0, WALL_H, -5, { f: cut });
        g.bx(DOOR.x0, DOOR.h, -5.35, DOOR.x1, WALL_H, -5, { f: cut, skip: 'left,right' });
        g.bx(DOOR.x1, 0, -5.35, 6.0, WALL_H, -5, { f: cut });
        // window reveal faces (inside of the hole)
        g.set({ col: '#cfc3ad', mat: 0 });
        var RE = 0.006; // reveal faces sit a hair inside the opening: sharing a plane with the wall boxes made them flicker
        g.quad([BACK_WIN.x0, BACK_WIN.y0 + RE, -5], [BACK_WIN.x1, BACK_WIN.y0 + RE, -5], [BACK_WIN.x1, BACK_WIN.y0 + RE, -5.35], [BACK_WIN.x0, BACK_WIN.y0 + RE, -5.35], [0, 1, 0]);
        g.quad([BACK_WIN.x0, BACK_WIN.y1 - RE, -5.35], [BACK_WIN.x1, BACK_WIN.y1 - RE, -5.35], [BACK_WIN.x1, BACK_WIN.y1 - RE, -5], [BACK_WIN.x0, BACK_WIN.y1 - RE, -5], [0, -1, 0]);
        g.quad([BACK_WIN.x0 + RE, BACK_WIN.y0, -5.35], [BACK_WIN.x0 + RE, BACK_WIN.y0, -5], [BACK_WIN.x0 + RE, BACK_WIN.y1, -5], [BACK_WIN.x0 + RE, BACK_WIN.y1, -5.35], [1, 0, 0]);
        g.quad([BACK_WIN.x1 - RE, BACK_WIN.y0, -5], [BACK_WIN.x1 - RE, BACK_WIN.y0, -5.35], [BACK_WIN.x1 - RE, BACK_WIN.y1, -5.35], [BACK_WIN.x1 - RE, BACK_WIN.y1, -5], [-1, 0, 0]);
        // door reveal + hallway behind (warm light, seen when the door opens)
        g.quad([DOOR.x0 + RE, 0, -5.35], [DOOR.x0 + RE, 0, -5], [DOOR.x0 + RE, DOOR.h, -5], [DOOR.x0 + RE, DOOR.h, -5.35], [1, 0, 0]);
        g.quad([DOOR.x1 - RE, 0, -5], [DOOR.x1 - RE, 0, -5.35], [DOOR.x1 - RE, DOOR.h, -5.35], [DOOR.x1 - RE, DOOR.h, -5], [-1, 0, 0]);
        g.set({ col: '#ffc983', emi: 1.15 });
        g.quad([DOOR.x0 - 0.2, 0, -6.2], [DOOR.x1 + 0.2, 0, -6.2], [DOOR.x1 + 0.2, DOOR.h + 0.2, -6.2], [DOOR.x0 - 0.2, DOOR.h + 0.2, -6.2], [0, 0, 1]);
        g.set({ col: '#7a5a3c', emi: 0.25 });
        g.quad([DOOR.x0, 0.001, -5.0], [DOOR.x1, 0.001, -5.0], [DOOR.x1, 0.001, -6.2], [DOOR.x0, 0.001, -6.2], [0, 1, 0]);
        g.set({ emi: 0 });

        // left wall with window hole
        g.set({ col: '#373f51', mat: 2 });
        var cutL = { top: { col: '#d8cdb8', mat: 0 }, left: { col: '#1a1820', mat: 0 } };
        g.bx(-6.35, 0, -5.35, -6, WALL_H, LEFT_WIN.z0, { f: cutL });
        g.bx(-6.35, 0, LEFT_WIN.z0, -6, LEFT_WIN.y0, LEFT_WIN.z1, { f: cutL, skip: 'front,back' });
        g.bx(-6.35, LEFT_WIN.y1, LEFT_WIN.z0, -6, WALL_H, LEFT_WIN.z1, { f: cutL, skip: 'front,back' });
        g.bx(-6.35, 0, LEFT_WIN.z1, -6, WALL_H, 5.0, { f: cutL });
        g.set({ col: '#cfc3ad', mat: 0 });
        g.quad([-6.35, LEFT_WIN.y0 + RE, LEFT_WIN.z0], [-6.35, LEFT_WIN.y0 + RE, LEFT_WIN.z1], [-6, LEFT_WIN.y0 + RE, LEFT_WIN.z1], [-6, LEFT_WIN.y0 + RE, LEFT_WIN.z0], [0, 1, 0]);
        g.quad([-6, LEFT_WIN.y1 - RE, LEFT_WIN.z0], [-6, LEFT_WIN.y1 - RE, LEFT_WIN.z1], [-6.35, LEFT_WIN.y1 - RE, LEFT_WIN.z1], [-6.35, LEFT_WIN.y1 - RE, LEFT_WIN.z0], [0, -1, 0]);
        g.quad([-6, LEFT_WIN.y0, LEFT_WIN.z0 + RE], [-6.35, LEFT_WIN.y0, LEFT_WIN.z0 + RE], [-6.35, LEFT_WIN.y1, LEFT_WIN.z0 + RE], [-6, LEFT_WIN.y1, LEFT_WIN.z0 + RE], [0, 0, 1]);
        g.quad([-6.35, LEFT_WIN.y0, LEFT_WIN.z1 - RE], [-6, LEFT_WIN.y0, LEFT_WIN.z1 - RE], [-6, LEFT_WIN.y1, LEFT_WIN.z1 - RE], [-6.35, LEFT_WIN.y1, LEFT_WIN.z1 - RE], [0, 0, -1]);

        // skirting boards and chair rail
        g.set({ col: '#e2d8c4', mat: 0 });
        g.bx(-6, 0, -5, DOOR.x0 - 0.12, 0.2, -4.95, { skip: 'back,bottom' });
        g.bx(DOOR.x1 + 0.12, 0, -5, 6, 0.2, -4.95, { skip: 'back,bottom' });
        g.bx(-6, 0, -5, -5.95, 0.2, 5, { skip: 'left,bottom' });
        g.set({ col: '#b9ad97' });
        g.bx(-6, 1.12, -5, BACK_WIN.x0, 1.19, -4.96, { skip: 'back' });
        g.bx(BACK_WIN.x0, 1.12, -5, BACK_WIN.x1, 1.19, -4.96, { skip: 'back' });
        g.bx(BACK_WIN.x1, 1.12, -5, DOOR.x0 - 0.12, 1.19, -4.96, { skip: 'back' });
        g.bx(DOOR.x1 + 0.12, 1.12, -5, 6, 1.19, -4.96, { skip: 'back' });
        g.bx(-6, 1.12, -5, -5.96, 1.19, 5, { skip: 'left' });
    }

    /* ---------------- helpers for props ---------------- */
    function windowFrame(g, back) {
        // Bars never share a plane with the reveal, the sill or each other (the renderer does not cull, so coplanar faces flicker):
        // the frame sits IN inside the opening, uprights run between the rails, mullions are shallower than the frame.
        var fc = '#e9e0cf', IN = 0.012, T = 0.08;
        g.set({ col: fc, mat: 0 });
        if (back) {
            var w = BACK_WIN, z = -5.18, x0 = w.x0 + IN, x1 = w.x1 - IN, y0 = w.y0 + IN, y1 = w.y1 - IN, xm = (w.x0 + w.x1) / 2;
            g.bx(x0, y0, z - 0.04, x1, y0 + T, z + 0.05);                 // bottom rail
            g.bx(x0, y1 - T, z - 0.04, x1, y1, z + 0.05);                 // top rail
            g.bx(x0, y0 + T, z - 0.04, x0 + T, y1 - T, z + 0.05);         // left upright
            g.bx(x1 - T, y0 + T, z - 0.04, x1, y1 - T, z + 0.05);         // right upright
            g.bx(xm - 0.035, y0 + T, z - 0.03, xm + 0.035, y1 - T, z + 0.04);          // centre mullion
            g.bx(x0 + T, 3.2, z - 0.022, xm - 0.035, 3.26, z + 0.032);                 // transom, left of the mullion
            g.bx(xm + 0.035, 3.2, z - 0.022, x1 - T, 3.26, z + 0.032);                 // transom, right
            // sill: its top is above the reveal floor and below the bottom rail
            g.set({ col: '#efe6d4' }).bx(w.x0 - 0.15, w.y0 - 0.08, -5.12, w.x1 + 0.15, w.y0 + 0.009, -4.82);
        } else {
            var l = LEFT_WIN, x = -6.18, z0 = l.z0 + IN, z1 = l.z1 - IN, ly0 = l.y0 + IN, ly1 = l.y1 - IN, zm = (l.z0 + l.z1) / 2;
            g.bx(x - 0.04, ly0, z0, x + 0.05, ly0 + T, z1);
            g.bx(x - 0.04, ly1 - T, z0, x + 0.05, ly1, z1);
            g.bx(x - 0.04, ly0 + T, z0, x + 0.05, ly1 - T, z0 + T);
            g.bx(x - 0.04, ly0 + T, z1 - T, x + 0.05, ly1 - T, z1);
            g.bx(x - 0.03, ly0 + T, zm - 0.035, x + 0.04, ly1 - T, zm + 0.035);
            g.bx(x - 0.022, 3.2, z0 + T, x + 0.032, 3.26, zm - 0.035);
            g.bx(x - 0.022, 3.2, zm + 0.035, x + 0.032, 3.26, z1 - T);
            g.set({ col: '#efe6d4' }).bx(-6.12, l.y0 - 0.08, l.z0 - 0.15, -5.82, l.y0 + 0.009, l.z1 + 0.15);
        }
    }

    // a curtain: a column of thin slats with a wave, swaying (mat 6, sway weight in uv.y)
    function curtain(g, x0, x1, y0, y1, z, col, axis) {
        var n = 7;
        for (var i = 0; i < n; i++) {
            var a = x0 + (x1 - x0) * i / n, b = x0 + (x1 - x0) * (i + 1) / n;
            var off = Math.sin(i * 1.9) * 0.05;
            for (var j = 0; j < 4; j++) {
                var ya = y0 + (y1 - y0) * j / 4, yb = y0 + (y1 - y0) * (j + 1) / 4;
                var wa = 1 - (ya - y0) / (y1 - y0), wb = 1 - (yb - y0) / (y1 - y0);
                g.set({ col: col, mat: 6, uv: [0, (wa + wb) * 0.5 * 0.6] });
                if (axis === 'x') g.bx(a, ya, z + off, b, yb, z + off + 0.06);
                else g.bx(z + off, ya, a, z + off + 0.06, yb, b);
            }
        }
        g.set({ mat: 0, uv: [0, 0] });
    }
    function plantLeaves(g, x, y, z, n, len, wid, col, seed, spread) {
        var r = U.rnd(seed);
        for (var i = 0; i < n; i++) {
            var yaw = i / n * Math.PI * 2 + r() * 0.6;
            var tilt = (spread || 0.6) + r() * 0.5;
            var L = len * (0.7 + r() * 0.5);
            var shade = 0.75 + r() * 0.35;
            var c = U.lin(col);
            g.push().t(x, y, z).ry(yaw).rx(tilt);
            g.set({ col: [c[0] * shade, c[1] * shade, c[2] * shade], mat: 6, uv: [0, 0.5 + r() * 0.5] });
            // stem
            g.bx(-0.012, 0, -0.012, 0.012, L * 0.45, 0.012);
            g.t(0, L * 0.4, 0).rx(0.25);
            g.leaf(L * 0.7, wid * (0.8 + r() * 0.4));
            g.pop();
        }
        g.set({ mat: 0, uv: [0, 0] });
    }
    function pot(g, x, z, r, h, col) {
        g.set({ col: col || '#b5603a', mat: 0 }).cyl(x, 0, z, r * 0.8, h, 10, { r1: r, capCol: '#3a2a1e' });
        g.set({ col: '#d07a4f' }).cyl(x, h - 0.06, z, r + 0.02, 0.08, 10, { capCol: '#3a2a1e' });
    }
    function book(g, x0, y0, z0, w, h, d, col, lean) {
        g.push().t(x0 + w / 2, y0, z0 + d / 2).rz(lean || 0);
        g.set({ col: col, mat: 0 }).bx(-w / 2, 0, -d / 2, w / 2, h, d / 2, {
            f: { front: { col: col }, top: { col: '#efe4cc' } }
        });
        g.set({ col: '#f3e8cf' }).bx(-w / 2 + 0.005, h * 0.78, d / 2, w / 2 - 0.005, h * 0.8, d / 2 + 0.003, { skip: 'back' });
        g.pop();
    }
    function bookRow(g, x0, x1, y, z0, z1, seed, maxH) {
        var r = U.rnd(seed), x = x0;
        var pal = ['#7a2f2c', '#28406a', '#b48b3c', '#2f5d4a', '#5b3b6e', '#c9653b', '#d8cfb8', '#3a3a44', '#8a9a5b', '#a23e48', '#356c7a'];
        while (x < x1 - 0.06) {
            var w = 0.05 + r() * 0.07;
            if (x + w > x1) break;
            var h = maxH * (0.62 + r() * 0.36);
            var lean = 0;
            if (r() < 0.08 && x + w + 0.15 < x1) { lean = -0.25; x += 0.06; }
            book(g, x, y, z0 + r() * 0.04, w, h, (z1 - z0) - 0.06, pal[(r() * pal.length) | 0], lean);
            x += w + 0.004;
            if (r() < 0.06) x += 0.12; // gap
        }
    }

    /* ---------------- props ---------------- */
    function buildProps(g, dyn, nodes, fx) {
        var c = function (h) { return h; };

        /* ===== windows ===== */
        nextSeed(g, 0.05); zoneOf(g, Z.window);
        windowFrame(g, true);
        windowFrame(g, false);
        zoneOf(g, 0);
        // curtain rods + curtains
        g.set({ col: '#2b2622' }).bx(BACK_WIN.x0 - 0.55, 4.3, -4.92, BACK_WIN.x1 + 0.55, 4.36, -4.86);
        curtain(g, BACK_WIN.x0 - 0.5, BACK_WIN.x0 + 0.05, 1.55, 4.3, -4.9, '#b9853c', 'x');
        curtain(g, BACK_WIN.x1 - 0.05, BACK_WIN.x1 + 0.5, 1.55, 4.3, -4.9, '#b9853c', 'x');
        g.set({ col: '#2b2622' }).bx(-5.92, 4.3, LEFT_WIN.z0 - 0.5, -5.86, 4.36, LEFT_WIN.z1 + 0.5);
        curtain(g, LEFT_WIN.z0 - 0.5, LEFT_WIN.z0 + 0.05, 1.55, 4.3, -5.9, '#3f6f78', 'z');
        curtain(g, LEFT_WIN.z1 - 0.05, LEFT_WIN.z1 + 0.5, 1.55, 4.3, -5.9, '#3f6f78', 'z');

        /* ===== Career: desk ===== */
        nextSeed(g, 0.2); zoneOf(g, Z.career);
        var top = 1.0;
        g.set({ col: '#a7744a', mat: 11 }).bx(-3.5, top, -5, -0.2, top + 0.08, -3.85);
        g.set({ col: '#2b2a30', mat: 0 });
        [[-0.35, -4.0], [-0.35, -4.85]].forEach(function (p) { g.bx(p[0] - 0.04, 0, p[1] - 0.04, p[0] + 0.04, top, p[1] + 0.04); });
        // drawer unit
        g.set({ col: '#94663f', mat: 11 }).bx(-3.45, 0, -4.95, -2.8, top, -3.92);
        g.set({ col: '#7a5233', mat: 11 });
        for (var d = 0; d < 3; d++) {
            g.bx(-3.42, 0.08 + d * 0.31, -3.92, -2.83, 0.34 + d * 0.31, -3.89);
            g.set({ col: '#d6c7a8', mat: 0 }).bx(-3.2, 0.24 + d * 0.31, -3.89, -3.05, 0.26 + d * 0.31, -3.86);
            g.set({ col: '#7a5233', mat: 11 });
        }
        // monitor A (landscape)
        g.set({ col: '#1c1d22', mat: 0 });
        g.bx(-2.05, top + 0.08, -4.75, -1.85, top + 0.11, -4.4);
        g.bx(-1.99, top + 0.11, -4.68, -1.91, top + 0.4, -4.6);
        g.bx(-2.65, 1.33, -4.64, -1.25, 2.17, -4.54);
        g.set({ col: '#ffffff', mat: 3, emi: 1.7 }).quad([-2.6, 1.38, -4.535], [-1.3, 1.38, -4.535], [-1.3, 2.12, -4.535], [-2.6, 2.12, -4.535], [0, 0, 1], { uv: A.uv('monA') });
        g.set({ emi: 0, mat: 4, col: '#ffffff' });
        g.quad([-1.4, 1.95, -4.53], [-1.24, 1.95, -4.53], [-1.24, 2.11, -4.53], [-1.4, 2.11, -4.53], [0, 0, 1], { uv: A.uvSub('notes', 0, 0, 0.33, 0.66) });
        g.quad([-2.66, 1.38, -4.53], [-2.5, 1.38, -4.53], [-2.5, 1.54, -4.53], [-2.66, 1.54, -4.53], [0, 0, 1], { uv: A.uvSub('notes', 0.33, 0, 0.66, 0.66) });
        // monitor B (portrait, angled)
        g.push().t(-0.75, 0, -4.45).ry(-0.45);
        g.set({ col: '#1c1d22', mat: 0 });
        g.bx(-0.12, top + 0.08, -0.15, 0.12, top + 0.11, 0.12);
        g.bx(-0.04, top + 0.11, -0.1, 0.04, top + 0.3, -0.04);
        g.bx(-0.3, 1.28, -0.05, 0.3, 2.2, 0.03);
        g.set({ col: '#ffffff', mat: 3, emi: 1.5 }).quad([-0.26, 1.32, 0.035], [0.26, 1.32, 0.035], [0.26, 2.16, 0.035], [-0.26, 2.16, 0.035], [0, 0, 1], { uv: A.uv('monB') });
        g.pop();
        g.set({ emi: 0, mat: 0 });
        // keyboard
        g.set({ col: '#24232a' }).bx(-2.45, top + 0.08, -4.27, -1.45, top + 0.12, -3.98);
        for (var row = 0; row < 4; row++) {
            for (var k = 0; k < 13; k++) {
                var kx = -2.42 + k * 0.074 + (row % 2) * 0.02;
                if (kx > -1.52) continue;
                var keyc = (row === 0 && k === 0) ? '#e8a85c' : (k > 10 ? '#8a8f9c' : '#d9d4c9');
                g.set({ col: keyc }).bx(kx, top + 0.12, -4.25 + row * 0.066, kx + 0.06, top + 0.15, -4.25 + row * 0.066 + 0.055, { skip: 'bottom,back' });
            }
        }
        g.set({ col: '#d9d4c9' }).bx(-2.2, top + 0.12, -4.25 + 4 * 0.066 - 0.005, -1.75, top + 0.15, -4.0, { skip: 'bottom' });
        // mouse + pad
        g.set({ col: '#2f5a5f' }).bx(-1.3, top + 0.08, -4.3, -0.9, top + 0.09, -3.96);
        g.set({ col: '#e6e1d6' }).bx(-1.14, top + 0.09, -4.16, -1.06, top + 0.13, -4.04);
        // mug with coffee
        g.set({ col: '#e9e2d4' }).cyl(-0.55, top + 0.08, -4.05, 0.075, 0.17, 10, { capCol: '#3b2414' });
        g.bx(-0.48, top + 0.12, -4.065, -0.44, top + 0.22, -4.035);
        fx.steam(-0.55, top + 0.27, -4.05, 0.7);
        // speaker
        g.set({ col: '#2a2a31' }).bx(-3.05, top + 0.08, -4.85, -2.78, top + 0.46, -4.6);
        g.set({ col: '#454552' }).cyl(-2.915, top + 0.15, -4.595, 0.08, 0.005, 10, { cap: false });
        g.push().t(-2.915, top + 0.3, -4.6).rx(Math.PI / 2);
        g.set({ col: '#101014' }).cyl(0, 0, 0, 0.07, 0.01, 10, { capCol: '#5a5a66' });
        g.pop();
        // cactus
        g.set({ col: '#c9653b' }).cyl(-3.32, top + 0.08, -4.2, 0.07, 0.12, 8, { capCol: '#3a2a1e' });
        g.set({ col: '#4f8a4b', mat: 6, uv: [0, 0.2] }).cyl(-3.32, top + 0.2, -4.2, 0.045, 0.2, 7, { r1: 0.03 });
        g.set({ mat: 0, uv: [0, 0] });
        // desk lamp (spot)
        g.set({ col: '#2d3a3f' }).cyl(-3.15, top + 0.08, -4.6, 0.14, 0.05, 12);
        g.push().t(-3.15, top + 0.13, -4.6).rz(-0.25);
        g.set({ col: '#d9663a' }).bx(-0.02, 0, -0.02, 0.02, 0.8, 0.02);
        g.pop();
        g.push().t(-2.95, top + 0.9, -4.6).rz(-1.05).ry(0.4);
        g.set({ col: '#d9663a' }).bx(-0.02, 0, -0.02, 0.02, 0.55, 0.02);
        g.pop();
        g.push().t(-2.6, 1.78, -4.38).rx(-0.35).rz(0.3);
        g.set({ col: '#d9663a' }).cyl(0, -0.16, 0, 0.2, 0.18, 14, { r1: 0.07, cap: true, capCol: '#d9663a' });
        g.set({ col: '#fff1c9', emi: 3.0 }).cyl(0, -0.17, 0, 0.18, 0.01, 12, { cap: true, capCol: '#fff1c9', capEmi: 3.0 });
        g.set({ emi: 0 });
        g.pop();
        // PC tower under the desk
        g.set({ col: '#1d1e24' }).bx(-0.95, 0, -4.9, -0.5, 0.92, -4.1);
        g.set({ col: '#5ef2c6', emi: 2.2, mat: 8, uv: [0.3, 0.6] }).bx(-0.9, 0.82, -4.1, -0.55, 0.85, -4.08, { skip: 'back' });
        g.set({ col: '#30323b', emi: 0, mat: 0 }).bx(-0.88, 0.1, -4.1, -0.57, 0.7, -4.09, { skip: 'back' });
        // cable
        g.set({ col: '#121214' }).bx(-1.95, 0, -4.98, -1.9, top, -4.93);
        fx.glow(-1.95, 1.75, -4.3, 2.4, [0.25, 0.45, 1.0], 0.2, 2);
        fx.glow(-0.85, 1.75, -4.25, 1.5, [0.4, 0.65, 1.0], 0.16, 2);
        fx.glow(-2.62, 1.6, -4.3, 1.2, [1.0, 0.75, 0.4], 0.9, 1);
        fx.glow(-0.72, 0.84, -4.0, 0.5, [0.37, 0.95, 0.78], 0.7, 0);

        // desk chair (dynamic): swivels when the character sits
        var chair = dyn.node('chair', -1.95, 0, -3.3);
        dyn.g.set({ zone: Z.career, seed: 0.3 });
        var dg = dyn.g;
        dg.set({ col: '#24252c' });
        for (var s = 0; s < 5; s++) {
            dg.push().ry(s / 5 * Math.PI * 2);
            dg.bx(-0.03, 0.06, 0, 0.03, 0.1, 0.36);
            dg.set({ col: '#111' }).cb(0, 0.03, 0.34, 0.06, 0.06, 0.06);
            dg.set({ col: '#24252c' });
            dg.pop();
        }
        dg.cyl(0, 0.08, 0, 0.04, 0.42, 8);
        dg.set({ col: '#2f6f73', mat: 10 }).bx(-0.3, 0.5, -0.3, 0.3, 0.6, 0.3);
        dg.bx(-0.28, 0.62, 0.22, 0.28, 1.35, 0.3);
        dg.set({ col: '#24252c', mat: 0 });
        dg.bx(-0.34, 0.6, -0.15, -0.3, 0.8, 0.15);
        dg.bx(0.3, 0.6, -0.15, 0.34, 0.8, 0.15);
        dg.bx(-0.36, 0.78, -0.2, -0.28, 0.82, 0.18);
        dg.bx(0.28, 0.78, -0.2, 0.36, 0.82, 0.18);
        dyn.end(chair);
        chair.yaw = 0;

        /* ===== big monstera between desk and rack ===== */
        nextSeed(g, 0.35); zoneOf(g, Z.plant);
        pot(g, 0.25, -4.45, 0.3, 0.55, '#c86e45');
        plantLeaves(g, 0.25, 0.5, -4.45, 13, 1.25, 0.62, '#3f8a54', 3, 0.35);
        plantLeaves(g, 0.25, 0.9, -4.45, 6, 0.9, 0.5, '#4fa063', 8, 0.2);
        zoneOf(g, 0);

        /* ===== Open source: server rack + cartridge shelf ===== */
        nextSeed(g, 0.4); zoneOf(g, Z.opensource);
        g.set({ col: '#1b1d23' }).bx(0.75, 0, -5, 1.65, 2.3, -4.2);
        g.set({ col: '#2a2d36' }).bx(0.78, 2.3, -4.95, 1.62, 2.36, -4.25);
        for (var u = 0; u < 8; u++) {
            var uy = 0.15 + u * 0.26;
            g.set({ col: u % 3 === 0 ? '#2c303b' : '#23262e', emi: 0, mat: 0 }).bx(0.8, uy, -4.2, 1.6, uy + 0.22, -4.17, { skip: 'back' });
            g.set({ col: '#14151a' }).bx(1.12, uy + 0.05, -4.17, 1.55, uy + 0.17, -4.165, { skip: 'back' });
            for (var l = 0; l < 5; l++) {
                var lc = ['#5ef2c6', '#ffcc66', '#5ef2c6', '#82aaff', '#ff6b6b'][(u + l) % 5];
                g.set({ col: lc, emi: 2.6, mat: 5, uv: [((u * 5 + l) * 0.37) % 1, 0.6 + ((u + l) % 4) * 0.5] });
                g.bx(0.84 + l * 0.05, uy + 0.09, -4.17, 0.87 + l * 0.05, uy + 0.12, -4.16, { skip: 'back' });
            }
        }
        g.set({ emi: 0, mat: 0, uv: [0, 0] });
        // router with antennas on top
        g.set({ col: '#e8e2d6' }).bx(0.95, 2.36, -4.8, 1.45, 2.45, -4.45);
        g.set({ col: '#2b2a30' }).bx(1.0, 2.45, -4.75, 1.03, 2.75, -4.72).bx(1.37, 2.45, -4.75, 1.4, 2.75, -4.72);
        g.set({ col: '#5ef2c6', emi: 2, mat: 5, uv: [0.2, 3] }).bx(1.1, 2.4, -4.45, 1.13, 2.42, -4.44);
        g.set({ emi: 0, mat: 0, uv: [0, 0] });
        // trailing pothos on the router
        for (var v = 0; v < 9; v++) {
            g.push().t(1.6 + v * 0.0, 2.4 - v * 0.17, -4.4 + Math.sin(v) * 0.03).ry(v * 1.7).rx(1.1);
            g.set({ col: v % 2 ? '#4f9a58' : '#3c7f48', mat: 6, uv: [0, 0.3] }).leaf(0.18, 0.14);
            g.pop();
        }
        g.set({ mat: 0, uv: [0, 0] });
        fx.glow(1.2, 1.2, -4.05, 1.8, [0.3, 1.0, 0.7], 0.25, 0);
        // shelves
        g.set({ col: '#8a5a38', mat: 11 });
        g.bx(1.9, 1.42, -5, 3.55, 1.48, -4.7);
        g.bx(1.9, 2.15, -5, 3.55, 2.21, -4.7);
        g.set({ col: '#2b2a30', mat: 0 });
        [2.0, 3.45].forEach(function (bx) { g.bx(bx - 0.02, 1.3, -4.99, bx + 0.02, 1.42, -4.8).bx(bx - 0.02, 2.03, -4.99, bx + 0.02, 2.15, -4.8); });
        // five cartridges, one per open-source item
        var cartCols = ['#2b2a33', '#2b2a33', '#2b2a33', '#2b2a33', '#2b2a33'];
        for (var ci = 0; ci < 5; ci++) {
            g.push().t(2.12 + ci * 0.3, 1.48, -4.85).rz(ci === 4 ? -0.18 : 0);
            g.set({ col: cartCols[ci], mat: 0 }).bx(-0.12, 0, -0.04, 0.12, 0.34, 0.04);
            g.set({ col: '#ffffff', mat: 4 }).quad([-0.11, 0.03, 0.042], [0.11, 0.03, 0.042], [0.11, 0.24, 0.042], [-0.11, 0.24, 0.042], [0, 0, 1], { uv: A.uvSub('carts', ci / 5, 0, (ci + 1) / 5, 1) });
            g.set({ col: '#18171d', mat: 0 }).bx(-0.1, 0.26, 0.04, 0.1, 0.3, 0.045);
            g.pop();
        }
        // console + figurine + plant on upper shelf
        g.set({ col: '#d8d2c6' }).bx(2.0, 2.21, -4.95, 2.55, 2.33, -4.72);
        g.set({ col: '#ff6b6b', emi: 1.6, mat: 5, uv: [0.5, 0.4] }).bx(2.05, 2.25, -4.72, 2.08, 2.28, -4.71);
        g.set({ emi: 0, mat: 0, uv: [0, 0] });
        g.set({ col: '#ffcc66' }).bx(2.75, 2.21, -4.88, 2.85, 2.41, -4.8).cb(2.8, 2.47, -4.84, 0.12, 0.12, 0.12);
        g.set({ col: '#e8e2d6' }).cyl(3.25, 2.21, -4.85, 0.09, 0.14, 8, { capCol: '#3a2a1e' });
        plantLeaves(g, 3.25, 2.33, -4.85, 7, 0.32, 0.16, '#4f9a58', 21, 0.7);
        zoneOf(g, 0);
        // poster A above the shelves
        g.set({ col: '#1d1a16' }).bx(2.0, 2.5, -5, 3.3, 4.2, -4.96);
        g.set({ col: '#ffffff', mat: 4 }).quad([2.05, 2.55, -4.955], [3.25, 2.55, -4.955], [3.25, 4.15, -4.955], [2.05, 4.15, -4.955], [0, 0, 1], { uv: A.uv('posterA', 3) });
        g.set({ mat: 0 });

        /* ===== Contact: door, phone, mailbox, light switch ===== */
        nextSeed(g, 0.55); zoneOf(g, Z.contact);
        g.set({ col: '#e9e0cf' });
        g.bx(DOOR.x0 - 0.12, 0, -5.06, DOOR.x0, DOOR.h + 0.12, -4.94);
        g.bx(DOOR.x1, 0, -5.06, DOOR.x1 + 0.12, DOOR.h + 0.12, -4.94);
        g.bx(DOOR.x0 - 0.12, DOOR.h, -5.06, DOOR.x1 + 0.12, DOOR.h + 0.12, -4.94);
        // doormat
        g.set({ col: '#7a4f2e', mat: 10 }).bx(4.2, 0, -4.9, 5.2, 0.025, -4.35);
        g.set({ col: '#e8b04a', mat: 0 }).bx(4.35, 0.025, -4.75, 5.05, 0.03, -4.72).bx(4.35, 0.025, -4.53, 5.05, 0.03, -4.5);
        // wall phone
        g.set({ col: '#c23b2e' }).bx(3.58, 1.55, -5, 3.92, 2.05, -4.9);
        g.set({ col: '#ffffff', mat: 4 }).quad([3.62, 1.6, -4.895], [3.88, 1.6, -4.895], [3.88, 1.85, -4.895], [3.62, 1.85, -4.895], [0, 0, 1], { uv: A.uvSub('door', 0.5, 0, 1, 1) });
        g.set({ mat: 0, col: '#1d1a1a' }).bx(3.74, 1.05, -4.95, 3.76, 1.55, -4.93); // cord
        // mailbox with flag
        g.set({ col: '#c9a96a' }).bx(5.48, 1.25, -5, 5.86, 1.7, -4.74);
        g.set({ col: '#ffffff', mat: 4 }).quad([5.52, 1.3, -4.735], [5.82, 1.3, -4.735], [5.82, 1.45, -4.735], [5.52, 1.45, -4.735], [0, 0, 1], { uv: A.uvSub('coffee', 0, 0.5, 0.5, 1) });
        g.set({ mat: 0, col: '#2a1d0e' }).bx(5.55, 1.58, -4.74, 5.8, 1.61, -4.73);
        var flag = dyn.node('flag', 5.87, 1.45, -4.87);
        dyn.g.set({ zone: Z.contact, seed: 0.6, col: '#d23b3b' }).bx(0, 0, -0.02, 0.025, 0.3, 0.02).bx(0, 0.2, -0.02, 0.025, 0.3, 0.12);
        dyn.end(flag);
        // coat rack with a scarf and a beanie
        g.set({ col: '#5a3d28', mat: 11 }).cyl(5.75, 0, -4.6, 0.18, 0.04, 10).cyl(5.75, 0.04, -4.6, 0.03, 2.1, 6);
        g.set({ col: '#5a3d28', mat: 0 }).bx(5.6, 1.95, -4.62, 5.9, 1.98, -4.58).bx(5.73, 1.95, -4.75, 5.77, 1.98, -4.45);
        g.set({ col: '#d9663a', mat: 6, uv: [0, 0.25] }).bx(5.85, 1.2, -4.64, 5.9, 1.96, -4.52);
        g.set({ col: '#3f6f78', mat: 0, uv: [0, 0] }).cyl(5.75, 2.12, -4.6, 0.13, 0.14, 8, { r1: 0.09 });
        zoneOf(g, 0);
        // door leaf (dynamic, hinge at x0)
        var door = dyn.node('door', DOOR.x0, 0, -5.0);
        dyn.g.set({ zone: Z.contact, seed: 0.55, col: '#2e5d63', mat: 0 });
        var W = DOOR.x1 - DOOR.x0;
        dyn.g.bx(0.01, 0, -0.07, W - 0.01, DOOR.h - 0.01, -0.01);
        dyn.g.set({ col: '#336a71' }).bx(0.15, 1.45, -0.01, W - 0.15, 2.5, 0.01).bx(0.15, 0.2, -0.01, W - 0.15, 1.25, 0.01);
        dyn.g.set({ col: '#d6b35a' }).sph(W - 0.15, 1.25, 0.04, 0.05, 6).bx(0.4, 1.32, 0.0, 0.8, 1.38, 0.02);
        dyn.g.set({ col: '#ffffff', mat: 4 }).quad([0.4, 1.9, 0.015], [0.8, 1.9, 0.015], [0.8, 2.2, 0.015], [0.4, 2.2, 0.015], [0, 0, 1], { uv: A.uvSub('door', 0, 0.1, 0.5, 0.9) });
        dyn.end(door);
        // light switch
        nextSeed(g, 0.58); zoneOf(g, Z.lights);
        g.set({ col: '#efe8da', mat: 0 }).bx(3.7, 1.1, -5, 3.86, 1.34, -4.97);
        var sw = dyn.node('switch', 3.78, 1.22, -4.96);
        dyn.g.set({ zone: Z.lights, seed: 0.58, col: '#d8cfbd' }).bx(-0.025, -0.05, 0, 0.025, 0.05, 0.03);
        dyn.end(sw);
        zoneOf(g, 0);

        /* ===== Blog: reading nook ===== */
        nextSeed(g, 0.25); zoneOf(g, Z.blog);
        // bookshelf
        g.set({ col: '#6e4a30', mat: 11 });
        g.bx(-5.98, 0, -5, -5.9, 3.4, -4.52).bx(-4.1, 0, -5, -4.02, 3.4, -4.52).bx(-5.98, 3.36, -5, -4.02, 3.44, -4.5);
        g.set({ col: '#5a3b25', mat: 0 }).bx(-5.9, 0, -5, -4.1, 3.36, -4.97);
        g.set({ col: '#6e4a30', mat: 11 });
        var shelfY = [0.08, 0.78, 1.48, 2.18, 2.88];
        shelfY.forEach(function (sy) { g.bx(-5.9, sy - 0.05, -4.98, -4.1, sy, -4.53); });
        g.set({ mat: 0 });
        bookRow(g, -5.88, -4.12, 0.08, -4.95, -4.56, 3, 0.58);
        bookRow(g, -5.88, -4.12, 0.78, -4.95, -4.56, 11, 0.55);
        bookRow(g, -5.88, -4.7, 1.48, -4.95, -4.56, 17, 0.5);
        bookRow(g, -5.88, -4.12, 2.18, -4.95, -4.56, 29, 0.56);
        bookRow(g, -5.88, -5.1, 2.88, -4.95, -4.56, 31, 0.45);
        // ornaments on shelves
        g.set({ col: '#e8e2d6' }).sph(-4.4, 1.66, -4.75, 0.16, 8);
        g.set({ col: '#2a2530' }).cyl(-4.4, 1.48, -4.75, 0.06, 0.04, 8);
        g.set({ col: '#e8e2d6' }).cyl(-4.6, 2.88, -4.75, 0.11, 0.16, 8, { capCol: '#3a2a1e' });
        plantLeaves(g, -4.6, 3.02, -4.75, 8, 0.38, 0.2, '#4f9a58', 41, 0.9);
        // armchair
        g.push().t(-4.8, 0, -3.05).ry(0.8);
        var ac = '#2f6b5e';
        g.set({ col: '#3a2a1e', mat: 0 });
        [[-0.42, -0.38], [0.42, -0.38], [-0.42, 0.38], [0.42, 0.38]].forEach(function (p) { g.bx(p[0] - 0.04, 0, p[1] - 0.04, p[0] + 0.04, 0.18, p[1] + 0.04); });
        g.set({ col: ac, mat: 10 });
        g.bx(-0.55, 0.18, -0.5, 0.55, 0.5, 0.5);                // base
        g.set({ col: '#3a7d6e' }).bx(-0.4, 0.5, -0.3, 0.4, 0.62, 0.45); // seat cushion
        g.set({ col: ac }).bx(-0.55, 0.18, -0.5, 0.55, 1.35, -0.28); // back
        g.set({ col: '#3a7d6e' }).bx(-0.4, 0.62, -0.3, 0.4, 1.2, -0.18); // back cushion
        g.set({ col: ac }).bx(-0.55, 0.18, -0.5, -0.38, 0.85, 0.5).bx(0.38, 0.18, -0.5, 0.55, 0.85, 0.5);
        // blanket draped over the arm
        g.set({ col: '#d9a441', mat: 6, uv: [0, 0.15] }).bx(0.36, 0.4, -0.1, 0.58, 0.88, 0.3);
        g.set({ col: '#c48e33' }).bx(0.36, 0.86, -0.1, 0.58, 0.9, 0.3);
        g.set({ mat: 0, uv: [0, 0] });
        g.pop();
        // round rug under the chair
        g.set({ col: '#6d4a6b', mat: 10 }).cyl(-4.75, 0, -3.0, 1.05, 0.02, 18, { capCol: '#7a5578', capMat: 10 });
        g.set({ col: '#e0c38a', mat: 0 }).cyl(-4.75, 0.02, -3.0, 0.75, 0.004, 18, { cap: true, capCol: '#6d4a6b' });
        // floor lamp
        g.set({ col: '#2a2830' }).cyl(-5.52, 0, -4.2, 0.2, 0.04, 12).cyl(-5.52, 0.04, -4.2, 0.025, 2.0, 6);
        g.set({ col: '#e9dcc0', mat: 0 }).cyl(-5.52, 1.95, -4.2, 0.34, 0.42, 14, { r1: 0.24, cap: false });
        g.set({ col: '#fff0c8', emi: 2.2 }).cyl(-5.52, 1.97, -4.2, 0.3, 0.005, 12, { cap: true, capCol: '#fff0c8', capEmi: 2.4 });
        g.set({ emi: 0 });
        fx.glow(-5.52, 2.1, -4.2, 2.4, [1.0, 0.72, 0.38], 0.9, 3);
        // side table with books and a mug
        g.set({ col: '#8a5a38', mat: 11 }).cyl(-5.5, 0.6, -2.1, 0.3, 0.05, 14);
        g.set({ col: '#2a2830', mat: 0 }).cyl(-5.5, 0, -2.1, 0.03, 0.6, 6).cyl(-5.5, 0, -2.1, 0.18, 0.03, 10);
        book(g, -5.7, 0.65, -2.25, 0.32, 0.05, 0.24, '#28406a');
        book(g, -5.68, 0.7, -2.22, 0.28, 0.05, 0.2, '#b48b3c');
        g.set({ col: '#d9663a' }).cyl(-5.35, 0.65, -1.95, 0.06, 0.13, 8, { capCol: '#3b2414' });
        fx.steam(-5.35, 0.82, -1.95, 0.45);
        zoneOf(g, 0);

        /* ===== Freelance: pinboard + drafting table ===== */
        nextSeed(g, 0.3); zoneOf(g, Z.freelance);
        g.set({ col: '#6e4a30', mat: 11 }).bx(-6, 1.5, -0.95, -5.9, 3.35, 1.95);
        g.set({ col: '#ffffff', mat: 4 }).quad([-5.895, 1.55, 1.9], [-5.895, 1.55, -0.9], [-5.895, 3.3, -0.9], [-5.895, 3.3, 1.9], [1, 0, 0], { uv: A.uv('pin') });
        g.set({ mat: 0 });
        // drafting table
        g.set({ col: '#2a2830' });
        g.bx(-5.35, 0, -0.25, -5.28, 1.0, -0.18).bx(-5.35, 0, 1.08, -5.28, 1.0, 1.15).bx(-4.5, 0, -0.25, -4.43, 0.85, -0.18).bx(-4.5, 0, 1.08, -4.43, 0.85, 1.15);
        g.bx(-5.35, 0.3, -0.22, -4.43, 0.34, 1.12);
        g.push().t(-4.9, 0.98, 0.45).rz(0.32);
        g.set({ col: '#d9cfbd', mat: 11 }).bx(-0.62, -0.03, -0.8, 0.62, 0.03, 0.8);
        g.set({ col: '#ffffff', mat: 4 }).quad([-0.5, 0.032, 0.6], [0.5, 0.032, 0.6], [0.5, 0.032, -0.6], [-0.5, 0.032, -0.6], [0, 1, 0], { uv: A.uv('blue') });
        g.set({ col: '#2a2830', mat: 0 }).bx(0.5, 0.03, -0.75, 0.56, 0.07, 0.75);
        g.set({ col: '#e8b04a' }).bx(-0.2, 0.035, 0.1, 0.25, 0.045, 0.13); // pencil
        g.pop();
        // stool
        g.set({ col: '#d9663a' }).cyl(-4.18, 0.62, 1.68, 0.2, 0.06, 12);
        g.set({ col: '#2a2830' }).bx(-4.3, 0, 1.56, -4.27, 0.62, 1.59).bx(-4.09, 0, 1.56, -4.06, 0.62, 1.59).bx(-4.3, 0, 1.77, -4.27, 0.62, 1.8).bx(-4.09, 0, 1.77, -4.06, 0.62, 1.8);
        // clip lamp on the pinboard frame
        g.set({ col: '#e8e2d6' }).cyl(-5.75, 3.25, 1.7, 0.1, 0.18, 10, { r1: 0.05 });
        zoneOf(g, 0);

        /* ===== CV: filing cabinet + printer ===== */
        nextSeed(g, 0.45); zoneOf(g, Z.cv);
        g.set({ col: '#7f8c8d' }).bx(-6, 0, 2.95, -5.3, 1.35, 3.8);
        g.set({ col: '#6f7b7c' });
        g.bx(-5.3, 0.08, 3.0, -5.28, 0.48, 3.75).bx(-5.3, 0.5, 3.0, -5.28, 0.9, 3.75);
        g.set({ col: '#d6d0c2' }).bx(-5.28, 0.3, 3.25, -5.25, 0.33, 3.5).bx(-5.28, 0.72, 3.25, -5.25, 0.75, 3.5);
        // printer
        g.set({ col: '#e6e2da' }).bx(-5.95, 1.35, 3.02, -5.38, 1.62, 3.72);
        g.set({ col: '#cfcac0' }).bx(-5.95, 1.62, 3.08, -5.55, 1.66, 3.66);
        g.set({ col: '#ffffff', mat: 4 }).quad([-5.375, 1.42, 3.5], [-5.375, 1.42, 3.7], [-5.375, 1.56, 3.7], [-5.375, 1.56, 3.5], [1, 0, 0], { uv: A.uv('printer') });
        g.set({ mat: 0 });
        g.set({ col: '#7dd3fc', emi: 1.8, mat: 5, uv: [0.1, 0.5] }).bx(-5.38, 1.45, 3.18, -5.37, 1.47, 3.22);
        g.set({ emi: 0, mat: 0, uv: [0, 0] });
        fx.glow(-5.3, 1.48, 3.2, 0.35, [0.5, 0.85, 1.0], 0.6, 0);
        // printed page (dynamic, slides out)
        var paper = dyn.node('paper', -5.45, 1.5, 3.37);
        dyn.g.set({ zone: Z.cv, seed: 0.5, col: '#ffffff', mat: 4 }).quad([-0.18, 0, 0.14], [0.18, 0, 0.14], [0.18, 0, -0.14], [-0.18, 0, -0.14], [0, 1, 0], { uv: A.uv('paper') });
        dyn.end(paper);
        // top drawer (dynamic)
        var drawer = dyn.node('drawer', -5.3, 0.92, 3.375);
        dyn.g.set({ zone: Z.cv, seed: 0.46, col: '#6f7b7c', mat: 0 }).bx(-0.6, 0, -0.37, 0.02, 0.4, 0.37);
        dyn.g.set({ col: '#d6d0c2' }).bx(0.02, 0.2, -0.12, 0.05, 0.23, 0.12);
        dyn.g.set({ col: '#ffffff', mat: 4 }).quad([0.021, 0.26, 0.15], [0.021, 0.26, -0.15], [0.021, 0.36, -0.15], [0.021, 0.36, 0.15], [1, 0, 0], { uv: A.uvSub('coffee', 0.5, 0, 1, 0.5) });
        dyn.g.set({ col: '#e8dcc0', mat: 0 }).bx(-0.55, 0.05, -0.3, -0.1, 0.36, 0.3);
        dyn.end(drawer);
        zoneOf(g, 0);
        // wall sconce between pinboard and clock
        g.set({ col: '#2a2830', zone: 0 }).bx(-6, 2.3, 2.3, -5.94, 2.6, 2.42);
        g.push().t(-5.82, 2.48, 2.36);
        g.set({ col: '#e9dcc0' }).cyl(0, -0.12, 0, 0.12, 0.24, 10, { r1: 0.16, cap: false });
        g.set({ col: '#fff0c8', emi: 2.4 }).cyl(0, -0.11, 0, 0.1, 0.005, 8, { capCol: '#fff0c8', capEmi: 2.4 });
        g.set({ emi: 0 });
        g.pop();
        fx.glow(-5.78, 2.45, 2.36, 1.3, [1.0, 0.72, 0.4], 0.6, 3);
        // clock + poster B on the left wall
        nextSeed(g, 0.5);
        g.set({ col: '#2a2530' }).cyl(-5.97, 2.75, 3.4, 0.36, 0.04, 16).cyl(-5.97, 2.75, 3.4, 0.36, 0.04, 16);
        g.push().t(-5.96, 3.1, 3.4).rz(-Math.PI / 2);
        g.set({ col: '#2a2530' }).cyl(0, 0, 0, 0.36, 0.05, 18, { capCol: '#f2eadb' });
        g.pop();
        var hh = dyn.node('hourHand', -5.9, 3.1, 3.4);
        dyn.g.set({ seed: 0.5, col: '#1d1a16' }).bx(0, -0.02, -0.02, 0.01, 0.17, 0.02);
        dyn.end(hh);
        var mh = dyn.node('minHand', -5.895, 3.1, 3.4);
        dyn.g.set({ seed: 0.5, col: '#c23b2e' }).bx(0, -0.03, -0.012, 0.01, 0.27, 0.012);
        dyn.end(mh);
        g.set({ col: '#1d1a16' }).bx(-6, 2.25, 3.95, -5.96, 2.95, 4.95);
        g.set({ col: '#ffffff', mat: 4 }).quad([-5.955, 2.28, 4.92], [-5.955, 2.28, 3.98], [-5.955, 2.92, 3.98], [-5.955, 2.92, 4.92], [1, 0, 0], { uv: A.uv('posterB', 2) });
        g.set({ mat: 0 });
        // snake plant in the front-left corner
        nextSeed(g, 0.62);
        pot(g, -5.5, 4.5, 0.26, 0.5, '#2f3542');
        for (var sp = 0; sp < 9; sp++) {
            g.push().t(-5.5 + Math.sin(sp * 2.3) * 0.1, 0.48, 4.5 + Math.cos(sp * 2.3) * 0.1).ry(sp * 0.7).rx(Math.sin(sp * 1.7) * 0.18);
            g.set({ col: sp % 2 ? '#3f7d4a' : '#5c9a52', mat: 6, uv: [0, 0.35] }).leaf(0.9 + (sp % 3) * 0.25, 0.16);
            g.pop();
        }
        g.set({ mat: 0, uv: [0, 0] });

        /* ===== Upcoming: workbench ===== */
        nextSeed(g, 0.7); zoneOf(g, Z.upcoming);
        g.set({ col: '#b5875a', mat: 11 }).bx(2.3, 0.95, 1.7, 4.7, 1.03, 2.7);
        g.set({ col: '#3a3a44', mat: 0 });
        [[2.38, 1.78], [4.62, 1.78], [2.38, 2.62], [4.62, 2.62]].forEach(function (p) { g.bx(p[0] - 0.05, 0, p[1] - 0.05, p[0] + 0.05, 0.95, p[1] + 0.05); });
        g.set({ col: '#8f6a45', mat: 11 }).bx(2.35, 0.25, 1.75, 4.65, 0.3, 2.65);
        // toolbox on the lower shelf
        g.set({ col: '#c23b2e', mat: 0 }).bx(2.6, 0.3, 1.95, 3.3, 0.6, 2.4);
        g.set({ col: '#2a2830' }).bx(2.85, 0.6, 2.15, 3.05, 0.66, 2.2);
        g.set({ col: '#e8b04a' }).bx(3.6, 0.3, 1.9, 4.1, 0.52, 2.5);
        // the half-built machine on a turntable (dynamic)
        var tt = dyn.node('turntable', 3.35, 1.03, 2.2);
        var tg = dyn.g;
        tg.set({ zone: Z.upcoming, seed: 0.72, col: '#2a2830', mat: 0 }).cyl(0, 0, 0, 0.36, 0.04, 16, { capCol: '#3a3a44' });
        tg.set({ col: '#cfd3d6' }).bx(-0.26, 0.04, -0.18, 0.26, 0.08, 0.18);
        // body: three walls, one open side showing the boards
        tg.set({ col: '#e9e2d4' }).bx(-0.24, 0.08, -0.16, 0.24, 0.42, -0.12).bx(-0.24, 0.08, -0.16, -0.2, 0.42, 0.16).bx(-0.24, 0.38, -0.16, 0.05, 0.42, 0.16);
        tg.set({ col: '#2f7d5a' }).bx(-0.18, 0.1, -0.1, -0.16, 0.36, 0.12).bx(-0.1, 0.1, -0.1, -0.08, 0.34, 0.12);
        tg.set({ col: '#ffcc66', emi: 1.6, mat: 5, uv: [0.3, 1.2] }).bx(-0.16, 0.25, 0.0, -0.13, 0.28, 0.03);
        tg.set({ col: '#ff6b6b', emi: 1.6, mat: 5, uv: [0.8, 0.9] }).bx(-0.08, 0.2, 0.05, -0.05, 0.23, 0.08);
        tg.set({ emi: 0, mat: 0, uv: [0, 0] });
        tg.set({ col: '#d23b3b' }).bx(0.0, 0.1, 0.02, 0.22, 0.12, 0.04);
        tg.set({ col: '#3b82f6' }).bx(0.0, 0.14, -0.04, 0.2, 0.16, -0.02);
        // lens pointing forward
        tg.push().t(0.12, 0.25, 0.16).rx(Math.PI / 2);
        tg.set({ col: '#1d1e24' }).cyl(0, 0, 0, 0.11, 0.16, 14, { capCol: '#0b0c10' });
        tg.set({ col: '#82aaff', emi: 0.8 }).cyl(0, 0.16, 0, 0.07, 0.01, 12, { capCol: '#5f7fd0', capEmi: 0.9 });
        tg.set({ emi: 0 });
        tg.pop();
        // three "layers" floating above: screen, camera, audio (the multi-stream idea)
        [['#5ef2c6', 0.55], ['#ffcc66', 0.66], ['#ff8fa3', 0.77]].forEach(function (ly, i) {
            tg.set({ col: ly[0], emi: 0.9 }).bx(-0.18 + i * 0.03, ly[1], -0.12 + i * 0.03, 0.18 + i * 0.03, ly[1] + 0.012, 0.12 + i * 0.03);
        });
        tg.set({ emi: 0 });
        dyn.end(tt);
        // missing side panel + screws + gears
        g.set({ col: '#e9e2d4', mat: 0 }).bx(3.75, 1.03, 2.3, 4.1, 1.05, 2.6);
        g.set({ col: '#b8bcc4' }).cyl(3.9, 1.03, 1.9, 0.08, 0.02, 8).cyl(4.05, 1.03, 1.95, 0.05, 0.02, 6);
        g.set({ col: '#d6b35a' }).cb(3.82, 1.04, 2.0, 0.02, 0.02, 0.02).cb(3.86, 1.04, 2.05, 0.02, 0.02, 0.02);
        // soldering iron
        g.set({ col: '#2a2830' }).bx(4.25, 1.03, 2.45, 4.5, 1.09, 2.6);
        g.push().t(4.38, 1.12, 2.52).rz(0.9);
        g.set({ col: '#d9663a' }).cyl(0, 0, 0, 0.025, 0.28, 6, { r1: 0.012 });
        g.pop();
        fx.steam(4.2, 1.3, 2.52, 0.3);
        // progress screen: Layiso 65%
        g.set({ col: '#2a2830' }).bx(2.42, 1.03, 1.9, 2.98, 1.06, 2.1).bx(2.68, 1.06, 2.0, 2.72, 1.18, 2.04);
        g.bx(2.4, 1.16, 1.98, 3.0, 1.54, 2.04);
        g.set({ col: '#ffffff', mat: 3, emi: 1.6 }).quad([2.43, 1.19, 2.045], [2.97, 1.19, 2.045], [2.97, 1.51, 2.045], [2.43, 1.51, 2.045], [0, 0, 1], { uv: A.uv('bench') });
        g.set({ mat: 0, emi: 0 });
        fx.glow(2.7, 1.35, 2.2, 1.3, [0.37, 0.95, 0.78], 0.5, 0);
        // laptop
        g.push().t(4.2, 1.03, 2.05).ry(-0.35);
        g.set({ col: '#b8bcc4' }).bx(-0.25, 0, -0.18, 0.25, 0.025, 0.18);
        g.push().t(0, 0.025, -0.18).rx(-0.25);
        g.bx(-0.25, 0, -0.02, 0.25, 0.34, 0);
        g.set({ col: '#ffffff', mat: 3, emi: 1.3 }).quad([-0.23, 0.02, 0.002], [0.23, 0.02, 0.002], [0.23, 0.32, 0.002], [-0.23, 0.32, 0.002], [0, 0, 1], { uv: A.uv('lap') });
        g.set({ mat: 0, emi: 0 });
        g.pop();
        g.pop();
        // clamp lamp over the bench
        g.set({ col: '#2d3a3f' }).bx(4.6, 1.03, 2.55, 4.68, 1.95, 2.63);
        g.push().t(4.3, 1.9, 2.4).rz(0.5);
        g.set({ col: '#3f6f78' }).cyl(0, -0.14, 0, 0.17, 0.16, 12, { r1: 0.06, capCol: '#3f6f78' });
        g.set({ col: '#fff1c9', emi: 2.6 }).cyl(0, -0.15, 0, 0.15, 0.01, 10, { capCol: '#fff1c9', capEmi: 2.6 });
        g.set({ emi: 0 });
        g.pop();
        fx.glow(4.27, 1.72, 2.42, 0.7, [1.0, 0.8, 0.5], 0.45, 5);
        zoneOf(g, 0);

        /* ===== kitchenette with coffee machine ===== */
        nextSeed(g, 0.8); zoneOf(g, Z.coffee);
        g.set({ col: '#e3dccd' }).bx(4.62, 0, -2.6, 6, 0.92, -0.6);
        g.set({ col: '#d4ccbb' });
        for (var cd = 0; cd < 3; cd++) {
            g.bx(4.6, 0.1, -2.55 + cd * 0.66, 4.62, 0.86, -2.0 + cd * 0.66);
            g.set({ col: '#8a8f9c' }).bx(4.58, 0.7, -2.1 + cd * 0.66, 4.6, 0.74, -2.0 + cd * 0.66);
            g.set({ col: '#d4ccbb' });
        }
        g.set({ col: '#3a3a44' }).bx(4.55, 0.92, -2.65, 6, 1.0, -0.55);
        // coffee machine
        g.set({ col: '#2a2a31' }).bx(5.05, 1.0, -1.85, 5.6, 1.62, -1.35);
        g.set({ col: '#b8bcc4' }).bx(5.0, 1.0, -1.82, 5.06, 1.08, -1.38).bx(5.0, 1.38, -1.72, 5.05, 1.44, -1.48);
        g.set({ col: '#ffffff', mat: 3, emi: 1.4 }).quad([5.04, 1.48, -1.45], [5.04, 1.48, -1.75], [5.04, 1.58, -1.75], [5.04, 1.58, -1.45], [-1, 0, 0], { uv: A.uvSub('coffee', 0, 0, 0.5, 0.5) });
        g.set({ mat: 0, emi: 0 });
        g.set({ col: '#ff5f5f', emi: 2.2, mat: 5, uv: [0.2, 0.25] }).bx(5.035, 1.2, -1.8, 5.045, 1.23, -1.77);
        g.set({ emi: 0, mat: 0, uv: [0, 0] });
        fx.glow(4.95, 1.53, -1.6, 0.6, [0.5, 1.0, 0.7], 0.6, 0);
        fx.steam(5.2, 1.25, -1.6, 0.9, 12);
        fx.steam(5.2, 1.25, -1.6, 0.9, 12);
        // cup under the spout (dynamic so it can appear)
        var cup = dyn.node('cup', 5.2, 1.08, -1.6);
        dyn.g.set({ zone: Z.coffee, seed: 0.8, col: '#f1ece2' }).cyl(0, 0, 0, 0.06, 0.12, 10, { capCol: '#3b2414' });
        dyn.end(cup);
        // kettle, jar, fruit bowl, plant
        g.set({ col: '#c23b2e' }).cyl(5.4, 1.0, -2.3, 0.14, 0.25, 10, { r1: 0.1, capCol: '#2a2a31' });
        g.set({ col: '#e8e2d6' }).cyl(5.6, 1.0, -0.85, 0.1, 0.22, 8, { capCol: '#8a5a38' });
        g.set({ col: '#3f6f78' }).cyl(5.25, 1.0, -0.95, 0.2, 0.08, 12, { r1: 0.24, capCol: '#2a2a31' });
        g.set({ col: '#e8b04a' }).sph(5.2, 1.13, -0.95, 0.07, 6);
        g.set({ col: '#d9663a' }).sph(5.32, 1.13, -0.9, 0.07, 6);
        g.set({ col: '#ff6b6b' }).sph(5.27, 1.12, -1.03, 0.065, 6);
        zoneOf(g, 0);
        // bar stool
        g.set({ col: '#2a2830' }).cyl(4.25, 0, -0.35, 0.03, 0.75, 6).cyl(4.25, 0, -0.35, 0.2, 0.03, 10);
        g.set({ col: '#d9663a' }).cyl(4.25, 0.75, -0.35, 0.2, 0.06, 12);
        OBST.push([4.0, -0.6, 4.5, -0.1]);

        /* ===== hidden arcade cabinet under a dust sheet ===== */
        nextSeed(g, 0.9); zoneOf(g, Z.arcade);
        g.push().t(5.38, 0, 0.5).ry(-Math.PI / 2);
        g.set({ col: '#24123a' }).bx(-0.38, 0, -0.35, 0.38, 2.05, 0.35);
        g.set({ col: '#3a1d5c' }).bx(-0.4, 0, 0.0, -0.36, 2.1, 0.37).bx(0.36, 0, 0.0, 0.4, 2.1, 0.37);
        g.set({ col: '#ff5fa2', emi: 1.2 }).bx(-0.401, 0.05, 0.1, -0.399, 2.0, 0.12).bx(0.399, 0.05, 0.1, 0.401, 2.0, 0.12);
        g.set({ emi: 0 });
        // control panel
        g.set({ col: '#1a1026' }).bx(-0.36, 0.95, 0.2, 0.36, 1.05, 0.52);
        g.set({ col: '#ff5fa2' }).cyl(-0.15, 1.05, 0.38, 0.04, 0.03, 8);
        g.set({ col: '#5ef2c6' }).cyl(0.08, 1.05, 0.36, 0.035, 0.03, 8).cyl(0.18, 1.05, 0.4, 0.035, 0.03, 8);
        g.set({ col: '#2a2830' }).bx(-0.17, 1.05, 0.37, -0.13, 1.18, 0.41);
        // screen
        g.set({ col: '#ffffff', mat: 3, emi: 1.6 }).quad([-0.3, 1.15, 0.36], [0.3, 1.15, 0.36], [0.3, 1.65, 0.3], [-0.3, 1.65, 0.3], [0, 0.12, 1], { uv: A.uv('arcade') });
        g.set({ col: '#ffffff', mat: 3, emi: 2.0 }).quad([-0.36, 1.75, 0.37], [0.36, 1.75, 0.37], [0.36, 2.0, 0.37], [-0.36, 2.0, 0.37], [0, 0, 1], { uv: A.uv('marquee') });
        g.set({ mat: 0, emi: 0 });
        g.pop();
        fx.glow(4.9, 1.85, 0.5, 1.5, [1.0, 0.35, 0.65], 0.6, 6);
        fx.glow(4.95, 1.4, 0.5, 1.1, [0.6, 0.3, 1.0], 0.5, 6);
        zoneOf(g, 0);
        // dust sheet (dynamic: slides off when discovered)
        var sheet = dyn.node('sheet', 5.38, 0, 0.5);
        var sg = dyn.g;
        sg.set({ zone: Z.arcade, seed: 0.92, col: '#cfc8bb', mat: 6, uv: [0, 0.12] });
        sg.bx(-0.44, 0.4, -0.44, 0.44, 2.18, 0.44);
        sg.set({ col: '#c4bdb0' }).bx(-0.5, 0.0, -0.5, 0.5, 0.45, 0.5);
        sg.set({ col: '#d8d1c4' }).bx(-0.3, 2.18, -0.3, 0.3, 2.24, 0.3);
        sg.set({ mat: 0, uv: [0, 0] });
        dyn.end(sheet);
        // fig plant hiding the corner
        nextSeed(g, 0.95);
        pot(g, 5.55, 1.45, 0.28, 0.5, '#e3dccd');
        g.set({ col: '#5a3d28' }).cyl(5.55, 0.5, 1.45, 0.04, 1.4, 6);
        for (var fl = 0; fl < 16; fl++) {
            var fy = 1.0 + (fl % 8) * 0.14;
            g.push().t(5.55, fy, 1.45).ry(fl * 2.4).rx(0.9 + (fl % 3) * 0.2);
            g.set({ col: fl % 2 ? '#2f6f3f' : '#3f8a4f', mat: 6, uv: [0, 0.5] }).leaf(0.42, 0.3);
            g.pop();
        }
        g.set({ mat: 0, uv: [0, 0] });

        /* ===== the big rug, floor cushions ===== */
        nextSeed(g, 0.15);
        g.set({ col: '#ffffff', mat: 7, uv: [0, 0] });
        var r0 = [-2.4, -1.5], r1 = [2.0, 1.9];
        g.quad([r0[0], 0.012, r1[1]], [r1[0], 0.012, r1[1]], [r1[0], 0.012, r0[1]], [r0[0], 0.012, r0[1]], [0, 1, 0], { uv: [0, 0, 1, 1] });
        g.set({ col: '#5b2d2a', mat: 0 }).bx(r0[0], 0, r0[1], r1[0], 0.012, r1[1], { skip: 'top,bottom' });
        g.set({ col: '#c9653b', mat: 10 }).bx(-2.0, 0.012, 1.0, -1.3, 0.2, 1.6);
        g.set({ col: '#3f6f78', mat: 10 }).bx(-1.3, 0.012, 1.2, -0.7, 0.17, 1.75);
        g.set({ mat: 0 });
        // dog bed
        g.set({ col: '#8a5a8a', mat: 10 }).cyl(0.9, 0.012, 1.0, 0.45, 0.14, 14, { capCol: '#b88ab8', capMat: 10 });
        g.set({ col: '#e9dcc0', mat: 10 }).cyl(0.9, 0.1, 1.0, 0.33, 0.06, 14, { capCol: '#f2e6cf' });
        g.set({ mat: 0 });

        /* ===== AI: a small helper robot on its charging pad, next to a board of prototypes ===== */
        nextSeed(g, 0.61); zoneOf(g, Z.ai);
        // charging pad
        g.set({ col: '#2a2733', mat: 0 }).cyl(-2.0, 0.012, 3.9, 0.46, 0.05, 14, { capCol: '#34303f' });
        g.set({ col: '#6fe0c0', emi: 1.6 }).cyl(-2.0, 0.063, 3.9, 0.36, 0.008, 14, { capCol: '#6fe0c0' });
        g.set({ col: '#2a2733', emi: 0 }).cyl(-2.0, 0.072, 3.9, 0.3, 0.008, 14, { capCol: '#34303f' });
        // the robot, turned to face the room and the camera
        g.push().t(-2.0, 0.08, 3.9).ry(Math.PI / 4);
        g.set({ col: '#35313f' }).bx(-0.2, 0, -0.16, -0.06, 0.14, 0.18).bx(0.06, 0, -0.16, 0.2, 0.14, 0.18);          // feet
        g.set({ col: '#e9e3d6' }).bx(-0.22, 0.14, -0.17, 0.22, 0.62, 0.17);                                              // body
        g.set({ col: '#c9c1b0' }).bx(-0.221, 0.14, -0.171, 0.221, 0.2, 0.171);                                            // waist band
        g.set({ col: '#35313f' }).bx(-0.13, 0.3, 0.17, 0.13, 0.5, 0.18);                                                  // chest panel
        g.set({ col: '#f5a742', emi: 1.8 }).bx(-0.09, 0.42, 0.18, -0.03, 0.46, 0.185);
        g.set({ col: '#6fe0c0', emi: 1.8 }).bx(0.0, 0.42, 0.18, 0.09, 0.46, 0.185).bx(-0.09, 0.34, 0.18, 0.05, 0.37, 0.185);
        g.set({ col: '#d8553f', emi: 0 }).bx(-0.3, 0.3, -0.07, -0.225, 0.58, 0.07).bx(0.225, 0.3, -0.07, 0.3, 0.58, 0.07); // arms
        g.set({ col: '#35313f' }).bx(-0.07, 0.62, -0.07, 0.07, 0.68, 0.07);                                               // neck
        g.set({ col: '#e9e3d6' }).bx(-0.28, 0.68, -0.2, 0.28, 1.06, 0.2);                                                 // head
        g.set({ col: '#1c1826' }).bx(-0.22, 0.75, 0.2, 0.22, 1.0, 0.21);                                                  // face screen
        g.set({ col: '#6fe0c0', emi: 2.4 }).bx(-0.14, 0.86, 0.21, -0.06, 0.95, 0.215).bx(0.06, 0.86, 0.21, 0.14, 0.95, 0.215); // eyes
        g.set({ col: '#6fe0c0', emi: 1.6 }).bx(-0.07, 0.79, 0.21, 0.07, 0.81, 0.215);                                     // smile
        g.set({ col: '#35313f', emi: 0 }).bx(-0.3, 0.8, -0.06, -0.28, 0.94, 0.06).bx(0.28, 0.8, -0.06, 0.3, 0.94, 0.06);  // ear caps
        g.bx(-0.012, 1.06, -0.012, 0.012, 1.24, 0.012);                                                                   // antenna
        g.set({ col: '#f5a742', emi: 2.4 }).sph(0, 1.27, 0, 0.045, 6);
        g.set({ emi: 0 });
        g.pop();
        fx.glow(-2.0, 0.9, 3.9, 1.2, [0.35, 0.9, 0.75], 0.45, 0);
        // easel board with prototype cards and one flow line between them
        g.push().t(-3.0, 0, 4.45).ry(0.5);
        g.set({ col: '#6b4a34' }).bx(-0.4, 0, -0.03, -0.36, 1.5, 0.01).bx(0.36, 0, -0.03, 0.4, 1.5, 0.01).bx(-0.02, 0, -0.32, 0.02, 1.2, -0.28);
        g.set({ col: '#f0e6d2' }).bx(-0.46, 0.62, 0.01, 0.46, 1.46, 0.04);
        g.set({ col: '#f5a742' }).bx(-0.38, 1.12, 0.04, -0.12, 1.36, 0.05);
        g.set({ col: '#6fe0c0' }).bx(-0.02, 1.12, 0.04, 0.24, 1.36, 0.05);
        g.set({ col: '#ff8fa3' }).bx(-0.2, 0.74, 0.04, 0.06, 0.98, 0.05);
        g.set({ col: '#7f9cf5' }).bx(0.16, 0.74, 0.04, 0.4, 0.98, 0.05);
        g.set({ col: '#211c2b' }).bx(-0.12, 1.23, 0.04, -0.02, 1.25, 0.046).bx(0.06, 0.85, 0.04, 0.16, 0.87, 0.046).bx(-0.08, 0.98, 0.04, -0.06, 1.12, 0.046);
        g.pop();
        zoneOf(g, 0);

        /* ===== beanbag + crate of records in the front corner ===== */
        nextSeed(g, 0.93);
        g.push().t(4.9, 0.0, 4.1).sc(1, 0.55, 1);
        g.set({ col: '#d9663a', mat: 10 }).sph(0, 0.55, 0, 0.6, 10);
        g.pop();
        g.set({ col: '#c9653b', mat: 10 }).bx(4.55, 0.02, 3.9, 5.2, 0.12, 4.4);
        g.set({ col: '#8a5a38', mat: 11 }).bx(5.35, 0, 4.25, 5.85, 0.45, 4.75);
        for (var rc = 0; rc < 7; rc++) {
            g.set({ col: ['#1d1a16', '#c23b2e', '#e8b04a', '#3f6f78', '#e8e2d6', '#5b3b6e', '#2f5d4a'][rc], mat: 0 }).bx(5.4 + rc * 0.06, 0.45, 4.3, 5.44 + rc * 0.06, 0.82 - (rc % 3) * 0.04, 4.7);
        }
        g.set({ mat: 0 });

        /* ===== string lights along the wall tops ===== */
        nextSeed(g, 0.98);
        var bulbs = [];
        function strand(ax, az, bx, bz, n, sag, phase0) {
            var pts = [];
            for (var i = 0; i <= n; i++) {
                var t = i / n, f = i === n ? 0 : (t * 3) % 1;
                pts.push([U.lerp(ax, bx, t), 4.38 - sag * 4 * f * (1 - f), U.lerp(az, bz, t)]);
            }
            g.set({ col: '#111114', mat: 0, emi: 0 });
            for (i = 0; i < n; i++) {
                var p = pts[i], q = pts[i + 1];
                var len = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
                g.push().t((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2);
                if (Math.abs(bx - ax) > Math.abs(bz - az)) g.rz(Math.atan2(q[1] - p[1], q[0] - p[0])).bx(-len / 2, -0.008, -0.008, len / 2, 0.008, 0.008);
                else g.rx(-Math.atan2(q[1] - p[1], q[2] - p[2])).bx(-0.008, -0.008, -len / 2, 0.008, 0.008, len / 2);
                g.pop();
            }
            for (i = 1; i < n; i++) bulbs.push([pts[i][0], pts[i][1], pts[i][2], phase0 + i * 0.37]);
        }
        strand(-5.95, -4.93, 5.95, -4.93, 33, 0.28, 0);
        strand(-5.93, -4.9, -5.93, 4.95, 27, 0.28, 0.5);
        bulbs.forEach(function (b, i) {
            var col = i % 4 === 0 ? '#ffd9a0' : i % 4 === 1 ? '#ffb070' : i % 4 === 2 ? '#fff0c8' : '#ff9f80';
            g.set({ col: col, emi: 2.6, mat: 8, uv: [b[3] % 1, 0.8 + (i % 5) * 0.3] }).sph(b[0], b[1] - 0.05, b[2], 0.035, 5);
            fx.glow(b[0], b[1] - 0.05, b[2] + (Math.abs(b[2]) > 4.8 ? 0.06 : 0), 0.32, U.lin(col).map(function (v) { return v * 1.2; }), 0.8, 4);
        });
        g.set({ emi: 0, mat: 0, uv: [0, 0] });

        // moonlight in the windows
        fx.glow(-1.8, 3.0, -5.05, 3.0, [0.35, 0.5, 1.0], 0.25, 8);
        fx.glow(-6.05, 3.0, -2.7, 2.6, [0.35, 0.5, 1.0], 0.22, 8);
        // hallway light leaking under the door
        fx.glow(4.7, 0.05, -4.95, 1.2, [1.0, 0.75, 0.4], 0.35, 9);

        return { bulbs: bulbs };
    }

    /* ---------------- fx collector ---------------- */
    function FX() { this.a = []; }
    FX.prototype.add = function (cx, cy, cz, col, size, kind, phase, group) {
        var corners = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];
        for (var i = 0; i < 6; i++) {
            this.a.push(cx, cy, cz, corners[i][0], corners[i][1], col[0], col[1], col[2], size, kind, phase, group);
        }
    };
    FX.prototype.glow = function (x, y, z, size, col, k, group) { this.add(x, y, z, col.map(function (v) { return v * k; }), size, 0, Math.random() * 10, group); };
    FX.prototype.steam = function (x, y, z, k, g) {
        for (var i = 0; i < 7; i++) this.add(x, y, z, [k, k * 0.95, k * 0.9], 0.18, 5, i / 7, g || 0);
    };

    function buildFX(fx) {
        var r = U.rnd(77);
        // floor markers (kind 1), group = zone number
        ZONES.concat(EXTRAS).forEach(function (z) {
            if (z.id === 'window' || z.id === 'plant') return;
            fx.add(z.at[0], 0.03, z.at[1], [1.0, 0.75, 0.4], 0.55, 1, r() * 6, z.n);
        });
        // light beams through the windows (kind 2): side faces of the light prism
        var m = MOON;
        function toFloor(p) { var t = p[1] / -m[1]; return [p[0] + m[0] * t, 0.02, p[2] + m[2] * t]; }
        function beam(c0, c1) {
            var f0 = toFloor(c0), f1 = toFloor(c1);
            var q = [[c0, 0, 0], [c1, 0, 1], [f1, 1, 1], [c0, 0, 0], [f1, 1, 1], [f0, 1, 0]];
            q.forEach(function (v) { fx.a.push(v[0][0], v[0][1], v[0][2], v[1], v[2], 0.5, 0.62, 1.0, 1, 2, 0, 8); });
        }
        var b = BACK_WIN, l = LEFT_WIN, zb = -5.12, xl = -6.12;
        var bc = [[b.x0, b.y0, zb], [b.x1, b.y0, zb], [b.x1, b.y1, zb], [b.x0, b.y1, zb]];
        var lc = [[xl, l.y0, l.z0], [xl, l.y0, l.z1], [xl, l.y1, l.z1], [xl, l.y1, l.z0]];
        [bc, lc].forEach(function (c) { beam(c[0], c[1]); beam(c[1], c[2]); beam(c[2], c[3]); beam(c[3], c[0]); });
        // dust motes drifting in the beams (kind 3)
        for (var i = 0; i < 70; i++) {
            var w = i % 2 ? bc : lc;
            var u = r(), v = r(), s = r();
            var top = [U.lerp(w[0][0], w[1][0], u), U.lerp(w[0][1], w[3][1], v), U.lerp(w[0][2], w[1][2], u)];
            var t = top[1] / -m[1] * s;
            fx.add(top[0] + m[0] * t, top[1] + m[1] * t, top[2] + m[2] * t, [0.9, 0.85, 0.75], 0.028, 3, r() * 20, 8);
        }
        // warm dust near the floor lamp & desk lamp
        for (i = 0; i < 26; i++) fx.add(-5.4 + r() * 1.4, 0.8 + r() * 1.6, -4.1 + r() * 1.2, [1, 0.8, 0.5], 0.022, 3, r() * 20, 3);
        for (i = 0; i < 18; i++) fx.add(-2.9 + r() * 1.0, 1.2 + r() * 0.7, -4.4 + r() * 0.6, [1, 0.8, 0.5], 0.02, 3, r() * 20, 1);
        // rain outside the walls (kind 4)
        for (i = 0; i < 520; i++) {
            var side = r();
            var x, z;
            if (side < 0.55) { x = -9.5 + r() * 17; z = -6.0 - r() * 4.5; }
            else { x = -6.8 - r() * 4; z = -9 + r() * 15; }
            fx.add(x, r() * 12, z, [0.45, 0.6, 0.9], 0.016, 4, r(), 10);
        }
        // click ripple (kind 6)
        fx.add(0, 0.03, 0, [1.0, 0.85, 0.55], 0.6, 6, 0, 11);
    }

    var MOON = (function () { var v = [1.2, -1.0, 1.33], l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; })();

    /* ---------------- dynamic node registry ---------------- */
    function Dyn() {
        this.g = new Geo();
        this.list = [];
        this.by = {};
    }
    Dyn.prototype.node = function (name, x, y, z) {
        var n = { name: name, x: x, y: y, z: z, start: this.g.count(), count: 0, m: ND.M.ident(), visible: true, cast: true, yaw: 0, rx: 0, rz: 0, ox: 0, oy: 0, oz: 0, s: 1 };
        this.g.m = ND.M.ident();
        return n;
    };
    Dyn.prototype.end = function (n) {
        n.count = this.g.count() - n.start;
        this.list.push(n);
        this.by[n.name] = n;
        this.g.set({ zone: 0, emi: 0, mat: 0, uv: [0, 0] });
        return n;
    };
    // compose node matrix from its simple TRS fields
    Dyn.prototype.update = function (n) {
        var m = ND.M.ident(n.m);
        ND.M.translate(m, n.x + n.ox, n.y + n.oy, n.z + n.oz);
        ND.M.rotY(m, n.yaw);
        ND.M.rotX(m, n.rx);
        ND.M.rotZ(m, n.rz);
        if (n.s !== 1) ND.M.scale(m, n.s, n.s, n.s);
        return m;
    };

    /* ---------------- contact shadow / AO map (top-down) ---------------- */
    function buildAO() {
        var W = 256, H = 214; // x -6..6, z -5..5
        var c = document.createElement('canvas');
        c.width = W; c.height = H;
        var x = c.getContext('2d');
        x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
        function px(wx) { return (wx + 6) / 12 * W; }
        function pz(wz) { return (wz + 5) / 10 * H; }
        x.filter = 'blur(6px)';
        x.fillStyle = 'rgba(0,0,0,.55)';
        OBST.forEach(function (o) { x.fillRect(px(o[0]) - 2, pz(o[1]) - 2, px(o[2]) - px(o[0]) + 4, pz(o[3]) - pz(o[1]) + 4); });
        // chair, dog bed, cushions
        x.beginPath(); x.arc(px(-1.95), pz(-3.3), 12, 0, 7); x.fill();
        x.beginPath(); x.arc(px(0.9), pz(1.0), 10, 0, 7); x.fill();
        x.fillRect(px(-2.0), pz(1.0), 26, 18);
        // wall corners
        x.filter = 'blur(10px)';
        x.fillStyle = 'rgba(0,0,0,.45)';
        x.fillRect(-20, -20, W + 40, 26);
        x.fillRect(-20, -20, 26, H + 40);
        x.filter = 'none';
        // a soft lift under the door (hallway light)
        return c;
    }

    function build() {
        seedN = 0;
        var struct = new Geo(), props = new Geo(), dyn = new Dyn(), fx = new FX();
        buildStruct(struct);
        var extra = buildProps(props, dyn, null, fx);
        buildFX(fx);
        return {
            struct: struct.build(),
            props: props.build(),
            dyn: dyn,
            fx: new Float32Array(fx.a),
            ao: buildAO(),
            bulbs: extra.bulbs
        };
    }

    // light rig (linear colours * intensity). Spot: dir + cos cutoff; point lights use cos -2.
    function lights() {
        return [
            { id: 'pendant', p: [0.0, 4.4, 0.2], r: 10.5, c: [1.0, 0.68, 0.4], k: 1.75, spot: null, grp: 7 },
            { id: 'desklamp', p: [-2.55, 1.68, -4.3], r: 3.4, c: [1.0, 0.7, 0.4], k: 2.6, spot: [0.25, -1, 0.3, 0.55], grp: 1 },
            { id: 'monitors', p: [-1.9, 1.75, -3.75], r: 3.6, c: [0.35, 0.55, 1.0], k: 1.3, spot: null, grp: 2 },
            { id: 'floorlamp', p: [-5.5, 1.9, -4.15], r: 4.6, c: [1.0, 0.62, 0.3], k: 2.0, spot: null, grp: 3 },
            { id: 'rack', p: [1.2, 1.2, -3.9], r: 2.3, c: [0.25, 1.0, 0.6], k: 0.7, spot: null, grp: 0 },
            { id: 'bench', p: [4.15, 1.6, 2.3], r: 2.6, c: [1.0, 0.8, 0.5], k: 1.05, spot: null, grp: 5 },
            { id: 'sconce', p: [-5.6, 2.55, 2.35], r: 4.2, c: [1.0, 0.66, 0.36], k: 1.35, spot: null, grp: 3 },
            { id: 'arcade', p: [4.8, 1.7, 0.5], r: 2.8, c: [1.0, 0.3, 0.7], k: 1.2, spot: null, grp: 6 },
            { id: 'coffee', p: [4.85, 1.5, -1.6], r: 1.6, c: [0.4, 1.0, 0.6], k: 0.6, spot: null, grp: 0 },
            { id: 'stringB', p: [-1.0, 4.0, -4.6], r: 5.0, c: [1.0, 0.7, 0.42], k: 0.65, spot: null, grp: 4 },
            { id: 'stringL', p: [-5.6, 4.0, 0.5], r: 5.0, c: [1.0, 0.7, 0.42], k: 0.6, spot: null, grp: 4 },
            { id: 'hall', p: [4.7, 1.2, -5.6], r: 3.4, c: [1.0, 0.72, 0.4], k: 0.0, spot: null, grp: 9 }
        ];
    }

    ND.World = {
        Z: Z,
        ZONES: ZONES,
        EXTRAS: EXTRAS,
        OBST: OBST,
        BACK_WIN: BACK_WIN,
        LEFT_WIN: LEFT_WIN,
        DOOR: DOOR,
        MOON: MOON,
        WALL_H: WALL_H,
        build: build,
        lights: lights
    };
})();
