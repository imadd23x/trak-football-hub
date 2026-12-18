// TRAK-887: the premium badge pin, copied as it is from Badges.pen's "Trak Player Badges · Premium" page
// (pin-turntable-chrome.glsl, attached to TRAK-887). Pen fills @resolution and @time itself; here badge-pin.ts sets
// every uniform. The @label comments are only for Pen.
/** @resolution */
uniform vec2 u_resolution;
/** @time */
uniform float u_time;
/** @label Badge Artwork */
uniform sampler2D u_badge;
/**
 * @label Turn Duration (seconds)
 * @default 10
 * @range 4, 24
 */
uniform float u_cycle;
/**
 * @label Turn Offset
 * @default 0
 * @range 0, 1
 */
uniform float u_phase;
/**
 * @label Live Rotation
 * @default 1
 * @range 0, 1
 */
uniform float u_motion;
/**
 * @label Enamel Polish
 * @default 0.7
 * @range 0, 1
 */
uniform float u_polish;
/**
 * @label Metal Thickness
 * @default 0.032
 * @range 0.012, 0.06
 */
uniform float u_depth;
/**
 * @label Edge Metal
 * @color
 * @default #D8AE72
 */
uniform vec3 u_metal;
/**
 * @label Earned Date (year, month, day)
 */
uniform vec3 u_earnedDate;
/** @label Engraving Type */
uniform sampler2D u_dateGlyphs;
/**
 * @label Viewing Angle (turns)
 * @default 0
 * @range 0, 1
 */
uniform float u_pose;
/**
 * @label Chromatic Finish
 * @default 0
 * @range 0, 1
 */
uniform float u_chroma;


/**
 * @label Chrome Rim Width
 * @default 0.034
 * @range 0.01, 0.08
 */
uniform float u_rim;
/**
 * @label Chrome Brightness
 * @default 1.13
 * @range 0, 2
 */
uniform float u_chromeMetal;
/**
 * @label Chrome Dispersion
 * @default 0.8
 * @range 0, 2
 */
uniform float u_dispersion;
/**
 * @label Liquid Texture
 * @default 1.45
 * @range 0, 2
 */
uniform float u_liquid;
/**
 * @label Liquid Speed
 * @default 0.65
 * @range 0, 1
 */
uniform float u_flow;
/**
 * @label Tier Metal Tint
 * @default 0.22
 * @range 0, 1
 */
uniform float u_tint;

vec3 chromeKey(float k) {
    k = mod(k, 24.0);
    if (k < 0.5) return vec3(182, 110, 39);
    if (k < 1.5) return vec3(42, 22, 16);
    if (k < 2.5) return vec3(22, 14, 31);
    if (k < 3.5) return vec3(27, 51, 109);
    if (k < 4.5) return vec3(94, 146, 212);
    if (k < 5.5) return vec3(228, 249, 254);
    if (k < 6.5) return vec3(251, 255, 254);
    if (k < 7.5) return vec3(255, 255, 255);
    if (k < 8.5) return vec3(255, 255, 254);
    if (k < 9.5) return vec3(254, 250, 243);
    if (k < 10.5) return vec3(227, 217, 209);
    if (k < 11.5) return vec3(202, 176, 172);
    if (k < 12.5) return vec3(111, 82, 47);
    if (k < 13.5) return vec3(104, 85, 157);
    if (k < 14.5) return vec3(203, 182, 110);
    if (k < 15.5) return vec3(142, 84, 38);
    if (k < 16.5) return vec3(49, 28, 24);
    if (k < 17.5) return vec3(21, 30, 59);
    if (k < 18.5) return vec3(40, 98, 133);
    if (k < 19.5) return vec3(134, 151, 232);
    if (k < 20.5) return vec3(217, 241, 220);
    if (k < 21.5) return vec3(228, 158, 184);
    if (k < 22.5) return vec3(176, 251, 255);
    return vec3(255, 252, 171);
}

vec3 chromePalette(float a) {
    float k = (a + 3.14159265) * 3.81971863;
    return mix(chromeKey(floor(k)), chromeKey(floor(k) + 1.0), smoothstep(0.0, 1.0, fract(k))) / 255.0;
}

