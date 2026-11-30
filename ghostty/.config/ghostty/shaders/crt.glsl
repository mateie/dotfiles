// Subtle CRT: scanlines, soft bloom, vignette. Tune the numbers below.
const float SCANLINE = 0.12; // scanline darkness (0 = off)
const float BLOOM    = 0.18; // glow around bright text (0 = off)
const float VIGNETTE = 0.25; // edge darkening (0 = off)

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
    vec2 uv = fragCoord / iResolution.xy;
    vec4 col = texture(iChannel0, uv);

    // bloom: average of 8 nearby samples, added on top
    vec2 px = 1.0 / iResolution.xy;
    vec3 glow = vec3(0.0);
    for (int i = 0; i < 8; i++) {
        float a = float(i) * 0.785398;
        glow += texture(iChannel0, uv + vec2(cos(a), sin(a)) * px * 2.5).rgb;
    }
    vec3 c = col.rgb + (glow / 8.0) * BLOOM;

    // scanlines: every other pixel row slightly darker
    float line = 0.5 + 0.5 * sin(fragCoord.y * 3.14159);
    c *= 1.0 - SCANLINE * (1.0 - line);

    // vignette
    vec2 d = uv - 0.5;
    c *= 1.0 - VIGNETTE * dot(d, d) * 2.0;

    fragColor = vec4(c, col.a);
}