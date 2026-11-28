// The observation window, drawn in one pass. Back to front: the sky plate
// (moon, mist, stars) with slow dusty aurora and mist streams over it; the
// faint tentacle, which is only ever more mist; the planet plate mapped onto
// a turning sphere, its fissure breathing; the glass (reflections, dust,
// smudges and, rarely, someone who is not there); the cabin plate relit by
// its own lamps and the room's light; the radar; dust in the lamp light; and
// finally the film: fade, grain, weave and vignette.
//
// All positions are in scene pixels: the 2048x1152 space the plates share.

export const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

export const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec2 uRes;
uniform vec3 uFit;        // render px per scene px, offset x, offset y
uniform float uTime;
uniform float uFrame;
uniform vec2 uWeave;
uniform float uFlicker;
uniform sampler2D tCabin;
uniform sampler2D tCabinFx;
uniform sampler2D tSky;
uniform sampler2D tPlanet;
uniform sampler2D tPlanetFx;
uniform sampler2D tNoise;
uniform vec3 uPl;         // planet centre (scene px) and radius
uniform vec4 uPlate;      // plate circle centre, radius, in planet-texture px; w = spin
uniform vec2 uPlateSize;
uniform float uFis;       // fissure strength
uniform vec3 uTint;       // room light
uniform vec3 uStrip;      // ceiling strip colour * level
uniform float uMood;      // 0 stable .. 1 critical
uniform vec3 uT[16];      // tentacle points (x, y, s), two tentacles of 8
uniform vec4 uTBox;       // bounds of both
uniform vec3 uTent;       // strength of each tentacle, scatter
uniform vec4 uAnom;       // moon wrong, figure, star out, lamps dying
uniform vec2 uStar;       // the star that goes out
uniform float uRadar;     // sweep angle
uniform vec4 uBlip;       // radar contact: x, y (screen units), strength, ghost
uniform float uDim;       // 0 full, 1 nearly gone
uniform float uGrain;
uniform vec2 uGrainOff;
uniform float uSkyY;
uniform sampler2D tRadar;
uniform vec2 uRadarMix;  // x: the screen's other shows, y: the sweep

const vec2 PLATE = vec2(2048.0, 1152.0);
const vec2 MOON = vec2(338.0, 352.0);
const float MOON_R = 84.0;
const vec4 RADAR = vec4(138.0, 793.0, 398.0, 940.0);
const float SILL = 944.0;

float n2(vec2 p) { return texture2D(tNoise, p / 256.0).r; }
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * n2(p);
    p = p * 2.03 + vec2(17.1, 9.3);
    a *= 0.5;
  }
  return v / 0.9375;
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

vec3 sky(vec2 sp) {
  vec2 d = sp - MOON;
  vec3 c = texture2D(tSky, sp / PLATE).rgb;
  float md = length(d);
  if (uAnom.x > 0.0 && md < MOON_R + 6.0) {
    // The moon, for a moment, lit from the wrong side.
    vec3 m = texture2D(tSky, (MOON + vec2(-d.x, d.y)) / PLATE).rgb;
    c = mix(c, m, uAnom.x * smoothstep(MOON_R + 6.0, MOON_R - 4.0, md));
  }
  return c;
}

// Distance to each tentacle (8 points each), with how far along it the closest point is.
vec4 tentacles(vec2 p) {
  vec4 r = vec4(1e5, 0.0, 1e5, 0.0);
  for (int i = 0; i < 15; i++) {
    if (i == 7) continue;
    vec3 a = uT[i];
    vec3 b = uT[i + 1];
    vec2 ab = b.xy - a.xy;
    float h = clamp(dot(p - a.xy, ab) / max(dot(ab, ab), 1e-3), 0.0, 1.0);
    float d = length(p - a.xy - ab * h);
    float s = mix(a.z, b.z, h);
    if (i < 7) {
      if (d < r.x) r.xy = vec2(d, s);
    } else if (d < r.z) r.zw = vec2(d, s);
  }
  return r;
}