vec3 liquidChrome(float a, float d, float t) {
    float ripple = sin(6.0 * a - 2.7 * t + 1.1 * sin(3.0 * a + t));
    float reflection = a + 0.035 * u_liquid * sin(4.0 * a - 1.7 * t);
    float split = 0.018 * u_dispersion * sin(d * 0.85);
    vec3 env = vec3(chromePalette(reflection + split).r, chromePalette(reflection).g, chromePalette(reflection - split).b);
    float bevel = 1.20 + 0.35 * smoothstep(0.0, 3.0, d);
    float brightness = 0.90 + 0.10 * u_liquid * ripple;
    vec3 metal = env * bevel * brightness;
    metal += env * exp(-pow((d - 2.0 - 0.9 * u_liquid * ripple) / 0.65, 2.0)) * 0.22;
    vec3 chrome = min(metal * u_chromeMetal, vec3(1.0));
    return mix(chrome, min(chrome * u_metal * 1.3, vec3(1.0)), u_tint);
}

const float TAU = 6.28318530718;
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);

vec4 pin(vec2 uv) {
    vec2 mask = step(vec2(0.0), uv) * step(uv, vec2(1.0));
    return texture2D(u_badge, clamp(uv, 0.0, 1.0)) * mask.x * mask.y;
}

float luminance(vec4 sampleColor) {
    return dot(sampleColor.rgb, LUMA);
}

float strip(float offset, float width) {
    return exp(-pow(offset / width, 2.0));
}

float dateDigit(float index) {
    if (index < 4.0) return mod(floor(u_earnedDate.x / pow(10.0, 3.0 - index)), 10.0);
    if (index < 7.0) return mod(floor(u_earnedDate.y / pow(10.0, 6.0 - index)), 10.0);
    return mod(floor(u_earnedDate.z / pow(10.0, 9.0 - index)), 10.0);
}

float dateMark(vec2 uv) {
    if (u_earnedDate.x < 1000.0) return 0.0;
    vec2 dateUv = (uv - vec2(0.252, 0.531)) / vec2(0.050, 0.133);
    if (dateUv.x < 0.0 || dateUv.x >= 10.0 || dateUv.y < 0.0 || dateUv.y >= 1.0) return 0.0;
    float index = floor(dateUv.x);
    float glyph = index == 4.0 || index == 7.0 ? 10.0 : dateDigit(index);
    vec2 atlasUv = vec2((glyph + fract(dateUv.x)) / 11.0, dateUv.y);
    return texture2D(u_dateGlyphs, atlasUv).a;
}


float rimDistance(vec2 uv) {
    float best = u_rim;
    bool nearEdge = false;
    for (int i = 0; i < 8; i++) {
        float ang = (float(i) + 0.5) * 0.785398;
        if (pin(uv + vec2(cos(ang), sin(ang)) * u_rim).a < 0.5) nearEdge = true;
    }
    if (!nearEdge) return best;
    float centre = pin(uv).a;
    float stepSize = u_rim * 0.25;
    for (int i = 0; i < 12; i++) {
        float ang = float(i) * 0.523599;
        vec2 dir = vec2(cos(ang), sin(ang));
        float prev = centre;
        for (int j = 1; j <= 4; j++) {
            float r = stepSize * float(j);
            float a = pin(uv + dir * r).a;
            if (a < 0.5) {
                best = min(best, r - stepSize + stepSize * clamp((prev - 0.5) / max(prev - a, 0.001), 0.0, 1.0));
                break;
            }
            prev = a;
        }
    }
    return best;
}

vec3 chromatic(float phase) {
    return 0.62 + 0.35 * cos(TAU * (phase + vec3(0.02, 0.39, 0.66)));
}

