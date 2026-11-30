// Blood cursor trail for Ghostty: a subtle dark-red smear that follows
// the cursor, fading out over DURATION seconds.

// ---- tuning ----
const vec4  TRAIL      = vec4(0.702, 0.0, 0.106, 1.0); // #b3001b (darker red)
const float DURATION   = 0.18;  // seconds the trail lasts
const float THIN       = 0.06;  // thickness for small moves (fraction of line height)
const float THICK      = 0.12;  // thickness for big jumps
const float OPACITY    = 0.55;  // trail core strength (0-1)
const float GLOW       = 0.12;  // glow strength (0 = no glow)
const float GLOW_SIZE  = 4.0;   // glow spread in pixels
const float STARTUP    = 0.5;   // ignore cursor moves this many seconds after launch
// ----------------

float sdSegment(vec2 p, vec2 a, vec2 b) {
    vec2 pa = p - a;
    vec2 ba = b - a;
    float h = clamp(dot(pa, ba) / max(dot(ba, ba), 0.0001), 0.0, 1.0);
    return length(pa - ba * h);
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
    fragColor = texture(iChannel0, fragCoord.xy / iResolution.xy);

    // Skip the jump from the initial cursor position when the terminal opens
    if (iTimeCursorChange < STARTUP) return;

    // Cursor rects: xy = top-left corner (y axis up), zw = size
    vec2 cur  = iCurrentCursor.xy  + vec2(iCurrentCursor.z,  -iCurrentCursor.w)  * 0.5;
    vec2 prev = iPreviousCursor.xy + vec2(iPreviousCursor.z, -iPreviousCursor.w) * 0.5;

    // Any real movement counts, even one character
    if (distance(prev, cur) < 1.0) return;

    float t = clamp((iTime - iTimeCursorChange) / DURATION, 0.0, 1.0);
    float fade = 1.0 - t;
    if (fade <= 0.0) return;

    float lineH = iCurrentCursor.w;
    vec2 tail = mix(prev, cur, 1.0 - pow(1.0 - t, 2.0));

    // Short moves get a thin smear, long jumps a slightly thicker one
    float jump = clamp(distance(prev, cur) / (lineH * 3.0), 0.0, 1.0);
    float thickness = max(1.0, lineH * mix(THIN, THICK, jump));
    float d = sdSegment(fragCoord, tail, cur) - thickness;

    float core = (1.0 - smoothstep(0.0, 1.2, d)) * fade * OPACITY;
    float glow = exp(-max(d, 0.0) / GLOW_SIZE) * fade * GLOW * jump;

    fragColor = mix(fragColor, TRAIL, clamp(core + glow, 0.0, 1.0));
}