float tentacleMist(vec2 p, vec2 ds, float strength, float t) {
  if (strength <= 0.001) return 0.0;
  float w = mix(44.0, 3.0, pow(ds.y, 0.65));
  float core = smoothstep(w * 1.9, 0.0, ds.x);
  if (core <= 0.0) return 0.0;
  // It is made of mist: streaks running along it, breaking apart when scattered.
  float flow = fbm(vec2(ds.y * 22.0 - t * 0.35, ds.x * 0.05) + p * 0.004);
  float grain = fbm(p * 0.035 + vec2(t * 0.02, 0.0));
  float body = core * mix(0.55, 1.15, flow) * smoothstep(0.15 + uTent.z * 0.5, 0.75, grain + 0.35 - uTent.z * 0.2);
  // The faintest knots along it, read or imagined.
  float knots = smoothstep(0.75, 1.0, sin(ds.y * 70.0) * 0.5 + 0.5) * smoothstep(w, w * 0.4, ds.x) * 0.12;
  return (body + knots * core) * strength * smoothstep(1.0, 0.86, ds.y);
}

void main() {
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 sp = (px - uFit.yz) / uFit.x + uWeave;
  vec2 uv = sp / PLATE;
  float t = uTime;

  vec4 cab = texture2D(tCabin, uv);
  float glass = 1.0 - cab.a;
  vec3 view = vec3(0.0);

  if (glass > 0.002) {
    // --- Beyond the glass.
    vec2 par = sp + vec2(sin(t * 0.011) * 6.0, cos(t * 0.008) * 3.0 + uSkyY);
    view = sky(par);
    float high = 1.0 - smoothstep(150.0, 900.0, sp.y);
    // Aurora: dusty bands of light, slowly folding.
    vec2 ap = vec2(sp.x * 0.0011 + t * 0.0035, sp.y * 0.0042 - t * 0.002);
    float a1 = fbm(ap * 3.0 + vec2(fbm(ap * 2.0 + t * 0.003) * 1.6, 0.0));
    float band = smoothstep(0.52, 0.78, a1) * high;
    float hue = fbm(ap * 1.3 + 40.0);
    vec3 rose = vec3(0.62, 0.30, 0.38);
    vec3 amber = vec3(0.70, 0.45, 0.24);
    vec3 teal = vec3(0.22, 0.42, 0.46);
    vec3 blood = vec3(0.70, 0.16, 0.12);
    vec3 ac = mix(mix(teal, rose, smoothstep(0.35, 0.6, hue)), amber, smoothstep(0.6, 0.8, hue));
    ac = mix(ac, blood, smoothstep(0.5, 1.0, uMood) * 0.7);
    float bloom = 0.75 + 0.25 * sin(t * 0.05 + hue * 4.0);
    view += ac * band * (0.15 + 0.07 * uMood) * bloom;
    // Mist streams.
    vec2 mp = sp * 0.0016 + vec2(t * 0.004, -t * 0.0015);
    float warp = fbm(mp * 2.0 + 7.0);
    float stream = 1.0 - abs(fbm(mp + vec2(warp * 1.4, warp * 0.6)) * 2.0 - 1.0);
    stream = pow(stream, 6.0);
    vec3 mistCol = mix(vec3(0.56, 0.50, 0.56), vec3(0.72, 0.42, 0.58), smoothstep(0.4, 0.7, warp));
    view += mistCol * stream * (0.075 + 0.04 * uMood);
    // Stars that breathe, and one that will go out.
    vec2 cell = floor(sp / 26.0);
    float h = hash(cell);
    if (h > 0.86) {
      vec2 sc = (cell + vec2(hash(cell + 3.1), hash(cell + 7.7))) * 26.0;
      float tw = 0.55 + 0.45 * sin(t * (0.6 + h * 1.7) + h * 40.0);
      view += vec3(0.85, 0.82, 0.9) * exp(-dot(sp - sc, sp - sc) / 1.6) * tw * (h - 0.86) * 5.0 * high;
    }
    view += vec3(0.95, 0.9, 1.0) * exp(-dot(sp - uStar, sp - uStar) / 2.2) * 0.75 * (1.0 - uAnom.z);
    // The tentacle, behind the planet. Only mist.
    if (sp.x > uTBox.x && sp.x < uTBox.z && sp.y > uTBox.y && sp.y < uTBox.w) {
      vec4 td = tentacles(sp);
      float tm = tentacleMist(sp, td.xy, uTent.x, t) + tentacleMist(sp, td.zw, uTent.y, t);
      view += vec3(0.62, 0.55, 0.6) * tm * 0.22;
      view *= 1.0 - tm * 0.035;
    }

    // --- The planet.
    vec2 q = (sp - uPl.xy) / uPl.z;
    float d = length(q);
    float cov = clamp((1.0 - d) * uPl.z * uFit.x + 0.5, 0.0, 1.0);
    vec2 hp = uPlate.xy + q * uPlate.z;
    if (d > 1.0 && d < 1.06) {
      // The halo above the limb comes straight from the plate (light on black).
      view += texture2D(tPlanet, hp / uPlateSize).rgb * (1.0 + uFis * 0.08);
    }
    if (cov > 0.0) {
      float z = sqrt(max(0.0, 1.0 - d * d));
      // Turn about an axis tilted across the face.
      float sn = sin(uPlate.w);
      float cs = cos(uPlate.w);
      vec3 n = vec3(q, z);
      vec3 r = vec3(n.x * cs + n.z * sn, n.y, -n.x * sn + n.z * cs);
      if (r.z < 0.0) r.xy = normalize(r.xy);
      vec2 pp = uPlate.xy + r.xy * uPlate.z;
      vec2 puv = pp / uPlateSize;
      vec3 pc = texture2D(tPlanet, puv).rgb;
      // Ash drifting over the face, so it never stops turning.
      float lon = atan(n.x, n.z) + t * 0.0025;
      float ash = fbm(vec2(lon * 90.0, n.y * 160.0));
      pc *= 0.9 + 0.22 * ash;
      vec2 f = texture2D(tPlanetFx, puv).rg;
      float pulse = 0.72 + 0.28 * sin(t * 0.21 + fbm(pp * 0.01 + t * 0.03) * 5.0);
      float flow = fbm(pp * 0.02 - vec2(t * 0.05, t * 0.02));
      float glow = (f.r * 1.15 + f.g * 0.5) * uFis * pulse * (0.6 + 0.8 * flow);
      vec3 gc = mix(vec3(1.0, 0.42, 0.16), vec3(1.0, 0.18, 0.08), uMood * 0.6);
      pc += gc * glow * 0.8;
      // The plate's own limb is light on black: add it near the edge, replace it inside.
      float solid = smoothstep(1.0, 0.972, d);
      view = mix(view, mix(view + pc, pc, solid), cov);
    }

    // --- The glass.
    float lampGlow = texture2D(tCabinFx, uv).b;
    float dust = smoothstep(0.82, 0.98, n2(sp * 1.7)) * smoothstep(0.4, 0.9, n2(sp * 0.05));
    float smudge = fbm(sp * 0.006 + 3.0);
    vec3 lampCol = uStrip;
    view += lampCol * (smudge * 0.025 + dust * 0.14) * (0.25 + lampGlow * 2.0);
    // The console and sill, faintly mirrored in the bottom of the glass.
    if (sp.y < SILL && sp.y > SILL - 300.0) {
      vec3 refl = texture2D(tCabin, vec2(sp.x, 2.0 * SILL - sp.y + 20.0) / PLATE).rgb * uTint;
      view += refl * 0.07 * exp(-(SILL - sp.y) / 120.0);
    }
    // The ceiling strip, reflected as a long soft smear.
    vec2 rs = (sp - vec2(1050.0, 175.0)) / vec2(260.0, 26.0);
    view += lampCol * exp(-dot(rs, rs)) * 0.07 * (0.6 + 0.4 * smudge);
    // Someone sitting in the chair behind you. Only in the glass.
    if (uAnom.y > 0.0) {
      vec2 hd = (sp - vec2(612.0, 846.0)) / vec2(40.0, 52.0);
      vec2 sh = (sp - vec2(606.0, 952.0)) / vec2(150.0, 72.0);
      float fig = max(smoothstep(1.0, 0.75, length(hd)), smoothstep(1.0, 0.8, length(sh)));
      float rim = smoothstep(0.75, 1.0, length(hd)) * smoothstep(1.1, 0.95, length(hd)) * step(0.0, hd.x);
      view = mix(view, view * 0.5, fig * uAnom.y * 0.55);
      view += vec3(0.6, 0.35, 0.18) * rim * uAnom.y * 0.08;
    }
  }

  // --- The cabin, relit.
  vec3 fx = texture2D(tCabinFx, uv).rgb;
  vec3 base = cab.rgb;
  float lamp = fx.r;
  float cons = fx.g;
  vec3 lit = base * uTint;
  // Ceiling strip and sill glow.
  float stripLevel = 1.0 - uAnom.w * 0.85;
  lit = mix(lit, base * uStrip * stripLevel, lamp);
  // Console lamps, each with a life of its own: mostly amber, some red, some blue.
  vec2 lc = floor(sp / vec2(46.0, 30.0));
  float lh = hash(lc);
  vec3 lcCol = lh < 0.62 ? vec3(1.05, 0.78, 0.5) : (lh < 0.82 ? vec3(1.15, 0.38, 0.3) : vec3(0.45, 0.7, 1.25));
  float life = 0.55 + 0.45 * smoothstep(-0.2, 0.6, sin(t * (0.13 + lh * 0.5) + lh * 31.0));
  life *= 1.0 - uAnom.w * 0.9;
  vec3 consCol = mix(lcCol, vec3(1.2, 0.3, 0.25), smoothstep(0.75, 1.0, uMood) * step(lh, 0.62));
  lit = mix(lit, base * consCol * (0.55 + life * 0.7) * 1.05, cons);
  // The lamps' glow on the metal around them.
  lit += (uStrip * 0.16 * stripLevel + vec3(0.06, 0.04, 0.02)) * fx.b;
  // A cold instrument light that drifts across the left wall; the planet's ember light on the right.
  float edge = smoothstep(0.25, 0.75, dot(base, vec3(0.33)) * 2.0);
  lit += vec3(0.08, 0.14, 0.24) * edge * smoothstep(700.0, 0.0, sp.x) * (0.5 + 0.5 * sin(t * 0.07)) * (0.6 + uMood * 0.4);
  lit += vec3(0.22, 0.08, 0.03) * edge * smoothstep(600.0, 2048.0, sp.x) * uFis * 0.25;

  // --- The radar.
  if (sp.x > RADAR.x - 40.0 && sp.x < RADAR.z + 40.0 && sp.y > RADAR.y - 40.0 && sp.y < RADAR.w + 40.0) {
    vec2 rq = (sp - RADAR.xy) / (RADAR.zw - RADAR.xy);
    vec3 phos = vec3(0.42, 1.0, 0.55);
    if (rq.x > 0.0 && rq.x < 1.0 && rq.y > 0.0 && rq.y < 1.0) {
      vec2 c = (rq - vec2(0.5, 0.52)) * vec2(1.77, 1.0);
      float rr = length(c) / 0.44;
      float ang = atan(c.y, c.x);
      float diff = mod(uRadar - ang, 6.2831853);
      float trail = exp(-diff * 2.6) * step(rr, 1.0);
      float rings = (smoothstep(0.012, 0.0, abs(rr - 0.34)) + smoothstep(0.012, 0.0, abs(rr - 0.67)) + smoothstep(0.016, 0.0, abs(rr - 1.0))) * 0.35;
      float cross = (smoothstep(0.004, 0.0, abs(c.x)) + smoothstep(0.004, 0.0, abs(c.y))) * step(rr, 1.0) * 0.25;
      // Ground clutter that lights as the beam passes.
      vec2 bc = floor(rq * vec2(48.0, 28.0));
      float bh = hash(bc + 5.0);
      float clutter = step(0.965, bh) * step(rr, 0.95) * exp(-diff * 1.1) * 0.8;
      // The contact.
      vec2 bp = (uBlip.xy - vec2(0.5, 0.52)) * vec2(1.77, 1.0);
      float bAng = atan(bp.y, bp.x);
      float bDiff = mod(uRadar - bAng, 6.2831853);
      float blip = exp(-dot(c - bp, c - bp) / 0.0009) * exp(-bDiff * 0.9) * uBlip.z * 1.6;
      float scan = 0.82 + 0.18 * sin(rq.y * 150.0);
      float screenV = smoothstep(0.0, 0.08, rq.x) * smoothstep(1.0, 0.92, rq.x) * smoothstep(0.0, 0.1, rq.y) * smoothstep(1.0, 0.9, rq.y);
      float shown = texture2D(tRadar, rq).r;
      float e = ((rings + cross + trail * 0.55 + clutter) * uRadarMix.y + blip + shown * uRadarMix.x * 1.1) * scan * screenV;
      lit = lit * (1.0 - 0.45 * screenV) + phos * e * 0.75 + phos * 0.035 * screenV;
    } else {
      // Its light spilling on the console.
      vec2 o = max(RADAR.xy - sp, sp - RADAR.zw);
      float dd = length(max(o, 0.0));
      lit += phos * 0.06 * exp(-dd / 16.0) * cab.a;
    }
  }

  vec3 col = mix(view, lit, cab.a);

  // --- Dust drifting in the lamp light.
  vec2 mc = floor((sp + vec2(t * 3.0, -t * 1.5)) / 38.0);
  float mh = hash(mc);
  if (mh > 0.8) {
    vec2 mp2 = (mc + vec2(0.5 + 0.35 * sin(t * 0.3 + mh * 20.0), 0.5 + 0.35 * cos(t * 0.23 + mh * 13.0))) * 38.0 - vec2(t * 3.0, -t * 1.5);
    float beam = smoothstep(700.0, 60.0, sp.y) * smoothstep(520.0, 0.0, abs(sp.x - 1050.0)) + fx.b * 0.6;
    col += uStrip * exp(-dot(sp - mp2, sp - mp2) / 3.0) * beam * 0.18;
  }

  // --- The film.
  col *= 1.0 + uFlicker;
  float l = dot(col, vec3(0.3, 0.59, 0.11));
  col = mix(col, vec3(l), 0.08);
  col = col * vec3(0.93, 0.9, 0.9) + vec3(0.032, 0.024, 0.03);
  vec2 sv = px / uRes - 0.5;
  col *= 1.0 - 0.42 * pow(length(sv * vec2(1.0, 0.8)) * 1.25, 2.6);
  float g = texture2D(tNoise, (px + uGrainOff) / 256.0).g + texture2D(tNoise, (px * 1.37 + uGrainOff.yx) / 256.0).b - 1.0;
  col += g * uGrain * (0.6 + 0.4 * (1.0 - l));
  // Dimmed for screens that are not the window.
  float dl = dot(col, vec3(0.3, 0.59, 0.11));
  col = mix(col, vec3(dl) * vec3(1.0, 0.92, 0.85), uDim * 0.45) * (1.0 - uDim * 0.72);
  gl_FragColor = vec4(col, 1.0);
}
`;