vec3 frontFinish(vec2 uv, vec4 face, float light, float angle) {
    vec3 original = clamp(face.rgb / max(face.a, 0.004), 0.0, 1.0);
    vec2 grain = vec2(0.007, 0.0);
    float dx = luminance(pin(uv + grain)) - luminance(pin(uv - grain));
    float dy = luminance(pin(uv + grain.yx)) - luminance(pin(uv - grain.yx));
    float bevel = clamp(-dx * 1.05 + dy * 0.66, 0.0, 0.62);
    float chroma = max(max(original.r, original.g), original.b) - min(min(original.r, original.g), original.b);
    float metalResponse = smoothstep(0.33, 0.9, dot(original, LUMA)) * (1.0 - 0.65 * chroma);
    float sweep = strip(uv.x + 0.46 * uv.y - light, 0.115);
    float broad = strip(uv.x + 0.38 * uv.y - light + 0.19, 0.29);
    float shade = 0.90 + 0.12 * abs(cos(angle)) + 0.045 * (uv.y - uv.x);
    float band = clamp(0.08 + uv.x * 0.61 + uv.y * 0.29 + 0.14 * sin(angle), 0.0, 1.0);
    vec3 turquoise = vec3(0.20, 0.93, 0.82);
    vec3 cobalt = vec3(0.34, 0.57, 1.0);
    vec3 violet = vec3(0.70, 0.40, 1.0);
    vec3 rose = vec3(1.0, 0.49, 0.67);
    vec3 prism = mix(mix(turquoise, cobalt, smoothstep(0.11, 0.49, band)),
        mix(violet, rose, smoothstep(0.61, 0.98, band)), smoothstep(0.39, 0.69, band));
    float edge = 0.0;
    if (u_chroma > 0.0) {
        vec2 rimStep = vec2(0.018, 0.0);
        float inside = min(pin(uv + rimStep).a, pin(uv - rimStep).a);
        inside = min(inside, min(pin(uv + rimStep.yx).a, pin(uv - rimStep.yx).a));
        edge = 1.0 - inside;
    }
    float lum = dot(original, LUMA);
    float coat = u_chroma * min(0.81, 0.32 + broad * 0.20 + metalResponse * 0.30 + edge * 0.46);
    vec3 film = prism * (0.25 + 0.78 * lum);
    vec3 enamel = mix(original * shade, film, coat);
    vec3 highlight = mix(vec3(1.0, 0.91, 0.74), 0.22 + 0.85 * prism, u_chroma * 0.94);
    float reflectedLight = sweep * (0.036 + 0.24 * metalResponse)
        + bevel * broad * 0.22 + u_chroma * broad * (0.07 + 0.12 * metalResponse + 0.10 * edge);
    return clamp(enamel + highlight * reflectedLight * u_polish, 0.0, 1.0);
}

vec3 backFinish(vec2 uv, float light) {
    vec2 grain = vec2(0.008, 0.0);
    float relief = clamp(luminance(pin(uv + grain.yx)) - luminance(pin(uv - grain)), -0.42, 0.42);
    float brush = sin(uv.y * 96.0 + uv.x * 8.0) * 0.014;
    float shine = strip(uv.x + uv.y * 0.48 - light, 0.24);
    float gasket = min(pin(uv + grain * 2.0).a, pin(uv - grain * 2.0).a);
    gasket = min(gasket, min(pin(uv + grain.yx * 2.0).a, pin(uv - grain.yx * 2.0).a));
    vec3 base = u_metal;
    vec2 stamp = vec2(1.0 - uv.x, uv.y);
    vec2 recess = abs(stamp - vec2(0.5, 0.598)) - vec2(0.267, 0.068);
    float insetMask = u_earnedDate.x < 1000.0 ? 0.0 : 1.0 - smoothstep(-0.020, 0.016, max(recess.x, recess.y));
    vec3 metal = base * (0.54 + uv.y * 0.20 + brush * (1.0 - 0.65 * insetMask)
        + shine * 0.39 * u_polish + relief * mix(0.26, 0.05, insetMask) - 0.030 * insetMask);
    metal += (1.0 - gasket) * base * 0.17;
    float cut = dateMark(stamp);
    float litLip = max(dateMark(stamp + vec2(-0.002, 0.004)) - cut, 0.0);
    float shadowLip = max(dateMark(stamp - vec2(-0.002, 0.004)) - cut, 0.0);
    vec3 cutMetal = vec3(dot(metal, LUMA) * 0.31);
    vec3 cutHighlight = vec3(dot(base, LUMA) * 0.26);
    return clamp(mix(metal * (1.0 - 0.16 * shadowLip), cutMetal, cut * 0.95) + cutHighlight * litLip, 0.0, 1.0);
}

