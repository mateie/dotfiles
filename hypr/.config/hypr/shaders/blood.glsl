#version 300 es
precision highp float;

in vec2 v_texcoord;
uniform sampler2D tex;
out vec4 fragColor;

void main() {
    vec4 color = texture(tex, v_texcoord);
    float luma = dot(color.rgb, vec3(0.2126, 0.7152, 0.0722));
    vec3 blood = luma * vec3(1.15, 0.22, 0.26);
    vec3 highlight = vec3(luma);
    fragColor = vec4(mix(blood, highlight, luma * luma * 0.6), color.a);
}
