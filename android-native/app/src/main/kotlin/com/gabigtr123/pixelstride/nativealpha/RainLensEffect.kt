package com.gabigtr123.pixelstride.nativealpha

import android.graphics.Canvas
import android.graphics.RenderEffect
import android.graphics.RenderNode
import android.graphics.RuntimeShader
import kotlin.math.max

/**
 * Hardware-accelerated Android 15–18 (API 35+) AGSL RuntimeShader post-processing effect
 * rendering dramatic camera-lens raindrops directly over the gameplay world (both 2D & 3D)
 * while keeping HUD buttons and modals razor-sharp on top:
 * - Expanding splash impact rings on fresh glass hits
 * - Convex lens refraction with localized 7-tap optical defocus bokeh blur & subtle RGB dispersion
 * - Organic stick-slip gravity-sliding drips leaving pinched-off micro-beads
 * - Top-left sky specular glints, Fresnel rim highlights, and subtle lower meniscus shadows
 *
 * Gracefully falls back to direct rendering on non-hardware canvases or pure JVM tests.
 */
internal class RainLensEffect {
    private var worldNode: RenderNode? = null
    private var shader: RuntimeShader? = null
    private var shaderInitFailed = false

    fun computeParams(engine: GameEngine, outParams: FloatArray): Boolean {
        val w = engine.weatherEngine
        val isRaining = w.current == WeatherCondition.RAIN || w.current == WeatherCondition.STORM
        val activeRain = if (isRaining) w.intensity else 0f
        val lingerWet = if (w.wetness > 0.14f) (w.wetness - 0.14f) * 0.48f else 0f
        val rainAmt = max(activeRain, lingerWet).coerceIn(0f, 1f)
        val stormAmt = if (w.current == WeatherCondition.STORM) w.intensity.coerceIn(0f, 1f) else 0f
        val windNorm = (w.windVx / 140f).coerceIn(-1f, 1f)
        outParams[0] = rainAmt
        outParams[1] = stormAmt
        outParams[2] = windNorm
        return rainAmt > 0.02f
    }

    private val scratchParams = FloatArray(3)

    fun renderWithLens(
        canvas: Canvas,
        viewWidth: Int,
        viewHeight: Int,
        engine: GameEngine,
        drawWorld: (Canvas) -> Unit,
    ) {
        val active = computeParams(engine, scratchParams)
        if (!active || !canvas.isHardwareAccelerated || viewWidth <= 0 || viewHeight <= 0 || shaderInitFailed) {
            drawWorld(canvas)
            return
        }

        val rtShader = ensureShader()
        if (rtShader == null) {
            drawWorld(canvas)
            return
        }

        val node = worldNode ?: RenderNode("PixelStrideRainLens").also { worldNode = it }
        node.setPosition(0, 0, viewWidth, viewHeight)
        val recCanvas = node.beginRecording(viewWidth, viewHeight)
        try {
            drawWorld(recCanvas)
        } finally {
            node.endRecording()
        }

        rtShader.setFloatUniform("uRes", viewWidth.toFloat(), viewHeight.toFloat())
        rtShader.setFloatUniform("uRainIntensity", scratchParams[0])
        rtShader.setFloatUniform("uStormFactor", scratchParams[1])
        rtShader.setFloatUniform("uRainWind", scratchParams[2])
        rtShader.setFloatUniform("uElapsed", engine.elapsed)

        node.setRenderEffect(RenderEffect.createRuntimeShaderEffect(rtShader, "uScene"))
        canvas.drawRenderNode(node)
    }

    fun release() {
        worldNode?.setRenderEffect(null)
        worldNode?.discardDisplayList()
        worldNode = null
    }

    private fun ensureShader(): RuntimeShader? {
        shader?.let { return it }
        if (shaderInitFailed) return null
        return runCatching {
            RuntimeShader(RAIN_LENS_AGSL).also { shader = it }
        }.onFailure {
            shaderInitFailed = true
        }.getOrNull()
    }

