// Web Audio voices for the procedural demo music. Each voice is a short-lived
// node graph that connects to a per-playback "bus" ({ dry, rev, del }), so a
// pause or seek can silence everything already scheduled.

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

function noiseBuffer(ctx, seconds) {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

export function impulseResponse(ctx, seconds = 2.4, decay = 3.2) {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
  }
  return buffer;
}

export function createInstruments(ctx) {
  const noise = noiseBuffer(ctx, 2);

  const gain = (value = 0) => {
    const g = ctx.createGain();
    g.gain.value = value;
    return g;
  };

  function filter(type, frequency, q = 0.7) {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = frequency;
    f.Q.value = q;
    return f;
  }

  function osc(type, freq, t, stop) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.start(t);
    o.stop(stop);
    return o;
  }

  function noiseSource(t, stop) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    src.start(t, Math.random() * 1.5);
    src.stop(stop);
    return src;
  }

  /** Percussive envelope: quick attack, exponential decay. */
  function perc(g, t, peak, decay, attack = 0.003) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  function sends(node, bus, rev = 0, del = 0) {
    node.connect(bus.dry);
    if (rev) {
      const r = gain(rev);
      node.connect(r);
      r.connect(bus.rev);
    }
    if (del) {
      const d = gain(del);
      node.connect(d);
      d.connect(bus.del);
    }
  }

  const voices = {
    kick(bus, t, e) {
      const g = gain();
      const o = osc('sine', 150, t, t + 0.5);
      o.frequency.exponentialRampToValueAtTime(46, t + 0.13);
      perc(g, t, e.vel * 0.95, 0.42, 0.004);
      o.connect(g);
      g.connect(bus.dry);
    },

    snare(bus, t, e) {
      const decay = e.big ? 0.32 : e.soft ? 0.16 : 0.2;
      const n = noiseSource(t, t + decay + 0.05);
      const bp = filter('bandpass', e.soft ? 1500 : 2000, 0.7);
      const hp = filter('highpass', 700);
      const g = gain();
      perc(g, t, e.vel * (e.soft ? 0.32 : 0.42), decay);
      n.connect(hp).connect(bp).connect(g);
      sends(g, bus, e.big ? 0.45 : 0.18);
      const body = osc('triangle', 190, t, t + 0.15);
      const bg = gain();
      perc(bg, t, e.vel * 0.22, 0.11);
      body.connect(bg);
      bg.connect(bus.dry);
    },

    clap(bus, t, e) {
      const n = noiseSource(t, t + 0.3);
      const bp = filter('bandpass', 1400, 1.1);
      const g = gain();
      g.gain.setValueAtTime(0.0001, t);
      for (let i = 0; i < 3; i++) {
        const at = t + i * 0.011;
        g.gain.setValueAtTime(e.vel * 0.38, at);
        g.gain.exponentialRampToValueAtTime(0.02, at + 0.009);
      }
      g.gain.setValueAtTime(e.vel * 0.34, t + 0.033);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      n.connect(bp).connect(g);
      sends(g, bus, 0.32);
    },

    hat(bus, t, e) {
      const n = noiseSource(t, t + 0.08);
      const hp = filter('highpass', 7200);
      const g = gain();
      perc(g, t, e.vel * 0.2, 0.045, 0.002);
      n.connect(hp).connect(g);
      g.connect(bus.dry);
    },

    openhat(bus, t, e) {
      const n = noiseSource(t, t + 0.34);
      const hp = filter('highpass', 6800);
      const g = gain();
      perc(g, t, e.vel * 0.18, 0.28, 0.004);
      n.connect(hp).connect(g);
      sends(g, bus, 0.12);
    },

    shaker(bus, t, e) {
      const n = noiseSource(t, t + 0.1);
      const bp = filter('bandpass', 6000, 1.4);
      const g = gain();
      perc(g, t, e.vel * 0.11, 0.055, 0.012);
      n.connect(bp).connect(g);
      g.connect(bus.dry);
    },

    rim(bus, t, e) {
      const o = osc('triangle', 1650, t, t + 0.06);
      const g = gain();
      perc(g, t, e.vel * 0.16, 0.035, 0.001);
      o.connect(g);
      sends(g, bus, 0.1);
    },

    conga(bus, t, e) {
      const f = e.note === 1 ? 310 : 205;
      const o = osc('sine', f * 1.25, t, t + 0.32);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.03);
      const g = gain();
      perc(g, t, e.vel * 0.4, 0.24, 0.002);
      o.connect(g);
      sends(g, bus, 0.15);
    },

    crash(bus, t, e) {
      const n = noiseSource(t, t + 1.8);
      const hp = filter('highpass', 4000);
      const g = gain();
      perc(g, t, e.vel * 0.14, 1.6, 0.003);
      n.connect(hp).connect(g);
      sends(g, bus, 0.4);
    },

    riser(bus, t, e, plan) {
      const length = (e.dur || 16) * plan.stepDur;
      const n = noiseSource(t, t + length + 0.05);
      const bp = filter('bandpass', 300, 2);
      bp.frequency.setValueAtTime(300, t);
      bp.frequency.exponentialRampToValueAtTime(6000, t + length);
      const g = gain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(e.vel * 0.1, t + length * 0.95);
      g.gain.exponentialRampToValueAtTime(0.0001, t + length);
      n.connect(bp).connect(g);
      sends(g, bus, 0.3);
    },

    bass(bus, t, e, plan) {
      const length = e.dur * plan.stepDur * 0.95;
      const end = t + length;
      const f = mtof(e.note);
      const g = gain();
      const peak = e.vel * (e.wave === 'sawtooth' ? 0.3 : e.wave === 'triangle' ? 0.42 : 0.5);
      const attack = e.long ? 0.15 : 0.006;
      const release = e.long ? 0.5 : 0.06;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + attack);
      g.gain.setValueAtTime(peak * 0.85, Math.max(t + attack, end - release));
      g.gain.exponentialRampToValueAtTime(0.0001, end + release);
      const o = osc(e.wave || 'sine', f, t, end + release + 0.05);
      if (e.filter) {
        const lp = filter('lowpass', 1200, 5);
        lp.frequency.setValueAtTime(1200, t);
        lp.frequency.exponentialRampToValueAtTime(380, t + 0.16);
        o.connect(lp).connect(g);
      } else {
        o.connect(g);
        if (e.wave === 'sine') {
          // Second harmonic keeps the bass audible on phone and laptop speakers.
          const h2 = osc('sine', f * 2, t, end + release + 0.05);
          const hg = gain(0.18);
          h2.connect(hg).connect(g);
        }
      }
      g.connect(bus.dry);
    },

    pad(bus, t, e, plan) {
      const length = e.dur * plan.stepDur;
      const attack = Math.min(0.45, length / 3);
      const end = t + length;
      const lp = filter('lowpass', e.bright ? 2300 : 1400, 0.3);
      const g = gain();
      const peak = e.vel * 0.045;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + attack);
      g.gain.setValueAtTime(peak, Math.max(t + attack, end - 0.05));
      g.gain.exponentialRampToValueAtTime(0.0001, end + 0.7);
      for (const note of e.notes) {
        for (const detune of [-8, 8]) {
          const o = osc('sawtooth', mtof(note), t, end + 0.8);
          o.detune.value = detune;
          o.connect(lp);
        }
      }
      lp.connect(g);
      sends(g, bus, 0.5);
    },

    keys(bus, t, e, plan) {
      const length = e.dur * plan.stepDur;
      const end = t + length;
      const lp = filter('lowpass', 2800, 0.4);
      const g = gain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(e.vel * 0.1, t + 0.006);
      g.gain.exponentialRampToValueAtTime(e.vel * 0.025, t + Math.min(1.4, length));
      g.gain.setTargetAtTime(0.0001, end, 0.12);
      for (const note of e.notes) {
        const f = mtof(note);
        osc('sine', f, t, end + 0.8).connect(lp);
        const o2 = osc('sine', f * 2.003, t, end + 0.8);
        const g2 = gain(0.22);
        o2.connect(g2).connect(lp);
      }
      lp.connect(g);
      sends(g, bus, 0.3);
    },

    stab(bus, t, e) {
      const lp = filter('lowpass', 3000, 1.5);
      lp.frequency.setValueAtTime(3000, t);
      lp.frequency.exponentialRampToValueAtTime(520, t + 0.22);
      const g = gain();
      perc(g, t, e.vel * 0.05, 0.3, 0.004);
      for (const note of e.notes) {
        const o = osc('sawtooth', mtof(note), t, t + 0.4);
        o.detune.value = 5;
        o.connect(lp);
      }
      lp.connect(g);
      sends(g, bus, 0.3, 0.25);
    },

    pluck(bus, t, e) {
      const f = mtof(e.note);
      const lp = filter('lowpass', 2800, 1);
      lp.frequency.setValueAtTime(2800, t);
      lp.frequency.exponentialRampToValueAtTime(620, t + 0.28);
      const g = gain();
      perc(g, t, e.vel * 0.13, 0.45, 0.003);
      osc('triangle', f, t, t + 0.6).connect(lp);
      const sq = osc('square', f, t, t + 0.6);
      const sg = gain(0.22);
      sq.connect(sg).connect(lp);
      lp.connect(g);
      sends(g, bus, 0.25, 0.3);
    },

    arp(bus, t, e) {
      const lp = filter('lowpass', 2100, 3.5);
      const g = gain();
      perc(g, t, e.vel * 0.055, 0.19, 0.003);
      osc('sawtooth', mtof(e.note), t, t + 0.3).connect(lp);
      lp.connect(g);
      sends(g, bus, 0.15, 0.28);
    },

    guitar(bus, t, e) {
      const f = mtof(e.note);
      const bp = filter('bandpass', 1400, 0.8);
      const g = gain();
      perc(g, t, e.vel * 0.17, 0.17, 0.002);
      osc('triangle', f, t, t + 0.25).connect(bp);
      const o2 = osc('sawtooth', f * 2, t, t + 0.25);
      const g2 = gain(0.08);
      o2.connect(g2).connect(bp);
      bp.connect(g);
      sends(g, bus, 0.15);
    },

    bell(bus, t, e) {
      const f = mtof(e.note);
      const g = gain();
      perc(g, t, e.vel * 0.1, 2.6, 0.004);
      osc('sine', f, t, t + 2.8).connect(g);
      const o2 = osc('sine', f * 2.756, t, t + 1.6);
      const g2 = gain(0.25);
      o2.connect(g2).connect(g);
      sends(g, bus, 0.6, 0.35);
    },
  };

  /** Continuous vinyl hiss + crackle bed for lo-fi tracks. Returns the source to stop. */
  function vinyl(bus, t) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const bp = filter('bandpass', 2800, 0.5);
    const g = gain(0.012);
    src.connect(bp).connect(g);
    g.connect(bus.dry);
    src.start(t);
    return src;
  }

  return {
    play(event, time, bus, plan) {
      const voice = voices[event.inst];
      if (!voice || !bus) return;
      try {
        voice(bus, time, event, plan);
      } catch (err) {
        console.warn('[instruments]', event.inst, err);
      }
    },
    vinyl,
  };
}
