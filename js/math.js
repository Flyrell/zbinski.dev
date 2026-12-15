/* night-shift-diorama :: math.js
   Tiny column-major mat4 / vec3 helpers. No allocation-heavy abstractions. */
(function () {
    'use strict';
    var ND = (window.ND = window.ND || {});

    var M = {
        ident: function (o) {
            o = o || new Float32Array(16);
            o.fill(0);
            o[0] = o[5] = o[10] = o[15] = 1;
            return o;
        },
        copy: function (o, a) { o.set(a); return o; },
        mul: function (o, a, b) {
            var r = M._t || (M._t = new Float32Array(16));
            for (var c = 0; c < 4; c++) {
                for (var rr = 0; rr < 4; rr++) {
                    r[c * 4 + rr] = a[rr] * b[c * 4] + a[4 + rr] * b[c * 4 + 1] + a[8 + rr] * b[c * 4 + 2] + a[12 + rr] * b[c * 4 + 3];
                }
            }
            o.set(r);
            return o;
        },
        // post-multiply helpers: m = m * X
        translate: function (m, x, y, z) {
            m[12] += m[0] * x + m[4] * y + m[8] * z;
            m[13] += m[1] * x + m[5] * y + m[9] * z;
            m[14] += m[2] * x + m[6] * y + m[10] * z;
            m[15] += m[3] * x + m[7] * y + m[11] * z;
            return m;
        },
        rotX: function (m, a) {
            if (!a) return m;
            var c = Math.cos(a), s = Math.sin(a);
            for (var i = 0; i < 4; i++) {
                var y = m[4 + i], z = m[8 + i];
                m[4 + i] = y * c + z * s;
                m[8 + i] = z * c - y * s;
            }
            return m;
        },
        rotY: function (m, a) {
            if (!a) return m;
            var c = Math.cos(a), s = Math.sin(a);
            for (var i = 0; i < 4; i++) {
                var x = m[i], z = m[8 + i];
                m[i] = x * c - z * s;
                m[8 + i] = x * s + z * c;
            }
            return m;
        },
        rotZ: function (m, a) {
            if (!a) return m;
            var c = Math.cos(a), s = Math.sin(a);
            for (var i = 0; i < 4; i++) {
                var x = m[i], y = m[4 + i];
                m[i] = x * c + y * s;
                m[4 + i] = y * c - x * s;
            }
            return m;
        },
        scale: function (m, x, y, z) {
            for (var i = 0; i < 4; i++) { m[i] *= x; m[4 + i] *= y; m[8 + i] *= z; }
            return m;
        },
        persp: function (o, fovy, asp, n, f) {
            var t = 1 / Math.tan(fovy / 2);
            o.fill(0);
            o[0] = t / asp; o[5] = t;
            o[10] = (f + n) / (n - f); o[11] = -1;
            o[14] = 2 * f * n / (n - f);
            return o;
        },
        ortho: function (o, l, r, b, t, n, f) {
            o.fill(0);
            o[0] = 2 / (r - l); o[5] = 2 / (t - b); o[10] = -2 / (f - n);
            o[12] = -(r + l) / (r - l); o[13] = -(t + b) / (t - b); o[14] = -(f + n) / (f - n); o[15] = 1;
            return o;
        },
        lookAt: function (o, e, c, up) {
            var zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2];
            var l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
            var xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
            l = Math.hypot(xx, xy, xz); xx /= l; xy /= l; xz /= l;
            var yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
            o[0] = xx; o[1] = yx; o[2] = zx; o[3] = 0;
            o[4] = xy; o[5] = yy; o[6] = zy; o[7] = 0;
            o[8] = xz; o[9] = yz; o[10] = zz; o[11] = 0;
            o[12] = -(xx * e[0] + xy * e[1] + xz * e[2]);
            o[13] = -(yx * e[0] + yy * e[1] + yz * e[2]);
            o[14] = -(zx * e[0] + zy * e[1] + zz * e[2]);
            o[15] = 1;
            return o;
        },
        invert: function (o, m) {
            var a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3], a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7],
                a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11], a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];
            var b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10,
                b03 = a01 * a12 - a02 * a11, b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12,
                b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30, b08 = a20 * a33 - a23 * a30,
                b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
            var det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
            if (!det) return null;
            det = 1 / det;
            o[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
            o[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
            o[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
            o[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
            o[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
            o[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
            o[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
            o[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
            o[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
            o[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
            o[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
            o[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
            o[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
            o[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
            o[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
            o[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
            return o;
        },
        // transform point, returns [x,y,z,w]
        xf: function (m, x, y, z, out) {
            out = out || [0, 0, 0, 0];
            out[0] = m[0] * x + m[4] * y + m[8] * z + m[12];
            out[1] = m[1] * x + m[5] * y + m[9] * z + m[13];
            out[2] = m[2] * x + m[6] * y + m[10] * z + m[14];
            out[3] = m[3] * x + m[7] * y + m[11] * z + m[15];
            return out;
        }
    };

    var U = {
        clamp: function (v, a, b) { return v < a ? a : v > b ? b : v; },
        lerp: function (a, b, t) { return a + (b - a) * t; },
        smooth: function (t) { t = U.clamp(t, 0, 1); return t * t * (3 - 2 * t); },
        easeOut: function (t) { t = U.clamp(t, 0, 1); return 1 - Math.pow(1 - t, 3); },
        easeInOut: function (t) { t = U.clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
        bounce: function (t) {
            t = U.clamp(t, 0, 1);
            var n = 7.5625, d = 2.75;
            if (t < 1 / d) return n * t * t;
            if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
            if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
            return n * (t -= 2.625 / d) * t + 0.984375;
        },
        angDiff: function (a, b) {
            var d = b - a;
            while (d > Math.PI) d -= Math.PI * 2;
            while (d < -Math.PI) d += Math.PI * 2;
            return d;
        },
        // damp toward target, framerate independent
        damp: function (a, b, k, dt) { return b + (a - b) * Math.exp(-k * dt); },
        hex: function (h) {
            h = h.replace('#', '');
            return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255];
        },
        // sRGB hex -> linear rgb
        lin: function (h) {
            var c = typeof h === 'string' ? U.hex(h) : h;
            return [Math.pow(c[0], 2.2), Math.pow(c[1], 2.2), Math.pow(c[2], 2.2)];
        },
        rnd: function (seed) {
            var s = seed >>> 0 || 1;
            return function () {
                s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0;
                return (s % 100000) / 100000;
            };
        }
    };

    ND.M = M;
    ND.U = U;
})();