    companion object {
        internal const val RAIN_LENS_AGSL = """
uniform shader uScene;
uniform float2 uRes;
uniform float uRainIntensity;
uniform float uStormFactor;
uniform float uRainWind;
uniform float uElapsed;

float3 hash32(float2 p) {
    float3 p3 = fract(float3(p.x, p.y, p.x) * float3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yxz + 33.33);
    return fract((p3.xxy + p3.yzz) * p3.zyx);
}

float3 sampleScene(float2 u) {
    float2 cu = clamp(u, float2(0.002), float2(0.998));
    float2 px = float2(cu.x * uRes.x, (1.0 - cu.y) * uRes.y);
    return float3(uScene.eval(px).rgb);
}

float4 lensImpactLayer(float2 p, float t, float scale, float density, float seedOffset) {
    float2 st = p * scale;
    float2 id = floor(st);
    float2 gv = fract(st) - 0.5;
    float3 rnd = hash32(id + seedOffset);
    if (rnd.x > density) return float4(0.0);

    float cycle = fract(t * (0.24 + rnd.y * 0.22) + rnd.z * 11.7);
    float fadeIn = smoothstep(0.0, 0.04, cycle);
    float fadeOut = 1.0 - smoothstep(0.55, 0.94, cycle);
    float life = fadeIn * fadeOut;
    if (life <= 0.001) return float4(0.0);

    float baseR = 0.085 + rnd.z * 0.075;
    float maxFootprint = baseR * 2.15;
    float maxOff = max(0.0, 0.46 - maxFootprint);
    float2 offs = (rnd.yz - 0.5) * 2.0 * maxOff;

    float2 d = gv - offs;
    float2 ell = float2(d.x, d.y * 0.86);
    float dist = length(ell);

    float rNorm = dist / baseR;
    float mask = smoothstep(1.0, 0.72, rNorm) * life;
    float2 normal = (rNorm < 1.0) ? (ell / baseR) * sqrt(max(0.0, 1.0 - rNorm * rNorm)) * mask : float2(0.0);

    float impactP = clamp(cycle / 0.16, 0.0, 1.0);
    float ringFade = (1.0 - impactP) * smoothstep(0.0, 0.03, cycle);
    float ringR = baseR * (0.85 + impactP * 1.15);
    float ring = smoothstep(0.024, 0.0, abs(dist - ringR)) * ringFade;

    return float4(normal.x, normal.y, mask, ring);
}

float4 lensDripLayer(float2 p, float t, float scale, float windX, float density, float seedOffset) {
    float2 grid = float2(1.8, 0.85) * scale;
    float2 st = p * grid;
    st.y += t * 0.16;
    float2 id = floor(st);
    float3 rnd = hash32(id + seedOffset);
    if (rnd.x > density) return float4(0.0);

    float2 gv = fract(st) - 0.5;
    float localT = t * (0.52 + rnd.z * 0.28) + rnd.y * 6.28318;
    float dropY = -sin(localT + sin(localT + sin(localT) * 0.45)) * 0.30;
    float xOff = clamp((rnd.y - 0.5) * 0.42 + sin(p.y * 12.0 + rnd.z * 9.0) * 0.06 + windX * 0.04, -0.32, 0.32);

    float2 d = (gv - float2(xOff, dropY)) / float2(1.8, 0.85);
    float baseR = 0.042 + rnd.z * 0.018;
    float2 ell = float2(d.x, d.y * 0.78);
    float dist = length(ell);
    float rNorm = dist / baseR;
    float mainMask = smoothstep(1.0, 0.68, rNorm);
    float2 nMain = (rNorm < 1.0) ? (ell / baseR) * sqrt(max(0.0, 1.0 - rNorm * rNorm)) * mainMask : float2(0.0);

    float above = smoothstep(0.0, 0.04, gv.y - dropY) * smoothstep(0.42, dropY, gv.y);
    float xDist = abs(gv.x - xOff) / 1.8;
    float trailBlur = smoothstep(baseR * 0.65, 0.0, xDist) * above * 0.45;

    float beadY = (fract((gv.y + 0.5) * 6.0) - 0.5) / 6.0;
    float2 bd = float2(gv.x - xOff, beadY) / float2(1.8, 0.85);
    float bR = baseR * 0.38;
    float bNorm = length(bd) / bR;
    float beadMask = smoothstep(1.0, 0.60, bNorm) * above * 0.75;
    float2 nBead = (bNorm < 1.0) ? (bd / bR) * beadMask * 0.55 : float2(0.0);

    float mask = max(mainMask, max(beadMask, trailBlur));
    float2 normal = nMain + nBead * (1.0 - mainMask);
    return float4(normal.x, normal.y, mask, trailBlur);
}

half4 main(float2 fragCoord) {
    float2 safeRes = max(uRes, float2(1.0));
    float2 uv = float2(fragCoord.x / safeRes.x, 1.0 - fragCoord.y / safeRes.y);
    float aspect = safeRes.x / safeRes.y;
    float2 texel = float2(1.0) / safeRes;

    float3 col = float3(uScene.eval(fragCoord).rgb);
    if (uRainIntensity <= 0.02) {
        return half4(half3(col), 1.0);
    }

    float rAmt = clamp(uRainIntensity, 0.0, 1.0);
    float sAmt = clamp(uStormFactor, 0.0, 1.0);
    float2 p = float2((uv.x - 0.5) * aspect, uv.y - 0.5);

    float laneDist = length((uv - float2(0.36, 0.56)) * float2(1.25, 1.95));
    float laneMask = mix(0.28, 1.0, smoothstep(0.14, 0.52, laneDist));

    float impDens = (0.16 + 0.14 * sAmt) * rAmt;
    float dripDens = (0.14 + 0.12 * sAmt) * rAmt;

    float4 L1 = lensImpactLayer(p + float2(0.11, -0.07), uElapsed, 8.5, impDens, 13.7);
    float4 L2 = lensImpactLayer(p + float2(-0.29, 0.19), uElapsed * 1.18 + 4.3, 13.0, impDens * 0.85, 47.3);
    float4 D1 = lensDripLayer(p + float2(0.05, 0.13), uElapsed, 5.2, uRainWind, dripDens, 91.1);

    float2 n2 = L1.xy + L2.xy * 0.8 + D1.xy;
    float dropMask = clamp(max(max(L1.z, L2.z * 0.9), D1.z) * laneMask, 0.0, 1.0);
    float splashRing = clamp(max(L1.w, L2.w * 0.85) * (0.55 + 0.45 * laneMask), 0.0, 1.0);
    float totalMask = clamp(max(dropMask, splashRing * 0.7), 0.0, 1.0);

    if (totalMask > 0.005) {
        float borderSafe = smoothstep(0.0, 0.04, min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y)));
        float2 refractOffset = clamp(n2, float2(-1.0), float2(1.0)) * (0.011 + 0.005 * sAmt) * borderSafe;
        float2 refrUv = clamp(uv - refractOffset, float2(0.002), float2(0.998));

        float blurPx = (6.5 + 4.0 * sAmt) * (0.55 + 0.45 * dropMask);
        float2 br = texel * blurPx;
        float3 blurCol = sampleScene(refrUv) * 0.20;
        blurCol += sampleScene(refrUv + float2( br.x, 0.0)) * 0.10;
        blurCol += sampleScene(refrUv + float2(-br.x, 0.0)) * 0.10;
        blurCol += sampleScene(refrUv + float2(0.0,  br.y)) * 0.10;
        blurCol += sampleScene(refrUv + float2(0.0, -br.y)) * 0.10;
        blurCol += sampleScene(refrUv + float2( br.x * 0.707,  br.y * 0.707)) * 0.10;
        blurCol += sampleScene(refrUv + float2(-br.x * 0.707,  br.y * 0.707)) * 0.10;
        blurCol += sampleScene(refrUv + float2( br.x * 0.707, -br.y * 0.707)) * 0.10;
        blurCol += sampleScene(refrUv + float2(-br.x * 0.707, -br.y * 0.707)) * 0.10;

        float3 N3 = normalize(float3(n2 * 1.25, 0.85));
        float3 L3 = normalize(float3(-0.45, 0.75, 0.48));
        float spec = pow(max(dot(N3, L3), 0.0), 26.0) * dropMask;
        float rim = pow(clamp(length(n2), 0.0, 1.0), 2.2) * dropMask;
        float lowerShade = clamp(-n2.y, 0.0, 1.0) * dropMask * 0.09;

        float3 waterCol = blurCol * (1.0 - lowerShade) + float3(0.75, 0.90, 1.0) * (rim * 0.14 + spec * 0.34);
        col = mix(col, waterCol, dropMask * 0.92);

        if (splashRing > 0.01) {
            col = mix(col, blurCol + float3(0.32, 0.44, 0.56), splashRing * 0.38);
        }
    }

    return half4(half3(clamp(col, float3(0.0), float3(1.0))), 1.0);
}
"""
    }
}
