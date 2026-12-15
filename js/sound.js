/* night-shift-diorama :: sound.js
   Everything is synthesised with WebAudio: no audio files. Off by default. */
(function () {
    'use strict';
    var ND = (window.ND = window.ND || {});
    var ctx = null, master = null, rainGain = null, on = false, noiseBuf = null;
    var lastHover = 0, lastAny = 0;

    function init() {
        if (ctx) return true;
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.55;
        master.connect(ctx.destination);
        noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
        var d = noiseBuf.getChannelData(0), b = 0;
        for (var i = 0; i < d.length; i++) { var w = Math.random() * 2 - 1; b = (b + 0.02 * w) / 1.02; d[i] = b * 3.5; }
        // rain bed: looped brown noise through a lowpass
        var src = ctx.createBufferSource();
        src.buffer = noiseBuf; src.loop = true;
        var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1100;
        var hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 120;
        rainGain = ctx.createGain(); rainGain.gain.value = 0;
        src.connect(lp); lp.connect(hp); hp.connect(rainGain); rainGain.connect(master);
        src.start();
        return true;
    }
    function tone(f, dur, type, vol, delay, slide) {
        if (!on || !ctx) return;
        lastAny = performance.now();
        var t = ctx.currentTime + (delay || 0);
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type || 'sine';
        o.frequency.setValueAtTime(f, t);
        if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol || 0.1, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(master);
        o.start(t); o.stop(t + dur + 0.05);
    }
    function noise(dur, freq, vol, delay, q) {
        if (!on || !ctx) return;
        lastAny = performance.now();
        var t = ctx.currentTime + (delay || 0);
        var s = ctx.createBufferSource(); s.buffer = noiseBuf;
        var f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q || 1;
        var g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        s.connect(f); f.connect(g); g.connect(master);
        s.start(t, Math.random()); s.stop(t + dur + 0.05);
    }

    /* ---- retro chip voice: hard-edged square/triangle notes, stepped pitch, no smooth sines ---- */
    // blip: one square note gliding f0 -> f1, linear decay (same recipe as the main site's menu tick)
    function chip(f0, f1, dur, vol, delay, type) {
        if (!on || !ctx) return;
        lastAny = performance.now();
        var t = ctx.currentTime + (delay || 0);
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type || 'square';
        o.frequency.setValueAtTime(f0, t);
        if (f1 && f1 !== f0) o.frequency.linearRampToValueAtTime(f1, t + dur);
        g.gain.setValueAtTime(vol, t);
        g.gain.linearRampToValueAtTime(0, t + dur);
        o.connect(g); g.connect(master);
        o.start(t); o.stop(t + dur + 0.02);
    }
    // seq: notes played back to back on one oscillator with stepped pitch, like a console jingle
    function seq(notes, step, vol, delay, type, tail) {
        if (!on || !ctx) return;
        lastAny = performance.now();
        var t = ctx.currentTime + (delay || 0), total = notes.length * step + (tail || 0);
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type || 'square';
        notes.forEach(function (f, i) { o.frequency.setValueAtTime(f, t + i * step); });
        g.gain.setValueAtTime(vol, t);
        g.gain.setValueAtTime(vol, t + total - step - (tail || 0) * 0.5);
        g.gain.linearRampToValueAtTime(0, t + total);
        o.connect(g); g.connect(master);
        o.start(t); o.stop(t + total + 0.02);
    }
    var foot = 0;
    function woof(delay, pitch) {
        chip(430 * pitch, 150 * pitch, 0.11, 0.11, delay, 'sawtooth');
        chip(215 * pitch, 90 * pitch, 0.12, 0.09, delay, 'square');
        noise(0.07, 900, 0.1, delay, 0.8);
    }

    ND.Sound = {
        get on() { return on; },
        toggle: function () {
            if (!init()) return false;
            on = !on;
            if (ctx.state === 'suspended') ctx.resume();
            rainGain.gain.setTargetAtTime(on ? 0.09 : 0, ctx.currentTime, 0.4);
            if (on) seq([440, 660], 0.08, 0.09);
            return on;
        },
        suspend: function (s) { if (!ctx) return; if (s) ctx.suspend(); else if (on) ctx.resume(); },
        rain: function (k) { if (ctx && on) rainGain.gain.setTargetAtTime(0.09 * k, ctx.currentTime, 0.6); },
        // moving between items: the main site's menu tick (square 800 -> 600)
        hover: function () { var n = performance.now(); if (n - lastHover < 90) return; lastHover = n; chip(800, 600, 0.06, 0.07); },
        // pressing something: two-note confirm (440 then 660), like the main site's select
        click: function () { seq([440, 660], 0.07, 0.09); },
        // generic press for any link or button: only if nothing else sounded in the last instant
        ui: function () { if (performance.now() - lastAny > 60) seq([440, 660], 0.07, 0.09); },
        // footsteps: the same tick, pitched down, alternating left/right foot
        step: function () { foot ^= 1; chip(foot ? 330 : 280, foot ? 250 : 210, 0.045, 0.06); },
        // reaching a zone: rising three-note pickup
        arrive: function () { seq([523, 659, 784], 0.07, 0.09, 0, 'square', 0.08); },
        // first visit / secret found: item-get fanfare with a triangle bass under it
        discover: function () { seq([523, 659, 784, 1047, 784, 1047], 0.075, 0.085, 0, 'square', 0.16); seq([131, 196], 0.225, 0.12, 0, 'triangle', 0.1); },
        open: function () { seq([330, 494, 659], 0.05, 0.075); },
        close: function () { chip(660, 330, 0.16, 0.08); },
        bark: function () { woof(0, 1); woof(0.2, 1.08); },
        brew: function () { for (var i = 0; i < 18; i++) noise(0.07, 600 + Math.random() * 900, 0.05, i * 0.09 + Math.random() * 0.04, 6); seq([784, 1047], 0.09, 0.08, 1.8, 'square', 0.1); },
        switchClick: function () { noise(0.03, 3000, 0.12, 0, 1); chip(220, 160, 0.05, 0.07); },
        thunder: function () { noise(1.8, 70, 0.4, 0.15, 0.6); noise(1.2, 140, 0.18, 0.3, 0.8); },
        door: function () { seq([196, 147], 0.1, 0.09, 0, 'square', 0.08); noise(0.2, 500, 0.04, 0.05, 1.5); },
        blip: function (f) { chip(f || 880, (f || 880) * 0.85, 0.06, 0.07); },
        bad: function () { seq([220, 165, 110], 0.08, 0.1, 0, 'sawtooth', 0.06); },
        win: function () { seq([523, 659, 784, 1047, 784, 1047, 1319], 0.09, 0.09, 0, 'square', 0.25); seq([131, 165, 196, 262], 0.16, 0.12, 0, 'triangle', 0.2); },
        sheet: function () { seq([392, 523], 0.06, 0.06); }
    };
})();