void main() {
    float time = u_time / max(u_cycle, 1.0);
    float loop = fract(time + u_phase);
    float turn = smoothstep(0.27, 0.93, loop);
    float angle = TAU * u_pose + (TAU * turn + 0.055 * sin(TAU * loop)) * step(0.5, u_motion);
    float c = cos(angle);
    float s = sin(angle);
    float ac = abs(c);
    float nearZ = c >= 0.0 ? u_depth : -u_depth;
    vec2 p = (gl_FragCoord.xy / u_resolution - 0.5) / 0.94;
    float divisor = (c >= 0.0 ? 1.0 : -1.0) * max(ac, 0.002);
    float v = p.y + 0.5;
    if (abs(p.x) > ac * 0.502 + abs(s) * u_depth + 0.012 || v < 0.0 || v > 1.0) {
        gl_FragColor = vec4(0.0);
        return;
    }

    vec2 faceUv = vec2((p.x - nearZ * s) / divisor + 0.5, v);
    vec4 face = pin(faceUv);
    float edgeMask = 0.0;
    float facet = 0.0;
    if (face.a < 0.999) {
        for (int i = 1; i <= 10; i++) {
            float position = float(i) / 10.0;
            float z = mix(nearZ, -nearZ, position);
            float a = pin(vec2((p.x - z * s) / divisor + 0.5, v)).a;
            if (a > edgeMask) {
                edgeMask = a;
                facet = position;
            }
        }
        if (ac < 0.10) {
            float ribbon = 0.0;
            for (int i = 0; i < 7; i++) {
                ribbon = max(ribbon, pin(vec2(0.11 + float(i) * 0.13, v)).a);
            }
            float edgeWeight = 1.0 - smoothstep(0.025, 0.10, ac);
            float width = abs(s) * u_depth;
            float coverage = 1.0 - smoothstep(width - 0.006, width + 0.006, abs(p.x));
            edgeMask = max(edgeMask, coverage * ribbon * edgeWeight);
        }
    }

    float light = 0.69 + 0.51 * sin(angle + 0.38) + 0.19 * sin(TAU * (time * 0.6 + u_phase));
    vec3 faceColor = vec3(0.0);
    float flow = u_time * u_flow;
    if (face.a > 0.0) {
        faceColor = c >= 0.0 ? frontFinish(faceUv, face, light, angle) : backFinish(faceUv, light);
        float rimT = rimDistance(faceUv) / u_rim;
        float rimMask = (1.0 - smoothstep(0.84, 1.0, rimT)) * smoothstep(0.04, 0.16, ac);
        if (rimMask > 0.0) {
            vec2 q = faceUv - 0.5;
            float rimAngle = atan(q.y, q.x) + 0.7 * angle;
            vec3 rimChrome = liquidChrome(rimAngle, min(rimT, 1.0 - rimT) * 6.7, flow);
            faceColor = mix(faceColor, rimChrome * (0.86 + 0.14 * ac), rimMask);
        }
    }
    float rimLight = strip(v + 0.13 * facet - (0.72 + 0.18 * sin(angle)), 0.20);
    float rimShade = 0.47 + 0.29 * v + 0.37 * rimLight + 0.16 * (1.0 - facet);
    vec3 sideChrome = liquidChrome((v - 0.5) * 3.2 + 0.9 * angle + 0.35 * facet, 1.6 + 1.2 * sin(3.14159265 * facet), flow);
    vec3 side = clamp(sideChrome * (0.58 + 0.22 * v + 0.42 * rimLight), 0.0, 1.0);
    float visibleSide = edgeMask * (1.0 - face.a);
    gl_FragColor = vec4(faceColor * face.a + side * visibleSide, face.a + visibleSide);
}
