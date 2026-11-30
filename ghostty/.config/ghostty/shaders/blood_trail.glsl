// Blood cursor trail for Ghostty: a red streak with a soft glow that
// follows the cursor when it jumps, fading out over DURATION seconds.

const vec4 TRAIL = vec4(0.878, 0.067, 0.169, 1.0); // #e0112b
const float DURATION = 0.25;

float sdSegment(vec2 p, vec2 a, vec2 b) {
    vec2 pa = p - a;
    vec2 ba = b - a;
    float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
    return length(pa - ba * h);
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
    fragColor = texture(iChannel0, fragCoord.xy / iResolution.xy);

    // Cursor rects: xy = top-left corner (y axis up), zw = size
    vec2 cur  = iCurrentCursor.xy  + vec2(iCurrentCursor.z,  -iCurrentCursor.w)  * 0.5;
    vec2 prev = iPreviousCursor.xy + vec2(iPreviousCursor.z, -iPreviousCursor.w) * 0.5;

    // Skip small moves (normal typing) so only real jumps leave a trail
    if (distance(prev, cur) < iCurrentCursor.w * 1.5) return;

    float t = clamp((iTime - iTimeCursorChange) / DURATION, 0.0, 1.0);
    float fade = 1.0 - t;
    if (fade <= 0.0) return;

    // The tail catches up to the cursor with an ease-out
    vec2 tail = mix(prev, cur, 1.0 - pow(1.0 - t, 3.0));
    float thickness = clamp(iCurrentCursor.w * 0.18, 2.0, 6.0);
    float d = sdSegment(fragCoord, tail, cur) - thickness;

    float core = (1.0 - smoothstep(0.0, 1.5, d)) * fade * 0.9;
    float glow = exp(-max(d, 0.0) / 7.0) * fade * 0.3;

    fragColor = mix(fragColor, TRAIL, clamp(core + glow, 0.0, 1.0));
}